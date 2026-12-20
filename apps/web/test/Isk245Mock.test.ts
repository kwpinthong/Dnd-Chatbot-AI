// ISK-245 C9: the contract row for PUT /api/game/scenario and the mock's answers to it.
import { ApiError, defaultScenario, GameScenarioResponse } from '@isekai/protocol';
import { CONTRACT, type HttpItem } from '@isekai/protocol/contract';
import { describe, expect, it } from 'vitest';
import { mockHttp } from '../src/mock/http.ts';
import { scenarioById } from '../src/mock/scenarios.ts';

const row = (method: string, path: string) => CONTRACT.find((i): i is HttpItem => i.kind === 'http' && i.method === method && i.path === path);

describe('ISK-245 contract + mock', () => {
  it('ISK-245_C9_registry_and_mock', () => {
    expect(row('PUT', '/api/game/scenario')?.status).toBe('ready');
    const get = row('GET', '/api/game/scenario');
    expect(get).toBeDefined();
    expect(get!.note).toBeDefined();
    expect(get!.note).not.toContain('อ่านอย่างเดียว');

    const mock = (scenario: unknown) => mockHttp(scenarioById('lobby'), { method: 'PUT', path: '/api/game/scenario', body: { scenario } });

    const edited = defaultScenario();
    edited.npcs[0]!.personality = 'ใจเย็น';
    const good = mock(edited) as { status: number; body: unknown };
    expect(good.status).toBe(200);
    expect(GameScenarioResponse.parse(good.body).scenario.npcs[0]!.personality).toBe('ใจเย็น');

    const broken = defaultScenario();
    broken.npcs[0]!.name = '';
    const bad = mock(broken) as { status: number; body: unknown };
    expect(bad.status).toBe(400);
    const error = ApiError.parse(bad.body);
    expect(error.code).toBe('invalid_input');
    expect(typeof (error as { fields: Record<string, string> }).fields['npcs.0.name']).toBe('string');
  });
});
