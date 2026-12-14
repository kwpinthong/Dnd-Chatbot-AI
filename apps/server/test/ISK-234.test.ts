import { AdminSessionResponse, AppearanceOptionsResponse, CharacterResponse, CreateGameResponse, OriginResponse, type OriginView } from '@isekai/protocol';
import type { Rng } from '@isekai/rules';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadAiConfig } from '../src/ai/config.ts';
import { hashPin } from '../src/auth/pin.ts';
import { startServer, type RunningServer } from '../src/server.ts';
import { makeTempDir } from './helpers.ts';
import { caller, CLOCK, CREATE_CODE, startedTable, startTestServer, type Call, type Seat, type Table } from './visibility-fixture.ts';

// ISK-234: a character has a sex and an age (chips, optional) that go into the appearance sentence the AI reads;
// the origin card says how rare the start is.

const ADMIN_CODE = 'ทดสอบ-เพศ-234';
const SET = 'Appearance_Options';
const CHIPS = { hairColor: 'black', hairStyle: 'long', eyes: 'blue', build: 'tall', outfit: 'traveler', feature: 'scar' };
const OLD_SENTENCE = 'ผมยาวสีดำ ดวงตาสีฟ้า รูปร่างผอมสูง สวมชุดเดินทาง มีแผลเป็นที่แก้ม';
const body = (traits: Record<string, unknown>) => ({ name: 'ลิน', personality: 'ช่างสังเกต พูดน้อย', avatarId: 'avatar-03', appearanceTraits: traits });

/** Hands out the given numbers in order. */
class ScriptedRng implements Rng {
  private readonly values: number[];
  constructor(values: number[]) {
    this.values = [...values];
  }
  nextInt(): number {
    const value = this.values.shift();
    if (value === undefined) throw new Error('ScriptedRng ran out');
    return value;
  }
}
const MUSICIAN = 1; // standard
const SICKLY = 7001; // special
const ASTRAL = 9901; // secret

