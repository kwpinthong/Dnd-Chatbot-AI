import { MapView } from '@isekai/protocol';
import { CONTRACT_FIXTURES } from '@isekai/protocol/contract';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadGameAssets } from '../src/assets/load.ts';
import { mapViewOf } from '../src/map/view.ts';
import type { RunningServer } from '../src/server.ts';
import { moveCharacter } from '../src/visibility/store.ts';
import { makeTempDir } from './helpers.ts';
import { CLOCK, startedTable, startTestServer, type Table } from './visibility-fixture.ts';

const assets = loadGameAssets();

/** ISK-280: the map says where you can go on from a place, naming only places the viewer sees (clear / faint). Kai = seat A. */
describe('ISK-280 map: places[].connects only for places the viewer knows', { timeout: 60_000 }, () => {
  let cleanup = () => {};
  let server: RunningServer | undefined;

  beforeEach(async () => {
    let dir = '';
    ({ dir, cleanup } = makeTempDir());
    server = await startTestServer(dir);
  });
  afterEach(async () => {
    await server?.close();
    server = undefined;
    cleanup();
  });

  const orm = () => server!.orm;
  const gameIdOf = (t: Table) => (server!.db.prepare('select game_id as id from member where id = ?').get(t.a.memberId) as { id: string }).id;
  const put = (memberId: string, place: string) => expect(moveCharacter(orm(), memberId, place, CLOCK)).toBe(true);
  const viewOf = (t: Table, memberId: string, as?: string) => MapView.parse(mapViewOf(orm(), assets, gameIdOf(t), memberId, as, CLOCK));
  const placeOf = (v: MapView, id: string) => v.places.find((p) => p.id === id)!;

  /** Kai knows fountain, market, barracks and stands at `end`. */
  function kaiKnowsMarketAndBarracks(t: Table, end: string) {
    for (const place of ['fountain', 'market', 'barracks', end]) put(t.a.memberId, place);
  }

  it('ISK-280_C1_fog_neighbour_is_not_listed', async () => {
    const t = await startedTable(server!, false);
    kaiKnowsMarketAndBarracks(t, 'fountain');
    const v = viewOf(t, t.a.memberId);
    expect(v.you).toEqual({ placeId: 'fountain' });
    expect(placeOf(v, 'market').tier).toBe('clear');
    expect(placeOf(v, 'barracks').tier).toBe('clear');
    expect(placeOf(v, 'sea').tier).toBe('fog');
    expect(placeOf(v, 'market').connects).toEqual(['barracks']);
    expect(placeOf(v, 'market').connects).not.toContain('sea');
  });

  it('ISK-280_C2_faint_neighbour_is_listed_and_faint_place_has_none', async () => {
    const t = await startedTable(server!, false);
    kaiKnowsMarketAndBarracks(t, 'market');
    const v = viewOf(t, t.a.memberId);
    expect(v.you).toEqual({ placeId: 'market' });
    expect(placeOf(v, 'sea').tier).toBe('faint');
    expect(placeOf(v, 'market').connects).toEqual(['barracks', 'sea']);
    expect(placeOf(v, 'sea').connects).toEqual([]);
  });

  it('ISK-280_C3_fog_place_and_hidden_rift_give_empty_connects', async () => {
    const t = await startedTable(server!, false);
    for (const place of ['fountain', 'library', 'fountain']) put(t.a.memberId, place);
    const res = await t.call('GET', '/api/game/map', { token: t.a.token });
    expect(res.status).toBe(200);
    const v = MapView.parse(res.body);
    expect(v.you).toEqual({ placeId: 'fountain' });
    expect(placeOf(v, 'library').tier).toBe('clear');
    expect(placeOf(v, 'dawn-church').tier).toBe('fog');
    expect(placeOf(v, 'clinic').tier).toBe('fog');
    expect(placeOf(v, 'dawn-church').connects).toEqual([]);
    expect(placeOf(v, 'clinic').connects).toEqual([]);
    expect(placeOf(v, 'library').connects).toEqual([]);
    expect(v.places.some((p) => p.id === 'astral-rift')).toBe(false);
    expect(JSON.stringify(res.body)).not.toContain('astral-rift');
  });

  it('ISK-280_C4_gm_sees_all_ids_and_gm_as_kai_matches_kai', async () => {
    const t = await startedTable(server!, true);
    kaiKnowsMarketAndBarracks(t, 'fountain');
    const gm = MapView.parse((await t.call('GET', '/api/game/map', { token: t.gm!.token })).body);
    expect(gm.viewer).toBe('gm');
    expect(placeOf(gm, 'market').connects).toEqual(['barracks', 'sea']);
    expect(placeOf(gm, 'library').connects).toEqual(['dawn-church', 'clinic', 'astral-rift']);
    const asKai = MapView.parse((await t.call('GET', `/api/game/map?as=${t.a.memberId}`, { token: t.gm!.token })).body);
    const mine = MapView.parse((await t.call('GET', '/api/game/map', { token: t.a.token })).body);
    expect(asKai.viewingAs?.memberId).toBe(t.a.memberId);
    expect(placeOf(mine, 'market').connects).toEqual(['barracks']);
    expect(placeOf(asKai, 'market').connects).toEqual(placeOf(mine, 'market').connects);
  });

  it('ISK-280_C5_contract_fixtures_carry_connects', () => {
    const fixtures = CONTRACT_FIXTURES.MapView!;
    expect(fixtures.length).toBeGreaterThan(0);
    for (const f of fixtures) MapView.parse(f);
    const first = MapView.parse(fixtures[0]);
    const connectsOf = (id: string) => first.places.find((p) => p.id === id)!.connects;
    expect(first.you).toEqual({ placeId: 'fountain' });
    expect(connectsOf('fountain')).toEqual(['inn', 'temple']);
    expect(connectsOf('inn')).toEqual(['fountain', 'temple']);
    expect(first.places.find((p) => p.id === 'temple')!.tier).toBe('faint');
    expect(connectsOf('temple')).toEqual([]);
    expect(connectsOf('forest')).toEqual([]);
  });
});
