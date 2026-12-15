// ISK-206: scenarios design-e1..e4 (the data of the boards UI-E1..E4) so the design comparer can open the entry pages.
import { CONTRACT_SCHEMAS } from '@isekai/protocol/contract';
import { GameView } from '@isekai/protocol';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Gallery } from '../src/dev/Gallery.tsx';
import { SCREEN_VIEWS } from '../src/dev/screens.tsx';
import { installMock } from '../src/mock/install.ts';
import { findRoute, mockHttp } from '../src/mock/http.ts';
import { SCENARIOS, scenarioById } from '../src/mock/scenarios.ts';
import { App } from '../src/App.tsx';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const MY_GAME_NAMES = ['หุบเขาเถ้าถ่าน', 'หอระฆังเงียบ', 'ทะเลสาบกระจก', 'เหมืองต้องสาป', 'ป่าหมอกคราม'];
const AGES = [2 * HOUR, 26 * HOUR, 3 * DAY, 8 * DAY, 9 * DAY];

const gameOf = (scenarioId: string, token?: string): GameView => {
  const reply = mockHttp(scenarioById(scenarioId), { method: 'GET', path: '/api/game', ...(token ? { token } : {}) });
  if (!('status' in reply)) throw new Error('no answer');
  return GameView.parse(reply.body);
};

describe('ISK-206 fixtures', () => {
  afterEach(() => vi.useRealTimers());

  it('ISK-206_C1_scenarios: ids, screens, homeRows 2, no createCode / pin key anywhere', () => {
    const screensOf = (id: string) => SCENARIOS.find((s) => s.id === id)?.screens;
    expect(screensOf('design-e1')).toEqual(['home']);
    expect(screensOf('design-e2')).toEqual(['create-game']);
    expect(screensOf('design-e3')).toEqual(['home']);
    expect(screensOf('design-e4')).toEqual(['lobby']);
    expect(scenarioById('design-e1').homeRows).toHaveLength(2);
    expect(SCENARIOS.length).toBeGreaterThan(10);
    const json = JSON.stringify(SCENARIOS);
    expect(json).not.toMatch(/"createCode"/);
    expect(json).not.toMatch(/"pin"/);
  });

  it('ISK-206_C2_last_seen: lastSeen = load time minus 2h / 26h / 3d / 8d / 9d', async () => {
    for (const now of ['2026-12-12T10:00:00Z', '2027-01-05T10:00:00Z']) {
      vi.useFakeTimers();
      vi.setSystemTime(new Date(now));
      vi.resetModules();
      const mod = await import('../src/mock/scenarios.ts');
      const rows = mod.SCENARIOS.find((s) => s.id === 'design-e3')!.myGames!;
      expect(rows.map((r) => r.gameName)).toEqual(MY_GAME_NAMES);
      expect(rows.map((r) => Date.parse(now) - Date.parse(r.lastSeen!))).toEqual(AGES);
      vi.useRealTimers();
    }
  });

  it('ISK-206_C3_e4_game: the lobby of ไค', () => {
    const g = gameOf('design-e4');
    expect(g.inviteCode).toBe('7K2Q');
    expect(g.players.max).toBe(6);
    expect(g.members.map((m) => m.name)).toEqual(['ไค', 'มิน', 'ต้น', 'เมย์']);
    const kai = g.members.find((m) => m.name === 'ไค')!;
    expect(g.ownerMemberId).toBe(kai.id);
    expect(g.you.memberId).toBe(kai.id);
    expect(g.youAreOwner).toBe(true);
    const ton = g.members.find((m) => m.name === 'ต้น')!;
    expect(ton.hasCharacter).toBe(false);
    expect(ton.ready).toBe(false);
    for (const n of ['ไค', 'มิน', 'เมย์']) {
      const m = g.members.find((x) => x.name === n)!;
      expect(m.hasCharacter, n).toBe(true);
      expect(m.ready, n).toBe(true);
    }
    expect(g.tone).toBe('A');
    expect(g.npcDialogue).toBe('normal');
    expect(g.startedAt).toBeNull();
  });

  it('ISK-206_C5_home_element: SCREEN_VIEWS.home gives App with sessions = homeRows', () => {
    const rows = scenarioById('design-e1').homeRows!;
    const el = SCREEN_VIEWS.home.render!({ baseUrl: 'http://x', token: 't', scenario: 'design-e1' } as never) as { type: unknown; props: Record<string, unknown> };
    expect(el.type).toBe(App);
    expect(el.props.sessions).toEqual(rows);
    expect(rows).toHaveLength(2);
  });

  it('ISK-206_C9_no_code_default: no 7K2Q in design-e1 and App gets only apiBaseUrl + sessions', () => {
    const s = scenarioById('design-e1');
    expect(JSON.stringify(s)).not.toContain('7K2Q');
    const el = SCREEN_VIEWS.home.render!({ baseUrl: 'http://x', token: 't', scenario: 'design-e1' } as never) as { props: Record<string, unknown> };
    expect(Object.keys(el.props).sort()).toEqual(['apiBaseUrl', 'sessions']);
  });

  it('ISK-206_C10_e3_rows: every row answers with its own game', () => {
    const rows = scenarioById('design-e3').myGames!;
    const sc = scenarioById('design-e3');
    const get = (token: string, path: string) => mockHttp(sc, { method: 'GET', path, token });
    const logDay = (token: string) => {
      const r = get(token, '/api/game/log') as { body: { game: { at: { day: number } } } };
      return r.body.game.at.day;
    };
    const [a, b, c, d, e] = rows.map((r) => r.token) as [string, string, string, string, string];
    expect(gameOf('design-e3', a).status).toBe('started');
    expect(logDay(a)).toBe(3);
    expect(gameOf('design-e3', a).members.filter((m) => m.role === 'player')).toHaveLength(4);
    expect(gameOf('design-e3', b).status).toBe('lobby');
    expect(gameOf('design-e3', b).members).toHaveLength(2);
    expect(logDay(c)).toBe(12);
    expect(gameOf('design-e3', c).members.filter((m) => m.role === 'player')).toHaveLength(5);
    expect(logDay(d)).toBe(2);
    expect(gameOf('design-e3', d).closed).toBeTruthy();
    expect(gameOf('design-e3', d).members.filter((m) => m.role === 'player')).toHaveLength(3);
    expect(get(e, '/api/game')).toEqual({ fail: 'network' });
  });

  it('ISK-206_C11_e4_routes: start answers 200 with a GameView, delete 204 without body', () => {
    const sc = scenarioById('design-e4');
    const start = mockHttp(sc, { method: 'POST', path: '/api/game/start' });
    if (!('status' in start)) throw new Error('no answer');
    expect(start.status).toBe(200);
    const route = findRoute('POST', '/api/game/start')!;
    expect(CONTRACT_SCHEMAS[route.response!].safeParse(start.body).success).toBe(true);
    const del = mockHttp(sc, { method: 'DELETE', path: '/api/game' });
    if (!('status' in del)) throw new Error('no answer');
    expect(del.status).toBe(204);
    expect(del.body ?? null).toBeNull();
  });
});

