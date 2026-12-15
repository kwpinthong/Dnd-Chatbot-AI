import { expect, test } from '@playwright/test';

// ISK-259 C12: home -> สร้างเกม -> the form has no PIN field -> game name + player name -> สร้าง -> the new room's waiting room.
test('ISK-259_C12_create_without_pin', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'สร้างเกมใหม่', exact: true }).click();
  await expect(page.getByLabel('ชื่อเกม')).toBeVisible();
  await expect(page.getByLabel(/PIN/)).toHaveCount(0);
  await expect(page.getByText('PIN')).toHaveCount(0);

  await page.getByLabel('ชื่อเกม').fill('หุบเขาเถ้าถ่าน');
  await page.getByLabel('ชื่อผู้เล่นของคุณ').fill('ไค');
  const answered = page.waitForResponse((r) => r.url().endsWith('/api/games') && r.request().method() === 'POST');
  await page.locator('[data-design=create-aside]').getByRole('button', { name: 'สร้างเกม', exact: true }).click();
  const res = await answered;
  expect(res.status()).toBe(201);
  expect(res.request().postDataJSON()).not.toHaveProperty('pin');
  const { game } = (await res.json()) as { game: { inviteCode: string } };

  const lobby = page.getByRole('region', { name: 'ห้องรอ' });
  await expect(lobby).toBeVisible({ timeout: 15_000 });
  await expect(lobby).toContainText('หุบเขาเถ้าถ่าน');
  await expect(page.locator('.invite__code')).toHaveText(`${game.inviteCode.slice(0, 3)}-${game.inviteCode.slice(3)}`);
  await expect(page.getByRole('list', { name: 'สมาชิก' })).toContainText('ไค');
});
