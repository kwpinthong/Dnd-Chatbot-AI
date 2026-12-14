// ISK-266 C8: without ResizeObserver the action bar still renders (no throw) and sets no --dock-notes-h on the frame.
import { RoomState } from '@isekai/protocol';
import { CONTRACT_FIXTURES } from '@isekai/protocol/contract';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ActionBar, EMPTY_DRAFT } from '../src/play/chat/ActionBar.tsx';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const base = RoomState.parse(CONTRACT_FIXTURES.RoomState[0]);
const room: RoomState = { ...base, status: 'collecting', you: { ...base.you, lock: null, action: { text: 'เดินทางไปยังป่านอกเมือง', visibility: 'public', rest: false } } };

describe('ISK-266', () => {
  it('ISK_266_C8_no_resize_observer_no_throw', () => {
    vi.stubGlobal('ResizeObserver', undefined);
    const { container } = render(
      <div className="v3 v3--core">
        <ActionBar room={room} seenBy={3} draft={EMPTY_DRAFT} setDraft={() => {}} problem={undefined} sending={false} onSend={() => {}} onRetry={() => {}} />
      </div>,
    );
    // the sent bar really is there (the case is about this state)
    expect(screen.getByRole('button', { name: 'แก้ไข' })).toBeTruthy();
    const frame = container.querySelector<HTMLElement>('.v3.v3--core')!;
    expect(['', '0px']).toContain(frame.style.getPropertyValue('--dock-notes-h'));
  });
});
