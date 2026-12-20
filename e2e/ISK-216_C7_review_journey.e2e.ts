import { expect, test } from '@playwright/test';

// ISK-216_C7: create a game -> waiting room -> [ตัวละครของฉัน] -> step 1 -> step 2 (pick a skill + an item) -> step 3 -> [ยืนยันและเข้าสู่โลก]
// -> the waiting room shows 'สร้างตัวละครแล้ว' on our own row. Nothing is sent by the confirm button itself (the character was saved by steps 1-2).
test('ISK-216_C7_review_journey', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'สร้างเกมใหม่', exact: true }).click();
  await page.getByLabel('ชื่อเกม').fill('ห้องตรวจทาน');
  await page.getByLabel('ชื่อผู้เล่นของคุณ').fill('ไค');
  await page.locator('[data-design=create-aside]').getByRole('button', { name: 'สร้างเกม', exact: true }).click();
  const lobby = page.getByRole('region', { name: 'ห้องรอ' });
  await expect(lobby).toBeVisible({ timeout: 15_000 });
  const members = page.getByRole('list', { name: 'สมาชิก' });
  expect(await members.getByRole('listitem').filter({ hasText: 'ไค' }).innerText()).not.toContain('สร้างตัวละครแล้ว');

  // step 1
  await page.getByRole('button', { name: 'ตัวละครของฉัน' }).click();
  await page.getByLabel('ชื่อจริง', { exact: true }).fill('ไค');
  await page.getByRole('textbox', { name: 'บุคลิก', exact: true }).fill('เด็กหนุ่มนักเดินทาง ช่างสังเกต พูดน้อย');
  await page.getByRole('radiogroup', { name: 'รูปตัวละคร' }).getByRole('radio').nth(2).click();
  await page.getByRole('button', { name: 'ถัดไป: ของติดตัว' }).click();

  // step 2: the AI offer (Mock AI), one skill and one item
  const loot = page.getByRole('region', { name: 'ของติดตัว' });
  await expect(loot).toBeVisible({ timeout: 15_000 });
  await loot.getByRole('button', { name: 'ให้ AI วิเคราะห์บุคลิก' }).click();
  const skills = loot.getByRole('radiogroup', { name: 'สกิล' });
  await expect(skills).toBeVisible({ timeout: 20_000 });
  await skills.getByRole('radio').first().click();
  await loot.getByRole('radiogroup', { name: 'ไอเท็ม' }).getByRole('radio').first().click();
  await page.getByRole('button', { name: 'ถัดไป: ตรวจทาน' }).click();

  // step 3
  await expect(page.getByRole('heading', { level: 1, name: 'ตรวจทานก่อนเข้าโลก' })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('region', { name: 'ค่าเริ่มต้น' })).toBeVisible();
  const card = page.locator('[data-design=review-card]');
  await expect(card).toContainText('ไค');
  const sent: string[] = [];
  page.on('request', (r) => {
    if (r.url().includes('/api/') && r.method() !== 'GET') sent.push(`${r.method()} ${r.url()}`);
  });
  await page.getByRole('button', { name: 'ยืนยันและเข้าสู่โลก' }).click();

  // back in the waiting room, our row says the character is made
  await expect(lobby).toBeVisible({ timeout: 15_000 });
  await expect(members.getByRole('listitem').filter({ hasText: 'ไค' })).toContainText('สร้างตัวละครแล้ว', { timeout: 15_000 });
  expect(sent.filter((s) => s.includes('/character'))).toEqual([]);
});
