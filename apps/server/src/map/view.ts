import { Phase, type MapView, type Scenario } from '@isekai/protocol';
import { and, eq, isNull } from 'drizzle-orm';
import type { GameAssets } from '../assets/load.ts';
import type { DbOrTx } from '../db/client.ts';
import { character, member } from '../db/schema.ts';
import { shownNpcName } from '../companions/store.ts';
import { ensurePhaseState } from '../room/store.ts';
import { getGameScenario } from '../scenario/store.ts';
import { PLACE_TAG, placeMap } from '../travel/rules.ts';
import { travelSheetOf } from '../travel/service.ts';
import { ASTRAL_PLANE, knownPlacesOf, namesVisibleTo, npcBondsOf, npcSightingsOf, playerSightingsOf, presenceOf, presencesInGame, visitsOf } from '../visibility/store.ts';
import { otherCharacterView } from '../visibility/views.ts';

const orNull = (text: string) => (text === '' ? null : text);

/**
 * The map for one viewer (ISK-154). A stored place (a scenario id, else the Thai Location name) becomes the
 * scenario's place id; one that matches neither is skipped. `asMemberId` = the GM looking as that player.
 * A GM viewer without `asMemberId` gets their own view: every place clear, everybody placed.
 */
export function mapViewOf(db: DbOrTx, assets: GameAssets, gameId: string, viewerMemberId: string, asMemberId?: string, now = Date.now()): MapView {
  const isGm = db.select({ role: member.role }).from(member).where(eq(member.id, viewerMemberId)).get()?.role === 'gm';
  const memberId = asMemberId ?? (isGm ? null : viewerMemberId);
  const phase = ensurePhaseState(db, gameId, now).phase;
  const timeOfDay = phase === 'HESPERION' || phase === 'NOCTHERION' ? ('night' as const) : ('day' as const);
  const scenario: Scenario | null = getGameScenario(db, gameId);
  const locations = scenario?.locations ?? [];
  const idOf = (raw: string) => (locations.find((l) => l.id === raw) ?? locations.find((l) => l.name === raw))?.id ?? null;
  const map = placeMap(assets);
  const allPresences = presencesInGame(db, gameId);
  const presences = allPresences.flatMap((p) => {
    const placeId = idOf(p.locationId);
    return p.locationId === ASTRAL_PLANE || placeId === null ? [] : [{ p, placeId }];
  });

  const viewing = memberId === null ? null : db.select({ name: member.name }).from(member).where(eq(member.id, memberId)).get();
  const base = { phase, timeOfDay, viewer: isGm ? ('gm' as const) : ('player' as const), viewingAs: asMemberId !== undefined && viewing ? { memberId: asMemberId, name: viewing.name } : null };

  const characters = db.select({ character }).from(character).innerJoin(member, eq(member.id, character.memberId)).where(and(eq(member.gameId, gameId), isNull(member.kickedAt))).all();
  const personOf = (p: (typeof presences)[number], knows: (id: string) => boolean) => {
    const c = characters.find((x) => x.character.memberId === p.p.memberId)?.character;
    if (!c) return [];
    const v = otherCharacterView(c, p.p, knows(c.memberId));
    return [{ ref: v.ref, name: v.name, avatarId: v.avatarId, placeId: p.placeId }];
  };

  if (memberId === null) {
    return {
      ...base,
      you: null,
      places: locations.map((l) => {
        const place = map.place(l.name);
        return { id: l.id, tier: 'clear' as const, name: l.name, zone: place?.zone ?? null, travel: null, visits: null, description: orNull(l.description), nowNote: orNull(timeOfDay === 'day' ? l.dayNote : l.nightNote), npcsSeen: [], travelCost: null, connects: [...l.connects] };
      }),
      people: presences.flatMap((p) => personOf(p, () => true)),
      lastSeen: [],
    };
  }

  const known = new Set(knownPlacesOf(db, memberId).flatMap((raw) => idOf(raw) ?? []));
  const here = presenceOf(db, memberId);
  const youId = here && here.gameId === gameId && here.locationId !== ASTRAL_PLANE ? idOf(here.locationId) : null;
  const linked = new Set(locations.find((l) => l.id === youId)?.connects ?? []);
  const sheet = travelSheetOf(db, assets, gameId, memberId, now);
  const destinations = new Map((sheet?.zones ?? []).flatMap((z) => z.destinations.map((d) => [d.name, { d, zone: z }] as const)));
  const names = namesVisibleTo(db, memberId);

  // ISK-242: what the viewer remembers, by scenario place id (a stored place may be an id or a Thai name).
  const visits = new Map<string, number>();
  for (const [raw, n] of Object.entries(visitsOf(db, memberId))) {
    const id = idOf(raw);
    if (id !== null) visits.set(id, (visits.get(id) ?? 0) + n);
  }
  // An NPC's name is the one this player is allowed to see (alias until revealed), the rule the place screen uses.
  const bonds = new Map(npcBondsOf(db, memberId).map((b) => [b.npcId, b]));
  const npcsSeen = new Map<string, { id: string; name: string }[]>();
  for (const s of npcSightingsOf(db, memberId)) {
    const placeId = idOf(s.placeId);
    const npc = scenario?.npcs.find((n) => n.id === s.npcId);
    if (placeId !== null && npc !== undefined) npcsSeen.set(placeId, [...(npcsSeen.get(placeId) ?? []), { id: npc.id, name: shownNpcName(assets, gameId, memberId, npc, bonds.get(npc.id)) }]);
  }

  const tierOf = (id: string) => (known.has(id) ? ('clear' as const) : linked.has(id) ? ('faint' as const) : ('fog' as const));
  // ISK-280: the ids this viewer sees as clear / faint (an undiscovered rift is not sent at all, so it is never named).
  const seen = new Set(locations.flatMap((l) => (map.place(l.name)?.tags.includes(PLACE_TAG.rift) && !known.has(l.id) ? [] : tierOf(l.id) === 'fog' ? [] : [l.id])));
  const places = locations.flatMap((l): MapView['places'] => {
    const place = map.place(l.name);
    const isKnown = known.has(l.id);
    if (place?.tags.includes(PLACE_TAG.rift) && !isKnown) return [];
    const tier = tierOf(l.id);
    const none = { visits: null, description: null, nowNote: null, npcsSeen: [], travelCost: null, connects: [] };
    if (tier === 'fog') return [{ id: l.id, tier, name: null, zone: null, travel: null, ...none }];
    const go = destinations.get(l.name);
    const travel = go?.d ?? null;
    if (tier === 'faint') return [{ id: l.id, tier, name: l.name, zone: place?.zone ?? null, travel, ...none }];
    return [
      {
        id: l.id,
        tier,
        name: l.name,
        zone: place?.zone ?? null,
        travel,
        visits: visits.get(l.id) ?? 0,
        description: orNull(l.description),
        nowNote: orNull(timeOfDay === 'day' ? l.dayNote : l.nightNote),
        npcsSeen: npcsSeen.get(l.id) ?? [],
        // The same sheet the travel route sends: only a place you can go to now has a cost.
        travelCost: go && go.d.action === 'go' ? { turns: go.zone.arrives === 'next_turn' ? (1 as const) : (0 as const), stamina: go.zone.staminaCost } : null,
        connects: l.connects.filter((id) => seen.has(id)),
      },
    ];
  });

  const people = youId === null ? [] : presences.filter((p) => p.placeId === youId && p.p.memberId !== memberId).flatMap((p) => personOf(p, (id) => names.has(id)));
  // Players met before who are not here now: where and when they were last met (never where they are now).
  const shown = new Set(places.map((p) => p.id));
  const together = new Set(people.map((p) => p.ref));
  const lastSeen = playerSightingsOf(db, memberId).flatMap((s) => {
    const placeId = idOf(s.placeId);
    const phaseOk = Phase.safeParse(s.phase);
    const other = allPresences.find((p) => p.memberId === s.otherMemberId);
    const c = characters.find((x) => x.character.memberId === s.otherMemberId)?.character;
    if (placeId === null || !shown.has(placeId) || !phaseOk.success || !c || !other || together.has(other.ref)) return [];
    const v = otherCharacterView(c, other, names.has(s.otherMemberId));
    return [{ ref: v.ref, name: v.name, avatarId: v.avatarId, placeId, day: s.day, phase: phaseOk.data }];
  });
  return {
    ...base,
    you: youId === null ? null : { placeId: youId },
    places,
    people,
    lastSeen,
  };
}
