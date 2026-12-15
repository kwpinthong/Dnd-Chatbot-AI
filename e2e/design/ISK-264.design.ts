// ISK-264: the origin card never grows past the screen: head pinned on top, 'เริ่มเล่น' pinned at the bottom,
// the middle (origin-body) scrolls. No board: the look stays, only the height and the scrolling change.
import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { evidenceDir } from './compare.ts';

const URL = (scenario: string) => `/dev/gallery?screen=origin-card&scenario=${scenario}&bare=1`;
const TITLE = '.origin-card__title';
// ISK-217: the start button says the day it starts on (the mock timeline of origin-long: day 1); the title is the start's own name
const START = 'เริ่มวันที่ 1';
const CONDUCT = 'ความประพฤติตอนนี้';
const SPAWN = 'ลูกมือล้างจานประจำร้าน';

type Size = { width: number; height: number };

/** Opens the card with animation off (origin-arrive moves the card 12px) and checks the veil is the viewport first. */
async function open(page: Page, scenario: string, size: Size) {
  await page.setViewportSize(size);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(URL(scenario));
  await page.locator('[data-design=screen]').waitFor();
  await page.locator('[data-design=origin-card]').waitFor();
  await page.locator('.origin-card__story').waitFor({ state: 'attached' });
  await page.locator('.origin-have__facts').waitFor({ state: 'attached' });
  await page.getByRole('button', { name: /^เริ่ม(วันที่ \d+|เล่น)$/ }).waitFor();
  const veil = await page.locator('.origin-veil').boundingBox();
  expect(veil, 'veil bbox').not.toBeNull();
  expect(veil!.x, 'veil x').toBeCloseTo(0, 0);
  expect(veil!.y, 'veil y').toBeCloseTo(0, 0);
  expect(veil!.width, 'veil w').toBeCloseTo(size.width, 0);
  expect(veil!.height, 'veil h').toBeCloseTo(size.height, 0);
}

const bb = async (page: Page, selector: string) => {
  const b = await page.locator(selector).first().boundingBox();
  expect(b, selector).not.toBeNull();
  return b!;
};
const startButton = (page: Page) => page.getByRole('button', { name: START, exact: true });

async function shot(page: Page, name: string) {
  mkdirSync(evidenceDir('ISK-264'), { recursive: true });
  await page.screenshot({ path: `${evidenceDir('ISK-264')}/${name}.png` });
}

async function longCardInsideScreen(page: Page, size: Size, name: string) {
  await open(page, 'origin-long', size);
  const card = await bb(page, '[data-design=origin-card]');
  expect(card.y, 'card top').toBeGreaterThanOrEqual(0);
  expect(card.y + card.height, 'card bottom').toBeLessThanOrEqual(size.height);
  const title = await bb(page, TITLE);
  expect(title.y, 'title top').toBeGreaterThanOrEqual(0);
  expect(title.y + title.height, 'title bottom').toBeLessThanOrEqual(size.height);
  expect(await page.locator(TITLE).textContent(), 'the title is the start name, not the generic one').toBe(SPAWN);
  const have = await bb(page, '[data-design=origin-have]');
  expect(have.y, 'panel top').toBeGreaterThanOrEqual(0);
  expect(have.y + have.height, 'panel bottom').toBeLessThanOrEqual(size.height);
  const btn = await startButton(page).boundingBox();
  expect(btn, 'start button').not.toBeNull();
  expect(btn!.height, 'start button height').toBeGreaterThanOrEqual(44);
  expect(btn!.y, 'start button top').toBeGreaterThanOrEqual(0);
  expect(btn!.y + btn!.height, 'start button bottom').toBeLessThanOrEqual(size.height);
  const body = await page.locator('[data-design=origin-body]').evaluate((el) => ({ sh: el.scrollHeight, ch: el.clientHeight }));
  expect(body.sh, 'origin-body scrollHeight > clientHeight').toBeGreaterThan(body.ch);
  await shot(page, name);
}

test('ISK-264_C1_long_card_fits_1366x900', async ({ page }) => {
  await longCardInsideScreen(page, { width: 1366, height: 900 }, 'origin-long-1366x900');
});

test('ISK-264_C2_long_card_fits_1366x768', async ({ page }) => {
  await longCardInsideScreen(page, { width: 1366, height: 768 }, 'origin-long-1366x768');
});

