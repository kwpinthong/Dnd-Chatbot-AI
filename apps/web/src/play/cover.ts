/**
 * ISK-207 / ISK-208: the cover picture of a game = one place card (assets/place-cards/*.webp, 15 files, no astral-rift)
 * chosen by a hash of the game id, so a game gets the same picture every time. `eager` + `import: 'default'` gives only
 * the hashed URL of each file: the browser fetches a file only when an <img> uses it.
 */
const FILES = import.meta.glob<string>('../assets/place-cards/*.webp', { eager: true, import: 'default' });

/** The card URLs in file-name order (so the choice does not depend on the build's order). */
const COVERS: readonly string[] = Object.entries(FILES)
  .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  .map(([, url]) => url);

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
