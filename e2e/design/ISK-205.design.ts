// ISK-205: the skill dialog shows [ใช้ <สกิล>] without scrolling and the focus lands on it.
// ISK-254: ISK-205_C1_bar_at_column_bottom and ISK-205_C2_bar_top_offset are retired (the send bar at the foot of the middle column:
// the Core dock is full width under the stage) -> ISK-251.design.ts ISK-251_C1_dock_compare_1366. C3 stays on the Core dock / dialog.
import { expect, test } from '@playwright/test';

const viewport = { width: 1366, height: 900 };

test('ISK-205_C3_use_button_in_view_and_focused', async ({ page }) => {
  await page.setViewportSize(viewport);
  await page.goto('/dev/gallery?screen=play-action&scenario=design-play&bare=1');
  await page.getByText('เชื่อมต่อแล้ว').first().waitFor();
  await page.locator('[data-design=action-dock]').getByRole('button', { name: 'ใช้สกิล' }).click();
  await page.locator('[data-design=skill-dialog]').getByRole('button', { name: 'Luminous Strike', exact: true }).click();
  const use = page.getByRole('button', { name: 'ใช้ Luminous Strike' });
  const b = await use.boundingBox();
  const body = await page.locator('.skill-dlg__body').boundingBox();
  if (!b || !body) throw new Error('no box');
  expect(b.y).toBeGreaterThanOrEqual(body.y - 1);
  expect(b.y + b.height).toBeLessThanOrEqual(body.y + body.height + 1);
  expect(b.y + b.height).toBeLessThanOrEqual(900);
  await expect(use).toBeFocused();
  await use.click();
  await expect(page.locator('[data-design=skill-dialog]')).toHaveCount(0);
  const text = page.getByRole('textbox', { name: 'พิมพ์สิ่งที่จะทำ' });
  expect(await text.inputValue()).toMatch(/^ใช้ Luminous Strike: /);
});
