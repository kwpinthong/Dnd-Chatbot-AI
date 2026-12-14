// ISK-202: the Play room on a phone against the app's [data-design=mobile-play] at 390x844.
// ISK-254: the Core boards UI-M1 / UI-M2 are one page each (no phone frame, no status sheet board), so:
//   ISK-202_C5_sizes_no_overflow       -> kept, on the Core phone: the frame, no sideways scroll, the dock height of UI-M1 (116); button sizes are ISK-251_C7 / ISK-253_C3
//   ISK-202_C6_play_compare            -> removed: replaced by ISK-253.design.ts ISK-253_C1 (masthead) + ISK-253_C2 (stage) and ISK-251.design.ts ISK-251_C2 (dock) at 390
//   ISK-202_C7_skill_sheet_compare     -> removed: the skill sheet is the skill dialog now -> ISK-252.design.ts ISK-252_C2_dialog_compare_390
//   ISK-202_C8_status_sheet_compare    -> removed: UI-M2 of Core has no status sheet board; opening it is ISK-253.design.ts ISK-253_C6_party_card_opens_status_sheet
// The full table is in e2e/design/README.md.
import { expect, test } from '@playwright/test';
import { box } from './compare.ts';

const viewport = { width: 390, height: 844 };
const APP = '[data-design=mobile-play]';

test('ISK-202_C5_sizes_no_overflow', async ({ page }) => {
  await page.setViewportSize(viewport);
  await page.goto('/dev/gallery?screen=play-action&scenario=design-play&bare=1');
  await page.getByText('เชื่อมต่อแล้ว').first().waitFor();
  const root = await box(page, APP);
  expect(Math.round(root.width)).toBe(390);
  expect(Math.round(root.height)).toBe(844);
  expect(await page.evaluate(() => document.scrollingElement!.scrollWidth)).toBeLessThanOrEqual(390);
  // UI-M1 section.action-dock is 116 high
  const dock = await box(page, `${APP} [data-design=action-dock]`);
  expect(Math.abs(dock.height - 116)).toBeLessThanOrEqual(2);
});
