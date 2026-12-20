// ISK-216: character step 3 as the board UI-E7: the character card on the left, the heading and three panels (ตัวตน / ของติดตัว / ค่าเริ่มต้น) on the right,
// [ยืนยันและเข้าสู่โลก] = onConfirm. Runs on the mock layer (scenario design-e7); the player never sees a karma number (Q-091).
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CharacterScreen } from '../src/CharacterScreen.tsx';
import { installMock, MOCK_TOKEN, mockBaseUrl } from '../src/mock/install.ts';
import { scenarioById } from '../src/mock/scenarios.ts';

let cell = 0;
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

/** The same props the gallery gives the page for a design scenario. */
function openE7(scenario = 'design-e7', onConfirm: () => void = () => {}) {
  const d = scenarioById(scenario).characterDraft!;
  const initial = { step: d.step, name: d.name, personality: d.personality, looks: { avatarId: d.avatarId, traits: (({ extra: _x, ...chips }) => chips)(d.traits), extra: d.extra } };
  return render(<CharacterScreen apiBaseUrl={mockBaseUrl(scenario, `i216-${++cell}`)} token={MOCK_TOKEN} onBack={() => {}} onConfirm={onConfirm} onSessionLost={() => {}} initial={initial} />);
}
const currentStep = () => document.querySelector('.stepper [aria-current="step"]')?.textContent ?? '';
const panel = (name: string) => screen.getByRole('region', { name });

describe('ISK-216', () => {
  it('ISK-216_C1_e7_review: stepper on step 3 with 1-2 done, h1, three panels, 40/40, 30/30, no /100, a conduct word', async () => {
    openE7();
    const h1 = await screen.findByRole('heading', { level: 1, name: 'ตรวจทานก่อนเข้าโลก' });
    expect(h1).toBeTruthy();
    expect(currentStep()).toMatch(/ตรวจทาน/);
    const steps = [...document.querySelectorAll('.stepper__step')];
    expect(steps).toHaveLength(3);
    expect(steps[0]!.classList.contains('stepper__step--done')).toBe(true);
    expect(steps[1]!.classList.contains('stepper__step--done')).toBe(true);
    expect(steps[2]!.classList.contains('stepper__step--done')).toBe(false);

    const who = panel('ตัวตน');
    expect(within(who).getByRole('heading', { level: 2, name: 'ตัวตน' })).toBeTruthy();
    expect(within(who).getByText(/เด็กหนุ่มนักเดินทางผมน้ำตาลตาฟ้า/)).toBeTruthy();
    const gear = panel('ของติดตัว');
    expect(within(gear).getAllByText(/ลูกประคำเงินแห่งเตาผิง/).length).toBeGreaterThan(0);
    expect(within(gear).getByText('สกิลที่เลือก: Blessing of Hearth · ติดตัว · แรงก์ B')).toBeTruthy();
    expect(within(gear).getByText('ฟื้น HP +8 ช่วยคนอื่นใช้ Stamina น้อยลง')).toBeTruthy();
    expect(gear.textContent).not.toContain('มอบสกิล');
    const base = panel('ค่าเริ่มต้น');
    expect(within(base).getByText('40/40')).toBeTruthy();
    expect(within(base).getByText('30/30')).toBeTruthy();
    expect(within(base).getByText('HP')).toBeTruthy();
    expect(within(base).getByText('Stamina')).toBeTruthy();

    // the card on the left: the picture and the name on the banner
    expect(document.querySelector('[data-design=review-card] img')).toBeTruthy();
    expect(within(document.querySelector('[data-design=review-card]') as HTMLElement).getByText('ไค')).toBeTruthy();
    expect(document.querySelector('[data-design=review-main]')).toBeTruthy();
    expect(document.querySelector('[data-design=page]')).toBeTruthy();

    // karma is a word (CharacterView.conduct), never a number or a bar
    expect(document.body.textContent).not.toMatch(/\/100/);
    const word = 'เป็นกลาง';
    const row = within(base).getByText('กรรม').parentElement as HTMLElement;
    expect(within(row).getByText(word)).toBeTruthy();
    expect(row.textContent).not.toMatch(/\d/);
    expect(row.querySelector('.review-bar__track')).toBeNull();
    // the two numeric rows do have a bar
    expect(base.querySelectorAll('.review-bar__track')).toHaveLength(2);
  });

  it('ISK-216_C2_edit_and_back: [แก้ไข] opens step 1 with the name ไค; [ย้อนกลับ] opens step 2', async () => {
    openE7();
    await screen.findByRole('heading', { level: 1, name: 'ตรวจทานก่อนเข้าโลก' });
    fireEvent.click(within(panel('ตัวตน')).getByRole('button', { name: 'แก้ไข' }));
    const name = (await screen.findByLabelText('ชื่อจริง')) as HTMLInputElement;
    expect(name.value).toBe('ไค');
    expect(currentStep()).toMatch(/ตัวตน/);
    cleanup();

    openE7();
    await screen.findByRole('heading', { level: 1, name: 'ตรวจทานก่อนเข้าโลก' });
    fireEvent.click(screen.getByRole('button', { name: 'ย้อนกลับ' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'ของติดตัวจากโลกเดิม' })).toBeTruthy();
    expect(currentStep()).toMatch(/ของติดตัว/);
  });

  it('ISK-216_C3_confirm_once: onConfirm once, no request, a quick second press does not call again', async () => {
    const onConfirm = vi.fn();
    openE7('design-e7', onConfirm);
    await screen.findByRole('heading', { level: 1, name: 'ตรวจทานก่อนเข้าโลก' });
    await screen.findByText('40/40');
    const spy = vi.spyOn(globalThis, 'fetch');
    const button = screen.getByRole('button', { name: 'ยืนยันและเข้าสู่โลก' });
    expect(onConfirm).toHaveBeenCalledTimes(0);
    fireEvent.click(button);
    expect(onConfirm).toHaveBeenCalledTimes(1);
    fireEvent.click(button);
    fireEvent.click(screen.getByRole('button', { name: 'ยืนยันและเข้าสู่โลก' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    await new Promise((r) => setTimeout(r, 30));
    expect(spy).toHaveBeenCalledTimes(0);
  });

  it('ISK-216_C4_note: the lock line says the character can be changed until the game starts', async () => {
    openE7();
    await screen.findByRole('heading', { level: 1, name: 'ตรวจทานก่อนเข้าโลก' });
    expect(screen.getByText('ยังกลับมาแก้ได้ทุกขั้นจนกว่าเกมจะเริ่ม')).toBeTruthy();
    expect(screen.getByText(/🔒/)).toBeTruthy();
    expect(document.body.textContent).not.toContain('ยืนยันแล้วแก้ตัวละครไม่ได้อีก');
  });

  it('ISK-216_C9_review_long: scenario review-long has the long name, the 400-letter description and the 40-letter item name', async () => {
    const draft = scenarioById('review-long').characterDraft!;
    expect([...draft.name]).toHaveLength(40);
    expect([...draft.personality]).toHaveLength(400);
    openE7('review-long');
    await screen.findByRole('heading', { level: 1, name: 'ตรวจทานก่อนเข้าโลก' });
    const who = panel('ตัวตน');
    expect(within(who).getByText(draft.personality)).toBeTruthy();
    expect(within(document.querySelector('[data-design=review-card]') as HTMLElement).getByText(draft.name)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'ยืนยันและเข้าสู่โลก' })).toBeTruthy();
  });
});
