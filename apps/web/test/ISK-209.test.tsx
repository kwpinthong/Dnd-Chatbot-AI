// ISK-209: create game page E2 (heading left, form right of it, game preview card + create button on the right, extra options folded).
import { SCENARIO_DAYS } from '@isekai/protocol';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CreateGameForm } from '../src/CreateGameForm.tsx';
import { mockHttp } from '../src/mock/http.ts';
import { SCENARIOS } from '../src/mock/scenarios.ts';

const LIMIT_MESSAGE = 'สร้างห้องครบ 5 ห้องของวันนี้แล้ว ลองใหม่พรุ่งนี้';
const scenario = (id: string) => SCENARIOS.find((s) => s.id === id)!;
const aside = (container: HTMLElement) => container.querySelector<HTMLElement>('[data-design=create-aside]')!;
const type = (label: string, value: string) => {
  const input = screen.getByLabelText(label);
  fireEvent.change(input, { target: { value } });
  fireEvent.blur(input);
};

describe('ISK-209 create game page', () => {
  beforeEach(() => sessionStorage.clear());
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    sessionStorage.clear();
  });

  it('ISK-209_C1_visible_and_folded', () => {
    render(<CreateGameForm apiBaseUrl="" onCreated={() => {}} onBack={() => {}} />);
    expect(screen.getByLabelText('ชื่อเกม')).toBeTruthy();
    for (const tone of ['นิยายแฟนตาซีร่วมสมัย', 'ตำนานโบราณ ภาษาสูง', 'ขี้เล่น เป็นกันเอง']) expect(screen.getByRole('radio', { name: new RegExp(tone) })).toBeTruthy();
    for (const level of ['น้อย', 'ปกติ', 'เยอะ']) expect(screen.getByRole('radio', { name: new RegExp(`^${level}`) })).toBeTruthy();
    expect(screen.getByLabelText('ชื่อผู้เล่นของคุณ')).toBeTruthy();
    const keep = screen.getByRole('switch', { name: 'เก็บสไตล์ของฉันจากเกมนี้ ให้ AI เล่าเรื่องแบบที่ชอบ' }) as HTMLInputElement;
    expect(keep.checked).toBe(true);
    expect(screen.queryByLabelText(/create code|รหัสสร้างเกม/i)).toBeNull();
    expect(screen.queryByLabelText(/pin/i)).toBeNull();
    expect(document.body.textContent).not.toMatch(/create code|รหัสสร้างเกม|PIN/i);

    // folded until 'ตัวเลือกเพิ่ม' is pressed
    const folded = () => [screen.queryByRole('radio', { name: /เล่นคนเดียว/ }), screen.queryByLabelText(/มี GM คน/), screen.queryByLabelText(/รหัสผู้เล่นของคุณ/), screen.queryByRole('switch', { name: 'ความทรงจำจากเกมก่อน' })];
    expect(folded().every((el) => el === null)).toBe(true);
    const more = screen.getByRole('button', { name: 'ตัวเลือกเพิ่ม' });
    expect(more.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(more);
    expect(more.getAttribute('aria-expanded')).toBe('true');
    expect(folded().every((el) => el !== null)).toBe(true);

    fireEvent.click(screen.getByLabelText(/มี GM คน/));
    expect((screen.getByLabelText(/มี GM คน/) as HTMLInputElement).checked).toBe(true);
    expect(screen.queryByRole('button', { name: /scenario|ฉาก/i })).toBeNull();
  });

  it('ISK-209_C2_preview_follows_form', () => {
    const { container } = render(<CreateGameForm apiBaseUrl="" onCreated={() => {}} onBack={() => {}} />);
    type('ชื่อเกม', 'หุบเขาเถ้าถ่าน');
    fireEvent.click(screen.getByRole('radio', { name: /ขี้เล่น เป็นกันเอง/ }));
    const card = within(aside(container));
    expect(card.getByText('หุบเขาเถ้าถ่าน')).toBeTruthy();
    expect(card.getByText('ขี้เล่น เป็นกันเอง')).toBeTruthy();
    expect(card.getByText('2–6 คน')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'ตัวเลือกเพิ่ม' }));
    fireEvent.click(screen.getByRole('radio', { name: /เล่นคนเดียว/ }));
    expect(card.getByText('1 คน')).toBeTruthy();
    expect(card.queryByText('2–6 คน')).toBeNull();
  });

  it('ISK-209_C3_limit_under_button_then_created', async () => {
    const design = scenario('design-e2');
    const request = { gameName: 'หุบเขาเถ้าถ่าน', mode: 'online', humanGm: false, npcDialogue: 'normal', tone: 'A', name: 'ไค' };
    const limit = mockHttp(design, { method: 'POST', path: '/api/games', body: request }) as { status: number; body: unknown };
    expect(limit.status).toBe(429);
    const created = mockHttp(scenario('create-filled'), { method: 'POST', path: '/api/games', body: request }) as { status: number; body: unknown };
    expect(created.status).toBe(200);
    const answers = [limit, created];
    const fetchMock = vi.fn(async () => {
      const a = answers.shift()!;
      return Response.json(a.body, { status: a.status });
    });
    vi.stubGlobal('fetch', fetchMock);
    const onCreated = vi.fn();
    const { container } = render(<CreateGameForm apiBaseUrl="" onCreated={onCreated} onBack={() => {}} draft={design.createDraft!} />);
    const card = within(aside(container));
    const create = card.getByRole('button', { name: 'สร้างเกม' });
    fireEvent.click(create);
    const alert = await card.findByRole('alert');
    expect(alert.textContent).toBe(LIMIT_MESSAGE);
    expect(create.compareDocumentPosition(alert) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(onCreated).not.toHaveBeenCalled();
    expect((screen.getByLabelText('ชื่อเกม') as HTMLInputElement).value).toBe('หุบเขาเถ้าถ่าน');
    expect((screen.getByLabelText('ชื่อผู้เล่นของคุณ') as HTMLInputElement).value).toBe('ไค');

    fireEvent.click(card.getByRole('button', { name: 'สร้างเกม' }));
    await waitFor(() => expect(onCreated).toHaveBeenCalledTimes(1));
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(card.queryByText(LIMIT_MESSAGE)).toBeNull();
  });

  it('ISK-209_C4_post_body_unchanged', async () => {
    const filled = scenario('create-filled');
    const created = mockHttp(filled, { method: 'POST', path: '/api/games', body: { ...filled.createDraft!.values } }) as { status: number; body: unknown };
    expect(created.status).toBe(200);
    const fetchMock = vi.fn(async () => Response.json(created.body, { status: created.status }));
    vi.stubGlobal('fetch', fetchMock);
    const onCreated = vi.fn();
    const { container } = render(<CreateGameForm apiBaseUrl="" onCreated={onCreated} onBack={() => {}} draft={filled.createDraft!} />);
    fireEvent.click(within(aside(container)).getByRole('button', { name: 'สร้างเกม' }));
    await waitFor(() => expect(onCreated).toHaveBeenCalledTimes(1));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const calls = fetchMock.mock.calls as unknown as [string, RequestInit][];
    const sent = JSON.parse(String(calls[0]![1].body)) as Record<string, unknown>;
    for (const key of ['createCode', 'scenario', 'pin']) expect(sent).not.toHaveProperty(key);
    // the body POST /api/games sent after ISK-244 + ISK-259: the draft's own values, nothing else (default keep-style, no player code, no memory)
    expect(sent).toEqual({ ...filled.createDraft!.values, humanGm: true });
  });

  it('ISK-209_C10_lead_line', () => {
    render(<CreateGameForm apiBaseUrl="" onCreated={() => {}} onBack={() => {}} />);
    const h1 = screen.getByRole('heading', { level: 1, name: 'สร้างเกมใหม่' });
    const lead = screen.getByText('เกมใช้เวลา 12 วันในโลก ตั้งค่าแล้วแก้ไม่ได้หลังสร้างเกม');
    expect(h1.compareDocumentPosition(lead) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(lead.textContent).toBe(`เกมใช้เวลา ${SCENARIO_DAYS} วันในโลก ตั้งค่าแล้วแก้ไม่ได้หลังสร้างเกม`);
  });
});
