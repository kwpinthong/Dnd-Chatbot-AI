// ISK-210: the waiting room (UI-E4). C9 / C10 compare the board with the app; C11 is the phone shot; C14 is the real-use run on the full mock app.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { compareRegion, evidenceDir, type Rect } from './compare.ts';

const desktop = { width: 1366, height: 900 };
const wide = { width: 1366, height: 768 };
const phone = { width: 390, height: 844 };
const OUT = evidenceDir('ISK-210');

/** The boxes of `sels` inside the app's `region`, relative to its top-left corner (a mask for compareRegion), grown by `pad`. */
async function appRects(page: Page, region: string, sels: string[], pad = 0): Promise<Rect[]> {
  await page.setViewportSize(desktop);
  await page.goto('/dev/gallery?screen=lobby&scenario=design-e4&bare=1');
  await page.locator('[data-design=screen]').waitFor();
  await page.locator(region).waitFor();
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map((i) => (i.complete ? undefined : new Promise((ok) => { i.onload = i.onerror = ok; }))));
  });
  return page.evaluate(
    ([regionSel, selectors, grow]) => {
      const origin = document.querySelector(regionSel as string)!.getBoundingClientRect();
      const out: { x: number; y: number; w: number; h: number }[] = [];
      for (const s of selectors as string[]) {
        for (const el of document.querySelectorAll(s)) {
          const b = el.getBoundingClientRect();
          out.push({ x: Math.floor(b.left - origin.left) - (grow as number), y: Math.floor(b.top - origin.top) - (grow as number), w: Math.ceil(b.width) + 2 * (grow as number), h: Math.ceil(b.height) + 2 * (grow as number) });
        }
      }
      return out;
    },
    [region, sels, pad] as const,
  );
}

test('ISK-210_C9_main_1366: the players column matches the board', async ({ page }) => {
  // the faces of มิน ต้น เมย์ are letters (GameView has no picture of them); ไค's own button row has [ยกเลิกพร้อม], which the board lacks
  const masks = await appRects(page, '[data-design=lobby-main]', ['.lobby__av--letter', '.lobby__ready'], 3);
  expect(masks.length).toBeGreaterThanOrEqual(4);
  const board = { file: 'UI-E4.html', viewport: desktop, selector: 'main > section' };
  const app = { screen: 'lobby', scenario: 'design-e4', viewport: desktop, selector: '[data-design=lobby-main]' } as const;
  const r = await compareRegion({ id: 'ISK-210', name: 'lobby-main-1366', design: board, app, masks });
  expect(r.diffPct).toBeLessThanOrEqual(2);
});

test('ISK-210_C10_aside_1366: the code card, locked settings, my character and the delete box match the board', async ({ page }) => {
  // the code card's buttons (board: copy the invite link; app: copy the code + refresh) and the values of the settings box (real texts)
  const masks = await appRects(page, '[data-design=lobby-aside]', ['.lobby__code-row', '.lobby__facts dd'], 2);
  expect(masks.length).toBe(4);
  const board = { file: 'UI-E4.html', viewport: desktop, selector: 'main > aside' };
  const app = { screen: 'lobby', scenario: 'design-e4', viewport: desktop, selector: '[data-design=lobby-aside]' } as const;
  const r = await compareRegion({ id: 'ISK-210', name: 'lobby-aside-1366', design: board, app, masks });
  expect(r.diffPct).toBeLessThanOrEqual(2);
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
const sideScroll = (page: Page) => page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));

