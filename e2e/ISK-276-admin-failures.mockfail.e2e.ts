import { expect, test } from '@playwright/test';
import { enterAs, intoRoom, MOCKFAIL_SERVER, startGame, submitAction } from './support.ts';

const ADMIN_CODE = 'e2e-admin-password'; // same test value as the server env in playwright.config.ts
const GAME_NAME = 'ISK-276 admin failures';
const REJECTED = 'AI GM ติดขัด: AI ปฏิเสธคำขอของเทิร์นนี้ (400) กดลองใหม่ซ้ำจะได้ผลเดิม ให้ผู้ดูแลเว็บดูเหตุผลที่หน้า admin › การใช้ AI ของเกมนี้ action ทุกอันยังอยู่';

// ISK-276: a gm_adjudicate call the provider refuses (AI_MOCK_FAIL=gm_adjudicate:provider_error_400) shows up, with its reason, on the admin page.
test('ISK-276_C7_admin_failures', async ({ browser }) => {
  test.setTimeout(120_000);
  const { a, b } = await startGame(false, 2, { gameName: GAME_NAME, server: MOCKFAIL_SERVER });
  const player = await enterAs(await browser.newContext({ viewport: { width: 1366, height: 900 } }), a);
  await intoRoom(player);
  const form = player.getByRole('form', { name: 'ส่ง action' });
  await form.getByRole('textbox', { name: 'พิมพ์สิ่งที่จะทำ' }).fill('รอดูสถานการณ์');
  await form.getByRole('button', { name: 'ส่ง action' }).click();
  await submitAction(b, 'ร้องเพลง');
  await expect(player.getByText(REJECTED, { exact: true })).toBeVisible({ timeout: 30_000 });

  const admin = await (await browser.newContext({ viewport: { width: 1366, height: 900 } })).newPage();
  await admin.goto('/admin');
  await admin.getByLabel('admin code').fill(ADMIN_CODE);
  await admin.getByRole('button', { name: 'เข้า dashboard' }).click();
  const games = admin.getByRole('region', { name: 'ต่อเกม' });
  await games.getByRole('button', { name: GAME_NAME }).click();

  const table = admin.getByRole('table', { name: 'เรียก AI ไม่สำเร็จล่าสุด' });
  await expect(table).toBeVisible();
  const row = table.getByRole('row').filter({ hasText: 'ตัดสินผล (resolve phase)' }).first();
  await expect(row).toBeVisible();
  await expect(row).toContainText('provider ผิดพลาด (provider_error)');
  await expect(row).toContainText('http 400 invalid_request_error: mock');
});
