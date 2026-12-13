// ISK-251: the action dock of the Play room against mockups UI-P1 / UI-M1 (section.action-dock).
import { expect, test } from '@playwright/test';
import { compareRegion } from './compare.ts';

const desktop = { width: 1366, height: 900 };
const phone = { width: 390, height: 844 };

test('ISK-251_C1_dock_compare_1366', async () => {
  const r = await compareRegion({
    id: 'ISK-251',
    name: 'dock-1366',
    design: { file: 'UI-P1.html', viewport: desktop, selector: 'section.action-dock' },
    app: { scenario: 'design-play', viewport: desktop, selector: '[data-design=action-dock]' },
  });
  expect(r.diffPct).toBeLessThanOrEqual(2);
});

test('ISK-251_C2_dock_compare_390', async () => {
  const r = await compareRegion({
    id: 'ISK-251',
    name: 'dock-390',
    design: { file: 'UI-M1.html', viewport: phone, selector: 'section.action-dock' },
    app: { scenario: 'design-play', viewport: phone, selector: '[data-design=action-dock]' },
  });
  expect(r.diffPct).toBeLessThanOrEqual(2);
});

test('ISK-251_C7_phone_buttons_size', async ({ page }) => {
  await page.setViewportSize(phone);
  await page.goto('/dev/gallery?screen=play-action&scenario=design-play&bare=1');
  const dock = page.locator('[data-design=action-dock]');
  await dock.waitFor();
  const sizes = await dock.evaluate((el) =>
    [...el.querySelectorAll<HTMLElement>('button, textarea')]
      .map((b) => ({ name: b.getAttribute('aria-label') ?? b.textContent ?? b.tagName, tag: b.tagName, h: b.getBoundingClientRect().height }))
      .filter((b) => b.h > 0),
  );
  const buttons = sizes.filter((s) => s.tag === 'BUTTON' && !/ส่ง/.test(s.name));
  expect(buttons.length).toBeGreaterThanOrEqual(3);
  for (const b of buttons) expect(b.h, b.name).toBeGreaterThanOrEqual(44);
  const big = sizes.filter((s) => s.tag === 'TEXTAREA' || /ส่ง/.test(s.name));
  expect(big.length).toBe(2);
  for (const b of big) expect(b.h, b.name).toBeGreaterThanOrEqual(48);
});
