// ISK-210: the waiting room as the UI-E4 board draws it: players on the left, the code card + locked settings on the right.
// C1-C8 here (C9 / C10 / C11 / C14 are e2e/design/ISK-210.design.ts, C12 is e2e/ISK-210_C12_owner_start_delete.e2e.ts).
import { GameView, type RoomServerMessage } from '@isekai/protocol';
import { CONTRACT_FIXTURES } from '@isekai/protocol/contract';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Lobby } from '../src/Lobby.tsx';
import { mockHttp } from '../src/mock/http.ts';
import { installMock, MOCK_TOKEN, mockBaseUrl } from '../src/mock/install.ts';
import { scenarioById } from '../src/mock/scenarios.ts';
import { loadKnownTokens } from '../src/session.ts';

const noop = () => {};
let uninstall: () => void;
let cell = 0;
const base = (scenario: string) => mockBaseUrl(scenario, `i210${++cell}`);
const gameOf = (id: string) => {
  const reply = mockHttp(scenarioById(id), { method: 'GET', path: '/api/game' });
  if (!('status' in reply)) throw new Error(`${id}: GET /api/game has no answer`);
  return GameView.parse(reply.body);
};
const START_BLOCKED = CONTRACT_FIXTURES.LobbyStartBlockedEvent[0]!.reason;

beforeEach(() => {
  localStorage.clear();
  uninstall = installMock({ timeScale: 0.01, latencyMs: 0 });
});
afterEach(() => {
  cleanup();
  uninstall();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
});

const lobby = (scenario: string, more: Partial<Parameters<typeof Lobby>[0]> = {}) =>
  render(<Lobby apiBaseUrl={base(scenario)} token={MOCK_TOKEN} onSessionLost={noop} pollMs={60_000} {...more} />);
const members = async () => within(await screen.findByRole('list', { name: 'สมาชิก' })).getAllByRole('listitem');
const rowOf = (rows: HTMLElement[], name: string) => rows.find((r) => r.querySelector('strong')?.textContent === name)!;
/** Every call to `method path` the page made. */
const calls = (spy: { mock: { calls: unknown[][] } }, method: string, path: string) =>
  spy.mock.calls.filter(([input, init]) => String(input).endsWith(path) && ((init as RequestInit | undefined)?.method ?? 'GET') === method);
/** Answers `method path` with `reply`; every other request goes to the mock as before. */
function answer(method: string, path: string, reply: () => Response) {
  vi.restoreAllMocks(); // a spy of this test would be this spy's "real" fetch (and its counts)
  const real = globalThis.fetch;
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => (String(input).endsWith(path) && (init?.method ?? 'GET') === method ? reply() : real(input, init)));
}

