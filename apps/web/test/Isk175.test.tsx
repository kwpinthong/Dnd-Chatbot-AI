// ISK-175: the Play room on a desktop screen (mockup P1): the party on the left, the character card + skill grid + folding tabs on the right.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { installMock, MOCK_TOKEN, mockBaseUrl } from '../src/mock/install.ts';
import { PlayRoom } from '../src/PlayRoom.tsx';

const noop = () => {};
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

function playRoom(scenario: string) {
  render(<PlayRoom apiBaseUrl={mockBaseUrl(scenario, `i175-${++cell}`)} token={MOCK_TOKEN} onBack={noop} onGameList={noop} onNeedCharacter={noop} onSessionLost={noop} />);
}
/** Scripts at half speed, so the state before the first step can be checked (Learnings GEN-100). */
function slowScripts() {
  uninstall();
  uninstall = installMock({ timeScale: 0.5, latencyMs: 0 });
}
const party = () => screen.findByRole('group', { name: 'ปาร์ตี้' }); // ISK-249: the cards of the masthead
const character = () => screen.findByRole('region', { name: 'ตัวละคร' });
const skills = async () => within(await screen.findByRole('region', { name: 'สกิล' }));
const row = async (name: string) => {
  const box = within(await party());
  return (await box.findByText(name)).closest('[data-design=party-card]') as HTMLElement;
};

