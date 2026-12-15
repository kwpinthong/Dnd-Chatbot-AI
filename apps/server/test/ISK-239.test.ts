import { CONTRACT, CONTRACT_FIXTURES } from '@isekai/protocol/contract';
import { ApiError, CreateGameResponse, defaultScenario, GameScenarioResponse, JoinResponse, PHASES, type Scenario } from '@isekai/protocol';
import { WEATHERS } from '@isekai/rules';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadAiConfig } from '../src/ai/config.ts';
import { hashSecret } from '../src/auth/pin.ts';
import { loadWorld } from '../src/gm/context.ts';
import { npcPrompt, npcsPresentAt } from '../src/gm/npc-lines.ts';
import { startServer, type RunningServer } from '../src/server.ts';
import { npcsAt } from '../src/travel/rules.ts';
import { makeTempDir } from './helpers.ts';

/**
 * ISK-239: the Human GM gives each NPC an occupation, faction, skills (names of ability.json), a schedule and an avatar,
 * and each place a day / night note, through PUT /api/game/scenario; the game uses them.
 */
const ADMIN_CODE = 'ฉาก-เจ้าของ-2026';
const PNG_1X1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const ASSETS = resolve(dirname(fileURLToPath(import.meta.url)), '../assets');
const sheet = <T>(file: string) => JSON.parse(readFileSync(resolve(ASSETS, file), 'utf8')) as T;
const SEREN = { id: 'seren', name: 'อาจารย์เซเรน', alias: 'นักปราชญ์ลึกลับ', rank: 'A', locationId: 'library' } as const;

