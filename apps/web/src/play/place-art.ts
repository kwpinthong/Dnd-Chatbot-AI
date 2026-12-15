import { PHASES } from '@isekai/protocol';

/**
 * GEN-132: the painted place images by place id and period, the ONE table in the app. `eager` + `import: 'default'`
 * gives only the hashed URL of each file (nothing is inlined, nothing is downloaded): the browser fetches a file only
 * when an <img> uses its URL, so the page loads the one image on screen, not all 52.
 */
const FILES = import.meta.glob<string>('../assets/illustrations/place-*.webp', { eager: true, import: 'default' });

/** "inn-eosoria" -> URL. */
export const PLACE_ART_TABLE: Readonly<Record<string, string>> = Object.fromEntries(Object.entries(FILES).map(([path, url]) => [/place-(.+)\.webp$/.exec(path)![1]!, url]));

const KNOWN_PHASES: readonly string[] = PHASES;

/**
 * The image of this place at this period (`phase` as the room sends it, upper case), or null when there is none:
 * a place without art, or a period we do not know, gets the empty frame. A missing period of a place that has art
 * falls back to its EOSORIA image.
 */
export function placeArt(placeId: string | undefined, phase: string | undefined): string | null {
  if (!placeId || !phase || !KNOWN_PHASES.includes(phase)) return null;
  return PLACE_ART_TABLE[`${placeId}-${phase.toLowerCase()}`] ?? PLACE_ART_TABLE[`${placeId}-eosoria`] ?? null;
}

/**
 * ISK-217: the place CARDS (assets/place-cards/<id>.webp, 15 files): the map's place card, the origin card and the
 * cover of a game (cover.ts) read this one table. `eager` + `import: 'default'` gives only the hashed URLs.
 */
const CARDS = import.meta.glob<string>('../assets/place-cards/*.webp', { eager: true, import: 'default' });

/** The card URLs by place id, in file-name order (so a choice by index does not depend on the build's order). */
export const PLACE_CARDS: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(CARDS)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([path, url]) => [/([^/]+)\.webp$/.exec(path)![1]!, url]),
);

/**
 * The card of this place, or null (no card: the caller shows its own picture). The secret place has no file in assets/place-cards
 * on purpose (CREDITS.md; the build must never name it, test/isk-161-bundle), so it has none here until it is found and shipped.
 */
export function placeCard(id: string): string | null {
  return PLACE_CARDS[id] ?? null;
}