test('ISK-210_C11_phone: the code card above the players, the delete box last, 44 px buttons, no sideways scroll', async ({ page }) => {
  mkdirSync(OUT, { recursive: true });
  await page.setViewportSize(phone);
  await page.goto('/dev/gallery?screen=lobby&scenario=design-e4&bare=1');
  await page.locator('[data-design=lobby-main]').waitFor();
  await page.evaluate(() => document.fonts.ready);
  const code = await box(page.locator('.lobby__code'));
  const list = await box(page.getByRole('list', { name: 'สมาชิก' }));
  const settings = await box(page.getByRole('region', { name: 'ตั้งค่าที่ล็อกแล้ว' }));
  const danger = await box(page.locator('.lobby__danger'));
  expect(code.y + code.height).toBeLessThanOrEqual(list.y + 1);
  expect(list.y).toBeLessThan(danger.y);
  expect(settings.y + settings.height).toBeLessThanOrEqual(danger.y + 1);
  for (const other of ['.lobby__code', '.lobby__panel:not(.lobby__danger)', '.lobby__mine', '.lobby__actions']) {
    for (const el of await page.locator(other).all()) expect((await box(el)).y).toBeLessThan(danger.y);
  }
  expect(danger.y + danger.height).toBeGreaterThanOrEqual(Math.max(code.y + code.height, list.y + list.height, settings.y + settings.height));
  for (const name of ['เริ่มผจญภัย', 'ยกเลิกพร้อม', 'ตัวละครของฉัน', 'คัดลอกโค้ด', 'ลบเกม']) {
    const b = await box(page.getByRole('button', { name, exact: true }));
    expect(b.height, name).toBeGreaterThanOrEqual(44);
  }
  const s = await sideScroll(page);
  expect(s.sw).toBeLessThanOrEqual(s.iw);
  await page.screenshot({ path: join(OUT, 'lobby-390.png'), fullPage: true });
});

/** Wraps window.fetch: every call is pushed to window.__calls, waits 500 ms, then goes on. */
async function wrapFetch(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { __calls: { method: string; url: string }[] };
    w.__calls = [];
    const holder = window as unknown as { __realFetch?: typeof fetch };
    holder.__realFetch ??= window.fetch.bind(window);
    const real = holder.__realFetch;
    window.fetch = async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      w.__calls.push({ method: (init?.method ?? 'GET').toUpperCase(), url });
      await new Promise((ok) => setTimeout(ok, 500));
      return real(input, init);
    };
  });
}
const callsTo = (page: Page, method: string, path: string) =>
  page.evaluate(([m, p]) => (window as unknown as { __calls: { method: string; url: string }[] }).__calls.filter((c) => c.method === m && c.url.endsWith(p as string)).length, [method, path] as const);

async function openLobby(page: Page, scenario: string, viewport: { width: number; height: number }) {
  await page.setViewportSize(viewport);
  await page.goto(`/?scenario=${scenario}`);
  await page.getByRole('list', { name: 'สมาชิก' }).waitFor({ timeout: 30_000 });
  await page.evaluate(() => document.fonts.ready);
}

