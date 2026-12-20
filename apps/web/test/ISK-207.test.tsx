// ISK-207: the home page (UI-E1 / phone): hero, the join frame (code + name), the 'เล่นต่อ' box and the admin link.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App.tsx';
import { installMock, mockBaseUrl } from '../src/mock/install.ts';
import { scenarioById } from '../src/mock/scenarios.ts';
import { coverFor } from '../src/play/cover.ts';
import { TOKEN_KEY } from '../src/session.ts';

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
  return { url: mockBaseUrl(scenario, `c${++cell}`), spy };
}

const joinForm = () => screen.findByRole('form', { name: 'เข้าร่วมห้อง' });

describe('ISK-207 home page', () => {
  it('ISK-207_C1_guest_join_frame: code + name, no PIN, the player code folded, no เล่นต่อ box', async () => {
    const { url } = mock('guest');
    render(<App apiBaseUrl={url} />);
    const form = await joinForm();
    expect(within(form).getByLabelText('โค้ดเกม')).toBeTruthy();
    expect(within(form).getByLabelText('ชื่อที่เพื่อนจะเห็น')).toBeTruthy();
    expect(screen.queryByLabelText(/PIN/i)).toBeNull();
    expect(document.body.textContent).not.toMatch(/PIN/);

    expect(screen.queryByLabelText('รหัสผู้เล่น (ไม่บังคับ)')).toBeNull();
    expect(screen.queryByLabelText('ไม่ต้องเก็บสไตล์ของฉัน')).toBeNull();
    const more = within(form).getByRole('button', { name: 'ตัวเลือกเพิ่ม' });
    expect(more.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(more);
    expect(more.getAttribute('aria-expanded')).toBe('true');
    expect(within(form).getByLabelText('รหัสผู้เล่น (ไม่บังคับ)')).toBeTruthy();
    expect(within(form).getByRole('checkbox', { name: 'ไม่ต้องเก็บสไตล์ของฉัน' })).toBeTruthy();

    expect(screen.queryByRole('region', { name: 'เล่นต่อ' })).toBeNull();
  });

  it('ISK-207_C2_continue_box: two newest games, status, meta, cover, press = open, ดูเกมทั้งหมด', async () => {
    const rows = scenarioById('design-e1').homeRows!;
    expect(rows).toHaveLength(2);
    const { url } = mock('design-e1');
    render(<App apiBaseUrl={url} sessions={rows} />);
    const box = await screen.findByRole('region', { name: 'เล่นต่อ' });
    const items = within(box).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(within(items[0]!).getByText('หุบเขาเถ้าถ่าน')).toBeTruthy();
    expect(within(items[1]!).getByText('หอระฆังเงียบ')).toBeTruthy();
    expect(await within(items[0]!).findByText('วันที่ 3 · 4 ผู้เล่น')).toBeTruthy();
    expect(await within(items[1]!).findByText('2 ผู้เล่น')).toBeTruthy();
    expect(within(items[0]!).getByText('กำลังเล่น')).toBeTruthy();
    expect(within(items[1]!).getByText('กำลังเตรียมตัว')).toBeTruthy();
    expect(within(items[1]!).queryByText(/วันที่/)).toBeNull();

    const cover = coverFor(rows[0]!.gameId!);
    expect(cover).not.toBe('');
    expect(items[0]!.querySelector('img')!.getAttribute('src')).toBe(cover);
    expect(items[0]!.querySelector('img')!.getAttribute('alt')).toBe('');

    fireEvent.click(within(items[0]!).getByRole('button', { name: /หุบเขาเถ้าถ่าน/ }));
    await waitFor(() => expect(localStorage.getItem(TOKEN_KEY)).toBe(rows[0]!.token));
    expect(screen.queryByLabelText('โค้ดเกม')).toBeNull();
  });

  it('ISK-207_C2b_see_all_games: ดูเกมทั้งหมด opens เกมของฉัน', async () => {
    const rows = scenarioById('design-e1').homeRows!;
    const { url } = mock('design-e1');
    render(<App apiBaseUrl={url} sessions={rows} />);
    const box = await screen.findByRole('region', { name: 'เล่นต่อ' });
    expect(screen.queryByRole('region', { name: 'เกมของฉัน' })).toBeNull();
    fireEvent.click(within(box).getByRole('button', { name: 'ดูเกมทั้งหมด' }));
    expect(await screen.findByRole('region', { name: 'เกมของฉัน' })).toBeTruthy();
  });

  it('ISK-207_C3_join_body_and_disabled: code + name + player code posted, no pin; empty name blocks', async () => {
    const calls: { url: string; body: unknown }[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const u = String(input);
        if (u.endsWith('/health')) return Response.json({ ok: true, db: 'connected' });
        if (u.endsWith('/api/join')) {
          calls.push({ url: u, body: JSON.parse(String(init?.body)) });
          return Response.json({ code: 'game_not_found', message: 'ไม่พบเกมจากโค้ดนี้' }, { status: 404 });
        }
        throw new Error(`unexpected ${u}`);
      }),
    );
    render(<App apiBaseUrl="" />);
    const form = await joinForm();
    fireEvent.change(within(form).getByLabelText('โค้ดเกม'), { target: { value: '7K2Q' } });
    fireEvent.click(within(form).getByRole('button', { name: 'ตัวเลือกเพิ่ม' }));
    fireEvent.change(within(form).getByLabelText('รหัสผู้เล่น (ไม่บังคับ)'), { target: { value: 'abc' } });

    // no name yet: the button is off, says why, and a press posts nothing
    const join = within(form).getByRole('button', { name: 'เข้าร่วม' }) as HTMLButtonElement;
    expect(join.disabled).toBe(true);
    expect(within(form).getByText('ใส่โค้ดเกมและชื่อให้ครบก่อน')).toBeTruthy();
    fireEvent.click(join);
    expect(calls).toHaveLength(0);

    fireEvent.change(within(form).getByLabelText('ชื่อที่เพื่อนจะเห็น'), { target: { value: 'ไค' } });
    await waitFor(() => expect((within(form).getByRole('button', { name: 'เข้าร่วม' }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(within(form).getByRole('button', { name: 'เข้าร่วม' }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]!.body).toEqual({ inviteCode: '7K2Q', name: 'ไค', playerCode: 'abc' });
    expect(Object.keys(calls[0]!.body as object)).not.toContain('pin');
  });

  it('ISK-207_C4_states_and_admin_link: server down message + retry in the join frame, checking bar, /admin link', async () => {
    const down = mock('home-server-down');
    render(<App apiBaseUrl={down.url} />);
    const form = await joinForm();
    const alert = await within(form).findByRole('alert');
    expect(alert.textContent).toMatch(/ต่อ.*ไม่ได้/);
    expect(within(form).getByRole('button', { name: 'ลองใหม่' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'ผู้ดูแลระบบ' }).getAttribute('href')).toBe('/admin');
    cleanup();
    uninstall?.();

    const wait = mock('home-checking');
    render(<App apiBaseUrl={wait.url} />);
    const checking = await joinForm();
    expect(await within(checking).findByRole('status')).toBeTruthy();
    expect(within(checking).queryByRole('alert')).toBeNull();
  });
});
