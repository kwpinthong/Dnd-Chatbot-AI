// ISK-249: the masthead of the desktop Play room against mockup UI-P1 (header.masthead) and what its buttons open.
import { expect, test, type Page } from '@playwright/test';
import { compareRegion } from './compare.ts';

const viewport = { width: 1366, height: 900 };
const mast = (page: Page) => page.locator('[data-design=masthead]');

const open = async (page: Page) => {
  await page.setViewportSize(viewport);
  await page.goto('/dev/gallery?screen=play-action&scenario=design-play&bare=1');
  await page.getByText('เชื่อมต่อแล้ว').first().waitFor();
  await mast(page).waitFor();
};

test('ISK-249_C1_masthead_compare', async () => {
  const r = await compareRegion({
    id: 'ISK-249',
    name: 'masthead-1366',
    // ISK-261: the app has one more button, the door right of the gear (allowed to differ: its frame is masked). The design page gets a
    // stand-in at the same place first, so the gear and the meters sit where the app puts them and only the door's frame is left out.
    design: {
      file: 'UI-P1.html',
      viewport,
      selector: 'header.masthead',
      before: (page) =>
        page.evaluate(() => {
          const strip = document.querySelector('header.masthead .player-strip')!;
          strip.appendChild(strip.querySelector('.icon-button:last-child')!.cloneNode(true));
        }),
    },
    app: { scenario: 'design-play', viewport, selector: '[data-design=masthead]' },
    masks: [{ x: 1302, y: 18, w: 45, h: 46 }], // [data-design=leave-room]: 43 square at the right edge (20 px margin), centred in 82
  });
  expect(r.diffPct).toBeLessThanOrEqual(2);
});

test('ISK-249_C2_skill_button_opens_dialog', async ({ page }) => {
  await open(page);
  await mast(page).getByRole('button', { name: 'สกิล', exact: true }).click();
  const dlg = page.locator('[data-design=skill-dialog]');
  await expect(dlg).toBeVisible();
  expect(await page.evaluate(() => document.querySelector('[data-design=skill-dialog]')!.contains(document.activeElement))).toBe(true);
});

test('ISK-249_C3_status_button_card', async ({ page }) => {
  await open(page);
  const btn = mast(page).getByRole('button', { name: 'สถานะ: หวาดกลัว' });
  await btn.click();
  const card = page.getByRole('dialog', { name: 'หวาดกลัว' });
  await expect(card).toBeVisible();
  await expect(card).toContainText('ใช้สกิลฝ่ายดีไม่ได้');
  await page.keyboard.press('Escape');
  await expect(card).toHaveCount(0);
  await expect(btn).toBeFocused();
});

test('ISK-249_C4_map_button_opens_map', async ({ page }) => {
  await open(page);
  await mast(page).getByRole('button', { name: 'แผนที่', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'แผนที่' })).toBeVisible();
});

test('ISK-249_C5_bag_people_place_tabs', async ({ page }) => {
  await open(page);
  await mast(page).getByRole('button', { name: 'กระเป๋า', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'แผงข้อมูล' });
  await expect(sheet.getByRole('tab', { name: 'กระเป๋า' })).toHaveAttribute('aria-selected', 'true');
  await sheet.getByRole('button', { name: 'ปิด' }).click();
  await expect(sheet).toHaveCount(0);
  await mast(page).getByRole('button', { name: 'ความสัมพันธ์', exact: true }).click();
  await expect(sheet.getByRole('tab', { name: 'คนรอบตัว' })).toHaveAttribute('aria-selected', 'true');
  await sheet.getByRole('tab', { name: 'สถานที่' }).click();
  await expect(sheet.getByRole('button', { name: 'เดินทาง' })).toBeVisible();
});
