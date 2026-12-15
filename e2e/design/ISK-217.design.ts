// ISK-217: the origin card as the board UI-E8. C6 compares the board's main with the app's page at 1366x900;
// C7 is the phone shot (390x844): the card full width, the panel under it, the start button 44 px or taller and sticky.
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { compareRegion, evidenceDir, type Rect } from './compare.ts';

const desktop = { width: 1366, height: 900 };
const phone = { width: 390, height: 844 };
const OUT = evidenceDir('ISK-217');
const BOARD = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'docs', 'design', 'ui-v1', 'html', 'UI-E8.html');
const FRAME = '/dev/gallery?screen=origin-card&scenario=design-e8&bare=1';

async function openFrame(page: Page, viewport: { width: number; height: number }) {
  await page.setViewportSize(viewport);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(FRAME);
  await page.locator('[data-design=origin-have]').waitFor();
  await page.locator('.origin-have__facts').waitFor();
  await page.getByRole('button', { name: 'เริ่มวันที่ 1' }).waitFor();
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map((i) => (i.complete ? undefined : new Promise((ok) => { i.onload = i.onerror = ok; }))));
  });
}

test('ISK-217_C6_origin_1366: the board main vs the app page (masks: the secret tag, the title/conduct lines, the odds number, the companion box)', async ({ page }) => {
  mkdirSync(OUT, { recursive: true });
  // the board's mask: the companion box (the app has none), in the board's main coordinates
  await page.setViewportSize(desktop);
  await page.goto(pathToFileURL(BOARD).href);
  const boardMask: Rect = await page.evaluate(() => {
    const origin = document.querySelector('main')!.getBoundingClientRect();
    const b = document.querySelectorAll('section > .panel')[2]!.getBoundingClientRect();
    return { x: Math.floor(b.left - origin.left) - 2, y: Math.floor(b.top - origin.top) - 2, w: Math.ceil(b.width) + 4, h: Math.ceil(b.height) + 4 };
  });

  // the app's masks, in the app page's coordinates: the secret tag, the small lines, the number of "พบ 1 ใน 3"
  await openFrame(page, desktop);
  const masks: Rect[] = await page.evaluate(() => {
    const origin = document.querySelector('[data-design=page]')!.getBoundingClientRect();
    const rel = (b: DOMRect, grow: number) => ({ x: Math.floor(b.left - origin.left) - grow, y: Math.floor(b.top - origin.top) - grow, w: Math.ceil(b.width) + 2 * grow, h: Math.ceil(b.height) + 2 * grow });
    const rarity = document.querySelector('.origin-card__rarity')!;
    const text = rarity.firstChild as Text;
    const at = text.data.lastIndexOf('3');
    const range = document.createRange();
    range.setStart(text, at);
    range.setEnd(text, at + 1);
    return [
      rel(document.querySelector('.origin-card__private')!.getBoundingClientRect(), 2),
      rel(document.querySelector('.origin-have__facts')!.getBoundingClientRect(), 3),
      rel(range.getBoundingClientRect(), 2),
      // Q-832: the picture only (the app shows the place card, the board its key art); exactly the img's rectangle. The
      // secret tag and the place caption lie inside it.
      rel(document.querySelector('.origin-card__art')!.getBoundingClientRect(), 0),
    ];
  });
  expect(masks).toHaveLength(4);

  const r = await compareRegion({
    id: 'ISK-217',
    name: 'origin-1366',
    design: { file: 'UI-E8.html', viewport: desktop, selector: 'main' },
    app: { screen: 'origin-card', scenario: 'design-e8', viewport: desktop, selector: '[data-design=page]' },
    masks: [boardMask, ...masks],
  });
  expect(r.diffPct).toBeLessThanOrEqual(2);
});

test('ISK-217_C7_origin_390: the card full width, the panel under it, the start button 44 px or taller and stuck to the bottom', async ({ page }) => {
  mkdirSync(OUT, { recursive: true });
  await openFrame(page, phone);
  const card = (await page.locator('[data-design=origin-card]').boundingBox())!;
  const have = (await page.locator('[data-design=origin-have]').boundingBox())!;
  const start = page.getByRole('button', { name: 'เริ่มวันที่ 1' });
  const btn = (await start.boundingBox())!;
  // the card spans the screen's width less the page gutters; the panel is under the card, not beside it
  expect(card.x).toBeLessThanOrEqual(16.5);
  expect(card.width).toBeGreaterThanOrEqual(phone.width - 33);
  expect(have.y).toBeGreaterThanOrEqual(card.y + card.height - 0.5);
  expect(have.width).toBeGreaterThanOrEqual(phone.width - 33);
  expect(btn.height).toBeGreaterThanOrEqual(44);
  expect(await page.locator('.origin-card__actions').evaluate((el) => getComputedStyle(el).position)).toBe('sticky');
  expect(btn.y + btn.height).toBeLessThanOrEqual(phone.height);
  const side = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
  expect(side.sw).toBeLessThanOrEqual(side.iw);
  await page.screenshot({ path: join(OUT, 'origin-390.png') });
});
