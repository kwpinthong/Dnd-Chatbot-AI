// ISK-209: create game page (UI-E2). C5 / C6 compare the board with the app; C7 is the phone shot; C11 is the real-use run on the full mock app.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { compareRegion, evidenceDir, type Rect } from './compare.ts';

const desktop = { width: 1366, height: 900 };
const wide = { width: 1366, height: 768 };
const phone = { width: 390, height: 844 };
const LIMIT = 'สร้างห้องครบ 5 ห้องของวันนี้แล้ว ลองใหม่พรุ่งนี้';
const LONG_GAME = 'ตำนานหุบเขาเถ้าถ่านแห่งราตรีอำพันที่ไม่มีวันสิ้นสุด';
const LONG_NAME = 'อัศวินผู้พเนจรแห่งทุ่งหญ้าเงิน';
const GAME_NAME_MAX = 60; // GAME_NAME_MAX_LENGTH in @isekai/protocol (the input has no maxLength attribute; the schema refuses longer)
const NAME_MAX = 32; // NAME_MAX_LENGTH

const OUT = evidenceDir('ISK-209');

// the board's create button is disabled because of the removed create code; the app's is enabled in design-e2 (a filled form)
const enableBoardButton = async (page: Page) => {
  await page.locator('main > aside button').evaluate((b) => b.removeAttribute('disabled'));
};

test('ISK-209_C5_form_1366: sections โทนเรื่อง .. บทพูด NPC match the board', async () => {
  // region = the two sections (tone 129 px, NPC 173.8 px) at the form's width; card text is masked (the app has the real strings and 3 NPC cards)
  const cardX = [248, 437.3, 626.7];
  const masks: Rect[] = [
    ...cardX.map((x) => ({ x: Math.round(x) + 14, y: 23 + 14, w: 152, h: 50 })),
    ...cardX.map((x) => ({ x: Math.round(x) + 14, y: 129 + 23 + 12, w: 152, h: 46 })),
  ];
  const board = { file: 'UI-E2.html', viewport: desktop, selectors: ['main > form > section:nth-of-type(2)', 'main > form > section:nth-of-type(3)'] };
  const app = { screen: 'create-game', scenario: 'design-e2', viewport: desktop, selectors: ['[data-design=create-form] > section:nth-of-type(2)', '[data-design=create-form] > section:nth-of-type(3)'] } as const;
  const r = await compareRegion({ id: 'ISK-209', name: 'form-1366', design: board, app, masks });
  expect(r.diffPct).toBeLessThanOrEqual(2);
});

test('ISK-209_C6_aside_1366: the preview card matches the board', async () => {
  // the board's aside is stretched to the form's height; the card itself (70 px offset + 432 px frame) is the region
  const masks: Rect[] = [
    { x: 36, y: 102, w: 288, h: 150 }, // card picture
    { x: 36, y: 302, w: 288, h: 51 }, // โทน / NPC lines
    { x: 36, y: 449, w: 288, h: 21 }, // the line under the button
  ];
  const clip = { x: 0, y: 0, w: 360, h: 502 };
  const board = { file: 'UI-E2.html', viewport: desktop, selector: 'main > aside', clip, before: enableBoardButton };
  const app = { screen: 'create-game', scenario: 'design-e2', viewport: desktop, selector: '[data-design=create-aside]', clip } as const;
  const r = await compareRegion({ id: 'ISK-209', name: 'aside-1366', design: board, app, masks });
  expect(r.diffPct).toBeLessThanOrEqual(2);
});

test('ISK-209_C7_phone: the card sits under the form and the page does not scroll sideways', async ({ page }) => {
  mkdirSync(OUT, { recursive: true });
  await page.setViewportSize(phone);
  await page.goto('/dev/gallery?screen=create-game&scenario=design-e2&bare=1');
  await page.locator('[data-design=create-form]').waitFor();
  await page.evaluate(() => document.fonts.ready);
  const form = await page.locator('[data-design=create-form]').boundingBox();
  const aside = await page.locator('[data-design=create-aside]').boundingBox();
  expect(aside!.y).toBeGreaterThanOrEqual(form!.y + form!.height - 1);
  expect(aside!.x).toBeLessThan(40);
  const s = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
  expect(s.sw).toBeLessThanOrEqual(s.iw);
  await page.screenshot({ path: join(OUT, 'create-390.png'), fullPage: true });
});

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

