import { MapView, Phase, type RoomServerMessage } from '@isekai/protocol';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadGameAssets } from '../src/assets/load.ts';
import { sheetNpcFor } from '../src/companions/sheet.ts';
import { character } from '../src/db/schema.ts';
import { mapViewOf } from '../src/map/view.ts';
import { ensurePhaseState, savePhaseState } from '../src/room/store.ts';
import { getGameScenario, updateGameScenario } from '../src/scenario/store.ts';
import type { RunningServer } from '../src/server.ts';
import { learnName, moveCharacter, npcSightingsOf, playerSightingsOf } from '../src/visibility/store.ts';
import { makeTempDir } from './helpers.ts';
import { isReady, openRoom, type RoomClient } from './room-client.ts';
import { CLOCK, startedTable, startTestServer, type Table } from './visibility-fixture.ts';

const assets = loadGameAssets();
const ROSA = { id: 'rosa', name: 'นายหญิงโรซา' };

/** ISK-242: the map hands the place card and the player pins everything MAP7 shows. Kai = seat A, May = seat B. */
describe('ISK-242 map: description, now, visits, NPCs seen, travel cost, last seen', { timeout: 60_000 }, () => {
  let cleanup = () => {};
  let server: RunningServer | undefined;
  const sockets: RoomClient[] = [];

  beforeEach(async () => {
    let dir = '';
    ({ dir, cleanup } = makeTempDir());
    server = await startTestServer(dir);
  });
  afterEach(async () => {
    await Promise.all(sockets.splice(0).map((s) => s.close()));
    await server?.close();
    server = undefined;
    cleanup();
  });

  const orm = () => server!.orm;
  const gameIdOf = (t: Table) => (server!.db.prepare('select game_id as id from member where id = ?').get(t.a.memberId) as { id: string }).id;
  const put = (memberId: string, place: string) => expect(moveCharacter(orm(), memberId, place, CLOCK)).toBe(true);
  const viewOf = (t: Table, memberId: string, as?: string) => MapView.parse(mapViewOf(orm(), assets, gameIdOf(t), memberId, as, CLOCK));
  const placeOf = (v: MapView, id: string) => v.places.find((p) => p.id === id)!;
  const scenarioPlace = (t: Table, id: string) => getGameScenario(orm(), gameIdOf(t))!.locations.find((l) => l.id === id)!;
  const orNull = (s: string) => (s === '' ? null : s);
  const setPhase = (t: Table, phase: (typeof Phase.options)[number], day = 3) =>
    savePhaseState(orm(), gameIdOf(t), { ...ensurePhaseState(orm(), gameIdOf(t), CLOCK), day, phase, turn: 1 }, CLOCK);
  const setKarma = (memberId: string, karma: number) => orm().update(character).set({ karma }).where(eq(character.memberId, memberId)).run();

  /** Kai starts at the fountain, reaches `place` twice and ends at the fountain. */
  function visitTwice(t: Table, place: string) {
    put(t.a.memberId, 'fountain');
    for (let i = 0; i < 2; i++) {
      put(t.a.memberId, place);
      put(t.a.memberId, 'fountain');
    }
  }

  /** Day 3 HESPERION, turn 1, test NPC Rosa at the market; Kai and May at the market, the third player at the church. */
  async function sightingTable() {
    const t = await startedTable(server!, false);
    const gameId = gameIdOf(t);
    const scenario = getGameScenario(orm(), gameId)!;
    const rosa = { ...scenario.npcs[0]!, id: ROSA.id, name: ROSA.name, otherNames: [], alias: ROSA.name, locationId: 'market', schedule: [] };
    // Every other NPC keeps to the forest in the mornings, so Rosa is the only one at the market.
    const away = { locationId: 'forest', periods: ['EOSORIA' as const], weathers: [], note: '', condition: '' };
    const others = scenario.npcs.map((n) => ({ ...n, locationId: 'forest', schedule: [away] }));
    const res = updateGameScenario(orm(), gameId, { ...scenario, npcs: [...others, rosa] }, CLOCK);
    expect(res.ok, JSON.stringify(res)).toBe(true);
    setPhase(t, 'HESPERION');
    for (const [seat, place] of [[t.a, 'market'], [t.b, 'market'], [t.c, 'church']] as const) put(seat.memberId, place);
    const clients: RoomClient[] = [];
    for (const seat of [t.a, t.b, t.c]) {
      const c = await openRoom(server!, { token: seat.token });
      sockets.push(c);
      await c.waitFor(isReady);
      clients.push(c);
    }
    for (const [i, c] of clients.entries()) {
      const from = c.messages.length;
      c.action(['ยืนมองรอบตลาด', 'เดินดูของ', 'นั่งพัก'][i]!, 'public');
      expect(await c.waitFor((m) => m.type === 'action_accepted' || m.type === 'action_rejected', from)).toEqual({ type: 'action_accepted' });
    }
    const next = (m: RoomServerMessage) => m.type === 'room' && m.turn === 2 && m.status === 'collecting';
    for (const c of clients) await c.waitFor(next);
    return t;
  }

  it('ISK-242_C1_visits_description_note_and_cost', async () => {
    const t = await startedTable(server!, false);
    visitTwice(t, 'market');
    setPhase(t, 'HESPERION');
    const market = scenarioPlace(t, 'market');
    expect(market.nightNote).not.toBe('');
    expect(market.description).not.toBe('');
    setKarma(t.a.memberId, 0);
    const closed = placeOf(viewOf(t, t.a.memberId), 'market');
    expect(closed.tier).toBe('clear');
    expect(closed.visits).toBe(2);
    expect(closed.description).toBe(market.description);
    expect(closed.nowNote).toBe(market.nightNote);
    expect(closed.travelCost).toBeNull();
    setKarma(t.a.memberId, -5);
    expect(placeOf(viewOf(t, t.a.memberId), 'market').travelCost).toEqual({ turns: 1, stamina: 3 });
  });

  it('ISK-242_C2_same_zone_and_here', async () => {
    const t = await startedTable(server!, false);
    visitTwice(t, 'inn');
    const v = viewOf(t, t.a.memberId);
    expect(v.you).toEqual({ placeId: 'fountain' });
    expect(placeOf(v, 'inn').tier).toBe('clear');
    expect(placeOf(v, 'inn').travelCost).toEqual({ turns: 0, stamina: 1 });
    expect(placeOf(v, 'fountain').tier).toBe('clear');
    expect(placeOf(v, 'fountain').travelCost).toBeNull();
  });

  it('ISK-242_C3_faint_and_fog_carry_nothing', async () => {
    const t = await startedTable(server!, false);
    visitTwice(t, 'market');
    const v = viewOf(t, t.a.memberId);
    expect(placeOf(v, 'market').visits).toBe(2);
    const empty = { visits: null, description: null, nowNote: null, npcsSeen: [], travelCost: null };
    expect(placeOf(v, 'temple').tier).toBe('faint');
    expect(placeOf(v, 'temple')).toMatchObject(empty);
    expect(placeOf(v, 'forest').tier).toBe('fog');
    expect(placeOf(v, 'forest')).toMatchObject(empty);
  });

  it('ISK-242_C4_npcs_seen_at_the_place', async () => {
    const t = await sightingTable();
    expect(npcSightingsOf(orm(), t.a.memberId).find((s) => s.npcId === ROSA.id)?.placeId).toBe('market');
    put(t.a.memberId, 'fountain');
    expect(placeOf(viewOf(t, t.a.memberId), 'market').npcsSeen).toEqual([ROSA]);
    expect(placeOf(viewOf(t, t.a.memberId), 'fountain').npcsSeen).toEqual([]);
    // The player who was not there saw nobody; an NPC the GM removed from the scenario is no longer listed.
    expect(placeOf(viewOf(t, t.c.memberId), 'market').npcsSeen).toEqual([]);
    const scenario = getGameScenario(orm(), gameIdOf(t))!;
    expect(updateGameScenario(orm(), gameIdOf(t), { ...scenario, npcs: scenario.npcs.filter((n) => n.id !== ROSA.id) }, CLOCK).ok).toBe(true);
    expect(getGameScenario(orm(), gameIdOf(t))!.npcs.some((n) => n.id === ROSA.id)).toBe(false);
    expect(placeOf(viewOf(t, t.a.memberId), 'market').npcsSeen).toEqual([]);
  });

  it('ISK-242_C5_last_seen_is_where_we_met', async () => {
    const t = await sightingTable();
    expect(playerSightingsOf(orm(), t.a.memberId).map((s) => s.otherMemberId)).toEqual([t.b.memberId]);
    put(t.a.memberId, 'fountain');
    put(t.b.memberId, 'inn');
    learnName(orm(), t.a.memberId, t.b.memberId, 'introduced', CLOCK);
    const may = orm().select().from(character).where(eq(character.memberId, t.b.memberId)).get()!;
    const ref = (server!.db.prepare('select ref from character_presence where member_id = ?').get(t.b.memberId) as { ref: string }).ref;
    const v = viewOf(t, t.a.memberId);
    expect(v.lastSeen).toEqual([{ ref, name: may.name, avatarId: may.avatarId, placeId: 'market', day: 3, phase: 'HESPERION' }]);
    expect(Phase.options).toContain(v.lastSeen[0]!.phase);
    // May now stands at the inn: nowhere in `people` or `lastSeen`.
    expect(v.people).toEqual([]);
    expect(JSON.stringify(v.lastSeen)).not.toContain('inn');
  });

  it('ISK-242_C6_here_is_not_last_seen', async () => {
    const fresh = await startedTable(server!, false);
    expect(viewOf(fresh, fresh.a.memberId).lastSeen).toEqual([]);
  });

  it('ISK-242_C6b_same_place_stays_in_people_only', async () => {
    const t = await sightingTable();
    expect(playerSightingsOf(orm(), t.a.memberId)).toHaveLength(1);
    const v = viewOf(t, t.a.memberId);
    expect(v.you).toEqual({ placeId: 'market' });
    expect(v.people.map((p) => p.placeId)).toEqual(['market']);
    expect(v.lastSeen).toEqual([]);
  });

  it('ISK-242_C7_gm_sees_all_descriptions_and_no_last_seen', async () => {
    const t = await startedTable(server!, true);
    const gameId = gameIdOf(t);
    visitTwice(t, 'market');
    setPhase(t, 'SOLARION');
    put(t.b.memberId, 'market');
    server!.db.prepare('insert into player_sighting (game_id, member_id, other_member_id, place_id, day, phase, at) values (?, ?, ?, ?, 3, ?, ?)').run(gameId, t.a.memberId, t.b.memberId, 'market', 'HESPERION', CLOCK);
    expect(playerSightingsOf(orm(), t.a.memberId)).toHaveLength(1);

    const res = await t.call('GET', '/api/game/map', { token: t.gm!.token });
    expect(res.status).toBe(200);
    const gm = MapView.parse(res.body);
    expect(gm.viewer).toBe('gm');
    expect(gm.places.length).toBeGreaterThan(10);
    for (const p of gm.places) {
      const l = scenarioPlace(t, p.id);
      expect(p.description, p.id).toBe(orNull(l.description));
      expect(p.nowNote, p.id).toBe(orNull(l.dayNote));
    }
    expect(gm.lastSeen).toEqual([]);

    const asKai = MapView.parse((await t.call('GET', `/api/game/map?as=${t.a.memberId}`, { token: t.gm!.token })).body);
    const mine = MapView.parse((await t.call('GET', '/api/game/map', { token: t.a.token })).body);
    expect(asKai.viewingAs?.memberId).toBe(t.a.memberId);
    expect(mine.lastSeen).toHaveLength(1);
    expect(placeOf(mine, 'market').visits).toBe(2);
    expect(asKai.places).toEqual(mine.places);
    expect(asKai.people).toEqual(mine.people);
    expect(asKai.lastSeen).toEqual(mine.lastSeen);
  });

  it('ISK-242_C8_undiscovered_astral_rift_never_appears', async () => {
    const t = await sightingTable();
    put(t.a.memberId, 'fountain');
    // May and Rosa stand in the rift; Kai met both of them there (sightings are written by the turn; here the rows are set directly).
    put(t.b.memberId, 'astral-rift');
    server!.db.prepare('update player_sighting set place_id = ? where member_id = ?').run('astral-rift', t.a.memberId);
    server!.db.prepare('update npc_sighting set place_id = ? where member_id = ? and npc_id = ?').run('astral-rift', t.a.memberId, ROSA.id);
    expect(playerSightingsOf(orm(), t.a.memberId)[0]!.placeId).toBe('astral-rift');
    expect(npcSightingsOf(orm(), t.a.memberId).find((s) => s.npcId === ROSA.id)?.placeId).toBe('astral-rift');
    const text = JSON.stringify(viewOf(t, t.a.memberId));
    expect(text).not.toContain('astral-rift');
    expect(text).not.toContain('มิติพิศวง');
    expect(text).not.toContain(ROSA.name);
    // Once Kai has been to the rift it is on the map.
    put(t.a.memberId, 'astral-rift');
    put(t.a.memberId, 'fountain');
    const after = viewOf(t, t.a.memberId);
    expect(placeOf(after, 'astral-rift').npcsSeen).toEqual([ROSA]);
    expect(after.lastSeen.map((s) => s.placeId)).toEqual(['astral-rift']);
  });

  it('ISK-242_C8_hidden_npc_name_not_sent', async () => {
    const t = await startedTable(server!, false);
    visitTwice(t, 'market');
    const gameId = gameIdOf(t);
    const npc = getGameScenario(orm(), gameId)!.npcs.find((n) => n.id === 'cloaked-man')!;
    const sheet = sheetNpcFor(assets, npc)!;
    expect(sheet.realName).not.toBe(sheet.hiddenName);
    server!.db.prepare('insert into npc_sighting (game_id, member_id, npc_id, place_id, day, phase, at) values (?, ?, ?, ?, 3, ?, ?)').run(gameId, t.a.memberId, npc.id, 'market', 'HESPERION', CLOCK);
    expect(npcSightingsOf(orm(), t.a.memberId).map((s) => s.npcId)).toEqual(['cloaked-man']);
    const hidden = viewOf(t, t.a.memberId);
    expect(placeOf(hidden, 'market').tier).toBe('clear');
    expect(placeOf(hidden, 'market').npcsSeen).toEqual([{ id: 'cloaked-man', name: sheet.hiddenName }]);
    for (const secret of new Set([npc.name, sheet.realName])) expect(JSON.stringify(hidden), secret).not.toContain(secret);
    // Once the player knows the name (nameRevealed on the bond) the real name is shown.
    server!.db.prepare('insert into npc_bond (member_id, npc_id, affinity, name_revealed, updated_at) values (?, ?, 0, 1, ?)').run(t.a.memberId, npc.id, CLOCK);
    expect(placeOf(viewOf(t, t.a.memberId), 'market').npcsSeen).toEqual([{ id: 'cloaked-man', name: sheet.realName }]);
  });

  it('ISK-242_C10_day_note_by_day', async () => {
    const t = await startedTable(server!, false);
    visitTwice(t, 'market');
    setPhase(t, 'SOLARION');
    const market = scenarioPlace(t, 'market');
    expect(market.dayNote).not.toBe(market.nightNote);
    const v = viewOf(t, t.a.memberId);
    expect(v.timeOfDay).toBe('day');
    expect(placeOf(v, 'market').nowNote).toBe(market.dayNote);
  });
});
