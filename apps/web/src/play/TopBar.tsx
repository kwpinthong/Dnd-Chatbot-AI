import { fallbackIcon, weatherText, type CharacterView, type RoomState } from '@isekai/protocol';
import { useEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import { GameIcon, Button, playText } from '../ui/index.ts';
import { statusArt } from '../ui/gen-art.ts';
import { feedbackText } from '../ui/strings.ts';
import { PERIOD_WORD } from './chat/chat-model.ts';
import { avatarArt } from './ring-art.ts';
import './masthead.css';

const t = playText.top;
const m = t.mast;

/** The icons of UI-P1.html (lucide paths, 24 x 24); drawn here so the bar has no picture file to load. */
const PATHS = {
  compass: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z m4.24 5.76-1.804 5.411a2 2 0 0 1-1.265 1.265L7.76 16.24l1.804-5.411a2 2 0 0 1 1.265-1.265z',
  bag: 'M4 10a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z M8 10h8 M8 18h8 M8 22v-6a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v6 M9 6V4a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2',
  spark:
    'M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z M20 2v4 M22 4h-4 M2 20a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  map: 'M14.106 5.553a2 2 0 0 0 1.788 0l3.659-1.83A1 1 0 0 1 21 4.619v12.764a1 1 0 0 1-.553.894l-4.553 2.277a2 2 0 0 1-1.788 0l-4.212-2.106a2 2 0 0 0-1.788 0l-3.659 1.83A1 1 0 0 1 3 19.381V6.618a1 1 0 0 1 .553-.894l4.553-2.277a2 2 0 0 1 1.788 0z M15 5.764v15 M9 3.236v15',
  heart:
    'M19.414 14.414C21 12.828 22 11.5 22 9.5a5.5 5.5 0 0 0-9.591-3.676.6.6 0 0 1-.818.001A5.5 5.5 0 0 0 2 9.5c0 2.3 1.5 4 3 5.5l5.535 5.362a2 2 0 0 0 2.879.052 2.12 2.12 0 0 0-.004-3 2.124 2.124 0 1 0 3-3 2.124 2.124 0 0 0 3.004 0 2 2 0 0 0 0-2.828l-1.881-1.882a2.41 2.41 0 0 0-3.409 0l-1.71 1.71a2 2 0 0 1-2.828 0 2 2 0 0 1 0-2.828l2.823-2.762',
  moon: 'M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401',
  sun: 'M8 12a4 4 0 1 0 8 0 4 4 0 1 0-8 0 M12 2v2 M12 20v2 M4.93 4.93l1.41 1.41 M17.66 17.66l1.41 1.41 M2 12h2 M20 12h2 M6.34 17.66l-1.41 1.41 M19.07 4.93l-1.41 1.41',
  settings:
    'M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915 M9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
  /** ISK-261: lucide door-open. */
  door: 'M11 20H2 M11 4.562v16.157a1 1 0 0 0 1.242.97L19 20V5.562a2 2 0 0 0-1.515-1.94l-4-1A2 2 0 0 0 11 4.561z M11 4H8a2 2 0 0 0-2 2v14 M14 12h.01 M22 20h-3',
} as const;
const Icon = ({ name }: { name: keyof typeof PATHS }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d={PATHS[name]} />
  </svg>
);

export type MastPick = 'bag' | 'skills' | 'map' | 'people';

function Meter({ label, now, max, kind }: { label: string; now: number; max: number; kind: 'hp' | 'st' }) {
  return (
    <div className="mast-meter">
      <span>{label}</span>
      <progress className={kind} max={max} value={now} aria-label={label} />
      <strong>{`${now}/${max}`}</strong>
    </div>
  );
}

/** The first status as a button; a press opens a small card with its name and words (no timer: the server sends none). */
function StatusButton({ status }: { status: CharacterView['statuses'][number] }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLSpanElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      btn.current?.focus();
    };
    const onDown = (e: MouseEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onDown);
    };
  }, [open]);
  const art = statusArt(status.label);
  return (
    <span className="status-wrap" ref={wrap}>
      <button ref={btn} type="button" className="icon-button mast-status" aria-label={m.status(status.label)} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        {art ? <img src={art} alt="" /> : <GameIcon icon={status.icon ?? null} label="" size={26} fallback={fallbackIcon({ status: status.kind })} />}
      </button>
      {open && (
        <div className="status-card" role="dialog" aria-label={status.label}>
          <strong>{status.label}</strong>
          {status.description && <p>{status.description}</p>}
        </div>
      )}
    </span>
  );
}

