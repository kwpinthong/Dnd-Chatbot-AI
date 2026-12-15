// ISK-215: character step 2 (UI-E6): the offer as two groups of horizontal cards, a reroll button with the count, and
// [ถัดไป: ตรวจทาน] that also saves the pick (POST /api/game/character/loot/choose). Runs on the mock layer.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Gallery } from '../src/dev/Gallery.tsx';
import { installMock, MOCK_TOKEN, mockBaseUrl } from '../src/mock/install.ts';
import { LootStep } from '../src/LootStep.tsx';

const noop = () => {};
let cell = 0;
const base = (scenario: string) => mockBaseUrl(scenario, `i215-${++cell}`);
let uninstall: () => void;

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  uninstall = installMock({ timeScale: 0.01, latencyMs: 0 });
});
afterEach(() => {
  cleanup();
  uninstall();
  vi.restoreAllMocks();
});

const SKILL_NAMES = ['Blessing of Hearth', 'Glare of Truth', 'Shadow Suggestion'];
const ITEM_NAMES = [/ลูกประคำเงินแห่งเตาผิง/, /ปริซึมส่องสัจจะ/, /ชุดสะเดาะกลอนไหมเงา/];

const openE6 = () => render(<Gallery search="?screen=character&scenario=design-e6&bare=1" />);
const cardOf = (radio: HTMLElement) => radio.closest('label') as HTMLElement;
const picked = () => screen.queryAllByText('เลือกแล้ว');
const posts = (spy: { mock: { calls: unknown[][] } }, path: string) =>
  spy.mock.calls.filter(([input, init]) => String(input).endsWith(path) && (init as RequestInit | undefined)?.method === 'POST');

