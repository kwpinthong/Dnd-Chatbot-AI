import { expect, test, type APIRequestContext, type Browser, type Page } from '@playwright/test';

// ISK-210_C12: the waiting room journey. The owner creates the game, a friend joins, both make a character and are ready,
// the owner presses [เริ่มผจญภัย] and both pages enter the play room. A second game: the owner deletes it and the friend sees the notice.
const TOKEN_KEY = 'isekai.sessionToken';
const PLAY = 'section.play';
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

async function characterAndReady(request: APIRequestContext, token: string, name: string) {
  const step = async (label: string, send: () => Promise<{ ok(): boolean; status(): number; text(): Promise<string> }>) => {
    const res = await send();
    expect(res.ok(), `${name}: ${label} -> ${res.status()} ${await res.text()}`).toBe(true);
    return res;
  };
  const options = (await (await request.get('/api/appearance-options')).json()) as { categories: Record<string, { id: string }[]> };
  const first = (c: string) => options.categories[c]![0]!.id;
  const looks = {
    avatarId: 'avatar-01',
    appearanceTraits: { hairColor: first('hairColor'), hairStyle: first('hairStyle'), eyes: first('eyes'), build: first('build'), outfit: first('outfit'), feature: first('feature') },
  };
  await step('character', () => request.post('/api/game/character', { headers: auth(token), data: { name: `${name}ผู้กล้า`, personality: 'ใจเย็น', ...looks } }));
  const rolled = await step('loot', () => request.post('/api/game/character/loot', { headers: auth(token) }));
  const offer = ((await rolled.json()) as { loot: { offer: { skills: { id: string }[]; items: { id: string }[] } | null } }).loot.offer;
  expect(offer, `${name}: loot_no_offer`).not.toBeNull();
  await step('loot/choose', () => request.post('/api/game/character/loot/choose', { headers: auth(token), data: { skillIds: [offer!.skills[0]!.id], itemIds: [offer!.items[0]!.id] } }));
  await step('ready', () => request.post('/api/game/ready', { headers: auth(token), data: { ready: true } }));
}

/** The owner makes a game in the browser; the friend joins by code and opens the room in a second context. */
async function room(browser: Browser, page: Page, request: APIRequestContext, gameName: string) {
  await page.goto('/');
  await page.getByRole('button', { name: 'สร้างเกมใหม่', exact: true }).click();
  await page.getByLabel('ชื่อเกม').fill(gameName);
  await page.getByLabel('ชื่อผู้เล่นของคุณ').fill('ไค');
  await page.locator('[data-design=create-aside]').getByRole('button', { name: 'สร้างเกม', exact: true }).click();
  await expect(page.getByRole('region', { name: 'ห้องรอ' })).toBeVisible({ timeout: 15_000 });
  const inviteCode = (await page.locator('.invite__code').innerText()).replace(/-/g, '').trim();
  const owner = (await page.evaluate((key) => localStorage.getItem(key), TOKEN_KEY))!;
  const joined = await request.post('/api/join', { data: { inviteCode, name: 'มิน' } });
  expect(joined.status(), await joined.text()).toBe(200);
  const friend = ((await joined.json()) as { token: string }).token;
  const context = await browser.newContext();
  await context.addInitScript(([key, t]) => localStorage.setItem(key!, t!), [TOKEN_KEY, friend]);
  const friendPage = await context.newPage();
  await friendPage.goto('/');
  await expect(friendPage.getByRole('region', { name: 'ห้องรอ' })).toBeVisible({ timeout: 15_000 });
  return { owner, friend, friendPage, context };
}

test('ISK-210_C12_owner_start_and_delete', async ({ browser, page, request }) => {
  const one = await room(browser, page, request, 'ห้องเริ่มเกม');
  const list = page.getByRole('list', { name: 'สมาชิก' });
  await expect(list.getByRole('listitem')).toHaveCount(2);
  await expect(page.getByRole('button', { name: 'เริ่มผจญภัย' })).toBeDisabled();

  await characterAndReady(request, one.owner, 'ไค');
  await characterAndReady(request, one.friend, 'มิน');
  const start = page.getByRole('button', { name: 'เริ่มผจญภัย' });
  await expect(start).toBeEnabled({ timeout: 20_000 });
  await expect(one.friendPage.getByRole('button', { name: 'เริ่มผจญภัย' })).toHaveCount(0);

  await start.click();
  for (const tab of [page, one.friendPage]) {
    const enter = tab.getByRole('button', { name: 'เข้าห้องเล่น' });
    if (await enter.waitFor({ timeout: 8_000 }).then(() => true, () => false)) await enter.click();
    await expect(tab.locator(PLAY), 'both are in the play room').toBeVisible({ timeout: 20_000 });
  }
  await one.context.close();

  // another game: the owner deletes it, the friend's page says so
  await page.evaluate(() => localStorage.clear());
  const two = await room(browser, page, request, 'ห้องที่จะถูกลบ');
  await page.getByRole('button', { name: 'ลบเกม', exact: true }).click();
  const ask = page.getByRole('alertdialog');
  await expect(ask).toContainText('ลบเกม ห้องที่จะถูกลบ?');
  await ask.getByRole('button', { name: 'ลบเกม', exact: true }).click();
  await expect(page.getByRole('region', { name: 'ห้องรอ' })).toHaveCount(0, { timeout: 15_000 });
  await expect(page.getByRole('button', { name: 'สร้างเกม', exact: true })).toBeVisible();
  const notice = two.friendPage.getByRole('alertdialog', { name: 'ห้องนี้ถูกลบแล้ว' });
  await expect(notice).toBeVisible({ timeout: 15_000 });
  await notice.getByRole('button', { name: 'กลับหน้าแรก' }).click();
  await expect(two.friendPage.getByRole('button', { name: 'สร้างเกม', exact: true })).toBeVisible();
  await two.context.close();
});
