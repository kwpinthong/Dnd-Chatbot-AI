import { expect, test } from '@playwright/test';

// ISK-164_C2_create_game: home -> สร้างเกม -> form (ISK-244: no create code) -> the lobby (ห้องรอ).
test('ISK-164_C2_create_game', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'สร้างเกม', exact: true }).click();
  await page.getByLabel('ชื่อเกม').fill('e2e game');
  await page.getByLabel('ชื่อผู้เล่นของคุณ').fill('e2e-player');
  await page.getByLabel('PIN ของคุณ').fill('1234');
  await page.getByRole('button', { name: 'สร้างเกมและรับโค้ด' }).click();
  await expect(page.getByRole('region', { name: 'ห้องรอ' })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('list', { name: 'สมาชิก' })).toContainText('e2e-player');
});
