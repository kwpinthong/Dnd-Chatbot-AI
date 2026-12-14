import { CharacterResponse, CreateGameResponse, JoinResponse, PlayerStyleResponse, STYLE_TAG_LABELS, styleTagLabel } from '@isekai/protocol';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadGameAssets } from '../src/assets/load.ts';
import { parseWeatherVerbBoost, tagVocabulary } from '../src/assets/tags.ts';
import { migrationsFolder } from '../src/db/client.ts';
import { buildStyles, playerKeyOf, profileOf, styleContextFor } from '../src/learning/style.ts';
import { ensurePhaseState, recordAction, savePhaseState } from '../src/room/store.ts';
import { startServer, type RunningServer } from '../src/server.ts';
import { makeTempDir, seedChosenLoot } from './helpers.ts';
import { caller, CLOCK, CREATE_CODE, DARIN, LIN, MEKHA, readyAll, startTestServer, type Call } from './visibility-fixture.ts';

/** ISK-235: "สไตล์ของฉัน" one line per verb ("จาก n เกม"), each switched on/off or deleted on its own. */
const CODE = 'ab12-cd34';
const OTHER = 'nok-2026';
const PERIODS = ['EOSORIA', 'SOLARION', 'HESPERION', 'NOCTHERION'] as const;

interface Seat {
  token: string;
  memberId: string;
}

