// ISK-238: the mock GM console forgets a curse once the GM removes it.
import { GmConsoleResponse } from '@isekai/protocol';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { installMock, mockBaseUrl } from '../src/mock/install.ts';

let uninstall: () => void;
beforeEach(() => {
  uninstall = installMock({ timeScale: 0.01, latencyMs: 0 });
});
afterEach(() => uninstall());

describe('ISK-238', () => {
  it('ISK-238_C7_mock_curse_remove', async () => {
    const base = mockBaseUrl('gm', 'c7');
    const view = async () => GmConsoleResponse.parse(await (await fetch(`${base}/api/game/gm/console`)).json());
    const first = (await view()).characters.find((c) => c.curses.length > 0)!;
    const id = first.curses[0]!.id;
    expect(id).toBe(`player:${first.memberId}:${first.curses[0]!.source}`);
    const res = await fetch(`${base}/api/game/gm/curse/remove`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id }) });
    expect(res.status).toBe(200);
    const after = await view();
    expect(after.characters.find((c) => c.memberId === first.memberId)!.curses.map((c) => c.id)).not.toContain(id);
    // Only that one: the NPC's curse stays.
    expect(after.npcs!.flatMap((n) => n.curses).length).toBeGreaterThan(0);
  });
});
