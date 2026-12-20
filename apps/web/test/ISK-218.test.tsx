// ISK-218: "สไตล์ของฉัน" as the board UI-E9: the list on the left (one switch + label + "จาก n เกม" + a bin per item), the cards on the right
// (player code, opt-out, "AI ใช้ข้อมูลนี้อย่างไร", "ลบทั้งหมด"). Runs on the mock layer (scenario design-e9 / my-style-*); a few calls are
// answered here to change the server's answer (another code, a 500). The request bodies use `playerCode` (the ISK-235 routes), never a URL.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installMock, mockBaseUrl } from '../src/mock/install.ts';
import { MyStyle } from '../src/MyStyle.tsx';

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

type Call = { method: string; path: string; body: Record<string, unknown> | undefined };
/** Records every call; `answer` may replace the reply of one call (undefined = the mock's own answer). */
function spyFetch(answer?: (call: Call) => Response | undefined) {
  const real = window.fetch;
  const calls: Call[] = [];
  window.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const call: Call = { method: init?.method ?? 'GET', path: new URL(url).pathname, body: typeof init?.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : undefined };
    calls.push(call);
    return answer?.(call) ?? real(input, init);
  }) as typeof fetch;
  return calls;
}

const open = (scenario = 'design-e9') => render(<MyStyle apiBaseUrl={mockBaseUrl(scenario, `i218-${++cell}`)} />);
const main = () => document.querySelector('[data-design=style-main]') as HTMLElement;
const aside = () => document.querySelector('[data-design=style-aside]') as HTMLElement;
async function lookUp(code = 'abc') {
  fireEvent.change(screen.getByLabelText('รหัสผู้เล่น'), { target: { value: code } });
  fireEvent.click(screen.getByRole('button', { name: 'ดูสไตล์' }));
}
const rows = () => [...main().querySelectorAll('li')];
const callsTo = (calls: Call[], method: string, path: string) => calls.filter((c) => c.method === method && c.path === path);

