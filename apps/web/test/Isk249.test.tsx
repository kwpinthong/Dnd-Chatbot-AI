// ISK-249: the masthead of the desktop Play room (mockup UI-P1 header.masthead): party cards, the clock line.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { RoomState } from '@isekai/protocol';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { installMock, MOCK_TOKEN, mockBaseUrl } from '../src/mock/install.ts';
import { DESIGN_CHARACTER, DESIGN_ROOM } from '../src/mock/scenarios.ts';
import { PlayRoom } from '../src/PlayRoom.tsx';
import { TopBar } from '../src/play/TopBar.tsx';

let uninstall: () => void = () => {};
beforeEach(() => {
  localStorage.clear();
  uninstall = installMock({ timeScale: 0.01, latencyMs: 0 });
});
afterEach(() => {
  cleanup();
  uninstall();
});

const show = (room: RoomState) => render(<TopBar room={room} character={DESIGN_CHARACTER} gameName="เงาใต้โบสถ์" />);
const cards = () => [...document.querySelectorAll<HTMLElement>('[data-design=party-card]')];
const cardOf = (name: string) => cards().find((c) => c.textContent?.includes(name))!;

describe('ISK-249', () => {
  it('ISK-249_C6_party_cards', () => {
    show(DESIGN_ROOM);
    expect(cards()).toHaveLength(4);
    const me = within(cardOf('ไค'));
    expect(cardOf('ไค').classList.contains('me')).toBe(true);
    expect(me.getByText('เจ้า')).toBeTruthy();
    const hp = me.getByRole('progressbar');
    expect(hp.getAttribute('value')).toBe('28');
    expect(hp.getAttribute('max')).toBe('40');
    for (const name of ['มิน', 'ต้น', 'เมย์']) {
      const card = cardOf(name);
      expect(card, name).toBeTruthy();
      expect(card.classList.contains('me')).toBe(false);
      expect(card.querySelector('img')).toBeNull();
      expect(within(card).queryAllByRole('progressbar')).toHaveLength(0);
      expect(card.textContent).not.toMatch(/ส่งแล้ว|พิมพ์อยู่/);
    }
  });

  it('ISK-249_C7_offline_card_dim', () => {
    show({ ...DESIGN_ROOM, members: DESIGN_ROOM.members.map((m) => (m.name === 'เมย์' ? { ...m, online: false } : m)) });
    expect(cards()).toHaveLength(4);
    expect(cardOf('เมย์').classList.contains('off')).toBe(true);
    for (const name of ['ไค', 'มิน', 'ต้น']) expect(cardOf(name).classList.contains('off'), name).toBe(false);
  });

  it('ISK-249_menu_self_tab', async () => {
    const noop = () => {};
    render(<PlayRoom apiBaseUrl={mockBaseUrl('design-play', 'i249-menu')} token={MOCK_TOKEN} onBack={noop} onGameList={noop} onNeedCharacter={noop} onSessionLost={noop} />);
    fireEvent.click(await within(await screen.findByRole('banner')).findByRole('button', { name: 'เมนู' }));
    // the old 'ประวัติ' is still in the menu next to the new item
    expect(screen.getByRole('button', { name: 'ประวัติ' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'ตัวฉัน' }));
    const sheet = await screen.findByRole('dialog', { name: 'แผงข้อมูล' });
    expect(within(sheet).getByRole('tab', { name: 'ตัวฉัน' }).getAttribute('aria-selected')).toBe('true');
  });

  it('ISK-249_C8_clock_second_line', () => {
    const { unmount } = show({ ...DESIGN_ROOM, weather: null });
    expect(document.querySelector('[data-design=clock-line2]')?.textContent).toContain('อากาศ: รอ GM');
    unmount();
    show(DESIGN_ROOM);
    expect(document.querySelector('[data-design=clock-line2]')?.textContent).toBe('ยามดึก · ฝนตก');
    expect(document.querySelector('[data-design=clock-line1]')?.textContent).toBe('วันที่ 3 · ตา 2/2');
  });
});
