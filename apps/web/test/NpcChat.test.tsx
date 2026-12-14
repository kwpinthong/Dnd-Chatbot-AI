// GEN-149: tap an NPC at your place to open a chat box; the reply comes at once, a quota per period, "ลองใหม่" on an AI error.
import { RoomState } from '@isekai/protocol';
import { CONTRACT_FIXTURES } from '@isekai/protocol/contract';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HereList } from '../src/play/PlaceColumn.tsx';
import { NpcChatBox, type NpcChatApi } from '../src/play/chat/NpcChat.tsx';
import type { PlayData } from '../src/play/play-api.ts';

afterEach(cleanup);

const room = RoomState.parse(CONTRACT_FIXTURES.RoomState[0]);
const npc = { ref: 'r-merchant', name: 'พ่อค้าเร่ผู้สวมแว่นหนา' };
const data: PlayData = {
  character: undefined,
  people: [{ ref: 'p1', name: null, appearance: 'ชายร่างสูง', socialTitle: 'คนแปลกหน้า', injury: 'ปกติ' } as PlayData['people'][number]],
  npcs: [{ ref: npc.ref, name: npc.name, nameRevealed: false } as PlayData['npcs'][number]],
  seenBy: 2,
  companions: [],
  inventory: null,
};

function api(overrides: Partial<NpcChatApi> = {}): NpcChatApi {
  return {
    status: vi.fn().mockResolvedValue({ perPeriod: 5, left: 3 }),
    send: vi.fn().mockResolvedValue({ ok: true, data: { reply: 'คึกคักดี', suggestion: null, entrySeq: 12, status: { perPeriod: 5, left: 2 } } }),
    ...overrides,
  };
}

