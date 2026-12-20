// ISK-219: joining a started game, in the shape of the nearest boards (PageLayout + the E5 preview card + a box for the time
// to prepare + the S1 error box). C1-C3 / C5 are unit; C4 / C6 are the shots and the real-use run in e2e/design/ISK-219.design.ts.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LateJoinSetup } from '../src/LateJoinSetup.tsx';
import { Lobby } from '../src/Lobby.tsx';
import { saveLateJoin } from '../src/late-join.ts';
import { installMock, MOCK_TOKEN, mockBaseUrl } from '../src/mock/install.ts';
import { PlayRoom } from '../src/PlayRoom.tsx';
import { scenarioById } from '../src/mock/scenarios.ts';

const noop = () => {};
let uninstall: () => void;
let cell = 0;
const base = (scenario: string) => mockBaseUrl(scenario, `i219-${++cell}`);
const GAME = 'ตำนานเมืองหอนาฬิกา';
const TIME_BOX = 'เข้าร่วมวันที่ 4 · ต้องเกิดภายใน 1 ช่วงเวลา';

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  uninstall = installMock({ timeScale: 0.01, latencyMs: 0 });
});
afterEach(() => {
  cleanup();
  uninstall();
  vi.restoreAllMocks();
  localStorage.clear();
});

function setup(scenario: string, props: { onSessionLost?: () => void; onSpawned?: () => void; onGameList?: () => void } = {}) {
  return render(<LateJoinSetup apiBaseUrl={base(scenario)} token={MOCK_TOKEN} gameName={GAME} onSessionLost={noop} onSpawned={noop} onGameList={noop} {...props} />);
}
/** The character has a draft in the mock, so the page opens on the loot step: the first step is opened from the step bar. */
async function openFirstStep() {
  fireEvent.click(await screen.findByRole('button', { name: /ตัวตน/ }));
  await screen.findByRole('group', { name: 'จุดเด่น' });
}

