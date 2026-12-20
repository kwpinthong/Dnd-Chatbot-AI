// ISK-284: no painted gold ring on any Avatar; the grade-coloured 2px border shows instead.
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Avatar, NpcBubble } from '../src/play/chat/Bubbles.tsx';

afterEach(cleanup);

describe('ISK-284', () => {
  it('ISK-284_C1_graded_npc_has_no_ring', () => {
    const { container } = render(<NpcBubble name="ลูเซีย" grade="S" text="สวัสดี" />);
    const av = container.querySelector('.chat-avatar');
    expect(av).not.toBeNull();
    expect(av?.textContent).toContain('ล');
    expect(av?.querySelector('.chat-avatar__ring')).toBeNull();
    expect(av?.getAttribute('data-ring')).toBe('s');
    expect(av?.classList.contains('chat-avatar--g-s')).toBe(true);
  });

  it('ISK-284_C2_own_avatar_has_face_no_ring', () => {
    const { container } = render(<Avatar name="เรา" own avatarId="avatar-03" size="lg" />);
    const face = container.querySelector('img.chat-avatar__face');
    expect(face).not.toBeNull();
    expect(face?.getAttribute('src')).toContain('avatar-03');
    expect(container.querySelector('.chat-avatar__ring')).toBeNull();
  });

  it('ISK-284_C3_no_grade_no_ring_no_grade_class', () => {
    const { container } = render(<NpcBubble name="ชาวบ้าน" text="..." />);
    const av = container.querySelector('.chat-avatar');
    expect(av).not.toBeNull();
    expect(av?.querySelector('.chat-avatar__ring')).toBeNull();
    expect(av?.getAttribute('data-ring')).toBe('b');
    expect(av?.classList.contains('chat-avatar--plain')).toBe(true);
    expect([...(av?.classList ?? [])].some((c) => c.startsWith('chat-avatar--g-'))).toBe(false);
  });
});
