// ISK-216: character step 3 (UI-E7). C5 compares the board with the app at 1366; C6 is the phone shot; C9 is the real-use run on the mock app (longest values, nothing covered).
import { expect, test, type Locator, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { compareRegion, evidenceDir, type Rect } from './compare.ts';

const desktop = { width: 1366, height: 900 };
const wide = { width: 1366, height: 768 };
const phone = { width: 390, height: 844 };
const OUT = evidenceDir('ISK-216');
const BOARD = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'docs', 'design', 'ui-v1', 'html', 'UI-E7.html');
const FRAME = '/dev/gallery?screen=character&scenario=design-e7&bare=1';
const LONG_FRAME = '/dev/gallery?screen=character&scenario=review-long&bare=1';

type Box = { x: number; y: number; width: number; height: number };
const box = async (l: Locator): Promise<Box> => {
  const b = await l.boundingBox();
  if (!b) throw new Error('no box');
  return b;
};
const insideBox = (inner: Box, outer: Box) => inner.x >= outer.x - 0.5 && inner.y >= outer.y - 0.5 && inner.x + inner.width <= outer.x + outer.width + 0.5 && inner.y + inner.height <= outer.y + outer.height + 0.5;
const inViewport = (b: Box, vw: number, vh: number) => b.x >= 0 && b.y >= 0 && b.x + b.width <= vw && b.y + b.height <= vh;
const notCovered = (l: Locator) =>
  l.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return !!top && el.contains(top);
  });
const sideScroll = (page: Page) => page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));

async function openFrame(page: Page, url: string, viewport: { width: number; height: number }) {
  await page.setViewportSize(viewport);
  await page.goto(url);
  await page.locator('[data-design=review-main]').waitFor();
  await page.getByText(/\d+\/\d+/).first().waitFor();
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map((i) => (i.complete ? undefined : new Promise((ok) => { i.onload = i.onerror = ok; }))));
  });
}

test('ISK-216_C5_review_1366: the review page matches the board (masks: the picture, the karma row, the lock line)', async ({ page }) => {
  mkdirSync(OUT, { recursive: true });
  // the board's region = main (stepper + the two columns); the app's = [data-design=page] cut to the same height (the page also holds [กลับห้องรอ] below)
  await page.setViewportSize(desktop);
  await page.goto(pathToFileURL(BOARD).href);
  const height = await page.evaluate(() => Math.ceil(document.querySelector('main')!.getBoundingClientRect().height));
  const clip = { x: 0, y: 0, w: 1366, h: height };

  // masks, from the app's own boxes relative to the page: the picture (the board uses hero-char.webp, the app the avatar art), the karma row, the lock line
  await openFrame(page, FRAME, desktop);
  const masks: Rect[] = await page.evaluate(() => {
    const origin = document.querySelector('[data-design=page]')!.getBoundingClientRect();
    const rect = (el: Element, grow: number) => {
      const b = el.getBoundingClientRect();
      return { x: Math.floor(b.left - origin.left) - grow, y: Math.floor(b.top - origin.top) - grow, w: Math.ceil(b.width) + 2 * grow, h: Math.ceil(b.height) + 2 * grow };
    };
    const karma = [...document.querySelectorAll('.review-bar')].find((el) => el.textContent?.includes('กรรม'))!;
    return [rect(document.querySelector('.review-card__art')!, 2), rect(karma, 3), rect(document.querySelector('.review-go__note')!, 3)];
  });
  expect(masks).toHaveLength(3);

  const board = { file: 'UI-E7.html', viewport: desktop, selector: 'main', clip };
  const app = { screen: 'character', scenario: 'design-e7', viewport: desktop, selector: '[data-design=page]', clip } as const;
  const r = await compareRegion({ id: 'ISK-216', name: 'review-1366', design: board, app, masks });
  expect(r.diffPct).toBeLessThanOrEqual(2);
});