test('ISK-210_real: the longest names, the toast over the buttons, the delete modal on a phone, a double click on start, the way out', async ({ page, context }) => {
  mkdirSync(OUT, { recursive: true });
  await context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => undefined);
  const measure: Record<string, unknown> = {};
  for (const [label, vp, shot] of [['1366x768', wide, 'real-lobby-1366x768.png'], ['390x844', phone, 'real-lobby-390.png']] as const) {
    await openLobby(page, 'lobby-long', vp);
    const m: Record<string, unknown> = {};

    // (a) no sideways scroll
    const scroll = await sideScroll(page);
    expect(scroll.sw).toBeLessThanOrEqual(scroll.iw);
    m.scroll = scroll;

    // (b) every row: the name, the owner mark and the ready chip stay inside the row
    const rows = await page.getByRole('list', { name: 'สมาชิก' }).getByRole('listitem').all();
    expect(rows).toHaveLength(6);
    const rowBoxes: unknown[] = [];
    for (const row of rows) {
      const rb = await box(row);
      for (const part of [row.locator('.members__name'), row.locator('.members__chip')]) expect(insideBox(await box(part), rb)).toBe(true);
      rowBoxes.push(rb);
    }
    const ownerMark = rows[0]!.getByText(/เจ้าของห้อง/);
    expect(insideBox(await box(ownerMark), await box(rows[0]!))).toBe(true);
    m.rows = rowBoxes;

    // (c) the game name stays in its column
    const h1 = page.locator('h1.lobby__title');
    const colBox = await box(page.locator('.lobby__panel').first());
    const h1Box = await box(h1);
    expect(h1Box.x).toBeGreaterThanOrEqual(colBox.x - 0.5);
    expect(h1Box.x + h1Box.width).toBeLessThanOrEqual(colBox.x + colBox.width + 0.5);
    expect(await h1.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    m.title = { h1: h1Box, column: colBox };

    // (d) the start button and the reason are in the viewport after scrolling to them
    const start = page.getByRole('button', { name: 'เริ่มผจญภัย' });
    await start.scrollIntoViewIfNeeded();
    const why = page.locator('#lobby-why');
    const sb = await box(start);
    const wb = await box(why);
    expect(inViewport(sb, vp.width, vp.height)).toBe(true);
    expect(inViewport(wb, vp.width, vp.height)).toBe(true);
    m.start = { button: sb, reason: wb };
    await page.screenshot({ path: join(OUT, shot) });

    // the toast is up: scroll to each button, nothing covers it
    await page.getByRole('button', { name: 'คัดลอกโค้ด' }).click();
    const toast = page.getByRole('status').filter({ hasText: 'คัดลอกโค้ด' });
    await expect(toast).toBeVisible();
    const covered: Record<string, boolean> = {};
    for (const name of ['เริ่มผจญภัย', 'ยกเลิกพร้อม']) {
      const b = page.getByRole('button', { name, exact: true });
      await b.evaluate((el) => el.scrollIntoView());
      await expect(toast).toBeVisible();
      covered[name] = await notCovered(b);
      expect(covered[name], name).toBe(true);
      expect(inViewport(await box(b), vp.width, vp.height)).toBe(true);
    }
    m.notCoveredWithToast = covered;

    // the delete asks first: the modal and its two buttons on a 390 screen
    await page.getByRole('button', { name: 'ลบเกม', exact: true }).evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await page.getByRole('button', { name: 'ลบเกม', exact: true }).click();
    const dialog = page.getByRole('alertdialog');
    await expect(dialog).toBeVisible();
    const db = await box(dialog);
    expect(inViewport(db, vp.width, vp.height)).toBe(true);
    const dialogButtons: Box[] = [];
    for (const b of await dialog.getByRole('button').all()) {
      const bb = await box(b);
      expect(bb.height).toBeGreaterThanOrEqual(44);
      dialogButtons.push(bb);
    }
    expect(dialogButtons).toHaveLength(2);
    m.deleteDialog = { dialog: db, buttons: dialogButtons };
    await dialog.getByRole('button', { name: 'ยกเลิก' }).click();
    await expect(dialog).toHaveCount(0);

    // the way out is in the header: in the viewport, nothing on top of it
    await page.evaluate(() => window.scrollTo(0, 0));
    const leave = page.getByRole('banner').getByRole('button', { name: 'ออกจากห้อง' });
    expect(inViewport(await box(leave), vp.width, vp.height)).toBe(true);
    expect(await notCovered(leave)).toBe(true);
    m.leave = await box(leave);
    measure[label] = m;
  }

  // lobby-ready: a double click on [เริ่มผจญภัย] sends one POST
  await openLobby(page, 'lobby-ready', wide);
  await wrapFetch(page);
  const go = page.getByRole('button', { name: 'เริ่มผจญภัย' });
  await expect(go).toBeEnabled();
  await go.dblclick();
  await expect.poll(() => callsTo(page, 'POST', '/api/game/start')).toBe(1);
  await page.waitForTimeout(800);
  expect(await callsTo(page, 'POST', '/api/game/start')).toBe(1);
  measure.doubleClickStart = await callsTo(page, 'POST', '/api/game/start');
  writeFileSync(join(OUT, 'real-lobby-measure.json'), `${JSON.stringify(measure, null, 2)}\n`);
});
