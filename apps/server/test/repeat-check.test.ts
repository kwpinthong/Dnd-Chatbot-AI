import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadAiConfig } from '../src/ai/config.ts';
import { hashPin } from '../src/auth/pin.ts';
import { repeatIssues, REPEAT_LIMITS, similarity } from '../src/gm/repeat-check.ts';
import { gateStyle, setStyleSettings, styleFlagStats, type StyleIssue } from '../src/gm/style-check.ts';
import { startServer, type RunningServer } from '../src/server.ts';
import { makeTempDir } from './helpers.ts';
import { CLOCK, CREATE_CODE } from './visibility-fixture.ts';

// ISK-270: the repeat checker (similarity of the new line to the recent ones) and its place in gateStyle.

const A = 'จงคุกเข่าลงใกล้แท่นบูชาเถิด ในคืนมืดเช่นนี้ เรายังหลับอยู่';
const REPEAT: StyleIssue = { reason: 'repeat', fix: 'อย่าใช้ประโยค/การบรรยายเดิมซ้ำ ตอบสิ่งที่ผู้เล่นเพิ่งทำ/พูด', severity: 'block', npcId: null };
const STYLE: StyleIssue = { reason: 'dai_tham_kan', fix: 'ไม่ใช้ ทำการ', severity: 'block', npcId: null };

describe('repeat checker (ISK-270)', { timeout: 120_000 }, () => {
  let dir = '';
  let cleanup = () => {};
  let server: RunningServer;

  beforeEach(async () => {
    ({ dir, cleanup } = makeTempDir());
    server = await startServer(
      { host: '127.0.0.1', port: 0, dbPath: join(dir, 'isekai.sqlite'), createCodeHash: await hashPin(CREATE_CODE), adminCodeHash: await hashPin('ทดสอบ-270') },
      { now: () => CLOCK, ai: loadAiConfig({ AI_PROVIDER: 'mock' }), aiLog: () => {}, rng: null },
    );
  });
  afterEach(async () => {
    await server.close();
    cleanup();
  });

  /** issuesOf: the text 'old' repeats, anything else does not; 'old-style' also breaks a style rule. */
  const gate = (value: string, rewrite: (issues: StyleIssue[]) => Promise<string | undefined>, extra: { timeoutMs?: number; issuesOf?: (v: string) => StyleIssue[] } = {}) => {
    const lines: string[] = [];
    const calls: StyleIssue[][] = [];
    const run = gateStyle({
      db: server.orm,
      value,
      issuesOf: extra.issuesOf ?? ((v) => (v === 'old' || v === 'still-old' ? [REPEAT] : [])),
      rewrite: (issues, signal) => {
        calls.push(issues);
        return Promise.race([rewrite(issues), new Promise<undefined>((r) => signal.addEventListener('abort', () => r(undefined)))]);
      },
      timeoutMs: extra.timeoutMs ?? 1_000,
      log: (l) => lines.push(l),
      label: 'npc_chat',
    });
    return { run, lines, calls };
  };

  it('ISK-270_C1_similarity_identical_and_different', () => {
    expect(REPEAT_LIMITS).toEqual({ lines: 5, whole: 0.8, sentence: 0.9 });
    expect(similarity(A, A)).toBe(1);
    expect(similarity(A, 'ตลาดเช้านี้คึกคักกว่าทุกวัน')).toBeLessThan(0.3);
  });

  it('ISK-270_C2_whole_line_repeat_ignores_spaces', () => {
    const recent = ['จงคุกเข่าลงใกล้แท่นบูชาเถิด ในคืนมืดเช่นนี้ เรายังหลับอยู่ ยังมิอาจมอบพลังให้เพียงด้วยคำขอ แสงยังไม่ดับ'];
    const issues = repeatIssues('จงคุกเข่าลงใกล้แท่นบูชาเถิด  ในคืนมืดเช่นนี้เรายังหลับอยู่ ยังมิอาจมอบพลังให้เพียงด้วยคำขอแสงยังไม่ดับ', recent, 'light-spirit');
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ reason: 'repeat', severity: 'block', npcId: 'light-spirit' });
  });

  it('ISK-270_C3_sentence_repeat', () => {
    const recent = ['คุณคุกเข่าหน้าแท่นบูชาแสงแรก ก้มศีรษะอธิษฐานเงียบๆ โบสถ์แห่งรุ่งอรุณเป็นวิหารสีขาวบนเนินทุ่งหญ้าทางเหนือ'];
    const issues = repeatIssues('คุณยืนขึ้นแล้วเดินไปที่ประตูหลัง โบสถ์แห่งรุ่งอรุณเป็นวิหารสีขาวบนเนินทุ่งหญ้าทางเหนือ', recent, null);
    expect(issues.map((i) => i.reason)).toEqual(['repeat']);
    expect(issues[0]!.npcId).toBeNull();
  });

  it('ISK-270_C4_no_repeat_gives_empty', () => {
    expect(repeatIssues('พลังมิใช่สิ่งที่ขอได้ด้วยปาก', [], null)).toEqual([]);
    expect(repeatIssues('พลังมิใช่สิ่งที่ขอได้ด้วยปาก', ['ตลาดเช้านี้คึกคักกว่าทุกวัน'], null)).toEqual([]);
  });

  it('ISK-270_C5_repeat_rewrites_even_when_setting_off', async () => {
    const { run, lines, calls } = gate('old', async () => 'new');
    const r = await run;
    expect(r.value).toBe('new');
    expect(r.rewritten).toBe(true);
    expect(calls).toHaveLength(1);
    expect(lines.some((l) => l.includes('[repeat]') && l.includes('still=false'))).toBe(true);
  });

  it('ISK-270_C6_still_repeating_rewrite_is_sent', async () => {
    const { run, lines, calls } = gate('old', async () => 'still-old');
    const r = await run;
    expect(r.value).toBe('still-old');
    expect(calls).toHaveLength(1);
    const repeatLine = lines.find((l) => l.includes('[repeat]'));
    expect(repeatLine).toContain('still=true');
    expect(lines.join('\n')).not.toContain('still-old');
    expect(lines.join('\n')).not.toMatch(/\bold\b/);
  });

  it('ISK-270_C7_repeat_not_counted_in_style_flags', async () => {
    const { run } = gate('old', async () => 'new');
    const r = await run;
    expect(r.rewritten).toBe(true);
    expect(styleFlagStats(server.orm).map((s) => s.reason)).not.toContain('repeat');
  });

  it('ISK-270_C8_timeout_sends_original', async () => {
    const { run, lines, calls } = gate('old', () => new Promise<string>((r) => setTimeout(() => r('new'), 10_000)), { timeoutMs: 50 });
    const r = await run;
    expect(calls).toHaveLength(1);
    expect(r.value).toBe('old');
    expect(r.rewritten).toBe(false);
    expect(lines.some((l) => l.includes('[repeat]') && l.includes('still=true'))).toBe(true);
  });

  it('ISK-270_C9_style_and_repeat_one_rewrite_with_both', async () => {
    setStyleSettings(server.orm, { rewrite: true });
    const { run, calls } = gate('old', async () => 'new', { issuesOf: (v) => (v === 'old' ? [STYLE, REPEAT] : []) });
    const r = await run;
    expect(calls).toHaveLength(1);
    expect(calls[0]!.map((i) => i.reason).sort()).toEqual(['dai_tham_kan', 'repeat']);
    expect(r.value).toBe('new');
    expect(styleFlagStats(server.orm).map((s) => s.reason)).toEqual(['dai_tham_kan']);
  });
});
