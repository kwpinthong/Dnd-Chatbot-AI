import { afterEach, describe, expect, it } from 'vitest';
import type { AiCallRequest } from '../../src/ai/provider.ts';
import { createAnthropicProvider } from '../../src/ai/providers/anthropic.ts';
import { startAnthropicStub, type AnthropicStub } from './anthropic-stub.ts';
import { aiConfig, makeService, trigger, usageRows, type ServiceHarness } from './fixtures.ts';

const KEY = 'sk-test-KEY123456';
const API_MESSAGE = 'messages.0.content: text content blocks must be non-empty';
const BAD_REQUEST = { kind: 'status', status: 400, body: { type: 'error', error: { type: 'invalid_request_error', message: API_MESSAGE } } } as const;

function request(overrides: Partial<AiCallRequest> = {}): AiCallRequest {
  return {
    purpose: 'gm_adjudicate',
    model: 'claude-sonnet-5-5',
    system: [
      { id: 'a', text: 'a'.repeat(120), cache: false },
      { id: 'b', text: 'b'.repeat(45), cache: false },
    ],
    messages: [{ role: 'user', text: 'm'.repeat(300) }],
    output: { name: 'verdict', jsonSchema: { type: 'object' } },
    maxOutputTokens: 8000,
    effort: 'low',
    timeoutMs: 5000,
    ...overrides,
  } as AiCallRequest;
}

describe('ISK-275 Anthropic error detail', () => {
  let stub: AnthropicStub | undefined;
  let harness: ServiceHarness | undefined;

  afterEach(async () => {
    harness?.cleanup();
    harness = undefined;
    await stub?.close();
    stub = undefined;
  });

  const config = () => aiConfig({ AI_PROVIDER: 'anthropic', ANTHROPIC_API_KEY: KEY, ANTHROPIC_BASE_URL: stub!.baseUrl });

  it('ISK-275_C1_400_message_and_shape', async () => {
    stub = await startAnthropicStub();
    stub.queue(BAD_REQUEST);
    const result = await createAnthropicProvider(config()).call(request());
    expect(stub.requests).toHaveLength(1);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toBe('provider_error');
    expect(result.retryable).toBe(false);
    expect(result.detail.startsWith(`http 400 invalid_request_error: ${API_MESSAGE} | shape system=[120,45,`)).toBe(true);
    expect(result.detail).toContain('] cache=1 messages=[user:300] max_tokens=8000');
  });

  it('ISK-275_C2_500_truncated_scrubbed_no_shape', async () => {
    stub = await startAnthropicStub();
    stub.queue({ kind: 'status', status: 500, body: { error: { type: 'api_error', message: `${KEY} ${'x'.repeat(1000)}` } } });
    const result = await createAnthropicProvider(config()).call(request());
    expect(stub.requests).toHaveLength(1);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    const prefix = 'http 500 api_error: ';
    expect(result.detail.startsWith(`${prefix}[redacted] x`)).toBe(true);
    expect(result.detail.slice(prefix.length)).toHaveLength(300);
    expect(result.detail.slice(prefix.length)).toBe(`[redacted] ${'x'.repeat(289)}`);
    expect(result.detail).not.toContain(KEY);
    expect(result.detail).not.toContain(' | shape');
    expect(result.retryable).toBe(true);
  });

  it('ISK-275_C3_shape_has_only_numbers_and_roles', async () => {
    stub = await startAnthropicStub();
    stub.queue(BAD_REQUEST);
    const result = await createAnthropicProvider(config()).call(
      request({ messages: [{ role: 'user', text: 'ACTION_SECRET_ข้อความผู้เล่น' }, { role: 'assistant', text: 'ok' }] }),
    );
    expect(stub.requests).toHaveLength(1);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    const shape = result.detail.slice(result.detail.indexOf(' | ') + 3);
    expect(shape).toMatch(/^shape system=\[\d+(,\d+)*\] cache=\d+ messages=\[(user|assistant):\d+(,(user|assistant):\d+)*\] max_tokens=\d+$/);
    expect(result.detail).not.toContain('ACTION_SECRET');
  });

  it('ISK-275_C4_cache_counts_blocks_with_cache_control', async () => {
    stub = await startAnthropicStub();
    stub.queue(BAD_REQUEST);
    const result = await createAnthropicProvider(config()).call(
      request({
        system: [
          { id: 'a', text: 'a'.repeat(10), cache: true },
          { id: 'b', text: 'b'.repeat(10), cache: false },
        ],
      } as Partial<AiCallRequest>),
    );
    expect(stub.requests).toHaveLength(1);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.detail).toContain('cache=2');
  });

  it('ISK-275_C5_service_records_detail_in_usage_and_log', async () => {
    stub = await startAnthropicStub();
    stub.queue(BAD_REQUEST);
    const cfg = config();
    harness = makeService(createAnthropicProvider(cfg), cfg);
    const result = await harness.service.call(trigger('game-275'));
    expect(result.ok).toBe(false);
    const rows = usageRows(harness.opened.sqlite);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.ok).toBe(0);
    expect(rows[0]!.failure_reason?.startsWith('provider_error: http 400 invalid_request_error: messages.0.content')).toBe(true);
    expect(harness.logs.some((line) => line.includes('reason="provider_error: http 400 invalid_request_error: messages.0.content'))).toBe(true);
    expect(stub.requests).toHaveLength(1);
  });
});
