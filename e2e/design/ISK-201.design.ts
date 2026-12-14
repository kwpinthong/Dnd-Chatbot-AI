// ISK-201: the skill dialog of UI-P2 (`dialog.panel-skills`) against the app's [data-design=skill-dialog], with Luminous Strike hovered.
// ISK-254: selectors moved to the Core board (dialog.panel-skills, 640x658 at x 363, y 121; the button is [ใช้สกิล] of the action dock).
// The picked-row version of this compare is ISK-252.design.ts ISK-252_C1_dialog_compare_1366.
import { expect, test, type Page } from '@playwright/test';
import { box, compareRegion } from './compare.ts';

const viewport = { width: 1366, height: 900 };
const APP = '[data-design=skill-dialog]';

const openAndHover = async (page: Page) => {
  await page.locator('[data-design=action-dock]').getByRole('button', { name: 'ใช้สกิล' }).click();
  await page.locator(APP).getByRole('button', { name: 'Luminous Strike' }).hover();
};

test('ISK-201_C3_skill_dialog_compare', async ({ page }) => {
  const r = await compareRegion({
    id: 'ISK-201',
    name: 'skill-dialog-1366',
    design: { file: 'UI-P2.html', viewport, selector: 'dialog.panel-skills' },
    app: { scenario: 'design-play', viewport, selector: APP, before: openAndHover },
  });
  expect(Math.abs(r.size.w - 640)).toBeLessThanOrEqual(2);
  expect(Math.abs(r.size.h - 658)).toBeLessThanOrEqual(2);
  expect(r.diffPct).toBeLessThanOrEqual(2);

  // where it floats: x 363, y 121 (the design's own box)
  await page.setViewportSize(viewport);
  await page.goto('/dev/gallery?screen=play-action&scenario=design-play&bare=1');
  await page.getByText('เชื่อมต่อแล้ว').first().waitFor();
  await openAndHover(page);
  const b = await box(page, APP);
  expect(Math.abs(b.x - 363)).toBeLessThanOrEqual(4);
  expect(Math.abs(b.y - 121)).toBeLessThanOrEqual(4);
});
