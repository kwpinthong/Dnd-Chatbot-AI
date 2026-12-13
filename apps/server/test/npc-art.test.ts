import { describe, expect, it } from 'vitest';
import { loadGameAssets } from '../src/assets/load.ts';
import { npcArt } from '../src/companions/npc-art.ts';
import { sheetNpcFor, sheetNpcs } from '../src/companions/sheet.ts';

const assets = loadGameAssets();
const art = (alias: string, bond?: Parameters<typeof npcArt>[1]) => npcArt(sheetNpcFor(assets, { alias, name: alias }), bond);

describe('the picture of an NPC (Core art)', () => {
  it('every NPC of the sheet has its own picture number', () => {
    const all = assets.npcs.map((n) => npcArt(sheetNpcs(assets).get(n.aliases[0]!), undefined).art);
    expect(all.every((a) => /^npc-\d{2}$/.test(a ?? ''))).toBe(true);
    expect(new Set(all).size).toBe(all.length);
  });

  it('an evolved form is sent only once this player has evolved it', () => {
    expect(art('โนอา', { evolvedGrade: null, evolvedAlignment: null })).toEqual({ art: 'npc-01' });
    expect(art('โนอา', { evolvedGrade: 'SS', evolvedAlignment: 'Good' })).toEqual({ art: 'npc-13' });
    expect(art('โนอา', { evolvedGrade: 'SS', evolvedAlignment: 'Evil' })).toEqual({ art: 'npc-14' });
    expect(art('ลูเซีย', { evolvedGrade: 'SS', evolvedAlignment: 'Neutral' })).toEqual({ art: 'npc-15' });
  });

  it('an NPC that is not in the sheet has none', () => {
    expect(npcArt(undefined, undefined)).toEqual({});
  });
});