test('ISK-216_C6_phone: the card sits above the panels, the confirm button is 44 px or taller, no sideways scroll', async ({ page }) => {
  mkdirSync(OUT, { recursive: true });
  await openFrame(page, FRAME, phone);
  const card = await box(page.locator('[data-design=review-card]'));
  const main = await box(page.locator('[data-design=review-main]'));
  expect(card.y + card.height).toBeLessThanOrEqual(main.y + 0.5);
  const panels = await page.locator('.review-panel').all();
  expect(panels).toHaveLength(3);
  for (const p of panels) expect((await box(p)).y).toBeGreaterThanOrEqual(card.y + card.height - 0.5);
  const confirm = await box(page.getByRole('button', { name: 'ยืนยันและเข้าสู่โลก' }));
  expect(confirm.height).toBeGreaterThanOrEqual(44);
  const back = await box(page.getByRole('button', { name: 'ย้อนกลับ' }));
  expect(back.height).toBeGreaterThanOrEqual(44);
  const s = await sideScroll(page);
  expect(s.sw).toBeLessThanOrEqual(s.iw);
  await page.screenshot({ path: join(OUT, 'review-390.png'), fullPage: true });
});

test('ISK-216_C9_real: the longest name, personality and item name stay inside their boxes and the buttons are never covered', async ({ page }) => {
  mkdirSync(OUT, { recursive: true });
  const measure: Record<string, unknown> = {};
  for (const [label, vp, shot] of [['1366x768', wide, 'real-review-1366x768.png'], ['390x844', phone, 'real-review-390.png']] as const) {
    await openFrame(page, LONG_FRAME, vp);
    const m: Record<string, unknown> = {};

    // (a) no sideways scroll
    const scroll = await sideScroll(page);
    expect(scroll.sw).toBeLessThanOrEqual(scroll.iw);
    m.scroll = scroll;

    // (b) the banner (the long name) is inside the card, and the picture is not covered by the card's frame or the banner
    const card = await box(page.locator('[data-design=review-card]'));
    const bannerEl = page.locator('.review-card__name');
    const banner = await box(bannerEl);
    expect(await bannerEl.textContent()).toHaveLength(40);
    expect(insideBox(banner, card)).toBe(true);
    const art = page.locator('.review-card__art');
    const artBox = await box(art);
    expect(insideBox(artBox, card)).toBe(true);
    expect(artBox.y + artBox.height).toBeLessThanOrEqual(banner.y + 0.5);
    expect(await notCovered(art)).toBe(true);
    m.card = { card, banner, art: artBox };

    // (c) the long texts are inside their panels
    const panels = await page.locator('.review-panel').all();
    expect(panels).toHaveLength(3);
    const text = page.locator('.review-panel__text');
    expect(await text.textContent()).toHaveLength(400);
    const gearName = page.locator('.review-gear__name');
    expect([...((await gearName.textContent()) ?? '')]).toHaveLength(40);
    const parts = [text, gearName, page.locator('.review-gear__meta'), page.locator('.review-gear__text')];
    const panelBoxes: Box[] = [];
    for (const p of panels) panelBoxes.push(await box(p));
    for (const part of parts) {
      const pb = await box(part);
      expect(panelBoxes.some((p) => insideBox(pb, p))).toBe(true);
    }
    m.panels = panelBoxes;

    // (d) [ยืนยันและเข้าสู่โลก], [ย้อนกลับ] and [แก้ไข] are in the viewport after scrollIntoView and nothing covers them
    const targets: Record<string, Box> = {};
    for (const [name, loc] of [['confirm', page.getByRole('button', { name: 'ยืนยันและเข้าสู่โลก' })], ['back', page.getByRole('button', { name: 'ย้อนกลับ' })], ['edit', page.getByRole('button', { name: 'แก้ไข' })]] as const) {
      await loc.scrollIntoViewIfNeeded();
      await loc.evaluate((el) => el.scrollIntoView({ block: 'center' }));
      const b = await box(loc);
      expect(inViewport(b, vp.width, vp.height), `${name} in viewport`).toBe(true);
      expect(await notCovered(loc), `${name} not covered`).toBe(true);
      targets[name] = b;
    }
    m.targets = targets;

    // (e) nothing is stuck to the bottom here, so at the very bottom the last panel is above the buttons
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const last = await box(panels[2]!);
    const go = await box(page.locator('.review-go'));
    expect(last.y + last.height).toBeLessThanOrEqual(go.y + 0.5);
    m.bottom = { lastPanel: last, go };
    await page.screenshot({ path: join(OUT, shot), fullPage: true });
    measure[label] = m;
  }
  writeFileSync(join(OUT, 'real-review-measure.json'), `${JSON.stringify(measure, null, 2)}\n`);
});