describe('ISK-215', () => {
  it('ISK-215_C1_e6_cards: h1, two groups of 3 cards, the rosary is picked, reroll button says 1 left', async () => {
    openE6();
    const h1 = await screen.findByRole('heading', { level: 1, name: 'ของติดตัวจากโลกเดิม' });
    expect(h1).toBeTruthy();
    expect(screen.getByText('AI เลือกมาจากตัวตนของเจ้า เลือกได้ 1 ชิ้น')).toBeTruthy();

    const skills = await screen.findByRole('radiogroup', { name: 'สกิล' });
    const items = screen.getByRole('radiogroup', { name: 'ไอเท็ม' });
    expect(within(skills).getAllByRole('radio')).toHaveLength(3);
    expect(within(items).getAllByRole('radio')).toHaveLength(3);
    SKILL_NAMES.forEach((name) => expect(within(skills).getByRole('radio', { name: new RegExp(name) })).toBeTruthy());
    ITEM_NAMES.forEach((name) => expect(within(items).getByRole('radio', { name })).toBeTruthy());

    const rosary = within(items).getByRole('radio', { name: ITEM_NAMES[0]! }) as HTMLInputElement;
    expect(rosary.checked).toBe(true);
    expect(within(cardOf(rosary)).getByText('เลือกแล้ว')).toBeTruthy();
    // exactly one card is marked, the other five invite a tap
    expect(picked()).toHaveLength(1);
    expect(screen.getAllByText('แตะเพื่อเลือก')).toHaveLength(5);

    const reroll = screen.getByRole('button', { name: 'ขอชุดใหม่ (เหลือ 1 ครั้ง)' }) as HTMLButtonElement;
    expect(reroll.disabled).toBe(false);
    // the old separate confirm button is gone: the next button does that job
    expect(screen.queryByRole('button', { name: 'ยืนยันของติดตัว' })).toBeNull();
  });

  it('ISK-215_C2_pick_and_next: the badge moves, [ถัดไป: ตรวจทาน] sends the two ids once and opens step 3', async () => {
    openE6();
    const spy = vi.spyOn(globalThis, 'fetch');
    const skills = await screen.findByRole('radiogroup', { name: 'สกิล' });
    const items = screen.getByRole('radiogroup', { name: 'ไอเท็ม' });
    const glare = within(skills).getByRole('radio', { name: /Glare of Truth/ }) as HTMLInputElement;
    const prism = within(items).getByRole('radio', { name: /ปริซึมส่องสัจจะ/ }) as HTMLInputElement;
    const rosary = within(items).getByRole('radio', { name: ITEM_NAMES[0]! }) as HTMLInputElement;
    expect(rosary.checked).toBe(true);

    fireEvent.click(glare);
    fireEvent.click(prism);
    expect(glare.checked).toBe(true);
    expect(prism.checked).toBe(true);
    expect(rosary.checked).toBe(false);
    expect(within(cardOf(prism)).getByText('เลือกแล้ว')).toBeTruthy();
    expect(within(cardOf(glare)).getByText('เลือกแล้ว')).toBeTruthy();
    expect(within(cardOf(rosary)).queryByText('เลือกแล้ว')).toBeNull();
    expect(picked()).toHaveLength(2);
    expect(posts(spy, '/api/game/character/loot/choose')).toHaveLength(0);

    const next = screen.getByRole('button', { name: 'ถัดไป: ตรวจทาน' }) as HTMLButtonElement;
    expect(next.disabled).toBe(false);
    fireEvent.click(next);
    await waitFor(() => expect(posts(spy, '/api/game/character/loot/choose')).toHaveLength(1));
    const body = JSON.parse(String((posts(spy, '/api/game/character/loot/choose')[0]![1] as RequestInit).body)) as unknown;
    expect(body).toEqual({ skillIds: ['e6-s2'], itemIds: ['e6-i2'] });
    expect(await screen.findByText('ตรวจทานก่อนเข้าโลก')).toBeTruthy();
    expect(document.querySelector('.stepper [aria-current="step"]')?.textContent).toMatch(/ตรวจทาน/);
  });

  it('ISK-215_C3_item_only: [ถัดไป: ตรวจทาน] is off and says to pick a skill; nothing is sent', async () => {
    openE6();
    const spy = vi.spyOn(globalThis, 'fetch');
    const items = await screen.findByRole('radiogroup', { name: 'ไอเท็ม' });
    // the frame opens with the rosary only; the skill group has no pick
    const skills = screen.getByRole('radiogroup', { name: 'สกิล' });
    expect(within(skills).getAllByRole('radio').every((r) => !(r as HTMLInputElement).checked)).toBe(true);
    expect((within(items).getByRole('radio', { name: ITEM_NAMES[0]! }) as HTMLInputElement).checked).toBe(true);

    const next = screen.getByRole('button', { name: 'ถัดไป: ตรวจทาน' }) as HTMLButtonElement;
    expect(next.disabled).toBe(true);
    expect(screen.getByText('เลือกสกิล 1 อย่างก่อน')).toBeTruthy();
    fireEvent.click(next);
    await new Promise((r) => setTimeout(r, 30));
    expect(posts(spy, '/api/game/character/loot/choose')).toHaveLength(0);
    expect(screen.queryByText('ตรวจทานก่อนเข้าโลก')).toBeNull();

    // choosing the skill turns it on
    fireEvent.click(within(skills).getByRole('radio', { name: /Blessing of Hearth/ }));
    expect((screen.getByRole('button', { name: 'ถัดไป: ตรวจทาน' }) as HTMLButtonElement).disabled).toBe(false);
    expect(screen.queryByText('เลือกสกิล 1 อย่างก่อน')).toBeNull();
  });

  it('ISK-215_C4_reroll: the old reroll is called once; the button then says 0 left and is off', async () => {
    openE6();
    const spy = vi.spyOn(globalThis, 'fetch');
    const reroll = await screen.findByRole('button', { name: 'ขอชุดใหม่ (เหลือ 1 ครั้ง)' });
    fireEvent.click(reroll);
    await waitFor(() => expect(posts(spy, '/api/game/character/loot')).toHaveLength(1));
    const after = (await screen.findByRole('button', { name: 'ขอชุดใหม่ (เหลือ 0 ครั้ง)' })) as HTMLButtonElement;
    expect(after.disabled).toBe(true);
    // a new set clears the pick
    expect(picked()).toHaveLength(0);
    expect(screen.getAllByRole('radio').every((r) => !(r as HTMLInputElement).checked)).toBe(true);
    expect(posts(spy, '/api/game/character/loot/choose')).toHaveLength(0);
  });

  it('ISK-215_C5_states: loading card, error with retry, must-choose-again card, load-failed box', async () => {
    // loot-loading: the roll never answers; the S1 card says the AI is analysing
    render(<LootStep apiBaseUrl={base('loot-loading')} token={MOCK_TOKEN} onSessionLost={noop} />);
    fireEvent.click(await screen.findByRole('button', { name: 'ให้ AI วิเคราะห์บุคลิก' }));
    const wait = await screen.findByRole('status', { name: /AI กำลังวิเคราะห์/ });
    expect(wait.classList.contains('state')).toBe(true);
    expect(within(wait).getByText(/AI กำลังวิเคราะห์/)).toBeTruthy();
    cleanup();

    // loot-error: the S1 error box with the message and a retry that asks again
    const spy = vi.spyOn(globalThis, 'fetch');
    render(<LootStep apiBaseUrl={base('loot-error')} token={MOCK_TOKEN} onSessionLost={noop} />);
    fireEvent.click(await screen.findByRole('button', { name: 'ให้ AI วิเคราะห์บุคลิก' }));
    const alert = await screen.findByRole('alert');
    expect(alert.classList.contains('state--error')).toBe(true);
    expect(within(alert).getByText(/ลองอีกครั้ง/)).toBeTruthy();
    expect(posts(spy, '/api/game/character/loot')).toHaveLength(1);
    fireEvent.click(within(alert).getByRole('button', { name: 'ลองใหม่' }));
    await waitFor(() => expect(posts(spy, '/api/game/character/loot')).toHaveLength(2));
    cleanup();

    // loot-need-new: an S1 card titled "ต้องเลือกใหม่" with the way on
    render(<LootStep apiBaseUrl={base('loot-need-new')} token={MOCK_TOKEN} onSessionLost={noop} />);
    const need = await screen.findByText('ต้องเลือกใหม่');
    expect(need.closest('.state')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'ให้ AI วิเคราะห์บุคลิก' })).toBeTruthy();
    cleanup();

    // loot-load-failed: the read itself fails -> the S1 error box with a retry
    render(<LootStep apiBaseUrl={base('loot-load-failed')} token={MOCK_TOKEN} onSessionLost={noop} />);
    const failed = await screen.findByRole('alert');
    expect(failed.classList.contains('state--error')).toBe(true);
    expect(within(failed).getByRole('button', { name: 'ลองใหม่' })).toBeTruthy();
  });
});
