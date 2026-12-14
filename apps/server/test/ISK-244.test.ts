import { ApiError, CreateGameRequest, CreateGameResponse, defaultScenario } from '@isekai/protocol';
import { CONTRACT } from '@isekai/protocol/contract';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadAiConfig } from '../src/ai/config.ts';
import { loadConfig } from '../src/config.ts';
import { resolveCreateLimitPerDay } from '../src/create-limit-env.ts';
import { getGameScenario } from '../src/scenario/store.ts';
import { startServer, type RunningServer } from '../src/server.ts';
import { makeTempDir } from './helpers.ts';

/** ISK-244: anyone creates a room without a create code; at most 5 rooms a day per client IP (Asia/Bangkok day). */

const HOUR = 3_600_000;
// 2026-12-14 20:00 in Bangkok (UTC+7) = 13:00 UTC; the next Bangkok midnight is 2026-12-14T17:00:00Z.
const START = Date.UTC(2026, 11, 14, 13, 0, 0);
const NEXT_MIDNIGHT = '2026-12-14T17:00:00.000Z';
const LIMIT_MESSAGE = 'สร้างห้องครบ 5 ห้องของวันนี้แล้ว ลองใหม่พรุ่งนี้';
const BODY = { gameName: 'หุบเขาเถ้าถ่าน', mode: 'online', humanGm: false, name: 'ไค', pin: '1234' };

describe('ISK-244 create a room without a create code', { timeout: 60_000 }, () => {
  let dataDir = '';
  let cleanup = () => {};
  let server: RunningServer | undefined;
  let clock = START;

  beforeEach(async () => {
    ({ dir: dataDir, cleanup } = makeTempDir());
    clock = START;
    server = await startServer({ host: '127.0.0.1', port: 0, dbPath: `${dataDir}/isekai.sqlite` }, { now: () => clock, ai: loadAiConfig({ AI_PROVIDER: 'mock' }), aiLog: () => {}, rng: null });
  });
  afterEach(async () => {
    await server?.close();
    server = undefined;
    cleanup();
  });

  /** `via`: the address the one trusted proxy hop (Railway's edge) appends to X-Forwarded-For; `fake`: what the client itself sent. */
  async function post(body: unknown, opts: { via?: string; fake?: string } = {}) {
    const headers: Record<string, string> = { 'content-type': 'application/json' };
    const hops = [opts.fake, opts.via].filter((h): h is string => h !== undefined);
    if (hops.length > 0) headers['x-forwarded-for'] = hops.join(', ');
    const res = await fetch(`${server!.url}/api/games`, { method: 'POST', headers, body: JSON.stringify(body) });
    const text = await res.text();
    return { status: res.status, body: (text ? JSON.parse(text) : undefined) as unknown };
  }
  const games = () => (server!.db.prepare('select count(*) as n from game').get() as { n: number }).n;
  const scenarioOf = (body: unknown) => getGameScenario(server!.orm, CreateGameResponse.parse(body).game.id);

  it('ISK-244_C1_create_without_code', async () => {
    const res = await post(BODY);
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    const created = CreateGameResponse.parse(res.body);
    expect(created.game.name).toBe('หุบเขาเถ้าถ่าน');
    expect(created.member.name).toBe('ไค');
    expect(scenarioOf(res.body)).toEqual(defaultScenario());
  });

  it('ISK-244_C2_old_client_fields_ignored', async () => {
    const withCode = await post({ ...BODY, createCode: 'abc' });
    expect(withCode.status, JSON.stringify(withCode.body)).toBe(201);
    expect(scenarioOf(withCode.body)).toEqual(defaultScenario());

    const edited = { ...defaultScenario(), name: 'ฉากที่ client แก้มาเอง' };
    const withScenario = await post({ ...BODY, humanGm: true, scenario: edited });
    expect(withScenario.status, JSON.stringify(withScenario.body)).toBe(201);
    expect(scenarioOf(withScenario.body)).toEqual(defaultScenario());
    expect(scenarioOf(withScenario.body)?.name).not.toBe('ฉากที่ client แก้มาเอง');
  });

  it('ISK-244_C3_sixth_room_refused', async () => {
    for (let i = 1; i <= 5; i++) {
      const res = await post({ ...BODY, gameName: `ห้อง ${i}` }, { via: '203.0.113.10' });
      expect(res.status, JSON.stringify(res.body)).toBe(201);
    }
    expect(games()).toBe(5);

    const sixth = await post({ ...BODY, gameName: 'ห้อง 6' }, { via: '203.0.113.10' });
    expect(sixth.status).toBe(429);
    expect(ApiError.parse(sixth.body)).toEqual({ code: 'create_limit', message: LIMIT_MESSAGE, retryAt: NEXT_MIDNIGHT });
    expect(games()).toBe(5);
  });

  it('ISK-244_C4_other_ip_and_next_day', async () => {
    for (let i = 1; i <= 5; i++) expect((await post(BODY, { via: '203.0.113.20' })).status).toBe(201);
    expect((await post(BODY, { via: '203.0.113.20' })).status).toBe(429);

    const other = await post(BODY, { via: '198.51.100.7' });
    expect(other.status, JSON.stringify(other.body)).toBe(201);
    expect(games()).toBe(6);

    // One minute before Bangkok midnight the first IP is still at its limit; at midnight it may create again.
    clock = Date.parse(NEXT_MIDNIGHT) - 60_000;
    expect((await post(BODY, { via: '203.0.113.20' })).status).toBe(429);
    clock = Date.parse(NEXT_MIDNIGHT);
    const nextDay = await post(BODY, { via: '203.0.113.20' });
    expect(nextDay.status, JSON.stringify(nextDay.body)).toBe(201);
    expect(games()).toBe(7);
  });

  it('ISK-244_C5_failed_creates_not_counted', async () => {
    for (let i = 0; i < 3; i++) {
      const bad = await post({ ...BODY, gameName: '' }, { via: '203.0.113.30' });
      expect(bad.status).toBe(400);
      expect(ApiError.parse(bad.body)).toMatchObject({ code: 'invalid_input', fields: { gameName: 'กรุณาใส่ชื่อเกม' } });
    }
    expect(games()).toBe(0);
    for (let i = 1; i <= 5; i++) {
      const res = await post(BODY, { via: '203.0.113.30' });
      expect(res.status, JSON.stringify(res.body)).toBe(201);
    }
    expect(games()).toBe(5);
    clock += HOUR;
    expect((await post(BODY, { via: '203.0.113.30' })).status).toBe(429);
  });

  it('ISK-244_C6_forged_forwarded_for_same_ip', async () => {
    const fakes = ['1.1.1.1', '2.2.2.2', '3.3.3.3', '4.4.4.4', '5.5.5.5', '6.6.6.6'];
    for (const fake of fakes.slice(0, 5)) {
      const res = await post(BODY, { fake, via: '203.0.113.40' });
      expect(res.status, JSON.stringify(res.body)).toBe(201);
    }
    expect(games()).toBe(5);
    const sixth = await post(BODY, { fake: fakes[5]!, via: '203.0.113.40' });
    expect(sixth.status).toBe(429);
    expect(ApiError.parse(sixth.body)).toMatchObject({ code: 'create_limit' });
    expect(games()).toBe(5);
  });

  it('ISK-244_C8_default_scenario_route_gone', async () => {
    const res = await fetch(`${server!.url}/api/scenario/default`, { headers: { 'x-create-code': 'anything' } });
    const text = await res.text();
    expect(res.status).toBe(404);
    expect(text).not.toContain('astral-rift');
    // The server itself is up: the same call to a real route answers.
    expect((await fetch(`${server!.url}/health`)).status).toBe(200);
  });
});

