import { expect, test } from '@playwright/test';

// ISK-207_C8: home -> [สร้างเกมใหม่] -> the form -> the waiting room; a friend joins on the home page with the game code + a new name
// and is listed; back on the home page of the first browser, the 'เล่นต่อ' row of the game opens the same waiting room again.
test('ISK-207_C8_home_journey', async ({ page, browser }) => {
  const gameName = 'หุบเขาเถ้าถ่าน';
  await page.goto('/');
  await page.getByRole('button', { name: 'สร้างเกมใหม่', exact: true }).click();
  await page.getByLabel('ชื่อเกม').fill(gameName);
  await page.getByLabel('ชื่อผู้เล่นของคุณ').fill('ไค');
  await page.locator('[data-design=create-aside]').getByRole('button', { name: 'สร้างเกม', exact: true }).click();
  await expect(page.getByRole('region', { name: 'ห้องรอ' })).toBeVisible({ timeout: 15_000 });
  const inviteCode = (await page.locator('.invite__code').innerText()).replace(/-/g, '').trim();
  expect(inviteCode).toMatch(/^[A-Z0-9]{4,8}$/);

  // a friend: the code + a new name on the home page of another browser
  const friendContext = await browser.newContext();
  try {
    const friend = await friendContext.newPage();
    await friend.goto('/');
    const form = friend.getByRole('form', { name: 'เข้าร่วมห้อง' });
    await form.getByLabel('โค้ดเกม').fill(inviteCode);
    await form.getByLabel('ชื่อที่เพื่อนจะเห็น').fill('มิน');
    await form.getByRole('button', { name: 'เข้าร่วม', exact: true }).click();
    await expect(friend.getByRole('region', { name: 'ห้องรอ' })).toBeVisible({ timeout: 15_000 });
    await expect(friend.getByRole('list', { name: 'สมาชิก' })).toContainText('มิน');
  } finally {
    await friendContext.close();
  }

  // leave the room, then the home page lists the game under 'เล่นต่อ': pressing the row goes back to the same room
  await page.getByRole('banner').getByRole('button', { name: 'ออกจากห้อง' }).click();
  const resume = page.getByRole('region', { name: 'เล่นต่อ' });
  await expect(resume).toBeVisible();
  const row = resume.getByRole('listitem').filter({ hasText: gameName });
  await expect(row).toHaveCount(1);
  await expect(row).toContainText('2 ผู้เล่น');
  await row.getByRole('button').click();
  await expect(page.getByRole('region', { name: 'ห้องรอ' })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('list', { name: 'สมาชิก' })).toContainText('ไค');
  await expect(page.getByRole('list', { name: 'สมาชิก' })).toContainText('มิน');
  await expect(page.locator('.invite__code')).toContainText(inviteCode.slice(0, 3));
});
