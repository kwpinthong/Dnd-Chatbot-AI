// ISK-214: character step 1 (UI-E5). C5 / C6 compare the board with the app at 1366; C7 is a spec check of the phone page (the board of the
// phone page is gone, Q-823 = A); C13 is the real-use run (longest values, nothing covered, the way out stays reachable).
import { expect, test, type Locator, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { compareRegion, evidenceDir, type Rect } from './compare.ts';

const desktop = { width: 1366, height: 900 };
const wide = { width: 1366, height: 768 };
const phone = { width: 390, height: 844 };
const OUT = evidenceDir('ISK-214');
const BOARD = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'docs', 'design', 'ui-v1', 'html', 'UI-E5.html');
const FRAME = '/dev/gallery?screen=character&scenario=design-e5&bare=1';
const BLANK = '/dev/gallery?screen=character&scenario=no-character&bare=1';
const LOOT_FRAME = '/dev/gallery?screen=character&scenario=design-e6&bare=1';

type Box = { x: number; y: number; width: number; height: number };
const box = async (l: Locator): Promise<Box> => {
  const b = await l.boundingBox();
  if (!b) throw new Error('no box');
  return b;
};
const insideBox = (inner: Box, outer: Box) => inner.x >= outer.x - 0.5 && inner.y >= outer.y - 0.5 && inner.x + inner.width <= outer.x + outer.width + 0.5 && inner.y + inner.height <= outer.y + outer.height + 0.5;
const inViewport = (b: Box, vw: number, vh: number) => b.x >= 0 && b.y >= 0 && b.x + b.width <= vw && b.y + b.height <= vh;
/** 'not covered' = the element contains what is on top at the centre of its box. */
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
  await page.locator('[data-design=char-main]').waitFor();
  await page.getByRole('radio').first().waitFor();
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map((i) => (i.complete ? undefined : new Promise((ok) => { i.onload = i.onerror = ok; }))));
  });
}

test('ISK-214_C5_avatars_1366: the avatar panel matches the board; the looks panel has the board x and width', async ({ page }) => {
  mkdirSync(OUT, { recursive: true });
  // the board draws avatar-01 / 02 / 05 / 10 from the old picture set and the app from v2 (ring-art.ts, ISK-136): those four tiles differ in art, not in layout
  await page.setViewportSize(desktop);
  await page.goto(pathToFileURL(BOARD).href);
  const masks: Rect[] = await page.evaluate(() => {
    const panel = document.querySelector('main > section > div.panel:nth-of-type(1)')!.getBoundingClientRect();
    const radios = [...document.querySelectorAll('main > section > div.panel:nth-of-type(1) [role=radio]')];
    return [0, 1, 4, 9].map((i) => {
      const b = radios[i]!.getBoundingClientRect();
      return { x: Math.floor(b.left - panel.left) - 6, y: Math.floor(b.top - panel.top) - 6, w: Math.ceil(b.width) + 12, h: Math.ceil(b.height) + 12 };
    });
  });
  const board = { file: 'UI-E5.html', viewport: desktop, selector: 'main > section > div.panel:nth-of-type(1)' };
  const app = { screen: 'character', scenario: 'design-e5', viewport: desktop, selector: '[data-design=char-avatars]' } as const;
  const r = await compareRegion({ id: 'ISK-214', name: 'char1-avatars-1366', design: board, app, masks });
  expect(r.diffPct).toBeLessThanOrEqual(2);

  // the looks panel is taller than the board's (separate hair colour / style / build rows): only x and width are compared
  await page.setViewportSize(desktop);
  await page.goto(pathToFileURL(BOARD).href);
  const want = await box(page.locator('main > section > div.panel:nth-of-type(2)'));
  await openFrame(page, FRAME, desktop);
  const got = await box(page.locator('[data-design=char-looks]'));
  writeFileSync(join(OUT, 'char1-looks-box.json'), `${JSON.stringify({ board: want, app: got }, null, 2)}\n`);
  expect(Math.abs(got.x - want.x)).toBeLessThanOrEqual(2);
  expect(Math.abs(got.width - want.width)).toBeLessThanOrEqual(2);
});

