// ISK-244: the create form has no create code and no scenario step; the 5-rooms-a-day limit is shown under the create button.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CreateGameForm } from '../src/CreateGameForm.tsx';
import { mockHttp } from '../src/mock/http.ts';
import { SCENARIOS } from '../src/mock/scenarios.ts';

const LIMIT_MESSAGE = 'สร้างห้องครบ 5 ห้องของวันนี้แล้ว ลองใหม่พรุ่งนี้';

describe('ISK-244 create form', () => {
  beforeEach(() => sessionStorage.clear());
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    sessionStorage.clear();
  });

  it('ISK-244_C9_form_without_code_shows_limit', async () => {
    const scenario = SCENARIOS.find((s) => s.id === 'create-limit');
    expect(scenario).toBeDefined();
    const body = { gameName: 'หุบเขาเถ้าถ่าน', mode: 'online', humanGm: true, npcDialogue: 'normal', name: 'ไค', pin: '1234' };
    const mocked = mockHttp(scenario!, { method: 'POST', path: '/api/games', body }) as { status: number; body: unknown };
    expect(mocked.status).toBe(429);
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).endsWith('/api/games') && init?.method === 'POST') return Response.json(mocked.body, { status: mocked.status });
      throw new Error(`unexpected request ${init?.method ?? 'GET'} ${String(input)}`);
    });
    vi.stubGlobal('fetch', fetchMock);
    const onCreated = vi.fn();

    render(<CreateGameForm apiBaseUrl="" onCreated={onCreated} onBack={() => {}} />);
    expect(screen.queryByLabelText(/create code/i)).toBeNull();
    expect(document.body.textContent).not.toMatch(/create code/i);
    for (const [label, value] of [['ชื่อเกม', 'หุบเขาเถ้าถ่าน'], ['ชื่อผู้เล่นของคุณ', 'ไค'], ['PIN ของคุณ', '1234']] as const) {
      const input = screen.getByLabelText(label);
      fireEvent.change(input, { target: { value } });
      fireEvent.blur(input);
    }
    // A Human GM game: still no button that opens the scenario editor.
    fireEvent.click(screen.getByLabelText(/มี GM คน/));
    expect((screen.getByLabelText(/มี GM คน/) as HTMLInputElement).checked).toBe(true);
    expect(screen.queryByRole('button', { name: /scenario/i })).toBeNull();
    expect(screen.queryByRole('region', { name: /scenario/i })).toBeNull();

    const create = screen.getByRole('button', { name: 'สร้างเกมและรับโค้ด' });
    fireEvent.click(create);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const sent = JSON.parse(String(fetchMock.mock.calls[0]![1]!.body)) as Record<string, unknown>;
    expect(sent).not.toHaveProperty('createCode');
    expect(sent).not.toHaveProperty('scenario');

    const message = await screen.findByText(LIMIT_MESSAGE);
    // Under the create button.
    expect(create.compareDocumentPosition(message) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(onCreated).not.toHaveBeenCalled();
    // The filled values stay.
    expect((screen.getByLabelText('ชื่อเกม') as HTMLInputElement).value).toBe('หุบเขาเถ้าถ่าน');
    expect((screen.getByLabelText('ชื่อผู้เล่นของคุณ') as HTMLInputElement).value).toBe('ไค');
    expect((screen.getByLabelText('PIN ของคุณ') as HTMLInputElement).value).toBe('1234');
    expect((screen.getByLabelText(/มี GM คน/) as HTMLInputElement).checked).toBe(true);
  });
});
