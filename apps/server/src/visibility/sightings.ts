import { and, eq, isNull } from 'drizzle-orm';
import type { GameAssets } from '../assets/load.ts';
import type { DbOrTx } from '../db/client.ts';
import { character, member, npcSighting, playerSighting } from '../db/schema.ts';
import { npcsHereNow } from '../gm/npc-lines.ts';
import { ASTRAL_PLANE, presencesInGame } from './store.ts';

/**
 * ISK-241: at each resolved turn, whoever stands at the same place meets (both ways), and each player sees the NPCs
 * the surroundings list there (`npcsHereNow`, the same rule per player karma). Only the latest meeting is kept per
 * pair. An Astral Spirit is at no place (`~astral`), so it is neither seen nor seeing. Upserts: a retry changes nothing.
 */
export function recordSightings(db: DbOrTx, assets: GameAssets, gameId: string, at: { day: number; phase: string }, now: number): void {
  const active = new Map(
    db
      .select({ memberId: character.memberId, karma: character.karma })
      .from(character)
      .innerJoin(member, eq(member.id, character.memberId))
      .where(and(eq(member.gameId, gameId), isNull(member.kickedAt)))
      .all()
      .map((r) => [r.memberId, r.karma]),
  );
  const byPlace = new Map<string, string[]>();
  for (const p of presencesInGame(db, gameId)) {
    if (p.locationId === ASTRAL_PLANE || !active.has(p.memberId)) continue;
    byPlace.set(p.locationId, [...(byPlace.get(p.locationId) ?? []), p.memberId]);
  }
  const when = { day: at.day, phase: at.phase, at: now };
  const npcsAt = new Map<string, readonly { id: string }[]>();
  for (const [placeId, members] of byPlace) {
    for (const memberId of members) {
      for (const otherMemberId of members) {
        if (otherMemberId === memberId) continue;
        const row = { gameId, memberId, otherMemberId, placeId, ...when };
        db.insert(playerSighting).values(row).onConflictDoUpdate({ target: [playerSighting.memberId, playerSighting.otherMemberId], set: { placeId, ...when } }).run();
      }
      const karma = active.get(memberId)!;
      const key = `${placeId}\n${karma}`;
      if (!npcsAt.has(key)) npcsAt.set(key, npcsHereNow(db, assets, gameId, placeId, karma));
      for (const { id: npcId } of npcsAt.get(key)!) {
        db.insert(npcSighting).values({ gameId, memberId, npcId, placeId, ...when }).onConflictDoUpdate({ target: [npcSighting.memberId, npcSighting.npcId], set: { placeId, ...when } }).run();
      }
    }
  }
}
