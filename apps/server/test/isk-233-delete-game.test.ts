import { createHash } from 'node:crypto';
import { CreateGameResponse, JoinResponse } from '@isekai/protocol';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadAiConfig } from '../src/ai/config.ts';
import { hashPin } from '../src/auth/pin.ts';
import { startServer, type RunningServer } from '../src/server.ts';
import { makeTempDir, seedChosenLoot } from './helpers.ts';
import { openRoom } from './room-client.ts';
import { caller, CLOCK, CREATE_CODE, type Call } from './visibility-fixture.ts';

/**
 * ISK-233: the room's owner deletes a game that has not started (DELETE /api/game). Every session of the game is
 * remembered by its hash first, so an old token gets 410 `game_deleted` (not 401), also after a restart; the lobby
 * sockets get `room_deleted` and are closed.
 */

interface Seat {
  token: string;
  memberId: string;
}

const code = (body: unknown) => (body as { code?: string } | undefined)?.code;

describe('ISK-233 the owner deletes a game before it starts', { timeout: 120_000 }, () => {
  let dir = '';
  let cleanup = () => {};
  let server: RunningServer | undefined;
  let call: Call;

  async function boot() {
    server = await startServer(
      { host: '127.0.0.1', port: 0, dbPath: `${dir}/isekai.sqlite`, createCodeHash: await hashPin(CREATE_CODE) },
      { now: () => CLOCK, ai: loadAiConfig({ AI_PROVIDER: 'mock' }), aiLog: () => {}, rng: null },
    );
    call = caller(server);
  }

  beforeEach(async () => {
    ({ dir, cleanup } = makeTempDir());
    await boot();
  });

  afterEach(async () => {
    await server?.close();
    server = undefined;
    cleanup();
  });

  /** A lobby game made by ไค (the owner); มิน then ต้น join. Each player has a character and a chosen loot. */
  async function lobby() {
    const created = await call('POST', '/api/games', {
      body: { createCode: CREATE_CODE, gameName: 'ห้องของไค', mode: 'online', humanGm: false, name: 'ไค', pin: '1234' },
    });
    expect(created.status, JSON.stringify(created.body)).toBe(200);
    const game = CreateGameResponse.parse(created.body);
    const kai: Seat = { token: game.token, memberId: game.member.id };
    const join = async (name: string): Promise<Seat> => {
      const res = await call('POST', '/api/join', { body: { inviteCode: game.game.inviteCode, name, pin: '1111' } });
      expect(res.status, JSON.stringify(res.body)).toBe(200);
      const joined = JoinResponse.parse(res.body);
      return { token: joined.token, memberId: joined.member.id };
    };
    const players = [kai, await join('มิน'), await join('ต้น')];
    for (const p of players) {
      server!.db.prepare('insert into character (member_id, created_at) values (?, ?)').run(p.memberId, CLOCK);
      seedChosenLoot(server!.db, p.memberId);
    }
    return { gameId: game.game.id, kai, min: players[1]!, ton: players[2]!, players };
  }

  const del = (seat: Seat) => call('DELETE', '/api/game', { token: seat.token });
  const gameRows = (gameId: string) => (server!.db.prepare('select count(*) as n from game where id = ?').get(gameId) as { n: number }).n;

  it('ISK-233_C1_owner_deletes: ไค DELETE /api/game before the start → 204 and the game row is gone', async () => {
    const t = await lobby();
    expect(gameRows(t.gameId)).toBe(1);
    const res = await del(t.kai);
    expect(res.status, JSON.stringify(res.body)).toBe(204);
    expect(gameRows(t.gameId)).toBe(0);
  });

  it('ISK-233_C2_not_owner: มิน DELETE → 403 not_owner, the game stays', async () => {
    const t = await lobby();
    const res = await del(t.min);
    expect(res.status).toBe(403);
    expect(code(res.body)).toBe('not_owner');
    expect(gameRows(t.gameId)).toBe(1);
  });

  it('ISK-233_C3_started: the game has started, ไค DELETE → 409 game_started, the game stays', async () => {
    const t = await lobby();
    for (const p of t.players) expect((await call('POST', '/api/game/ready', { token: p.token, body: { ready: true } })).status).toBe(200);
    expect((await call('POST', '/api/game/start', { token: t.kai.token })).status).toBe(200);
    const res = await del(t.kai);
    expect(res.status).toBe(409);
    expect(code(res.body)).toBe('game_started');
    expect(gameRows(t.gameId)).toBe(1);
  });

  it('ISK-233_C4_old_token_410: after the delete มิน GET /api/game with the old token → 410 game_deleted (not 401)', async () => {
    const t = await lobby();
    expect((await call('GET', '/api/game', { token: t.min.token })).status).toBe(200);
    expect((await del(t.kai)).status).toBe(204);
    const res = await call('GET', '/api/game', { token: t.min.token });
    expect(res.status).toBe(410);
    expect(code(res.body)).toBe('game_deleted');
  });

  it('ISK-233_C5_ws_room_deleted: มิน on the lobby socket gets room_deleted, then the socket closes', async () => {
    const t = await lobby();
    const ws = await openRoom(server!, { token: t.min.token, lobby: true });
    // The lobby socket is joined once a ready event reaches it (capped retries).
    for (let i = 0; i < 20 && !ws.messages.some((m) => m.type === 'lobby_ready'); i++) {
      expect((await call('POST', '/api/game/ready', { token: t.kai.token, body: { ready: true } })).status).toBe(200);
      await new Promise((r) => setTimeout(r, 25));
    }
    expect(ws.messages.some((m) => m.type === 'lobby_ready')).toBe(true);
    expect((await del(t.kai)).status).toBe(204);
    const deleted = await ws.waitFor((m) => m.type === 'room_deleted');
    expect(deleted).toEqual({ type: 'room_deleted' });
    const closed = await ws.closed;
    expect(closed.code).toBe(4011);
    expect(ws.messages.filter((m) => m.type === 'room_deleted')).toHaveLength(1);
  });

  it('ISK-233_C8_restart_still_410: after a restart (same DB) มิน still gets 410; the table keeps only token hashes', async () => {
    const t = await lobby();
    expect((await del(t.kai)).status).toBe(204);
    await server!.close();
    await boot();
    const res = await call('GET', '/api/game', { token: t.min.token });
    expect(res.status).toBe(410);
    expect(code(res.body)).toBe('game_deleted');
    const rows = server!.db.prepare('select token_hash as h, deleted_at as at from deleted_game_session order by token_hash').all() as { h: string; at: number }[];
    const sha = (token: string) => createHash('sha256').update(token).digest('hex');
    expect(rows.map((r) => r.h)).toEqual(t.players.map((p) => sha(p.token)).sort());
    expect(rows.every((r) => r.at === CLOCK)).toBe(true);
    const stored = JSON.stringify(server!.db.prepare('select * from deleted_game_session').all());
    for (const p of t.players) expect(stored).not.toContain(p.token);
  });
});
