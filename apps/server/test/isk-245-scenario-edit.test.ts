import { ApiError, CreateGameResponse, defaultScenario, GameScenarioResponse, JoinResponse, type Scenario } from '@isekai/protocol';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadAiConfig } from '../src/ai/config.ts';
import { startServer, type RunningServer } from '../src/server.ts';
import { makeTempDir, seedChosenLoot } from './helpers.ts';

/**
 * ISK-245: the Human GM of a game that has not started reads (GET) and saves (PUT) the game's own scenario. Players and
 * people without a login never get its content (Q-028, Q-747).
 */
describe('ISK-245 GM edits the scenario after creating the room', { timeout: 60_000 }, () => {
  let dataDir = '';
  let cleanup = () => {};
  let server: RunningServer | undefined;
  const clock = Date.UTC(2026, 11, 13, 12, 0, 0);

  beforeEach(async () => {
    ({ dir: dataDir, cleanup } = makeTempDir());
    server = await startServer(
      { host: '127.0.0.1', port: 0, dbPath: `${dataDir}/isekai.sqlite` },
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
    const res = await fetch(`${server!.url}${path}`, {
      method,
      headers,
      ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
    });
    const text = await res.text();
    return { status: res.status, text, body: (text ? JSON.parse(text) : undefined) as unknown };
  }

  async function createGm(name = 'ต้น') {
    const res = await call('POST', '/api/games', { body: { gameName: 'ห้องทดสอบ', mode: 'online', humanGm: true, name, pin: '1234' } });
    expect(res.status, res.text).toBe(201);
    return CreateGameResponse.parse(res.body);
  }

  async function join(inviteCode: string, name: string) {
    const res = await call('POST', '/api/join', { body: { inviteCode, name, pin: '1111' } });
    expect(res.status, res.text).toBe(200);
    return JoinResponse.parse(res.body);
  }

  const getScenario = (token?: string) => call('GET', '/api/game/scenario', token ? { token } : {});
  const putScenario = (scenario: unknown, token?: string) => call('PUT', '/api/game/scenario', { body: { scenario }, ...(token ? { token } : {}) });

  it('ISK-245_C1_gm_reads_full_scenario', async () => {
    const gm = await createGm();
    const res = await getScenario(gm.token);
    expect(res.status, res.text).toBe(200);
    const body = GameScenarioResponse.parse(res.body);
    expect(body.locked).toBe(false);
    expect(body.scenario.locations.length).toBeGreaterThan(0);
    expect(body.scenario.npcs.length).toBeGreaterThan(0);
    expect(body.scenario.timeline.length).toBeGreaterThan(0);
    expect(body.scenario.origins.length).toBeGreaterThan(0);
    expect(body.scenario).toEqual(defaultScenario());
  });

  it('ISK-245_C2_players_403_anonymous_401', async () => {
    const gm = await createGm();
    const nok = await join(gm.game.inviteCode, 'นก');
    const get = await getScenario(nok.token);
    expect(get.status).toBe(403);
    expect(ApiError.parse(get.body).code).toBe('forbidden');
    const put = await putScenario({ ...defaultScenario(), name: 'แอบแก้' }, nok.token);
    expect(put.status).toBe(403);
    expect(ApiError.parse(put.body).code).toBe('forbidden');
    expect((await getScenario()).status).toBe(401);
    expect((await putScenario(defaultScenario())).status).toBe(401);
    // The refused player PUT changed nothing.
    expect(GameScenarioResponse.parse((await getScenario(gm.token)).body).scenario).toEqual(defaultScenario());
  });

  it('ISK-245_C3_gm_saves_npc_personality', async () => {
    const gm = await createGm();
    const other = await createGm('ปลา');
    const edited: Scenario = defaultScenario();
    edited.npcs[0]!.personality = 'ขี้สงสัยและพูดน้อย';
    const put = await putScenario(edited, gm.token);
    expect(put.status, put.text).toBe(200);
    const saved = GameScenarioResponse.parse(put.body);
    expect(saved.scenario.npcs[0]!.personality).toBe('ขี้สงสัยและพูดน้อย');
    expect(saved.locked).toBe(false);

    const again = GameScenarioResponse.parse((await getScenario(gm.token)).body);
    expect(again.scenario.npcs[0]!.personality).toBe('ขี้สงสัยและพูดน้อย');
    expect(defaultScenario().npcs[0]!.personality).not.toBe('ขี้สงสัยและพูดน้อย');
    expect(GameScenarioResponse.parse((await getScenario(other.token)).body).scenario).toEqual(defaultScenario());
  });

  it('ISK-245_C4_invalid_scenario_400_with_fields', async () => {
    const gm = await createGm();
    const broken: Scenario = defaultScenario();
    broken.npcs[0]!.name = '';
    const put = await putScenario(broken, gm.token);
    expect(put.status, put.text).toBe(400);
    const error = ApiError.parse(put.body);
    expect(error.code).toBe('invalid_input');
    const fields = (error as { fields: Record<string, string> }).fields;
    expect(typeof fields['npcs.0.name']).toBe('string');
    expect(fields['npcs.0.name']).not.toBe('');
    expect(GameScenarioResponse.parse((await getScenario(gm.token)).body).scenario).toEqual(defaultScenario());
  });

  it('ISK-245_C5_started_game_409', async () => {
    const gm = await createGm();
    const nok = await join(gm.game.inviteCode, 'นก');
    const bel = await join(gm.game.inviteCode, 'เบล');
    for (const p of [nok, bel]) {
      server!.db.prepare('insert into character (member_id, created_at) values (?, ?)').run(p.member.id, clock);
      seedChosenLoot(server!.db, p.member.id);
      expect((await call('POST', '/api/game/ready', { token: p.token, body: { ready: true } })).status).toBe(200);
    }
    expect((await call('POST', '/api/game/start', { token: gm.token })).status).toBe(200);

    const edited: Scenario = defaultScenario();
    edited.name = 'แก้หลังเริ่ม';
    const put = await putScenario(edited, gm.token);
    expect(put.status, put.text).toBe(409);
    expect(ApiError.parse(put.body).code).toBe('game_started');
    const read = GameScenarioResponse.parse((await getScenario(gm.token)).body);
    expect(read.locked).toBe(true);
    expect(read.scenario).toEqual(defaultScenario());
  });

  it('ISK-245_C8_no_secrets_for_players_or_anonymous', async () => {
    const gm = await createGm();
    const nok = await join(gm.game.inviteCode, 'นก');
    // The trigger: the GM's own answers do carry the secrets.
    const own = [(await getScenario(gm.token)).text, (await putScenario(defaultScenario(), gm.token)).text];
    for (const text of own) {
      expect(text).toContain('"gmNote"');
      expect(text).toContain('"origins"');
      expect(text).toContain('astral-rift');
    }
    const refused = [
      await getScenario(nok.token),
      await putScenario(defaultScenario(), nok.token),
      await getScenario(),
      await putScenario(defaultScenario()),
    ];
    expect(refused.map((r) => r.status)).toEqual([403, 403, 401, 401]);
    for (const r of refused) {
      for (const secret of ['"gmNote"', '"origins"', '"pocket"', 'astral-rift', '"npcs"', '"timeline"', '"locations"']) {
        expect(r.text, `${secret} in ${r.text}`).not.toContain(secret);
      }
    }
  });
});
