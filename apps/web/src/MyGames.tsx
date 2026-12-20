import { SCENARIO_DAYS, type GameView } from '@isekai/protocol';
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { myGameState, type MyGameState } from './game-api.ts';
import { coverFor } from './play/cover.ts';
import { forgetSession, loadKnownSessions, type KnownSession } from './session.ts';
import { Button, EmptyState, PageLayout } from './ui/index.ts';
import { myGamesText as t } from './ui/strings.ts';
import './pregame.css';

/** What a pressed row opens: the game (lobby / setup / play), its end page, or (expired, ISK-259) a join with its code + name. */
export type MyGameOpen =
  | { kind: 'game'; session: KnownSession; game: GameView }
  | { kind: 'summary'; session: KnownSession }
  | { kind: 'rejoin'; session: KnownSession };

export type RowState = MyGameState | { kind: 'loading' };

const HOUR = 3_600_000;

/** ISK-208: how long ago `ms` was at `now` (both epoch ms): เมื่อครู่ / 2 ชม.ก่อน / เมื่อวาน / 3 วันก่อน / 2 สัปดาห์ก่อน / then the date (d MMM). */
export function since(ms: number, now: number): string {
  const hours = Math.floor((now - ms) / HOUR);
  if (hours < 1) return 'เมื่อครู่';
  if (hours < 24) return `${hours} ชม.ก่อน`;
  if (hours < 48) return 'เมื่อวาน';
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} วันก่อน`;
  if (days < 30) return `${Math.floor(days / 7)} สัปดาห์ก่อน`;
  return new Date(ms).toLocaleDateString('th-TH', { day: 'numeric', month: 'short' });
}

/** What pressing a row opens (null = nothing to open); the home page's 'เล่นต่อ' rows use the same rule. */
export function openOf(session: KnownSession, state: RowState): MyGameOpen | null {
  switch (state.kind) {
    case 'lobby':
    case 'setup':
    case 'playing':
      return { kind: 'game', session, game: state.game };
    case 'ended':
      return { kind: 'summary', session };
    case 'closed':
      // closed before it was played: there is no end page to open
      return state.game.closed?.hasSummary ? { kind: 'summary', session } : null;
    case 'expired':
      return { kind: 'rejoin', session };
    default:
      return null;
  }
}

type Filter = 'all' | 'playing' | 'ended';
const FILTERS: readonly Filter[] = ['all', 'playing', 'ended'];

/** กำลังเล่น = in preparation + waiting + playing; จบแล้ว = ended + closed by the admin; the rest (cannot connect, expired, ...) only under ทั้งหมด. */
function inFilter(filter: Filter, state: RowState): boolean {
  if (filter === 'all') return true;
  const group = state.kind === 'lobby' || state.kind === 'setup' || state.kind === 'playing' ? 'playing' : state.kind === 'ended' || state.kind === 'closed' ? 'ended' : null;
  return group === filter;
}

const dayOf = (state: RowState): number | null => (state.kind === 'playing' ? state.day : (state.kind === 'ended' || state.kind === 'closed') && state.day !== undefined ? state.day : null);

const mainLabel = (open: MyGameOpen, state: RowState): string => (open.kind === 'summary' ? t.summary : open.kind === 'rejoin' ? t.rejoin : state.kind === 'playing' ? t.play : t.waitingRoom);

const chipTone = (state: RowState): 'ok' | 'warn' | 'meta' | 'bad' =>
  state.kind === 'playing' ? 'ok' : state.kind === 'lobby' || state.kind === 'setup' || state.kind === 'expired' ? 'warn' : state.kind === 'closed' || state.kind === 'kicked' || state.kind === 'gone' ? 'bad' : 'meta';

/** The ⋯ of a row: a menu with [เอาออกจากรายการ]; it opens upward when there is no room under it, closes on Escape / a press outside / focus leaving. */
function RowMenu({ name, onRemove }: { name: string; onRemove: () => void }) {
  const [open, setOpen] = useState(false);
  const [up, setUp] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!open || !pop.current || !trigger.current) return setUp(false);
    const below = pop.current.getBoundingClientRect();
    const button = trigger.current.getBoundingClientRect();
    setUp(below.bottom > window.innerHeight && button.top - below.height >= 0);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    pop.current?.querySelector<HTMLElement>('[role=menuitem]')?.focus();
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);

  function onKeyDown(e: KeyboardEvent) {
    if (e.key !== 'Escape' || !open) return;
    e.stopPropagation();
    setOpen(false);
    trigger.current?.focus();
  }

  return (
    <div className="my-games__menu" ref={box} onKeyDown={onKeyDown} onBlur={(e) => e.relatedTarget && !box.current?.contains(e.relatedTarget as Node) && setOpen(false)}>
      <button ref={trigger} type="button" className="my-games__more" aria-label={t.more(name)} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <circle cx="5" cy="12" r="1.8" />
          <circle cx="12" cy="12" r="1.8" />
          <circle cx="19" cy="12" r="1.8" />
        </svg>
      </button>
      {open && (
        <div ref={pop} role="menu" aria-label={t.more(name)} className={`my-games__pop${up ? ' my-games__pop--up' : ''}`}>
          <button type="button" role="menuitem" className="my-games__item" onClick={onRemove}>
            {t.remove}
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * ISK-022 / ISK-208 (UI-E3): เกมของฉัน, the rows of `isekai.knownSessions` newest first, each with where its game is (asked with the row's
 * own token, so one row that cannot connect leaves the others alone): a cover, the name + status, 'วันที่ · ผู้เล่น · เล่นล่าสุด', ONE main
 * button and a ⋯ menu with [เอาออกจากรายการ] (forgets the row on this device only). Nothing at all when this browser's storage cannot be used.
 * `sessions`: the gallery's rows. `history`: the old games list, shown after [ดูประวัติเกมเก่า].
 */
export function MyGames({
  apiBaseUrl,
  onOpen,
  onCreate,
  sessions: given,
  history,
}: {
  apiBaseUrl: string;
  onOpen: (open: MyGameOpen) => void;
  /** The empty list's [สร้างเกม]. */
  onCreate?: () => void;
  sessions?: readonly KnownSession[];
  history?: (close: () => void) => ReactNode;
}) {
  const [sessions, setSessions] = useState<readonly KnownSession[] | null>(() => given ?? loadKnownSessions());
  const [states, setStates] = useState<Record<string, MyGameState>>({});
  const [removed, setRemoved] = useState<string>();
  const [filter, setFilter] = useState<Filter>('all');
  const [showHistory, setShowHistory] = useState(false);

  function load(token: string) {
    setStates(({ [token]: _old, ...rest }) => rest);
    void myGameState(apiBaseUrl, token).then((state) => setStates((s) => ({ ...s, [token]: state })));
  }

  useEffect(() => {
    for (const s of sessions ?? []) load(s.token);
  }, [apiBaseUrl]);

  if (!sessions) return null;

  function remove(session: KnownSession, name: string) {
    forgetSession(session.token);
    setSessions((list) => list && list.filter((r) => r.token !== session.token));
    setRemoved(t.removed(name));
  }

  const rows = sessions.map((s) => ({ s, state: (states[s.token] ?? { kind: 'loading' }) as RowState })).filter((r) => inFilter(filter, r.state));
  const now = Date.now();

  return (
    <section aria-label={t.title} className="my-games" data-design="page">
      <PageLayout
        title={t.title}
        designId="my-games-list"
        className="my-games-page"
        {...(sessions.length > 0
          ? {
              actions: (
                <div className="my-games__seg" role="radiogroup" aria-label={t.filterLabel}>
                  {FILTERS.map((f, i) => (
                    <button
                      key={f}
                      type="button"
                      role="radio"
                      aria-checked={filter === f}
                      tabIndex={filter === f ? 0 : -1}
                      onClick={() => setFilter(f)}
                      onKeyDown={(e) => {
                        // a radio group: arrows move the choice (and the focus), only the checked one is a tab stop
                        const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
                        if (!step) return;
                        e.preventDefault();
                        const next = FILTERS[(i + step + FILTERS.length) % FILTERS.length]!;
                        setFilter(next);
                        (e.currentTarget.parentElement?.children[FILTERS.indexOf(next)] as HTMLElement | undefined)?.focus();
                      }}
                    >
                      {t.filters[f]}
                    </button>
                  ))}
                </div>
              ),
            }
          : {})}
      >
        {removed && (
          <p role="status" className="my-games__note">
            {removed}
          </p>
        )}
        {sessions.length === 0 ? (
          <EmptyState
            title={t.emptyTitle}
            action={
              <Button variant="primary" onClick={onCreate}>
                {t.create}
              </Button>
            }
          >
            {t.empty}
          </EmptyState>
        ) : (
          <>
            {rows.length === 0 && <p className="my-games__none">{t.noneInFilter}</p>}
            <ul className="my-games__list">
              {rows.map(({ s, state }) => {
                const name = s.gameName ?? ('game' in state ? state.game.name : t.unnamed);
                const open = openOf(s, state);
                const last = s.lastSeen && !Number.isNaN(Date.parse(s.lastSeen)) ? since(Date.parse(s.lastSeen), now) : null;
                const gameId = s.gameId ?? ('game' in state ? state.game.id : s.token);
                const menu = <RowMenu name={name} onRemove={() => remove(s, name)} />;
                if (state.kind === 'offline') {
                  return (
                    <li key={s.token} className="my-games__row my-games__row--error">
                      <svg className="my-games__x" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M6 6l12 12M18 6L6 18" />
                      </svg>
                      <div className="my-games__why">
                        <strong>{t.offlineTitle(name)}</strong>
                        <div className="my-games__help">{t.offlineMessage}</div>
                      </div>
                      <div className="my-games__actions">
                        <Button className="my-games__retry" onClick={() => load(s.token)}>
                          {t.retry}
                        </Button>
                        {menu}
                      </div>
                    </li>
                  );
                }
                const parts = [
                  <span key="day" className="my-games__day">
                    {t.day(dayOf(state), SCENARIO_DAYS)}
                  </span>,
                  ...('game' in state ? [<span key="players">{t.players(state.game.players.count)}</span>] : []),
                  ...(last ? [<span key="last">{t.lastPlayed(last)}</span>] : []),
                ];
                return (
                  <li key={s.token} className="my-games__row">
                    <div className="my-games__cover">
                      <img src={coverFor(gameId)} alt="" width={120} height={84} />
                    </div>
                    <div className="my-games__info">
                      <div className="my-games__head">
                        <h2 title={name}>{name}</h2>
                        <span className={`my-games__chip my-games__chip--${chipTone(state)}`} data-state={state.kind}>
                          {t.chip[state.kind]}
                        </span>
                      </div>
                      <div className="my-games__meta">
                        {parts.flatMap((p, i) => (i === 0 ? [p] : [<i key={`sep${i}`} className="sr-only"> · </i>, p]))}
                      </div>
                    </div>
                    <div className="my-games__actions">
                      {open && (
                        <Button variant={state.kind === 'playing' ? 'primary' : 'secondary'} onClick={() => onOpen(open)}>
                          {mainLabel(open, state)}
                        </Button>
                      )}
                      {menu}
                    </div>
                  </li>
                );
              })}
            </ul>
            {history && (
              <>
                <button type="button" className="my-games__history" aria-expanded={showHistory} onClick={() => setShowHistory((v) => !v)}>
                  {t.history}
                </button>
                {showHistory && history(() => setShowHistory(false))}
              </>
            )}
          </>
        )}
      </PageLayout>
    </section>
  );
}