describe('ISK-175', () => {
  it('ISK-175_C1_party_member_cards', async () => {
    playRoom('normal');
    const list = within(await party());
    for (const name of ['นก', 'เบล', 'ต้น']) expect(await list.findByText(name)).toBeTruthy();
    // ISK-249: "เจ้า" on yours, an offline card is dimmed (class off); the HP bar is only on your card
    expect((await row('ต้น')).classList.contains('off')).toBe(true);
    expect((await row('เบล')).classList.contains('off')).toBe(false);
    expect(within(await row('นก')).getByText('เจ้า')).toBeTruthy();
    expect(within(await row('เบล')).queryByText('เจ้า')).toBeNull();
    expect(within(await row('เบล')).queryAllByRole('progressbar')).toHaveLength(0);
    await waitFor(() => expect(list.getAllByRole('progressbar')).toHaveLength(1));
    expect(within(await row('นก')).getAllByRole('progressbar')).toHaveLength(1);
    // ISK-197: the "ส่งแล้ว x/y" line is not under the list any more (the eye bar of ISK-198 carries it)
    expect(list.queryByText(/ส่งแล้ว/)).toBeNull();
  });

  it('ISK-175_C2_waiting_shows_only_the_count', { timeout: 10_000 }, async () => {
    slowScripts();
    playRoom('waiting');
    const list = within(await party());
    for (const name of ['เบล', 'ต้น']) {
      const li = await row(name);
      expect(li.textContent).toContain(name);
      expect(li.textContent).not.toMatch(/ส่งแล้ว|ยังไม่ส่ง/);
    }
    // the rows of everyone: no sent / not-sent word anywhere
    expect(document.querySelectorAll('[data-design=party-card]')).toHaveLength(3);
    expect([...document.querySelectorAll('[data-design=party-card]')].every((li) => !/ส่งแล้ว|ยังไม่ส่ง/.test(li.textContent ?? ''))).toBe(true);
    expect(list.queryByText(/ส่งแล้ว/)).toBeNull();
  });

  // ISK-250: the right column (card, skill grid, folding tabs) is gone from the desktop page; what it held is in the masthead
  // (gauges, status), the skill dialog and the info sheet, so these cases look there.
  it('ISK-175_C3_character_card_meters_and_chips', async () => {
    playRoom('normal');
    const bar = within(await screen.findByRole('banner'));
    await waitFor(() => expect(bar.getAllByRole('progressbar').some((p) => p.getAttribute('value') === '22' && p.getAttribute('max') === '30')).toBe(true));
    expect(bar.getAllByRole('progressbar').some((p) => p.getAttribute('value') === '18' && p.getAttribute('max') === '30')).toBe(true);
    // the status is a button of the bar that opens its card with the words
    fireEvent.click(await bar.findByRole('button', { name: 'สถานะ: หวาดกลัว' }));
    expect(within(await screen.findByRole('dialog', { name: 'หวาดกลัว' })).getByText('ใจสั่น ทำอะไรก็พลาดง่ายขึ้น')).toBeTruthy();
  });

  const useSkill = async () => {
    fireEvent.click(await screen.findByRole('button', { name: 'สกิล' }));
    return within(await screen.findByRole('dialog', { name: /สกิล/ }));
  };

  it('ISK-175_C4_skill_button_fills_the_action_box', async () => {
    playRoom('normal');
    const dialog = await useSkill();
    const btn = await dialog.findByRole('button', { name: 'Glare of Truth' });
    expect(btn.querySelector('img, svg, [role="img"]')).toBeTruthy();
    expect(btn.getAttribute('aria-disabled')).toBe('false');
    const box = (await screen.findByRole('textbox', { name: /^พิมพ์สิ่งที่จะทำ/ })) as HTMLInputElement;
    expect(box.value).toBe('');
    fireEvent.click(btn);
    fireEvent.click(await dialog.findByRole('button', { name: 'ใช้ Glare of Truth' }));
    expect(box.value.startsWith('ใช้ Glare of Truth: ')).toBe(true);
  });

  it('ISK-175_C4b_exhausted_disables_the_skill', async () => {
    playRoom('exhausted');
    const dialog = await useSkill();
    const btn = await dialog.findByRole('button', { name: 'Glare of Truth' });
    // the list did load (the skill is there); while locked the details open but have no [ใช้] and the box stays empty
    fireEvent.click(btn);
    expect(dialog.queryByRole('button', { name: 'ใช้ Glare of Truth' })).toBeNull();
    expect(screen.queryByDisplayValue(/ใช้ Glare of Truth/)).toBeNull();
  });

  it('ISK-175_C5_many_skills_and_no_skills', async () => {
    playRoom('many-skills');
    const dialog = await useSkill();
    await waitFor(() => expect(dialog.getAllByRole('button').filter((b) => b.classList.contains('skill-dlg__row'))).toHaveLength(6));
    cleanup();
    playRoom('no-skills');
    const empty = await useSkill();
    expect(await empty.findByText('ยังไม่มีสกิล')).toBeTruthy();
    expect(empty.queryAllByRole('button').filter((b) => b.classList.contains('skill-dlg__row'))).toHaveLength(0);
  });

  it('ISK-175_C6_folding_tabs', async () => {
    playRoom('normal');
    // the sheet opens on the tab of the button; no tab is folded away: each shows its own panel
    fireEvent.click(await screen.findByRole('button', { name: 'กระเป๋า' }));
    const bag = await screen.findByRole('tab', { name: 'กระเป๋า' });
    expect(bag.getAttribute('aria-selected')).toBe('true');
    expect(await screen.findByText('Prism of Truth')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'สถานที่' }));
    expect(screen.getByRole('tab', { name: 'สถานที่' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.queryByText('Prism of Truth')).toBeNull();
  });

  it('ISK-175_C7_details_fold_and_no_self_tab', async () => {
    playRoom('normal');
    fireEvent.click(await screen.findByRole('button', { name: 'กระเป๋า' }));
    await screen.findByRole('tab', { name: 'กระเป๋า' });
    // the sheet's tabs hold the self tab too (the character's words and traits)
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['สถานที่', 'ตัวฉัน', 'กระเป๋า', 'คนรอบตัว']);
    fireEvent.click(screen.getByRole('tab', { name: 'ตัวฉัน' }));
    expect(await screen.findByText('กลัวความมืด')).toBeTruthy();
  });

  it('ISK-175_C7b_single_mode_has_no_sent_line', async () => {
    playRoom('single');
    const list = within(await party());
    expect(await list.findByText('นก')).toBeTruthy();
    expect(list.queryByText(/ส่งแล้ว/)).toBeNull();
  });
});
