// ISK-199: the action dock (UI-P1 `section.action-dock`, was the form under the story) and its height with warning chips.
// ISK-254: ISK-199_C5_action_bar_compare is retired (the typed-text compare of the old form) -> ISK-251.design.ts ISK-251_C1_dock_compare_1366
// (the dock of the design-play scenario already holds the board's words). C8 stays, on [data-design=action-dock]: the chips float over the stage, the dock keeps its height.
import { expect, test } from '@playwright/test';
import { box } from './compare.ts';

const viewport = { width: 1366, height: 900 };
const APP = '[data-design=action-dock]';

test('ISK-199_C8_height_with_chips', async ({ page }) => {
  await page.setViewportSize(viewport);
  await page.goto('/dev/gallery?screen=play-action&scenario=normal&bare=1');
  await page.getByText('เชื่อมต่อแล้ว').first().waitFor();
  await expect(page.getByText('ง่วงซึมทั้งวัน: ทอยยากขึ้น เหนื่อยขึ้นทุก action')).toBeAttached();
  await expect(page.getByText(/^เปิดเผย/)).toBeAttached();
  const b = await box(page, APP);
  // UI-P1 section.action-dock is 125.2 high
  expect(Math.abs(b.height - 125)).toBeLessThanOrEqual(2);
  // the button row of the dock is one line: every button shares one centre line
  const mids = await page.locator(`${APP} .dock-actions > button`).evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return r.top + r.height / 2; }));
  expect(mids.length).toBeGreaterThanOrEqual(3);
  expect(Math.max(...mids) - Math.min(...mids)).toBeLessThanOrEqual(2);
});
