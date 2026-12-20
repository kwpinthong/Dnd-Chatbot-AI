import { expect, test } from '@playwright/test';

// ISK-260_C10_leave_journey: create a game -> [ออกจากห้อง] in the header (no menu) -> home with the "seat is still there" line
// -> [ดูในเกมของฉัน] -> [เข้าห้องรอ] of that game -> back in the lobby as the same player. No reload (enterAs-style token restore is not used).
test('ISK-260_C10_leave_journey', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'สร้างเกมใหม่', exact: true }).click();
  await page.getByLabel('ชื่อเกม').fill('e2e game');
  await page.getByLabel('ชื่อผู้เล่นของคุณ').fill('e2e-player');
  await page.locator('[data-design=create-aside]').getByRole('button', { name: 'สร้างเกม', exact: true }).click();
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
  await row.getByRole('button', { name: 'เข้าห้องรอ' }).click(); // ISK-208: the main button of a game in the waiting room

  await expect(page.getByRole('region', { name: 'ห้องรอ' })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('list', { name: 'สมาชิก' })).toContainText('e2e-player');
});
