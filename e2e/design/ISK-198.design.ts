// ISK-198: the story log (UI-P1 `section.log-panel` in main.stage) against the app's [data-design=feed].
// ISK-254: was the middle column (`main > section`) with masks for the turn bar, roll row, status chips and form; the Core board
// has one stage, so the log is compared on its own and the board's own turn bar / roll / chips are inside the region (no masks).
// The whole stage is also compared by ISK-250.design.ts ISK-250_C1_stage_compare.
import { expect, test } from '@playwright/test';
import { compareRegion } from './compare.ts';

const viewport = { width: 1366, height: 900 };

test('ISK-198_C7_feed_compare', async () => {
  const r = await compareRegion({
    id: 'ISK-198',
    name: 'feed-1366',
    design: { file: 'UI-P1.html', viewport, selector: 'section.log-panel' },
    app: { scenario: 'design-play', viewport, selector: '[data-design=feed]', before: async (p) => { await p.locator('.chat-scroll').evaluate((el) => { el.scrollTop = 0; }); } },
  });
  expect(r.diffPct).toBeLessThanOrEqual(2);
});
