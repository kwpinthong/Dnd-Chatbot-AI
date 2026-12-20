import { expect, test } from '@playwright/test';
import { enterAs, intoRoom, MOCKFAIL_SERVER, startGame, submitAction } from './support.ts';

// ISK-277: the mockfail project's server answers every gm_adjudicate call with HTTP 400 (AI_MOCK_FAIL=gm_adjudicate:provider_error_400).
const REJECTED = 'AI GM ติดขัด: AI ปฏิเสธคำขอของเทิร์นนี้ (400) กดลองใหม่ซ้ำจะได้ผลเดิม ให้ผู้ดูแลเว็บดูเหตุผลที่หน้า admin › การใช้ AI ของเกมนี้ action ทุกอันยังอยู่';

test('ISK-277_C7_rejected', async ({ browser }) => {
  test.setTimeout(120_000);
  const { a, b } = await startGame(false, 2, { gameName: 'เกมปฏิเสธ 400', server: MOCKFAIL_SERVER });
  const page = await enterAs(await browser.newContext({ viewport: { width: 1366, height: 900 } }), a);
  await intoRoom(page);

  const form = page.getByRole('form', { name: 'ส่ง action' });
  await form.getByRole('textbox', { name: 'พิมพ์สิ่งที่จะทำ' }).fill('รอดูสถานการณ์');
  await form.getByRole('button', { name: 'ส่ง action' }).click();
  await submitAction(b, 'ร้องเพลง');

  const message = page.getByText(REJECTED, { exact: true });
  await expect(message).toBeVisible({ timeout: 30_000 });
  const retry = page.getByRole('button', { name: 'ลองใหม่' });
  await expect(retry).toBeEnabled();

  await retry.click();
  await expect(message).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('button', { name: 'ลองใหม่' })).toBeEnabled();
});
