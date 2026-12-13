import type { CompanionView, NpcView, Phase, PlaceView, RoomEntry } from '@isekai/protocol';
import type { ReactNode } from 'react';
import { playText } from '../../ui/index.ts';
import { npcArt, npcFeeling, type Feeling } from '../npc-art.ts';
import { placeArt } from '../place-art.ts';
import { PERIOD_WORD } from './chat-model.ts';
import { StageIcon } from './StageIcon.tsx';

const t = playText.chat.stage;

/**
 * ISK-250: what the stage shows that the server does not send yet (web only: the mock layer fills it, a real game leaves it
 * out): a short name and a line under the name for an NPC (by `ref`), and the news / clue counts (else counted from the feed).
 */
export interface StageNotes {
  news?: number;
  clues?: number;
  npcs?: Readonly<Record<string, { short?: string; note?: string }>>;
}

const FEELING_WORD: Readonly<Record<Feeling, string>> = { calm: 'สงบ', warm: 'อบอุ่น', curious: 'สนใจ', guarded: 'ระวังตัว' };

/** Who stands on the stage: the NPC we talk with, else the last one here who spoke in the feed; no one else. */
export function npcOnStage(npcs: readonly NpcView[], entries: readonly RoomEntry[], talkingTo: string | undefined) {
  const here = npcs.filter((n) => n.art);
  const last = entries.findLast((e) => e.npc && here.some((n) => n.ref === e.npc!.ref))?.npc;
  const npc = here.find((n) => n.ref === talkingTo) ?? here.find((n) => n.ref === last?.ref);
  return npc ? { npc, last: last?.ref === npc.ref ? last : undefined } : null;
}

/**
 * The stage of the desktop play page (mockup UI-P1 `main.stage`): the painting of this place at this period over the whole
 * area; on the left the place row (zone, name, news / clues, the NPCs here as buttons) and the story; on the right the NPC
 * with a gold name plate. `story` is the head and the feed, `overlay` the sheets that open over them.
 */
export function Stage({
  place,
  phase,
  npcs,
  companions,
  entries,
  talkingTo,
  notes,
  counts,
  onNews,
  onClues,
  onTalk,
  story,
  overlay,
  lock,
}: {
  place: PlaceView | null;
  phase: Phase;
  npcs: readonly NpcView[];
  companions: readonly CompanionView[] | null | undefined;
  entries: readonly RoomEntry[];
  talkingTo: string | undefined;
  notes: StageNotes | undefined;
  counts: { news: number; clues: number };
  onNews: () => void;
  onClues: () => void;
  /** Start talking with this NPC, or (the one we talk with) stop. */
  onTalk: (npc: { ref: string; name: string } | null) => void;
  story: ReactNode;
  overlay?: ReactNode;
  /** An Astral Spirit has no place: the lock message (why) shows where the place row would be. */
  lock?: string | undefined;
}) {
  const art = place ? placeArt(place.id, phase) : null;
  const on = npcOnStage(npcs, entries, talkingTo);
  const feeling = on?.npc.art ? npcFeeling(on.npc.art, companions?.find((c) => c.ref === on.npc.ref)?.bond, on.last?.kind) : undefined;
  const sprite = on?.npc.art && feeling ? npcArt(on.npc.art, feeling) : null;
  const talking = on?.npc.ref === talkingTo;
  // the line under the name: who it is (web only for now) and the face it makes; no line without the first
  const title = on ? notes?.npcs?.[on.npc.ref]?.note : undefined;
  const note = title && feeling ? `${title} · ${FEELING_WORD[feeling]}` : undefined;
  return (
    <main className="stage" data-design="stage" aria-label={playText.chat.feedMain}>
      {art && place && <img key={art} className="stage-backdrop" src={art} alt={`${place.name} · ${PERIOD_WORD[phase]}`} decoding="async" />}
      <div className="stage-grid">
        <div className="stage-content">
          {place && (
            <div className="stage-where">
              <div className="scene-location">
                {place.zone && <small>{place.zone.name}</small>}
                <h2>{place.name}</h2>
              </div>
              <nav className="stage-tools" aria-label={t.tools}>
                <button type="button" className="stage-tool" onClick={onNews}>
                  <StageIcon name="news" />
                  <span>{t.news}</span>
                  <span className="stage-tool__count num">{notes?.news ?? counts.news}</span>
                </button>
                <button type="button" className="stage-tool" onClick={onClues}>
                  <StageIcon name="search" />
                  <span>{t.clues}</span>
                  <span className="stage-tool__count num">{notes?.clues ?? counts.clues}</span>
                </button>
                {npcs.length > 0 && (
                  <div className="stage-here" role="group" aria-label={t.here}>
                    <StageIcon name="users" />
                    <div className="stage-here__list">
                      {npcs.map((n) => (
                        <button key={n.ref} type="button" className="stage-npc-btn" aria-pressed={n.ref === talkingTo} onClick={() => onTalk(n.ref === talkingTo ? null : { ref: n.ref, name: n.name })}>
                          {notes?.npcs?.[n.ref]?.short ?? n.name}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </nav>
            </div>
          )}
          {!place && lock && <p className="muted stage-lock">{lock}</p>}
          <section className="stage-log" aria-label={playText.chat.cols.story} data-design="feed">
            {story}
          </section>
          {on && sprite && (
            <section className="stage-npc" aria-label={t.talking}>
              <img className="stage-sprite" src={sprite} alt="" decoding="async" />
              <div className="stage-plate">
                <div className="stage-plate__text">
                  <h3>{on.npc.name}</h3>
                  {note && <p>{note}</p>}
                </div>
                {talking && (
                  <button type="button" className="stage-plate__end" aria-label={t.end} onClick={() => onTalk(null)}>
                    <StageIcon name="close" />
                  </button>
                )}
              </div>
            </section>
          )}
        </div>
      </div>
      {overlay}
    </main>
  );
}
