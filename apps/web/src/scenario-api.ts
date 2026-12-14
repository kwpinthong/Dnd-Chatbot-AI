import { ApiError, GameScenarioResponse, type Scenario } from '@isekai/protocol';
import { apiUrl, fetchWithTimeout } from './session.ts';

const UNREACHABLE = 'ติดต่อ server ไม่ได้ ลองใหม่อีกครั้ง';

/** GET /api/game/scenario: the Human GM's copy of the game's scenario (`locked` once the game has started). */
export type ScenarioResult = { kind: 'ok'; data: GameScenarioResponse } | { kind: 'session_lost' } | { kind: 'error'; message: string };

/** ISK-245: PUT /api/game/scenario; a 400 carries the server's messages by field path. */
export type ScenarioSaveResult =
  | { kind: 'ok'; data: GameScenarioResponse }
  | { kind: 'session_lost' }
  | { kind: 'invalid'; message: string; fields: Record<string, string> }
  | { kind: 'error'; message: string };

async function send(baseUrl: string, token: string, init: { method: 'GET' } | { method: 'PUT'; scenario: Scenario }) {
  const headers: Record<string, string> = { authorization: `Bearer ${token}` };
  if (init.method === 'PUT') headers['content-type'] = 'application/json';
  const res = await fetchWithTimeout(apiUrl(baseUrl, '/api/game/scenario'), {
    method: init.method,
    headers,
    ...(init.method === 'PUT' ? { body: JSON.stringify({ scenario: init.scenario }) } : {}),
  });
  return { res, json: (await res.json()) as unknown };
}

export async function scenarioCall(baseUrl: string, token: string): Promise<ScenarioResult> {
  let sent: Awaited<ReturnType<typeof send>>;
  try {
    sent = await send(baseUrl, token, { method: 'GET' });
  } catch {
    return { kind: 'error', message: UNREACHABLE };
  }
  const { res, json } = sent;
  if (res.ok) {
    const parsed = GameScenarioResponse.safeParse(json);
    return parsed.success ? { kind: 'ok', data: parsed.data } : { kind: 'error', message: UNREACHABLE };
  }
  if (res.status === 401) return { kind: 'session_lost' };
  const error = ApiError.safeParse(json);
  return { kind: 'error', message: error.success ? error.data.message : UNREACHABLE };
}

export async function scenarioSaveCall(baseUrl: string, token: string, scenario: Scenario): Promise<ScenarioSaveResult> {
  let sent: Awaited<ReturnType<typeof send>>;
  try {
    sent = await send(baseUrl, token, { method: 'PUT', scenario });
  } catch {
    return { kind: 'error', message: UNREACHABLE };
  }
  const { res, json } = sent;
  if (res.ok) {
    const parsed = GameScenarioResponse.safeParse(json);
    return parsed.success ? { kind: 'ok', data: parsed.data } : { kind: 'error', message: UNREACHABLE };
  }
  if (res.status === 401) return { kind: 'session_lost' };
  const error = ApiError.safeParse(json);
  if (!error.success) return { kind: 'error', message: UNREACHABLE };
  if (error.data.code === 'invalid_input') return { kind: 'invalid', message: error.data.message, fields: error.data.fields };
  return { kind: 'error', message: error.data.message };
}