type Status = CharacterView['statuses'][number];

/** ISK-253: with `onStatus` (the phone) our card is a button with the stamina bar and the first status's icon (UI-M1). */
function PartyCard({ name, own, online, character, onStatus }: { name: string; own: boolean; online: boolean; character: CharacterView | null | undefined; onStatus?: ((status: Status, from: HTMLElement) => void) | undefined }) {
  const art = own ? avatarArt(character?.avatarId) : null;
  const cls = `pm ${own ? 'me' : 'other'}${online ? '' : ' off'}`;
  const status = own && onStatus ? character?.statuses[0] : undefined; // the phone only (`onStatus`): the desktop has [สถานะ] at the right
  const statusArtSrc = status ? statusArt(status.label) : null;
  const body = (
    <>
      {own && art && <img src={art.src} srcSet={art.srcSet} alt="" />}
      <strong>
        <span className="pm-name">{name}</span>
        {own && <i>{playText.chat.partyOwner}</i>}
        {status && <span className="pm-st" aria-hidden="true">{statusArtSrc ? <img src={statusArtSrc} alt="" /> : <GameIcon icon={status.icon ?? null} label="" size={18} fallback={fallbackIcon({ status: status.kind })} />}</span>}
      </strong>
      {own && character && <progress className="hp" max={character.hp.max} value={character.hp.current} aria-label={`${m.hp} ${name} ${character.hp.current}/${character.hp.max}`} />}
      {own && onStatus && character && <progress className="st pm-sta" max={character.stamina.max} value={character.stamina.current} aria-label={`${m.stamina} ${name} ${character.stamina.current}/${character.stamina.max}`} />}
      {!online && <span className="sr-only">{t.offline}</span>}
    </>
  );
  return status && onStatus ? (
    <button type="button" className={cls} data-design="party-card" aria-label={`${name}: ${m.status(status.label)}`} aria-haspopup="dialog" onClick={(e) => onStatus(status, e.currentTarget)}>
      {body}
    </button>
  ) : (
    <div className={cls} data-design="party-card">
      {body}
    </div>
  );
}

/**
 * ISK-249, mockup UI-P1 header.masthead: the brand and the room, four icon buttons (bag, skills, map, relations: they open what
 * the right panel used to hold), the party cards, then at the right our own HP and Stamina, the first status, the clock and the
 * menu. Only your own card has a face and HP: the server sends nobody else's. ISK-253 (UI-M1, `onStatus` given): the same
 * element on the phone, two rows: the buttons, the clock and the menu; then the cards (ours with HP, Stamina and the status).
 */
