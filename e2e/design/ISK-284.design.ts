// ISK-284: no painted gold ring on any Avatar, a plain coloured 2px border instead. Mock layer (VITE_MOCK=1) only.
// Run with ISK284_PHASE=before|after to name the shots <spot>-<phase>-<vw>.png; C5 asserts the computed border (after only).
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { evidenceDir } from './compare.ts';

const OUT = evidenceDir('ISK-284');
const PHASE = process.env.ISK284_PHASE ?? 'after';
test.use({ deviceScaleFactor: 2 });

const desktop = { width: 1366, height: 900 };
const phone = { width: 390, height: 844 };
const gal = (screen: string, scenario: string) => `/dev/gallery?screen=${screen}&scenario=${scenario}&bare=1`;

const SPOTS: { spot: string; url: string; vp: { width: number; height: number }; sel?: string }[] = [
  { spot: 'lobby', url: gal('lobby', 'design-e4'), vp: desktop, sel: '.lobby__av' },
  { spot: 'character-looks', url: gal('character', 'design-e5'), vp: desktop, sel: '.looks__avatar' },
  { spot: 'appshell-chip', url: '/?scenario=normal', vp: desktop },
  { spot: 'appshell-chip', url: '/?scenario=normal', vp: phone },
  { spot: 'citymap', url: gal('play-map', 'normal'), vp: desktop },
];

async function settle(page: Page) {
  if (page.url().includes('/dev/gallery')) await page.locator('[data-design=screen]').waitFor();
  if (page.url().includes('screen=play-')) await page.getByText('เชื่อมต่อแล้ว').first().waitFor();
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map((i) => (i.complete ? undefined : new Promise((ok) => { i.onload = i.onerror = ok; }))));
  });
}

for (const s of SPOTS) {
  test(`ISK-284_C4_${s.spot}_${s.vp.width}`, async ({ page }) => {
    mkdirSync(OUT, { recursive: true });
    await page.setViewportSize(s.vp);
    await page.goto(s.url);
    await settle(page);
    const av = page.locator(s.sel ?? '.chat-avatar');
    await expect(av.first()).toBeVisible({ timeout: 20_000 });
    // no painted ring anywhere, and the pictures are still there
    if (PHASE === 'after') expect(await page.locator('.chat-avatar__ring').count()).toBe(0);
    const info = await av.evaluateAll((els) => els.map((e) => {
      const cs = getComputedStyle(e);
      const r = e.getBoundingClientRect();
      return { cls: e.className, w: r.width, h: r.height, bw: cs.borderTopWidth, bs: cs.borderTopStyle, bc: cs.borderTopColor, face: !!e.querySelector('.chat-avatar__face') };
    }));
    writeFileSync(join(OUT, `${s.spot}-${PHASE}-${s.vp.width}.json`), `${JSON.stringify(info, null, 2)}\n`);
    await page.screenshot({ path: join(OUT, `${s.spot}-${PHASE}-${s.vp.width}.png`) });
    const n = Math.min(await av.count(), 6);
    for (let i = 0; i < n; i++) {
      const b = await av.nth(i).boundingBox();
      if (b && b.width > 0) await page.screenshot({ path: join(OUT, `${s.spot}-${PHASE}-${s.vp.width}-zoom${i}.png`), clip: { x: Math.max(0, b.x - 24), y: Math.max(0, b.y - 24), width: b.width + 48, height: b.height + 48 } });
    }
    if (PHASE === 'after' && !s.sel) for (const a of info) expect(a.bs).toBe('solid');
  });
}

// C5 (Q-838 A): the lobby draws its own faces (.lobby__av, not <Avatar>): no ring picture, the border stays 2px var(--ornament).
test('ISK-284_C5_lobby_border_is_ornament_2px', async ({ page }) => {
  mkdirSync(OUT, { recursive: true });
  await page.setViewportSize(desktop);
  await page.goto(gal('lobby', 'design-e4'));
  await settle(page);
  await expect(page.locator('img.lobby__av').first()).toBeVisible({ timeout: 20_000 });
  const ornament = await page.evaluate(() => {
    const t = document.createElement('i');
    t.style.borderColor = 'var(--ornament)';
    t.style.borderStyle = 'solid';
    document.body.append(t);
    const c = getComputedStyle(t).borderTopColor;
    t.remove();
    return c;
  });
  const rows = await page.locator('.lobby__av').evaluateAll((els) => els.map((e) => {
    const cs = getComputedStyle(e);
    return { face: e.tagName === 'IMG', src: e instanceof HTMLImageElement ? e.src : '', text: e.textContent, w: cs.borderTopWidth, s: cs.borderTopStyle, c: cs.borderTopColor, bg: cs.backgroundImage, kids: e.querySelectorAll('img, [class*=ring]').length };
  }));
  writeFileSync(join(OUT, `lobby-${PHASE}-style.json`), `${JSON.stringify({ ornament, rows }, null, 2)}\n`);
  if (PHASE !== 'after') return;
  const mine = rows.find((r) => r.face);
  const other = rows.find((r) => !r.face && (r.text ?? '').trim().length > 0);
  expect(mine, 'our avatar has a picture').toBeTruthy();
  expect(other, 'another player is a letter').toBeTruthy();
  for (const r of rows) {
    expect(r.w).toBe('2px');
    expect(r.s).toBe('solid');
    expect(r.c).toBe(ornament);
    expect(r.src).not.toContain('avatar-ring');
    expect(r.bg).not.toContain('avatar-ring');
    expect(r.kids).toBe(0);
  }
  expect(await page.locator('img[src*="avatar-ring"], .chat-avatar__ring').count()).toBe(0);
});
