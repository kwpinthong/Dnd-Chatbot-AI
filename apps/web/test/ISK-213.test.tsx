// ISK-213: scenarios design-e5..e9 (the data of the boards UI-E5..E9) so the design comparer can open the character / origin / my-style pages.
import { CONTRACT_SCHEMAS } from '@isekai/protocol/contract';
import { OriginResponse, PlayerStyleResponse } from '@isekai/protocol';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CATEGORY_WORD } from '../src/AppearancePicker.tsx';
import { Gallery } from '../src/dev/Gallery.tsx';
import { installMock } from '../src/mock/install.ts';
import { findRoute, mockHttp } from '../src/mock/http.ts';
import { SCENARIOS, scenarioById } from '../src/mock/scenarios.ts';

const ITEMS = [/ลูกประคำเงินแห่งเตาผิง/, /ปริซึมส่องสัจจะ/, /ชุดสะเดาะกลอนไหมเงา/];
const SKILLS = ['Blessing of Hearth', 'Glare of Truth', 'Shadow Suggestion'];

const call = (scenarioId: string, method: string, path: string, body?: unknown) => {
  const reply = mockHttp(scenarioById(scenarioId), { method, path, ...(body === undefined ? {} : { body }) });
  if (!('status' in reply)) throw new Error('no answer');
  return reply;
};

