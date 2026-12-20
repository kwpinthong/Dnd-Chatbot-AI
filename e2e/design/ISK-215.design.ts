// ISK-215: character step 2 (UI-E6). C6 compares the board with the app; C7 is the phone shot; the _real test is the real-use run on the mock app.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { compareRegion, evidenceDir, type Rect } from './compare.ts';

const desktop = { width: 1366, height: 900 };
const wide = { width: 1366, height: 768 };
const phone = { width: 390, height: 844 };
const OUT = evidenceDir('ISK-215');
const BOARD = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'docs', 'design', 'ui-v1', 'html', 'UI-E6.html');
const FRAME = '/dev/gallery?screen=character&scenario=design-e6&bare=1';
const LONG_FRAME = '/dev/gallery?screen=character&scenario=loot-long&bare=1';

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
  await page.locator('[data-design=loot-main]').waitFor();
  await page.getByRole('radio').first().waitFor();
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map((i) => (i.complete ? undefined : new Promise((ok) => { i.onload = i.onerror = ok; }))));
  });
}

/** The boxes of `sels` inside the app's loot-main, relative to its top-left corner (a mask for compareRegion), grown by `pad`. */
async function appRects(page: Page, sels: string[], pad = 0): Promise<Rect[]> {
  await openFrame(page, FRAME, desktop);
  return page.evaluate(
    ([selectors, grow]) => {
      const origin = document.querySelector('[data-design=loot-main]')!.getBoundingClientRect();
      const out: { x: number; y: number; w: number; h: number }[] = [];
      for (const s of selectors as string[]) {
        for (const el of document.querySelectorAll(s)) {
          const b = el.getBoundingClientRect();
          out.push({ x: Math.floor(b.left - origin.left) - (grow as number), y: Math.floor(b.top - origin.top) - (grow as number), w: Math.ceil(b.width) + 2 * (grow as number), h: Math.ceil(b.height) + 2 * (grow as number) });
        }
      }
      return out;
    },
    [sels, pad] as const,
  );
}

test('ISK-215_C6_main_1366: stepper, heading and the first group of cards match the board', async ({ page }) => {
  // the board's region = main from its top to the bottom of its card row; the app's = loot-main to the bottom of the first group
  await page.setViewportSize(desktop);
  await page.goto(pathToFileURL(BOARD).href);
  const height = await page.evaluate(() => Math.ceil(document.querySelector('[role=radiogroup]')!.getBoundingClientRect().bottom - document.querySelector('main')!.getBoundingClientRect().top));
  const clip = { x: 0, y: 0, w: 1366, h: height };
  // the skill pictures (the board draws the same art for its items) and the group's name (the board has none)
  const masks = await appRects(page, ['.loot-card__icon', '.loot__group-title'], 3);
  expect(masks.length).toBeGreaterThanOrEqual(7);
  const board = { file: 'UI-E6.html', viewport: desktop, selector: 'main', clip };
  const app = { screen: 'character', scenario: 'design-e6', viewport: desktop, selector: '[data-design=loot-main]', clip } as const;
  const r = await compareRegion({ id: 'ISK-215', name: 'loot-1366', design: board, app, masks });
  expect(r.diffPct).toBeLessThanOrEqual(2);
});

test('ISK-215_C7_phone: one column of cards, a 44 px next button, no sideways scroll', async ({ page }) => {
  mkdirSync(OUT, { recursive: true });
  await openFrame(page, FRAME, phone);
  const cards = await page.locator('label.loot-card').all();
  expect(cards).toHaveLength(6);
  const boxes: Box[] = [];
  for (const c of cards) boxes.push(await box(c));
  for (let i = 1; i < boxes.length; i++) {
    expect(Math.abs(boxes[i]!.x - boxes[0]!.x), `card ${i} x`).toBeLessThanOrEqual(1);
    expect(boxes[i]!.y, `card ${i} y`).toBeGreaterThanOrEqual(boxes[i - 1]!.y + boxes[i - 1]!.height - 1);
  }
  const next = await box(page.locator('.loot__next'));
  expect(next.height).toBeGreaterThanOrEqual(44);
  const back = await box(page.locator('.loot__back'));
  expect(back.height).toBeGreaterThanOrEqual(44);
  const s = await sideScroll(page);
  expect(s.sw).toBeLessThanOrEqual(s.iw);
  await page.screenshot({ path: join(OUT, 'loot-390.png'), fullPage: true });
});

/** Wraps window.fetch: every call is pushed to window.__calls, waits 500 ms, then goes on; `fail500` answers [POST loot/choose] with a 500. */
async function wrapFetch(page: Page, fail500 = false) {
  await page.evaluate((fail) => {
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
      if (fail && method === 'POST' && url.endsWith('/loot/choose')) {
        return new Response(JSON.stringify({ code: 'internal', message: 'บันทึกของติดตัวไม่สำเร็จ ลองอีกครั้ง' }), { status: 500, headers: { 'content-type': 'application/json' } });
      }
      return real(input, init);
    };
  }, fail500);
}
const callsTo = (page: Page, method: string, path: string) =>
  page.evaluate(([m, p]) => (window as unknown as { __calls: { method: string; url: string }[] }).__calls.filter((c) => c.method === m && c.url.endsWith(p as string)).length, [method, path] as const);