export function TopBar({
  room,
  character,
  gameName,
  menuOpen = false,
  onMenu,
  menuRef,
  onPick,
  onStatus,
  onLeave,
}: {
  room: RoomState;
  character?: CharacterView | null | undefined;
  /** ISK-261: the door in the gap between the party and the player strip (the desktop masthead only; the phone has it first in its menu); `from` is where the focus returns. */
  onLeave?: (from: HTMLButtonElement) => void;
  gameName?: string | undefined;
  menuOpen?: boolean;
  onMenu?: () => void;
  menuRef?: Ref<HTMLButtonElement>;
  /** Given = the phone's masthead (UI-M1): a press on your own card opens its first status (the sheet of M2). */
  onStatus?: (status: Status, from: HTMLElement) => void;
  /** The icon buttons; `from` is the button, where the focus returns when the sheet or dialog closes. */
  onPick?: (kind: MastPick, from: HTMLButtonElement) => void;
}) {
  const night = room.phase === 'HESPERION' || room.phase === 'NOCTHERION';
  const weather = room.weather ? weatherText(room.weather) : playText.weatherPending;
  const icon = (kind: MastPick, label: string, name: keyof typeof PATHS): ReactNode => (
    <button type="button" className="icon-button" title={label} aria-label={label} onClick={(e) => onPick?.(kind, e.currentTarget)}>
      <Icon name={name} />
    </button>
  );
  const first = character?.statuses[0];
  const phone = onStatus !== undefined; // UI-M1: no brand, no meters / status button (they are in our card), no dial, no period line
  return (
    <header className="mast" role="banner" data-design="masthead">
      <div className="mast-in">
        {!phone && (
          <div className="brand">
            <div className="crest" aria-hidden="true">
              <Icon name="compass" />
            </div>
            <div>
              <h3>{t.brand}</h3>
              <small>{gameName ? m.room(gameName) : playText.room}</small>
            </div>
          </div>
        )}
        <nav className="toolbar" aria-label={m.nav}>
          {icon('bag', m.bag, 'bag')}
          {icon('skills', m.skill, 'spark')}
          {icon('map', m.map, 'map')}
          {icon('people', m.people, 'heart')}
        </nav>
        <div className="party" role="group" aria-label={m.party}>
          {room.members
            .filter((p) => p.role === 'player')
            .map((p) => (
              <PartyCard key={p.memberId} name={p.name} own={p.memberId === room.you.memberId} online={p.online} character={character} onStatus={onStatus} />
            ))}
        </div>
        {!phone && onLeave && (
          <button type="button" className="icon-button mast-leave" data-design="leave-room" title={t.leave.hint} aria-label={t.leave.label} onClick={(e) => onLeave(e.currentTarget)}>
            <Icon name="door" />
          </button>
        )}
        <div className="player-strip">
          {!phone && character && (
            <div className="mast-meters">
              <Meter label={m.hp} now={character.hp.current} max={character.hp.max} kind="hp" />
              <Meter label={m.stamina} now={character.stamina.current} max={character.stamina.max} kind="st" />
            </div>
          )}
          {!phone && first && <StatusButton status={first} />}
          <div className="mast-clock" role="group" aria-label={m.clock}>
            {!phone && (
              <span className="mast-dial">
                <Icon name={night ? 'moon' : 'sun'} />
              </span>
            )}
            <span>
              <strong data-design="clock-line1">{m.line1(room.day, room.turn)}</strong>
              {!phone && <small data-design="clock-line2">{m.line2(PERIOD_WORD[room.phase], weather)}</small>}
            </span>
          </div>
          <button ref={menuRef} type="button" className="icon-button" title={t.menu} aria-label={t.menu} aria-haspopup="dialog" aria-expanded={menuOpen} data-menu-trigger="" onClick={onMenu}>
            <Icon name="settings" />
          </button>
        </div>
      </div>
    </header>
  );
}

/** The menu under [เมนู]: who is in the room (names + online, never who has sent: Q-195) and the way back. */
export function RoomMenu({
  room,
  onBack,
  onGameList,
  onSelf,
  onHistory,
  onFeedback,
  onLeave,
}: {
  room: RoomState;
  /** ISK-261: [ออกจากห้อง], the first item (above the members), with a line under it. */
  onLeave?: () => void;
  onBack: () => void;
  onGameList: () => void;
  /** ISK-249: opens the info sheet at the "ตัวฉัน" tab. */
  onSelf?: () => void;
  onHistory?: () => void;
  /** ISK-011: the report box. */
  onFeedback?: () => void;
}) {
  const gmView = room.you.role === 'gm';
  return (
    <div className="play-menu panel panel--ornament" data-design="room-menu">
      {onLeave && (
        <div className="play-menu__leave">
          <Button onClick={onLeave}>{t.leave.label}</Button>
        </div>
      )}
      <h3>{t.members}</h3>
      <ul className="play-list" aria-label={t.members}>
        {room.members.map((m) => (
          <li key={m.memberId}>
            {[
              m.name,
              m.memberId === room.you.memberId ? t.you : null,
              m.online ? t.online : t.offline,
              m.role === 'gm' ? t.gm : null,
              // Only the Human GM is told who has sent.
              gmView && m.role === 'player' && m.submitted !== undefined ? (m.submitted ? t.sent : t.notSent) : null,
            ]
              .filter((s): s is string => s !== null)
              .join(' ')}
          </li>
        ))}
      </ul>
      {onSelf && <Button onClick={onSelf}>{playText.chat.panel.self}</Button>}
      {onHistory && <Button onClick={onHistory}>{t.history}</Button>}
      <Button onClick={onBack}>{playText.back}</Button>
      <Button onClick={onGameList}>{t.gameList}</Button>
      {onFeedback && <Button onClick={onFeedback}>{feedbackText.open}</Button>}
    </div>
  );
}
