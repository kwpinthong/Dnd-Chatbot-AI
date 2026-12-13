// ISK-237: the mock's GM console carries this month's AI budget and entries that answer a player's action.
import { GmConsoleResponse } from '@isekai/protocol';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { installMock, mockBaseUrl } from '../src/mock/install.ts';

let uninstall: () => void;
beforeEach(() => {
  uninstall = installMock({ timeScale: 0.01, latencyMs: 0 });
});
afterEach(() => uninstall());

describe('ISK-237', () => {
  it('ISK-237_C10_mock_gm_fixture', async () => {
    const res = await fetch(`${mockBaseUrl('gm', 'c10')}/api/game/gm/console`);
    expect(res.status).toBe(200);
    const view = GmConsoleResponse.parse(await res.json());
    expect(view.aiBudget.usedPct).toBe(62);
    expect(view.aiBudget.month).toMatch(/^\d{4}-(0[1-9]|1[0-2])$/);
    expect(view.pending!.entries.filter((e) => e.replyTo !== null).length).toBeGreaterThanOrEqual(1);
  });
});
