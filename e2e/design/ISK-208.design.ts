// ISK-208: เกมของฉัน (UI-E3). C8 compares the board with the app (1366x900); C9 is the phone page (390x844, screenshot);
// C11 is the real-use run (20 rows, the longest game name, the ⋯ menu of the last row, the way out of the room).
import { expect, test, type Locator, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { compareRegion, evidenceDir, type Rect } from './compare.ts';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const BOARD = pathToFileURL(join(ROOT, 'docs', 'design', 'ui-v1', 'html', 'UI-E3.html')).href;
const desktop = { width: 1366, height: 900 };
const wide = { width: 1366, height: 768 };
const phone = { width: 390, height: 844 };
const OUT = evidenceDir('ISK-208');
const GALLERY = (scenario: string) => `/dev/gallery?screen=home&scenario=${scenario}&bare=1`;
const LONG_NAME = 'ตำนานหุบเขาเถ้าถ่านแห่งราตรีอำพันที่ไม่มีวันสิ้นสุด';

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
const ready = (page: Page) =>
  page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map((i) => (i.complete ? undefined : new Promise((ok) => { i.onload = i.onerror = ok; }))));
  });
/** Every row has answered (no row is still 'กำลังโหลด…'). */
const loaded = (page: Page) => page.waitForFunction(() => document.querySelectorAll('.my-games__row').length > 0 && document.querySelectorAll('[data-state=loading]').length === 0);

