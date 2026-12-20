// ISK-208: เกมของฉัน (UI-E3): the cover of a game, 'เล่นล่าสุด' words, rows with one main button + a ⋯ menu, the filters, the old-games link.
// The rows run on the mock layer (design-e3 / my-games-*); C8 / C9 / C11 are in e2e/design/ISK-208.design.ts.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App.tsx';
import { MyGames, since } from '../src/MyGames.tsx';
import { installMock, mockBaseUrl } from '../src/mock/install.ts';
import { MY_GAMES, scenarioById } from '../src/mock/scenarios.ts';
import { coverFor } from '../src/play/cover.ts';
import { KNOWN_TOKENS_KEY } from '../src/session.ts';

let uninstall: (() => void) | undefined;
let cell = 0;

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  uninstall?.();
  uninstall = undefined;
  vi.unstubAllGlobals();
  localStorage.clear();
});

/** The mock layer with every request counted by path. */
function mock(scenario: string) {
  uninstall = installMock({ timeScale: 0.01, latencyMs: 0 });
  const inner = globalThis.fetch;
  const spy = vi.fn((input: RequestInfo | URL, init?: RequestInit) => inner(input, init));
  vi.stubGlobal('fetch', spy);
  const url = mockBaseUrl(scenario, `c${++cell}`);
  const calls = (path: string) => spy.mock.calls.filter(([u]) => String(u).includes(path)).length;
  return { url, calls };
}

const E3 = () => scenarioById('design-e3').myGames!;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const rowOf = async (name: string): Promise<HTMLElement> => (await screen.findByRole('heading', { name })).closest('li')!;
const metaOf = (row: HTMLElement) => row.querySelector('.my-games__meta')?.textContent ?? '';
/** The design-e3 list with its rows loaded (every row but the one that cannot connect shows its meta). */
async function e3List() {
  const { url } = mock('design-e3');
  render(<MyGames apiBaseUrl={url} sessions={E3()} onOpen={vi.fn()} />);
  for (const name of ['หุบเขาเถ้าถ่าน', 'หอระฆังเงียบ', 'ทะเลสาบกระจก', 'เหมืองต้องสาป']) {
    const row = await rowOf(name);
    await waitFor(() => expect(metaOf(row)).toMatch(/ผู้เล่น/));
  }
  await screen.findByText('ติดต่อเกม "ป่าหมอกคราม" ไม่ได้');
}
const titles = () => screen.getAllByRole('listitem').map((li) => li.querySelector('h2')?.textContent ?? li.textContent);

