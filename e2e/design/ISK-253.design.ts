// ISK-253: the Play room on a phone (390x844) against mockup UI-M1: header.masthead and main.stage, the same elements as the desktop.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { compareRegion, evidenceDir } from './compare.ts';

const viewport = { width: 390, height: 844 };
const FRAME = '[data-design=mobile-play]';
const mast = (page: Page) => page.locator('[data-design=masthead]');
const stage = (page: Page) => page.locator('[data-design=stage]');

const open = async (page: Page) => {
  await page.setViewportSize(viewport);
  await page.goto('/dev/gallery?screen=play-action&scenario=design-play&bare=1');
  await page.getByText('เชื่อมต่อแล้ว').first().waitFor();
  await mast(page).waitFor();
};

test('ISK-253_C1_masthead_compare', async () => {
  const r = await compareRegion({
    id: 'ISK-253',
    name: 'masthead-390',
    design: { file: 'UI-M1.html', viewport, selector: 'header.masthead' },
    app: { scenario: 'design-play', viewport, selector: '[data-design=masthead]' },
  });
  expect(r.diffPct).toBeLessThanOrEqual(2);
});

test('ISK-253_C2_stage_compare', async () => {
  const r = await compareRegion({
    id: 'ISK-253',
    name: 'stage-390',
    design: { file: 'UI-M1.html', viewport, selector: 'main.stage' },
    // the board shows the first lines of the story (the app opens it scrolled to the newest)
    app: { scenario: 'design-play', viewport, selector: '[data-design=stage]', before: (page) => page.evaluate(() => document.querySelectorAll('[data-design=stage] .chat-scroll').forEach((el) => { el.scrollTop = 0; })) },
  });
  expect(r.diffPct).toBeLessThanOrEqual(2);
});

test('ISK-253_C3_measure', async ({ page }) => {
  await open(page);
  const m = await page.evaluate((frame) => {
    const root = document.querySelector(frame)!;
    const shown = (el: Element) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
    };
    const name = (el: Element) => el.getAttribute('aria-label') ?? el.textContent?.trim().slice(0, 30) ?? el.tagName;
    const buttons = [...root.querySelectorAll('button, [role=button]')].filter(shown).map((b) => {
      const r = b.getBoundingClientRect();
      return { name: name(b), w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10 };
    });
    const texts: { text: string; px: number }[] = [];
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const el = n.parentElement;
      if (!el || !n.textContent?.trim() || !shown(el) || el.closest('.sr-only')) continue;
      texts.push({ text: n.textContent.trim().slice(0, 30), px: parseFloat(getComputedStyle(el).fontSize) });
    }
    const mh = document.querySelector('[data-design=masthead]')!.getBoundingClientRect().height;
    return {
      mastHeight: mh,
      buttons,
      smallButtons: buttons.filter((b) => b.w < 44 || b.h < 44),
      minFont: Math.min(...texts.map((t) => t.px)),
      smallTexts: texts.filter((t) => t.px < 12),
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    };
  }, FRAME);
  const dir = evidenceDir('ISK-253');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'm1-measure.json'), `${JSON.stringify(m, null, 2)}\n`);
  expect(m.mastHeight).toBeLessThanOrEqual(120);
  expect(m.buttons.length).toBeGreaterThan(8);
  expect(m.smallButtons).toEqual([]);
  expect(m.smallTexts).toEqual([]);
  expect(m.scrollWidth).toBeLessThanOrEqual(m.innerWidth);
});

test('ISK-253_C4_keyboard_hides_backdrop_and_npc', async ({ page }) => {
  await open(page);
  const backdrop = page.locator('[data-design=stage] .stage-backdrop');
  const plate = page.locator('[data-design=stage] .stage-plate');
  await expect(backdrop).toBeVisible();
  await expect(plate).toBeVisible();
  await page.evaluate((f) => document.querySelector(f)!.toggleAttribute('data-keyboard', true), FRAME);
  await expect(page.locator(`${FRAME}[data-keyboard]`)).toHaveCount(1);
  await expect(backdrop).toBeHidden();
  await expect(plate).toBeHidden();
  const log = await page.getByRole('log').boundingBox();
  const st = await stage(page).boundingBox();
  expect(log!.width).toBeGreaterThanOrEqual(st!.width - 30);
  await page.evaluate((f) => document.querySelector(f)!.toggleAttribute('data-keyboard', false), FRAME);
  await expect(backdrop).toBeVisible();
});

test('ISK-253_C6_party_card_opens_status_sheet', async ({ page }) => {
  await open(page);
  await mast(page).locator('[data-design=party-card]').filter({ hasText: 'ไค' }).click();
  const sheet = page.locator('[data-design=status-sheet]');
  await expect(sheet).toBeVisible();
  await expect(sheet).toContainText('หวาดกลัว');
});

test('ISK-253_C7_bag_button_opens_info_sheet_at_bag', async ({ page }) => {
  await open(page);
  await mast(page).getByRole('button', { name: 'กระเป๋า', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'แผงข้อมูล' });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole('tab', { name: 'กระเป๋า' })).toHaveAttribute('aria-selected', 'true');
});
