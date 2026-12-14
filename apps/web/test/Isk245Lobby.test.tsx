// ISK-245: in the lobby the Human GM opens the scenario editor ('แก้ฉาก'), loads it with GET and saves it with PUT.
import { defaultScenario, type GameView } from '@isekai/protocol';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App.tsx';
import { TOKEN_KEY } from '../src/session.ts';

type Handler = (url: string, init: RequestInit | undefined) => Response | Promise<Response>;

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

const gm = { id: 'm-gm', name: 'ต้น' };

function view(patch: Partial<GameView> = {}): GameView {
  return {
    id: 'g-1',
    name: 'ห้องทดสอบ',
    mode: 'online',
    humanGm: true,
    inviteCode: 'K7Q2MX',
    status: 'lobby',
    startedAt: null,
    you: { memberId: gm.id, role: 'gm' },
    members: [{ id: gm.id, name: gm.name, role: 'gm', ready: false, hasCharacter: false }],
    players: { count: 0, min: 2, max: 6 },
    canEditScenario: true,
    startBlockers: [],
    ...patch,
  };
}

const SERVER_NPC = 'ชื่อ NPC จากเซิร์ฟเวอร์';

function stored() {
  const scenario = defaultScenario();
  scenario.npcs[0]!.name = SERVER_NPC;
  return scenario;
}

function loggedIn(game: GameView, extra: Record<string, Handler> = {}) {
  localStorage.setItem(TOKEN_KEY, 'tok-gm');
  return stubApi({
    'GET /api/me': () => Response.json({ member: { id: game.you.memberId, gameId: game.id, name: gm.name } }),
    'GET /api/game/scenario': () => Response.json({ scenario: stored(), locked: false }),
    'GET /api/game': () => Response.json(game),
    ...extra,
  });
}

const openNpc = async () => {
  fireEvent.click(await screen.findByRole('button', { name: 'แก้ฉาก' }));
  await screen.findByRole('region', { name: 'แก้ scenario' });
  fireEvent.click(screen.getByRole('tab', { name: 'NPC' }));
  return screen.getAllByRole('group', { name: /^NPC / })[0]!;
};

describe('ISK-245 lobby: GM edits the scenario', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    localStorage.clear();
    sessionStorage.clear();
  });

  it('ISK-245_C6_lobby_edit_button', async () => {
    // GM: the button 'แก้ฉาก' (no 'ดู scenario'); the editor shows the NPC from GET.
    const saved: unknown[] = [];
    const fetchMock = loggedIn(view(), {
      'PUT /api/game/scenario': (_url, init) => {
        const body = JSON.parse(String(init!.body)) as { scenario: unknown };
        saved.push(body.scenario);
        return Response.json({ scenario: body.scenario, locked: false });
      },
    });
    render(<App apiBaseUrl="" />);
    expect(await screen.findByRole('button', { name: 'แก้ฉาก' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'ดู scenario' })).toBeNull();
    const npc = await openNpc();
    expect(callsTo(fetchMock, 'GET', '/api/game/scenario')).toHaveLength(1);
    expect((within(npc).getByLabelText('ชื่อจริง') as HTMLInputElement).value).toBe(SERVER_NPC);

    // Save: PUT carries the edit and the page says so.
    fireEvent.change(within(npc).getByLabelText('นิสัย'), { target: { value: 'ใจเย็นมาก' } });
    fireEvent.click(screen.getByRole('button', { name: 'บันทึก' }));
    expect((await screen.findByRole('status')).textContent).toContain('บันทึกแล้ว');
    expect(callsTo(fetchMock, 'PUT', '/api/game/scenario')).toHaveLength(1);
    expect((saved[0] as ReturnType<typeof defaultScenario>).npcs[0]).toMatchObject({ name: SERVER_NPC, personality: 'ใจเย็นมาก' });
    cleanup();

    // A refused save shows the server's message under the field of its path.
    loggedIn(view(), {
      'PUT /api/game/scenario': () =>
        Response.json({ code: 'invalid_input', message: 'ฉากไม่ถูกต้อง', fields: { 'npcs.0.name': 'ชื่อนี้ห้ามซ้ำ' } }, { status: 400 }),
    });
    render(<App apiBaseUrl="" />);
    const again = await openNpc();
    expect(within(again).queryByText('ชื่อนี้ห้ามซ้ำ')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'บันทึก' }));
    await waitFor(() => expect(within(again).getByText('ชื่อนี้ห้ามซ้ำ')).toBeTruthy());
    expect(screen.queryByText('บันทึกแล้ว')).toBeNull();
    cleanup();

    // A player of the same game: no button, the scenario is never requested.
    const player = loggedIn(view({ you: { memberId: 'm-nok', role: 'player' }, canEditScenario: false, members: [{ id: 'm-nok', name: 'นก', role: 'player', ready: false, hasCharacter: false }] }));
    render(<App apiBaseUrl="" />);
    expect(await screen.findByText(/ห้องทดสอบ/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'แก้ฉาก' })).toBeNull();
    expect(callsTo(player, 'GET', '/api/game/scenario')).toHaveLength(0);
  });
});