describe('ISK-234 sex + age chips and origin rarity', { timeout: 120_000 }, () => {
  let dataDir = '';
  let cleanup = () => {};
  let server: RunningServer | undefined;
  let call: Call;

  beforeEach(() => {
    ({ dir: dataDir, cleanup } = makeTempDir());
  });
  afterEach(async () => {
    await server?.close();
    server = undefined;
    cleanup();
  });

  async function boot() {
    server = await startServer(
      { host: '127.0.0.1', port: 0, dbPath: join(dataDir, 'isekai.sqlite'), createCodeHash: await hashPin(CREATE_CODE), adminCodeHash: await hashPin(ADMIN_CODE) },
      { now: () => CLOCK, ai: loadAiConfig({ AI_PROVIDER: 'mock', AI_MAX_RETRIES: '0', AI_RETRY_DELAY_MS: '0' }), aiLog: () => {}, rng: null },
    );
    call = caller(server);
    const created = await call('POST', '/api/games', { body: { createCode: CREATE_CODE, gameName: 'โต๊ะเพศอายุ', mode: 'online', humanGm: false, name: 'ดิน', pin: '1234' } });
    expect(created.status, JSON.stringify(created.body)).toBe(200);
    return CreateGameResponse.parse(created.body).token;
  }

  /** Create with plain chips, then PUT the given traits; returns the PUT response. */
  async function putTraits(token: string, traits: Record<string, unknown>) {
    const first = await call('POST', '/api/game/character', { token, body: body(CHIPS) });
    expect(first.status, JSON.stringify(first.body)).toBe(201);
    return call('PUT', '/api/game/character', { token, body: body(traits) });
  }
  const getCharacter = async (token: string) => {
    const res = await call('GET', '/api/game/character', { token });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    return CharacterResponse.parse(res.body).character!;
  };

  it('ISK-234_C1_sex_age_saved_and_in_sentence', async () => {
    const token = await boot();
    const put = await putTraits(token, { ...CHIPS, sex: 'female', age: 'adult' });
    expect(put.status, JSON.stringify(put.body)).toBe(200);
    const me = await getCharacter(token);
    expect(me.appearanceTraits).toMatchObject({ sex: 'female', age: 'adult' });
    expect(me.appearance.startsWith('หญิง')).toBe(true);
    expect(me.appearance).toContain('ผู้ใหญ่');
  });

  it('ISK-234_C2_unspecified_left_out_of_sentence', async () => {
    const token = await boot();
    const put = await putTraits(token, { ...CHIPS, sex: 'unspecified', age: 'teen' });
    expect(put.status, JSON.stringify(put.body)).toBe(200);
    const me = await getCharacter(token);
    expect(me.appearanceTraits).toMatchObject({ sex: 'unspecified', age: 'teen' });
    expect(me.appearance).toContain('วัยรุ่น');
    expect(me.appearance).not.toContain('ไม่ระบุ');
  });

  it('ISK-234_C3_old_character_unchanged', async () => {
    const token = await boot();
    const first = await call('POST', '/api/game/character', { token, body: body(CHIPS) });
    expect(first.status, JSON.stringify(first.body)).toBe(201);
    const me = await getCharacter(token);
    expect(me.appearance).toBe(OLD_SENTENCE);
    expect(me.appearanceTraits).not.toHaveProperty('sex');
    expect(me.appearanceTraits).not.toHaveProperty('age');
  });

  it('ISK-234_C4_unknown_sex_is_refused_and_not_saved', async () => {
    const token = await boot();
    const put = await putTraits(token, { ...CHIPS, sex: 'robot' });
    expect(put.status).toBe(400);
    expect(put.body).toMatchObject({ code: 'invalid_trait', field: 'sex' });
    const me = await getCharacter(token);
    expect(me.appearance).toBe(OLD_SENTENCE);
    expect(me.appearanceTraits).not.toHaveProperty('sex');
  });

  it('ISK-234_C6_admin_options_have_sex_and_age', async () => {
    await boot();
    const login = await call('POST', '/api/admin/session', { body: { code: ADMIN_CODE } });
    const token = AdminSessionResponse.parse(login.body).token;
    const res = await call('GET', `/api/admin/game-data/${SET}`, { token });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    const value = (res.body as { value: { category: string; id: string }[] }).value;
    expect(value.filter((o) => o.category === 'sex').map((o) => o.id)).toEqual(['male', 'female', 'unspecified']);
    expect(value.filter((o) => o.category === 'age').map((o) => o.id)).toEqual(['teen', 'adult', 'middle-aged']);
    const pub = AppearanceOptionsResponse.parse((await call('GET', '/api/appearance-options')).body);
    expect(pub.categories.sex).toHaveLength(3);
    expect(pub.categories.age).toHaveLength(3);
  });

  it('ISK-234_C5_origin_rarity', async () => {
    server = await startTestServer(dataDir, { rng: new ScriptedRng([MUSICIAN, SICKLY, ASTRAL]) });
    const t: Table = await startedTable(server, false);
    const originOf = async (seat: Seat): Promise<OriginView> => {
      const res = await t.call('GET', '/api/game/origin', { token: seat.token });
      expect(res.status, JSON.stringify(res.body)).toBe(200);
      const parsed = OriginResponse.parse(res.body);
      if (parsed.view !== 'player' || parsed.origin === null) throw new Error('expected own origin');
      return parsed.origin;
    };
    const a = await originOf(t.a);
    const b = await originOf(t.b);
    const c = await originOf(t.c);
    expect([a.kind, b.kind, c.kind]).toEqual(['standard', 'special', 'secret']);
    expect(a.rarity).toEqual({ label: 'จุดเกิดทั่วไป', oneIn: null });
    expect(b.rarity).toEqual({ label: 'จุดเกิดหายาก', oneIn: 3 });
    expect(c.rarity).toEqual({ label: 'จุดเกิดลับ', oneIn: 100 });
  });
});