test('ISK-214_C6_aside_1366: the preview card matches the board (the big picture and the sentence are masked)', async ({ page }) => {
  await page.setViewportSize(desktop);
  await page.goto(pathToFileURL(BOARD).href);
  // the board's picture and its sentence, as boxes relative to the aside's corner
  const masks: Rect[] = await page.evaluate(() => {
    const origin = document.querySelector('main > aside')!.getBoundingClientRect();
    const out: { x: number; y: number; w: number; h: number }[] = [];
    for (const el of [document.querySelector('main > aside img')!, document.querySelector('main > aside p')!]) {
      const b = el.getBoundingClientRect();
      out.push({ x: Math.floor(b.left - origin.left) - 3, y: Math.floor(b.top - origin.top) - 3, w: Math.ceil(b.width) + 6, h: Math.ceil(b.height) + 6 });
    }
    return out;
  });
  // the board's aside is stretched by its grid row (the form column is taller than the card): both sides are cut at the bottom of the card
  const height = await page.evaluate(() => Math.ceil(document.querySelector('main > aside .frame')!.getBoundingClientRect().bottom - document.querySelector('main > aside')!.getBoundingClientRect().top));
  const clip = { x: 0, y: 0, w: 380, h: height };
  const board = { file: 'UI-E5.html', viewport: desktop, selector: 'main > aside', clip };
  const app = { screen: 'character', scenario: 'design-e5', viewport: desktop, selector: '[data-design=char-aside]', clip } as const;
  const r = await compareRegion({ id: 'ISK-214', name: 'char1-aside-1366', design: board, app, masks });
  expect(r.diffPct).toBeLessThanOrEqual(2);
});

test('ISK-214_C7_phone_spec: h1 by the tokens, the order of the page, the next button stuck to the bottom, no sideways scroll', async ({ page }) => {
  mkdirSync(OUT, { recursive: true });
  // the sibling phone page (step 2) sets the size a phone title has
  await page.setViewportSize(phone);
  await page.goto(LOOT_FRAME);
  await page.locator('[data-design=loot-main]').waitFor();
  const sibling = await page.locator('[data-design=loot-main] h1').evaluate((el) => {
    const s = getComputedStyle(el);
    return { fontSize: s.fontSize, fontFamily: s.fontFamily, color: s.color };
  });

  await openFrame(page, FRAME, phone);
  const h1 = page.locator('[data-design=char-main] h1');
  const style = await h1.evaluate((el) => {
    const s = getComputedStyle(el);
    const probe = document.createElement('span');
    probe.style.color = 'var(--text)';
    document.body.append(probe);
    const text = getComputedStyle(probe).color;
    probe.remove();
    return { fontSize: s.fontSize, fontFamily: s.fontFamily, color: s.color, token: text, tokenDisplay: getComputedStyle(document.documentElement).getPropertyValue('--font-display').trim() };
  });
  expect(style.color).toBe(style.token);
  expect(style.fontFamily).toMatch(/Georgia/);
  expect(style.fontFamily).toMatch(/Trirong/);
  expect(style.fontSize).toBe(sibling.fontSize);
  expect(style.fontSize).toBe('28px');

  // the order, top to bottom
  const top = async (l: Locator) => (await box(l)).y;
  const stepper = await top(page.getByRole('navigation', { name: 'ขั้นตอนสร้างตัวละคร' }));
  const heading = await top(h1);
  const me = await top(page.getByRole('region', { name: 'ตัวตน' }));
  const avatars = await top(page.getByRole('region', { name: 'เลือกหน้าตา' }));
  const looks = await top(page.getByRole('region', { name: 'ลักษณะ' }));
  const edit = await top(page.getByRole('button', { name: 'แก้ลักษณะ' }));
  expect([stepper, heading, me, avatars, looks, edit]).toEqual([...[stepper, heading, me, avatars, looks, edit]].sort((a, b) => a - b));
  expect(new Set([stepper, heading, me, avatars, looks, edit]).size).toBe(6);
  expect(await page.getByText('ขั้นที่ 1 / 3').count()).toBe(1);

  // 12 avatars as 4 columns x 3 rows
  const radios = await page.getByRole('region', { name: 'เลือกหน้าตา' }).getByRole('radio').all();
  expect(radios).toHaveLength(12);
  const xs = new Set<number>();
  const ys = new Set<number>();
  for (const r of radios) {
    const b = await box(r);
    xs.add(Math.round(b.x));
    ys.add(Math.round(b.y));
  }
  expect([xs.size, ys.size]).toEqual([4, 3]);

  // the looks card holds the summary chips and [แก้ลักษณะ], not the rows
  expect(await page.getByRole('region', { name: 'ลักษณะ' }).getByRole('list', { name: 'ลักษณะที่เลือกไว้' }).locator('li').count()).toBe(8);
  expect(await page.getByRole('group', { name: 'ทรงผม' }).count()).toBe(0);

  // the next button: stuck to the bottom of the screen at the top of the page and at the bottom, >= 44 px, never under the screen edge
  const next = page.getByRole('button', { name: 'ถัดไป: ของติดตัว' });
  const atTop = await box(next);
  expect(atTop.height).toBeGreaterThanOrEqual(44);
  expect(atTop.y + atTop.height).toBeLessThanOrEqual(phone.height);
  expect(atTop.y + atTop.height).toBeGreaterThanOrEqual(phone.height - 24);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const atBottom = await box(next);
  expect(atBottom.y + atBottom.height).toBeLessThanOrEqual(phone.height);
  expect(await notCovered(next)).toBe(true);
  const lookCard = await box(page.locator('[data-design=char-looks]'));
  expect(lookCard.y + lookCard.height).toBeLessThanOrEqual(atBottom.y + 0.5);
  const s = await sideScroll(page);
  expect(s.sw).toBeLessThanOrEqual(s.iw);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: join(OUT, 'char1-390.png'), fullPage: true });
  writeFileSync(join(OUT, 'char1-h1-390.json'), `${JSON.stringify({ h1: style, sibling, order: { stepper, heading, me, avatars, looks, edit }, next: { atTop, atBottom } }, null, 2)}\n`);
});

