import { expect, test } from '@playwright/test';
import { enterAs, intoRoom, startGame } from './support.ts';

// ISK-177_C8: a real game of two at 1366: A picks a kind on the dock, types on, sends; B sees 1/2; A edits and sends again; B still sees 1/2.
test('ISK-177_C8_send_edit_resend', async ({ browser }) => {
  test.setTimeout(120_000);
  const { a, b } = await startGame(false);
  const view = { width: 1366, height: 900 };
  const pageA = await enterAs(await browser.newContext({ viewport: view }), a);
  const pageB = await enterAs(await browser.newContext({ viewport: view }), b);
  await intoRoom(pageA);
  await intoRoom(pageB);

  const form = pageA.getByRole('form', { name: 'ส่ง action' });
  // ISK-254: the Core dock has the four kinds as buttons (the [ประเภท] menu is the phone's), so the kind is one click on the dock
  await pageA.locator('[data-design=action-dock]').getByRole('button', { name: 'ค้นหาเบาะแส', exact: true }).click();
  const box = form.getByRole('textbox', { name: 'พิมพ์สิ่งที่จะทำ' });
  await box.pressSequentially(' รอบตัวมีอะไรแปลก');
  await expect(box).toHaveValue('สืบค้น รอบตัวมีอะไรแปลก');
  await form.getByRole('button', { name: 'ส่ง action' }).click();

  await expect(form.getByText('ส่งแล้ว (เปิดเผย): สืบค้น รอบตัวมีอะไรแปลก')).toBeVisible({ timeout: 15_000 });
  await expect(pageB.getByText('ส่งแล้ว 1/2').first()).toBeVisible({ timeout: 15_000 });

  await form.getByRole('button', { name: 'แก้ไข' }).click();
  await expect(box).toHaveValue('สืบค้น รอบตัวมีอะไรแปลก');
  await box.fill('สืบค้น ประตูหลังร้าน');
  await form.getByRole('button', { name: 'ส่งแทนของเดิม' }).click();

  await expect(form.getByText('ส่งแล้ว (เปิดเผย): สืบค้น ประตูหลังร้าน')).toBeVisible({ timeout: 15_000 });
  await expect(pageB.getByText('ส่งแล้ว 1/2').first()).toBeVisible();
});