describe('ISK-244 contract', () => {
  it('ISK-244_C11_contract_without_create_code', () => {
    const fields = Object.keys(CreateGameRequest.shape);
    expect(fields).toContain('gameName');
    expect(fields).not.toContain('createCode');
    expect(fields).not.toContain('scenario');
    const paths = CONTRACT.filter((i) => i.kind === 'http').map((i) => `${i.method} ${i.path}`);
    expect(paths).toContain('POST /api/games');
    expect(paths).not.toContain('GET /api/scenario/default');
    expect(JSON.stringify(CONTRACT)).not.toContain('createCode');
  });
});

describe('ISK-244 config', () => {
  const BASE = { NODE_ENV: 'production', DB_PATH: '/data/isekai.sqlite', ADMIN_PASSWORD: 'admin-password-1' };

  it('ISK-244_review_prod_ignores_CREATE_LIMIT_PER_DAY', async () => {
    expect(resolveCreateLimitPerDay({ ...BASE, CREATE_LIMIT_PER_DAY: '1000' })).toBeUndefined();
    expect(resolveCreateLimitPerDay({ NODE_ENV: 'test', CREATE_LIMIT_PER_DAY: '1000' })).toBe(1000);

    const { dir, cleanup } = makeTempDir();
    const limit = resolveCreateLimitPerDay({ ...BASE, CREATE_LIMIT_PER_DAY: '1000' });
    const server = await startServer(
      { host: '127.0.0.1', port: 0, dbPath: `${dir}/isekai.sqlite` },
      { now: () => START, ai: loadAiConfig({ AI_PROVIDER: 'mock' }), aiLog: () => {}, rng: null, ...(limit ? { createLimitPerDay: limit } : {}) },
    );
    try {
      const post = async () => {
        const res = await fetch(`${server.url}/api/games`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(BODY) });
        return { status: res.status, body: (await res.json()) as unknown };
      };
      for (let i = 1; i <= 5; i++) expect((await post()).status).toBe(201);
      const sixth = await post();
      expect(sixth.status).toBe(429);
      expect(ApiError.parse(sixth.body)).toMatchObject({ code: 'create_limit' });
    } finally {
      await server.close();
      cleanup();
    }
  });

  it('ISK-244_C7_config_ignores_create_code', () => {
    const lines: string[] = [];
    const log = (line: string) => lines.push(line);
    const without = loadConfig({ ...BASE }, log);
    expect(without.dbPath).toBe(resolve('/data/isekai.sqlite'));
    expect(without).not.toHaveProperty('createCodeHash');

    const plain = 'plain-create-code-left-over';
    const hash = 'not-a-hash-left-over';
    const withLeftovers = loadConfig({ ...BASE, CREATE_CODE: plain, CREATE_CODE_HASH: hash }, log);
    expect(withLeftovers.dbPath).toBe(resolve('/data/isekai.sqlite'));
    expect(withLeftovers).not.toHaveProperty('createCodeHash');
    expect(JSON.stringify(withLeftovers)).not.toContain(plain);
    expect(lines.join('\n')).not.toContain(plain);
    expect(lines.join('\n')).not.toContain(hash);
    // A short plain value (the old 8-character minimum) no longer stops start-up either.
    expect(() => loadConfig({ ...BASE, CREATE_CODE: 'abc' }, log)).not.toThrow();
  });
});
