
import { useEffect, useState } from 'react';
import { myGameState } from './game-api.ts';
import { openOf, type MyGameOpen, type RowState } from './MyGames.tsx';
import { coverFor } from './play/cover.ts';
import type { KnownSession } from './session.ts';
import { homeText, myGamesText } from './ui/strings.ts';

const ROWS = 2;
const t = homeText.resume;

/** The two games played last: newest `lastSeen` first (a row without one goes after those with one; the stored order breaks ties). */
export function latestSessions(sessions: readonly KnownSession[]): KnownSession[] {
  const time = (s: KnownSession) => (s.lastSeen ? Date.parse(s.lastSeen) || 0 : 0);
  return sessions
    .map((s, i) => ({ s, i }))
    .sort((a, b) => time(b.s) - time(a.s) || a.i - b.i)
    .slice(0, ROWS)
    .map(({ s }) => s);
}

function metaOf(state: RowState): string | null {
  switch (state.kind) {
    case 'playing':
      return t.meta.playing(state.day, state.game.players.count);
    case 'lobby':
    case 'setup':
    case 'ended':
    case 'closed':
      return t.meta.players(state.game.players.count);
    default:
      return null;
  }
}

const chipOf = (state: RowState): string | null => (state.kind === 'loading' ? null : state.kind === 'closed' ? myGamesText.status.closed : t.chip[state.kind]);

/**
 * ISK-207 (UI-E1 'เล่นต่อ'): the games played last on this device, each asked with its own token (the same rule as เกมของฉัน).
 * A row that can be opened is one button (the same open as the main button of เกมของฉัน). Nothing at all when there is no game.
 */
export function HomeContinue({
  apiBaseUrl,
  sessions,
  onOpen,
  onAll,
}: {
  apiBaseUrl: string;
  sessions: readonly KnownSession[];
  onOpen: (open: MyGameOpen) => void;
  onAll: () => void;
}) {
  const rows = latestSessions(sessions);
  const [states, setStates] = useState<Record<string, RowState>>({});

  useEffect(() => {
    let live = true;
    for (const s of rows) {
      void myGameState(apiBaseUrl, s.token).then((state) => {
        if (live) setStates((all) => ({ ...all, [s.token]: state }));
      });
    }
    return () => {
      live = false;
    };
    // the rows of this render only: the home page mounts the box again when it is shown again
  }, [apiBaseUrl]);

  if (rows.length === 0) return null;

  return (
    <section className="panel home__continue" aria-label={t.title} data-design="home-continue">
      <h2>{t.title}</h2>
      <ul className="home__rows">
        {rows.map((s) => {
          const state: RowState = states[s.token] ?? { kind: 'loading' };
          const name = s.gameName ?? ('game' in state ? state.game.name : myGamesText.unnamed);
          const open = openOf(s, state);
          const meta = metaOf(state);
          const chip = chipOf(state);
          const gameId = s.gameId ?? ('game' in state ? state.game.id : s.token);
          const body = (
            <>
              <img className="home__cover" src={coverFor(gameId)} alt="" width={40} height={40} />
              <span className="home__row-text">
                <strong title={name}>{name}</strong>
                {meta && <small className="home__meta">{meta}</small>}
              </span>
              {chip && (
                <span className={`home__chip home__chip--${state.kind}`} data-state={state.kind}>
                  {chip}
                </span>
              )}
            </>
          );
          return (
            <li key={s.token} className="home__row">
              {open ? (
                <button type="button" className="home__row-btn" onClick={() => onOpen(open)}>
                  {body}
                </button>
              ) : (
                <div className="home__row-btn">{body}</div>
              )}
            </li>
          );
        })}
      </ul>
      <button type="button" className="home__all" onClick={onAll}>
        {t.all}
      </button>
    </section>
  );
}
