import { expect, test } from '@playwright/test';

// ISK-218_C10: home -> menu 'สไตล์ของฉัน' -> code 'abc' -> switch 'ชอบบรรยายฉากยาว' off -> reload -> 'abc' again -> it is still off.
// The real server cannot hold a style here (no ended game with a code in an empty DB), so the stub in this test keeps the state:
// it answers POST /api/style with the three items of design-e9 and remembers what PUT /api/style/item sent. The server side of the
// keeping is proved in ISK-235 (C2).
test('ISK-218_C10 style journey: a switched-off item is still off after a reload', async ({ page }) => {
  const enabled: Record<string, boolean> = { describe: true, 'formal-speech': true, joke: false };
  const labels: Record<string, [string, number]> = { describe: ['ชอบบรรยายฉากยาว', 3], 'formal-speech': ['NPC พูดสุภาพแบบโบราณ', 2], joke: ['ไม่ชอบมุกตลกตอนต่อสู้', 1] };
  const puts: unknown[] = [];
  const view = () => ({
    style: {
      verbs: [],
      summary: 'x',
      items: Object.entries(labels).map(([verb, [label, games]]) => ({ verb, label, games, enabled: enabled[verb]! })),
    },
    optOut: false,
  });
  await page.route('**/api/style', (route) => route.fulfill({ json: view() }));
  await page.route('**/api/style/item', (route) => {
    const body = route.request().postDataJSON() as { playerCode: string; verb: string; enabled: boolean };
    puts.push(body);
    enabled[body.verb] = body.enabled;
    return route.fulfill({ json: view() });
  });

  await page.goto('/');
  await page.getByRole('button', { name: 'สไตล์ของฉัน', exact: true }).click();
  await page.getByLabel('รหัสผู้เล่น').fill('abc');
  await page.getByRole('button', { name: 'ดูสไตล์' }).click();
  const first = page.getByRole('switch', { name: 'ชอบบรรยายฉากยาว' });
  await expect(first).toHaveAttribute('aria-checked', 'true');
  await first.click();
  await expect(first).toHaveAttribute('aria-checked', 'false');
  await expect.poll(() => puts.length).toBe(1);
  expect(puts[0]).toEqual({ playerCode: 'abc', verb: 'describe', enabled: false });

  // reload: the page forgets the code (it is never stored), so the code is typed again
  await page.reload();
  await page.getByRole('button', { name: 'สไตล์ของฉัน', exact: true }).click();
  await expect(page.getByText('ใส่รหัสผู้เล่นเพื่อดูสไตล์')).toBeVisible();
  await page.getByLabel('รหัสผู้เล่น').fill('abc');
  await page.getByRole('button', { name: 'ดูสไตล์' }).click();
  await expect(page.getByRole('switch', { name: 'ชอบบรรยายฉากยาว' })).toHaveAttribute('aria-checked', 'false');
  await expect(page.getByRole('switch', { name: 'NPC พูดสุภาพแบบโบราณ' })).toHaveAttribute('aria-checked', 'true');
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }) + location.href)).not.toContain('abc');
});