describe('ISK-219', () => {
  it('ISK-219_C1_late_join_page: h1, the step bar, the preview card and the time box in the aside', async () => {
    setup('late-join');
    await openFirstStep();
    expect(screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent)).toEqual(['เข้าร่วมกลางเกม']);
    expect(screen.getByText(GAME).tagName).toBe('P');
    const nav = screen.getByRole('navigation', { name: 'ขั้นตอนสร้างตัวละคร' });
    expect(nav.querySelector('[aria-current="step"]')?.textContent).toMatch(/ตัวตน/);
    expect(within(nav).getByText('ขั้นที่ 1 / 3')).toBeTruthy();
    const aside = screen.getByRole('complementary');
    expect(within(aside).getByRole('group', { name: 'ตัวอย่างลักษณะภายนอก' })).toBeTruthy();
    expect(within(aside).getByText(TIME_BOX)).toBeTruthy();
    expect(aside.textContent).toContain('ต้องเกิดภายใน 1 ช่วงเวลา');
  });

  it('ISK-219_C2_next_day_and_expired: the old banner stays over a form that still works; an expired seat is the S1 box and no form', async () => {
    // next day: the mark kept from day 4, the game on day 5
    saveLateJoin(MOCK_TOKEN, { day: 4, step: 'character' });
    setup('late-join-next-day');
    expect((await screen.findByRole('status')).textContent).toBe('คุณกำลังเข้าร่วมเกมที่เริ่มไปแล้ว (วันที่ 4)');
    await openFirstStep();
    const name = screen.getByLabelText('ชื่อจริง') as HTMLInputElement;
    expect(name.disabled).toBe(false);
    fireEvent.change(name, { target: { value: 'ลิน' } });
    expect(name.value).toBe('ลิน');
    expect(within(screen.getByRole('complementary')).getByText(TIME_BOX)).toBeTruthy();
    cleanup();
    localStorage.clear();

    // expired: the seat is given back, so the spawn is refused with 401 (the mock server's clock runs 1 s of game time)
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const lost = vi.fn();
    const games = vi.fn();
    setup('late-join-expired', { onSessionLost: lost, onGameList: games });
    await screen.findByRole('list', { name: 'ของติดตัวที่เลือก' });
    fireEvent.click(await screen.findByRole('button', { name: 'ถัดไป: ตรวจทาน' }));
    fireEvent.click(await screen.findByRole('button', { name: 'ยืนยันและเข้าสู่โลก' }));
    const go = await screen.findByRole('button', { name: 'เข้าเมือง' });
    await new Promise((r) => setTimeout(r, 150));
    fireEvent.click(go);
    const box = await screen.findByRole('alert');
    expect(fetchSpy.mock.calls.filter(([u, init]) => String(u).endsWith('/api/game/spawn') && init?.method === 'POST')).toHaveLength(1);
    expect(box.className).toContain('state--error');
    expect(within(box).getByText('หมดเวลาเตรียมตัว กรุณาเข้าร่วมใหม่')).toBeTruthy();
    expect(lost).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('form')).toBeNull();
    expect(screen.queryByRole('navigation', { name: 'ขั้นตอนสร้างตัวละคร' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'เข้าเมือง' })).toBeNull();
    fireEvent.click(within(box).getByRole('button', { name: 'ไปเกมของฉัน' }));
    expect(games).toHaveBeenCalledTimes(1);
  });

  it('ISK-219_C3_journey_to_the_origin_card: every step, confirm, the spawn step, เข้าเมือง, then the card with the panel', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    render(<Lobby apiBaseUrl={base('late-join')} token={MOCK_TOKEN} onSessionLost={noop} pollMs={100} />);
    await openFirstStep();
    expect((screen.getByLabelText('ชื่อจริง') as HTMLInputElement).value).not.toBe('');
    expect((screen.getByLabelText('บุคลิก') as HTMLTextAreaElement).value).not.toBe('');
    fireEvent.click(screen.getByRole('button', { name: 'ถัดไป: ของติดตัว' }));
    await screen.findByRole('list', { name: 'ของติดตัวที่เลือก' });
    fireEvent.click(screen.getByRole('button', { name: 'ถัดไป: ตรวจทาน' }));
    fireEvent.click(await screen.findByRole('button', { name: 'ยืนยันและเข้าสู่โลก' }));
    const go = await screen.findByRole('button', { name: 'เข้าเมือง' });
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('เข้าร่วมกลางเกม');
    expect(fetchSpy.mock.calls.filter(([u, init]) => String(u).endsWith('/api/game/spawn') && init?.method === 'POST')).toHaveLength(0);
    fireEvent.click(go);
    await screen.findByRole('dialog', { name: 'ลูกมือล้างจานประจำร้าน' });
    expect(fetchSpy.mock.calls.filter(([u, init]) => String(u).endsWith('/api/game/spawn') && init?.method === 'POST')).toHaveLength(1);
    // the panel sits beside the card (not inside the dialog)
    const have = await screen.findByRole('region', { name: 'สิ่งที่เจ้ามีตอนนี้' });
    expect(have.getAttribute('data-design')).toBe('origin-have');
  });

  it('ISK-219_C5_ripple: the arrival scenario still shows the newcomer to the old players', async () => {
    expect(scenarioById('late-join-arrival').screens).toEqual(['play-feed', 'play-place']);
    render(<PlayRoom apiBaseUrl={base('late-join-arrival')} token={MOCK_TOKEN} onBack={noop} onGameList={noop} onNeedCharacter={noop} onSessionLost={noop} />);
    const feed = within(await screen.findByRole('region', { name: 'เหตุการณ์ที่นี่' }));
    expect(await feed.findByText(/มีผู้มาใหม่ปรากฏตัวในเมือง: คนแปลกหน้า หญิงผมสั้นสีเงิน/)).toBeTruthy();
    await waitFor(() => expect(screen.queryByText('เข้าร่วมกลางเกม')).toBeNull());
  });
});
