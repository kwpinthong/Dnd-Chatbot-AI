import { expect, test } from '@playwright/test';

// ISK-245 C7: the GM creates a Human GM game -> the waiting room -> 'แก้ฉาก' -> changes an NPC's personality -> saves ->
// after a reload the editor shows the saved value.
test('ISK-245_C7_gm_edits_scenario', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'สร้างเกมใหม่', exact: true }).click();
  await page.getByLabel('ชื่อเกม').fill('ห้องแก้ฉาก');
  await page.getByRole('button', { name: 'ตัวเลือกเพิ่ม' }).click();
  await page.getByLabel(/มี GM คน/).check();
  await page.getByLabel('ชื่อผู้เล่นของคุณ').fill('จีเอ็ม');
  await page.locator('[data-design=create-aside]').getByRole('button', { name: 'สร้างเกม', exact: true }).click();
  await expect(page.getByRole('region', { name: 'ห้องรอ' })).toBeVisible({ timeout: 15_000 });

  const openNpcTab = async () => {
    await page.getByRole('button', { name: 'แก้ฉาก' }).click();
    await expect(page.getByRole('region', { name: 'แก้ scenario' })).toBeVisible();
    await page.getByRole('tab', { name: 'NPC' }).click();
    return page.getByRole('group', { name: /^NPC 1:/ });
  };

  const npc = await openNpcTab();
  const personality = npc.getByLabel('นิสัย');
  const before = await personality.inputValue();
  const edited = 'ขี้สงสัยแต่ใจดี ISK-245';
  expect(before).not.toBe(edited);
  await personality.fill(edited);
  const saved = page.waitForResponse((r) => r.url().endsWith('/api/game/scenario') && r.request().method() === 'PUT');
  await page.getByRole('button', { name: 'บันทึก', exact: true }).click();
  expect((await saved).status()).toBe(200);
  await expect(page.getByRole('status').filter({ hasText: 'บันทึกแล้ว' })).toBeVisible();

  await page.reload();
  await expect(page.getByRole('region', { name: 'ห้องรอ' })).toBeVisible({ timeout: 15_000 });
  const again = await openNpcTab();
  await expect(again.getByLabel('นิสัย')).toHaveValue(edited);
});
