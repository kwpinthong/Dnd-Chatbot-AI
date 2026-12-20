// ISK-206: the comparer opens any screen (Side.screen) and runs a step before the shot (Side.before).
import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { compareRegion, evidenceDir } from './compare.ts';

const viewport = { width: 1366, height: 900 };

test('ISK-206_C4_home_self: design-e1 compared with itself is 0 %', async () => {
  const side = { screen: 'home', scenario: 'design-e1', viewport, selector: 'body' } as const;
  const r = await compareRegion({ id: 'ISK-206', name: 'c4-home', design: side, app: side });
  expect(r.diffPct).toBe(0);
});

test('ISK-206_C8_before: the 429 text is in the shot only when before pressed the button', async () => {
  const press = async (page: import('@playwright/test').Page) => {
    await page.getByRole('button', { name: /สร้างเกม/ }).click();
    await page.getByText('สร้างห้องครบ 5 ห้องของวันนี้แล้ว ลองใหม่พรุ่งนี้').waitFor();
  };
  const side = { screen: 'create-game', scenario: 'design-e2', viewport, selector: 'body', before: press } as const;
  const r = await compareRegion({ id: 'ISK-206', name: 'c8-error', design: side, app: side });
  expect(r.diffPct).toBe(0);

  // the same page without before: no message (the pressed shot differs, so the self comparison with one side pressed fails the size or pixels)
  const plain = { screen: 'create-game', scenario: 'design-e2', viewport, selector: 'body' } as const;
  await expect(compareRegion({ id: 'ISK-206', name: 'c8-mixed', design: plain, app: side })).rejects.toThrow();
  const json = JSON.parse(readFileSync(join(evidenceDir('ISK-206'), 'c8-mixed-compare.json'), 'utf8')) as { diffPct: number };
  expect(json.diffPct).toBeGreaterThan(0);
});
