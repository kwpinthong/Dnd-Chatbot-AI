import type { GameView } from '@isekai/protocol';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App.tsx';
import { TOKEN_KEY } from '../src/session.ts';

type Handler = (url: string, init: RequestInit | undefined) => Response | Promise<Response>;

/** Routes are "METHOD /path"; the first matching suffix wins. */
function stubApi(routes: Record<string, Handler>) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith('/health')) return Response.json({ ok: true, db: 'connected' });
    const method = init?.method ?? 'GET';
    const key = Object.keys(routes).find((k) => {
      const [m, p] = k.split(' ');
      return m === method && url.endsWith(p!);
    });
    if (!key) throw new Error(`unexpected request ${method} ${url}`);
    return routes[key]!(url, init);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const callsTo = (fetchMock: ReturnType<typeof stubApi>, method: string, path: string) =>
  fetchMock.mock.calls.filter(([input, init]) => String(input).endsWith(path) && (init?.method ?? 'GET') === method);

const owner = { id: 'm-owner', gameId: 'g-1', name: 'นก' };

function view(patch: Partial<GameView> = {}): GameView {
  return {
    id: 'g-1',
    name: 'เมืองก่อนอุกกาบาต',
    mode: 'online',
    humanGm: false,
    inviteCode: 'K7Q2MX',
    status: 'lobby',
    startedAt: null,
    you: { memberId: owner.id, role: 'player' },
    members: [
      { id: owner.id, name: 'นก', role: 'player', ready: false, hasCharacter: true },
      { id: 'm-bel', name: 'เบล', role: 'player', ready: false, hasCharacter: false },
    ],
    players: { count: 2, min: 2, max: 6 },
    canEditScenario: false,
    startBlockers: ['ยังไม่สร้างตัวละคร: เบล'],
    ...patch,
  };
}

const created = (game: GameView) => ({ token: 'tok-new', expiresAt: '2026-12-22T12:00:00.000Z', member: owner, game });

function openCreateForm() {
  fireEvent.click(screen.getByRole('button', { name: 'สร้างเกมใหม่' }));
}

function fillCreate(values: { gameName?: string; name?: string } = {}) {
  const { gameName = 'เมืองก่อนอุกกาบาต', name = 'นก' } = values;
  // GEN-090 C2: a field tells its error once the creator leaves it, and the button is off while one is wrong.
  for (const [label, value] of [['ชื่อเกม', gameName], ['ชื่อผู้เล่นของคุณ', name]] as const) {
    const input = screen.getByLabelText(label);
    fireEvent.change(input, { target: { value } });
    fireEvent.blur(input);
  }
}

// ISK-209: the create button is in the preview card on the right (the home page's button has the same name)
const submitCreate = () => fireEvent.click(within(document.querySelector<HTMLElement>('[data-design=create-aside]')!).getByRole('button', { name: 'สร้างเกม' }));
const openMore = () => fireEvent.click(screen.getByRole('button', { name: 'ตัวเลือกเพิ่ม' }));

/** Opens the page logged in as the member of `game` (kept token + GET /api/me + GET /api/game). */
function loggedIn(game: GameView, more: Record<string, Handler> = {}) {
  localStorage.setItem(TOKEN_KEY, 'tok-abc');
  const me = game.members.find((m) => m.id === game.you.memberId)!;
  return stubApi({
    'GET /api/me': () => Response.json({ member: { id: me.id, gameId: game.id, name: me.name } }),
    'GET /api/game': () => Response.json(game),
    ...more,
  });
}

