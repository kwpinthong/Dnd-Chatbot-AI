import { ApiError, JoinResponse, MeResponse } from '@isekai/protocol';
import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { startServer, type RunningServer } from '../src/server.ts';
import { makeTempDir } from './helpers.ts';

describe('POST /api/join (invite code + name; ISK-259: no PIN)', { timeout: 30_000 }, () => {
  let dataDir = '';
  let cleanup = () => {};
  let server: RunningServer | undefined;
  let clock = Date.UTC(2026, 10, 21, 12, 0, 0);

  beforeEach(() => {
    ({ dir: dataDir, cleanup } = makeTempDir());
    clock = Date.UTC(2026, 10, 21, 12, 0, 0);
  });

  afterEach(async () => {
    await server?.close();
    server = undefined;
    cleanup();
  });

  async function start() {
    server = await startServer({ host: '127.0.0.1', port: 0, dbPath: `${dataDir}/isekai.sqlite` }, { now: () => clock });
    return server;
  }

  async function restart() {
    await server?.close();
    return start();
  }

  /** Games are created by GEN-025; here they are seeded straight into the table. */
  function seedGame(running: RunningServer, inviteCode: string, id = `game-${inviteCode}`) {
    running.db.prepare('insert into game (id, invite_code, created_at) values (?, ?, ?)').run(id, inviteCode, clock);
    return id;
  }

  async function join(running: RunningServer, body: unknown) {
    const res = await fetch(`${running.url}/api/join`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    return { status: res.status, headers: res.headers, body: (await res.json()) as unknown };
  }

  async function me(running: RunningServer, token: string | undefined) {
    const res = await fetch(`${running.url}/api/me`, {
      headers: token === undefined ? {} : { authorization: `Bearer ${token}` },
    });
    return { status: res.status, body: (await res.json()) as unknown };
  }

  const memberCount = (running: RunningServer) =>
    (running.db.prepare('select count(*) as n from member').get() as { n: number }).n;

  it('C1: a right invite code and a new name create a member and log in', async () => {
    const running = await start();
    const gameId = seedGame(running, 'K7Q2MX');

    const res = await join(running, { inviteCode: 'K7Q2MX', name: 'นก' });

    expect(res.status).toBe(200);
    const body = JoinResponse.parse(res.body);
    expect(body.created).toBe(true);
    expect(body.member).toMatchObject({ gameId, name: 'นก' });
    expect(memberCount(running)).toBe(1);

    const session = await me(running, body.token);
    expect(session.status).toBe(200);
    expect(MeResponse.parse(session.body).member).toEqual(body.member);
  });

  it('C2: the same name logs in as the same member', async () => {
    const running = await start();
    seedGame(running, 'K7Q2MX');
    const first = JoinResponse.parse((await join(running, { inviteCode: 'K7Q2MX', name: 'Nok' })).body);

    // Same player typed differently: case, spaces and a dashed lower-case code.
    const res = await join(running, { inviteCode: 'k7q-2mx', name: '  nok ' });

    expect(res.status).toBe(200);
    const second = JoinResponse.parse(res.body);
    expect(second.created).toBe(false);
    expect(second.member.id).toBe(first.member.id);
    expect(second.member.name).toBe('Nok');
    expect(second.token).not.toBe(first.token);
    expect(memberCount(running)).toBe(1);
    expect(MeResponse.parse((await me(running, second.token)).body).member.id).toBe(first.member.id);
  });

  it('C2: the same name in another game is a different member', async () => {
    const running = await start();
    seedGame(running, 'AAAAAA');
    seedGame(running, 'BBBBBB');
    const a = JoinResponse.parse((await join(running, { inviteCode: 'AAAAAA', name: 'นก' })).body);

    const b = JoinResponse.parse((await join(running, { inviteCode: 'BBBBBB', name: 'นก' })).body);

    expect(b.created).toBe(true);
    expect(b.member.id).not.toBe(a.member.id);
  });

  it('C5: an invite code that does not exist answers "ไม่พบเกม"', async () => {
    const running = await start();
    seedGame(running, 'K7Q2MX');

    const res = await join(running, { inviteCode: 'ZZZZZZ', name: 'นก' });

    expect(res.status).toBe(404);
    const body = ApiError.parse(res.body);
    expect(body.code).toBe('game_not_found');
    expect(body.message).toContain('ไม่พบเกม');
    expect(memberCount(running)).toBe(0);
  });

  it.each([
    ['an empty name', { name: '' }, 'name'],
    ['a name over 32 characters', { name: 'x'.repeat(33) }, 'name'],
  ])('C6: %s is refused with the field named', async (_label, patch, field) => {
    const running = await start();
    seedGame(running, 'K7Q2MX');

    const res = await join(running, { inviteCode: 'K7Q2MX', ...patch });

    expect(res.status).toBe(400);
    const body = ApiError.parse(res.body);
    expect(body.code).toBe('invalid_input');
    expect(Object.keys((body as { fields: object }).fields)).toEqual([field]);
    expect(memberCount(running)).toBe(0);
  });

  it('C6: a request with no JSON body names every field', async () => {
    const running = await start();

    const res = await fetch(`${running.url}/api/join`, { method: 'POST' });

    expect(res.status).toBe(400);
    const body = ApiError.parse(await res.json());
    expect(Object.keys((body as { fields: object }).fields).sort()).toEqual(['inviteCode', 'name']);
  });

  it('C7: the session survives a server restart', async () => {
    const running = await start();
    seedGame(running, 'K7Q2MX');
    const joined = JoinResponse.parse((await join(running, { inviteCode: 'K7Q2MX', name: 'นก' })).body);

    const restarted = await restart();
    const res = await me(restarted, joined.token);

    expect(res.status).toBe(200);
    expect(MeResponse.parse(res.body).member).toEqual(joined.member);
  });

  it('C7: GET /api/me refuses a missing, unknown or expired token', async () => {
    const running = await start();
    seedGame(running, 'K7Q2MX');
    const joined = JoinResponse.parse((await join(running, { inviteCode: 'K7Q2MX', name: 'นก' })).body);

    expect((await me(running, undefined)).status).toBe(401);
    expect((await me(running, 'not-a-real-token')).status).toBe(401);

    clock = Date.parse(joined.expiresAt);
    const expired = await me(running, joined.token);
    expect(expired.status).toBe(401);
    // ISK-021: a sent token the server no longer knows is session_expired.
    expect(ApiError.parse(expired.body).code).toBe('session_expired');
  });

  it('POST /api/logout ends the session on the server', async () => {
    const running = await start();
    seedGame(running, 'K7Q2MX');
    const joined = JoinResponse.parse((await join(running, { inviteCode: 'K7Q2MX', name: 'นก' })).body);

    const res = await fetch(`${running.url}/api/logout`, {
      method: 'POST',
      headers: { authorization: `Bearer ${joined.token}` },
    });

    expect(res.status).toBe(204);
    expect((await me(running, joined.token)).status).toBe(401);
  });

  it('C8: the session table holds no plain token', async () => {
    const running = await start();
    seedGame(running, 'K7Q2MX');
    const joined = JoinResponse.parse((await join(running, { inviteCode: 'K7Q2MX', name: 'นก' })).body);
    await running.close();
    server = undefined;

    const db = new Database(`${dataDir}/isekai.sqlite`, { readonly: true });
    try {
      const members = db.prepare('select * from member').all() as Record<string, unknown>[];
      const sessions = db.prepare('select * from session').all() as Record<string, unknown>[];
      expect(members).toHaveLength(1);
      expect(sessions).toHaveLength(1);
      const cells = [...members, ...sessions].flatMap((row) => Object.values(row).map(String));
      expect(cells.some((cell) => cell.includes(joined.token))).toBe(false);
    } finally {
      db.close();
    }
  });
});
