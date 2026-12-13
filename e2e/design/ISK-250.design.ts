// ISK-250: the stage of the desktop Play room (under the masthead) against mockup UI-P1 (main.stage).
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { compareRegion, evidenceDir } from './compare.ts';

const viewport = { width: 1366, height: 900 };
const stage = (page: Page) => page.locator('[data-design=stage]');

const open = async (page: Page, scenario = 'design-play') => {
  await page.setViewportSize(viewport);
  await page.goto(`/dev/gallery?screen=play-action&scenario=${scenario}&bare=1`);
  await page.getByText('เชื่อมต่อแล้ว').first().waitFor();
  await stage(page).waitFor();
};

test('ISK-250_C1_stage_compare', async () => {
  const r = await compareRegion({
    id: 'ISK-250',
    name: 'stage-1366',
    design: { file: 'UI-P1.html', viewport, selector: 'main.stage' },
    app: { scenario: 'design-play', viewport, selector: '[data-design=stage]' },
  });
  expect(r.diffPct).toBeLessThanOrEqual(2);
});

test('ISK-250_C2_end_talk_keeps_npc_and_place', async ({ page }) => {
  await open(page);
  const serena = stage(page).getByRole('button', { name: 'เซเรน่า', exact: true });
  await expect(serena).toHaveAttribute('aria-pressed', 'true');
  await stage(page).getByRole('button', { name: 'จบการสนทนา' }).click();
  await expect(serena).toHaveAttribute('aria-pressed', 'false');
  await expect(stage(page).getByRole('button', { name: 'จบการสนทนา' })).toHaveCount(0);
  await expect(stage(page).getByRole('heading', { name: 'เลดี้เซเรน่า' })).toBeVisible();
  await expect(stage(page).locator('img[src*="npc-09"]')).toBeVisible();
  await expect(stage(page).locator('img[src*="place-"]')).toBeVisible();
});

test('ISK-250_C3_no_npc_screenshot', async ({ page }) => {
  await open(page, 'design-play-no-npc');
  const s = stage(page);
  await expect(s.locator('img[src*="place-"]')).toBeVisible();
  await expect(s.getByRole('heading', { level: 3 })).toHaveCount(0);
  await expect(s.locator('img[src*="npc-"]')).toHaveCount(0);
  const [box, log, place] = await Promise.all([s.boundingBox(), s.locator('.stage-log').boundingBox(), s.locator('img[src*="place-"]').boundingBox()]);
  expect(Math.abs(place!.width - box!.width)).toBeLessThanOrEqual(1);
  expect(Math.abs(place!.height - box!.height)).toBeLessThanOrEqual(1);
  expect(log!.x + log!.width).toBeLessThanOrEqual(box!.x + box!.width - 1);
  mkdirSync(evidenceDir('ISK-250'), { recursive: true });
  await s.screenshot({ path: join(evidenceDir('ISK-250'), 'no-npc-1366.png') });
});

test('ISK-250_C5_npc_swap', async ({ page }) => {
  await open(page, 'design-play-npc-swap');
  const s = stage(page);
  await expect(s.locator('img[src*="npc-01"]')).toBeVisible();
  await expect(s.getByRole('heading', { level: 3, name: 'โนอา' })).toBeVisible();
  await expect(s.getByRole('button', { name: 'จบการสนทนา' })).toHaveCount(0);
});

test('ISK-250_C8_clues_open_place_sheet', async ({ page }) => {
  await open(page);
  await stage(page).getByRole('button', { name: 'เบาะแส 2' }).click();
  const sheet = page.getByRole('dialog');
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole('tab', { name: 'สถานที่' })).toHaveAttribute('aria-selected', 'true');
});
