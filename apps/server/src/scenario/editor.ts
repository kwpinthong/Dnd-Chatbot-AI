import { defaultScenario, parseScenario, type GameScenarioResponse } from '@isekai/protocol';
import { eq } from 'drizzle-orm';
import type { Db } from '../db/client.ts';
import { game } from '../db/schema.ts';
import type { GameRow, MemberRow } from '../game/service.ts';
import { copyTemplateForGame, getGameScenario, updateGameScenario } from './store.ts';

/**
 * The game's scenario as its Human GM reads it (GEN-046): players never get scenario content, and a game without a
 * Human GM has nobody reading it (Q-028). ISK-017: it is set once at creation (POST /api/games); nobody edits it after.
 * Inserting events during play is the GM console's job (GEN-058).
 */
export type ScenarioEditOutcome = ({ kind: 'ok' } & GameScenarioResponse) | { kind: 'forbidden' };

export const canEditScenario = (row: GameRow, viewer: MemberRow) =>
  row.humanGm && viewer.role === 'gm' && row.startedAt === null;

/** ISK-245: PUT /api/game/scenario: the Human GM saves the game's scenario before the start. */
export type ScenarioSaveOutcome = ({ kind: 'ok' } & GameScenarioResponse) | { kind: 'forbidden' } | { kind: 'game_started' } | { kind: 'invalid'; fields: Record<string, string> };

/**
 * `skillNames`: the names of the sheet's Ability rows (ISK-239); an NPC skill outside them is refused as
 * `npcs.<i>.skills.<j>`. Left out = not checked (the schema alone).
 */
export function saveScenario(db: Db, actor: MemberRow, input: unknown, now: number, skillNames?: ReadonlySet<string>): ScenarioSaveOutcome {
  const row = db.select().from(game).where(eq(game.id, actor.gameId)).get();
  if (!row || !row.humanGm || actor.role !== 'gm') return { kind: 'forbidden' };
  if (row.startedAt !== null) return { kind: 'game_started' };
  const parsed = parseScenario(input);
  const fields: Record<string, string> = {};
  if (!parsed.ok) {
    for (const issue of parsed.errors) fields[issue.path || 'scenario'] ??= issue.message;
    return { kind: 'invalid', fields };
  }
  if (skillNames) {
    parsed.scenario.npcs.forEach((n, i) =>
      n.skills.forEach((skill, j) => {
        if (!skillNames.has(skill)) fields[`npcs.${i}.skills.${j}`] = `ไม่พบสกิล "${skill}" เลือกจากรายการสกิล`;
      }),
    );
    if (Object.keys(fields).length > 0) return { kind: 'invalid', fields };
  }
  const saved = updateGameScenario(db, row.id, parsed.scenario, now);
  // A game made before it had its own copy: store the sent one.
  const scenario = saved.ok ? saved.scenario : copyTemplateForGame(db, row.id, parsed.scenario, now);
  return { kind: 'ok', scenario, locked: false };
}

export function readScenario(db: Db, actor: MemberRow): ScenarioEditOutcome {
  const row = db.select().from(game).where(eq(game.id, actor.gameId)).get();
  if (!row || !row.humanGm || actor.role !== 'gm') return { kind: 'forbidden' };
  const scenario = getGameScenario(db, row.id) ?? defaultScenario();
  return { kind: 'ok', scenario, locked: row.startedAt !== null };
}
