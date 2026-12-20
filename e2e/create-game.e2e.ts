import { expect, test } from '@playwright/test';

// ISK-209_C8_create_game (was ISK-164_C2): home -> สร้างเกม -> form (ISK-244: no create code) -> the lobby (ห้องรอ).
test('ISK-209_C8_create_game', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'สร้างเกมใหม่', exact: true }).click();
  // E2: no create code field, no PIN field
  await expect(page.getByLabel(/create code|รหัสสร้างเกม|PIN/i)).toHaveCount(0);
  await page.getByLabel('ชื่อเกม').fill('e2e game');
  await page.getByLabel('ชื่อผู้เล่นของคุณ').fill('e2e-player');
  await page.locator('[data-design=create-aside]').getByRole('button', { name: 'สร้างเกม', exact: true }).click();
  await expect(page.getByRole('region', { name: 'ห้องรอ' })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('list', { name: 'สมาชิก' })).toContainText('e2e-player');
});
