// ISK-252: the skill window of desktop and phone as mockups P2 / M2 (dialog.panel-skills): head line, rows, [ยกเลิก] + main button.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { installMock, MOCK_TOKEN, mockBaseUrl } from '../src/mock/install.ts';
import { DESIGN_CHARACTER, DESIGN_INVENTORY } from '../src/mock/scenarios.ts';
import { SkillDialog } from '../src/play/chat/SkillDialog.tsx';
import { PlayRoom } from '../src/PlayRoom.tsx';

const noop = () => {};
const DRAFT = 'ข้าจะยืนบังมินไว้ แล้วฟัน Luminous Strike';
let uninstall: () => void;
let cell = 0;

beforeEach(() => {
  localStorage.clear();
  uninstall = installMock({ timeScale: 0.01, latencyMs: 0 });
});
afterEach(() => {
  cleanup();
  uninstall();
});

async function openInRoom() {
  render(<PlayRoom apiBaseUrl={mockBaseUrl('design-play', `i252-${++cell}`)} token={MOCK_TOKEN} onBack={noop} onGameList={noop} onNeedCharacter={noop} onSessionLost={noop} mock={{ draft: DRAFT }} />);
  const form = within(await screen.findByRole('region', { name: 'คำสั่งผู้เล่น' }));
  await screen.findByText('เชื่อมต่อแล้ว');
  fireEvent.click(form.getByRole('button', { name: 'ใช้สกิล' }));
  // the dialog's name carries the character's name, which loads after the first render
  const el = await screen.findByRole('dialog', { name: 'สกิลของไค' });
  return { form, el, dialog: within(el) };
}

function standalone(character: typeof DESIGN_CHARACTER) {
  render(<SkillDialog open onClose={noop} returnTo={createRef()} skills={DESIGN_INVENTORY.inventory.skills} character={character} onUse={noop} />);
  return within(screen.getByRole('dialog', { name: 'สกิลของไค' }));
}

describe('ISK-252', () => {
  it('ISK-252_C3_use_fills_box_and_closes', async () => {
    const { form, dialog } = await openInRoom();
    expect(dialog.getByRole('button', { name: 'ใช้สกิล' })).toBeTruthy();
    fireEvent.click(dialog.getByRole('button', { name: 'Calculated Blow' }));
    fireEvent.click(dialog.getByRole('button', { name: 'ใช้ Calculated Blow' }));
    expect(screen.queryByRole('dialog', { name: 'สกิลของไค' })).toBeNull();
    const value = (form.getByRole('textbox', { name: 'พิมพ์สิ่งที่จะทำ' }) as HTMLTextAreaElement).value;
    expect(value.startsWith('ใช้ Calculated Blow: ')).toBe(true);
    expect(value.endsWith(DRAFT)).toBe(true);
  });

  it('ISK-252_C4_chosen_row_stays_when_others_pressed', async () => {
    const { dialog } = await openInRoom();
    fireEvent.click(dialog.getByRole('button', { name: 'Luminous Strike' }));
    expect(dialog.getByRole('button', { name: 'Luminous Strike' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(dialog.getByRole('button', { name: 'Glare of Truth' }));
    fireEvent.click(dialog.getByRole('button', { name: 'Ward of Light' }));
    expect(dialog.getByRole('button', { name: 'Luminous Strike' }).getAttribute('aria-pressed')).toBe('true');
    expect(dialog.getByRole('button', { name: 'Glare of Truth' }).getAttribute('aria-pressed')).toBe('false');
    expect(dialog.getByRole('button', { name: 'Ward of Light' }).getAttribute('aria-pressed')).toBe('false');
    expect(dialog.getByRole('button', { name: 'ใช้ Luminous Strike' })).toBeTruthy();
  });

  it('ISK-252_C5_main_button_off_until_a_row_is_picked', async () => {
    const { dialog, el } = await openInRoom();
    expect(dialog.getAllByRole('listitem')).toHaveLength(6);
    const main = dialog.getByRole('button', { name: 'ใช้สกิล' }) as HTMLButtonElement;
    expect(main.textContent).toBe('ใช้สกิล');
    expect(main.disabled).toBe(true);
    expect(el.querySelector('.skill-grid__detail')).toBeNull();
    expect(dialog.getByRole('button', { name: 'ยกเลิก' })).toBeTruthy();
    expect(dialog.getByRole('button', { name: 'ปิด' })).toBeTruthy();
  });

  it('ISK-252_C7_no_status_no_status_part', () => {
    const dialog = standalone({ ...DESIGN_CHARACTER, conduct: 'เป็นกลาง', statuses: [] });
    expect(dialog.getByText('ไค · กรรม เป็นกลาง')).toBeTruthy();
    expect(screen.getByRole('dialog', { name: 'สกิลของไค' }).textContent).not.toContain('สถานะ');
    expect(dialog.getByText('เลือกสกิลที่จะใช้ในตานี้')).toBeTruthy();
  });

  it('ISK-252_C8_design_character_line', () => {
    const dialog = standalone(DESIGN_CHARACTER);
    // the status names are in <strong>: the line is read as the whole paragraph
    expect(dialog.getByText((_, el) => el?.tagName === 'P' && el.textContent === 'ไค · กรรม ใจดี · สถานะ หวาดกลัว')).toBeTruthy();
  });
});