describe('ISK-235 style items', { timeout: 120_000 }, () => {
  let cleanup = () => {};
  let server: RunningServer | undefined;

  beforeEach(async () => {
    const tmp = makeTempDir();
    cleanup = tmp.cleanup;
    server = await startTestServer(tmp.dir);
  });
  afterEach(async () => {
    await server?.close();
    server = undefined;
    cleanup();
  });

  /** A started game: A owns it, B joins with `bCode`, C with no code. */
  async function table(bCode: string = CODE): Promise<{ call: Call; gameId: string; b: Seat }> {
    const call = caller(server!);
    const created = await call('POST', '/api/games', { body: { createCode: CREATE_CODE, gameName: 'เมืองก่อนอุกกาบาต', mode: 'online', humanGm: false, name: 'นก', pin: '1234' } });
    expect(created.status, JSON.stringify(created.body)).toBe(200);
    const game = CreateGameResponse.parse(created.body);
    const join = async (name: string, extra: Record<string, unknown> = {}) => {
      const res = await call('POST', '/api/join', { body: { inviteCode: game.game.inviteCode, name, pin: '1111', ...extra } });
      expect(res.status, JSON.stringify(res.body)).toBe(200);
      const joined = JoinResponse.parse(res.body);
      return { token: joined.token, memberId: joined.member.id };
    };
    const a = { token: game.token, memberId: game.member.id };
    const b = await join('บี', { playerCode: bCode });
    const c = await join('ซี');
    for (const [s, identity] of [[a, LIN], [b, DARIN], [c, MEKHA]] as const) {
      const res = await call('POST', '/api/game/character', { token: s.token, body: identity });
      expect(res.status, JSON.stringify(res.body)).toBe(201);
      CharacterResponse.parse(res.body);
      seedChosenLoot(server!.db, s.memberId);
    }
    await readyAll(call, [a, b, c]);
    return { call, gameId: game.game.id, b };
  }

  const refOf = (memberId: string) => (server!.db.prepare('select ref from character_presence where member_id = ?').get(memberId) as { ref: string }).ref;

  function act(gameId: string, seat: Seat, n: number, verbs: string[]) {
    const at = { day: 1 + Math.floor(n / 8), phase: PERIODS[Math.floor(n / 2) % 4]!, turn: n % 2 === 0 ? (1 as const) : (2 as const) };
    recordAction(server!.orm, gameId, at, seat.memberId, { text: `การกระทำที่ ${n}`, visibility: 'public', rest: false }, CLOCK);
    const row = server!.db.prepare('select proposal from gm_turn where game_id = ? and day = ? and phase = ? and turn = ?').get(gameId, at.day, at.phase, at.turn) as { proposal: string } | undefined;
    const actions = row ? (JSON.parse(row.proposal) as { actions: unknown[] }).actions : [];
    actions.push({ actionId: `act-${actions.length + 1}`, actor: refOf(seat.memberId), tagging: { verbTags: verbs, targetTags: [], activate: [] } });
    server!.db
      .prepare("insert into gm_turn (game_id, day, phase, turn, status, proposal, rolls, updated_at) values (?, ?, ?, ?, 'applied', ?, '[]', 0) on conflict do update set proposal = excluded.proposal")
      .run(gameId, at.day, at.phase, at.turn, JSON.stringify({ actions }));
  }

  function end(gameId: string) {
    savePhaseState(server!.orm, gameId, { ...ensurePhaseState(server!.orm, gameId, CLOCK), day: 12, phase: 'NOCTHERION', turn: 2, status: 'finale' }, CLOCK);
    buildStyles(server!.orm, gameId, CLOCK);
  }

  /** CODE plays 3 ended games: 'observe' in all 3, 'persuade' in the first only. */
  async function threeGames(): Promise<Call> {
    let call: Call | undefined;
    for (let i = 0; i < 3; i++) {
      const g = await table();
      call = g.call;
      act(g.gameId, g.b, 0, ['OBSERVE']);
      act(g.gameId, g.b, 1, i === 0 ? ['PERSUADE', 'OBSERVE'] : ['OBSERVE']);
      end(g.gameId);
    }
    return call!;
  }

  async function items(call: Call, playerCode = CODE) {
    const res = await call('POST', '/api/style', { body: { playerCode } });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    return PlayerStyleResponse.parse(res.body).style?.items;
  }
  const setItem = (call: Call, verb: string, enabled: boolean, playerCode = CODE) => call('PUT', '/api/style/item', { body: { playerCode, verb, enabled } });
  const prefRows = () => (server!.db.prepare('select count(*) as n from player_style_item_pref').get() as { n: number }).n;

  it('ISK-235_C1_items_games: observe in 3 games, persuade in 1 → two items with their Thai labels and game counts', async () => {
    const call = await threeGames();
    expect(await items(call)).toEqual([
      { verb: 'observe', label: STYLE_TAG_LABELS.observe, games: 3, enabled: true },
      { verb: 'persuade', label: STYLE_TAG_LABELS.persuade, games: 1, enabled: true },
    ]);
  });

  it('ISK-235_C2_switch_off: PUT /api/style/item enabled:false → item off and the AI style line of a new game has no persuade', async () => {
    const call = await threeGames();
    const g4 = await table();
    expect(styleContextFor(server!.orm, g4.gameId)).toContain('persuade');
    const res = await setItem(call, 'persuade', false);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(PlayerStyleResponse.parse(res.body).style?.items).toEqual([
      { verb: 'observe', label: STYLE_TAG_LABELS.observe, games: 3, enabled: true },
      { verb: 'persuade', label: STYLE_TAG_LABELS.persuade, games: 1, enabled: false },
    ]);
    const line = styleContextFor(server!.orm, g4.gameId);
    expect(line).toContain('observe');
    expect(line).not.toContain('persuade');
  });

  it('ISK-235_C3_switch_on: switched back on → the AI style line has persuade again', async () => {
    const call = await threeGames();
    const g4 = await table();
    expect((await setItem(call, 'persuade', false)).status).toBe(200);
    expect(styleContextFor(server!.orm, g4.gameId)).not.toContain('persuade');
    const res = await setItem(call, 'persuade', true);
    expect(res.status).toBe(200);
    expect(PlayerStyleResponse.parse(res.body).style?.items?.find((i) => i.verb === 'persuade')?.enabled).toBe(true);
    expect(styleContextFor(server!.orm, g4.gameId)).toContain('persuade');
  });

  it('ISK-235_C4_delete_item: deleted item is gone and stays gone after a new game tags it again', async () => {
    const call = await threeGames();
    const res = await call('POST', '/api/style/item/delete', { body: { playerCode: CODE, verb: 'persuade' } });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(PlayerStyleResponse.parse(res.body).style?.items).toEqual([{ verb: 'observe', label: STYLE_TAG_LABELS.observe, games: 3, enabled: true }]);
    const g4 = await table();
    act(g4.gameId, g4.b, 0, ['PERSUADE', 'OBSERVE']);
    end(g4.gameId);
    expect(await items(call)).toEqual([{ verb: 'observe', label: STYLE_TAG_LABELS.observe, games: 4, enabled: true }]);
    const g5 = await table();
    expect(styleContextFor(server!.orm, g5.gameId)).not.toContain('persuade');
  });

  it('ISK-235_C5_not_found: a wrong code, a code never played, or a verb not in items → 404 and nothing written', async () => {
    const call = await threeGames();
    const wrong = await setItem(call, 'persuade', false, 'wrong-code');
    expect(wrong.status).toBe(404);
    expect(prefRows()).toBe(0);
    await table(OTHER); // joined with a code, never ended a game
    const never = await setItem(call, 'persuade', false, OTHER);
    expect(never.status).toBe(404);
    expect(prefRows()).toBe(0);
    const missing = await setItem(call, 'steal', false);
    expect(missing.status).toBe(404);
    expect((await call('POST', '/api/style/item/delete', { body: { playerCode: CODE, verb: 'steal' } })).status).toBe(404);
    expect(prefRows()).toBe(0);
    expect((await setItem(call, 'persuade', false)).status).toBe(200);
    expect(prefRows()).toBe(1);
  });

  it('ISK-235_C6_top_ten: 12 verbs → the 10 played in most games; no verb → items []', async () => {
    const verbs = ['ATTACK', 'BARRIER', 'CLEANSE', 'COMMAND', 'CORRUPT', 'COUNTER', 'CURSE', 'DEBATE', 'DECEIVE', 'DEFEND', 'DOMINATE', 'DRAIN'];
    const g1 = await table();
    act(g1.gameId, g1.b, 0, verbs);
    end(g1.gameId);
    const g2 = await table();
    act(g2.gameId, g2.b, 0, ['DRAIN', 'DOMINATE']);
    end(g2.gameId);
    const got = await items(g1.call);
    expect(got).toHaveLength(10);
    expect(got).toEqual(
      ['dominate', 'drain', 'attack', 'barrier', 'cleanse', 'command', 'corrupt', 'counter', 'curse', 'debate'].map((verb, i) => ({ verb, label: STYLE_TAG_LABELS[verb], games: i < 2 ? 2 : 1, enabled: true })),
    );

    const g3 = await table(OTHER);
    act(g3.gameId, g3.b, 0, []);
    end(g3.gameId);
    expect(await items(g3.call, OTHER)).toEqual([]);
  });

  it('ISK-235_C7_delete_all: POST /api/style/delete → no items and only that code\'s pref rows are gone', async () => {
    const call = await threeGames();
    expect((await setItem(call, 'persuade', false)).status).toBe(200);
    const other = await table(OTHER);
    act(other.gameId, other.b, 0, ['STEAL']);
    end(other.gameId);
    expect((await setItem(call, 'steal', false, OTHER)).status).toBe(200);
    expect(prefRows()).toBe(2);
    const res = await call('POST', '/api/style/delete', { body: { playerCode: CODE } });
    expect(res.status).toBe(200);
    const body = PlayerStyleResponse.parse(res.body);
    expect(body.style).toBeNull();
    expect(body.style?.items ?? []).toEqual([]);
    const key = playerKeyOf(server!.orm, CODE);
    expect(server!.db.prepare('select count(*) as n from player_style_item_pref where player_key = ?').get(key)).toEqual({ n: 0 });
    expect(prefRows()).toBe(1);
  });

  it('ISK-235_C9_no_code_in_body: answers carry neither the player code nor the player key', async () => {
    const call = await threeGames();
    const key = playerKeyOf(server!.orm, CODE)!;
    const bodies = [
      await call('POST', '/api/style', { body: { playerCode: CODE } }),
      await setItem(call, 'persuade', false),
      await call('POST', '/api/style/item/delete', { body: { playerCode: CODE, verb: 'persuade' } }),
      await setItem(call, 'nope', false),
    ].map((r) => JSON.stringify(r.body));
    expect(bodies[0]).toContain('observe');
    for (const b of bodies) {
      expect(b).not.toMatch(/ab12-?cd34/i);
      expect(b).not.toContain(key);
    }
  });
});

