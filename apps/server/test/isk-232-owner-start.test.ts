import { ApiError, CreateGameResponse, GameView, JoinResponse } from '@isekai/protocol';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadAiConfig } from '../src/ai/config.ts';
import { hashPin } from '../src/auth/pin.ts';
import { startServer, type RunningServer, type ServerOptions } from '../src/server.ts';
import { makeTempDir, seedChosenLoot } from './helpers.ts';
import { caller, CLOCK, CREATE_CODE, type Call } from './visibility-fixture.ts';

/**
 * ISK-232: the game's creator is the room's owner (`ownerMemberId`, `youAreOwner`) and starts the game with
 * POST /api/game/start once everyone is ready; POST /api/game/ready no longer starts an Online / Human GM game.
 * A Single game still starts on its one ready. A kicked owner hands the room to the earliest active player.
 */

const ADMIN_CODE = 'เจ้าของห้อง-isk232';
const AI_WITHOUT_KEY = loadAiConfig({ AI_PROVIDER: 'anthropic' });

interface Seat {
  token: string;
  memberId: string;
}

describe('ISK-232 the owner starts the game', { timeout: 120_000 }, () => {
  let dir = '';
  let cleanup = () => {};
  let server: RunningServer | undefined;
  let call: Call;

  async function boot(options: ServerOptions = {}) {
    server = await startServer(
      { host: '127.0.0.1', port: 0, dbPath: `${dir}/isekai.sqlite`, createCodeHash: await hashPin(CREATE_CODE), adminCodeHash: await hashPin(ADMIN_CODE) },
      { now: () => CLOCK, ai: loadAiConfig({ AI_PROVIDER: 'mock' }), aiLog: () => {}, rng: null, ...options },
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

  /** A lobby game made by ไค; มิน then ต้น join (in that order). Each player has a character and a chosen loot. */
  async function lobby(mode: 'online' | 'single' = 'online') {
    const created = await call('POST', '/api/games', {
      body: { createCode: CREATE_CODE, gameName: 'ห้องของไค', mode, humanGm: false, name: 'ไค', pin: '1234' },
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
    const players = mode === 'single' ? [kai] : [kai, await join('มิน'), await join('ต้น')];
    for (const p of players) {
      server!.db.prepare('insert into character (member_id, created_at) values (?, ?)').run(p.memberId, CLOCK);
      seedChosenLoot(server!.db, p.memberId);
    }
    return { gameId: game.game.id, kai, min: players[1]!, ton: players[2]!, players };
  }

  const ready = (seat: Seat, value = true) => call('POST', '/api/game/ready', { token: seat.token, body: { ready: value } });
  const start = (seat: Seat) => call('POST', '/api/game/start', { token: seat.token });
  const view = async (seat: Seat) => {
    const res = await call('GET', '/api/game', { token: seat.token });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    return GameView.parse(res.body);
  };
  const startedAt = (gameId: string) => (server!.db.prepare('select started_at as t from game where id = ?').get(gameId) as { t: number | null }).t;
  async function readyAll(seats: Seat[]) {
    for (const s of seats) expect((await ready(s)).status).toBe(200);
  }

  it('ISK_232_C1_owner_flag: the creator sees youAreOwner true, a joiner false, both the same ownerMemberId', async () => {
    const t = await lobby();
    const kai = await view(t.kai);
    const min = await view(t.min);
    expect(kai.youAreOwner).toBe(true);
    expect(min.youAreOwner).toBe(false);
    expect(kai.ownerMemberId).toBe(t.kai.memberId);
    expect(min.ownerMemberId).toBe(t.kai.memberId);
  });

  it('ISK_232_C2_ready_no_autostart: everyone ready does not start the game', async () => {
    const t = await lobby();
    await readyAll(t.players);
    const v = await view(t.kai);
    expect(v.members.filter((m) => m.role === 'player').every((m) => m.ready)).toBe(true);
    expect(v.startedAt).toBeNull();
    expect(startedAt(t.gameId)).toBeNull();
  });

  it('ISK_232_C3_owner_starts: everyone ready, ไค starts → 200 and startedAt is set', async () => {
    const t = await lobby();
    await readyAll(t.players);
    const res = await start(t.kai);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(GameView.parse(res.body).startedAt).not.toBeNull();
    expect((await view(t.min)).startedAt).not.toBeNull();
  });

  it('ISK_232_C4_not_owner: มิน start → 403 not_owner, the game does not start', async () => {
    const t = await lobby();
    await readyAll(t.players);
    const res = await start(t.min);
    expect(res.status).toBe(403);
    expect(ApiError.parse(res.body).code).toBe('not_owner');
    expect((await view(t.kai)).startedAt).toBeNull();
  });

  it('ISK_232_C5_not_ready: ต้น not ready, ไค start → 409 not_ready, the game does not start', async () => {
    const t = await lobby();
    await readyAll([t.kai, t.min]);
    const res = await start(t.kai);
    expect(res.status).toBe(409);
    expect(ApiError.parse(res.body).code).toBe('not_ready');
    expect((await view(t.kai)).startedAt).toBeNull();
  });

  it('ISK_232_C6_already_started: start again → 409 game_started, startedAt unchanged', async () => {
    const t = await lobby();
    await readyAll(t.players);
    expect((await start(t.kai)).status).toBe(200);
    const at = startedAt(t.gameId);
    expect(at).not.toBeNull();
    const again = await start(t.kai);
    expect(again.status).toBe(409);
    expect(ApiError.parse(again.body).code).toBe('game_started');
    expect(startedAt(t.gameId)).toBe(at);
  });

  it('ISK_232_C7_single_autostart: Single, its one player ready → the game starts by itself', async () => {
    const t = await lobby('single');
    const res = await ready(t.kai);
    expect(res.status).toBe(200);
    expect(GameView.parse(res.body).startedAt).not.toBeNull();
    expect(startedAt(t.gameId)).not.toBeNull();
  });

  it('ISK_232_C8_owner_kicked: the admin kicks ไค → owner = มิน (joined before ต้น) and มิน can start', async () => {
    const t = await lobby();
    await readyAll(t.players);
    const session = await call('POST', '/api/admin/session', { body: { code: ADMIN_CODE } });
    expect(session.status).toBe(200);
    const admin = (session.body as { token: string }).token;
    const kicked = await call('POST', `/api/admin/games/${t.gameId}/members/${t.kai.memberId}/kick`, { token: admin });
    expect(kicked.status, JSON.stringify(kicked.body)).toBe(200);
    const min = await view(t.min);
    expect(min.ownerMemberId).toBe(t.min.memberId);
    expect(min.youAreOwner).toBe(true);
    expect((await view(t.ton)).youAreOwner).toBe(false);
    const res = await start(t.min);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(startedAt(t.gameId)).not.toBeNull();
  });

  it('ISK_232_C9_ai_not_ready: everyone ready, ไค start while the AI GM is not ready → 503 ai_not_ready, no start', async () => {
    const t = await lobby();
    await readyAll(t.players);
    await server!.close();
    await boot({ ai: AI_WITHOUT_KEY });
    const res = await start(t.kai);
    expect(res.status).toBe(503);
    expect(ApiError.parse(res.body).code).toBe('ai_not_ready');
    expect(startedAt(t.gameId)).toBeNull();
  });
});
