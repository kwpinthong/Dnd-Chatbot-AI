// ISK-237: the GM console shows this month's AI budget % and sends the held turn one entry at a time, each with who it answers.
import { GmConsoleResponse, type RoomServerMessage } from '@isekai/protocol';
import { CONTRACT } from '@isekai/protocol/contract';
import { afterEach, describe, expect, it } from 'vitest';
import { loadAiConfig } from '../src/ai/config.ts';
import type { ClosedPhase, PhaseResolution, PhaseResolver } from '../src/room/resolver.ts';
import type { RunningServer } from '../src/server.ts';
import { forbiddenKeysIn } from '../src/visibility/guard.ts';
import { heldTurn } from './gm-console-client.ts';
import { makeTempDir } from './helpers.ts';
import { isReady, openRoom, type RoomClient } from './room-client.ts';
import { CLOCK, startedTable, startTestServer, type Table } from './visibility-fixture.ts';

const KAI_ACTION = 'ข้าจะใช้ Luminous Strike ส่องทาง';
const FEED = 'แสงสว่างวาบทั่วลานน้ำพุ';
const KAI_LINE = 'แสงจากมือเจ้าส่องทางให้เห็นรอยเท้า';
const MIN_LINE = 'เจ้าได้ยินเสียงฝีเท้าจากตรอกข้าง';
const EDITED_KAI = 'GM แก้: แสงส่องให้เห็นประตูลับ';
const MONTH = new Date(CLOCK).toISOString().slice(0, 7);

