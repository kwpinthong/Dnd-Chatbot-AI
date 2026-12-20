// ISK-207: the home page. C5 / C6 compare the board UI-E1 with the app (1366); C7 is the phone page measured against a
// spec (Q-823: the phone board is gone), C10 is the real-use run (long names, a server that is down, a double click).
import { expect, test, type Locator, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { compareRegion, evidenceDir, type Rect } from './compare.ts';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const BOARD = pathToFileURL(join(ROOT, 'docs', 'design', 'ui-v1', 'html', 'UI-E1.html')).href;
const desktop = { width: 1366, height: 900 };
const wide = { width: 1366, height: 768 };
const phone = { width: 390, height: 844 };
const OUT = evidenceDir('ISK-207');
const GALLERY = (scenario: string) => `/dev/gallery?screen=home&scenario=${scenario}&bare=1`;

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

/** The boxes of `sels` inside `region` (relative to its top-left corner, grown by `pad`) on the page that is open: a mask for compareRegion. */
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
async function openApp(page: Page, scenario: string, viewport: { width: number; height: number }, wait: string) {
  await page.setViewportSize(viewport);
  await page.goto(GALLERY(scenario));
  await page.locator('[data-design=screen]').waitFor();
  await page.locator(wait).first().waitFor();
  await ready(page);
}
async function openBoard(page: Page) {
  await page.setViewportSize(desktop);
  await page.goto(BOARD);
  await ready(page);
}

test('ISK-207_C5_hero_1366: the hero matches the board (no [ดูวิธีเล่น] button)', async ({ page }) => {
  await openBoard(page);
  const masks = await rectsIn(page, 'main > section:first-of-type', ['a.btn.ghost'], 2);
  expect(masks).toHaveLength(1);
  const design = { file: 'UI-E1.html', viewport: desktop, selector: 'main > section:first-of-type' };
  const app = { screen: 'home', scenario: 'design-e1', viewport: desktop, selector: '[data-design=home-hero]' } as const;
  const r = await compareRegion({ id: 'ISK-207', name: 'hero-1366', design, app, masks });
  expect(r.diffPct).toBeLessThanOrEqual(2);
});

test('ISK-207_C6_continue_and_join_1366: the เล่นต่อ box matches the board; the join frame has the board x and width', async ({ page }) => {
  // the round faces of the rows (cover images, not avatars) and the meta of the 2nd row ('วันที่ 1 · 2 ผู้เล่น' on the board: a room has no day)
  await openApp(page, 'design-e1', desktop, '[data-design=home-continue] li');
  await expect(page.locator('[data-design=home-continue] .home__meta')).toHaveCount(2);
  const masks = [
    ...(await rectsIn(page, '[data-design=home-continue]', ['.home__cover'], 3)),
    ...(await rectsIn(page, '[data-design=home-continue]', ['.home__row:nth-child(2) .home__meta'], 2)),
  ];
  expect(masks).toHaveLength(3);
  const app = { screen: 'home', scenario: 'design-e1', viewport: desktop, selector: '[data-design=home-continue]' } as const;
  const design = { file: 'UI-E1.html', viewport: desktop, selector: 'section.panel' };
  const r = await compareRegion({ id: 'ISK-207', name: 'continue-1366', design, app, masks });
  expect(r.diffPct).toBeLessThanOrEqual(2);

  // the join frame: the board's form.frame has the extra [ตัวเลือกเพิ่ม] here, so only x and width are compared
  const joinBox = await box(page.locator('[data-design=home-join]'));
  await openBoard(page);
  const frameBox = await box(page.locator('form.frame'));
  expect(Math.abs(joinBox.x - frameBox.x)).toBeLessThanOrEqual(2);
  expect(Math.abs(joinBox.width - frameBox.width)).toBeLessThanOrEqual(2);
});

test('ISK-207_C7_phone_spec: the title, the field order, no sideways scroll, 44 px buttons (screenshot home-390.png)', async ({ page }) => {
  mkdirSync(OUT, { recursive: true });
  await page.setViewportSize(phone);
  // two kept games, so 'เล่นต่อ' shows on the guest home
  await page.addInitScript(() =>
    localStorage.setItem(
      'isekai.knownSessions',
      JSON.stringify([
        { token: 'c7-a', gameId: 'g-c7-a', gameName: 'หุบเขาเถ้าถ่าน', inviteCode: 'H4PM9X', playerName: 'ไค', lastSeen: new Date().toISOString() },
        { token: 'c7-b', gameId: 'g-c7-b', gameName: 'หอระฆังเงียบ', inviteCode: 'B8WQ3N', playerName: 'ไค', lastSeen: new Date(Date.now() - 3_600_000).toISOString() },
      ]),
    ),
  );
  await page.goto('/?scenario=guest');
  const h1 = page.locator('[data-design=home-hero] h1');
  await h1.waitFor();
  await page.locator('[data-design=home-continue] li').first().waitFor();
  await ready(page);

  // the title: the display font, --highlight, 40 px
  const style = await h1.evaluate((el) => {
    const s = getComputedStyle(el);
    const probe = document.createElement('span');
    probe.style.color = 'var(--highlight)';
    document.body.append(probe);
    const highlight = getComputedStyle(probe).color;
    probe.remove();
    const display = getComputedStyle(document.documentElement).getPropertyValue('--font-display').split(',')[0]!.trim().replace(/["']/g, '');
    return { family: s.fontFamily.replace(/["']/g, ''), color: s.color, highlight, size: s.fontSize, display };
  });
  expect(style.display.length).toBeGreaterThan(0);
  expect(style.family.startsWith(style.display)).toBe(true);
  expect(style.color).toBe(style.highlight);
  expect(style.size).toBe('40px');

  // the order: picture, title, code, name, more options, join, create, continue, admin link
  const art = await box(page.locator('.home__art'));
  const ys = {
    h1: (await box(h1)).y,
    code: (await box(page.getByLabel('โค้ดเกม'))).y,
    name: (await box(page.getByLabel('ชื่อที่เพื่อนจะเห็น'))).y,
    more: (await box(page.getByRole('button', { name: 'ตัวเลือกเพิ่ม' }))).y,
    join: (await box(page.getByRole('button', { name: 'เข้าร่วม', exact: true }))).y,
    create: (await box(page.getByRole('button', { name: 'สร้างเกมใหม่', exact: true }))).y,
    resume: (await box(page.getByRole('region', { name: 'เล่นต่อ' }))).y,
    admin: (await box(page.getByRole('link', { name: 'ผู้ดูแลระบบ' }))).y,
  };
  expect(art.y).toBeLessThanOrEqual(ys.h1);
  const order = Object.values(ys);
  expect(order).toEqual([...order].sort((a, b) => a - b));
  expect(new Set(order).size).toBe(order.length);

  const scroll = await sideScroll(page);
  expect(scroll.sw).toBeLessThanOrEqual(scroll.iw);
  const buttons = await page.locator('[data-design=page] button:visible, [data-design=page] a:visible').all();
  expect(buttons.length).toBeGreaterThanOrEqual(5); // more options, join, create, see all, admin (+ the rows once they can be opened)
  for (const b of buttons) {
    const bb = await box(b);
    expect(bb.height, (await b.innerText()).trim()).toBeGreaterThanOrEqual(44);
  }
  await page.screenshot({ path: join(OUT, 'home-390.png'), fullPage: true });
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

test('ISK-207_real: the longest names, a server that is down, a double click on เข้าร่วม', async ({ page }) => {
  mkdirSync(OUT, { recursive: true });
  const longName = 'ตำนานหุบเขาเถ้าถ่านแห่งราตรีอำพันที่ไม่มีวันสิ้นสุด';
  const measure: Record<string, unknown> = {};
  for (const [label, vp, shot] of [['1366x768', wide, 'real-home-1366x768.png'], ['390x844', phone, 'real-home-390.png']] as const) {
    await openApp(page, 'home-long', vp, '[data-design=home-continue] li');
    await expect(page.locator('[data-design=home-continue] .home__chip')).toHaveCount(2);
    const m: Record<string, unknown> = {};
    await page.getByLabel('ชื่อที่เพื่อนจะเห็น').fill('อัศวินผู้พเนจรแห่งทุ่งหญ้าเงิน');

    // (a) no sideways scroll
    const scroll = await sideScroll(page);
    expect(scroll.sw).toBeLessThanOrEqual(scroll.iw);
    m.scroll = scroll;

    // (b) every row: the long name is cut with …, the full name is the title, the status chip stays in the row
    const rows = await page.locator('[data-design=home-continue] li').all();
    expect(rows).toHaveLength(2);
    const rowBoxes: unknown[] = [];
    for (const row of rows) {
      const rb = await box(row);
      const title = row.locator('strong');
      expect(await title.getAttribute('title')).toBe(longName);
      expect(await title.evaluate((el) => getComputedStyle(el).textOverflow)).toBe('ellipsis');
      expect(await title.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
      expect(insideBox(await box(title), rb)).toBe(true);
      expect(insideBox(await box(row.locator('.home__chip')), rb)).toBe(true);
      rowBoxes.push(rb);
    }
    m.rows = rowBoxes;

    // (c) [เข้าร่วม] and [สร้างเกมใหม่]: in the viewport after scrolling to them, nothing on top
    const covered: Record<string, unknown> = {};
    for (const name of ['เข้าร่วม', 'สร้างเกมใหม่']) {
      const b = page.getByRole('button', { name, exact: true });
      await b.evaluate((el) => el.scrollIntoView({ block: 'center' }));
      const bb = await box(b);
      expect(inViewport(bb, vp.width, vp.height), name).toBe(true);
      expect(await notCovered(b), name).toBe(true);
      covered[name] = bb;
    }
    m.buttons = covered;

    // (d) the title is not cut off at the top
    await page.evaluate(() => window.scrollTo(0, 0));
    const h1 = await box(page.locator('[data-design=home-hero] h1'));
    expect(h1.y).toBeGreaterThanOrEqual(0);
    m.h1 = h1;
    await page.screenshot({ path: join(OUT, shot) });
    measure[label] = m;
  }

  // the server is down: after [เข้าร่วม] the message and [ลองใหม่] are in the first screen, nothing scrolled
  await page.setViewportSize(phone);
  await page.goto('/?scenario=home-server-down');
  const form = page.getByRole('form', { name: 'เข้าร่วมห้อง' });
  await form.waitFor();
  await ready(page);
  await form.getByLabel('โค้ดเกม').fill('7K2Q');
  await form.getByLabel('ชื่อที่เพื่อนจะเห็น').fill('ไค');
  await form.getByLabel('ชื่อที่เพื่อนจะเห็น').press('Enter');
  const joinError = form.getByRole('alert').filter({ hasText: /ต่อ.*ไม่ได้|ติดต่อ/ });
  await expect(joinError.first()).toBeVisible();
  const retry = form.getByRole('button', { name: 'ลองใหม่' });
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  const down: Record<string, Box> = { retry: await box(retry) };
  expect(inViewport(down.retry!, phone.width, phone.height)).toBe(true);
  for (const [i, alert] of (await form.getByRole('alert').all()).entries()) {
    const ab = await box(alert);
    expect(inViewport(ab, phone.width, phone.height), `alert ${i}`).toBe(true);
    down[`alert${i}`] = ab;
  }
  measure.serverDown = down;

  // guest: a double click on [เข้าร่วม] sends one POST /api/join, the button is off while it waits
  await page.setViewportSize(wide);
  await page.goto('/?scenario=guest');
  const guest = page.getByRole('form', { name: 'เข้าร่วมห้อง' });
  await guest.waitFor();
  await wrapFetch(page);
  await guest.getByLabel('โค้ดเกม').fill('7K2Q');
  await guest.getByLabel('ชื่อที่เพื่อนจะเห็น').fill('ไค');
  await guest.getByRole('button', { name: 'เข้าร่วม', exact: true }).dblclick();
  await expect(guest.locator('button[type=submit]')).toBeDisabled();
  await expect.poll(() => callsTo(page, 'POST', '/api/join')).toBe(1);
  await page.waitForTimeout(800);
  expect(await callsTo(page, 'POST', '/api/join')).toBe(1);
  measure.doubleClickJoin = await callsTo(page, 'POST', '/api/join');
  writeFileSync(join(OUT, 'real-home-measure.json'), `${JSON.stringify(measure, null, 2)}\n`);
});
