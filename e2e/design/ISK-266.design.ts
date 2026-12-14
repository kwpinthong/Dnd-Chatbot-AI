// ISK-266: the chat of the Play page keeps room for the floating "ส่งแล้ว…[แก้ไข]" bar (.chat-bar__notes).
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { evidenceDir } from './compare.ts';

const SENT = '/dev/gallery?screen=play-action&scenario=play-sent-long&bare=1';
const PLAIN = '/dev/gallery?screen=play-action&scenario=design-play&bare=1';
const desktop = { width: 1366, height: 768 };
const phone = { width: 390, height: 844 };

async function open(page: Page, url: string, viewport: { width: number; height: number }) {
  await page.setViewportSize(viewport);
  await page.goto(url);
  await page.locator('.chat-bar__notes').first().waitFor();
  await page.locator('.chat-scroll .chat-bubble--own').last().waitFor();
  await page.waitForTimeout(400);
}

/** own bubble bottom vs the top of the notes bar (px; negative = the bubble is under the bar) */
const clearance = (page: Page) =>
  page.evaluate(() => {
    const bubble = [...document.querySelectorAll('.chat-scroll .chat-bubble--own')].at(-1)!.getBoundingClientRect();
    const notes = document.querySelector('.chat-bar__notes')!.getBoundingClientRect();
    return { bubbleBottom: bubble.bottom, notesTop: notes.top, notesH: notes.height };
  });

async function shot(page: Page, name: string) {
  const dir = evidenceDir('ISK-266');
  mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: `${dir}/${name}.png` });
}

const frameVar = (page: Page) => page.evaluate(() => getComputedStyle(document.querySelector('.v3, .v3m')!).getPropertyValue('--dock-notes-h').trim());

/** add two long lines to the notes bar, wait two frames */
async function growNotes(page: Page) {
  await page.evaluate(
    () =>
      new Promise<void>((done) => {
        const p = document.createElement('p');
        p.textContent = 'ข้อความยาวสำหรับทดสอบความสูงแถบ '.repeat(12);
        document.querySelector('.chat-bar__notes')!.append(p);
        requestAnimationFrame(() => requestAnimationFrame(() => done()));
      }),
  );
  await page.waitForTimeout(100);
}

test('ISK_266_C1_sent_1366', async ({ page }) => {
  await open(page, SENT, desktop);
  const c = await clearance(page);
  expect(c.notesH).toBeGreaterThan(20);
  expect(c.bubbleBottom).toBeLessThanOrEqual(c.notesTop);
  await shot(page, 'sent-1366x768');
});

test('ISK_266_C2_sent_390', async ({ page }) => {
  await open(page, SENT, phone);
  const c = await clearance(page);
  expect(c.notesH).toBeGreaterThan(20);
  expect(c.bubbleBottom).toBeLessThanOrEqual(c.notesTop);
  await shot(page, 'sent-390x844');
});

test('ISK_266_C3_wheel_to_bottom', async ({ page }) => {
  await open(page, SENT, desktop);
  const scroll = page.locator('.chat-scroll');
  await scroll.evaluate((el) => (el.scrollTop = 0));
  expect(await scroll.evaluate((el) => el.scrollTop)).toBe(0);
  await scroll.hover();
  for (let i = 0; i < 40; i++) {
    await page.mouse.wheel(0, 600);
    await page.waitForTimeout(30);
    if (await scroll.evaluate((el) => el.scrollHeight - el.scrollTop - el.clientHeight < 1)) break;
  }
  expect(await scroll.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
  const c = await clearance(page);
  expect(c.bubbleBottom).toBeLessThanOrEqual(c.notesTop);
});

test('ISK_266_C4_no_sent_var_zero_dock_same', async ({ page }) => {
  await open(page, SENT, desktop);
  const dockSent = await page.locator('section.action-dock').evaluate((el) => el.getBoundingClientRect().height);
  await page.setViewportSize(desktop);
  await page.goto(PLAIN);
  await page.locator('section.action-dock').waitFor();
  await page.waitForTimeout(400);
  expect(await page.locator('.chat-bar__sent').count()).toBe(0);
  const v = await frameVar(page);
  expect(['', '0px']).toContain(v);
  const dockPlain = await page.locator('section.action-dock').evaluate((el) => el.getBoundingClientRect().height);
  expect(Math.abs(dockPlain - dockSent)).toBeLessThanOrEqual(1);
});

test('ISK_266_C5_notes_grow_at_bottom', async ({ page }) => {
  await open(page, SENT, desktop);
  const before = await clearance(page);
  await growNotes(page);
  const c = await clearance(page);
  expect(c.notesH).toBeGreaterThan(before.notesH + 10);
  expect(c.bubbleBottom).toBeLessThanOrEqual(c.notesTop);
});

test('ISK_266_C6_notes_grow_reader_up', async ({ page }) => {
  await open(page, SENT, desktop);
  const scroll = page.locator('.chat-scroll');
  await scroll.evaluate((el) => (el.scrollTop = 0));
  await page.waitForTimeout(100);
  const before = (await clearance(page)).notesH;
  await growNotes(page);
  expect((await clearance(page)).notesH).toBeGreaterThan(before + 10);
  expect(await scroll.evaluate((el) => el.scrollTop)).toBe(0);
});

test('ISK_266_C7_edit_button', async ({ page }) => {
  await open(page, SENT, desktop);
  expect(await page.locator('.chat-bar__sent').count()).toBe(1);
  await page.getByRole('button', { name: 'แก้ไข' }).click();
  await expect(page.locator('textarea.dock-input')).toHaveValue('เดินทางไปยังป่านอกเมือง');
  expect(await page.locator('.chat-bar__sent').count()).toBe(0);
  await page.waitForTimeout(200);
  const v = await frameVar(page);
  const left = await page.evaluate(() => {
    const scroll = document.querySelector('.chat-scroll')!.getBoundingClientRect();
    const notes = document.querySelector('.chat-bar__notes')!.getBoundingClientRect();
    return Math.max(0, scroll.bottom - notes.top) * (notes.height > 0 ? 1 : 0);
  });
  expect(v === '' ? 0 : parseFloat(v)).toBeCloseTo(left, 0);
});
