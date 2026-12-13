// ISK-248: the design-play mock shows the content of the Core boards (UI-P1 / UI-P2), plus the no-NPC and NPC-swap scenarios.
import { CharacterView } from '@isekai/protocol';
import { describe, expect, it } from 'vitest';
import { DESIGN_CHARACTER, DESIGN_ROOM, SCENARIOS, scenarioById } from '../src/mock/scenarios.ts';
import { npcArt } from '../src/play/npc-art.ts';

const find = (id: string) => SCENARIOS.find((s) => s.id === id);

describe('ISK-248', () => {
  it('ISK-248_C2_npc_art_path', () => {
    const surroundings = find('design-play')!.http['GET /api/game/surroundings'] as { body: { npcs: { art?: string }[] } };
    expect(surroundings.body.npcs[0]!.art).toBe('npc-09');
    expect(npcArt('npc-09', 'guarded')).toMatch(/npcs\/npc-09-guarded[^/]*\.webp$/);
  });

  it('ISK-248_C3_room', () => {
    expect(DESIGN_ROOM.members.map((m) => m.name)).toEqual(['ไค', 'มิน', 'ต้น', 'เมย์']);
    expect(DESIGN_ROOM.submittedCount).toBe(3);
    expect(DESIGN_ROOM.phase).toBe('NOCTHERION');
    expect(DESIGN_ROOM.weather?.weather).toBe('Rain');
    for (const m of DESIGN_ROOM.members.slice(1)) {
      expect(m).not.toHaveProperty('hp');
      expect(m).not.toHaveProperty('submitted');
    }
  });

  it('ISK-248_C4_character', () => {
    expect(DESIGN_CHARACTER.conduct).toBe('ใจดี');
    expect(DESIGN_CHARACTER.statuses.map((s) => s.label)).toEqual(['หวาดกลัว']);
    expect(CharacterView.safeParse(DESIGN_CHARACTER).success).toBe(true);
  });

  it('ISK-248_C6_npc_swap', () => {
    const swap = find('design-play-npc-swap')!;
    const last = swap.room.entries.at(-1)!;
    expect(last.kind).toBe('npc');
    expect(last.npc?.ref).toBe('n-npc01');
    expect(last.npc?.kind).toBe('dialogue');
    expect(last.npc?.art).toBe('npc-01');
    expect(swap.talkingTo).toBeUndefined();
    expect(find('design-play')!.talkingTo).toBe('n-serena');
  });

  it('ISK-248_C7_talking_and_draft', () => {
    const s = scenarioById('design-play');
    expect(s.talkingTo).toBe('n-serena');
    expect(s.draft).toBe('ข้าจะยืนบังมินไว้ แล้วฟัน Luminous Strike');
    expect(s.draft!.length).toBe(41);
    const others = SCENARIOS.filter((x) => x.id !== 'design-play');
    expect(others.length).toBeGreaterThan(10);
    for (const o of others) {
      expect(o.talkingTo).toBeUndefined();
      expect(o.draft === undefined || o.id === 'design-play-no-npc' || o.id === 'design-play-npc-swap').toBe(true);
    }
    expect(find('design-play-no-npc')!.talkingTo).toBeUndefined();
  });
});
