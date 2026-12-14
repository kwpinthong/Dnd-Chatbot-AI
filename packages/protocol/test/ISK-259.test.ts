import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CreateGameRequest, JoinRequest } from '../src/index.ts';
import { CONTRACT, CONTRACT_DOC_BEGIN, CONTRACT_DOC_END, CONTRACT_FIXTURES, renderContractDocs, type HttpItem } from '../src/contract/index.ts';

/** ISK-259: the contract of join / create / me has no player PIN, and docs/contract.md is the registry rendered. */
describe('ISK-259 contract without a PIN', () => {
  it('ISK-259_C9_contract_without_pin', () => {
    const http = CONTRACT.filter((i): i is HttpItem => i.kind === 'http');
    const route = (method: string, path: string) => http.find((i) => i.method === method && i.path === path);
    for (const [method, path] of [['POST', '/api/join'], ['POST', '/api/games'], ['GET', '/api/me']] as const) {
      expect(route(method, path)?.status, `${method} ${path}`).toBe('ready');
    }

    expect(Object.keys(JoinRequest.shape)).toEqual(['inviteCode', 'name']);
    expect(Object.keys(CreateGameRequest.shape)).toContain('name');
    expect(Object.keys(CreateGameRequest.shape)).not.toContain('pin');
    for (const body of [...CONTRACT_FIXTURES.JoinRequest!, ...CONTRACT_FIXTURES.CreateGameRequest!]) expect(body).not.toHaveProperty('pin');

    const doc = readFileSync(new URL('../../../docs/contract.md', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
    const table = doc.slice(doc.indexOf(CONTRACT_DOC_BEGIN), doc.indexOf(CONTRACT_DOC_END) + CONTRACT_DOC_END.length);
    expect(table).toBe(renderContractDocs());
    const joinRow = table.split('\n').find((line) => line.includes('`POST /api/join`'));
    expect(joinRow).toContain('โค้ดห้อง + ชื่อเดิม = member เดิม');
    expect(table).not.toMatch(/ชื่อ \+ PIN/);
  });
});
