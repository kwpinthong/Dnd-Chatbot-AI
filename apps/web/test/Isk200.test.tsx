// ISK-200: the right column of the desktop Play room as mockup P1: character card (face, name, karma word, HP / Stamina, coins), the status list, the 3-column skill grid.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DESIGN_CHARACTER, DESIGN_ENTRIES, DESIGN_INVENTORY, DESIGN_ROOM } from '../src/mock/scenarios.ts';
import { CharacterCard } from '../src/play/chat/CharacterCard.tsx';
import type { InfoData } from '../src/play/chat/InfoPanel.tsx';
import { SkillGrid } from '../src/play/chat/SkillGrid.tsx';

// ISK-250: the desktop page has no right column any more (the card and the grid are not on it), so the two pieces are drawn on their own
const info = { room: DESIGN_ROOM, entries: DESIGN_ENTRIES, secret: '' } as unknown as InfoData;
beforeEach(() => {
  localStorage.clear();
});
afterEach(() => {
  cleanup();
});

function playRoom(piece: 'card' | 'grid') {
  render(piece === 'card' ? <CharacterCard character={DESIGN_CHARACTER} info={info} /> : <SkillGrid inventory={DESIGN_INVENTORY.inventory as never} onUse={() => {}} />);
}
const region = async (name: string) => {
  await waitFor(() => expect(document.querySelector(`[data-design=${name}]`)).toBeTruthy());
  return document.querySelector(`[data-design=${name}]`) as HTMLElement;
};
const SKILLS = ['Blessing of Hearth', 'Luminous Strike', 'Ward of Light', 'Glare of Truth', 'Clear Horizon', 'Calculated Blow'];

describe('ISK-200', () => {
  it('ISK-200_C1_top_box_values', async () => {
    playRoom('card');
    const top =within(await region('self-top'));
    expect(await top.findByText('ไค')).toBeTruthy();
    expect(top.getByText('ใจดี')).toBeTruthy();
    const hp = await top.findByRole('meter', { name: 'HP' });
    expect(hp.getAttribute('aria-valuenow')).toBe('28');
    expect(hp.getAttribute('aria-valuemax')).toBe('40');
    const stamina = top.getByRole('meter', { name: /Stamina/ });
    expect(stamina.getAttribute('aria-valuenow')).toBe('14');
    expect(stamina.getAttribute('aria-valuemax')).toBe('30');
    expect(top.getByText('28/40')).toBeTruthy();
    expect(top.getByText('14/30')).toBeTruthy();
    expect(top.getByText('เหรียญ')).toBeTruthy();
    expect(top.getByText('18')).toBeTruthy();
    // the box did render its numbers, so "no karma number" below is about a loaded box
    expect((await region('self-top')).textContent).toContain('กรรม');
    expect((await region('self-top')).textContent).not.toMatch(/กรรม\s*[+-]?\d/);
    expect(top.queryByText(/กรรม\s*[+-]?\d/)).toBeNull();
  });

  it('ISK-200_C2_status_rows', async () => {
    playRoom('card');
    const status =within(await region('self-status'));
    expect(await status.findByRole('heading', { name: 'สถานะ' })).toBeTruthy();
    const fear = (await status.findByText('หวาดกลัว')).closest('li') as HTMLElement;
    expect(within(fear).getByText('ใช้สกิลฝ่ายดีไม่ได้ และทอยทุกครั้งแย่ลง')).toBeTruthy();
    expect(within(fear).getByRole('img')).toBeTruthy();
    expect(status.queryByText('อวยพร')).toBeNull();
  });

  it('ISK-200_C3_skill_grid', async () => {
    playRoom('grid');
    const content =within(await region('skills-content'));
    await waitFor(() => expect(content.getAllByRole('button')).toHaveLength(6));
    expect(content.getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(SKILLS);
    const glare = content.getByRole('button', { name: 'Glare of Truth' });
    expect(within(glare).getByText('0/1')).toBeTruthy();
    // only the used skill carries the badge
    expect(content.getAllByText(/^\d+\/\d+$/)).toHaveLength(1);
    expect(content.getByText('แตะสกิลเพื่อดูรายละเอียด')).toBeTruthy();
  });

  it('ISK-200_C4_details_dialog', async () => {
    playRoom('card');
    const btn =await screen.findByRole('button', { name: 'รายละเอียดตัวละคร' });
    expect(screen.queryByText(/^คนอื่นเห็นคุณเป็น/)).toBeNull();
    btn.focus();
    fireEvent.click(btn);
    expect(await screen.findByText(/^คนอื่นเห็นคุณเป็น/)).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByText(/^คนอื่นเห็นคุณเป็น/)).toBeNull());
    expect(document.activeElement).toBe(btn);
  });
});
