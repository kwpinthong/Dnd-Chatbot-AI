// ISK-238: the Human GM removes a working curse from a player or an NPC; the log keeps who did it, the player only sees it gone.
import { CharacterResponse, GmConsoleResponse, GmLogResponse } from '@isekai/protocol';
import { afterEach, describe, expect, it } from 'vitest';
import type { RunningServer } from '../src/server.ts';
import { gameStatus } from '../src/db/schema.ts';
import { ensurePhaseState, savePhaseState } from '../src/room/store.ts';
import { getGameScenario } from '../src/scenario/store.ts';
import { makeTempDir } from './helpers.ts';
import { CLOCK, startedTable, startTestServer, type Table } from './visibility-fixture.ts';

const VENOM = 'Venom of Despair';
const FEAR = 'หวาดกลัว';

describe('ISK-238 GM removes a curse', { timeout: 60_000 }, () => {
  let cleanup = () => {};
  let server: RunningServer | undefined;

  afterEach(async () => {
    await server?.close();
    server = undefined;
    cleanup();
  });

  async function boot() {
    const made = makeTempDir();
    cleanup = made.cleanup;
    server = await startTestServer(made.dir);
    const t = await startedTable(server, true);
    // ไค = A.
    server.db.prepare('update character set name = ? where member_id = ?').run('ไค', t.a.memberId);
    const gameId = (server.db.prepare('select game_id from member where id = ?').get(t.a.memberId) as { game_id: string }).game_id;
    const npc = getGameScenario(server.orm, gameId)!.npcs[0]!;
    // The game is on turn index 1 (day 1 EOSORIA turn 2); the curse works on turns 1..4.
    savePhaseState(server.orm, gameId, { ...ensurePhaseState(server.orm, gameId, CLOCK), day: 1, phase: 'EOSORIA', turn: 2 }, CLOCK);
    for (const holder of [{ holderKind: 'player' as const, holderId: t.a.memberId }, { holderKind: 'npc' as const, holderId: npc.id }]) {
      server.orm.insert(gameStatus).values({ gameId, ...holder, source: VENOM, label: FEAR, value: -3, fromTurn: 1, untilTurn: 4, castBy: t.b.memberId, updatedAt: CLOCK }).run();
    }
    return { t, gameId, npc };
  }

  const consoleOf = async (t: Table) => {
    const res = await t.call('GET', '/api/game/gm/console', { token: t.gm!.token });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    return GmConsoleResponse.parse(res.body);
  };
  const kaiCurses = async (t: Table) => (await consoleOf(t)).characters.find((c) => c.memberId === t.a.memberId)!.curses;
  const statusesOf = async (t: Table) => CharacterResponse.parse((await t.call('GET', '/api/game/character', { token: t.a.token })).body).character!.statuses.map((s) => s.label);
  const remove = (t: Table, id: string, token = t.gm!.token) => t.call('POST', '/api/game/gm/curse/remove', { token, body: { id } });
  const logOf = async (t: Table) => GmLogResponse.parse((await t.call('GET', '/api/game/gm/log', { token: t.gm!.token })).body).overrides;

  it('ISK-238_C1_remove_player_curse', async () => {
    const { t } = await boot();
    const id = `player:${t.a.memberId}:${VENOM}`;
    expect((await kaiCurses(t)).map((c) => c.id)).toEqual([id]);
    expect(await statusesOf(t)).toContain(FEAR);
    const res = await remove(t, id);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(await kaiCurses(t)).toEqual([]);
    expect(await statusesOf(t)).not.toContain(FEAR);
  });

  it('ISK-238_C2_remove_npc_curse', async () => {
    const { t, npc } = await boot();
    const id = `npc:${npc.id}:${VENOM}`;
    expect((await consoleOf(t)).npcs!.find((n) => n.npcId === npc.id)!.curses.map((c) => c.id)).toEqual([id]);
    expect((await remove(t, id)).status).toBe(200);
    expect((await consoleOf(t)).npcs!.find((n) => n.npcId === npc.id)).toBeUndefined();
    // The player's curse of the same source stays.
    expect((await kaiCurses(t)).map((c) => c.source)).toEqual([VENOM]);
  });

  it('ISK-238_C3_logged', async () => {
    const { t } = await boot();
    const before = (await logOf(t)).length;
    expect((await remove(t, `player:${t.a.memberId}:${VENOM}`)).status).toBe(200);
    const log = await logOf(t);
    expect(log.length).toBe(before + 1);
    expect(log.at(-1)).toMatchObject({
      kind: 'adjust',
      gmMemberId: t.gm!.memberId,
      target: `${t.a.memberId}.curse.${VENOM}`,
      before: { label: FEAR, value: -3, turnsLeft: 4 },
      after: null,
      reason: 'GM ถอนสถานะ',
    });
  });

  it('ISK-238_C4_errors', async () => {
    const { t, gameId } = await boot();
    const id = `player:${t.a.memberId}:${VENOM}`;
    // Not there at all.
    expect((await remove(t, `player:${t.a.memberId}:Mist of Confusion`)).status).toBe(404);
    // A player calls: 403 and the curse stays.
    expect((await remove(t, id, t.b.token)).status).toBe(403);
    expect((await remove(t, id, t.a.token)).status).toBe(403);
    expect(await statusesOf(t)).toContain(FEAR);
    // Removed already: 404.
    expect((await remove(t, id)).status).toBe(200);
    expect((await remove(t, id)).status).toBe(404);
    // Game over: 409, the NPC curse stays.
    const state = ensurePhaseState(server!.orm, gameId, CLOCK);
    savePhaseState(server!.orm, gameId, { ...state, status: 'game_over' }, CLOCK);
    const npcId = `npc:${getGameScenario(server!.orm, gameId)!.npcs[0]!.id}:${VENOM}`;
    expect((await remove(t, npcId)).status).toBe(409);
    expect(server!.db.prepare('select count(*) as n from game_status where game_id = ? and holder_kind = ?').get(gameId, 'npc')).toEqual({ n: 1 });
  });

  it('ISK-238_C8_player_not_told', async () => {
    const { t } = await boot();
    expect(await statusesOf(t)).toContain(FEAR);
    expect((await remove(t, `player:${t.a.memberId}:${VENOM}`)).status).toBe(200);
    expect((await logOf(t)).at(-1)!.reason).toBe('GM ถอนสถานะ');
    const res = await t.call('GET', '/api/game/character', { token: t.a.token });
    expect(res.status).toBe(200);
    const text = JSON.stringify(res.body);
    expect(text).not.toMatch(/ถอน|GM|curse/);
    expect(await statusesOf(t)).not.toContain(FEAR);
  });
});