/** The boxes of `sels` inside `region` (relative to its top-left corner, grown by `pad`): a mask for compareRegion. */
async function rectsIn(page: Page, region: string, sels: string[], pad = 0): Promise<Rect[]> {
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

test('ISK-208_C8_my_games_1366: the board main matches the list (cover pictures and the day spans masked, cut before the old-games link)', async ({ page }) => {
  await page.setViewportSize(desktop);
  await page.goto(BOARD);
  await ready(page);
  const board = await page.evaluate(() => {
    const main = document.querySelector('main')!.getBoundingClientRect();
    const last = [...document.querySelectorAll('main > article')].pop()!.getBoundingClientRect();
    return { w: Math.round(main.width), rowsEnd: Math.round(last.bottom - main.top) };
  });

  await page.goto(GALLERY('design-e3'));
  await page.locator('[data-design=my-games-list]').waitFor();
  await loaded(page);
  await ready(page);
  const masks = [...(await rectsIn(page, '[data-design=my-games-list]', ['.my-games__cover'], 2)), ...(await rectsIn(page, '[data-design=my-games-list]', ['.my-games__day'], 2))];
  expect(masks).toHaveLength(8); // 4 covers + 4 day spans
  const clip = { x: 0, y: 0, w: board.w, h: board.rowsEnd };
  const design = { file: 'UI-E3.html', viewport: desktop, selector: 'main', clip };
  const app = { screen: 'home', scenario: 'design-e3', viewport: desktop, selector: '[data-design=my-games-list]', clip, before: async (p: Page) => void (await loaded(p)) } as const;
  const r = await compareRegion({ id: 'ISK-208', name: 'my-games-1366', design, app, masks });
  expect(r.diffPct).toBeLessThanOrEqual(2);
});

test('ISK-208_C9_phone: no sideways scroll, the main button is 44 px or more, the 3 filters show (screenshot my-games-390.png)', async ({ page }) => {
  mkdirSync(OUT, { recursive: true });
  await page.setViewportSize(phone);
  await page.goto(GALLERY('design-e3'));
  await page.locator('[data-design=my-games-list]').waitFor();
  await loaded(page);
  await ready(page);
  const scroll = await sideScroll(page);
  expect(scroll.sw).toBeLessThanOrEqual(scroll.iw);
  for (const name of ['ทั้งหมด', 'กำลังเล่น', 'จบแล้ว']) {
    const b = await box(page.getByRole('radio', { name, exact: true }));
    expect(inViewport(b, phone.width, phone.height), name).toBe(true);
  }
  const mains = page.locator('.my-games__row:not(.my-games__row--error) .my-games__actions > .btn');
  expect(await mains.count()).toBe(4);
  for (const b of await mains.all()) expect((await box(b)).height, await b.innerText()).toBeGreaterThanOrEqual(44);
  await page.screenshot({ path: join(OUT, 'my-games-390.png'), fullPage: true });
});

test('ISK-208_real: 20 rows with the longest name, the ⋯ menu of the last row, the empty list, the way out of the room', async ({ page }) => {
  mkdirSync(OUT, { recursive: true });
  const measure: Record<string, unknown> = {};
  const goGames = async (vp: { width: number }) => {
    if (vp.width < 768) await page.getByRole('button', { name: 'เมนู', exact: true }).click();
    await page.getByRole('button', { name: 'เกมของฉัน', exact: true }).click();
    await page.locator('[data-design=my-games-list]').waitFor();
  };

  for (const [label, vp, shot] of [['1366x768', wide, 'real-my-games-1366x768.png'], ['390x844', phone, 'real-my-games-390.png']] as const) {
    await page.setViewportSize(vp);
    await page.goto('/?scenario=guest');
    await page.evaluate(() => localStorage.clear()); // the games the run before left in this browser are not part of the 20
    await page.goto('/?scenario=my-games-long');
    await page.locator('[data-design=home-hero]').waitFor();
    await goGames(vp);
    await loaded(page);
    await ready(page);
    const m: Record<string, unknown> = {};
    const rows = page.locator('.my-games__row');
    expect(await rows.count()).toBe(20);

    // (a) no sideways scroll
    const scroll = await sideScroll(page);
    expect(scroll.sw).toBeLessThanOrEqual(scroll.iw);
    m.scroll = scroll;

    // (c) the 3 filters are in the viewport at the top
    await page.evaluate(() => window.scrollTo(0, 0));
    const filters: Record<string, Box> = {};
    for (const name of ['ทั้งหมด', 'กำลังเล่น', 'จบแล้ว']) {
      const b = await box(page.getByRole('radio', { name, exact: true }));
      expect(inViewport(b, vp.width, vp.height), name).toBe(true);
      filters[name] = b;
    }
    m.filters = filters;

    // (b) the long name is cut with …, the full name is the title, the main button and ⋯ are in the row and in the viewport
    const first = rows.first();
    const rb = await box(first);
    const title = first.locator('h2');
    expect(await title.getAttribute('title')).toBe(LONG_NAME);
    expect(await title.evaluate((el) => getComputedStyle(el).textOverflow)).toBe('ellipsis');
    // on a phone the name does not fit and is cut with …; on a wide page it may fit whole
    const cut = await title.evaluate((el) => el.scrollWidth > el.clientWidth);
    if (vp.width < 768) expect(cut).toBe(true);
    m.titleCut = cut;
    expect(insideBox(await box(title), rb)).toBe(true);
    const main = first.getByRole('button', { name: 'เล่นต่อ' });
    const more = first.getByRole('button', { name: /^ตัวเลือกของ / });
    for (const [what, l] of [['main', main], ['more', more]] as const) {
      const b = await box(l);
      expect(insideBox(b, rb), what).toBe(true);
      expect(inViewport(b, vp.width, vp.height), what).toBe(true);
      expect(await notCovered(l), what).toBe(true);
    }
    expect(insideBox(await box(first.locator('.my-games__chip')), rb)).toBe(true);
    m.firstRow = { row: rb, title: await box(title), main: await box(main), more: await box(more) };
    await page.screenshot({ path: join(OUT, shot) });

    // (d) the last row: scroll to it and open ⋯ → the menu is in the viewport and [เอาออกจากรายการ] is not covered
    const last = rows.last();
    await last.scrollIntoViewIfNeeded();
    await last.evaluate((el) => el.scrollIntoView({ block: 'end' }));
    await last.getByRole('button', { name: /^ตัวเลือกของ / }).click();
    const menu = last.getByRole('menu');
    const item = menu.getByRole('menuitem', { name: 'เอาออกจากรายการ' });
    await item.waitFor();
    const mb = await box(menu);
    expect(inViewport(mb, vp.width, vp.height)).toBe(true);
    const ib = await box(item);
    expect(inViewport(ib, vp.width, vp.height)).toBe(true);
    expect(await notCovered(item)).toBe(true);
    m.lastMenu = { menu: mb, item: ib };
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);

    // (e) the old-games link at the end of the list can be scrolled to and is not covered
    const link = page.getByRole('button', { name: 'ดูประวัติเกมเก่า' });
    await link.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    const lb = await box(link);
    expect(inViewport(lb, vp.width, vp.height), `${label} ${JSON.stringify(lb)}`).toBe(true);
    expect(await notCovered(link)).toBe(true);
    m.historyLink = lb;
    measure[label] = m;

    // the empty list: [สร้างเกม] is in the first screen on a phone
    await page.evaluate(() => localStorage.clear()); // the rows of the run above are kept by this browser
    await page.goto('/?scenario=my-games-empty');
    await page.locator('[data-design=home-hero]').waitFor();
    await goGames(vp);
    const create = page.getByRole('button', { name: 'สร้างเกม', exact: true });
    await create.waitFor();
    const cb = await box(create);
    expect(inViewport(cb, vp.width, vp.height)).toBe(true);
    (measure[label] as Record<string, unknown>).emptyCreate = cb;

    // the way out of the room: the app header keeps 'หน้าแรก' and a free [ออกจากห้อง] on this page
    await page.goto('/?scenario=lobby');
    await page.getByRole('region', { name: 'ห้องรอ' }).waitFor();
    await goGames(vp);
    const banner = page.getByRole('banner');
    const leave = banner.getByRole('button', { name: 'ออกจากห้อง' });
    expect(await notCovered(leave)).toBe(true);
    if (vp.width < 768) await banner.getByRole('button', { name: 'เมนู', exact: true }).click();
    const home = banner.getByRole('button', { name: 'หน้าแรก', exact: true });
    await expect(home).toBeVisible();
    expect(await notCovered(home)).toBe(true);
    expect(await notCovered(leave)).toBe(true);
    (measure[label] as Record<string, unknown>).exit = { leave: await box(leave), home: await box(home) };
  }
  writeFileSync(join(OUT, 'real-my-games-measure.json'), `${JSON.stringify(measure, null, 2)}\n`);
});
