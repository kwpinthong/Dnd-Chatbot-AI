// ISK-284: the avatars of the real play room (HUD, self column, place column, the phone chat) have no painted gold ring.
// ISK284_PHASE=before|after names the shots; the asserts run in 'after' only.
import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { enterAs, intoRoom, startGame, submitAction } from './support.ts';

const OUT = 'docs/evidence/shots/ISK-284';
const PHASE = process.env.ISK284_PHASE ?? 'after';

async function snap(page: Page, spot: string, vw: number, mustDraw = true) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    const loaded = Promise.all([...document.images].map((i) => (i.complete ? undefined : new Promise((ok) => { i.onload = i.onerror = ok; }))));
    await Promise.race([loaded, new Promise((ok) => setTimeout(ok, 3_000))]);
  });
  const av = page.locator('.chat-avatar');
  const info = await av.evaluateAll((els) => els.map((e) => {
    const cs = getComputedStyle(e);
    const r = e.getBoundingClientRect();
    return { cls: e.className, parent: e.parentElement?.className ?? '', w: r.width, h: r.height, bw: cs.borderTopWidth, bs: cs.borderTopStyle, bc: cs.borderTopColor, face: !!e.querySelector('.chat-avatar__face'), visible: r.width > 0 };
  }));
  writeFileSync(`${OUT}/${spot}-${PHASE}-${vw}.json`, `${JSON.stringify(info, null, 2)}\n`);
  await page.screenshot({ path: `${OUT}/${spot}-${PHASE}-${vw}.png` });
  const n = await av.count();
  for (let i = 0; i < Math.min(n, 8); i++) {
    const b = await av.nth(i).boundingBox();
    if (b && b.width > 0) await page.screenshot({ path: `${OUT}/${spot}-${PHASE}-${vw}-zoom${i}.png`, clip: { x: Math.max(0, b.x - 24), y: Math.max(0, b.y - 24), width: b.width + 48, height: b.height + 48 } });
  }
  if (PHASE === 'after') {
    expect(await page.locator('.chat-avatar__ring').count()).toBe(0);
    if (mustDraw) expect(n, `${spot} draws avatars`).toBeGreaterThan(0);
    for (const a of info.filter((x) => x.visible)) expect(a.bs).toBe('solid');
  }
  return info;
}

for (const vp of [{ width: 1366, height: 900 }, { width: 390, height: 844 }]) {
  test(`ISK-284_C4_play_room_${vp.width}`, async ({ browser }) => {
    test.setTimeout(240_000);
    mkdirSync(OUT, { recursive: true });
    const { a, b } = await startGame(false);
    const context = await browser.newContext({ viewport: vp, hasTouch: vp.width < 600 });
    const page = await enterAs(context, a);
    await intoRoom(page);
    await submitAction(b);
    await submitAction(a).catch(() => {});
    await page.waitForTimeout(4_000);
    await snap(page, 'play-room', vp.width, false);
    // the info panels: place (PlaceColumn chips), self (SelfColumn companions), people (the people here)
    const found: string[] = [];
    for (const tab of ['place', 'self', 'people']) {
      const t = page.locator(`[role=tab][id*="${tab}"]`).first();
      if (!(await t.isVisible().catch(() => false))) {
        for (const btn of await page.locator('header button, [role=banner] button').all()) {
          if (await t.isVisible().catch(() => false)) break;
          await btn.click({ timeout: 1_000 }).catch(() => {});
          await page.waitForTimeout(300);
        }
      }
      if (await t.isVisible().catch(() => false)) {
        await t.click();
        await page.waitForTimeout(800);
        found.push(tab);
        await snap(page, `panel-${tab}`, vp.width, false);
      }
    }
    writeFileSync(`${OUT}/panels-${PHASE}-${vp.width}.json`, `${JSON.stringify(found)}\n`);
    await context.close();
  });
}
