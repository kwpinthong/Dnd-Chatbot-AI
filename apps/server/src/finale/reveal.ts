import type { GameReveal } from '@isekai/protocol';
import { karmaTitle, PERIODS, restorePhaseState } from '@isekai/rules';
import { and, asc, desc, eq, isNull, sql } from 'drizzle-orm';
import type { GameAssets } from '../assets/load.ts';
import type { DbOrTx } from '../db/client.ts';
import { character, characterOrigin, characterPresence, gameClose, gamePhase, member, roomEntry, roomEntryRecipient } from '../db/schema.ts';
import { titleOf } from '../game/character.ts';
import { companionIdsOf } from '../gm/finale.ts';
import { rulingsOf } from '../rating/store.ts';
import { ownEndingText } from '../room/entry-view.ts';
import { getGameScenario } from '../scenario/store.ts';
import { getEnding } from './store.ts';

/**
 * ISK-240: turns resolved in the whole game, counted from the point the game stopped at (2 turns a period). A game
 * that ended by itself resolved its last turn; a game the owner closed stopped on a turn that was never resolved.
 */
function turnsResolved(db: DbOrTx, gameId: string): number {
  const stored = db.select({ state: gamePhase.state }).from(gamePhase).where(eq(gamePhase.gameId, gameId)).get();
  if (!stored) return 0;
  const at = restorePhaseState(JSON.parse(stored.state));
  const closed = db.select({ id: gameClose.gameId }).from(gameClose).where(eq(gameClose.gameId, gameId)).get() !== undefined;
  const index = ((at.day - 1) * PERIODS.length + PERIODS.indexOf(at.phase)) * 2 + (at.turn - 1);
  return Math.max(0, index + (closed ? 0 : 1));
}

/**
 * The secret reveal of an ended game (GEN-059 C5): every player's real name, karma (Q-196: tier word +
 * number), Secret actions, companions, spawn point and ending outcome. The caller makes sure the game
 * ended: before that, none of it may reach a player. `viewerId`: their own epilogue reads like their log (ISK-008).
 */
export function revealFor(db: DbOrTx, assets: GameAssets, gameId: string, viewerId?: string): GameReveal {
  const ending = getEnding(db, gameId);
  const scenario = getGameScenario(db, gameId);
  const placeName = new Map((scenario?.locations ?? []).map((l) => [l.id, l.name]));
  const npcName = new Map((scenario?.npcs ?? []).map((n) => [n.id, n.name]));
  /** The ending the GM told this player (the last narration of the finale); null = not told yet. */
  const epilogueOf = (memberId: string) => {
    const text = db
      .select({ text: roomEntry.text })
      .from(roomEntry)
      .innerJoin(roomEntryRecipient, eq(roomEntryRecipient.entryId, roomEntry.id))
      .where(and(eq(roomEntry.gameId, gameId), eq(roomEntry.kind, 'narration'), eq(roomEntryRecipient.memberId, memberId), sql`json_extract(${roomEntry.meta}, '$.finale') = 1`))
      .orderBy(desc(roomEntry.id))
      .get()?.text ?? null;
    return text !== null && memberId === viewerId ? ownEndingText(db, gameId, text, { id: memberId, role: 'player' }, assets) : text;
  };
  const rows = db
    .select({
      memberId: member.id,
      lobbyName: member.name,
      characterName: character.name,
      karma: character.karma,
      appearance: character.appearance,
      title: { reputation: character.reputation, initialTitle: character.initialTitle },
      spawn: characterPresence.spawnLocationId,
    })
    .from(member)
    .innerJoin(character, eq(character.memberId, member.id))
    .leftJoin(characterPresence, eq(characterPresence.memberId, member.id))
    .where(and(eq(member.gameId, gameId), isNull(member.kickedAt), eq(member.role, 'player')))
    // rowid breaks ties in insert order, as `activeMembers` does.
    .orderBy(asc(member.createdAt), sql`member.rowid`)
    .all();
  // GEN-078: each carries the `sourceRef` a 👍 names; oldest first.
  const secrets = rulingsOf(db, gameId).filter((r) => r.visibility === 'secret');
  /** ISK-240: the karma the start scenario set at the start (the sheet's Start_Karma); 0 when the origin or its row is unknown. */
  const startKarma = new Map(
    db.select({ memberId: characterOrigin.memberId, name: characterOrigin.startScenario }).from(characterOrigin).where(eq(characterOrigin.gameId, gameId)).all().map((o) => [o.memberId, assets.startScenarios.find((s) => s.name === o.name)?.startKarma ?? 0]),
  );
  return {
    path: ending?.path ?? null,
    totalTurns: turnsResolved(db, gameId),
    players: rows.map((r) => ({
      karmaDelta: r.karma - (startKarma.get(r.memberId) ?? 0),
      memberId: r.memberId,
      lobbyName: r.lobbyName,
      characterName: r.characterName,
      karma: r.karma,
      appearance: r.appearance,
      finalTitle: titleOf(r.title),
      epilogue: epilogueOf(r.memberId),
      karmaTier: karmaTitle(r.karma, assets.karmaTiers),
      outcome: ending?.outcomes[r.memberId] ?? null,
      spawn: r.spawn === null ? null : (placeName.get(r.spawn) ?? r.spawn),
      companions: companionIdsOf(db, r.memberId).map((id) => npcName.get(id) ?? id),
      secretActions: secrets.filter((s) => s.memberId === r.memberId).map((s) => ({ day: s.day, phase: s.phase, turn: s.turn === 2 ? 2 : 1, text: s.text, sourceRef: s.sourceRef })),
    })),
  };
}
