// ISK-261: leaving the room from the Play page: a door button beside the gear (desktop), "ออกจากห้อง" first in the menu (desktop + phone),
// and a question when the box still holds an unsent text.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installMock, MOCK_TOKEN, mockBaseUrl } from '../src/mock/install.ts';
import { scenarioById } from '../src/mock/scenarios.ts';
import { PlayRoom } from '../src/PlayRoom.tsx';
import { MobileLayout } from '../src/play/chat/MobileLayout.tsx';

const noop = () => {};
let uninstall: () => void;
let cell = 0;
const compact = () => vi.stubGlobal('matchMedia', (query: string) => ({ matches: true, media: query, addEventListener: noop, removeEventListener: noop, addListener: noop, removeListener: noop, onchange: null, dispatchEvent: () => false }));

beforeEach(() => {
  localStorage.clear();
  uninstall = installMock({ timeScale: 0.01, latencyMs: 0 });
});
afterEach(() => {
  cleanup();
  uninstall();
  vi.unstubAllGlobals();
});

const TYPED = 'ไปหาเซเรน่า';
const ASK = 'ข้อความที่พิมพ์ไว้ยังไม่ได้ส่ง ออกแล้วจะหาย';
/** The phone's menu before this task (ISK-178 MENU_ITEMS, recorded here): 'ออกจากห้อง' goes in front of these and nothing else moves. */
const PHONE_MENU_BEFORE = ['สถานที่', 'กระเป๋า', 'คนรอบตัว', 'แผนที่', 'ประวัติ', 'กลับห้องรอ', 'รายการเกม', 'รายงาน / ข้อเสนอ'];

async function playRoom(draft: string | undefined) {
  const leave = vi.fn();
  const { talkingTo, scene } = scenarioById('design-play');
  render(<PlayRoom apiBaseUrl={mockBaseUrl('design-play', `i261-${++cell}`)} token={MOCK_TOKEN} onBack={noop} onGameList={noop} onNeedCharacter={noop} onSessionLost={noop} onLeaveRoom={leave} mock={{ talkingTo, scene, ...(draft === undefined ? {} : { draft }) }} />);
  const mast = await waitFor(() => {
    const el = document.querySelector<HTMLElement>('[data-design=masthead]');
    expect(el).toBeTruthy();
    expect(screen.getByRole('textbox', { name: 'พิมพ์สิ่งที่จะทำ' })).toBeTruthy();
    return el!;
  });
  return { leave, mast };
}
const box = () => screen.getByRole('textbox', { name: 'พิมพ์สิ่งที่จะทำ' }) as HTMLTextAreaElement | HTMLInputElement;
const ask = () => screen.queryByRole('alertdialog', { name: 'ออกจากห้อง?' });
const names = (el: HTMLElement) => within(el).getAllByRole('button').map((b) => b.textContent?.trim() ?? '');