describe('ISK-210 the waiting room (UI-E4)', () => {
  it('ISK-210_C1_e4_owner_view: 4 players, the owner mark, 3 ready / 1 waiting, a start button that cannot be pressed and says why, the delete box', async () => {
    lobby('design-e4');
    const rows = await members();
    expect(rows).toHaveLength(4);
    expect(rows.map((r) => r.querySelector('strong')?.textContent)).toEqual(['ไค', 'มิน', 'ต้น', 'เมย์']);
    expect(within(rows[0]!).getByText(/เจ้าของห้อง/)).toBeTruthy();
    for (const r of rows.slice(1)) expect(within(r).queryByText(/เจ้าของห้อง/)).toBeNull();
    const list = screen.getByRole('list', { name: 'สมาชิก' });
    expect(within(list).getAllByText('พร้อม')).toHaveLength(3);
    expect(within(list).getAllByText('รอ')).toHaveLength(1);
    expect(within(rowOf(rows, 'ต้น')).getByText('รอ')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'ผู้เล่น 4/6' })).toBeTruthy();

    const start = screen.getByRole('button', { name: 'เริ่มผจญภัย' }) as HTMLButtonElement;
    expect(start.disabled).toBe(true);
    const why = screen.getByText('รอต้นสร้างตัวละครอีก 1 คน');
    expect(start.getAttribute('aria-describedby')).toBe(why.id);
    expect(screen.getByText('ลบเกมนี้')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'ลบเกม' })).toBeTruthy();
  });

  it('ISK-210_C2_owner_starts: every player ready -> [เริ่มผจญภัย] sends POST /api/game/start once and the play room opens; 409 not_ready says why beside the button and stays', async () => {
    const e4 = gameOf('design-e4');
    const everyone: GameView = { ...e4, members: e4.members.map((m) => ({ ...m, ready: true, hasCharacter: true })), startBlockers: [] };
    const spy = vi.spyOn(globalThis, 'fetch');
    lobby('design-e4', { initial: everyone });
    const start = (await screen.findByRole('button', { name: 'เริ่มผจญภัย' })) as HTMLButtonElement;
    expect(start.disabled).toBe(false);
    fireEvent.click(start);
    await waitFor(() => expect(calls(spy, 'POST', '/api/game/start')).toHaveLength(1));
    expect(await screen.findByText('เชื่อมต่อแล้ว', {}, { timeout: 8000 })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'เริ่มผจญภัย' })).toBeNull();
    expect(calls(spy, 'POST', '/api/game/start')).toHaveLength(1);
    cleanup();

    const refused = answer('POST', '/api/game/start', () => Response.json({ code: 'not_ready', message: 'ยังเริ่มไม่ได้ รอทุกคนสร้างตัวละครและกดพร้อมก่อน' }, { status: 409 }));
    lobby('design-e4', { initial: everyone });
    fireEvent.click(await screen.findByRole('button', { name: 'เริ่มผจญภัย' }));
    const message = await screen.findByText('ยังเริ่มไม่ได้ รอทุกคนสร้างตัวละครและกดพร้อมก่อน');
    expect(calls(refused, 'POST', '/api/game/start')).toHaveLength(1);
    expect(message.closest('.lobby__actions')?.contains(screen.getByRole('button', { name: 'เริ่มผจญภัย' }))).toBe(true);
    expect(screen.getByRole('list', { name: 'สมาชิก' })).toBeTruthy();
    expect(screen.queryByText('เชื่อมต่อแล้ว')).toBeNull();
  });

  it('ISK-210_C3_other_player_view: no [เริ่มผจญภัย] and no delete box; [พร้อม] -> POST ready -> our mark and [ยกเลิกพร้อม]; single has no start button', async () => {
    const spy = vi.spyOn(globalThis, 'fetch');
    lobby('lobby-waiting');
    const rows = await members();
    expect(within(rowOf(rows, 'นก')).queryByText('พร้อม')).toBeNull();
    expect(screen.queryByRole('button', { name: 'เริ่มผจญภัย' })).toBeNull();
    expect(screen.queryByText('ลบเกมนี้')).toBeNull();
    expect(screen.queryByRole('button', { name: 'ลบเกม' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'พร้อม' }));
    expect(await screen.findByRole('button', { name: 'ยกเลิกพร้อม' })).toBeTruthy();
    expect(calls(spy, 'POST', '/api/game/ready')).toHaveLength(1);
    expect(within(rowOf(await members(), 'นก')).getByText('พร้อม')).toBeTruthy();
    cleanup();

    lobby('lobby-single');
    expect(await screen.findByText('กดพร้อมเพื่อเริ่มเกม')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'พร้อม' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'เริ่มผจญภัย' })).toBeNull();
  });

  it('ISK-210_C4_delete_game: [ลบเกม] asks "ลบเกม หุบเขาเถ้าถ่าน?"; [ยกเลิก] sends nothing; [ลบเกม] sends DELETE once, goes home and forgets the game; 409 game_started says so', async () => {
    const spy = vi.spyOn(globalThis, 'fetch');
    const onLeave = vi.fn();
    lobby('design-e4', { onLeave });
    fireEvent.click(await screen.findByRole('button', { name: 'ลบเกม' }));
    let dialog = await screen.findByRole('alertdialog', { name: 'ลบเกม หุบเขาเถ้าถ่าน?' });
    expect(within(dialog).getByText('ผู้เล่นทุกคนจะออกจากห้อง กู้คืนไม่ได้')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'ยกเลิก' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(calls(spy, 'DELETE', '/api/game')).toHaveLength(0);
    expect(onLeave).not.toHaveBeenCalled();

    expect(loadKnownTokens()).toContain(MOCK_TOKEN);
    fireEvent.click(screen.getByRole('button', { name: 'ลบเกม' }));
    dialog = await screen.findByRole('alertdialog', { name: 'ลบเกม หุบเขาเถ้าถ่าน?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'ลบเกม' }));
    await waitFor(() => expect(onLeave).toHaveBeenCalledTimes(1));
    expect(calls(spy, 'DELETE', '/api/game')).toHaveLength(1);
    expect(loadKnownTokens()).not.toContain(MOCK_TOKEN);
    cleanup();

    const started = answer('DELETE', '/api/game', () => Response.json({ code: 'game_started', message: 'game started' }, { status: 409 }));
    const leave = vi.fn();
    lobby('design-e4', { onLeave: leave });
    fireEvent.click(await screen.findByRole('button', { name: 'ลบเกม' }));
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'ลบเกม' }));
    expect(await screen.findByText('เกมเริ่มแล้ว ลบไม่ได้')).toBeTruthy();
    expect(calls(started, 'DELETE', '/api/game')).toHaveLength(1);
    expect(leave).not.toHaveBeenCalled();
  });

  it('ISK-210_C5_room_deleted: a ws room_deleted, or a 410 game_deleted, gives the "ห้องนี้ถูกลบแล้ว" modal; [กลับหน้าแรก] goes home', async () => {
    class FakeSocket {
      static all: FakeSocket[] = [];
      static readonly OPEN = 1;
      readyState = 1;
      onopen: (() => void) | null = null;
      onmessage: ((event: { data: string }) => void) | null = null;
      onclose: (() => void) | null = null;
      url: string;
      constructor(url: string) {
        this.url = url;
        FakeSocket.all.push(this);
      }
      send() {}
      close() {
        this.readyState = 3;
      }
    }
    vi.stubGlobal('WebSocket', FakeSocket);
    const onLeave = vi.fn();
    lobby('lobby-waiting', { onLeave });
    await members();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    const socket = FakeSocket.all.at(-1)!;
    act(() => socket.onopen?.());
    act(() => socket.onmessage?.({ data: JSON.stringify({ type: 'room_deleted' } satisfies RoomServerMessage) }));
    const dialog = await screen.findByRole('alertdialog', { name: 'ห้องนี้ถูกลบแล้ว' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'กลับหน้าแรก' }));
    expect(onLeave).toHaveBeenCalledTimes(1);
    cleanup();

    answer('GET', '/api/game', () => Response.json({ code: 'game_deleted', message: 'deleted' }, { status: 410 }));
    const leave = vi.fn();
    lobby('lobby-waiting', { initial: gameOf('lobby-waiting'), pollMs: 20, onLeave: leave });
    const modal = await screen.findByRole('alertdialog', { name: 'ห้องนี้ถูกลบแล้ว' }, { timeout: 3000 });
    expect(screen.queryByRole('list', { name: 'สมาชิก' })).toBeNull();
    fireEvent.click(within(modal).getByRole('button', { name: 'กลับหน้าแรก' }));
    expect(leave).toHaveBeenCalledTimes(1);
  });

  it('ISK-210_C6_copy_code: [คัดลอกโค้ด] puts the code on the clipboard and says so; a failing clipboard says to copy by hand', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    lobby('lobby');
    await members();
    expect(screen.getByText('K7Q-2MX')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'คัดลอกโค้ด' }));
    expect(await screen.findByText('คัดลอกโค้ด K7Q-2MX แล้ว')).toBeTruthy();
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText).toHaveBeenCalledWith('K7Q-2MX');
    cleanup();

    Object.defineProperty(navigator, 'clipboard', { value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) }, configurable: true });
    lobby('lobby');
    await members();
    fireEvent.click(screen.getByRole('button', { name: 'คัดลอกโค้ด' }));
    expect(await screen.findByText('คัดลอกไม่ได้ เลือกโค้ดแล้วคัดลอกเอง')).toBeTruthy();
    expect(screen.queryByText(/^คัดลอกโค้ด K7Q-2MX แล้ว/)).toBeNull();
  });

  it('ISK-210_C7_locked_settings: tone, NPC lines, 12 days in the box; no character -> [ตัวละครของฉัน] opens the character page', async () => {
    lobby('design-e4');
    await members();
    const box = screen.getByRole('region', { name: 'ตั้งค่าที่ล็อกแล้ว' });
    expect(within(box).getByText('นิยายแฟนตาซีร่วมสมัย')).toBeTruthy();
    expect(within(box).getByText('ปกติ')).toBeTruthy();
    expect(within(box).getByText('12 วันในโลก')).toBeTruthy();
    cleanup();

    lobby('no-character');
    await members();
    expect(screen.queryByLabelText('ชื่อจริง')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'ตัวละครของฉัน' }));
    expect(await screen.findByLabelText('ชื่อจริง')).toBeTruthy();
    expect(screen.queryByRole('list', { name: 'สมาชิก' })).toBeNull();
  });

  it('ISK-210_C8_closed_failed_blocked: a closed lobby is a P3 modal (icon, divider, one button); a failed load is the S1 error box; the AI GM not ready shows beside [เริ่มผจญภัย]', async () => {
    lobby('closed-lobby');
    let dialog = await screen.findByRole('alertdialog', { name: 'เกมถูกปิดโดยผู้ดูแล' });
    expect(dialog.querySelector('img, svg')).not.toBeNull();
    expect(within(dialog).getByRole('separator')).toBeTruthy();
    expect(within(dialog).getAllByRole('button')).toHaveLength(1);
    expect(within(dialog).getByRole('button', { name: 'กลับหน้าแรก' })).toBeTruthy();
    cleanup();

    lobby('closed-reopen');
    dialog = await screen.findByRole('alertdialog', { name: 'เกมถูกปิดโดยผู้ดูแล' });
    expect(dialog.querySelector('img, svg')).not.toBeNull();
    expect(within(dialog).getByRole('separator')).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: 'ไปหน้าสรุปเกม' })).toBeTruthy();
    cleanup();

    lobby('lobby-load-failed');
    const failed = await screen.findByRole('alert');
    expect(failed.className).toContain('state--error');
    expect(failed.textContent).toContain('โหลดห้องรอไม่ได้');
    expect(within(failed).getByRole('button', { name: 'ลองใหม่' })).toBeTruthy();
    cleanup();

    lobby('lobby-start-blocked');
    const start = await screen.findByRole('button', { name: 'เริ่มผจญภัย' });
    expect((start as HTMLButtonElement).disabled).toBe(false);
    const reason = await screen.findByText(START_BLOCKED);
    expect(reason.closest('.lobby__actions')?.contains(start)).toBe(true);
  });
});