describe('ISK-239 NPC and place fields of the scenario', { timeout: 60_000 }, () => {
  let dataDir = '';
  let cleanup = () => {};
  let server: RunningServer | undefined;
  const clock = Date.UTC(2026, 11, 13, 12, 0, 0);

  beforeEach(async () => {
    ({ dir: dataDir, cleanup } = makeTempDir());
    server = await startServer(
      { host: '127.0.0.1', port: 0, dbPath: `${dataDir}/isekai.sqlite`, adminCodeHash: await hashSecret(ADMIN_CODE) },
      { now: () => clock, ai: loadAiConfig({ AI_PROVIDER: 'mock' }), aiLog: () => {} },
    );
  });
  afterEach(async () => {
    await server?.close();
    server = undefined;
    cleanup();
  });

  async function call(method: string, path: string, options: { body?: unknown; token?: string } = {}) {
    const headers: Record<string, string> = {};
    if (options.body !== undefined) headers['content-type'] = 'application/json';
    if (options.token) headers.authorization = `Bearer ${options.token}`;
    const res = await fetch(`${server!.url}${path}`, { method, headers, ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}) });
    const text = await res.text();
    return { status: res.status, text, body: (text ? JSON.parse(text) : undefined) as unknown };
  }
  async function createGm(name = 'ต้น') {
    const res = await call('POST', '/api/games', { body: { gameName: 'ห้องทดสอบ', mode: 'online', humanGm: true, name } });
    expect(res.status, res.text).toBe(201);
    return CreateGameResponse.parse(res.body);
  }
  async function join(inviteCode: string, name: string) {
    const res = await call('POST', '/api/join', { body: { inviteCode, name } });
    expect(res.status, res.text).toBe(200);
    return JoinResponse.parse(res.body);
  }
  const getScenario = (token: string) => call('GET', '/api/game/scenario', { token });
  const putScenario = (scenario: unknown, token: string) => call('PUT', '/api/game/scenario', { body: { scenario }, token });
  const gameIdOf = (memberId: string) => (server!.db.prepare('select game_id as id from member where id = ?').get(memberId) as { id: string }).id;
  const read = async (token: string) => GameScenarioResponse.parse((await getScenario(token)).body).scenario;

  /** The default scenario plus the test NPC Seren (not in the default), then `mutate` on Seren. */
  function withSeren(mutate: (n: Record<string, unknown>) => void = () => {}): Scenario {
    const s = defaultScenario();
    const seren: Record<string, unknown> = { ...SEREN, occupation: 'นักปราชญ์', faction: 'เป็นกลาง', skills: ['Glare of Truth', 'Rational Paradox'], schedule: [], avatarImageId: null };
    mutate(seren);
    return { ...s, npcs: [...s.npcs, seren as unknown as Scenario['npcs'][number]] };
  }
  const serenIndex = defaultScenario().npcs.length;
  const fieldsOf = (res: { body: unknown }) => (ApiError.parse(res.body) as { fields: Record<string, string> }).fields;

  async function uploadImage(): Promise<string> {
    const session = await call('POST', '/api/admin/session', { body: { code: ADMIN_CODE } });
    const token = (session.body as { token: string }).token;
    const res = await fetch(`${server!.url}/api/admin/images`, { method: 'POST', headers: { 'content-type': 'image/png', authorization: `Bearer ${token}` }, body: PNG_1X1 });
    expect(res.status).toBe(201);
    const id = ((await res.json()) as { id: string }).id;
    expect(id).toBe(createHash('sha256').update(PNG_1X1).digest('hex'));
    return id;
  }

  it('ISK-239_C1_gm_saves_and_reads_npc_fields', async () => {
    const gm = await createGm();
    const imageId = await uploadImage();
    const edited = withSeren((n) => {
      n.avatarImageId = imageId;
      n.schedule = [{ locationId: 'library', periods: ['EOSORIA', 'SOLARION'], weathers: ['Clear'], note: 'อ่านตำรา', condition: '' }];
    });
    const put = await putScenario(edited, gm.token);
    expect(put.status, put.text).toBe(200);
    const seren = (await read(gm.token)).npcs[serenIndex]!;
    expect(seren.id).toBe('seren');
    expect(seren.occupation).toBe('นักปราชญ์');
    expect(seren.faction).toBe('เป็นกลาง');
    expect(seren.skills).toEqual(['Glare of Truth', 'Rational Paradox']);
    expect(seren.avatarImageId).toBe(imageId);
    expect(seren.schedule).toEqual([{ locationId: 'library', periods: ['EOSORIA', 'SOLARION'], weathers: ['Clear'], note: 'อ่านตำรา', condition: '' }]);

    const cleared = await putScenario(withSeren((n) => (n.avatarImageId = null)), gm.token);
    expect(cleared.status, cleared.text).toBe(200);
    expect((await read(gm.token)).npcs[serenIndex]!.avatarImageId).toBeNull();
  });

  it('ISK-239_C2_unknown_schedule_place_400', async () => {
    const gm = await createGm();
    const bad = withSeren((n) => (n.schedule = [{ locationId: '???', periods: [], weathers: [], note: '', condition: '' }]));
    const put = await putScenario(bad, gm.token);
    expect(put.status, put.text).toBe(400);
    expect(fieldsOf(put)[`npcs.${serenIndex}.schedule.0.locationId`]).toBe('ไม่พบสถานที่ "???" เลือกจากรายการสถานที่');
    expect(await read(gm.token)).toEqual(defaultScenario());
  });

  it('ISK-239_C3_bad_skill_occupation_faction_400', async () => {
    const gm = await createGm();
    const skill = await putScenario(withSeren((n) => (n.skills = ['Glare of Truth', 'No Such Skill'])), gm.token);
    expect(skill.status, skill.text).toBe(400);
    expect(Object.keys(fieldsOf(skill))).toEqual([`npcs.${serenIndex}.skills.1`]);
    const occupation = await putScenario(withSeren((n) => (n.occupation = 'ก'.repeat(41))), gm.token);
    expect(occupation.status, occupation.text).toBe(400);
    expect(Object.keys(fieldsOf(occupation))).toEqual([`npcs.${serenIndex}.occupation`]);
    const faction = await putScenario(withSeren((n) => (n.faction = 'xxx')), gm.token);
    expect(faction.status, faction.text).toBe(400);
    expect(Object.keys(fieldsOf(faction))).toEqual([`npcs.${serenIndex}.faction`]);
    // The trigger is real: the same scenario with valid values saves, and nothing above was saved.
    expect(await read(gm.token)).toEqual(defaultScenario());
    expect((await putScenario(withSeren(), gm.token)).status).toBe(200);
  });

  /** Who an NPC list the old way would put at `placeId`: the sheet's rows by name, else the scenario place. */
  function oracle(world: ReturnType<typeof loadWorld>, placeId: string, now: { phase: (typeof PHASES)[number]; weather: (typeof WEATHERS)[number] | null; karma: number }) {
    const rows = server!.assets.npcSchedule!;
    const placeName = world.places.find((p) => p.id === placeId)!.name;
    const locations = [...new Set(rows.map((r) => r.location))];
    return world.npcs
      .filter((n) => {
        const placed = locations.filter((loc) => n.names.some((name) => npcsAt(rows, loc, now).includes(name)));
        return placed.length > 0 ? placed.includes(placeName) : n.locationId === placeId;
      })
      .map((n) => n.id)
      .sort();
  }

  it('ISK-239_C4_old_scenario_follows_npc_schedule_json', async () => {
    const gm = await createGm();
    const old = JSON.parse(JSON.stringify(defaultScenario())) as { npcs: Record<string, unknown>[]; locations: Record<string, unknown>[] };
    for (const n of old.npcs) for (const key of ['occupation', 'faction', 'skills', 'schedule', 'avatarImageId']) delete n[key];
    for (const l of old.locations) for (const key of ['dayNote', 'nightNote']) delete l[key];
    const put = await putScenario(old, gm.token);
    expect(put.status, put.text).toBe(200);
    expect((await read(gm.token)).npcs.every((n) => n.schedule.length === 0)).toBe(true);

    const world = loadWorld(server!.orm, gameIdOf(gm.member.id), server!.assets);
    let checked = 0;
    let placedSomewhere = 0;
    for (const phase of PHASES) {
      for (const weather of [null, ...WEATHERS]) {
        for (const karma of [0, -60]) {
          for (const place of world.places) {
            const now = { phase, weather, karma };
            const got = npcsPresentAt(world, server!.assets, place.id, { phase, weather, karmas: [karma] }).map((n) => n.id).sort();
            expect(got, `${phase} ${weather} ${karma} ${place.id}`).toEqual(oracle(world, place.id, now));
            checked += 1;
            if (got.length > 0) placedSomewhere += 1;
          }
        }
      }
    }
    expect(checked).toBe(PHASES.length * (WEATHERS.length + 1) * 2 * world.places.length);
    expect(placedSomewhere).toBeGreaterThan(0);
  });

  it('ISK-239_C5_game_schedule_overrides_sheet', async () => {
    const gm = await createGm('ต้น');
    const other = await createGm('ปลา');
    const edited = defaultScenario();
    const noa = edited.npcs.find((n) => n.name === 'โนอา')!;
    noa.schedule = [{ locationId: 'market', periods: ['EOSORIA'], weathers: [], note: '', condition: '' }];
    const put = await putScenario(edited, gm.token);
    expect(put.status, put.text).toBe(200);

    const at = (memberId: string, placeId: string) => {
      const world = loadWorld(server!.orm, gameIdOf(memberId), server!.assets);
      return npcsPresentAt(world, server!.assets, placeId, { phase: 'EOSORIA', weather: null, karmas: [0] }).map((n) => n.id);
    };
    expect(at(gm.member.id, 'market')).toContain('beggar');
    expect(at(gm.member.id, 'fountain')).not.toContain('beggar');
    // The other game kept the default: Noa is not at the market in the morning.
    expect(at(other.member.id, 'market')).not.toContain('beggar');
    expect(at(other.member.id, 'fountain')).toContain('beggar');
  });

  it('ISK-239_C6_place_notes_saved', async () => {
    const gm = await createGm();
    const edited = defaultScenario();
    const market = edited.locations.find((l) => l.id === 'market')!;
    market.dayNote = 'ตลาดเช้าคึกคัก';
    market.nightNote = 'ตลาดมืดเปิดหลังพระอาทิตย์ตก';
    const put = await putScenario(edited, gm.token);
    expect(put.status, put.text).toBe(200);
    const saved = (await read(gm.token)).locations.find((l) => l.id === 'market')!;
    expect(saved.dayNote).toBe('ตลาดเช้าคึกคัก');
    expect(saved.nightNote).toBe('ตลาดมืดเปิดหลังพระอาทิตย์ตก');
    market.dayNote = 'ก'.repeat(201);
    const tooLong = await putScenario(edited, gm.token);
    expect(tooLong.status).toBe(400);
    const index = edited.locations.findIndex((l) => l.id === 'market');
    expect(Object.keys(fieldsOf(tooLong))).toEqual([`locations.${index}.dayNote`]);
    expect((await read(gm.token)).locations[index]!.dayNote).toBe('ตลาดเช้าคึกคัก');
  });

  it('ISK-239_C7_default_scenario_filled_from_sheet', () => {
    const scenario = defaultScenario();
    const schedule = sheet<{ npc: string; location: string; periods: string[]; weathers: string[]; condition: string; note: string }[]>('npc-schedule.json');
    const locations = sheet<{ name: string; timeAndWeather: string }[]>('location.json');
    for (const n of scenario.npcs) {
      expect(n.occupation.trim().length, n.id).toBeGreaterThan(0);
      expect(n.faction, n.id).toBeTypeOf('string');
    }
    const ids = new Set(scenario.locations.map((l) => l.id));
    for (const n of scenario.npcs) for (const s of n.schedule) expect(ids.has(s.locationId), `${n.id} ${s.locationId}`).toBe(true);

    const byName = new Map(scenario.npcs.map((n) => [n.name, n]));
    const matched = schedule.filter((r) => byName.has(r.npc));
    expect(schedule.length).toBe(22);
    expect(matched.length).toBe(22);
    expect(scenario.npcs.reduce((sum, n) => sum + n.schedule.length, 0)).toBe(matched.length);
    for (const row of matched) {
      const place = scenario.locations.find((l) => l.name === row.location)!;
      expect(byName.get(row.npc)!.schedule, `${row.npc} @ ${row.location}`).toContainEqual({ locationId: place.id, periods: row.periods, weathers: row.weathers, condition: row.condition, note: row.note });
    }

    const withWeather = locations.filter((l) => l.timeAndWeather.trim() !== '' && scenario.locations.some((s) => s.name === l.name));
    expect(withWeather.length).toBe(16);
    expect(withWeather.map((l) => l.name)).toContain('ย่านการค้า-ตลาดมืด');
    for (const l of withWeather) {
      const s = scenario.locations.find((x) => x.name === l.name)!;
      for (const note of [s.dayNote, s.nightNote]) {
        expect(note.trim().length, `${s.id}`).toBeGreaterThan(0);
        expect(note.length, `${s.id}`).toBeLessThanOrEqual(200);
      }
    }
  });

  it('ISK-239_C8_npc_context_has_occupation_faction_skills', async () => {
    const gm = await createGm();
    const put = await putScenario(withSeren(), gm.token);
    expect(put.status, put.text).toBe(200);
    const world = loadWorld(server!.orm, gameIdOf(gm.member.id), server!.assets);
    expect(world.npcs.map((n) => n.id)).toContain('seren');
    const npcs = npcPrompt(server!.orm, server!.assets, world, world.npcs, new Set(['seren']), []);
    const seren = JSON.stringify(npcs.find((n) => n.id === 'seren'));
    expect(seren).toContain('นักปราชญ์');
    expect(seren).toContain('Glare of Truth');
    expect(seren).toContain('เป็นกลาง');
    // Another NPC (no such fields) does not carry Seren's.
    expect(JSON.stringify(npcs.find((n) => n.id === 'merchant'))).not.toContain('Glare of Truth');
  });

  it('ISK-239_C9_skill_options_for_gm_only', async () => {
    const gm = await createGm();
    const nok = await join(gm.game.inviteCode, 'นก');
    const abilities = sheet<{ name: string; category: string; rank: string }[]>('ability.json');
    expect(abilities.length).toBe(33);
    const got = GameScenarioResponse.parse((await getScenario(gm.token)).body);
    expect(got.skillOptions).toHaveLength(33);
    for (const o of got.skillOptions!) {
      expect(o.name).toBeTypeOf('string');
      expect(o.category).toBeTypeOf('string');
      expect(o.rank).toBeTypeOf('string');
    }
    expect(got.skillOptions).toContainEqual({ name: 'Glare of Truth', category: 'Debuff', rank: 'B' });
    expect(got.skillOptions!.map((o) => o.name)).toEqual(abilities.map((a) => a.name));
    // PUT answers with them too.
    expect(GameScenarioResponse.parse((await putScenario(defaultScenario(), gm.token)).body).skillOptions).toHaveLength(33);

    const refused = await getScenario(nok.token);
    expect(refused.status).toBe(403);
    expect(refused.text).not.toContain('skillOptions');
    expect(refused.text).not.toContain('Glare of Truth');

    const rows = CONTRACT.filter((i) => i.kind === 'http' && i.method === 'GET' && i.path === '/api/game/scenario');
    expect(rows).toHaveLength(1);
    expect(JSON.stringify(rows[0])).toContain('skillOptions');
    const fixture = CONTRACT_FIXTURES.GameScenarioResponse![0]!;
    expect(fixture.skillOptions).toHaveLength(33);
    expect(fixture.skillOptions).toEqual(abilities.map((a) => ({ name: a.name, category: a.category, rank: a.rank })));
    expect(GameScenarioResponse.safeParse(fixture).success).toBe(true);
    expect(readFileSync(resolve(ASSETS, '../../../docs/contract.md'), 'utf8')).toContain('skillOptions');
  });

  it('ISK-239_C11_npc_fields_are_gm_only', async () => {
    const gm = await createGm();
    const nok = await join(gm.game.inviteCode, 'นก');
    const imageId = await uploadImage();
    const put = await putScenario(withSeren((n) => {
      n.avatarImageId = imageId;
      n.schedule = [{ locationId: 'library', periods: [], weathers: [], note: 'บันทึกลับของ GM', condition: '' }];
    }), gm.token);
    expect(put.status, put.text).toBe(200);
    // The trigger: the GM's own answers carry every new field.
    const own = (await getScenario(gm.token)).text;
    for (const needle of ['"occupation":"นักปราชญ์"', '"faction":"เป็นกลาง"', '"skills":["Glare of Truth","Rational Paradox"]', '"schedule":[{', `"avatarImageId":"${imageId}"`, 'บันทึกลับของ GM']) {
      expect(own, needle).toContain(needle);
    }
    const refused = [await getScenario(nok.token), await putScenario(withSeren(), nok.token)];
    expect(refused.map((r) => r.status)).toEqual([403, 403]);

    const needles = ['"occupation"', '"faction"', '"skills":["Glare', '"avatarImageId"', '"skillOptions"', 'บันทึกลับของ GM', 'อาจารย์เซเรน', 'นักปราชญ์'];
    const routes = server!.routes.filter((r) => r.startsWith('GET /') && !r.includes(':') && !r.includes('*') && !r.startsWith('GET /api/admin'));
    expect(routes.length).toBeGreaterThan(10);
    const leaks: string[] = [...refused.flatMap((r) => needles.filter((x) => r.text.includes(x)).map((x) => `scenario ${x}`))];
    for (const route of routes) {
      const res = await call('GET', route.slice(4), { token: nok.token });
      for (const x of needles) if (res.text.includes(x)) leaks.push(`${route}: ${x}`);
    }
    expect(leaks).toEqual([]);
  });
});
