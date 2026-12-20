import { expect, test } from '@playwright/test';

const TOKEN_KEY = 'isekai.sessionToken';

// ISK-259 C10: home -> room code + 'ไค' (no PIN field) -> เข้าร่วม -> the waiting room shows 'ไค'; the session is wiped from
// localStorage -> the same code + 'ไค' again -> back in the same room, 'ไค' listed once.
test('ISK-259_C10_join_rejoin_without_pin', async ({ page, request }) => {
  const created = await request.post('/api/games', { data: { gameName: 'ห้องของนก', mode: 'online', humanGm: false, name: 'นก' } });
  expect(created.status(), await created.text()).toBe(201);
  const { game } = (await created.json()) as { game: { id: string; inviteCode: string } };

  const join = async () => {
    await expect(page.getByLabel('โค้ดเกม')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByLabel(/PIN/)).toHaveCount(0);
    await page.getByLabel('โค้ดเกม').fill(game.inviteCode);
    await page.getByLabel('ชื่อที่เพื่อนจะเห็น', { exact: true }).fill('ไค');
    const answered = page.waitForResponse((r) => r.url().endsWith('/api/join') && r.request().method() === 'POST');
    await page.getByRole('button', { name: 'เข้าร่วม', exact: true }).click();
    const res = await answered;
    expect(res.status()).toBe(200);
    expect(res.request().postDataJSON()).not.toHaveProperty('pin');
    return (await res.json()) as { created: boolean; member: { id: string; gameId: string } };
  };
  const kaiRows = () => page.getByRole('list', { name: 'สมาชิก' }).getByRole('listitem').filter({ hasText: 'ไค' });

  await page.goto('/');
  const first = await join();
  expect(first).toMatchObject({ created: true, member: { gameId: game.id } });
  await expect(page.getByRole('region', { name: 'ห้องรอ' })).toBeVisible({ timeout: 15_000 });
  await expect(kaiRows()).toHaveCount(1);

  await page.evaluate((key) => localStorage.removeItem(key), TOKEN_KEY);
  await page.reload();
  expect(await page.evaluate((key) => localStorage.getItem(key), TOKEN_KEY)).toBeNull();
  const again = await join();
  expect(again).toMatchObject({ created: false, member: { id: first.member.id, gameId: game.id } });
  await expect(page.getByRole('region', { name: 'ห้องรอ' })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('region', { name: 'ห้องรอ' })).toContainText('ห้องของนก');
  await expect(kaiRows()).toHaveCount(1);
});
