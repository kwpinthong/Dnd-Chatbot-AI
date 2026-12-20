import { GameLogResponse, GameRatingResponse } from '@isekai/protocol';
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { closeGame } from '../src/admin/games.ts';
import { DEFAULT_ASSETS_DIR } from '../src/assets/load.ts';
import { characterOrigin, gameEnding } from '../src/db/schema.ts';
import { ensurePhaseState, savePhaseState } from '../src/room/store.ts';
import type { RunningServer } from '../src/server.ts';
import { makeTempDir } from './helpers.ts';
import { CLOCK, startedTable, startTestServer, type Table } from './visibility-fixture.ts';

/**
 * ISK-240: the end page shows the karma each player gained (`reveal.players[].karmaDelta`), the number of turns
 * played (`reveal.totalTurns`), and a rating that can be changed for 24 h after the game ended
 * (`editableUntil`, then 409 `rating_locked`). Karma and turn numbers never leave before the end.
 */

const HOUR = 3_600_000;
const MINUTE = 60_000;
const RATING = '/api/game/rating';
const LOG = '/api/game/log';

describe('ISK-240 end page: karma delta, total turns, 24 h rating edit', { timeout: 60_000 }, () => {
  let dataDir = '';
  let cleanup = () => {};
  let server: RunningServer | undefined;
  let clock = CLOCK;

  async function boot(options: Parameters<typeof startTestServer>[1] = {}) {
    clock = CLOCK;
    server = await startTestServer(dataDir, { now: () => clock, ...options });
  }

  beforeEach(() => {
    ({ dir: dataDir, cleanup } = makeTempDir());
  });

  afterEach(async () => {
    await server?.close();
    server = undefined;
    cleanup();
  });

  const gameIdOf = (t: Table) => (server!.db.prepare('select game_id as id from member where id = ?').get(t.a.memberId) as { id: string }).id;
  const setKarma = (memberId: string, karma: number) => server!.db.prepare('update character set karma = ? where member_id = ?').run(karma, memberId);
  const setState = (t: Table, patch: Record<string, unknown>) => {
    const gameId = gameIdOf(t);
    savePhaseState(server!.orm, gameId, { ...ensurePhaseState(server!.orm, gameId, clock), ...patch } as never, clock);
  };
  const writeEnding = (t: Table, createdAt: number) =>
    server!.orm.insert(gameEnding).values({ gameId: gameIdOf(t), reason: 'finale', path: 'none', outcomes: {}, narratedAt: createdAt, createdAt }).run();
  /** The game ended at `at` (its ending row), with the phase row touched much later so only the ending row can give `at`. */
  function endAt(t: Table, at: number) {
    setState(t, { day: 12, phase: 'NOCTHERION', turn: 2, status: 'finale' });
    writeEnding(t, at);
    server!.db.prepare('update game_phase set updated_at = ? where game_id = ?').run(at + 5 * HOUR, gameIdOf(t));
  }
  const log = async (t: Table) => {
    const res = await t.call('GET', LOG, { token: t.a.token });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    return { raw: res.body as Record<string, unknown>, parsed: GameLogResponse.parse(res.body) };
  };
  const put = (t: Table, score: number) => t.call('PUT', RATING, { token: t.a.token, body: { score, comment: '' } });
  const storedScore = (t: Table) => (server!.db.prepare('select score from game_rating where member_id = ?').get(t.a.memberId) as { score: number } | undefined)?.score;

  it('ISK-240_C1_karma_delta_from_start_scenario', async () => {
    // Test assets: start scenario 1 gives karma 10, scenario 2 gives karma 0 (no real scenario starts at 10).
    const assetsDir = join(dataDir, 'assets');
    mkdirSync(assetsDir, { recursive: true });
    cpSync(DEFAULT_ASSETS_DIR, assetsDir, { recursive: true });
    const file = join(assetsDir, 'start-scenarios.json');
    const rows = JSON.parse(readFileSync(file, 'utf8')) as { name: string; startKarma: number }[];
    rows[0]!.startKarma = 10;
    rows[1]!.startKarma = 0;
    writeFileSync(file, JSON.stringify(rows), 'utf8');
    await boot({ assetsDir });
    const t = await startedTable(server!, false);
    const gameId = gameIdOf(t);
    for (const [seat, row] of [[t.a, rows[1]!], [t.b, rows[0]!]] as const) {
      server!.orm
        .insert(characterOrigin)
        .values({ memberId: seat.memberId, gameId, tierId: 'x', kind: 'standard', spawnPointId: 'x', locationId: 'x', startScenario: row.name, rolledAt: clock })
        .run();
    }
    setKarma(t.a.memberId, 48);
    setKarma(t.b.memberId, -12);
    setState(t, { day: 12, phase: 'NOCTHERION', turn: 2, status: 'finale' });

    const players = (await log(t)).parsed.reveal!.players;
    const byId = new Map(players.map((p) => [p.memberId, p]));
    // The end karma is what the sheet shows; the delta is end minus start.
    expect(byId.get(t.a.memberId)!.karma).toBe(48);
    expect(byId.get(t.b.memberId)!.karma).toBe(-12);
    expect(byId.get(t.a.memberId)!.karmaDelta).toBe(48);
    expect(byId.get(t.b.memberId)!.karmaDelta).toBe(-22);
  });

  it('ISK-240_C2_total_turns_182_and_0', async () => {
    await boot();
    const t = await startedTable(server!, false);
    // 4 periods x 2 turns a day: day 23 HESPERION turn 2 is the 182nd turn, resolved when the game ended.
    setState(t, { day: 23, phase: 'HESPERION', turn: 2, status: 'finale' });
    const ended = await log(t);
    expect(ended.parsed.game.status).toBe('ended');
    expect(ended.parsed.reveal!.totalTurns).toBe(182);

    // Another game closed on its very first turn: nothing was resolved.
    const second = await startedTable(server!, false, { gameName: 'เกมปิดตอนต้น' });
    setState(second, {});
    const name = (server!.db.prepare('select name from game where id = ?').get(gameIdOf(second)) as { name: string }).name;
    const closed = closeGame(server!.orm, gameIdOf(second), { confirmName: name }, clock);
    expect(closed.kind).toBe('closed');
    const early = await log(second);
    expect(early.parsed.game.endReason).toBe('closed');
    expect(early.parsed.reveal!.totalTurns).toBe(0);
  });

  it('ISK-240_C3_nothing_before_the_end', async () => {
    await boot();
    const t = await startedTable(server!, false);
    setKarma(t.a.memberId, 48);
    const playing = await log(t);
    expect(playing.parsed.game.status).toBe('playing');
    expect(playing.parsed.reveal).toBeNull();
    expect(JSON.stringify(playing.raw)).not.toContain('karmaDelta');
    expect(JSON.stringify(playing.raw)).not.toContain('totalTurns');

    // The same request after the end does carry them (the step really changed what is sent).
    setState(t, { day: 12, phase: 'NOCTHERION', turn: 2, status: 'finale' });
    const ended = await log(t);
    expect(ended.parsed.game.status).toBe('ended');
    expect(ended.parsed.reveal!.players.find((p) => p.memberId === t.a.memberId)!.karmaDelta).toBe(48);
    expect(JSON.stringify(ended.raw)).toContain('karmaDelta');
  });

  it('ISK-240_C4_rating_editable_for_24_hours', async () => {
    await boot();
    const t = await startedTable(server!, false);
    const endedAt = CLOCK;
    endAt(t, endedAt);

    clock = endedAt + 24 * HOUR - MINUTE;
    const inside = await put(t, 8);
    expect(inside.status, JSON.stringify(inside.body)).toBe(200);
    expect(storedScore(t)).toBe(8);

    clock = endedAt + 24 * HOUR + MINUTE;
    const late = await put(t, 3);
    expect(late.status).toBe(409);
    expect((late.body as { code: string }).code).toBe('rating_locked');
    expect(storedScore(t)).toBe(8);
    // Reading stays open.
    expect((await t.call('GET', RATING, { token: t.a.token })).status).toBe(200);
  });

  it('ISK-240_C5_editable_until_is_end_plus_24_hours', async () => {
    await boot();
    const t = await startedTable(server!, false);
    const endedAt = CLOCK + 3 * HOUR;
    endAt(t, endedAt);
    clock = endedAt + HOUR;
    const res = await t.call('GET', RATING, { token: t.a.token });
    expect(res.status).toBe(200);
    expect(GameRatingResponse.parse(res.body).rating.editableUntil).toBe(new Date(endedAt + 24 * HOUR).toISOString());
  });

  it('ISK-240_C6_closed_game_counts_from_closedAt', async () => {
    await boot();
    const t = await startedTable(server!, false);
    const closedAt = CLOCK;
    setState(t, {}); // the game is being played: its phase row exists
    const name = (server!.db.prepare('select name from game where id = ?').get(gameIdOf(t)) as { name: string }).name;
    expect(closeGame(server!.orm, gameIdOf(t), { confirmName: name }, closedAt).kind).toBe('closed');
    // The phase row is touched later than the close: only `closedAt` can give the right deadline.
    server!.db.prepare('update game_phase set updated_at = ? where game_id = ?').run(closedAt + 5 * HOUR, gameIdOf(t));

    clock = closedAt + 24 * HOUR - MINUTE;
    const inside = await put(t, 7);
    expect(inside.status, JSON.stringify(inside.body)).toBe(200);
    expect(GameRatingResponse.parse(inside.body).rating.editableUntil).toBe(new Date(closedAt + 24 * HOUR).toISOString());
    expect(storedScore(t)).toBe(7);

    clock = closedAt + 24 * HOUR + MINUTE;
    const late = await put(t, 2);
    expect(late.status).toBe(409);
    expect((late.body as { code: string }).code).toBe('rating_locked');
    expect(storedScore(t)).toBe(7);
  });
});
