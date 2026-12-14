import { expect, test } from '@playwright/test';
import { E2E_CREATE_CODE } from '../playwright.config.ts';

// ISK-260_C10_leave_journey: create a game -> [ออกจากห้อง] in the header (no menu) -> home with the "seat is still there" line
// -> [ดูในเกมของฉัน] -> [เข้าเกม] of that game -> back in the lobby as the same player. No reload (enterAs-style token restore is not used).
test('ISK-260_C10_leave_journey', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'สร้างเกม', exact: true }).click();
  await page.getByLabel('Create code').fill(E2E_CREATE_CODE);
  await page.getByLabel('ชื่อเกม').fill('e2e game');
  await page.getByLabel('ชื่อผู้เล่นของคุณ').fill('e2e-player');
  await page.getByLabel('PIN ของคุณ').fill('1234');
  await page.getByRole('button', { name: 'สร้างเกมและรับโค้ด' }).click();
  await expect(page.getByRole('region', { name: 'ห้องรอ' })).toBeVisible({ timeout: 15_000 });

  const banner = page.getByRole('banner');
  await banner.getByRole('button', { name: 'ออกจากห้อง' }).click();

  await expect(page.getByLabel('โค้ดเกม')).toBeVisible();
  const line = page.getByRole('status').filter({ hasText: 'ออกจากห้องแล้ว' });
  await expect(line).toContainText('ออกจากห้องแล้ว ที่นั่งยังอยู่ กลับมาได้จากเกมของฉัน');
  await expect(banner.getByRole('button', { name: 'e2e-player' })).toHaveCount(0);

  await line.getByRole('button', { name: 'ดูในเกมของฉัน' }).click();
  const games = page.getByRole('region', { name: 'เกมของฉัน' });
  const row = games.getByRole('listitem').filter({ hasText: 'e2e game' });
  await row.getByRole('button', { name: 'เข้าเกม' }).click();

  await expect(page.getByRole('region', { name: 'ห้องรอ' })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('list', { name: 'สมาชิก' })).toContainText('e2e-player');
});
