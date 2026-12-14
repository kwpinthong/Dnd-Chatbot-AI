// ISK-248: the gallery frames of the design-play scenarios show the text of the Core boards (UI-P1 / UI-P2).
import { expect, test, type Page } from '@playwright/test';

const open = async (page: Page, scenario: string) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto(`/dev/gallery?screen=play-action&scenario=${scenario}&bare=1`);
  await page.getByText('เชื่อมต่อแล้ว').first().waitFor();
};
const text = (page: Page, s: string) => page.getByText(s, { exact: false }).first();

test('ISK-248_C1_design_play_text', async ({ page }) => {
  await open(page, 'design-play');
  for (const s of ['โบสถ์แห่งรุ่งอรุณ', 'เลดี้เซเรน่า', 'ส่งแล้ว 3/4', 'ทอย d20 = 15', 'ปานกลาง', 'ติดสถานะ หวาดกลัว', 'เซเรน่ายกตะเกียงขึ้นขวางทาง', '41/200']) {
    await expect.soft(text(page, s), s).toBeVisible();
  }
  await expect(page.locator('[data-design=action-dock] textarea.dock-input')).toHaveValue('ข้าจะยืนบังมินไว้ แล้วฟัน Luminous Strike');
  for (const s of ['หุบเขาเถ้าถ่าน', 'รอต้น', '= 17', 'พิมพ์อยู่', 'อวยพร']) await expect(page.getByText(s, { exact: false }), s).toHaveCount(0);
});

test('ISK-248_C5_no_npc', async ({ page }) => {
  await open(page, 'design-play-no-npc');
  await expect(text(page, 'โบสถ์แห่งรุ่งอรุณ')).toBeVisible();
  await expect(page.getByText('เลดี้เซเรน่า', { exact: false })).toHaveCount(0);
});
