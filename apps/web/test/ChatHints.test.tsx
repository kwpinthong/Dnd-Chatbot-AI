// ISK-269: the 'แนะนำ' line of an NPC reply is kept by the page per entry seq and drawn by the feed under that NPC's bubble.
import type { RoomEntry } from '@isekai/protocol';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ChatFeed } from '../src/play/chat/ChatFeed.tsx';

afterEach(cleanup);

const at = { day: 1, phase: 'EOSORIA', turn: 1 } as const;
const market = { id: 'market', name: 'ลานตลาด' };
const mine: RoomEntry = { seq: 8, kind: 'player', ...at, place: market, text: 'ขอพลังหน่อย', actor: { name: 'ลิน', avatarId: 'avatar-01' } };
const reply: RoomEntry = { seq: 9, kind: 'npc', ...at, place: market, text: 'เรื่องนั้นพูดกันปากเปล่าไม่ได้หรอกนะ', npc: { ref: 'n-noa', name: 'โนอา', kind: 'dialogue' } };

function feed(entries: RoomEntry[], hints: ReadonlyMap<number, string>) {
  return <ChatFeed entries={entries} placeId="market" placeName="ลานตลาด" astral={false} self={{ name: 'ลิน', avatarId: 'avatar-01' }} hints={hints} />;
}

describe('ISK-269 hints under NPC replies', () => {
  it('ISK_269_C4_hint_waits_for_entry', () => {
    const hints = new Map([[9, 'ลองคุกเข่า']]);
    const { container, rerender } = render(feed([mine], hints));
    // the hint is known but its entry is not here yet: nothing to hang it on
    expect(container.querySelectorAll('.chat-bubble--own')).toHaveLength(1);
    expect(container.querySelectorAll('.npc-chat__hint')).toHaveLength(0);
    rerender(feed([mine, reply], hints));
    const hint = container.querySelectorAll('.npc-chat__hint');
    expect(hint).toHaveLength(1);
    expect(hint[0]!.textContent).toBe('แนะนำ: ลองคุกเข่า');
    const item = hint[0]!.closest('li.chat-item')!;
    expect(item.textContent).toContain('เรื่องนั้นพูดกันปากเปล่าไม่ได้หรอกนะ');
    // under the bubble: the hint comes after the NPC's bubble in the same row
    const bubble = item.querySelector('.chat-box--npc')!;
    expect(bubble.compareDocumentPosition(hint[0]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
