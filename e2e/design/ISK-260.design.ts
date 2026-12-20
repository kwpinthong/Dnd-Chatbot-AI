// ISK-260: the always-visible [ออกจากห้อง] in the app header + the line on the home page after leaving (no board: the secondary button of the bar).
// Runs the full app on the mock layer (VITE_MOCK=1, /?scenario=<id>), not the gallery.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const OUT = join(process.cwd(), 'docs', 'evidence', 'shots', 'ISK-260');
const LEFT = 'ออกจากห้องแล้ว ที่นั่งยังอยู่ กลับมาได้จากเกมของฉัน';
const LONG_NAME = 'อัศวินผู้พเนจรแห่งทุ่งหญ้าเงิน';
const desktop = { width: 1366, height: 900 };
const wide = { width: 1366, height: 768 };
const phone = { width: 390, height: 844 };

type Box = { x: number; y: number; width: number; height: number };
const box = async (l: Locator): Promise<Box> => {
  const b = await l.boundingBox();
  if (!b) throw new Error('no box');
  return b;
};
const inside = (b: Box, vw: number, vh: number) => b.x >= 0 && b.y >= 0 && b.x + b.width <= vw && b.y + b.height <= vh;
/** 'not covered' = the element contains what is on top at the centre of its box. */
const notCovered = (l: Locator) =>
  l.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return !!top && el.contains(top);
  });
const noSideScroll = (page: Page) => page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));

async function open(page: Page, scenario: string, viewport: { width: number; height: number }) {
  await page.setViewportSize(viewport);
  await page.goto(`/?scenario=${scenario}`);
  const banner = page.getByRole('banner');
  await banner.getByRole('button', { name: 'ออกจากห้อง' }).waitFor({ timeout: 30_000 });
  return banner;
}

test('ISK-260_C9_header_shots_and_measure', async ({ page }) => {
  mkdirSync(OUT, { recursive: true });
  const measure: Record<string, unknown> = {};

  const banner1 = await open(page, 'lobby', desktop);
  const leave1 = banner1.getByRole('button', { name: 'ออกจากห้อง' });
  const chip1 = banner1.getByRole('button', { name: 'นก' });
  const l1 = await box(leave1);
  const c1 = await box(chip1);
  expect(l1.x + l1.width).toBeLessThanOrEqual(c1.x); // the door is left of the name chip
  expect(await leave1.innerText()).toContain('ออกจากห้อง');
  await banner1.screenshot({ path: join(OUT, 'header-1366.png') });
  await page.screenshot({ path: join(OUT, 'page-1366.png') });
  measure['1366'] = { leave: l1, chip: c1, banner: await box(banner1), scroll: await noSideScroll(page) };
  await leave1.click();
  await expect(page.getByRole('status').filter({ hasText: 'ออกจากห้องแล้ว' })).toContainText(LEFT);
  await page.screenshot({ path: join(OUT, 'home-left-1366.png') });

  const banner2 = await open(page, 'lobby', phone);
  const leave2 = banner2.getByRole('button', { name: 'ออกจากห้อง' });
  const chip2 = banner2.getByRole('button', { name: 'นก' });
  const l2 = await box(leave2);
  const c2 = await box(chip2);
  expect(l2.width).toBeGreaterThanOrEqual(44);
  expect(l2.height).toBeGreaterThanOrEqual(44);
  expect(l2.x + l2.width).toBeLessThanOrEqual(c2.x);
  expect((await leave2.innerText()).trim()).toBe('');
  const s2 = await noSideScroll(page);
  expect(s2.sw).toBeLessThanOrEqual(s2.iw);
  const b2 = await box(banner2);
  await page.screenshot({ path: join(OUT, 'header-390.png'), clip: { x: 0, y: 0, width: phone.width, height: Math.ceil(b2.y + b2.height) + 8 } });
  measure['390'] = { leave: l2, chip: c2, banner: b2, scroll: s2 };

  await leave2.click();
  const line = page.getByRole('status').filter({ hasText: 'ออกจากห้องแล้ว' });
  await expect(line).toContainText(LEFT);
  const joinFrame = page.locator('.pregame').first();
  await joinFrame.waitFor();
  const lineBox = await box(line);
  const joinBox = await box(joinFrame);
  expect(lineBox.y + lineBox.height).toBeLessThanOrEqual(joinBox.y); // the line is above the join frame
  await page.screenshot({ path: join(OUT, 'home-left-390.png') });
  measure['left390'] = { line: lineBox, join: joinBox, scroll: await noSideScroll(page) };

  writeFileSync(join(OUT, 'header-measure.json'), `${JSON.stringify(measure, null, 2)}\n`);
});

test('ISK-260_real_long_name_header', async ({ page }) => {
  mkdirSync(OUT, { recursive: true });
  const measure: Record<string, unknown> = {};
  for (const [vp, shot, key] of [[wide, 'real-header-1366x768.png', '1366x768'], [phone, 'real-header-390.png', '390']] as const) {
    const base = await open(page, 'lobby', vp);
    const baseH = (await box(base)).height;
    const banner = await open(page, 'lobby-long-name', vp);
    const long = banner.getByRole('button', { name: LONG_NAME });
    // (a) same height as the short name (the long name is cut with …, one line)
    const h = (await box(banner)).height;
    expect(Math.abs(h - baseH)).toBeLessThanOrEqual(1);
    // (b) the leave button and the name chip: in the viewport, side by side, nothing on top of them
    const leave = banner.getByRole('button', { name: 'ออกจากห้อง' });
    const lb = await box(leave);
    const cb = await box(long);
    expect(inside(lb, vp.width, vp.height)).toBe(true);
    expect(inside(cb, vp.width, vp.height)).toBe(true);
    expect(lb.x + lb.width <= cb.x || cb.x + cb.width <= lb.x).toBe(true);
    expect(await notCovered(leave)).toBe(true);
    expect(await notCovered(long)).toBe(true);
    // (c) no sideways scroll
    const sc = await noSideScroll(page);
    expect(sc.sw).toBeLessThanOrEqual(sc.iw);
    await page.screenshot({ path: join(OUT, shot) });
    measure[key] = { baseBannerHeight: baseH, bannerHeight: h, leave: lb, chip: cb, scroll: sc };
    // (d) after leaving at 390: the line and its link are inside the viewport at scrollTop 0
    if (vp === phone) {
      await leave.click();
      const line = page.getByRole('status').filter({ hasText: 'ออกจากห้องแล้ว' });
      await expect(line).toBeVisible();
      const link = line.getByRole('button', { name: 'ดูในเกมของฉัน' });
      expect(await page.evaluate(() => window.scrollY)).toBe(0);
      const ln = await box(line);
      const kn = await box(link);
      expect(inside(ln, vp.width, vp.height)).toBe(true);
      expect(inside(kn, vp.width, vp.height)).toBe(true);
      expect(await notCovered(line)).toBe(true);
      expect(await notCovered(link)).toBe(true);
      (measure[key] as Record<string, unknown>).left = { line: ln, link: kn };
    }
  }
  writeFileSync(join(OUT, 'real-header-measure.json'), `${JSON.stringify(measure, null, 2)}\n`);
});
