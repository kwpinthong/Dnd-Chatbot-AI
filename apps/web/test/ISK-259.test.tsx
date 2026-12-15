// ISK-259: no player PIN in the web: เกมของฉัน's expired row joins again with its own code + name in one press.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App.tsx';
import { installMock, mockBaseUrl } from '../src/mock/install.ts';
import { MY_GAMES, SCENARIOS, scenarioById } from '../src/mock/scenarios.ts';
import { KNOWN_TOKENS_KEY, loadKnownSessions } from '../src/session.ts';

let uninstall: (() => void) | undefined;

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  uninstall?.();
  uninstall = undefined;
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('ISK-259 web without a PIN', () => {
  it('ISK-259_C11_rejoin_row_without_pin', async () => {
    const expired = MY_GAMES.expired;
    localStorage.setItem(KNOWN_TOKENS_KEY, JSON.stringify(scenarioById('my-games-expired').myGames));
    uninstall = installMock({ timeScale: 0.01, latencyMs: 0 });
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    render(<App apiBaseUrl={mockBaseUrl('my-games-expired', 'isk-259-c11')} />);

    fireEvent.click(await screen.findByRole('button', { name: 'เกมของฉัน' }));
    const list = await screen.findByRole('region', { name: 'เกมของฉัน' });
    const row = (await within(list).findByText(expired.gameName!)).closest('li')!;
    const again = await within(row).findByRole('button', { name: 'เข้าใหม่' });
    expect(row.textContent).not.toContain('PIN');
    fireEvent.click(again);

    expect(await screen.findByRole('heading', { level: 1, name: expired.gameName! })).toBeTruthy();
    const joins = fetchSpy.mock.calls.filter(([url]) => String(url).endsWith('/api/join'));
    expect(joins).toHaveLength(1);
    expect(JSON.parse(String(joins[0]![1]!.body))).toEqual({ inviteCode: expired.inviteCode, name: expired.playerName });
    expect(screen.queryByLabelText('โค้ดเกม')).toBeNull();
    expect(loadKnownSessions()!.filter((r) => r.gameId === expired.gameId)).toEqual([expect.objectContaining({ token: 'mg-renewed' })]);

    const ids = SCENARIOS.map((s) => s.id);
    expect(ids).toContain('my-games-expired');
    expect(ids).not.toContain('my-games-wrong-pin');

    // The join form and the create form ask for no PIN.
    cleanup();
    localStorage.clear();
    render(<App apiBaseUrl={mockBaseUrl('guest', 'isk-259-c11-forms')} />);
    expect(await screen.findByLabelText('โค้ดเกม')).toBeTruthy();
    expect(screen.getByLabelText('ชื่อที่เพื่อนจะเห็น')).toBeTruthy();
    expect(screen.queryByLabelText(/PIN/)).toBeNull();
    expect(document.body.textContent).not.toContain('PIN');
    fireEvent.click(screen.getByRole('button', { name: 'สร้างเกมใหม่' }));
    expect(await screen.findByLabelText('ชื่อเกม')).toBeTruthy();
    expect(screen.queryByLabelText(/PIN/)).toBeNull();
    expect(document.body.textContent).not.toContain('PIN');
  });
});
