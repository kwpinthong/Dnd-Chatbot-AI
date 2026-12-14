// ISK-195: the design comparer (compare.ts) and the gallery's bare mode.
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { box, compareRegion, evidenceDir } from './compare.ts';

const P1 = { file: 'UI-P1.html' };
const json = (name: string) => JSON.parse(readFileSync(`${evidenceDir('ISK-195')}/${name}-compare.json`, 'utf8')) as { diffPct: number; size: { w: number; h: number } };
const png = (name: string) => readFileSync(`${evidenceDir('ISK-195')}/${name}-compare.png`);

test('ISK-195_C3_bare_gallery', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto('/dev/gallery?screen=play-action&scenario=design-play&bare=1');
  await page.locator('[data-design=screen]').waitFor();
  await expect(page.getByText('เชื่อมต่อแล้ว').first()).toBeVisible();
  expect(await page.getByText('แกลเลอรีหน้าจอ').count()).toBe(0);
  expect(await page.getByText('เปิดเดี่ยว').count()).toBe(0);
  const b = await box(page, '[data-design=screen]');
  expect({ x: b.x, y: b.y, width: b.width }).toEqual({ x: 0, y: 0, width: 1366 });
});

test('ISK-195_C4_self_compare', async () => {
  const r = await compareRegion({ id: 'ISK-195', name: 'self', design: { ...P1, selector: 'header.masthead', viewport: { width: 1366, height: 900 } }, app: { ...P1, selector: 'header.masthead', viewport: { width: 1366, height: 900 } } });
  expect(r.diffPct).toBe(0);
  expect(png('self').readUInt32BE(16)).toBe(4098);
});

test('ISK-195_C5_size_mismatch_and_masks', async ({ page }) => {
  const vp = { width: 1366, height: 900 };
  await expect(
    compareRegion({ id: 'ISK-195', name: 'size', design: { ...P1, selector: 'header.masthead', viewport: vp }, app: { file: 'UI-P2.html', selector: 'dialog.panel-skills', viewport: vp } }),
  ).rejects.toThrow('ขนาดไม่ตรง');
  // the stage of UI-P1 against the same page with the NPC (section.sprite-area) hidden: only the mask can hide that difference
  // (UI-P2 dims the whole page behind its dialog, so it can not stand for "the same page" any more)
  const hideNpc = async (p: Page) => {
    await p.addStyleTag({ content: '.sprite-area { visibility: hidden !important; }' });
  };
  const main = { selector: 'main.stage', viewport: vp };
  await page.setViewportSize(vp);
  await page.goto(`file://${process.cwd()}/docs/design/ui-v1/html/UI-P1.html`);
  const stage = await box(page, 'main.stage');
  const npc = await box(page, 'main.stage section.sprite-area');
  const mask = { x: Math.floor(npc.x - stage.x) - 1, y: Math.floor(npc.y - stage.y) - 1, w: Math.ceil(npc.width) + 3, h: Math.ceil(npc.height) + 3 };
  const masked = await compareRegion({ id: 'ISK-195', name: 'masked', design: { ...P1, ...main }, app: { ...P1, ...main, before: hideNpc }, masks: [mask] });
  expect(masked.diffPct).toBeLessThanOrEqual(2);
  await expect(compareRegion({ id: 'ISK-195', name: 'unmasked', design: { ...P1, ...main }, app: { ...P1, ...main, before: hideNpc } })).rejects.toThrow(/diffPct/);
  expect(json('unmasked').diffPct).toBeGreaterThan(2);
});

test('ISK-195_C6_selectors_union', async () => {
  const side = { ...P1, selectors: ['header.masthead', 'section.action-dock'], viewport: { width: 1366, height: 900 } };
  const r = await compareRegion({ id: 'ISK-195', name: 'union', design: side, app: side });
  expect(r.diffPct).toBe(0);
  // the masthead (82) and the action dock (125.2) with the stage between them: the box that holds both is the whole page
  expect(Math.abs(r.size.w - 1366)).toBeLessThanOrEqual(2);
  expect(Math.abs(r.size.h - 900)).toBeLessThanOrEqual(2);
});

test('ISK-195_C8_region_outside_viewport', async () => {
  // the dock of UI-M1 sits at y 728..844; the viewport is cut at 600, so the whole region is below the fold
  const side = { file: 'UI-M1.html', selector: 'section.action-dock', viewport: { width: 390, height: 600 } };
  const r = await compareRegion({ id: 'ISK-195', name: 'phone', design: side, app: side });
  expect(r.size).toEqual({ w: 390, h: 116 });
  expect(r.diffPct).toBe(0);
});
