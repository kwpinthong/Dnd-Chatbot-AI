import { ApiError, CreateGameResponse, JoinResponse, MeResponse } from '@isekai/protocol';
import Database from 'better-sqlite3';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadAiConfig } from '../src/ai/config.ts';
import { migrationsFolder } from '../src/db/client.ts';
import { member } from '../src/db/schema.ts';
import { memberInRound } from '../src/game/service.ts';
import { startServer, type RunningServer } from '../src/server.ts';
import { makeTempDir } from './helpers.ts';

/** ISK-259: no player PIN any more: invite code + name is the seat (join, create, back from another device). */

const START = Date.UTC(2026, 11, 14, 13, 0, 0);
const journal = JSON.parse(readFileSync(join(migrationsFolder, 'meta', '_journal.json'), 'utf8')) as { entries: { idx: number; tag: string }[] };
/** The migrations up to 0065 (the last one before ISK-259). */
const BEFORE_ISK_259 = journal.entries.findIndex((e) => e.tag === '0065_deleted_game_session') + 1;

describe('ISK-259 join with the room code + name, no PIN', { timeout: 60_000 }, () => {
  let dir = '';
  let cleanup = () => {};
  let server: RunningServer | undefined;
  let clock = START;

  beforeEach(() => {
    ({ dir, cleanup } = makeTempDir());
    clock = START;
  });
  afterEach(async () => {
    await server?.close();
    server = undefined;
    cleanup();
  });

  async function start(dbPath = join(dir, 'isekai.sqlite')) {
    server = await startServer({ host: '127.0.0.1', port: 0, dbPath }, { now: () => clock, ai: loadAiConfig({ AI_PROVIDER: 'mock' }), aiLog: () => {}, rng: null });
    return server;
  }

  function seedGame(s: RunningServer, inviteCode: string, id = `game-${inviteCode}`, previousGameId: string | null = null) {
    s.db.prepare('insert into game (id, invite_code, previous_game_id, created_at) values (?, ?, ?, ?)').run(id, inviteCode, previousGameId, clock);
    return id;
  }

  async function post(s: RunningServer, path: string, body: unknown) {
    const res = await fetch(`${s.url}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    return { status: res.status, body: (await res.json()) as unknown };
  }
  const joinAs = (s: RunningServer, body: unknown) => post(s, '/api/join', body);

  async function me(s: RunningServer, token: string) {
    const res = await fetch(`${s.url}/api/me`, { headers: { authorization: `Bearer ${token}` } });
    return { status: res.status, body: (await res.json()) as unknown };
  }

  const membersOf = (s: RunningServer, gameId: string) =>
    s.db.prepare('select id, name from member where game_id = ? order by created_at, rowid').all(gameId) as { id: string; name: string }[];
  const columnsOf = (db: Database.Database, table: string) => (db.prepare(`pragma table_info(${table})`).all() as { name: string }[]).map((c) => c.name);

  it('ISK-259_C1_first_join_no_pin', async () => {
    const s = await start();
    const gameId = seedGame(s, 'K7Q2MX');

    const res = await joinAs(s, { inviteCode: 'k7q-2mx', name: 'ไค' });

    expect(res.status, JSON.stringify(res.body)).toBe(200);
    const body = JoinResponse.parse(res.body);
    expect(body.created).toBe(true);
    expect(body.token.length).toBeGreaterThan(0);
    expect(membersOf(s, gameId)).toEqual([{ id: body.member.id, name: 'ไค' }]);
    expect(columnsOf(s.db, 'member')).toContain('name_key');
    expect(columnsOf(s.db, 'member')).not.toContain('pin_hash');
  });

  it('ISK-259_C2_same_name_same_member', async () => {
    const s = await start();
    const gameId = seedGame(s, 'K7Q2MX');
    const first = JoinResponse.parse((await joinAs(s, { inviteCode: 'K7Q2MX', name: 'ไค' })).body);

    const res = await joinAs(s, { inviteCode: 'K7Q2MX', name: ' ไค ' });

    expect(res.status, JSON.stringify(res.body)).toBe(200);
    const second = JoinResponse.parse(res.body);
    expect(second.created).toBe(false);
    expect(second.member.id).toBe(first.member.id);
    expect(second.token).not.toBe(first.token);
    expect(membersOf(s, gameId)).toHaveLength(1);
    const old = await me(s, first.token);
    expect(old.status).toBe(200);
    expect(MeResponse.parse(old.body).member.id).toBe(first.member.id);
  });

  it('ISK-259_C3_old_body_with_pin', async () => {
    const s = await start();
    const gameId = seedGame(s, 'K7Q2MX');

    const withPin = await joinAs(s, { inviteCode: 'K7Q2MX', name: 'ไค', pin: '1234' });
    expect(withPin.status, JSON.stringify(withPin.body)).toBe(200);
    expect(JoinResponse.parse(withPin.body).created).toBe(true);

    const without = await joinAs(s, { inviteCode: 'K7Q2MX', name: 'ไค' });
    expect(without.status, JSON.stringify(without.body)).toBe(200);
    expect(JoinResponse.parse(without.body).member.id).toBe(JoinResponse.parse(withPin.body).member.id);
    expect(membersOf(s, gameId)).toHaveLength(1);
  });

  it('ISK-259_C4_kicked_name_refused', async () => {
    const s = await start();
    // kicked in this room
    const here = seedGame(s, 'K7Q2MX');
    const min = JoinResponse.parse((await joinAs(s, { inviteCode: 'K7Q2MX', name: 'มิน' })).body);
    s.db.prepare('update member set kicked_at = ? where id = ?').run(clock, min.member.id);
    expect((s.db.prepare('select kicked_at as k from member where id = ?').get(min.member.id) as { k: number | null }).k).toBe(clock);

    const again = await joinAs(s, { inviteCode: 'K7Q2MX', name: 'มิน' });
    expect(again.status, JSON.stringify(again.body)).toBe(403);
    expect(ApiError.parse(again.body).code).toBe('kicked');
    expect(membersOf(s, here)).toEqual([{ id: min.member.id, name: 'มิน' }]);

    // kicked in the room's earlier round; the code now belongs to the next round
    const round1 = seedGame(s, 'OLD111', 'round-1');
    const old = JoinResponse.parse((await joinAs(s, { inviteCode: 'OLD111', name: 'มิน' })).body);
    s.db.prepare('update member set kicked_at = ? where id = ?').run(clock, old.member.id);
    const round2 = seedGame(s, 'NEW222', 'round-2', round1);

    const later = await joinAs(s, { inviteCode: 'NEW222', name: 'มิน' });
    expect(later.status, JSON.stringify(later.body)).toBe(403);
    expect(ApiError.parse(later.body).code).toBe('kicked');
    expect(membersOf(s, round2)).toEqual([]);
  });

  it('ISK-259_C5_no_lockout', async () => {
    const s = await start();
    seedGame(s, 'K7Q2MX');
    const first = JoinResponse.parse((await joinAs(s, { inviteCode: 'K7Q2MX', name: 'ไค' })).body);

    const statuses: number[] = [];
    for (let i = 0; i < 10; i++) {
      clock += 5_000; // 10 joins inside one minute
      const res = await joinAs(s, { inviteCode: 'K7Q2MX', name: 'ไค' });
      statuses.push(res.status);
      if (res.status === 200) expect(JoinResponse.parse(res.body).member.id).toBe(first.member.id);
    }
    expect(clock - START).toBeLessThan(60_000);
    expect(statuses).toEqual(Array(10).fill(200));
    expect(statuses).not.toContain(429);

    const codes = ApiError.options.map((o) => o.shape.code.value as string);
    expect(codes).toContain('kicked');
    expect(codes).not.toContain('wrong_pin');
    expect(codes).not.toContain('locked');
  });

  it('ISK-259_C6_create_without_pin', async () => {
    const s = await start();

    const res = await post(s, '/api/games', { gameName: 'หุบเขาเถ้าถ่าน', mode: 'online', humanGm: false, name: 'ไค' });

    expect(res.status, JSON.stringify(res.body)).toBe(201);
    const created = CreateGameResponse.parse(res.body);
    expect(created.token.length).toBeGreaterThan(0);
    expect(created.game.name).toBe('หุบเขาเถ้าถ่าน');
    const back = await joinAs(s, { inviteCode: created.game.inviteCode, name: 'ไค' });
    expect(back.status, JSON.stringify(back.body)).toBe(200);
    const joined = JoinResponse.parse(back.body);
    expect(joined.created).toBe(false);
    expect(joined.member.id).toBe(created.member.id);
  });

  it('ISK-259_C7_next_round_by_name_key', async () => {
    const s = await start();
    const res = await post(s, '/api/games', { gameName: 'หุบเขาเถ้าถ่าน', mode: 'online', humanGm: false, name: 'ไค' });
    const created = CreateGameResponse.parse(res.body);
    // The next round's 'ไค' row was not copied from the old one (made on its own): only the name key ties them.
    const round2 = seedGame(s, 'NEXT22', 'round-2', created.game.id);
    s.db.prepare('insert into member (id, game_id, name, name_key, role, created_at) values (?, ?, ?, ?, ?, ?)').run('kai-2', round2, 'ไค', 'ไค', 'player', clock);

    const mine = s.orm.select().from(member).where(eq(member.id, created.member.id)).get()!;
    const found = memberInRound(s.orm, mine, round2);

    expect(found?.id).toBe('kai-2');
    expect(found?.nameKey).toBe(mine.nameKey);
  });

  it('ISK-259_C8_migration_drops_pin', async () => {
    const dbPath = join(dir, 'isekai.sqlite');
    const partial = join(dir, 'drizzle-partial');
    mkdirSync(join(partial, 'meta'), { recursive: true });
    const entries = journal.entries.slice(0, BEFORE_ISK_259);
    for (const e of entries) copyFileSync(join(migrationsFolder, `${e.tag}.sql`), join(partial, `${e.tag}.sql`));
    writeFileSync(join(partial, 'meta', '_journal.json'), JSON.stringify({ ...journal, entries }));
    const sqlite = new Database(dbPath);
    migrate(drizzle(sqlite), { migrationsFolder: partial });
    sqlite.prepare('insert into game (id, invite_code, created_at) values (?, ?, ?)').run('g1', 'K7Q2MX', 1);
    sqlite
      .prepare('insert into member (id, game_id, name, name_key, pin_hash, locked_until, created_at) values (?, ?, ?, ?, ?, ?, ?)')
      .run('m1', 'g1', 'ไค', 'ไค', 'scrypt$1$1$1$c2FsdA==$aGFzaA==', 99, 2);
    sqlite.prepare('insert into pin_failure (member_id, at) values (?, ?)').run('m1', 3);
    sqlite.prepare('insert into session (token_hash, member_id, created_at, expires_at) values (?, ?, ?, ?)').run('t1', 'm1', 3, 4);
    sqlite.prepare('insert into character (member_id, created_at) values (?, ?)').run('m1', 5);
    expect(columnsOf(sqlite, 'member')).toContain('pin_hash');
    sqlite.close();

    const s = await start(dbPath);

    expect(s.migrationsApplied).toBe(journal.entries.length - BEFORE_ISK_259);
    expect(s.migrationsApplied).toBeGreaterThan(0);
    expect(s.db.prepare('select id, game_id, name, name_key, role, kicked_at from member').all()).toEqual([
      { id: 'm1', game_id: 'g1', name: 'ไค', name_key: 'ไค', role: 'player', kicked_at: null },
    ]);
    expect(s.db.prepare('select token_hash, member_id from session').all()).toEqual([{ token_hash: 't1', member_id: 'm1' }]);
    expect(s.db.prepare('select member_id from character').all()).toEqual([{ member_id: 'm1' }]);
    expect(s.db.prepare("select name from sqlite_master where type = 'table' and name = 'pin_failure'").all()).toEqual([]);
    expect(columnsOf(s.db, 'member')).not.toContain('pin_hash');
    expect(columnsOf(s.db, 'member')).not.toContain('locked_until');
  });
});