describe('GEN-149 NPC chat (web)', () => {
  it('C5: each NPC here has a [คุย] button (not the people); it opens the chat with that NPC', () => {
    const onChat = vi.fn();
    render(<HereList room={room} data={data} onSave={null} onChat={onChat} />);
    const buttons = screen.getAllByRole('button', { name: /^คุยกับ/ });
    expect(buttons).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: `คุยกับ ${npc.name}` }));
    expect(onChat).toHaveBeenCalledWith(npc);
  });

  it('C5: without NPCs at the place there is nothing to open', () => {
    render(<HereList room={room} data={{ ...data, npcs: [] }} onSave={null} onChat={vi.fn()} />);
    expect(screen.queryByRole('button', { name: /^คุยกับ/ })).toBeNull();
  });

  it('C1: a message is sent and the quota goes down; the answer is not drawn in the box (the feed shows it)', async () => {
    const chat = api();
    render(<NpcChatBox npc={npc} api={chat} onClose={() => {}} onSent={() => {}} />);
    await screen.findByText(/เหลือ 3\/5/);
    fireEvent.change(screen.getByLabelText(/ข้อความถึง/), { target: { value: 'ตลาดคึกคักไหม' } });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'ส่ง' })));
    expect(chat.send).toHaveBeenCalledWith(npc.ref, 'ตลาดคึกคักไหม', false);
    expect(screen.queryByText('คึกคักดี')).toBeNull();
    expect(screen.getByText(/เหลือ 2\/5/)).toBeTruthy();
  });

  it('ISK_269_C5_on_sent_without_lines', async () => {
    const onSent = vi.fn();
    const chat = api({ send: vi.fn().mockResolvedValue({ ok: true, data: { reply: 'ไม่ให้ฟรีหรอก', suggestion: 'ลองคุกเข่า', entrySeq: 9, status: { perPeriod: 5, left: 2 } } }) });
    const { container } = render(<NpcChatBox npc={npc} api={chat} onClose={() => {}} onSent={onSent} />);
    await screen.findByText(/เหลือ 3\/5/);
    fireEvent.change(screen.getByLabelText(/ข้อความถึง/), { target: { value: 'ขอดาบหน่อย' } });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'ส่ง' })));
    expect(chat.send).toHaveBeenCalledTimes(1);
    expect(onSent).toHaveBeenCalledTimes(1);
    expect(onSent).toHaveBeenCalledWith({ seq: 9, hint: 'ลองคุกเข่า' });
    expect(container.querySelectorAll('.npc-chat__line')).toHaveLength(0);
    expect(container.querySelectorAll('.chat-box--npc')).toHaveLength(0);
    expect(screen.queryByText('ไม่ให้ฟรีหรอก')).toBeNull();

    // no suggestion: onSent gets hint null and nothing is drawn
    const none = vi.fn();
    cleanup();
    const second = render(<NpcChatBox npc={npc} api={api({ send: vi.fn().mockResolvedValue({ ok: true, data: { reply: 'ว่าไง', suggestion: null, entrySeq: 12, status: { perPeriod: 5, left: 2 } } }) })} onClose={() => {}} onSent={none} />);
    await screen.findByText(/เหลือ 3\/5/);
    fireEvent.change(screen.getByLabelText(/ข้อความถึง/), { target: { value: 'สวัสดี' } });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'ส่ง' })));
    expect(none).toHaveBeenCalledWith({ seq: 12, hint: null });
    expect(second.container.querySelectorAll('.npc-chat__hint')).toHaveLength(0);
  });

  it('ISK_269_C6_error_keeps_retry_and_no_on_sent', async () => {
    const onSent = vi.fn();
    const send = vi.fn().mockResolvedValue({ ok: false, message: 'NPC ยังไม่ตอบ ลองใหม่อีกครั้ง', retry: true });
    render(<NpcChatBox npc={npc} api={api({ send })} onClose={() => {}} onSent={onSent} />);
    await screen.findByText(/เหลือ 3\/5/);
    fireEvent.change(screen.getByLabelText(/ข้อความถึง/), { target: { value: 'สวัสดี' } });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'ส่ง' })));
    expect(send).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('alert').textContent).toContain('NPC ยังไม่ตอบ');
    expect(screen.getByRole('button', { name: 'ลองใหม่' })).toBeTruthy();
    expect(onSent).not.toHaveBeenCalled();
  });

  it('C2: no messages left = the send button is off and says why', async () => {
    render(<NpcChatBox npc={npc} api={api({ status: vi.fn().mockResolvedValue({ perPeriod: 5, left: 0 }) })} onClose={() => {}} />);
    await waitFor(() => expect((screen.getByRole('button', { name: 'ส่ง' }) as HTMLButtonElement).disabled).toBe(true));
    expect(screen.getByText(/ครบ 5 ข้อความ.*ช่วงถัดไป/)).toBeTruthy();
  });

  it('C3: a whisper is sent as one; the suggestion goes to onSent (the feed draws it under the reply)', async () => {
    const onSent = vi.fn();
    const chat = api({ send: vi.fn().mockResolvedValue({ ok: true, data: { reply: 'ไม่ให้ฟรีหรอก', suggestion: 'ลองต่อรองซื้อเป็น action', entrySeq: 5, status: { perPeriod: 5, left: 2 } } }) });
    render(<NpcChatBox npc={npc} api={chat} onClose={() => {}} onSent={onSent} />);
    await screen.findByText(/เหลือ 3\/5/);
    fireEvent.click(screen.getByLabelText(/กระซิบ/));
    fireEvent.change(screen.getByLabelText(/ข้อความถึง/), { target: { value: 'ขอดาบหน่อย' } });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'ส่ง' })));
    expect(chat.send).toHaveBeenCalledWith(npc.ref, 'ขอดาบหน่อย', true);
    expect(onSent).toHaveBeenCalledWith({ seq: 5, hint: 'ลองต่อรองซื้อเป็น action' });
  });

  it('C8: an AI error shows the reason and [ลองใหม่], which sends the same message again', async () => {
    const send = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, message: 'NPC ยังไม่ตอบ ลองใหม่อีกครั้ง', retry: true })
      .mockResolvedValueOnce({ ok: true, data: { reply: 'ว่าไง', suggestion: null, entrySeq: 12, status: { perPeriod: 5, left: 2 } } });
    const onSent = vi.fn();
    render(<NpcChatBox npc={npc} api={api({ send })} onClose={() => {}} onSent={onSent} />);
    await screen.findByText(/เหลือ 3\/5/);
    fireEvent.change(screen.getByLabelText(/ข้อความถึง/), { target: { value: 'สวัสดี' } });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'ส่ง' })));
    expect(screen.getByRole('alert').textContent).toContain('NPC ยังไม่ตอบ');
    expect(screen.getByText(/เหลือ 3\/5/)).toBeTruthy();
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'ลองใหม่' })));
    expect(send).toHaveBeenLastCalledWith(npc.ref, 'สวัสดี', false);
    expect(onSent).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/เหลือ 2\/5/)).toBeTruthy();
  });
});