describe('ISK-208', () => {
  it('ISK-208_C1_cover: the same card every time, 5+ different cards for g-1..g-20, only the 15 files (no astral-rift)', () => {
    expect(coverFor('g-1')).toBe(coverFor('g-1'));
    const files = readdirSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'assets', 'place-cards')).filter((f) => f.endsWith('.webp'));
    expect(files).toHaveLength(15);
    expect(files.some((f) => f.includes('astral-rift'))).toBe(false);
    const covers = Array.from({ length: 20 }, (_, i) => coverFor(`g-${i + 1}`));
    expect(new Set(covers).size).toBeGreaterThanOrEqual(5);
    for (const c of covers) {
      expect(files.some((f) => c.includes(f)), c).toBe(true);
      expect(c).not.toContain('astral-rift');
    }
  });

  it('ISK-208_C2_since: 30 min / 2 h / 26 h / 3 d / 8 d / 15 d', () => {
    const now = Date.parse('2026-12-20T12:00:00.000Z');
    expect(since(now - 30 * 60_000, now)).toBe('เมื่อครู่');
    expect(since(now - 2 * HOUR, now)).toBe('2 ชม.ก่อน');
    expect(since(now - 26 * HOUR, now)).toBe('เมื่อวาน');
    expect(since(now - 3 * DAY, now)).toBe('3 วันก่อน');
    expect(since(now - 8 * DAY, now)).toBe('1 สัปดาห์ก่อน');
    expect(since(now - 15 * DAY, now)).toBe('2 สัปดาห์ก่อน');
  });

  it('ISK-208_C3_rows: the main button, the meta line, at most 2 visible buttons, no "ชื่อ <name>"', async () => {
    await e3List();
    const expected = [
      ['หุบเขาเถ้าถ่าน', 'เล่นต่อ', 'วันที่ 3/12 · 4 ผู้เล่น · เล่นล่าสุด 2 ชม.ก่อน'],
      ['หอระฆังเงียบ', 'เข้าห้องรอ', 'วันที่ — · 2 ผู้เล่น · เล่นล่าสุด เมื่อวาน'],
      ['ทะเลสาบกระจก', 'ดูสรุป', 'วันที่ 12/12 · 5 ผู้เล่น · เล่นล่าสุด 3 วันก่อน'],
      ['เหมืองต้องสาป', 'ดูสรุป', 'วันที่ 2/12 · 3 ผู้เล่น · เล่นล่าสุด 1 สัปดาห์ก่อน'],
    ] as const;
    for (const [name, main, meta] of expected) {
      const row = await rowOf(name);
      expect(metaOf(row)).toBe(meta);
      expect(within(row).getByRole('button', { name: main })).toBeTruthy();
      expect(within(row).getAllByRole('button')).toHaveLength(2);
      expect(row.querySelector('img')?.getAttribute('src')).toBe(coverFor(E3().find((r) => r.gameName === name)!.gameId!));
    }
    expect(screen.queryByText(/ชื่อ ไค|ชื่อ นก/)).toBeNull();
    // the one main button is the primary one only while the game is being played
    expect(within(await rowOf('หุบเขาเถ้าถ่าน')).getByRole('button', { name: 'เล่นต่อ' }).className).toContain('btn--primary');
    expect(within(await rowOf('หอระฆังเงียบ')).getByRole('button', { name: 'เข้าห้องรอ' }).className).not.toContain('btn--primary');
  });

  it('ISK-208_C4_filters: กำลังเล่น 2 rows, จบแล้ว 2 rows, ทั้งหมด 4 rows + the error row', async () => {
    await e3List();
    const group = screen.getByRole('radiogroup', { name: 'กรองเกม' });
    expect(within(group).getAllByRole('radio').map((r) => r.textContent)).toEqual(['ทั้งหมด', 'กำลังเล่น', 'จบแล้ว']);
    expect(within(group).getByRole('radio', { name: 'ทั้งหมด' }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getAllByRole('listitem')).toHaveLength(5);

    fireEvent.click(within(group).getByRole('radio', { name: 'กำลังเล่น' }));
    expect(within(group).getByRole('radio', { name: 'กำลังเล่น' }).getAttribute('aria-checked')).toBe('true');
    expect(titles()).toEqual(['หุบเขาเถ้าถ่าน', 'หอระฆังเงียบ']);

    fireEvent.click(within(group).getByRole('radio', { name: 'จบแล้ว' }));
    expect(titles()).toEqual(['ทะเลสาบกระจก', 'เหมืองต้องสาป']);

    fireEvent.click(within(group).getByRole('radio', { name: 'ทั้งหมด' }));
    expect(screen.getAllByRole('listitem')).toHaveLength(5);
    expect(screen.getByText('ติดต่อเกม "ป่าหมอกคราม" ไม่ได้')).toBeTruthy();
  });

  it('ISK-208_C5_remove: ⋯ → เอาออกจากรายการ drops the row and its stored session; it stays gone on a new render', async () => {
    localStorage.setItem(KNOWN_TOKENS_KEY, JSON.stringify(E3()));
    const { url } = mock('design-e3');
    render(<MyGames apiBaseUrl={url} onOpen={vi.fn()} />);
    const row = await rowOf('ทะเลสาบกระจก');
    expect(localStorage.getItem(KNOWN_TOKENS_KEY)).toContain('e3-lake');
    expect(screen.queryByRole('menuitem', { name: 'เอาออกจากรายการ' })).toBeNull();
    const more = within(row).getByRole('button', { name: /ทะเลสาบกระจก/ });
    expect(more.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(more);
    expect(more.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(within(row).getByRole('menuitem', { name: 'เอาออกจากรายการ' }));

    await waitFor(() => expect(screen.queryByRole('heading', { name: 'ทะเลสาบกระจก' })).toBeNull());
    expect(localStorage.getItem(KNOWN_TOKENS_KEY)).not.toContain('e3-lake');
    expect(localStorage.getItem(KNOWN_TOKENS_KEY)).toContain('e3-valley');

    cleanup();
    render(<MyGames apiBaseUrl={url} onOpen={vi.fn()} />);
    await rowOf('หุบเขาเถ้าถ่าน');
    expect(screen.queryByRole('heading', { name: 'ทะเลสาบกระจก' })).toBeNull();
  });

  it('ISK-208_C6_states: expired = เข้าใหม่ at once (no PIN); one down = ✕ + ลองอีกครั้ง reloads; empty = S1 box; error = 2 error rows', async () => {
    // expired: the whole app, so the press joins and opens the game with the new token
    localStorage.setItem(KNOWN_TOKENS_KEY, JSON.stringify(scenarioById('my-games-expired').myGames));
    uninstall = installMock({ timeScale: 0.01, latencyMs: 0 });
    render(<App apiBaseUrl={mockBaseUrl('my-games-expired', `c${++cell}`)} />);
    fireEvent.click(await screen.findByRole('button', { name: 'เกมของฉัน' }));
    const expired = await rowOf(MY_GAMES.expired.gameName!);
    fireEvent.click(await within(expired).findByRole('button', { name: 'เข้าใหม่' }));
    expect(await screen.findByRole('heading', { level: 1, name: MY_GAMES.expired.gameName! })).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/PIN/);
    cleanup();
    uninstall?.();

    // one down
    const down = mock('my-games-one-down');
    render(<MyGames apiBaseUrl={down.url} sessions={[MY_GAMES.playing, MY_GAMES.offline, MY_GAMES.ended, MY_GAMES.lobby]} onOpen={vi.fn()} />);
    const bad = (await screen.findByText(`ติดต่อเกม "${MY_GAMES.offline.gameName}" ไม่ได้`)).closest('li')!;
    expect(bad.querySelector('svg')).toBeTruthy();
    const before = down.calls('/api/game');
    fireEvent.click(within(bad).getByRole('button', { name: 'ลองอีกครั้ง' }));
    await waitFor(() => expect(down.calls('/api/game')).toBe(before + 1));
    await within((await screen.findByText(`ติดต่อเกม "${MY_GAMES.offline.gameName}" ไม่ได้`)).closest('li')!).findByRole('button', { name: 'ลองอีกครั้ง' });
    cleanup();
    uninstall?.();

    // empty
    const empty = mock('my-games-empty');
    render(<MyGames apiBaseUrl={empty.url} sessions={[]} onOpen={vi.fn()} onCreate={vi.fn()} />);
    expect(screen.getByText('ยังไม่มีเกม')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'สร้างเกม' })).toBeTruthy();
    expect(screen.queryAllByRole('listitem')).toHaveLength(0);
    cleanup();
    uninstall?.();

    // error: both rows
    const error = mock('my-games-error');
    render(<MyGames apiBaseUrl={error.url} sessions={[MY_GAMES.playing, MY_GAMES.lobby]} onOpen={vi.fn()} />);
    await waitFor(() => expect(screen.getAllByRole('button', { name: 'ลองอีกครั้ง' })).toHaveLength(2));
    for (const li of screen.getAllByRole('listitem')) expect(within(li).getByRole('button', { name: 'ลองอีกครั้ง' })).toBeTruthy();
    expect(screen.getAllByText(/^ติดต่อเกม ".+" ไม่ได้$/)).toHaveLength(2);
  });

  it('ISK-208_C7_old_games: the history is not shown until ดูประวัติเกมเก่า is pressed, then the same list shows', async () => {
    localStorage.setItem(KNOWN_TOKENS_KEY, JSON.stringify(E3()));
    uninstall = installMock({ timeScale: 0.01, latencyMs: 0 });
    render(<App apiBaseUrl={mockBaseUrl('design-e3', `c${++cell}`)} />);
    fireEvent.click(await screen.findByRole('button', { name: 'เกมของฉัน' }));
    await rowOf('หุบเขาเถ้าถ่าน');
    expect(screen.queryByRole('region', { name: 'รายการเกม' })).toBeNull();
    const link = screen.getByRole('button', { name: 'ดูประวัติเกมเก่า' });
    expect(link.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(link);
    const history = await screen.findByRole('region', { name: 'รายการเกม' });
    // the old list as it was: a row per game the server could read, each with [ดูสรุป]
    const list = await within(history).findByRole('list', { name: 'เกมของฉัน' });
    expect((await within(list).findAllByRole('button', { name: /^ดูสรุป / })).length).toBeGreaterThanOrEqual(2);
    // its own [ปิด] folds it again
    fireEvent.click(within(history).getByRole('button', { name: 'ปิด' }));
    expect(screen.queryByRole('region', { name: 'รายการเกม' })).toBeNull();
    expect(screen.getByRole('button', { name: 'ดูประวัติเกมเก่า' }).getAttribute('aria-expanded')).toBe('false');
  });
});