/** Wraps window.fetch: every call is pushed to window.__calls, waits 500 ms, then goes on (or answers `answer` for POST /api/games). */
async function wrapFetch(page: Page, answer?: { status: number; body: unknown }) {
  await page.evaluate((fake) => {
    const w = window as unknown as { __calls: { method: string; url: string }[] };
    w.__calls = [];
    // wrap the page's own fetch once: a second call replaces the wrapper, it does not stack on it
    const holder = window as unknown as { __realFetch?: typeof fetch };
    holder.__realFetch ??= window.fetch.bind(window);
    const real = holder.__realFetch;
    window.fetch = async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      const method = (init?.method ?? 'GET').toUpperCase();
      w.__calls.push({ method, url });
      await new Promise((ok) => setTimeout(ok, 500));
      if (fake && method === 'POST' && url.endsWith('/api/games')) return new Response(JSON.stringify(fake.body), { status: fake.status, headers: { 'content-type': 'application/json' } });
      return real(input, init);
    };
  }, answer);
}
const posts = (page: Page) => page.evaluate(() => (window as unknown as { __calls: { method: string; url: string }[] }).__calls.filter((c) => c.method === 'POST' && c.url.endsWith('/api/games')).length);

async function openCreate(page: Page, viewport: { width: number; height: number }) {
  await page.setViewportSize(viewport);
  await page.goto('/?scenario=guest');
  // the home page's button keeps its name 'สร้างเกม' until ISK-207 (Q-819)
  await page.getByRole('button', { name: 'สร้างเกม', exact: true }).click();
  await page.locator('[data-design=create-form]').waitFor();
  await page.evaluate(() => document.fonts.ready);
}

async function fillLong(page: Page) {
  await page.getByLabel('ชื่อเกม').fill([...LONG_GAME].slice(0, GAME_NAME_MAX).join(''));
  await page.getByLabel('ชื่อผู้เล่นของคุณ').fill([...LONG_NAME].slice(0, NAME_MAX).join(''));
  await page.getByRole('button', { name: 'ตัวเลือกเพิ่ม' }).click();
  await page.getByLabel(/มี GM คน/).waitFor();
}

test('ISK-209_real: the longest names, the limit message, a double click, and the way out', async ({ page }) => {
  mkdirSync(OUT, { recursive: true });
  const measure: Record<string, unknown> = {};
  for (const [label, vp, shot] of [['1366x768', wide, 'real-create-1366x768.png'], ['390x844', phone, 'real-create-390.png']] as const) {
    await openCreate(page, vp);
    await fillLong(page);
    const m: Record<string, unknown> = {};

    // (a) no sideways scroll (b) the name in the card stays in the card (c) the create button is whole in the viewport and not covered
    const scroll = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
    expect(scroll.sw).toBeLessThanOrEqual(scroll.iw);
    const card = page.locator('[data-design=create-aside] .create__card');
    const nameBox = await box(page.locator('[data-design=create-aside] .create__card-name'));
    const cardBox = await box(card);
    expect(insideBox(nameBox, cardBox)).toBe(true);
    const create = page.locator('[data-design=create-aside] button[type=submit]');
    await create.scrollIntoViewIfNeeded();
    const btn = await box(create);
    expect(inViewport(btn, vp.width, vp.height)).toBe(true);
    expect(await notCovered(create)).toBe(true);
    Object.assign(m, { scroll, nameBox, cardBox, createButton: btn });
    await page.screenshot({ path: join(OUT, shot) });

    // the limit message: wrapper answers 429; the message is on screen with the button, no scrolling
    await wrapFetch(page, { status: 429, body: { code: 'create_limit', message: LIMIT, retryAt: '2026-12-14T17:00:00.000Z' } });
    await create.evaluate((b) => b.scrollIntoView({ block: 'center' }));
    await create.click();
    const alert = page.locator('[data-design=create-aside]').getByRole('alert');
    await expect(alert).toHaveText(LIMIT);
    const a = await box(alert);
    expect(inViewport(a, vp.width, vp.height)).toBe(true);
    expect(inViewport(await box(create), vp.width, vp.height)).toBe(true);
    m.alert = a;
    expect(await page.getByLabel('ชื่อเกม').inputValue()).toBe([...LONG_GAME].slice(0, GAME_NAME_MAX).join(''));

    // a double click sends one POST and the button is off while it waits
    await wrapFetch(page);
    await create.evaluate((b) => b.scrollIntoView({ block: 'center' }));
    await create.dblclick();
    await expect(create).toBeDisabled();
    await expect.poll(() => posts(page)).toBe(1);
    await page.waitForTimeout(800);
    expect(await posts(page)).toBe(1);
    measure[label] = m;
  }

  // the way out: the app's header nav leads home (1366: the link is in the banner; 390: behind the menu)
  await openCreate(page, wide);
  await expect(page.getByRole('banner').getByRole('button', { name: 'หน้าแรก' })).toBeVisible();
  await openCreate(page, phone);
  await page.getByRole('banner').getByRole('button', { name: 'เมนู' }).click();
  await expect(page.getByRole('banner').getByRole('button', { name: 'หน้าแรก' })).toBeVisible();
  writeFileSync(join(OUT, 'real-create-measure.json'), `${JSON.stringify(measure, null, 2)}\n`);
});
