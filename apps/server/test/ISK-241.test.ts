import type { RoomServerMessage } from '@isekai/protocol';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase, type OpenedDatabase } from '../src/db/client.ts';
import { deleteGame } from '../src/game/service.ts';
import { ensurePhaseState, savePhaseState } from '../src/room/store.ts';
import { getGameScenario, updateGameScenario } from '../src/scenario/store.ts';
import type { RunningServer } from '../src/server.ts';
import { ASTRAL_PLANE, moveCharacter, npcSightingsOf, placeCharacter, playerSightingsOf, presenceOf, visitsOf } from '../src/visibility/store.ts';
import { makeTempDir } from './helpers.ts';
import { isReady, openRoom, type RoomClient } from './room-client.ts';
import { CLOCK, startedTable, startTestServer, type Table } from './visibility-fixture.ts';

/**
 * ISK-241: what the server remembers per player for the map: how many times each place was reached, which NPC was
 * last seen where, and where each other player was last met. Kai = seat A, May = seat B, the third player = seat C.
 */
describe('ISK-241 map memory: visits and sightings', { timeout: 60_000 }, () => {
  let dir = '';
  let cleanup = () => {};
  let server: RunningServer | undefined;
  const sockets: RoomClient[] = [];

  beforeEach(() => {
    ({ dir, cleanup } = makeTempDir());
  });
  afterEach(async () => {
    await Promise.all(sockets.splice(0).map((s) => s.close()));
    await server?.close();
    server = undefined;
    cleanup();
  });

  const gameIdOf = (t: Table) => (server!.db.prepare('select game_id as id from member where id = ?').get(t.a.memberId) as { id: string }).id;
  const countRows = (table: 'player_sighting' | 'npc_sighting') => (server!.db.prepare(`select count(*) as n from ${table}`).get() as { n: number }).n;

  /** Day 3 HESPERION, turn 1, with the test NPC Rosa at the market; Kai and May at the market, the third player at `third`. */
  async function table(third: string) {
    server = await startTestServer(dir);
    const t = await startedTable(server, false);
    const gameId = gameIdOf(t);
    const scenario = getGameScenario(server.orm, gameId)!;
    const rosa = { ...scenario.npcs[0]!, id: 'rosa', name: 'นายหญิงโรซา', otherNames: [], alias: 'หญิงเจ้าของร้านตลาด', locationId: 'market', schedule: [] };
    expect(updateGameScenario(server.orm, gameId, { ...scenario, npcs: [...scenario.npcs, rosa] }, CLOCK).ok).toBe(true);
    savePhaseState(server.orm, gameId, { ...ensurePhaseState(server.orm, gameId, CLOCK), day: 3, phase: 'HESPERION', turn: 1 }, CLOCK);
    for (const [seat, place] of [[t.a, 'market'], [t.b, 'market'], [t.c, third]] as const) expect(moveCharacter(server.orm, seat.memberId, place, CLOCK)).toBe(true);
    const clients: RoomClient[] = [];
    for (const seat of [t.a, t.b, t.c]) {
      const c = await openRoom(server, { token: seat.token });
      sockets.push(c);
      await c.waitFor(isReady);
      clients.push(c);
    }
    return { t, gameId, clients };
  }

  /** Every player acts once; the turn is resolved when turn 2 opens. */
  async function playTurn(clients: RoomClient[]) {
    for (const [i, c] of clients.entries()) {
      const from = c.messages.length;
      c.action(['ยืนมองรอบตลาด', 'เดินดูของ', 'นั่งพัก'][i]!, 'public');
      expect(await c.waitFor((m) => m.type === 'action_accepted' || m.type === 'action_rejected', from)).toEqual({ type: 'action_accepted' });
    }
    const next = (m: RoomServerMessage) => m.type === 'room' && m.turn === 2 && m.status === 'collecting';
    for (const c of clients) await c.waitFor(next);
  }

  it('ISK-241_C1_visit_count_per_place', () => {
    const opened: OpenedDatabase = openDatabase(join(dir, 'unit.sqlite'));
    try {
      opened.sqlite.prepare('insert into game (id, invite_code, created_at) values (?, ?, ?)').run('g1', 'CODE-g1', 1);
      opened.sqlite.prepare('insert into member (id, game_id, name, name_key, created_at) values (?, ?, ?, ?, ?)').run('kai', 'g1', 'kai', 'kai', 1);
      opened.sqlite.prepare('insert into character (member_id, created_at) values (?, ?)').run('kai', 1);
      placeCharacter(opened.db, 'g1', 'kai', 'fountain', 1);
      expect(visitsOf(opened.db, 'kai')).toEqual({ fountain: 1 });
      expect(moveCharacter(opened.db, 'kai', 'market', 2)).toBe(true);
      expect(moveCharacter(opened.db, 'kai', 'fountain', 3)).toBe(true);
      expect(moveCharacter(opened.db, 'kai', 'market', 4)).toBe(true);
      expect(visitsOf(opened.db, 'kai')).toEqual({ fountain: 2, market: 2 });
    } finally {
      opened.sqlite.close();
    }
  });

  it('ISK-241_C2_players_at_one_place_see_each_other_both_ways', async () => {
    const { t, clients } = await table('church');
    await playTurn(clients);
    const sighting = (otherMemberId: string) => ({ otherMemberId, placeId: 'market', day: 3, phase: 'HESPERION', at: CLOCK });
    expect(playerSightingsOf(server!.orm, t.a.memberId)).toEqual([sighting(t.b.memberId)]);
    expect(playerSightingsOf(server!.orm, t.b.memberId)).toEqual([sighting(t.a.memberId)]);
    expect(playerSightingsOf(server!.orm, t.c.memberId)).toEqual([]);
  });

  it('ISK-241_C3_sighting_keeps_the_place_of_the_meeting', async () => {
    const { t, clients } = await table('church');
    await playTurn(clients);
    expect(moveCharacter(server!.orm, t.b.memberId, 'church', CLOCK)).toBe(true);
    expect(presenceOf(server!.orm, t.b.memberId)!.locationId).toBe('church');
    expect(visitsOf(server!.orm, t.b.memberId).church).toBe(1);
    expect(playerSightingsOf(server!.orm, t.a.memberId)).toEqual([{ otherMemberId: t.b.memberId, placeId: 'market', day: 3, phase: 'HESPERION', at: CLOCK }]);
  });

  it('ISK-241_C4_npc_seen_at_the_place', async () => {
    const { t, clients } = await table('church');
    await playTurn(clients);
    const rosa = (memberId: string) => npcSightingsOf(server!.orm, memberId).find((s) => s.npcId === 'rosa');
    expect(rosa(t.a.memberId)).toEqual({ npcId: 'rosa', placeId: 'market', day: 3, phase: 'HESPERION', at: CLOCK });
    expect(rosa(t.b.memberId)).toEqual({ npcId: 'rosa', placeId: 'market', day: 3, phase: 'HESPERION', at: CLOCK });
    expect(rosa(t.c.memberId)).toBeUndefined();
  });

  it('ISK-241_C5_astral_spirit_is_never_recorded', async () => {
    const { t, clients } = await table(ASTRAL_PLANE);
    await playTurn(clients);
    const met = (memberId: string) => playerSightingsOf(server!.orm, memberId).map((s) => s.otherMemberId);
    expect(met(t.a.memberId)).toEqual([t.b.memberId]);
    expect(met(t.b.memberId)).toEqual([t.a.memberId]);
    expect(met(t.c.memberId)).toEqual([]);
    expect(npcSightingsOf(server!.orm, t.c.memberId).map((s) => s.npcId)).toEqual([]);
    expect(npcSightingsOf(server!.orm, t.a.memberId).map((s) => s.npcId)).toContain('rosa');
  });

  it('ISK-241_C7_delete_game_removes_sightings', async () => {
    const { t, gameId, clients } = await table('church');
    await playTurn(clients);
    expect(playerSightingsOf(server!.orm, t.a.memberId).length).toBe(1);
    expect(countRows('player_sighting')).toBeGreaterThan(0);
    expect(countRows('npc_sighting')).toBeGreaterThan(0);
    deleteGame(server!.orm, gameId, CLOCK);
    expect(countRows('player_sighting')).toBe(0);
    expect(countRows('npc_sighting')).toBe(0);
  });
});
