// ISK-218: "สไตล์ของฉัน" (UI-E9). C7 / C8 compare the board with the app at 1366 (after the code 'abc'); C9 is the phone shot; C12 is the real-use run (10 items, an unknown long tag).
import { expect, test, type Locator, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { compareRegion, evidenceDir } from './compare.ts';

const desktop = { width: 1366, height: 900 };
const wide = { width: 1366, height: 768 };
const phone = { width: 390, height: 844 };
const OUT = evidenceDir('ISK-218');
const BOARD = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'docs', 'design', 'ui-v1', 'html', 'UI-E9.html');
const FRAME = '/dev/gallery?screen=my-style&scenario=design-e9&bare=1';
const LONG_FRAME = '/dev/gallery?screen=my-style&scenario=my-style-long&bare=1';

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

/** The code 'abc' + [ดูสไตล์], then waits for the list. */
async function enterCode(page: Page) {
  await page.getByLabel('รหัสผู้เล่น').fill('abc');
  await page.getByRole('button', { name: 'ดูสไตล์' }).click();
  await page.getByRole('heading', { level: 2, name: /^สิ่งที่ AI จำได้ \d+ ข้อ$/ }).waitFor();
}
async function openFrame(page: Page, url: string, viewport: { width: number; height: number }) {
  await page.setViewportSize(viewport);
  await page.goto(url);
  await page.locator('[data-design=style-main]').waitFor();
  await enterCode(page);
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map((i) => (i.complete ? undefined : new Promise((ok) => { i.onload = i.onerror = ok; }))));
  });
}

test('ISK-218_C7_main_1366: the list box matches the board', async () => {
  const board = { file: 'UI-E9.html', viewport: desktop, selector: 'main > section' };
  const app = { screen: 'my-style', scenario: 'design-e9', viewport: desktop, selector: '[data-design=style-main]', before: enterCode } as const;
  const r = await compareRegion({ id: 'ISK-218', name: 'style-main-1366', design: board, app });
  expect(r.diffPct).toBeLessThanOrEqual(2);
});

test('ISK-218_C8_aside_1366: from the card "AI ใช้ข้อมูลนี้อย่างไร" down, the aside matches the board', async ({ page }) => {
  // the board's cards start 70 px down its aside; the app's start under the code card and the opt-out card (clip = the same height)
  await page.setViewportSize(desktop);
  await page.goto(pathToFileURL(BOARD).href);
  const cards = await page.evaluate(() => {
    const aside = document.querySelector('main > aside')!.getBoundingClientRect();
    const list = [...document.querySelectorAll('main > aside > .panel')].map((el) => el.getBoundingClientRect());
    return { top: list[0]!.top - aside.top, height: list[list.length - 1]!.bottom - list[0]!.top };
  });
  await openFrame(page, FRAME, desktop);
  const appTop = await page.evaluate(() => {
    const aside = document.querySelector('[data-design=style-aside]')!.getBoundingClientRect();
    const how = [...document.querySelectorAll('[data-design=style-aside] h2')].find((h) => h.textContent === 'AI ใช้ข้อมูลนี้อย่างไร')!.parentElement!.getBoundingClientRect();
    return how.top - aside.top;
  });
  const board = { file: 'UI-E9.html', viewport: desktop, selector: 'main > aside', clip: { x: 0, y: cards.top, w: 380, h: Math.ceil(cards.height) } };
  const app = { screen: 'my-style', scenario: 'design-e9', viewport: desktop, selector: '[data-design=style-aside]', clip: { x: 0, y: appTop, w: 380, h: Math.ceil(cards.height) }, before: enterCode } as const;
  const r = await compareRegion({ id: 'ISK-218', name: 'style-aside-1366', design: board, app });
  expect(r.diffPct).toBeLessThanOrEqual(2);
});

test('ISK-218_C9_phone: the code card is above the list, the bins are 44 px or taller, no sideways scroll', async ({ page }) => {
  mkdirSync(OUT, { recursive: true });
  await openFrame(page, FRAME, phone);
  const code = await box(page.locator('[data-design=style-aside] form'));
  const list = await box(page.locator('[data-design=style-main] .my-style__box'));
  expect(code.y + code.height).toBeLessThanOrEqual(list.y + 0.5);
  const bins = await page.getByRole('button', { name: /^ลบ / }).all();
  expect(bins).toHaveLength(3);
  for (const b of bins) {
    const bb = await box(b);
    expect(bb.height).toBeGreaterThanOrEqual(44);
    expect(bb.width).toBeGreaterThanOrEqual(44);
  }
  for (const s of await page.locator('.my-style__switch').all()) expect((await box(s)).height).toBeGreaterThanOrEqual(44);
  const s = await sideScroll(page);
  expect(s.sw).toBeLessThanOrEqual(s.iw);
  await page.screenshot({ path: join(OUT, 'style-390.png'), fullPage: true });
});

