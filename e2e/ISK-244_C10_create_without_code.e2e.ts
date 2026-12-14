import { expect, test } from '@playwright/test';

// ISK-244 C10: home -> สร้างเกม -> the form has no create code field -> the lobby shows the game name and the room code.
test('ISK-244_C10_create_without_code', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'สร้างเกม', exact: true }).click();
  await expect(page.getByLabel('ชื่อเกม')).toBeVisible();
  await expect(page.getByLabel(/create code/i)).toHaveCount(0);

  await page.getByLabel('ชื่อเกม').fill('หุบเขาเถ้าถ่าน');
  await page.getByLabel('ชื่อผู้เล่นของคุณ').fill('ไค');
  await page.getByLabel('PIN ของคุณ').fill('1234');
  const sent = page.waitForRequest((r) => r.url().endsWith('/api/games') && r.method() === 'POST');
  const answered = page.waitForResponse((r) => r.url().endsWith('/api/games') && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'สร้างเกมและรับโค้ด' }).click();
  expect((await sent).postDataJSON()).not.toHaveProperty('createCode');
  expect((await answered).status()).toBe(201);

  const lobby = page.getByRole('region', { name: 'ห้องรอ' });
  await expect(lobby).toBeVisible({ timeout: 15_000 });
  await expect(lobby).toContainText('หุบเขาเถ้าถ่าน');
  await expect(page.locator('.invite__code')).toHaveText(/^[A-Z0-9]{3}-[A-Z0-9]{3}$/);
});