describe('ISK-206 gallery', () => {
  let uninstall: () => void;
  beforeEach(() => {
    localStorage.clear();
    uninstall = installMock({ timeScale: 0.01, latencyMs: 0 });
  });
  afterEach(() => {
    cleanup();
    uninstall();
  });

  it('ISK-206_C5_home_page: design-e1 shows the home (เข้าร่วม), not the game list', async () => {
    render(<Gallery search="?screen=home&scenario=design-e1" />);
    expect((await screen.findAllByRole('button', { name: /เข้าร่วม/ })).length).toBeGreaterThan(0);
    // the game list (MyGames) is not the page; since ISK-207 the rows reach the home's 'เล่นต่อ' box as a prop
    expect(screen.queryByRole('region', { name: 'เกมของฉัน' })).toBeNull();
    expect(within(await screen.findByRole('region', { name: 'เล่นต่อ' })).getByText('หุบเขาเถ้าถ่าน')).toBeTruthy();
  });

  it('ISK-206_C6_create_limit: pressing สร้างเกม shows the 429 message, no create code / PIN field', async () => {
    render(<Gallery search="?screen=create-game&scenario=design-e2" />);
    const button = await screen.findByRole('button', { name: /สร้างเกม/ });
    expect(screen.queryByText(/create code/i)).toBeNull();
    expect(screen.queryByLabelText(/PIN/i)).toBeNull();
    fireEvent.click(button);
    expect(await screen.findByText('สร้างห้องครบ 5 ห้องของวันนี้แล้ว ลองใหม่พรุ่งนี้')).toBeTruthy();
    expect(screen.queryByText(/create code/i)).toBeNull();
    expect(screen.queryByLabelText(/PIN/i)).toBeNull();
  });
});