describe('ISK-213 gallery', () => {
  let uninstall: () => void;
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    uninstall = installMock({ timeScale: 0.01, latencyMs: 0 });
  });
  afterEach(() => {
    cleanup();
    uninstall();
  });
  const open = (screenId: string, scenario: string) => render(<Gallery search={`?screen=${screenId}&scenario=${scenario}&bare=1`} />);
  const currentStep = () => document.querySelector('.stepper [aria-current="step"]')?.textContent ?? '';

  it('ISK-213_C1_scenarios: design-e5..e9 exist, screens character x3, origin-card, my-style', () => {
    const screensOf = (id: string) => SCENARIOS.find((s) => s.id === id)?.screens;
    expect(screensOf('design-e5')).toEqual(['character']);
    expect(screensOf('design-e6')).toEqual(['character']);
    expect(screensOf('design-e7')).toEqual(['character']);
    expect(screensOf('design-e8')).toEqual(['origin-card']);
    expect(screensOf('design-e9')).toEqual(['my-style']);
  });

  it('ISK-213_C2_e5_step1: stepper on step 1, the chips of ไค picked, name ไค', async () => {
    open('character', 'design-e5');
    // sex / age have no chips on the page yet (ISK-214 draws them): the traits the page is given say ชาย / วัยรุ่น
    const draft = scenarioById('design-e5').characterDraft!;
    expect(draft.traits.sex).toBe('male');
    expect(draft.traits.age).toBe('teen');
    const picked = { hairColor: 'น้ำตาล', hairStyle: 'สั้น', eyes: 'ฟ้า', outfit: 'ชุดเดินทาง' } as const;
    await screen.findByRole('button', { name: 'น้ำตาล', pressed: true });
    for (const [category, chip] of Object.entries(picked)) {
      const group = screen.getByRole('group', { name: CATEGORY_WORD[category as keyof typeof picked] });
      expect(within(group).getByRole('button', { name: chip, pressed: true }), chip).toBeTruthy();
    }
    expect(currentStep()).toMatch(/ตัวตน/);
    expect((screen.getByLabelText('ชื่อจริง') as HTMLInputElement).value).toBe('ไค');
    expect((screen.getByLabelText('รายละเอียดเพิ่มเติม') as HTMLInputElement).value).toBe('ชอบพกสมุดบันทึกเล่มเล็ก');
  });

  it('ISK-213_C3_e6_offer: 3 skills + 3 items, the rosary picked, one reroll left', async () => {
    open('character', 'design-e6');
    const skillGroup = await screen.findByRole('radiogroup', { name: 'สกิล' });
    const itemGroup = screen.getByRole('radiogroup', { name: 'ไอเท็ม' });
    const skills = within(skillGroup).getAllByRole('radio');
    const items = within(itemGroup).getAllByRole('radio');
    expect(skills).toHaveLength(3);
    expect(items).toHaveLength(3);
    SKILLS.forEach((name) => expect(within(skillGroup).getByRole('radio', { name: new RegExp(name) })).toBeTruthy());
    ITEMS.forEach((name) => expect(within(itemGroup).getByRole('radio', { name })).toBeTruthy());
    expect((within(itemGroup).getByRole('radio', { name: ITEMS[0]! }) as HTMLInputElement).checked).toBe(true);
    expect((within(itemGroup).getByRole('radio', { name: ITEMS[1]! }) as HTMLInputElement).checked).toBe(false);
    expect((within(itemGroup).getByRole('radio', { name: ITEMS[2]! }) as HTMLInputElement).checked).toBe(false);
    expect(screen.getByRole('button', { name: 'ขอชุดใหม่ (เหลือ 1 ครั้ง)' })).toBeTruthy();
    expect(currentStep()).toMatch(/ของติดตัว/);
  });

  it('ISK-213_C4_e7_review: step 3, the rosary, HP 40/40, no /100', async () => {
    open('character', 'design-e7');
    expect(await screen.findByText('ตรวจทานก่อนเข้าโลก')).toBeTruthy();
    expect(currentStep()).toMatch(/ตรวจทาน/);
    expect(screen.getAllByText(/ลูกประคำเงินแห่งเตาผิง/).length).toBeGreaterThan(0);
    expect(screen.getByText('40/40')).toBeTruthy();
    expect(screen.getByText('30/30')).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/\/100/);
  });

  it('ISK-213_C5_e8_origin: the card of ซากหอคอยใต้จันทร์อำพัน, rare, with its data', async () => {
    open('origin-card', 'design-e8');
    expect(await screen.findByText('ซากหอคอยใต้จันทร์อำพัน')).toBeTruthy();
    expect(screen.getByText(/จุดเกิดหายาก/)).toBeTruthy();
    const origin = OriginResponse.parse(call('design-e8', 'GET', '/api/game/origin').body);
    if (origin.view !== 'player' || !origin.origin) throw new Error('player origin');
    expect(origin.origin.location.id).toBe('library');
    expect(origin.origin.rarity).toEqual({ label: 'จุดเกิดหายาก', oneIn: 3 });
    expect(origin.origin.narration).toBe('เจ้าลืมตาขึ้นบนหน้าผาเหนือหุบเขา แสงจันทร์สีอำพันส่องลงบนมือที่มีรูนเรืองแสง');
    expect(origin.origin.passive).toContain('Blessing of Hearth');
    expect(origin.origin.passive).toContain('ติดตัว · ฟื้น HP +8');
    const character = (call('design-e8', 'GET', '/api/game/character').body as { character: { statuses: { label: string; kind: string }[] } }).character;
    expect(character.statuses.map((s) => s.label)).toEqual(['อวยพร']);
    expect(character.statuses[0]!.kind).toBe('buff');
    expect((call('design-e8', 'GET', '/api/game/companions').body as { companions: unknown[] }).companions).toEqual([]);
    expect((call('design-e8', 'GET', '/api/game/timeline').body as { at: { day: number } }).at.day).toBe(1);
  });

  it('ISK-213_C5_e9_style: any code shows the 3 items of the mock (3/2/1 games, on/on/off), not the empty state', async () => {
    const style = PlayerStyleResponse.parse(call('design-e9', 'POST', '/api/style', { playerCode: 'x' }).body).style!;
    expect(style.items.map((i) => [i.label, i.games, i.enabled])).toEqual([
      ['ชอบบรรยายฉากยาว', 3, true],
      ['NPC พูดสุภาพแบบโบราณ', 2, true],
      ['ไม่ชอบมุกตลกตอนต่อสู้', 1, false],
    ]);
    open('my-style', 'design-e9');
    fireEvent.change(await screen.findByLabelText('รหัสผู้เล่น'), { target: { value: 'รหัสอะไรก็ได้' } });
    fireEvent.click(screen.getByRole('button', { name: 'ดูสไตล์' }));
    expect(await screen.findByRole('heading', { name: 'สิ่งที่ AI จำได้ 3 ข้อ' })).toBeTruthy();
    expect(screen.queryByText('ยังไม่มีสไตล์ที่เก็บ')).toBeNull();
    expect(within(screen.getByRole('list', { name: 'สิ่งที่ AI จำได้' })).getAllByRole('listitem')).toHaveLength(3);
  });

  it('ISK-213_C5_e9_routes: item on/off, item delete and style delete answer', () => {
    const item = call('design-e9', 'PUT', '/api/style/item', { playerCode: 'x', verb: 'ชอบบรรยายฉากยาว', enabled: false });
    const del = call('design-e9', 'POST', '/api/style/item/delete', { playerCode: 'x', verb: 'ชอบบรรยายฉากยาว' });
    const all = call('design-e9', 'POST', '/api/style/delete', { playerCode: 'x' });
    for (const [reply, method, path] of [[item, 'PUT', '/api/style/item'], [del, 'POST', '/api/style/item/delete'], [all, 'POST', '/api/style/delete']] as const) {
      expect(reply.status, path).toBe(200);
      const route = findRoute(method, path)!;
      expect(CONTRACT_SCHEMAS[route.response!].safeParse(reply.body).success, path).toBe(true);
    }
    expect(PlayerStyleResponse.parse(all.body).style).toBeNull();
  });
});
