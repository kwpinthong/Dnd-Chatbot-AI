import { describe, expect, it } from 'vitest';
import { loadGameAssets } from '../src/assets/load.ts';
import { npcArt } from '../src/companions/npc-art.ts';
import { sheetNpcFor } from '../src/companions/sheet.ts';

const assets = loadGameAssets();
const view = (alias: string, bond?: Parameters<typeof npcArt>[1]) =>
  JSON.stringify(npcArt(sheetNpcFor(assets, { alias, name: alias }), bond));

describe('ISK-246 evolved NPC art stays server-gated', () => {
  it('ISK-246_C5_locked: not evolved -> base art, never npc-13/14/15', () => {
    for (const bond of [undefined, { evolvedGrade: null, evolvedAlignment: null }] as const) {
      expect(view('โนอา', bond)).toContain('npc-01');
      expect(view('ลูเซีย', bond)).toContain('npc-02');
      for (const v of [view('โนอา', bond), view('ลูเซีย', bond)]) expect(v).not.toMatch(/npc-1[345]/);
    }
  });

  it('ISK-246_C5_unlocked: evolved -> npc-13', () => {
    const v = view('โนอา', { evolvedGrade: 'SS', evolvedAlignment: 'Good' });
    expect(v).toContain('npc-13');
    expect(v).not.toContain('npc-01');
  });
});