describe('ISK-235 migration and labels', () => {
  let dir = '';
  let cleanup = () => {};
  let server: RunningServer | undefined;
  beforeEach(() => {
    ({ dir, cleanup } = makeTempDir());
  });
  afterEach(async () => {
    await server?.close();
    server = undefined;
    cleanup();
  });

  it('ISK-235_C8_upgrade: a DB from before the item-pref migration upgrades and every verb is on', { timeout: 60_000 }, async () => {
    const journal = JSON.parse(readFileSync(join(migrationsFolder, 'meta', '_journal.json'), 'utf8')) as { entries: { tag: string }[] };
    const at = journal.entries.findIndex((e) => e.tag.endsWith('_style_item_pref'));
    expect(at).toBeGreaterThan(0);
    const partial = join(dir, 'drizzle-partial');
    mkdirSync(join(partial, 'meta'), { recursive: true });
    const entries = journal.entries.slice(0, at);
    for (const e of entries) copyFileSync(join(migrationsFolder, `${e.tag}.sql`), join(partial, `${e.tag}.sql`));
    writeFileSync(join(partial, 'meta', '_journal.json'), JSON.stringify({ ...journal, entries }));
    const dbPath = join(dir, 'isekai.sqlite');
    const sqlite = new Database(dbPath);
    migrate(drizzle(sqlite), { migrationsFolder: partial });
    const detail = JSON.stringify({ playerKey: 'k1', verbCounts: { observe: 2, persuade: 1 }, actions: 2, secret: 0 });
    sqlite
      .prepare("insert into learning_entry (type, source_game_id, source_game_name, source_ref, content, detail, created_at) values ('style', 'g1', 'เกมเก่า', 'member-m1', 'x', ?, 1)")
      .run(detail);
    sqlite.close();

    server = await startServer({ host: '127.0.0.1', port: 0, dbPath });
    expect(server.migrationsApplied).toBe(journal.entries.length - at);
    expect(profileOf(server.orm, 'k1')?.items).toEqual([
      { verb: 'observe', label: STYLE_TAG_LABELS.observe, games: 1, enabled: true },
      { verb: 'persuade', label: STYLE_TAG_LABELS.persuade, games: 1, enabled: true },
    ]);
  });

  it('ISK-235_C10_labels: every verb tag the game data uses has a Thai label; an unknown verb is shown as itself', () => {
    const assets = loadGameAssets();
    const vocabulary = new Set(tagVocabulary(assets));
    const verbs = new Set<string>();
    for (const r of [...assets.abilities, ...assets.items, ...assets.npcs, ...(assets.day10Strategies ?? [])]) r.matchVerbTags.forEach((t) => verbs.add(t));
    for (const s of assets.startScenarios) s.passive.verbTags.forEach((t) => verbs.add(t));
    for (const l of assets.locations) for (const b of parseWeatherVerbBoost(l.weatherVerbBoost)) b.verbs.forEach((t) => verbs.add(t));
    const used = [...verbs].filter((v) => vocabulary.has(v));
    expect(used.length).toBeGreaterThan(40);
    for (const v of used) expect(STYLE_TAG_LABELS[v.toLowerCase()]?.trim(), v).toBeTruthy();
    expect(styleTagLabel('zz-unknown')).toBe('zz-unknown');
    expect(styleTagLabel('observe')).toBe(STYLE_TAG_LABELS.observe);
  });
});
