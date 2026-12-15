import { PLACE_CARDS, placeCard } from './place-art.ts';

/**
 * ISK-207 / ISK-208: the cover picture of a game = one place card (place-art.ts, no astral-rift) chosen by a hash of the
 * game id, so a game gets the same picture every time. ISK-217: the table is the one of place-art.ts.
 */
const COVERS: readonly string[] = Object.keys(PLACE_CARDS).flatMap((id) => placeCard(id) ?? []);

/** FNV-1a over the UTF-16 units of the id. */
function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

export function coverFor(gameId: string): string {
  return COVERS[hash(gameId) % COVERS.length]!;
}
