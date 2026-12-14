/**
 * ISK-270: the repeat checker. A new narration / NPC line that is (nearly) the same as one of the latest lines, or that
 * holds a long sentence the latest lines already hold, is a `repeat` issue; gateStyle then asks the AI once to rewrite.
 * Thai has no spaces between words, so the similarity is the Dice coefficient of character bigrams.
 */
import type { StyleIssue } from './style-check.ts';

/** lines: how many latest lines to compare with; whole / sentence: the similarity at which a line / a sentence repeats. */
export const REPEAT_LIMITS = { lines: 5, whole: 0.8, sentence: 0.9 } as const;

/** Shortest sentence (code points, after normalize) worth comparing; shorter pieces are too common to mean a repeat. */
const MIN_SENTENCE = 20;

/** NFC; a {{…}} token becomes one '§'; whitespace and punctuation are dropped. */
function normalize(text: string): string {
  return text.normalize('NFC').replace(/\{\{[^}]*\}\}/g, '§').replace(/[^\p{L}\p{N}\p{M}§]/gu, '');
}

function bigrams(s: string): Map<string, number> {
  const chars = Array.from(s);
  const out = new Map<string, number>();
  for (let i = 0; i + 1 < chars.length; i++) {
    const g = chars[i]! + chars[i + 1]!;
    out.set(g, (out.get(g) ?? 0) + 1);
  }
  return out;
}

/** Dice coefficient of the character bigrams of the two texts after normalize, 0..1. */
export function similarity(a: string, b: string): number {
  const x = normalize(a);
  const y = normalize(b);
  if (x === '' || y === '') return 0;
  if (x === y) return 1;
  const gx = bigrams(x);
  const gy = bigrams(y);
  let total = 0;
  let common = 0;
  for (const n of gx.values()) total += n;
  for (const n of gy.values()) total += n;
  if (total === 0) return 0;
  for (const [g, n] of gx) common += Math.min(n, gy.get(g) ?? 0);
  return (2 * common) / total;
}

/** The pieces of `text` between spaces and . ! ? … 。 that are at least 20 code points long after normalize. */
export function sentences(text: string): string[] {
  return text.split(/[\s.!?…。]+/).filter((s) => Array.from(normalize(s)).length >= MIN_SENTENCE);
}

/** One `repeat` block issue when `text` repeats one of the latest `recent` lines (whole or by a sentence), else none. */
export function repeatIssues(text: string, recent: readonly string[], npcId: string | null): StyleIssue[] {
  const lines = recent.slice(-REPEAT_LIMITS.lines);
  const own = sentences(text);
  const hit = lines.some((r) => {
    if (similarity(text, r) >= REPEAT_LIMITS.whole) return true;
    const theirs = sentences(r);
    return own.some((s) => theirs.some((t) => similarity(s, t) >= REPEAT_LIMITS.sentence));
  });
  return hit ? [{ reason: 'repeat', fix: 'อย่าใช้ประโยค/การบรรยายเดิมซ้ำ ตอบสิ่งที่ผู้เล่นเพิ่งทำ/พูด', severity: 'block', npcId }] : [];
}
