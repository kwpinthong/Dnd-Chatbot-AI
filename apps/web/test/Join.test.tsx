import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App.tsx';
import { loadKnownTokens, TOKEN_KEY } from '../src/session.ts';

const member = { id: 'm-1', gameId: 'g-1', name: 'นก' };
const joined = { token: 'tok-abc', expiresAt: '2026-12-21T12:00:00.000Z', created: true, member };

type Handler = (url: string, init: RequestInit | undefined) => Response | Promise<Response>;

function stubApi(routes: Record<string, Handler>) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith('/health')) return Response.json({ ok: true, db: 'connected' });
    const path = Object.keys(routes).find((p) => url.endsWith(p));
    if (!path) throw new Error(`unexpected request ${url}`);
    return routes[path]!(url, init);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const callsTo = (fetchMock: ReturnType<typeof stubApi>, path: string) =>
  fetchMock.mock.calls.filter(([input]) => String(input).endsWith(path));

function fillAndSubmit(values: { inviteCode?: string; name?: string }) {
  const { inviteCode = 'K7Q2MX', name = 'นก' } = values;
  // GEN-090 C2: a field tells its error once the player leaves it, and the button is off while one is wrong.
  for (const [label, value] of [['โค้ดเกม', inviteCode], ['ชื่อที่เพื่อนจะเห็น', name]] as const) {
    const input = screen.getByLabelText(label);
    fireEvent.change(input, { target: { value } });
    fireEvent.blur(input);
  }
  fireEvent.click(screen.getByRole('button', { name: 'เข้าร่วม' }));
}

describe('Join page', () => {
  beforeEach(() => localStorage.clear());

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it('C1: joins with code + name (ISK-259: no PIN), keeps the session and shows the member', async () => {
    const fetchMock = stubApi({ '/api/join': () => Response.json(joined) });

    render(<App apiBaseUrl="" />);
    fillAndSubmit({});

    expect(await within(await screen.findByRole('banner')).findByRole('button', { name: 'นก' })).toBeTruthy();
    expect(screen.getByText(/นก/)).toBeTruthy();
    const [call] = callsTo(fetchMock, '/api/join');
    expect(call![1]?.method).toBe('POST');
    expect(JSON.parse(String(call![1]?.body))).toEqual({ inviteCode: 'K7Q2MX', name: 'นก' });
    expect(localStorage.getItem(TOKEN_KEY)).toBe('tok-abc');
  });

  it('C5: shows "ไม่พบเกม" at the invite code field', async () => {
    stubApi({
      '/api/join': () =>
        Response.json({ code: 'game_not_found', message: 'ไม่พบเกมจากโค้ดนี้ ตรวจตัวอักษรอีกครั้ง' }, { status: 404 }),
    });

    render(<App apiBaseUrl="" />);
    fillAndSubmit({ inviteCode: 'ZZZZZZ' });

    expect(await screen.findByText(/ไม่พบเกม/)).toBeTruthy();
    expect(screen.getByLabelText('โค้ดเกม').getAttribute('aria-invalid')).toBe('true');
  });

  // GEN-025: a full game, a started game and a kicked name are refused and stay logged out. ISK-016: any other code
  // says the web's own words; ISK-030: a full game and a kicked name show the server's message.
  it.each([
    ['game_full', 409, 'เกมเต็ม (ผู้เล่นครบ 4 คนแล้ว)', 'เกมเต็ม (ผู้เล่นครบ 4 คนแล้ว)'],
    ['game_started', 409, 'เกมนี้เริ่มไปแล้ว รับคนเพิ่มไม่ได้', 'เข้าร่วมไม่ได้ ลองใหม่ภายหลัง'],
    ['kicked', 403, 'ชื่อนี้ถูกเจ้าของเกมเชิญออกแล้ว เข้าเกมนี้อีกไม่ได้', 'ชื่อนี้ถูกเจ้าของเกมเชิญออกแล้ว เข้าเกมนี้อีกไม่ได้'],
  ])('GEN-025: shows the %s message and stays logged out', async (code, status, message, shown) => {
    stubApi({ '/api/join': () => Response.json({ code, message }, { status }) });

    render(<App apiBaseUrl="" />);
    fillAndSubmit({});

    expect(await screen.findByText(shown)).toBeTruthy();
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
  });

  it('C6: an empty name is flagged at its field without calling the server', async () => {
    const fetchMock = stubApi({ '/api/join': () => Response.json(joined) });

    render(<App apiBaseUrl="" />);
    fillAndSubmit({ name: '' });

    expect(await screen.findByText('กรุณาใส่ชื่อผู้เล่น')).toBeTruthy();
    expect(screen.getByLabelText('ชื่อที่เพื่อนจะเห็น').getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByLabelText('โค้ดเกม').getAttribute('aria-invalid')).toBe('false');
    expect(callsTo(fetchMock, '/api/join')).toHaveLength(0);
  });

  it('C6: shows the field errors the server sends back', async () => {
    stubApi({
      '/api/join': () =>
        Response.json(
          { code: 'invalid_input', message: 'ข้อมูลไม่ถูกต้อง', fields: { name: 'ชื่อยาวได้ไม่เกิน 32 ตัวอักษร' } },
          { status: 400 },
        ),
    });

    render(<App apiBaseUrl="" />);
    fillAndSubmit({});

    expect(await screen.findByText('ชื่อยาวได้ไม่เกิน 32 ตัวอักษร')).toBeTruthy();
    expect(screen.getByLabelText('ชื่อที่เพื่อนจะเห็น').getAttribute('aria-invalid')).toBe('true');
  });

  it('C7: a kept session is checked with GET /api/me and the page opens logged in', async () => {
    localStorage.setItem(TOKEN_KEY, 'tok-abc');
    const fetchMock = stubApi({ '/api/me': () => Response.json({ member }) });

    render(<App apiBaseUrl="https://api.isekai.example" />);

    expect(await within(await screen.findByRole('banner')).findByRole('button', { name: 'นก' })).toBeTruthy();
    const [call] = callsTo(fetchMock, '/api/me');
    expect(String(call![0])).toBe('https://api.isekai.example/api/me');
    expect(new Headers(call![1]?.headers).get('authorization')).toBe('Bearer tok-abc');
    expect(screen.queryByLabelText('โค้ดเกม')).toBeNull();
  });

  it('C7: an expired session falls back to the join form and forgets the token', async () => {
    localStorage.setItem(TOKEN_KEY, 'tok-old');
    stubApi({
      '/api/me': () => Response.json({ code: 'unauthorized', message: 'session หมดอายุ' }, { status: 401 }),
    });

    render(<App apiBaseUrl="" />);

    expect(await screen.findByLabelText('โค้ดเกม')).toBeTruthy();
    await waitFor(() => expect(localStorage.getItem(TOKEN_KEY)).toBeNull());
  });

  it('GEN-112: leaving the game only leaves the screen: join form again, no logout call, the game stays on the list', async () => {
    localStorage.setItem(TOKEN_KEY, 'tok-abc');
    const fetchMock = stubApi({
      '/api/me': () => Response.json({ member }),
      '/api/logout': () => new Response(null, { status: 204 }),
    });

    render(<App apiBaseUrl="" />);
    fireEvent.click(await within(await screen.findByRole('banner')).findByRole('button', { name: 'นก' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'ออกจากห้อง' }));

    expect(await screen.findByLabelText('โค้ดเกม')).toBeTruthy();
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
    expect(callsTo(fetchMock, '/api/logout')).toHaveLength(0);
    expect(loadKnownTokens()).toEqual(['tok-abc']);
  });
});