describe('ISK-237 GM console: AI budget % + approve one entry', { timeout: 60_000 }, () => {
  let cleanup = () => {};
  let server: RunningServer | undefined;
  const sockets: RoomClient[] = [];

  afterEach(async () => {
    await Promise.all(sockets.splice(0).map((s) => s.close()));
    await server?.close();
    server = undefined;
    cleanup();
  });

  async function boot(monthlyUsd = '20', respond: (t: Table, input: ClosedPhase) => PhaseResolution = () => ({})) {
    const made = makeTempDir();
    cleanup = made.cleanup;
    let table: Table | undefined;
    const resolver: PhaseResolver = { resolve: async (input) => respond(table!, input) };
    server = await startTestServer(made.dir, { phaseResolver: resolver, ai: loadAiConfig({ AI_PROVIDER: 'mock', AI_GAME_MONTHLY_USD: monthlyUsd }) });
    table = await startedTable(server, true);
    // ไค = A, มิน = B.
    server.db.prepare('update character set name = ? where member_id = ?').run('ไค', table.a.memberId);
    server.db.prepare('update character set name = ? where member_id = ?').run('มิน', table.b.memberId);
    return table;
  }

  const gameIdOf = (t: Table) => (server!.db.prepare('select game_id from member where id = ?').get(t.a.memberId) as { game_id: string }).game_id;
  const phaseState = (t: Table) => JSON.parse((server!.db.prepare('select state from game_phase where game_id = ?').get(gameIdOf(t)) as { state: string }).state) as { turn: number; status: string };
  const spend = (t: Table, usd: number) =>
    server!.db
      .prepare(
        `insert into ai_usage (game_id, day, phase, turn, purpose, provider, model, input_tokens, cached_input_tokens, cache_write_tokens, output_tokens, cost_usd_micros, ok, failure_reason, attempt, latency_ms, created_at)
         values (?, 1, 'EOSORIA', 1, 'gm_adjudicate', 'mock', 'mock', 1, 0, 0, 1, ?, 1, null, 1, 1, ?)`,
      )
      .run(gameIdOf(t), Math.round(usd * 1_000_000), CLOCK);
  const consoleOf = async (t: Table) => {
    const res = await t.call('GET', '/api/game/gm/console', { token: t.gm!.token });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    return GmConsoleResponse.parse(res.body);
  };
  const approveEntry = (t: Table, index: number, token = t.gm!.token) => t.call('POST', '/api/game/gm/turn/approve-entry', { token, body: { index } });

  async function enter(seat: { token: string }) {
    const client = await openRoom(server!, { token: seat.token });
    sockets.push(client);
    await client.waitFor(isReady);
    return client;
  }
  async function act(client: RoomClient, text: string) {
    const from = client.messages.length;
    client.action(text, 'public');
    expect(await client.waitFor((m) => m.type === 'action_accepted' || m.type === 'action_rejected', from)).toEqual({ type: 'action_accepted' });
  }
  const narrations = (c: RoomClient) => c.entries().filter((e) => e.kind === 'narration').map((e) => e.text);
  const turnIs = (turn: number) => (m: RoomServerMessage) => m.type === 'room' && m.turn === turn && m.status === 'collecting';

  /** A held turn: feed (0), ไค's narration (1), มิน's narration (2). */
  async function heldTable() {
    const t = await boot('20', (tb) => ({
      entries: [
        { kind: 'feed', locationId: null, actorMemberId: tb.a.memberId, text: FEED },
        { kind: 'narration', memberId: tb.a.memberId, text: KAI_LINE },
        { kind: 'narration', memberId: tb.b.memberId, text: MIN_LINE },
      ],
    }));
    const [a, b, c] = [await enter(t.a), await enter(t.b), await enter(t.c)];
    await act(a, KAI_ACTION);
    await act(b, 'ฟังเสียงรอบตัว');
    await act(c, 'นั่งพัก');
    await heldTurn(t.call, t.gm!.token);
    return { t, a, b, c };
  }

  it('ISK-237_C1_ai_budget_percent', async () => {
    let t = await boot('20');
    spend(t, 12.54);
    expect((await consoleOf(t)).aiBudget).toEqual({ usedPct: 62, month: MONTH });
    expect(MONTH).toBe('2026-11');
    spend(t, 26 - 12.54);
    expect((await consoleOf(t)).aiBudget).toEqual({ usedPct: 100, month: MONTH });
    await server!.close();
    cleanup();
    t = await boot('0');
    expect((await consoleOf(t)).aiBudget).toEqual({ usedPct: 100, month: MONTH });
  });

  it('ISK-237_C2_players_never_get_ai_budget', async () => {
    const t = await boot('20');
    spend(t, 12.54);
    // The GM really gets it (the scan's key is real).
    const gm = await consoleOf(t);
    expect(gm.aiBudget.usedPct).toBe(62);
    expect(forbiddenKeysIn(gm)).toContain('aiBudget');
    for (const seat of [t.a, t.b, t.c]) {
      const res = await t.call('GET', '/api/game/gm/console', { token: seat.token });
      expect(res.status).toBe(403);
      expect(forbiddenKeysIn(res.body)).toEqual([]);
      expect(JSON.stringify(res.body)).not.toContain('aiBudget');
    }
  });

  it('ISK-237_C3_reply_to_of_narration', async () => {
    const { t } = await heldTable();
    const view = await consoleOf(t);
    expect(view.pending!.entries[1]!.replyTo).toEqual({ memberId: t.a.memberId, name: 'ไค', text: KAI_ACTION });
    expect(view.pending!.entries[0]!.kind).toBe('feed');
    expect(view.pending!.entries[0]!.replyTo).toBeNull();
  });

  it('ISK-237_C4_approve_one_entry', async () => {
    const { t, a, b } = await heldTable();
    const res = await approveEntry(t, 1);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    const got = await a.waitFor((m) => m.type === 'entry' && m.entry.kind === 'narration');
    expect(got.type === 'entry' && got.entry.text).toBe(KAI_LINE);
    const view = await consoleOf(t);
    expect(view.pending!.entries[1]!.released).toBe(true);
    expect(view.pending!.entries[2]!.released).toBe(false);
    expect(narrations(b)).toEqual([]);
    expect(phaseState(t)).toMatchObject({ turn: 1, status: 'resolving' });
    expect(view.pending).not.toBeNull();
  });

  it('ISK-237_C5_all_entries_close_the_turn', async () => {
    const { t, a, b } = await heldTable();
    for (const index of [0, 1, 2]) {
      const res = await approveEntry(t, index);
      expect(res.status, `${index} ${JSON.stringify(res.body)}`).toBe(200);
    }
    await a.waitFor(turnIs(2));
    expect(phaseState(t)).toMatchObject({ turn: 2, status: 'collecting' });
    expect((await consoleOf(t)).pending).toBeNull();
    expect(narrations(a)).toEqual([KAI_LINE]);
    expect(narrations(b)).toEqual([MIN_LINE]);
    expect((server!.db.prepare("select count(*) as n from gm_override where kind = 'approve'").get() as { n: number }).n).toBe(1);
  });

  it('ISK-237_C6_errors', async () => {
    const t = await boot('20', (tb) => ({ entries: [{ kind: 'narration', memberId: tb.a.memberId, text: KAI_LINE }, { kind: 'narration', memberId: tb.b.memberId, text: MIN_LINE }] }));
    const none = await approveEntry(t, 0);
    expect(none.status).toBe(409);
    expect(none.body).toMatchObject({ code: 'no_pending_turn' });
    const [a, b, c] = [await enter(t.a), await enter(t.b), await enter(t.c)];
    await act(a, KAI_ACTION);
    await act(b, 'x');
    await act(c, 'y');
    await heldTurn(t.call, t.gm!.token);
    expect((await approveEntry(t, 0)).status).toBe(200);
    const again = await approveEntry(t, 0);
    expect(again.status).toBe(409);
    expect(again.body).toMatchObject({ code: 'already_released' });
    expect((await approveEntry(t, 5)).status).toBe(404);
    const player = await approveEntry(t, 1, t.b.token);
    expect(player.status).toBe(403);
    expect(narrations(b)).toEqual([]);
    expect((await consoleOf(t)).pending!.entries[1]!.released).toBe(false);
  });

  it('ISK-237_C7_approve_after_one_sends_the_rest', async () => {
    const { t, a, b } = await heldTable();
    expect((await approveEntry(t, 1)).status).toBe(200);
    await a.waitFor((m) => m.type === 'entry' && m.entry.kind === 'narration');
    const res = await t.call('POST', '/api/game/gm/turn/approve', { token: t.gm!.token });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    await a.waitFor(turnIs(2));
    await b.waitFor((m) => m.type === 'entry' && m.entry.kind === 'narration');
    expect(narrations(b)).toEqual([MIN_LINE]);
    expect(narrations(a)).toEqual([KAI_LINE]);
    expect(a.entries().filter((e) => e.text === FEED)).toHaveLength(1);
  });

  it('ISK-237_C8_edited_entry_goes_out_edited', async () => {
    const { t, a } = await heldTable();
    const edit = await t.call('POST', '/api/game/gm/turn/edit', { token: t.gm!.token, body: { reason: 'ให้เห็นประตู', narrations: [{ index: 1, text: EDITED_KAI }] } });
    expect(edit.status, JSON.stringify(edit.body)).toBe(200);
    expect((await approveEntry(t, 1)).status).toBe(200);
    const got = await a.waitFor((m) => m.type === 'entry' && m.entry.kind === 'narration');
    expect(got.type === 'entry' && got.entry.text).toBe(EDITED_KAI);
    for (const frame of a.raw) expect(frame).not.toContain(KAI_LINE);
  });

  it('ISK-237_C9_registry_row_ready', () => {
    const row = CONTRACT.find((i) => i.kind === 'http' && i.method === 'POST' && i.path === '/api/game/gm/turn/approve-entry');
    expect(row).toMatchObject({ kind: 'http', status: 'ready', audience: 'gm' });
  });

  it('ISK-237_C11_no_action_no_reply_to', async () => {
    const { t } = await heldTable();
    // ไค has no action of this turn (the row is gone); his narration is still held.
    server!.db.prepare('delete from phase_action where member_id = ?').run(t.a.memberId);
    const view = await consoleOf(t);
    expect(view.actions.some((x) => x.memberId === t.a.memberId)).toBe(false);
    expect(view.pending!.entries[1]).toMatchObject({ kind: 'narration', memberId: t.a.memberId, replyTo: null });
    // มิน still has one: the lookup itself works.
    expect(view.pending!.entries[2]!.replyTo).toMatchObject({ name: 'มิน' });
  });
});