test('ISK-264_C3_long_card_fits_390x844', async ({ page }) => {
  const size = { width: 390, height: 844 };
  await open(page, 'origin-long', size);
  const card = await bb(page, '[data-design=origin-card]');
  // ISK-217: the card is as wide as the screen less the page gutters, with the panel under it in the ONE scroller (the veil);
  // the page itself (document) does not scroll, the top is where the scroller starts (scrollTop 0) and the body has no scroll of its own
  expect(card.x, 'card x').toBeGreaterThanOrEqual(0);
  expect(card.x + card.width, 'card right').toBeLessThanOrEqual(390);
  expect(card.width, 'card width').toBeGreaterThanOrEqual(390 - 33);
  expect(card.y, 'card top').toBeGreaterThanOrEqual(0);
  const scroll = await page.evaluate(() => {
    const v = document.querySelector('.origin-veil')!;
    const b = document.querySelector('[data-design=origin-body]')!;
    return { vs: v.scrollHeight, vc: v.clientHeight, vt: v.scrollTop, ds: document.documentElement.scrollHeight, wh: window.innerHeight, bs: b.scrollHeight, bc: b.clientHeight };
  });
  expect(scroll.vs, 'veil scrolls (the card and the panel are taller than the screen)').toBeGreaterThan(scroll.vc);
  expect(scroll.vt, 'veil starts at the top').toBe(0);
  expect(scroll.ds, 'document does not scroll').toBeLessThanOrEqual(scroll.wh);
  expect(scroll.bs, 'body has no scroll of its own on a phone').toBe(scroll.bc);
  expect(await page.locator(TITLE).textContent(), 'the title is the start name').toBe(SPAWN);
  const title = await bb(page, TITLE);
  expect(title.y, 'title top').toBeGreaterThanOrEqual(0);
  expect(title.y + title.height, 'title bottom').toBeLessThanOrEqual(size.height);
  const btn = await bb(page, '.origin-card__actions .btn');
  expect(btn.height, 'start button height').toBeGreaterThanOrEqual(44);
  expect(btn.y + btn.height, 'start button bottom').toBeLessThanOrEqual(size.height);
  const actions = await bb(page, '.origin-card__actions');
  expect(btn.width, 'start button fills the actions row').toBeCloseTo(actions.width, 0);
  await shot(page, 'origin-long-390x844');
  const content = await page.locator('[data-design=origin-card]').evaluate((el) => {
    const s = getComputedStyle(el);
    return el.getBoundingClientRect().width - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight) - parseFloat(s.borderLeftWidth) - parseFloat(s.borderRightWidth);
  });
  expect(btn.width, 'start button spans the card content width').toBeCloseTo(content, 0);
});

test('ISK-264_C4_body_scrolls_ends_on_conduct', async ({ page }) => {
  await open(page, 'origin-long', { width: 1366, height: 768 });
  const headBefore = await bb(page, '.origin-card__head');
  const btnBefore = await bb(page, '.origin-card__actions .btn');
  const body = await bb(page, '[data-design=origin-body]');
  await page.mouse.move(body.x + body.width / 2, body.y + body.height / 2);
  await page.mouse.wheel(0, 5000);
  await expect
    .poll(() => page.locator('[data-design=origin-body]').evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop), { timeout: 5000 })
    .toBeLessThanOrEqual(1);
  // ISK-217: the story is the body now: its last line is in view at the end; the conduct row lives in the panel, inside the screen
  const bodyAfter = await bb(page, '[data-design=origin-body]');
  const lastLine = await bb(page, '.origin-card__story p');
  expect(lastLine.y + lastLine.height, 'story ends inside body').toBeLessThanOrEqual(bodyAfter.y + bodyAfter.height + 0.5);
  const row = await bb(page, `.origin-have__facts div:has-text("${CONDUCT}")`);
  const have = await bb(page, '[data-design=origin-have]');
  expect(row.y, 'conduct row top inside the panel').toBeGreaterThanOrEqual(have.y - 0.5);
  expect(row.y + row.height, 'conduct row bottom inside the panel').toBeLessThanOrEqual(have.y + have.height + 0.5);
  expect(row.y + row.height, 'conduct row inside the screen').toBeLessThanOrEqual(768);
  const headAfter = await bb(page, '.origin-card__head');
  const btnAfter = await bb(page, '.origin-card__actions .btn');
  expect(headAfter.y, 'head y unchanged').toBeCloseTo(headBefore.y, 0);
  expect(btnAfter.y, 'start button y unchanged').toBeCloseTo(btnBefore.y, 0);
  const story = await page.locator('.origin-card__story').evaluate((el) => ({ sh: el.scrollHeight, ch: el.clientHeight }));
  expect(story.sh, 'story box has no scroll of its own').toBe(story.ch);
});

test('ISK-264_C5_focus_on_start_and_keyboard_scroll', async ({ page }) => {
  await open(page, 'origin-long', { width: 1366, height: 768 });
  await expect(startButton(page)).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(page.locator('[data-design=origin-body]')).toBeFocused();
  await page.keyboard.press('End');
  await expect
    .poll(() => page.locator('[data-design=origin-body]').evaluate((el) => Math.abs(el.scrollTop - (el.scrollHeight - el.clientHeight))), { timeout: 5000 })
    .toBeLessThanOrEqual(1);
});

test('ISK-264_C6_short_card_centered', async ({ page }) => {
  const size = { width: 1366, height: 900 };
  await open(page, 'origin-rare', size);
  const card = await bb(page, '[data-design=origin-card]');
  expect(Math.abs(card.y - (size.height - (card.y + card.height))), 'top gap - bottom gap').toBeLessThanOrEqual(2);
  // ISK-217: the card has the panel beside it now: the pair (card + panel) is what sits in the middle
  const have = await bb(page, '[data-design=origin-have]');
  const left = Math.min(card.x, have.x);
  const right = Math.max(card.x + card.width, have.x + have.width);
  expect(Math.abs(left - (size.width - right)), 'left gap - right gap of the card and the panel').toBeLessThanOrEqual(2);
  const body = await page.locator('[data-design=origin-body]').evaluate((el) => ({ sh: el.scrollHeight, ch: el.clientHeight }));
  expect(body.sh, 'origin-body has no scroll').toBe(body.ch);
  await shot(page, 'origin-rare-1366x900');
});