/** Wraps window.fetch: every call is pushed to window.__calls, waits 500 ms, then goes on (or answers `answer` for PUT /api/style/item). */
async function wrapFetch(page: Page, answer?: { status: number; body: unknown }) {
  await page.evaluate((fake) => {
    const w = window as unknown as { __calls: { method: string; url: string }[] };
    w.__calls = [];
    const holder = window as unknown as { __realFetch?: typeof fetch };
    holder.__realFetch ??= window.fetch.bind(window);
    const real = holder.__realFetch;
    window.fetch = async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      const method = (init?.method ?? 'GET').toUpperCase();
      w.__calls.push({ method, url });
      await new Promise((ok) => setTimeout(ok, 500));
      if (fake && method === 'PUT' && url.endsWith('/api/style/item')) return new Response(JSON.stringify(fake.body), { status: fake.status, headers: { 'content-type': 'application/json' } });
      return real(input, init);
    };
  }, answer);
}
const callsTo = (page: Page, method: string, suffix: string) => page.evaluate(([m, s]) => (window as unknown as { __calls: { method: string; url: string }[] }).__calls.filter((c) => c.method === m && c.url.endsWith(s!)).length, [method, suffix]);

test('ISK-218_real: 10 items with an unknown long tag, nothing pushed out or covered, the error and the dialog in view, a double click on a bin deletes once', async ({ page }) => {
  mkdirSync(OUT, { recursive: true });
  const measure: Record<string, unknown> = {};
  for (const [label, vp, shot] of [['1366x768', wide, 'real-style-1366x768.png'], ['390x844', phone, 'real-style-390.png']] as const) {
    await openFrame(page, LONG_FRAME, vp);
    const m: Record<string, unknown> = {};

    // (a) no sideways scroll
    const scroll = await sideScroll(page);
    expect(scroll.sw).toBeLessThanOrEqual(scroll.iw);
    m.scroll = scroll;

    // (b) every row: the label inside the row, the switch and the bin inside it and not covered
    const rows = await page.locator('.my-style__row').all();
    expect(rows).toHaveLength(10);
    expect(await rows[0]!.textContent()).toContain('very-long-unknown-style-tag-from-old-save');
    expect(await rows[0]!.textContent()).toContain('จาก 12 เกม');
    const rowBoxes: Box[] = [];
    for (const [i, row] of rows.entries()) {
      const rb = await box(row);
      rowBoxes.push(rb);
      for (const part of [row.locator('.my-style__what'), row.locator('.my-style__switch'), row.locator('.my-style__bin')]) {
        await part.evaluate((el) => el.scrollIntoView({ block: 'center' }));
        expect(insideBox(await box(part), await box(row)), `row ${i + 1} part inside`).toBe(true);
        expect(await notCovered(part), `row ${i + 1} part not covered`).toBe(true);
      }
    }
    m.rows = rowBoxes;

    // (c) the 10th row and [ลบความจำทั้งหมด] can be reached
    const last = rows[9]!;
    const delAll = page.getByRole('button', { name: 'ลบความจำทั้งหมด' });
    await last.scrollIntoViewIfNeeded();
    await delAll.scrollIntoViewIfNeeded();
    await delAll.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    const delBox = await box(delAll);
    expect(inViewport(delBox, vp.width, vp.height)).toBe(true);
    expect(await notCovered(delAll)).toBe(true);
    m.deleteAll = delBox;

    // the error: the wrapper answers 500 to the PUT; the message is on screen right after the press, no scrolling
    await wrapFetch(page, { status: 500, body: { error: 'boom' } });
    const sw = last.getByRole('switch');
    await sw.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    const before = await sw.getAttribute('aria-checked');
    await sw.click();
    const alert = last.getByRole('alert');
    await expect(alert).toBeVisible();
    const ab = await box(alert);
    expect(inViewport(ab, vp.width, vp.height)).toBe(true);
    expect(await sw.getAttribute('aria-checked')).toBe(before);
    m.alert = ab;

    // the confirm dialog: in the viewport, two buttons 44 px or taller
    await delAll.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await delAll.click();
    const dialog = page.getByRole('alertdialog');
    await expect(dialog).toBeVisible();
    const db = await box(dialog);
    expect(inViewport(db, vp.width, vp.height)).toBe(true);
    const dialogButtons = await dialog.getByRole('button').all();
    expect(dialogButtons).toHaveLength(2);
    for (const b of dialogButtons) expect((await box(b)).height).toBeGreaterThanOrEqual(44);
    m.dialog = db;
    await page.screenshot({ path: join(OUT, shot) });
    await dialog.getByRole('button', { name: 'ยกเลิก' }).click();

    // a double click on one bin sends one POST
    await wrapFetch(page);
    const bin = page.getByRole('button', { name: /^ลบ NPC พูดสุภาพแบบโบราณ$/ }).first();
    await bin.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await bin.dblclick();
    await expect.poll(() => callsTo(page, 'POST', '/api/style/item/delete')).toBe(1);
    await page.waitForTimeout(800);
    expect(await callsTo(page, 'POST', '/api/style/item/delete')).toBe(1);
    measure[label] = m;
  }
  writeFileSync(join(OUT, 'real-style-measure.json'), `${JSON.stringify(measure, null, 2)}\n`);
});
