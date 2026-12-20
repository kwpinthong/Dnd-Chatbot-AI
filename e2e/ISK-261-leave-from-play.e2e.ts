import { expect, test } from '@playwright/test';
import { enterAs, intoRoom, startGame } from './support.ts';

// ISK_261_C9_leave_from_play: in the play room, a text in the box -> the door in the masthead asks first -> [ออกจากห้อง] leaves to the home
// page with the "seat is still there" line -> [ดูในเกมของฉัน] -> [เข้าเกม] of the one game -> the play room again. No reload after leaving
// (enterAs puts the token back on every reload).
test('ISK_261_C9_leave_from_play', async ({ context }) => {
  const { a } = await startGame(false);
  const page = await enterAs(context, a);
  await intoRoom(page);

  await page.getByRole('textbox', { name: 'พิมพ์สิ่งที่จะทำ' }).fill('ทดสอบ');
  await page.locator('[data-design=masthead]').getByRole('button', { name: 'ออกจากห้อง' }).click();
  const ask = page.getByRole('alertdialog', { name: 'ออกจากห้อง?' });
  await expect(ask).toBeVisible();
  await ask.getByRole('button', { name: 'ออกจากห้อง' }).click();

  await expect(page.getByLabel('โค้ดเกม')).toBeVisible();
  const line = page.getByRole('status').filter({ hasText: 'ออกจากห้องแล้ว' });
  await expect(line).toContainText('ออกจากห้องแล้ว ที่นั่งยังอยู่ กลับมาได้จากเกมของฉัน');

  await line.getByRole('button', { name: 'ดูในเกมของฉัน' }).click();
  const games = page.getByRole('region', { name: 'เกมของฉัน' });
  const rows = games.getByRole('listitem');
  await expect(rows).toHaveCount(1);
  await rows.getByRole('button', { name: 'เข้าเกม' }).click();
  const enter = page.getByRole('button', { name: 'เข้าห้องเล่น' });
  // the enter button may show for a moment (or not at all) before the room opens: click it only if it is still there
  await enter.click({ timeout: 5_000 }).catch(() => undefined);
  await expect(page.getByRole('region', { name: 'ห้องเล่น' })).toBeVisible({ timeout: 20_000 });
});
