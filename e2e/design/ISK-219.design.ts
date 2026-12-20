// ISK-219: joining a started game has no board: the shape of the nearest ones (E5 two columns, S1 error box).
// C4 is the shots at 1366 / 390 (two columns / one, no sideways scroll); C6 is the real-use run: the longest game name,
// the box with the join day, [ถัดไป] after scrollIntoView, and the expired seat's error box with its way out (390 x 844).
import { expect, test, type Locator, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { evidenceDir } from './compare.ts';

const desktop = { width: 1366, height: 900 };
const wide = { width: 1366, height: 768 };
const phone = { width: 390, height: 844 };
const OUT = evidenceDir('ISK-219');
const FRAME = (scenario: string) => `/dev/gallery?screen=lobby&scenario=${scenario}&bare=1`;

type Box = { x: number; y: number; width: number; height: number };
const box = async (l: Locator): Promise<Box> => {
  const b = await l.boundingBox();
  if (!b) throw new Error('no box');
  return b;
};
const inViewport = (b: Box, vw: number, vh: number) => b.x >= 0 && b.y >= 0 && b.x + b.width <= vw && b.y + b.height <= vh;
const insideBox = (inner: Box, outer: Box) => inner.x >= outer.x - 0.5 && inner.y >= outer.y - 0.5 && inner.x + inner.width <= outer.x + outer.width + 0.5 && inner.y + inner.height <= outer.y + outer.height + 0.5;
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

/** The late-join frame on its first step (the mock's draft character opens the loot step, so the step bar's first step is pressed). */
async function openFirstStep(page: Page, scenario: string, viewport: { width: number; height: number }) {
  await page.setViewportSize(viewport);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(FRAME(scenario));
  await page.getByRole('navigation', { name: 'ขั้นตอนสร้างตัวละคร' }).waitFor();
  await page.getByRole('button', { name: /ตัวตน/ }).click();
  await page.getByRole('button', { name: 'ถัดไป: ของติดตัว' }).waitFor();
  await page.locator('.late-box').waitFor();
  await ready(page);
}

test('ISK-219_C4_shots: 2 columns at 1366, 1 column at 390, no sideways scroll', async ({ page }) => {
  mkdirSync(OUT, { recursive: true });
  await openFirstStep(page, 'late-join', desktop);
  const main = await box(page.locator('.late-page .page-layout__main'));
  const aside = await box(page.locator('.late-page .page-layout__aside'));
  expect(aside.x).toBeGreaterThanOrEqual(main.x + main.width);
  expect(Math.abs(aside.y - main.y)).toBeLessThanOrEqual(1);
  expect(await page.locator('h1').count()).toBe(1);
  const wideSide = await sideScroll(page);
  expect(wideSide.sw).toBeLessThanOrEqual(wideSide.iw);
  await page.screenshot({ path: join(OUT, 'late-join-1366.png') });

  await openFirstStep(page, 'late-join', phone);
  const m = await box(page.locator('.late-page .page-layout__main'));
  const timeBox = await box(page.locator('.late-box'));
  const form = await box(page.getByRole('region', { name: 'ตัวตน' }));
  expect(timeBox.y + timeBox.height).toBeLessThanOrEqual(form.y);
  expect(m.width).toBeGreaterThanOrEqual(phone.width - 33);
  expect(timeBox.x).toBeGreaterThanOrEqual(m.x - 0.5);
  const phoneSide = await sideScroll(page);
  expect(phoneSide.sw).toBeLessThanOrEqual(phoneSide.iw);
  await page.screenshot({ path: join(OUT, 'late-join-390.png') });
});

test('ISK-219_real: the longest game name, the time box, [ถัดไป], and the expired seat with its way out', async ({ page }) => {
  mkdirSync(OUT, { recursive: true });
  const measure: Record<string, unknown> = {};

  for (const [label, vp, shot] of [['1366x768', wide, 'real-late-join-1366x768.png'], ['390x844', phone, 'real-late-join-390.png']] as const) {
    await openFirstStep(page, 'late-join-long', vp);
    const side = await sideScroll(page);
    expect(side.sw, `${label} sideways`).toBeLessThanOrEqual(side.iw);
    const sub = page.locator('.late-page .page-layout__subtitle');
    await expect(sub).toContainText('ตำนานหุบเขาเถ้าถ่านแห่งราตรีอำพันที่ไม่มีวันสิ้นสุด');
    const column = await box(page.locator('.late-page'));
    const subBox = await box(sub);
    expect(insideBox(subBox, column), `${label} subtitle in the column`).toBe(true);
    expect(await sub.evaluate((el) => el.scrollWidth <= el.clientWidth), `${label} subtitle fits`).toBe(true);

    await page.evaluate(() => window.scrollTo(0, 0));
    const timeBox = await box(page.locator('.late-box'));
    expect(inViewport(timeBox, vp.width, vp.height), `${label} time box in the viewport at scrollTop 0`).toBe(true);
    await expect(page.locator('.late-box')).toHaveText('เข้าร่วมวันที่ 4 · ต้องเกิดภายใน 1 ช่วงเวลา');

    const next = page.getByRole('button', { name: 'ถัดไป: ของติดตัว' });
    await next.scrollIntoViewIfNeeded();
    const nextBox = await box(next);
    expect(inViewport(nextBox, vp.width, vp.height), `${label} next in the viewport`).toBe(true);
    expect(await notCovered(next), `${label} next not covered`).toBe(true);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: join(OUT, shot) });
    measure[label] = { scrollWidth: side.sw, innerWidth: side.iw, column, subtitle: subBox, timeBox, next: nextBox, nextNotCovered: true };
  }

  // the whole app: the seat is given back after 1 s of game time; the S1 box says so, with the way out
  await page.setViewportSize(phone);
  await page.goto('/?scenario=late-join-expired');
  const errorBox = page.locator('.state--error');
  await errorBox.waitFor({ timeout: 15_000 });
  await expect(errorBox).toContainText('หมดเวลาเตรียมตัว กรุณาเข้าร่วมใหม่');
  await ready(page);
  const out = page.getByRole('button', { name: 'ไปเกมของฉัน' });
  const errBox = await box(errorBox);
  const outBox = await box(out);
  expect(inViewport(errBox, phone.width, phone.height), 'the error box in the viewport').toBe(true);
  expect(inViewport(outBox, phone.width, phone.height), 'the way out in the viewport').toBe(true);
  expect(await notCovered(errorBox), 'the error box not covered').toBe(true);
  expect(await notCovered(out), 'the way out not covered').toBe(true);
  const side = await sideScroll(page);
  expect(side.sw).toBeLessThanOrEqual(side.iw);
  await page.screenshot({ path: join(OUT, 'real-late-join-expired-390.png') });
  measure['expired-390x844'] = { errorBox: errBox, wayOut: outBox, notCovered: true, scrollWidth: side.sw, innerWidth: side.iw };
  await out.click();
  await expect(page.getByRole('heading', { name: 'เกมของฉัน' }).first()).toBeVisible();
  measure['expired-way-out-lands'] = 'เกมของฉัน';

  writeFileSync(join(OUT, 'real-late-join-measure.json'), `${JSON.stringify(measure, null, 2)}\n`);
});