describe('ISK-261', () => {
  it('ISK_261_C1_door_leaves_at_once', async () => {
    const { leave, mast } = await playRoom('');
    expect(box().value).toBe('');
    fireEvent.click(within(mast).getByRole('button', { name: 'ออกจากห้อง' }));
    expect(leave).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('ISK_261_C2_typed_text_asks_first', async () => {
    const { leave, mast } = await playRoom(TYPED);
    expect(box().value).toBe(TYPED);
    const door = within(mast).getByRole('button', { name: 'ออกจากห้อง' });
    expect(door.getAttribute('title')).toBe('ที่นั่งยังอยู่ กลับมาได้จากเกมของฉัน');
    door.focus();
    fireEvent.click(door);
    const dlg = screen.getByRole('alertdialog', { name: 'ออกจากห้อง?' });
    expect(dlg.textContent).toContain(ASK);
    expect(leave).toHaveBeenCalledTimes(0);
    fireEvent.click(within(dlg).getByRole('button', { name: 'อยู่ต่อ' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(box().value).toBe(TYPED);
    expect(document.activeElement).toBe(door);
    expect(leave).toHaveBeenCalledTimes(0);
    fireEvent.click(door);
    fireEvent.click(within(screen.getByRole('alertdialog', { name: 'ออกจากห้อง?' })).getByRole('button', { name: 'ออกจากห้อง' }));
    expect(leave).toHaveBeenCalledTimes(1);
  });

  it('ISK_261_C3_blank_text_leaves_and_escape_stays', async () => {
    const blank = await playRoom('   ');
    expect(box().value).toBe('   ');
    fireEvent.click(within(blank.mast).getByRole('button', { name: 'ออกจากห้อง' }));
    expect(ask()).toBeNull();
    expect(blank.leave).toHaveBeenCalledTimes(1);
    cleanup();

    const typed = await playRoom(TYPED);
    fireEvent.click(within(typed.mast).getByRole('button', { name: 'ออกจากห้อง' }));
    const dlg = screen.getByRole('alertdialog', { name: 'ออกจากห้อง?' });
    fireEvent.keyDown(dlg, { key: 'Escape' });
    expect(ask()).toBeNull();
    expect(typed.leave).toHaveBeenCalledTimes(0);
    expect(box().value).toBe(TYPED);
  });

  it('ISK_261_C4_desktop_menu_first_item', async () => {
    const { leave } = await playRoom('');
    fireEvent.click(screen.getByRole('button', { name: 'เมนู' }));
    const menu = await waitFor(() => {
      const el = document.querySelector<HTMLElement>('[data-design=room-menu]');
      expect(el).toBeTruthy();
      return el!;
    });
    // (the button of the report box is named by feedbackText.open: 'รายงาน / ข้อเสนอ', the ฟีดแบ็ก of the brief)
    expect(names(menu)).toEqual(['ออกจากห้อง', 'ตัวฉัน', 'ประวัติ', 'กลับห้องรอ', 'รายการเกม', 'รายงาน / ข้อเสนอ']);
    fireEvent.click(within(menu).getByRole('button', { name: 'ออกจากห้อง' }));
    expect(leave).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('ISK_261_C5_phone_menu_first_item', async () => {
    compact();
    const { leave, mast } = await playRoom('');
    expect(document.querySelector('.v3m')).not.toBeNull();
    expect(mast.querySelector('[data-design=leave-room]')).toBeNull();
    expect(within(mast).queryByRole('button', { name: 'ออกจากห้อง' })).toBeNull();
    fireEvent.click(within(mast).getByRole('button', { name: 'เมนู' }));
    const nav = await screen.findByRole('navigation', { name: 'เมนู' });
    const got = names(nav);
    expect(got[0]).toBe('ออกจากห้อง');
    expect(got.slice(1)).toEqual(PHONE_MENU_BEFORE);
    fireEvent.click(within(nav).getByRole('button', { name: 'ออกจากห้อง' }));
    expect(leave).toHaveBeenCalledTimes(1);
  });

  it('ISK_261_C5b_layout_without_leave_has_no_item', () => {
    const none = () => {};
    function Phone() {
      const trigger = useRef<HTMLButtonElement>(null);
      return <MobileLayout hud={<div>HUD</div>} feed={<p>feed</p>} actions={<form aria-label="bar" />} panel={(tab) => <p>panel {tab}</p>} menu={{ open: true, onClose: none, trigger, actions: { onHistory: none, onBack: none, onGameList: none, onFeedback: none } }} />;
    }
    render(<Phone />);
    const nav = screen.getByRole('navigation', { name: 'เมนู' });
    expect(names(nav)[0]).toBe('สถานที่'); // the menu really rendered
    expect(within(nav).queryByRole('button', { name: 'ออกจากห้อง' })).toBeNull();
  });

  it('ISK_261_C6_stay_returns_focus_to_what_opened', async () => {
    const desk = await playRoom(TYPED);
    const gear = within(desk.mast).getByRole('button', { name: 'เมนู' });
    expect(gear.hasAttribute('data-menu-trigger')).toBe(true);
    fireEvent.click(gear);
    const menu = await waitFor(() => {
      const el = document.querySelector<HTMLElement>('[data-design=room-menu]');
      expect(el).toBeTruthy();
      return el!;
    });
    fireEvent.click(within(menu).getByRole('button', { name: 'ออกจากห้อง' }));
    const dlg = screen.getByRole('alertdialog', { name: 'ออกจากห้อง?' });
    expect(desk.leave).toHaveBeenCalledTimes(0);
    fireEvent.click(within(dlg).getByRole('button', { name: 'อยู่ต่อ' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(document.activeElement).toBe(gear);
    expect(desk.leave).toHaveBeenCalledTimes(0);
    cleanup();

    compact();
    const phone = await playRoom(TYPED);
    const menuBtn = within(phone.mast).getByRole('button', { name: 'เมนู' });
    fireEvent.click(menuBtn);
    const nav = await screen.findByRole('navigation', { name: 'เมนู' });
    fireEvent.click(within(nav).getByRole('button', { name: 'ออกจากห้อง' }));
    const dlg2 = await screen.findByRole('alertdialog', { name: 'ออกจากห้อง?' });
    expect(dlg2.textContent).toContain(ASK);
    fireEvent.click(within(dlg2).getByRole('button', { name: 'อยู่ต่อ' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(document.activeElement).toBe(menuBtn);
    expect(box().value).toBe(TYPED);
    expect(phone.leave).toHaveBeenCalledTimes(0);
  });
});