const NAME = 'อัศวินผู้พเนจรแห่งทุ่งหญ้าเงิน'.repeat(2).slice(0, 40);
const PERSONALITY = 'ช่างสังเกต พูดน้อย จำหน้าคนแม่น ไม่ไว้ใจใครง่าย '.repeat(8).slice(0, 200);
const EXTRA = 'ถือย่ามผ้าใบเก่าสีเทาที่มีรอยปะสามจุดและพวงกุญแจเล็ก '.repeat(3).slice(0, 80);

test('ISK-214_real: the longest name, personality and extra; nothing covers the picture, the missing line or the buttons; the way out stays', async ({ page }) => {
  mkdirSync(OUT, { recursive: true });
  const measure: Record<string, unknown> = {};
  expect([...NAME]).toHaveLength(40);
  expect([...PERSONALITY]).toHaveLength(200);
  expect([...EXTRA]).toHaveLength(80);

  for (const [label, vp, shot] of [['1366x768', wide, 'real-char1-1366x768.png'], ['390', phone, 'real-char1-390.png']] as const) {
    const phoneSize = vp.width < 768;
    const m: Record<string, unknown> = {};
    // a blank page: every chip but the feature, so the missing line shows
    await openFrame(page, BLANK, vp);
    await page.getByLabel('ชื่อจริง', { exact: true }).fill(NAME);
    await page.getByLabel('บุคลิก', { exact: true }).fill(PERSONALITY);
    await page.getByLabel('รายละเอียดเพิ่มเติม', { exact: true }).fill(EXTRA);
    if (phoneSize) await page.getByRole('button', { name: 'แก้ลักษณะ' }).click();
    // the first chip of each row but the feature (in the sheet on a phone)
    for (const word of ['เพศ', 'อายุ', 'สีผม', 'ทรงผม', 'ดวงตา', 'รูปร่าง', 'ชุด']) await page.getByRole('group', { name: word, exact: true }).getByRole('button').first().click();
    if (phoneSize) {
      // (จ) the sheet: inside the screen, the close button too, and the feature row can be reached by scrolling
      const dialog = page.getByRole('dialog', { name: 'แก้ลักษณะ' });
      const db = await box(dialog);
      expect(inViewport(db, vp.width, vp.height)).toBe(true);
      const close = dialog.getByRole('button', { name: 'ปิด', exact: true });
      expect(inViewport(await box(close), vp.width, vp.height)).toBe(true);
      const feature = dialog.getByRole('group', { name: 'จุดเด่น' });
      await feature.scrollIntoViewIfNeeded();
      const fb = await box(feature);
      expect(insideBox(fb, db)).toBe(true);
      expect(inViewport(fb, vp.width, vp.height)).toBe(true);
      m.sheet = { dialog: db, close: await box(close), feature: fb };
      await page.screenshot({ path: join(OUT, 'real-char1-sheet-390.png') });
      await close.click();
    }
    // (ก) no sideways scroll
    const scroll = await sideScroll(page);
    expect(scroll.sw).toBeLessThanOrEqual(scroll.iw);
    m.scroll = scroll;
    // the missing line is there (the trigger really happened)
    const need = page.getByText('ยังไม่ได้เลือกจุดเด่น');
    await expect(need).toBeVisible();
    if (phoneSize) {
      // (ง) at the bottom the looks card ends above the stuck button and the line is not covered
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      const next = page.getByRole('button', { name: 'ถัดไป: ของติดตัว' });
      const card = await box(page.locator('[data-design=char-looks]'));
      const nb = await box(next);
      expect(card.y + card.height).toBeLessThanOrEqual(nb.y + 0.5);
      expect(await notCovered(need)).toBe(true);
      expect(await notCovered(next)).toBe(true);
      m.bottom = { card, next: nb, need: await box(need) };
    }
    // the button that cannot be pressed yet looks like the app's real disabled gold button, not like the enabled one
    const look = await page.getByRole('button', { name: 'ถัดไป: ของติดตัว' }).evaluate((el) => {
      const read = (b: Element) => {
        const s = getComputedStyle(b);
        return { background: s.backgroundColor, opacity: s.opacity, cursor: s.cursor };
      };
      const clone = (disabled: boolean) => {
        const b = el.cloneNode(true) as HTMLButtonElement;
        b.removeAttribute('aria-disabled');
        b.disabled = disabled;
        el.parentElement!.append(b);
        const out = read(b);
        b.remove();
        return out;
      };
      return { aria: read(el), real: clone(true), enabled: clone(false), ariaAttr: el.getAttribute('aria-disabled'), native: (el as HTMLButtonElement).disabled };
    });
    expect(look.ariaAttr).toBe('true');
    expect(look.native).toBe(false);
    expect(look.aria).toEqual(look.real);
    expect(look.aria.opacity).not.toBe(look.enabled.opacity);
    expect(look.aria.cursor).toBe('not-allowed');
    m.disabledLook = look;
    if (!phoneSize) {
      // (ฉ) the next button of the aside is reachable in the screen
      const next = page.getByRole('button', { name: 'ถัดไป: ของติดตัว' });
      await next.scrollIntoViewIfNeeded();
      const nb = await box(next);
      expect(inViewport(nb, vp.width, vp.height)).toBe(true);
      expect(await notCovered(next)).toBe(true);
      m.next = nb;
    }
    await page.screenshot({ path: join(OUT, shot), fullPage: true });

    // the card with a picked avatar and the long values: the name and the sentence stay inside the card, the pictures are not covered
    await openFrame(page, FRAME, vp);
    await page.getByLabel('ชื่อจริง', { exact: true }).fill(NAME);
    await page.getByLabel('บุคลิก', { exact: true }).fill(PERSONALITY);
    await page.getByLabel('รายละเอียดเพิ่มเติม', { exact: true }).fill(EXTRA);
    const aside = page.locator('[data-design=char-aside]');
    const selected = page.locator('[role=radio][aria-checked=true]');
    await selected.scrollIntoViewIfNeeded();
    expect(await notCovered(selected)).toBe(true);
    expect(await selected.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return !!hit && el.contains(hit);
    })).toBe(true);
    if (!phoneSize) {
      const frame = await box(aside.locator('.char-aside__frame'));
      const nameBox = await box(aside.getByRole('heading'));
      const textBox = await box(page.getByTestId('char-description'));
      expect(insideBox(nameBox, frame)).toBe(true);
      expect(insideBox(textBox, frame)).toBe(true);
      expect(await aside.getByTestId('char-description').textContent()).toContain(EXTRA.slice(0, 20));
      const art = aside.getByRole('img');
      await art.scrollIntoViewIfNeeded();
      expect(await notCovered(art)).toBe(true);
      m.card = { frame, name: nameBox, text: textBox, art: await box(art) };
    } else {
      expect(await aside.locator('.char-aside__preview').isHidden()).toBe(true);
    }
    expect((await sideScroll(page)).sw).toBeLessThanOrEqual((await sideScroll(page)).iw);
    measure[label] = m;
  }

  // the way out: the full app, [ตัวละครของฉัน] opens the page and the banner's [ออกจากห้อง] stays in the screen and uncovered
  for (const vp of [wide, phone]) {
    await page.setViewportSize(vp);
    await page.goto('/?scenario=no-character');
    await page.getByRole('button', { name: 'ตัวละครของฉัน' }).click();
    await page.getByLabel('ชื่อจริง', { exact: true }).waitFor();
    const leave = page.getByRole('banner').getByRole('button', { name: 'ออกจากห้อง' });
    const lb = await box(leave);
    expect(inViewport(lb, vp.width, vp.height)).toBe(true);
    expect(await notCovered(leave)).toBe(true);
    measure[`leave${vp.width}`] = lb;
  }
  writeFileSync(join(OUT, 'real-char1-measure.json'), `${JSON.stringify(measure, null, 2)}\n`);
});
