// ISK-242: the map mock carries what MAP7 shows on a place card and on the player pins.
import { MapView } from '@isekai/protocol';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { installMock, mockBaseUrl } from '../src/mock/install.ts';

let uninstall: () => void;
beforeEach(() => {
  uninstall = installMock({ timeScale: 0.01, latencyMs: 0 });
});
afterEach(() => uninstall());

let cell = 0;
const get = async (scenario: string) => MapView.parse(await (await fetch(`${mockBaseUrl(scenario, `m${++cell}`)}/api/game/map`)).json());

describe('ISK-242', () => {
  it('ISK-242_C11_map_mock_has_the_card_and_pin_data', async () => {
    const day = await get('map-player-day');
    const market = day.places.find((p) => p.id === 'market')!;
    expect(market.tier).toBe('clear');
    expect(market.visits).toBe(2);
    expect(market.npcsSeen).toEqual([{ id: 'rosa', name: 'นายหญิงโรซา' }]);
    expect(market.travelCost).toEqual({ turns: 1, stamina: 3 });
    const may = day.lastSeen.find((p) => p.placeId === 'barracks')!;
    expect([may.day, may.phase]).toEqual([3, 'SOLARION']);
    expect(day.lastSeen).toHaveLength(1);
    // Fog and faint places carry nothing.
    expect(day.places.find((p) => p.tier === 'fog')).toMatchObject({ visits: null, description: null, nowNote: null, npcsSeen: [], travelCost: null });
  });
});
