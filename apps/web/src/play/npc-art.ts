import type { BondView } from '@isekai/protocol';

/** Core NPC pictures: `npc-NN-<feeling>.webp`, 640 px on a clear ground. The server says which number an NPC is (`art`). */
const FILES = import.meta.glob<string>('../assets/npcs/npc-*.webp', { eager: true, import: 'default' });

export type Feeling = 'calm' | 'warm' | 'curious' | 'guarded';

/** The face an NPC makes when nothing says otherwise (`defaultFeeling` of the Core manifest); calm for the rest. */
const USUAL: Readonly<Record<string, Feeling>> = {
  'npc-01': 'guarded',
  'npc-03': 'warm',
  'npc-04': 'guarded',
  'npc-05': 'guarded',
  'npc-08': 'warm',
  'npc-10': 'curious',
  'npc-11': 'guarded',
  'npc-13': 'warm',
  'npc-14': 'guarded',
};

export const npcArt = (art: string, feeling: Feeling = npcFeeling(art)): string | null => FILES[`../assets/npcs/${art}-${feeling}.webp`] ?? null;

/**
 * Which of the four faces to draw, only from what the player already sees: the bond word of a companion (close = warm,
 * hostile = guarded), then how it last spoke (a bystander's reaction = curious), then its usual face.
 */
export function npcFeeling(art: string, bond?: BondView | undefined, lastLine?: 'dialogue' | 'reaction' | undefined): Feeling {
  if (bond && bond.step >= 5) return 'warm';
  if (bond && bond.step <= 2) return 'guarded';
  if (lastLine === 'reaction') return 'curious';
  return USUAL[art] ?? 'calm';
}
