import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getGame } from '../src/game-api.ts';
import { loadKnownSessions, rememberSession } from '../src/session.ts';

/** ISK-233: a 410 `game_deleted` answer removes that game from this browser's known sessions (เกมของฉัน). */
describe('ISK-233 a deleted game leaves the known sessions', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it('ISK-233_C6_forget_deleted: GET /api/game answers 410 game_deleted → that game is gone from KnownSession, the other stays', async () => {
    rememberSession({ token: 'tok-kept', gameId: 'g-kept', gameName: 'ห้องอื่น' });
    rememberSession({ token: 'tok-gone', gameId: 'g-gone', gameName: 'ห้องของไค' });
    expect(loadKnownSessions()!.map((s) => s.gameId).sort()).toEqual(['g-gone', 'g-kept']);
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ code: 'game_deleted', message: 'เจ้าของห้องลบเกมนี้แล้ว' }), { status: 410, headers: { 'content-type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);

    await getGame('', 'tok-gone');

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(loadKnownSessions()!.map((s) => s.gameId)).toEqual(['g-kept']);
  });
});
