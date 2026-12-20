// ISK-260: a "ออกจากห้อง" button always visible in the app header (next to the name chip) + a line on the home page after leaving.
import { CONTRACT_FIXTURES } from '@isekai/protocol/contract';
import type { GameView } from '@isekai/protocol';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App.tsx';
import { MOCK_TOKEN, installMock, mockBaseUrl } from '../src/mock/install.ts';
import { loadKnownTokens, rememberSession, saveToken, TOKEN_KEY } from '../src/session.ts';

const LOBBY_GAME_NAME = (CONTRACT_FIXTURES.GameView[0] as GameView).name;
const HINT = 'ที่นั่งยังอยู่ กลับมาได้จากเกมของฉัน';
const LEFT = 'ออกจากห้องแล้ว ที่นั่งยังอยู่ กลับมาได้จากเกมของฉัน';

let restore: (() => void) | undefined;
const header = () => screen.getByRole('banner');
const leaveBtn = () => within(header()).getByRole('button', { name: 'ออกจากห้อง' });

function boot(scenario: string) {
  restore = installMock();
  if (scenario !== 'guest') {
    saveToken(MOCK_TOKEN);
    rememberSession({ token: MOCK_TOKEN });
  }
  render(<App apiBaseUrl={mockBaseUrl(scenario, 'isk260')} />);
}
const compact = () => vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('max-width'), addEventListener() {}, removeEventListener() {} }));
const waitForMe = async () => within(await screen.findByRole('banner')).findByRole('button', { name: 'นก' });
const status = () => screen.getByRole('status');
const noLeftLine = () => screen.queryByText(/ออกจากห้องแล้ว/);

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  restore?.();
  restore = undefined;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('ISK-260', () => {
  it('ISK-260_C1_leave_button_visible', async () => {
    boot('lobby');
    await waitForMe();
    const btn = await within(header()).findByRole('button', { name: 'ออกจากห้อง' });
    expect(btn.textContent).toContain('ออกจากห้อง');
    expect(btn.getAttribute('title')).toBe(HINT);
    expect(btn.getAttribute('data-design')).toBe('leave-room');
    expect(btn.querySelector('svg')).not.toBeNull();
    expect(screen.queryByRole('menu')).toBeNull(); // no need to open the name menu
  });

  it('ISK-260_C2_leave_button_leaves', async () => {
    boot('lobby');
    await waitForMe();
    const before = loadKnownTokens();
    expect(before).toContain(MOCK_TOKEN);
    expect(localStorage.getItem(TOKEN_KEY)).toBe(MOCK_TOKEN);
    const spy = vi.spyOn(globalThis, 'fetch');
    const callsBefore = spy.mock.calls.length;
    fireEvent.click(leaveBtn());
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
    expect(await screen.findByLabelText('โค้ดเกม')).toBeTruthy();
    expect(status().textContent).toContain(LEFT);
    await new Promise((r) => setTimeout(r, 50));
    // nothing is written (no logout, no leave call); ISK-207: the home's 'เล่นต่อ' box and /health only read
    const sent = spy.mock.calls.slice(callsBefore).map(([i, init]) => ({
      url: String(i instanceof Request ? i.url : i),
      method: (init?.method ?? (i instanceof Request ? i.method : 'GET')).toUpperCase(),
    }));
    expect(sent.filter((c) => c.method !== 'GET')).toEqual([]);
    expect(sent.filter((c) => !/\/(health|api\/game(\/log)?)$/.test(c.url))).toEqual([]);
    expect(loadKnownTokens()).toContain(MOCK_TOKEN);
    expect(loadKnownTokens()).toHaveLength(before.length);
    expect(within(header()).queryByRole('button', { name: 'นก' })).toBeNull();
  });

  it('ISK-260_C3_open_my_games_and_rejoin_clear_line', async () => {
    boot('lobby');
    await waitForMe();
    fireEvent.click(leaveBtn());
    await screen.findByLabelText('โค้ดเกม');
    expect(status().textContent).toContain(LEFT);
    fireEvent.click(within(status()).getByRole('button', { name: 'ดูในเกมของฉัน' }));
    const region = await screen.findByRole('region', { name: 'เกมของฉัน' });
    expect(await within(region).findByText(LOBBY_GAME_NAME)).toBeTruthy();
    fireEvent.click(within(header()).getByRole('button', { name: 'หน้าแรก' }));
    await screen.findByLabelText('โค้ดเกม');
    expect(noLeftLine()).toBeNull();

    // leave again, then join a game: the line is gone
    cleanup();
    restore?.();
    localStorage.clear();
    boot('lobby');
    await waitForMe();
    fireEvent.click(leaveBtn());
    await screen.findByLabelText('โค้ดเกม');
    expect(status().textContent).toContain(LEFT);
    fireEvent.change(screen.getByLabelText('โค้ดเกม'), { target: { value: 'ABC123' } });
    fireEvent.change(screen.getByLabelText('ชื่อที่เพื่อนจะเห็น'), { target: { value: 'นก' } });
    fireEvent.click(screen.getByRole('button', { name: 'เข้าร่วม' }));
    await waitForMe();
    expect(noLeftLine()).toBeNull();
  });

  it('ISK-260_C4_menu_item_renamed', async () => {
    boot('lobby');
    const chip = await waitForMe();
    fireEvent.click(chip);
    expect(screen.getByRole('menuitem', { name: 'ออกจากห้อง' })).toBeTruthy();
    expect(screen.queryByText(/ออกจากเกม/)).toBeNull();
    fireEvent.click(screen.getByRole('menuitem', { name: 'ออกจากห้อง' }));
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
    expect(await screen.findByLabelText('โค้ดเกม')).toBeTruthy();
    expect(status().textContent).toContain(LEFT);
    expect(loadKnownTokens()).toContain(MOCK_TOKEN);
    expect(within(header()).queryByRole('button', { name: 'นก' })).toBeNull();
  });

  it('ISK-260_C4b_escape_closes_menu', async () => {
    boot('lobby');
    const chip = await waitForMe();
    fireEvent.click(chip);
    expect(screen.getByRole('menuitem', { name: 'ออกจากห้อง' })).toBeTruthy();
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('menuitem', { name: 'ออกจากห้อง' })).toBeNull());
    expect(document.activeElement).toBe(chip);
  });

  it('ISK-260_C5_guest_has_no_leave', async () => {
    boot('guest');
    expect(await screen.findByLabelText('โค้ดเกม')).toBeTruthy();
    expect(within(header()).queryByRole('button', { name: 'ออกจากห้อง' })).toBeNull();
    expect(within(header()).queryByRole('button', { name: /นก/ })).toBeNull();
    expect(noLeftLine()).toBeNull();
  });

  it('ISK-260_C6_leave_from_games_and_style_views', async () => {
    for (const nav of ['เกมของฉัน', 'สไตล์ของฉัน']) {
      boot('lobby');
      await waitForMe();
      fireEvent.click(within(header()).getByRole('button', { name: nav }));
      expect(within(header()).getByRole('button', { name: nav }).getAttribute('aria-current')).toBe('page');
      fireEvent.click(leaveBtn());
      expect(await screen.findByLabelText('โค้ดเกม')).toBeTruthy();
      expect(status().textContent).toContain(LEFT);
      expect(within(header()).getByRole('button', { name: 'หน้าแรก' }).getAttribute('aria-current')).toBe('page');
      cleanup();
      restore?.();
      restore = undefined;
      localStorage.clear();
    }
  });

  it('ISK-260_C7_closed_game_keeps_old_route', async () => {
    boot('closed-lobby');
    const dialog = await screen.findByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button'));
    expect(await screen.findByRole('region', { name: 'เกมของฉัน' })).toBeTruthy();
    expect(noLeftLine()).toBeNull();
    fireEvent.click(within(header()).getByRole('button', { name: 'หน้าแรก' }));
    await screen.findByLabelText('โค้ดเกม');
    expect(noLeftLine()).toBeNull();
  });

  it('ISK-260_C8_compact_icon_only', async () => {
    compact();
    boot('lobby');
    await waitForMe();
    const btn = await within(header()).findByRole('button', { name: 'ออกจากห้อง' });
    expect(btn.textContent?.trim()).toBe('');
    expect(btn.querySelector('svg')).not.toBeNull();
  });
});
