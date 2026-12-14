// ISK-232: the mock lobbies carry the room's owner (ownerMemberId / youAreOwner) and the owner's start route.
import { ApiError, GameView } from '@isekai/protocol';
import { describe, expect, it } from 'vitest';
import { mockHttp } from '../src/mock/http.ts';
import { scenarioById } from '../src/mock/scenarios.ts';

const answer = (id: string, method: string, path: string, body?: unknown) => {
  const reply = mockHttp(scenarioById(id), { method, path, ...(body === undefined ? {} : { body }) });
  if (!('status' in reply)) throw new Error(`${id} ${method} ${path}: no answer`);
  return reply;
};
const gameOf = (id: string) => {
  const reply = answer(id, 'GET', '/api/game');
  expect(reply.status).toBe(200);
  return GameView.parse(reply.body);
};

describe('ISK-232 mock: the owner of the lobby', () => {
  it('ISK_232_C12_mock_owner: lobby-waiting is not the owner; lobby and design-e4 are; lobby-start-blocked refuses the start, not the ready', () => {
    const waiting = gameOf('lobby-waiting');
    expect(waiting.youAreOwner).toBe(false);
    expect(waiting.ownerMemberId).not.toBe(waiting.you.memberId);

    for (const id of ['lobby', 'design-e4']) {
      const game = gameOf(id);
      expect(game.youAreOwner, id).toBe(true);
      expect(game.ownerMemberId, id).toBe(game.you.memberId);
      expect(answer(id, 'POST', '/api/game/start').status, id).not.toBe(404);
    }
    // design-e4: ไค is the owner.
    const e4 = gameOf('design-e4');
    expect(e4.members.find((m) => m.id === e4.ownerMemberId)?.name).toBe('ไค');

    const start = answer('lobby-start-blocked', 'POST', '/api/game/start');
    expect(start.status).toBe(503);
    expect(ApiError.parse(start.body).code).toBe('ai_not_ready');
    const ready = answer('lobby-start-blocked', 'POST', '/api/game/ready', { ready: true });
    expect(ready.status).not.toBe(503);
    expect(ready.status).toBe(200);
  });
});
