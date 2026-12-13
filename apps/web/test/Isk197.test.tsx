// ISK-197: the party column of the desktop Play room as mockup P1: face, name, tag on the right, our own HP + status icons.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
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
  render(<PlayRoom apiBaseUrl={mockBaseUrl(scenario, `i197-${++cell}`)} token={MOCK_TOKEN} onBack={noop} onGameList={noop} onNeedCharacter={noop} onSessionLost={noop} />);
}
// ISK-249: the party is the cards of the masthead (data-design=party-card): ours has HP, the others are a name only
const party = () => screen.findByRole('group', { name: 'ปาร์ตี้' });
const row = async (name: string) => (await within(await party()).findByText(name)).closest('[data-design=party-card]') as HTMLElement;

describe('ISK-197', () => {
  it('ISK-197_C1_own_row_tag_hp_and_status', async () => {
    playRoom('design-play');
    const mine = within(await row('ไค'));
    expect(mine.getByText('เจ้า')).toBeTruthy();
    const hp = await mine.findByRole('progressbar');
    expect(hp.getAttribute('value')).toBe('28');
    expect(hp.getAttribute('max')).toBe('40');
    expect(within(await screen.findByRole('banner')).getByRole('button', { name: 'สถานะ: หวาดกลัว' })).toBeTruthy();
  });

  it('ISK-197_C2_friend_rows_online_no_hp_no_sent_line', async () => {
    playRoom('design-play');
    const region = within(await party());
    await waitFor(() => expect(document.querySelectorAll('[data-design=party-card]')).toHaveLength(4));
    for (const name of ['มิน', 'ต้น', 'เมย์']) {
      const li = await row(name);
      expect(li.classList.contains('off')).toBe(false);
      expect(within(li).queryAllByRole('progressbar')).toHaveLength(0);
    }
    // the own card did render its bar, so "no bar" above is about the friends and not a bar that has not loaded
    expect(within(await row('ไค')).getAllByRole('progressbar')).toHaveLength(1);
    expect(region.queryByText(/ส่งแล้ว/)).toBeNull();
    expect((await party()).textContent).not.toMatch(/ส่งแล้ว/);
  });
});
