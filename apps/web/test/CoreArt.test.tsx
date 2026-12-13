// The Core art on the Play page: which NPC stands on the scene, which face it makes, item pictures by name.
import type { NpcView, RoomEntry } from '@isekai/protocol';
import { cleanup, render } from '@testing-library/react';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { items } from '../src/assets/items-index.json';
import { SceneStage } from '../src/play/chat/SceneStage.tsx';
import { npcArt, npcFeeling } from '../src/play/npc-art.ts';
import { itemArt } from '../src/ui/gen-art.ts';

const ASSETS = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'assets');
afterEach(cleanup);

describe('SceneStage', () => {
  const a: NpcView = { ref: 'a', name: 'ชายเอ', nameRevealed: false, art: 'npc-01' };
  const b: NpcView = { ref: 'b', name: 'หญิงบี', nameRevealed: false, art: 'npc-02' };
  const plain: NpcView = { ref: 'c', name: 'คนซี', nameRevealed: false };
  const line = (ref: string, kind: 'dialogue' | 'reaction') => ({ seq: 1, kind: 'npc', npc: { ref, name: ref, kind } }) as unknown as RoomEntry;
  const plate = (npcs: NpcView[], entries: RoomEntry[] = [], talkingTo?: string) => {
    cleanup();
    return render(<SceneStage place={{ id: 'fountain', name: 'น้ำพุ' }} phase="SOLARION" npcs={npcs} companions={[]} entries={entries} talkingTo={talkingTo} />).container;
  };

  it('the one we talk to, else the last one here who spoke, else the first with a picture', () => {
    expect(plate([plain, a, b]).querySelector('.scene__plate')?.textContent).toBe('ชายเอ');
    expect(plate([a, b], [line('b', 'dialogue')]).querySelector('.scene__plate')?.textContent).toBe('หญิงบี');
    expect(plate([a, b], [line('gone', 'dialogue')]).querySelector('.scene__plate')?.textContent).toBe('ชายเอ');
    expect(plate([a, b], [line('b', 'dialogue')], 'a').querySelector('.scene__plate')?.textContent).toBe('ชายเอ');
  });

  it('nobody with a picture: the place alone', () => {
    const c = plate([plain]);
    expect(c.querySelector('.scene__place')).toBeTruthy();
    expect(c.querySelector('.scene__npc')).toBeNull();
  });
});

describe('pictures', () => {
  it('the face comes from the bond, then the last line, then the usual face', () => {
    expect(npcFeeling('npc-01', { word: 'ผูกพัน', step: 6 }, 'reaction')).toBe('warm');
    expect(npcFeeling('npc-03', { word: 'เกลียดชัง', step: 1 })).toBe('guarded');
    expect(npcFeeling('npc-01', undefined, 'reaction')).toBe('curious');
    expect(npcFeeling('npc-01')).toBe('guarded');
  });

  it('15 NPCs have all four faces; an unknown number has none', () => {
    for (let n = 1; n <= 15; n++) for (const f of ['calm', 'warm', 'curious', 'guarded'] as const) expect(npcArt(`npc-${String(n).padStart(2, '0')}`, f)).toBeTruthy();
    expect(npcArt('npc-99')).toBeNull();
  });

  it('items: every file is there; found by the Thai name, the English name and "English (ไทย)"', () => {
    for (const i of items) expect(existsSync(join(ASSETS, i.file)), i.file).toBe(true);
    expect(itemArt('หน้ากากกรองหมอก')).toContain('item-env-forest');
    expect(itemArt('Blessed Loaf of Dawn (ขนมปังอวยพรยามเช้า)')).toContain('item-g-mnd-f');
    expect(itemArt('Kris of Soul Thirst (กริชคดกระหายวิญญาณ)')).toContain('item-kris');
    expect(itemArt('ของที่ไม่มีในเกม')).toBeNull();
  });

  it('every item of the game has its picture', () => {
    const game = JSON.parse(readFileSync(join(ASSETS, '../../../server/assets/item.json'), 'utf8')) as { name: string }[];
    expect(game.filter((i) => !itemArt(i.name)).map((i) => i.name)).toEqual([]);
  });
});
