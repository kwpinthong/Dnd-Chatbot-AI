import { expect, test, type APIRequestContext } from '@playwright/test';
import { E2E_CREATE_CODE } from '../playwright.config.ts';

// ISK-232: the creator is the room's owner and starts the game. The lobby has no start button yet (ISK-210 draws it),
// so the owner's start is POST /api/game/start from the owner's own session (the token the page keeps).
const TOKEN_KEY = 'isekai.sessionToken';
const PLAY = 'section.play'; // PlayRoom's root

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

/** Character -> loot (roll, choose) -> ready through the API; every step must answer 2xx. */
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

const gameOf = async (request: APIRequestContext, token: string) =>
  (await (await request.get('/api/game', { headers: auth(token) })).json()) as { startedAt: string | null; ownerMemberId: string; youAreOwner: boolean; you: { memberId: string } };

test('ISK-232_C10 journey', async ({ browser, page, request }) => {
  // ไค creates the game in the browser and lands in the waiting room.
  await page.goto('/');
  await page.getByRole('button', { name: 'สร้างเกม', exact: true }).click();
  await page.getByLabel('Create code').fill(E2E_CREATE_CODE);
  await page.getByLabel('ชื่อเกม').fill('ห้องของไค');
  await page.getByLabel('ชื่อผู้เล่นของคุณ').fill('ไค');
  await page.getByLabel('PIN ของคุณ').fill('1234');
  await page.getByRole('button', { name: 'สร้างเกมและรับโค้ด' }).click();
  await expect(page.getByRole('region', { name: 'ห้องรอ' })).toBeVisible({ timeout: 15_000 });
  const inviteCode = (await page.locator('.invite__code').innerText()).replace(/-/g, '').trim();
  const kai = (await page.evaluate((key) => localStorage.getItem(key), TOKEN_KEY))!;
  expect(kai).toBeTruthy();

  // Friends join with the code.
  const joinAs = async (name: string) => {
    const res = await request.post('/api/join', { data: { inviteCode, name, pin: '1111' } });
    expect(res.status(), await res.text()).toBe(200);
    return ((await res.json()) as { token: string }).token;
  };
  const min = await joinAs('มิน');
  const ton = await joinAs('ต้น');

  // Everyone makes a character and is ready: the game does not start by itself.
  for (const [token, name] of [[kai, 'ไค'], [min, 'มิน'], [ton, 'ต้น']] as const) await characterAndReady(request, token, name);
  const before = await gameOf(request, kai);
  expect(before.youAreOwner).toBe(true);
  expect(before.ownerMemberId).toBe(before.you.memberId);
  expect(before.startedAt).toBeNull();
  expect((await gameOf(request, min)).youAreOwner).toBe(false);

  // The owner starts it.
  const started = await request.post('/api/game/start', { headers: auth(kai) });
  expect(started.status(), await started.text()).toBe(200);
  expect((await gameOf(request, ton)).startedAt).not.toBeNull();

  // Everyone enters the play room.
  const contexts = [];
  for (const token of [kai, min, ton]) {
    const context = await browser.newContext();
    contexts.push(context);
    await context.addInitScript(([key, t]) => localStorage.setItem(key!, t!), [TOKEN_KEY, token]);
    const tab = await context.newPage();
    await tab.goto('/');
    const enter = tab.getByRole('button', { name: 'เข้าห้องเล่น' });
    if (await enter.waitFor({ timeout: 15_000 }).then(() => true, () => false)) await enter.click();
    await expect(tab.locator(PLAY), 'player is in Play').toBeVisible({ timeout: 20_000 });
  }
  for (const context of contexts) await context.close();
});