/** The saved name of the design-e6 character, read from the mock fixture's source (KAI_DRAFT). */
async function fixtureName(): Promise<string> {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'apps', 'web', 'src', 'mock', 'scenarios.ts'), 'utf8');
  const m = /const KAI_DRAFT = \{[^}]*?name: '([^']+)'/.exec(src);
  if (!m) throw new Error('KAI_DRAFT name not found');
  return m[1]!;
}

test('ISK-215_real: the longest card, the buttons never covered, one save on a double click, a failed save keeps the pick, back to step 1', async ({ page }) => {
  mkdirSync(OUT, { recursive: true });
  const measure: Record<string, unknown> = {};
  for (const [label, vp, shot] of [['1366x768', wide, 'real-loot-1366x768.png'], ['390x844', phone, 'real-loot-390.png']] as const) {
    await openFrame(page, LONG_FRAME, vp);
    const m: Record<string, unknown> = {};

    // (a) no sideways scroll
    const scroll = await sideScroll(page);
    expect(scroll.sw).toBeLessThanOrEqual(scroll.iw);
    m.scroll = scroll;

    // (b) every card: name, description and the badge / hint stay inside the card (the long rosary is picked: its badge is "เลือกแล้ว")
    const cards = await page.locator('label.loot-card').all();
    expect(cards).toHaveLength(6);
    const cardBoxes: Box[] = [];
    for (const card of cards) {
      const cb = await box(card);
      for (const part of [card.locator('.loot-card__title'), card.locator('.loot-card__text'), card.locator('.loot-card__badge, .loot-card__hint')]) expect(insideBox(await box(part), cb)).toBe(true);
      cardBoxes.push(cb);
    }
    const longCard = page.locator('label.loot-card', { has: page.locator('.loot-card__badge') });
    expect(await longCard.count()).toBe(1);
    expect(await longCard.locator('.loot-card__text').textContent()).toHaveLength(400);
    expect(await longCard.locator('.loot-card__badge').textContent()).toBe('เลือกแล้ว');
    expect(await page.getByText('แตะเพื่อเลือก').count()).toBe(5);
    m.cards = cardBoxes;

    // (c) at the bottom the last card is above the buttons and nothing covers them
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const actions = await box(page.locator('.loot__actions'));
    const lastCard = await box(cards[cards.length - 1]!);
    expect(lastCard.y + lastCard.height).toBeLessThanOrEqual(actions.y + 0.5);
    const nextBtn = page.locator('.loot__next');
    const backBtn = page.locator('.loot__back');
    expect(await notCovered(nextBtn)).toBe(true);
    expect(await notCovered(backBtn)).toBe(true);
    m.bottom = { lastCard, actions, next: await box(nextBtn), back: await box(backBtn) };
    await page.screenshot({ path: join(OUT, shot) });
    measure[label] = m;
  }

  // a double click on [ถัดไป: ตรวจทาน] with both groups picked sends one save, and the button is off while it waits
  await openFrame(page, LONG_FRAME, wide);
  await page.getByRole('radiogroup', { name: 'สกิล' }).locator('label.loot-card').first().click();
  const next = page.locator('.loot__next');
  await expect(next).toBeEnabled();
  await wrapFetch(page);
  await next.dblclick();
  await expect(page.locator('.loot__next')).toBeDisabled();
  await expect.poll(() => callsTo(page, 'POST', '/api/game/character/loot/choose')).toBe(1);
  await page.waitForTimeout(800);
  expect(await callsTo(page, 'POST', '/api/game/character/loot/choose')).toBe(1);
  measure.doubleClickChoose = await callsTo(page, 'POST', '/api/game/character/loot/choose');

  // the save fails (500): the message is in the viewport right above the buttons and the pick is still marked
  await openFrame(page, LONG_FRAME, wide);
  await page.getByRole('radiogroup', { name: 'สกิล' }).locator('label.loot-card').first().click();
  await wrapFetch(page, true);
  const skillsMarked = await page.locator('label.loot-card--on').count();
  await page.locator('.loot__next').click();
  const alert = page.getByRole('alert');
  await expect(alert).toBeVisible();
  const ab = await box(alert);
  const nb = await box(page.locator('.loot__next'));
  expect(inViewport(ab, wide.width, wide.height)).toBe(true);
  expect(nb.y - (ab.y + ab.height)).toBeGreaterThanOrEqual(0);
  expect(nb.y - (ab.y + ab.height)).toBeLessThanOrEqual(40);
  expect(await callsTo(page, 'POST', '/api/game/character/loot/choose')).toBe(1);
  expect(await page.locator('label.loot-card--on').count()).toBe(skillsMarked);
  expect(skillsMarked).toBe(2);
  expect(await page.locator('label.loot-card--on .loot-card__badge').allTextContents()).toEqual(['เลือกแล้ว', 'เลือกแล้ว']);
  measure.failedSave = { alert: ab, next: nb, marked: skillsMarked };

  // [ย้อนกลับ] opens step 1 with the real name as it was
  await openFrame(page, LONG_FRAME, wide);
  await page.getByRole('button', { name: 'ย้อนกลับ' }).click();
  const nameField = page.getByLabel('ชื่อจริง');
  await expect(nameField).toBeVisible();
  const expected = await fixtureName();
  expect(await nameField.inputValue()).toBe(expected);
  measure.backName = { expected, shown: await nameField.inputValue() };
  writeFileSync(join(OUT, 'real-loot-measure.json'), `${JSON.stringify(measure, null, 2)}\n`);
});
