// ISK-276: admin › AI usage of a game: the table of recent failed AI calls with the reason.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ADMIN_TOKEN_KEY, AdminDashboard } from '../src/AdminDashboard.tsx';
import { installMock, mockBaseUrl } from '../src/mock/install.ts';

let uninstall: () => void;
let cell = 0;

beforeEach(() => {
  uninstall = installMock({ timeScale: 0.01, latencyMs: 0 });
  localStorage.setItem(ADMIN_TOKEN_KEY, JSON.stringify({ token: 'adm1n', expiresAt: new Date(Date.now() + 3600_000).toISOString() }));
});
afterEach(() => {
  cleanup();
  uninstall();
  localStorage.clear();
});

async function openGame(scenario: string) {
  render(<AdminDashboard apiBaseUrl={mockBaseUrl(scenario, `f${++cell}`)} />);
  const card = await screen.findByRole('region', { name: 'ต่อเกม' });
  fireEvent.click(within(card).getByRole('button', { name: 'เมืองก่อนอุกกาบาต' }));
  return screen.findByRole('region', { name: /^เกม / });
}

const TITLE = 'เรียก AI ไม่สำเร็จล่าสุด';

describe('ISK-276', () => {
  it('ISK-276_C6_failed_calls_table', async () => {
    const game = await openGame('admin-usage-failures');
    expect(within(game).getByRole('heading', { name: TITLE })).toBeTruthy();
    const table = within(game).getByRole('table', { name: TITLE });
    const rows = within(table.querySelector('tbody')!).getAllByRole('row');
    expect(rows).toHaveLength(2);
    const first = within(rows[0]!);
    expect(first.getByText('2026-12-13 21:50:11')).toBeTruthy();
    expect(first.getByText('ตัดสินผล (resolve phase)')).toBeTruthy();
    expect(first.getByText('วัน 2 · EOSORIA · เทิร์น 1')).toBeTruthy();
    expect(first.getByText('provider ผิดพลาด (provider_error)')).toBeTruthy();
    expect(first.getByText(/messages\.0\.content: text content blocks must be non-empty/)).toBeTruthy();
    const second = rows[1]!;
    expect(within(second).getByText('สรุปความจำรายวัน')).toBeTruthy();
    const cells = [...second.querySelectorAll('td, th')].map((c) => c.textContent);
    // columns: time, purpose, period, kind, attempt, reason
    expect(cells[2]).toBe('-');
    expect(cells[5]).toBe('-');
    expect(cells[4]).toBe('2');

    cleanup();
    const plain = await openGame('admin-usage');
    // the game page really opened (its refusal-free tables are there) but has no failed-calls section
    expect(within(plain).getByRole('table', { name: 'แยกตาม purpose' })).toBeTruthy();
    expect(screen.queryByText(TITLE)).toBeNull();
  });
});
