// ISK-252: the skill window (dialog.panel-skills) of the Play room against mockups UI-P2 / UI-M2, and its Esc + focus return.
import { expect, test, type Page } from '@playwright/test';
import { compareRegion } from './compare.ts';

const desktop = { width: 1366, height: 900 };
const phone = { width: 390, height: 844 };

/** [ใช้สกิล] of the action dock, then the Luminous Strike row (the board shows it chosen). */
const openAndPick = async (page: Page) => {
  await page.getByRole('region', { name: 'คำสั่งผู้เล่น' }).getByRole('button', { name: 'ใช้สกิล' }).click();
  await page.locator('[data-design=skill-dialog]').getByRole('button', { name: 'Luminous Strike' }).click();
};

test('ISK-252_C1_dialog_compare_1366', async () => {
  const r = await compareRegion({
    id: 'ISK-252',
    name: 'skill-dialog-1366',
    design: { file: 'UI-P2.html', viewport: desktop, selector: 'dialog.panel-skills' },
    app: { scenario: 'design-play', viewport: desktop, selector: '[data-design=skill-dialog]', before: openAndPick },
  });
  expect(r.diffPct).toBeLessThanOrEqual(2);
});

test('ISK-252_C2_dialog_compare_390', async () => {
  const r = await compareRegion({
    id: 'ISK-252',
    name: 'skill-dialog-390',
    design: { file: 'UI-M2.html', viewport: phone, selector: 'dialog.panel-skills' },
    app: { scenario: 'design-play', viewport: phone, selector: '[data-design=skill-dialog]', before: openAndPick },
  });
  expect(r.diffPct).toBeLessThanOrEqual(2);
});

test('ISK-252_C6_esc_closes_and_focus_returns_to_masthead_button', async ({ page }) => {
  await page.setViewportSize(desktop);
  await page.goto('/dev/gallery?screen=play-action&scenario=design-play&bare=1');
  await page.getByText('เชื่อมต่อแล้ว').first().waitFor();
  const btn = page.locator('[data-design=masthead]').getByRole('button', { name: 'สกิล', exact: true });
  await btn.click();
  const dlg = page.getByRole('dialog', { name: 'สกิลของไค' });
  await expect(dlg).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dlg).toHaveCount(0);
  await expect(btn).toBeFocused();
});