describe('Create game + Lobby (GEN-025)', () => {
  beforeEach(() => localStorage.clear());

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it('C1: creates an Online game with a Human GM and opens the lobby with the invite code; the creator is GM', async () => {
    const game = view({
      humanGm: true,
      you: { memberId: owner.id, role: 'gm' },
      members: [{ id: owner.id, name: 'นก', role: 'gm', ready: false, hasCharacter: false }],
      players: { count: 0, min: 2, max: 6 },
      startBlockers: ['ขาดผู้เล่นอีก 2 คน (Online ต้องมีผู้เล่นอย่างน้อย 2 คน)'],
    });
    const fetchMock = stubApi({
      'POST /api/games': () => Response.json(created(game)),
      'GET /api/me': () => Response.json({ member: owner }),
      'GET /api/game': () => Response.json(game),
    });

    render(<App apiBaseUrl="" />);
    openCreateForm();
    fillCreate();
    openMore();
    fireEvent.click(screen.getByLabelText(/มี GM คน/));
    submitCreate();

    expect(await screen.findByText('K7Q-2MX')).toBeTruthy();
    const [call] = callsTo(fetchMock, 'POST', '/api/games');
    expect(JSON.parse(String(call![1]?.body))).toEqual({
      gameName: 'เมืองก่อนอุกกาบาต',
      mode: 'online',
      humanGm: true,
      npcDialogue: 'normal',
      name: 'นก',
    });
    expect(localStorage.getItem(TOKEN_KEY)).toBe('tok-new');
    const list = screen.getByRole('list', { name: 'สมาชิก' });
    expect(within(list).getByText(/GM/)).toBeTruthy();
    expect(screen.getByText('ผู้เล่น 0/6')).toBeTruthy();
  });

  it('C2: Single hides the Human GM choice and sends humanGm false', async () => {
    const game = view({ mode: 'single', players: { count: 1, min: 1, max: 1 }, members: [view().members[0]!] });
    const fetchMock = stubApi({
      'POST /api/games': () => Response.json(created(game)),
      'GET /api/game': () => Response.json(game),
    });

    render(<App apiBaseUrl="" />);
    openCreateForm();
    fillCreate();
    openMore();
    fireEvent.click(screen.getByLabelText(/มี GM คน/));
    fireEvent.click(screen.getByLabelText(/เล่นคนเดียว/));
    expect(screen.queryByLabelText(/มี GM คน/)).toBeNull();
    submitCreate();

    expect(await screen.findByText('ผู้เล่น 1/1')).toBeTruthy();
    const [call] = callsTo(fetchMock, 'POST', '/api/games');
    expect(JSON.parse(String(call![1]?.body))).toMatchObject({ mode: 'single', humanGm: false });
  });

  it('ISK-244: a 429 create_limit is shown under the create button and nothing is kept', async () => {
    stubApi({
      'POST /api/games': () => Response.json({ code: 'create_limit', message: 'สร้างห้องครบ 5 ห้องของวันนี้แล้ว ลองใหม่พรุ่งนี้', retryAt: '2026-12-14T17:00:00.000Z' }, { status: 429 }),
    });

    render(<App apiBaseUrl="" />);
    openCreateForm();
    fillCreate();
    submitCreate();

    expect(await screen.findByText('สร้างห้องครบ 5 ห้องของวันนี้แล้ว ลองใหม่พรุ่งนี้')).toBeTruthy();
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
  });

  it('C5 / ISK-019: every member sees why the game cannot start yet; there is no start button', async () => {
    loggedIn(view());

    render(<App apiBaseUrl="" />);

    // ISK-210: not the owner: the line under the list says everyone is awaited, the row says who has no character
    expect(await screen.findByText(/^รอทุกคนพร้อม \(/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^(เริ่มเกม|เริ่มผจญภัย)$/ })).toBeNull();
    const list = screen.getByRole('list', { name: 'สมาชิก' });
    expect(within(list).getByText(/เบล/).closest('li')!.textContent).toContain('ยังสร้างตัวละครไม่เสร็จ');
  });

  it('ISK-019: the creator sees no kick, new code, delete or start controls either', async () => {
    loggedIn(view());

    render(<App apiBaseUrl="" />);

    expect(await screen.findByText('K7Q-2MX')).toBeTruthy();
    for (const name of [/เตะ/, 'ออกโค้ดใหม่', 'เริ่มเกม', 'ลบเกม']) expect(screen.queryByRole('button', { name })).toBeNull();
  });

  it('C7: a kicked member (session refused) is sent back to the join form and the token is forgotten', async () => {
    localStorage.setItem(TOKEN_KEY, 'tok-abc');
    stubApi({
      'GET /api/me': () => Response.json({ member: { id: 'm-bel', gameId: 'g-1', name: 'เบล' } }),
      'GET /api/game': () => Response.json({ code: 'unauthorized', message: 'ยังไม่ได้เข้าเกม หรือ session หมดอายุ' }, { status: 401 }),
    });

    render(<App apiBaseUrl="" />);

    expect(await screen.findByLabelText('โค้ดเกม')).toBeTruthy();
    await waitFor(() => expect(localStorage.getItem(TOKEN_KEY)).toBeNull());
  });
});
