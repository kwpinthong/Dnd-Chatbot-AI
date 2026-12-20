import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { evidenceDir } from './design/compare.ts';
import { intoRoom, startGame, type Seat } from './support.ts';

// ISK-269: talking to an NPC shows up in the feed once: our words (the right-hand own bubble), then the NPC's reply, then
// 'แนะนำ: ...' under that reply. The chat box keeps only the text field. Real server + Mock AI (cannedNpcChat answers
// 'ขอ…' with this reply and this suggestion).
const SERVER = 'http://127.0.0.1:3100';
const SAY = 'ขอพลังหน่อย';
const REPLY = 'เรื่องนั้นพูดกันปากเปล่าไม่ได้หรอกนะ';
const HINT = 'แนะนำ: ถ้าอยากได้จริง ลองทำเป็น action ของเทิร์นนี้';
const SHOTS = evidenceDir('ISK-269');

/** startGame again (at most 8 games) until A has an NPC at the starting place. */
async function playerWithNpc(): Promise<Seat> {
  for (let round = 0; round < 8; round++) {
    const { a } = await startGame(false);
    const res = await fetch(`${SERVER}/api/game/surroundings`, { headers: { authorization: `Bearer ${a.token}` } });
    const seen = (await res.json()) as { npcs?: unknown[] };
    if ((seen.npcs ?? []).length > 0) return a;
  }
  throw new Error('no game gave A an NPC at the start in 8 games');
}

async function talk(page: Page, size: { width: number; height: number }, seat: Seat) {
  await page.setViewportSize(size);
  await page.addInitScript(([key, token]) => localStorage.setItem(key!, token!), ['isekai.sessionToken', seat.token]);
  await intoRoom(page);
  await page.locator('.stage-npc-btn').first().click();
  await page.getByLabel(/ข้อความถึง/).fill(SAY);
  await page.getByRole('button', { name: 'ส่ง', exact: true }).click();
}

const feed = (page: Page) => page.locator('.chat-scroll');
const mineIn = (page: Page) => feed(page).locator('.chat-bubble--own').filter({ hasText: SAY });
const replyIn = (page: Page) => feed(page).getByText(REPLY, { exact: false });

test('ISK_269_C1_once_in_feed_1366', async ({ page }) => {
  const seat = await playerWithNpc();
  await talk(page, { width: 1366, height: 768 }, seat);
  await expect(mineIn(page)).toHaveCount(1, { timeout: 20_000 });
  await expect(replyIn(page)).toHaveCount(1, { timeout: 20_000 });
  await expect(feed(page).locator('.npc-chat__hint')).toHaveCount(1);
  await expect(feed(page).locator('.npc-chat__hint')).toHaveText(HINT);
  const [mine, reply, hint] = await Promise.all([mineIn(page).boundingBox(), replyIn(page).boundingBox(), feed(page).locator('.npc-chat__hint').boundingBox()]);
  expect(mine!.y).toBeLessThan(reply!.y);
  expect(hint!.y).toBeGreaterThan(reply!.y);
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: join(SHOTS, 'chat-1366x768.png') });
});

test('ISK_269_C2_once_in_feed_390', async ({ page }) => {
  const seat = await playerWithNpc();
  await talk(page, { width: 390, height: 844 }, seat);
  await expect(mineIn(page)).toHaveCount(1, { timeout: 20_000 });
  await expect(replyIn(page)).toHaveCount(1, { timeout: 20_000 });
  await expect(feed(page).locator('.npc-chat__hint')).toHaveText(HINT);
  // the talk box is still open (its text field is there) and does not cover the answer
  await expect(page.getByLabel(/ข้อความถึง/)).toBeVisible();
  const bubble = feed(page).locator('.chat-item').filter({ hasText: REPLY }).locator('.chat-box--npc').first();
  await bubble.scrollIntoViewIfNeeded();
  const box = (await bubble.boundingBox())!;
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(844);
  const covered = await bubble.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return top !== null && el.contains(top);
  });
  expect(covered).toBe(true);
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: join(SHOTS, 'chat-390x844.png') });
});

test('ISK_269_C3_reload_keeps_one_each', async ({ page }) => {
  const seat = await playerWithNpc();
  await talk(page, { width: 1366, height: 768 }, seat);
  await expect(mineIn(page)).toHaveCount(1, { timeout: 20_000 });
  await expect(replyIn(page)).toHaveCount(1, { timeout: 20_000 });
  await page.reload();
  await intoRoom(page); // the lobby may come first after a reload; the init script keeps the token
  await expect(mineIn(page)).toHaveCount(1, { timeout: 20_000 });
  await expect(replyIn(page)).toHaveCount(1, { timeout: 20_000 });
});