describe('ISK-218', () => {
  it('ISK-218_C1_open: the left box asks for the code, the aside holds the code card, nothing is stored', () => {
    open();
    expect(within(main()).getByText('ใส่รหัสผู้เล่นเพื่อดูสไตล์')).toBeTruthy();
    expect(within(main()).getByRole('heading', { level: 1, name: 'สไตล์ของฉัน' })).toBeTruthy();
    expect(within(aside()).getByLabelText('รหัสผู้เล่น')).toBeTruthy();
    expect(within(aside()).getByRole('button', { name: 'ดูสไตล์' })).toBeTruthy();
    expect(main().querySelector('input')).toBeNull();
    expect(document.querySelector('[data-design=page]')).toBeTruthy();
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });

  it('ISK-218_C2_list: three rows, "จาก n เกม", the third switch off, no English tag, the code card stays, another code reloads, no storage', async () => {
    const calls = spyFetch((c) =>
      c.path === '/api/style' && c.body?.playerCode === 'xyz'
        ? Response.json({ style: { verbs: [], summary: 'x', items: [{ verb: 'observe', label: 'ชอบสังเกต', games: 4, enabled: true }] }, optOut: false })
        : undefined,
    );
    open();
    await lookUp('abc');
    expect(await screen.findByRole('heading', { level: 2, name: 'สิ่งที่ AI จำได้ 3 ข้อ' })).toBeTruthy();
    expect(callsTo(calls, 'POST', '/api/style')).toEqual([{ method: 'POST', path: '/api/style', body: { playerCode: 'abc' } }]);
    expect(rows()).toHaveLength(3);
    expect(within(rows()[0]!).getByText('ชอบบรรยายฉากยาว')).toBeTruthy();
    expect(within(rows()[0]!).getByText('จาก 3 เกม')).toBeTruthy();
    expect(within(rows()[2]!).getByText('จาก 1 เกม')).toBeTruthy();
    expect(screen.getByRole('switch', { name: 'ชอบบรรยายฉากยาว' }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByRole('switch', { name: 'ไม่ชอบมุกตลกตอนต่อสู้' }).getAttribute('aria-checked')).toBe('false');
    expect(screen.queryByText('describe')).toBeNull();
    expect(document.body.textContent).not.toContain('formal-speech');
    expect(within(aside()).getByLabelText('รหัสผู้เล่น')).toBeTruthy();
    expect(JSON.stringify({ ...localStorage })).not.toContain('abc');
    expect(JSON.stringify({ ...sessionStorage })).not.toContain('abc');

    await lookUp('xyz');
    expect(await screen.findByRole('heading', { level: 2, name: 'สิ่งที่ AI จำได้ 1 ข้อ' })).toBeTruthy();
    expect(callsTo(calls, 'POST', '/api/style').map((c) => c.body)).toEqual([{ playerCode: 'abc' }, { playerCode: 'xyz' }]);
    expect(rows()).toHaveLength(1);
    expect(screen.queryByText('ชอบบรรยายฉากยาว')).toBeNull();
    expect(JSON.stringify({ ...localStorage })).not.toContain('abc');
    expect(JSON.stringify({ ...sessionStorage })).not.toContain('abc');
    expect(JSON.stringify({ ...localStorage })).not.toContain('xyz');
  });

  it('ISK-218_C3_switch: off sends the verb and stays off; a 500 puts it back with a message', async () => {
    let fail = false;
    const calls = spyFetch((c) => (fail && c.method === 'PUT' && c.path === '/api/style/item' ? Response.json({ error: 'boom' }, { status: 500 }) : undefined));
    open();
    await lookUp('abc');
    await screen.findByRole('heading', { name: 'สิ่งที่ AI จำได้ 3 ข้อ' });
    fireEvent.click(screen.getByRole('switch', { name: 'ชอบบรรยายฉากยาว' }));
    await waitFor(() => expect(callsTo(calls, 'PUT', '/api/style/item')).toHaveLength(1));
    expect(callsTo(calls, 'PUT', '/api/style/item')[0]!.body).toEqual({ playerCode: 'abc', verb: 'describe', enabled: false });
    await waitFor(() => expect(screen.getByRole('switch', { name: 'ชอบบรรยายฉากยาว' }).getAttribute('aria-checked')).toBe('false'));
    expect(screen.queryByRole('alert')).toBeNull();

    fail = true;
    fireEvent.click(screen.getByRole('switch', { name: 'NPC พูดสุภาพแบบโบราณ' }));
    await waitFor(() => expect(callsTo(calls, 'PUT', '/api/style/item')).toHaveLength(2));
    expect(callsTo(calls, 'PUT', '/api/style/item')[1]!.body).toEqual({ playerCode: 'abc', verb: 'formal-speech', enabled: false });
    expect((await screen.findByRole('alert')).textContent).toContain('ติดต่อ server ไม่ได้');
    expect(screen.getByRole('switch', { name: 'NPC พูดสุภาพแบบโบราณ' }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByRole('switch', { name: 'ชอบบรรยายฉากยาว' }).getAttribute('aria-checked')).toBe('false');
  });

  it('ISK-218_C4_delete_item: the bin sends the verb and the row is gone', async () => {
    const calls = spyFetch();
    open();
    await lookUp('abc');
    await screen.findByRole('heading', { name: 'สิ่งที่ AI จำได้ 3 ข้อ' });
    fireEvent.click(screen.getByRole('button', { name: 'ลบ ชอบบรรยายฉากยาว' }));
    expect(await screen.findByRole('heading', { name: 'สิ่งที่ AI จำได้ 2 ข้อ' })).toBeTruthy();
    expect(callsTo(calls, 'POST', '/api/style/item/delete')).toEqual([{ method: 'POST', path: '/api/style/item/delete', body: { playerCode: 'abc', verb: 'describe' } }]);
    expect(screen.queryByText('ชอบบรรยายฉากยาว')).toBeNull();
    expect(rows()).toHaveLength(2);
  });

  it('ISK-218_C5_delete_all: asks first; cancel sends nothing and keeps the list; confirm deletes and shows the empty box', async () => {
    const calls = spyFetch();
    open();
    await lookUp('abc');
    await screen.findByRole('heading', { name: 'สิ่งที่ AI จำได้ 3 ข้อ' });
    fireEvent.click(within(aside()).getByRole('button', { name: 'ลบความจำทั้งหมด' }));
    expect(screen.getByRole('alertdialog')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'ยกเลิก' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(callsTo(calls, 'POST', '/api/style/delete')).toHaveLength(0);
    expect(rows()).toHaveLength(3);

    fireEvent.click(within(aside()).getByRole('button', { name: 'ลบความจำทั้งหมด' }));
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'ลบเลย' }));
    expect(await within(main()).findByText('ยังไม่มีสไตล์ที่เก็บ')).toBeTruthy();
    expect(callsTo(calls, 'POST', '/api/style/delete')).toEqual([{ method: 'POST', path: '/api/style/delete', body: { playerCode: 'abc' } }]);
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(rows()).toHaveLength(0);
  });

  it('ISK-218_C6_states: empty box, error box with retry, opt-out switch between the code card and the how-card', async () => {
    // an empty answer (style null, and a style with no items) is the empty box
    const mock = window.fetch;
    open('my-style-empty');
    await lookUp();
    expect(await within(main()).findByText('ยังไม่มีสไตล์ที่เก็บ')).toBeTruthy();
    cleanup();

    spyFetch((c) => (c.path === '/api/style' ? Response.json({ style: { verbs: [], summary: '', items: [] }, optOut: false }) : undefined));
    open('my-style-data');
    await lookUp();
    expect(await within(main()).findByText('ยังไม่มีสไตล์ที่เก็บ')).toBeTruthy();
    cleanup();
    window.fetch = mock;

    const errorCalls = spyFetch();
    open('my-style-error');
    await lookUp();
    const alert = await within(main()).findByRole('alert');
    expect(alert).toBeTruthy();
    fireEvent.click(within(alert).getByRole('button', { name: 'ลองใหม่' }));
    await waitFor(() => expect(callsTo(errorCalls, 'POST', '/api/style')).toHaveLength(2));
    await within(main()).findByRole('alert');
    cleanup();
    window.fetch = mock;

    const calls = spyFetch((c) => (c.method === 'PUT' && c.path === '/api/style/opt-out' ? Response.json({ style: null, optOut: true }) : undefined));
    open('my-style-data');
    await lookUp('abc');
    const optOut = await screen.findByRole('switch', { name: 'ไม่ให้เก็บสไตล์ฉัน' });
    expect(within(aside()).getByRole('switch', { name: 'ไม่ให้เก็บสไตล์ฉัน' })).toBe(optOut);
    const code = within(aside()).getByLabelText('รหัสผู้เล่น');
    const how = within(aside()).getByRole('heading', { name: 'AI ใช้ข้อมูลนี้อย่างไร' });
    expect(code.compareDocumentPosition(optOut) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(optOut.compareDocumentPosition(how) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(optOut);
    await waitFor(() => expect(callsTo(calls, 'PUT', '/api/style/opt-out')).toHaveLength(1));
    expect(callsTo(calls, 'PUT', '/api/style/opt-out')[0]!.body).toEqual({ playerCode: 'abc', optOut: true });
    await waitFor(() => expect((screen.getByRole('switch', { name: 'ไม่ให้เก็บสไตล์ฉัน' }) as HTMLInputElement).checked).toBe(true));
  });
});
