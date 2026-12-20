// ISK-261: the door beside the gear and "ออกจากห้อง" first in the menu, looked at in the gallery's design-play (the draft is not empty).
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { evidenceDir } from './compare.ts';

const URL = '/dev/gallery?screen=play-action&scenario=design-play&bare=1';
const shot = (name: string) => {
  const dir = evidenceDir('ISK-261');
  mkdirSync(dir, { recursive: true });
  return join(dir, name);
};
const open = async (page: Page, viewport: { width: number; height: number }) => {
  await page.setViewportSize(viewport);
  await page.goto(URL);
  await page.getByText('เชื่อมต่อแล้ว').first().waitFor();
  await page.locator('[data-design=masthead]').waitFor();
};
const noSideScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

test('ISK_261_C8_look_1366', async ({ page }) => {
  await open(page, { width: 1366, height: 900 });
  const mast = page.locator('[data-design=masthead]');
  const door = mast.locator('[data-design=leave-room]');
  const gear = mast.locator('[data-menu-trigger]');
  const d = (await door.boundingBox())!;
  const g = (await gear.boundingBox())!;
  expect(Math.abs(d.width - g.width)).toBeLessThanOrEqual(1);
  expect(Math.abs(d.height - g.height)).toBeLessThanOrEqual(1);
  expect(Math.abs(d.y - g.y)).toBeLessThanOrEqual(1);
  expect(d.x + d.width).toBeLessThan(g.x); // in the gap before the player strip, not at the gear's right
  await door.click();
  const dlg = page.getByRole('alertdialog', { name: 'ออกจากห้อง?' });
  await expect(dlg).toBeVisible();
  await expect(dlg.getByRole('button')).toHaveCount(2);
  expect(await noSideScroll(page)).toBe(true);
  await page.screenshot({ path: shot('play-leave-1366.png') });
});

test('ISK_261_C8_look_390', async ({ page }) => {
  await open(page, { width: 390, height: 844 });
  await expect(page.locator('[data-design=masthead] [data-design=leave-room]')).toHaveCount(0);
  await page.locator('[data-design=masthead]').getByRole('button', { name: 'เมนู' }).click();
  const nav = page.getByRole('navigation', { name: 'เมนู', exact: true });
  await expect(nav.getByRole('button').first()).toHaveText('ออกจากห้อง');
  expect(await noSideScroll(page)).toBe(true);
  await page.waitForTimeout(800); // the sheet slides up: shoot it at rest
  await page.screenshot({ path: shot('play-menu-390.png') });
  await nav.getByRole('button', { name: 'ออกจากห้อง' }).click();
  const dlg = page.getByRole('alertdialog', { name: 'ออกจากห้อง?' });
  await expect(dlg).toBeVisible();
  const box = (await dlg.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(390);
  expect(box.y + box.height).toBeLessThanOrEqual(844);
  for (const b of await dlg.getByRole('button').all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  expect(await noSideScroll(page)).toBe(true);
  await page.screenshot({ path: shot('play-leave-390.png') });
});
