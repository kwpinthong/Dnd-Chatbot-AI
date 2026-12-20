import { AVATAR_PRESETS, formatInviteCode, SCENARIO_DAYS, type CharacterView, type GameMember, type GameView, type Member } from '@isekai/protocol';
import { useEffect, useRef, useState } from 'react';
import { CharacterScreen } from './CharacterScreen.tsx';
import { GameClosedModal, RoomDeletedModal, type GameClosure } from './GameClosed.tsx';
import { GameSummaryPage } from './GameHistory.tsx';
import { characterCall, deleteGameCall, getGame, readyCall, startGameCall, type GameResult } from './game-api.ts';
import { loadLateJoin } from './late-join.ts';
import { LateJoinSetup } from './LateJoinSetup.tsx';
import { avatarArt } from './play/ring-art.ts';
import { connectLobby } from './room-api.ts';
import { lobbyText, npcDialogueText, toneText } from './ui/strings.ts';
import { OriginCard } from './OriginCard.tsx';
import { PlayRoom } from './PlayRoom.tsx';
import { forgetSession, rememberSession } from './session.ts';
import { GameScenarioEditor } from './ScenarioEditor.tsx';
import { ConfirmDialog } from './ui/ConfirmDialog.tsx';
import { FeedbackButton } from './ui/FeedbackDialog.tsx';
import { Button, ErrorState, Panel, Skeleton } from './ui/index.ts';
import './pregame.css';

const modeLabel = { online: 'Online', single: 'เล่นคนเดียว' } as const;

function memberStatus(m: GameMember): string {
  if (m.role === 'gm') return lobbyText.memberGm;
  return m.hasCharacter ? lobbyText.memberReady : lobbyText.memberNoCharacter;
}

/** ISK-210: "ต้น", "ต้นและเมย์", "ต้น, เมย์ และอีก 2 คน": who the start is waiting for. */
function nameList(members: GameMember[]): string {
  const names = members.map((m) => m.name);
  if (names.length <= 2) return names.join('และ');
  return `${names[0]}, ${names[1]} และอีก ${names.length - 2} คน`;
}

/** ISK-210: why the owner cannot start yet (null = every player has a character and is ready). */
function startReason(game: GameView): string | null {
  const players = game.members.filter((m) => m.role === 'player');
  if (players.length < game.players.min) return lobbyText.needPlayer;
  const noCharacter = players.filter((m) => !m.hasCharacter);
  if (noCharacter.length > 0) return lobbyText.waitCharacter(nameList(noCharacter), noCharacter.length);
  const notReady = players.filter((m) => !m.ready);
  if (notReady.length > 0) return lobbyText.waitReady(nameList(notReady));
  return null;
}

const copyIcon = (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M9 9h11v11H9z M5 15V4h11" />
  </svg>
);
const peopleIcon = (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M2 21c0-4 3-6 7-6s7 2 7 6 M16 3.5a4 4 0 0 1 0 7.5 M22 21c0-3-1.5-5-4-5.7" />
  </svg>
);
const trashIcon = (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
  </svg>
);

/** ISK-210: the 52 px face of a row: our own picture (ISK-007), else the first letter of the name (GameView has no picture of the others). */
function Face({ name, avatarId, alt }: { name: string; avatarId?: string | null; alt?: string | undefined }) {
  const [broken, setBroken] = useState(false);
  const art = broken ? null : avatarArt(avatarId);
  if (!art) {
    return (
      <span className="lobby__av lobby__av--letter" aria-hidden="true">
        {[...name][0] ?? '?'}
      </span>
    );
  }
  return <img className="lobby__av" src={art.src} srcSet={art.srcSet} alt={alt ?? ''} width={52} height={52} onError={() => setBroken(true)} />;
}

/** Whether this member has closed their origin card on this device (shown once, on the way into Play). */
const originSeenKey = (game: GameView) => `isekai.originSeen.${game.id}.${game.you.memberId}`;
function originSeen(game: GameView): boolean {
  try {
    return localStorage.getItem(originSeenKey(game)) === '1';
  } catch {
    return true;
  }
}
function rememberOriginSeen(game: GameView): void {
  try {
    localStorage.setItem(originSeenKey(game), '1');
  } catch {
    // no storage: the card shows again next time, nothing else breaks
  }
}

/** ISK-019: the lobby's status line. "ผู้เล่น" = members with role player (the GM never presses ready). */
function readyLine(game: GameView): string {
  const players = game.members.filter((m) => m.role === 'player');
  if (game.mode === 'single') return lobbyText.single;
  if (players.length < 2) return lobbyText.needPlayer;
  return lobbyText.waiting(players.filter((m) => m.ready).length, players.length);
}

const label = <T extends string>(list: readonly { value: T; label: string }[], value: T | undefined) => list.find((o) => o.value === value)?.label;

/**
 * Lobby v2 (GEN-090, Screens and Flows v2 §2c): invite code, members, your character. ISK-019: no host; every
 * player presses [พร้อม] and the server starts the game itself once everyone is ready. The settings are the ones
 * fixed at creation, read-only. The ready marks and a blocked start arrive on the lobby socket (ISK-017); the rest
 * (newcomers, characters, the start) by asking GET /api/game every `pollMs`, so it shows without a reload. If the
 * game starts while the character page is open, the page is swapped for the play room (C4).
 */
export function Lobby({
  apiBaseUrl,
  token,
  initial,
  onSessionLost,
  onPlayingChange,
  onGameList,
  onLeave,
  onLeaveRoom,
  onEnterRound,
  enter = false,
  pollMs = 3000,
}: {
  apiBaseUrl: string;
  token: string;
  initial?: GameView;
  onSessionLost: () => void;
  /** Q-265: tells the app when the play room opens / closes, so the app header can step aside. */
  onPlayingChange?: (playing: boolean) => void;
  /** Q-265: Play's own way to the game list. */
  onGameList?: () => void;
  /** ISK-002: out of a closed game, to the home page's game list. */
  onLeave?: () => void;
  /** ISK-260: [ออกจากห้อง] by hand (to the home page + "the seat is still there"); ISK-261: passed on to the play room (its door beside the gear, first item of its menu). */
  onLeaveRoom?: () => void;
  /** ISK-024: the end page of a closed game opens the next round (its member + token). */
  onEnterRound?: (member: Member, token: string) => void;
  /** ISK-022: opened from เกมของฉัน: a started `initial` game goes straight on, as [เข้าห้องเล่น] does. */
  enter?: boolean | 'round';
  pollMs?: number;
}) {
  const [game, setGame] = useState<GameView | undefined>(initial);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  /** ISK-017: everyone was ready but the AI GM was not (503 / lobby_start_blocked): the reason. */
  const [blocked, setBlocked] = useState<string>();
  const sending = useRef(false);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string>();
  /** ISK-210: the owner's start is on its way / the server's reason it did not start (409 not_ready). */
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string>();
  /** ISK-210: the delete asks first; `deleteError` is in the dialog (409 game_started). */
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string>();
  /** ISK-210 (ISK-233): the owner deleted this room (ws room_deleted or 410 game_deleted). */
  const [deleted, setDeleted] = useState(false);
  const [scenarioOpen, setScenarioOpen] = useState(false);
  /** Character creation opens over the lobby; going back reloads the lobby. */
  const [characterOpen, setCharacterOpen] = useState(false);
  /** The play room, after the start. */
  const [roomOpen, setRoomOpen] = useState(false);
  const [originOpen, setOriginOpen] = useState(false);
  /** ISK-002: the play room's socket said the server owner closed the game. */
  const [closedEvent, setClosedEvent] = useState<GameClosure | null>(null);
  const [summaryOpen, setSummaryOpen] = useState(false);
  /** ISK-016: the late joiner spawned on this page (the polled view may still say "no character" for a moment). */
  const [spawned, setSpawned] = useState(false);
  /** ISK-016: Play said "no character" in a started game (opened on a browser that has no setup mark). */
  const [needSetup, setNeedSetup] = useState(false);
  /** Counts the ready / reload calls and socket marks, so a poll answer that left before one of them is dropped. */
  const actions = useRef(0);
  // Q-387 A: outside the play room the close comes from GET /api/game (`closed`), inside it from the socket.
  const closed = closedEvent ?? game?.closed ?? null;
  const playing = roomOpen && !closed;

  useEffect(() => {
    onPlayingChange?.(playing);
    return () => onPlayingChange?.(false);
  }, [playing]);

  // ISK-210: the "copied" toast leaves by itself.
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 5000);
    return () => clearTimeout(timer);
  }, [copied]);

  /** A lost session: the owner's delete (410 game_deleted) has its own page, anything else goes to the app. */
  function lost(result: Extract<GameResult, { kind: 'session_lost' }>) {
    if (result.deleted) setDeleted(true);
    else onSessionLost();
  }

  /** ISK-210: the owner's [เริ่มผจญภัย] (POST /api/game/start); on success the game is started and we go into the room. */
  async function startGame() {
    if (sending.current) return;
    sending.current = true;
    actions.current++;
    setStarting(true);
    setStartError(undefined);
    setBlocked(undefined);
    const result = await startGameCall(apiBaseUrl, token);
    sending.current = false;
    setStarting(false);
    if (result.kind === 'session_lost') return lost(result);
    if (result.kind === 'blocked') return setBlocked(result.message);
    if (result.kind === 'error') return setStartError(result.message);
    setGame(result.game);
    if (result.game.status === 'started') play(result.game);
  }

  /** ISK-210: [ลบเกม] confirmed (DELETE /api/game): home, and the game leaves เกมของฉัน (the call forgets its session). */
  async function deleteGame() {
    if (deleting) return;
    setDeleting(true);
    setDeleteError(undefined);
    const result = await deleteGameCall(apiBaseUrl, token);
    setDeleting(false);
    if (result.kind === 'session_lost') return onSessionLost();
    if (result.kind === 'error') return setDeleteError(result.message);
    setDeleteOpen(false);
    onLeave?.();
  }

  /** A reload, or the ready button (`ready`): not optimistic, the shown state is what the server answered. */
  async function run(ready?: boolean) {
    if (sending.current) return;
    sending.current = true;
    actions.current++;
    setBusy(true);
    const result = ready === undefined ? await getGame(apiBaseUrl, token) : await readyCall(apiBaseUrl, token, ready);
    sending.current = false;
    setBusy(false);
    if (result.kind === 'session_lost') return lost(result);
    if (result.kind === 'blocked') {
      setError(undefined);
      return setBlocked(result.message);
    }
    if (result.kind === 'error') return setError(result.message);
    setError(undefined);
    if (ready !== undefined) setBlocked(undefined);
    setGame(result.game);
  }

  useEffect(() => {
    if (initial) return;
    let cancelled = false;
    void getGame(apiBaseUrl, token).then((result) => {
      if (cancelled) return;
      if (result.kind === 'session_lost') lost(result);
      else if (result.kind !== 'ok') setError(result.message);
      else setGame(result.game);
    });
    return () => {
      cancelled = true;
    };
    // Loaded once per token; later loads come from the poll, [ รีเฟรช ] and [พร้อม].
  }, [apiBaseUrl, token]);

  // The lobby and the setup pages (character, loot) keep asking, so a start or a close shows without a reload.
  const asking = Boolean(game) && !roomOpen && !closed && !deleted;
  useEffect(() => {
    if (!asking) return;
    let stopped = false;
    const timer = setInterval(() => {
      // A hidden tab does not ask; it catches up on the next tick after it shows again.
      if (document.hidden) return;
      const before = actions.current;
      void getGame(apiBaseUrl, token).then((result) => {
        if (stopped || before !== actions.current) return;
        if (result.kind === 'session_lost') lost(result);
        // A failed poll keeps what is shown; the next one tries again.
        else if (result.kind === 'ok') setGame(result.game);
      });
    }, pollMs);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [apiBaseUrl, token, asking, pollMs]);

  // ISK-017: the lobby socket, before the start only (after it the play room has its own).
  const inLobby = asking && game?.status === 'lobby';
  useEffect(() => {
    if (!inLobby) return;
    const socket = connectLobby(apiBaseUrl, token, {
      ready(memberId, ready) {
        actions.current++; // a poll already on its way left before this mark
        setGame((g) => g && { ...g, members: g.members.map((m) => (m.id === memberId ? { ...m, ready } : m)) });
      },
      startBlocked: setBlocked,
      roomDeleted() {
        forgetSession(token);
        setDeleted(true);
      },
    });
    return () => socket.close();
  }, [apiBaseUrl, token, inLobby]);

  function enterRoom(of: GameView) {
    setCharacterOpen(false);
    setOriginOpen(of.you.role === 'player' && !originSeen(of));
    setRoomOpen(true);
  }

  /** A player needs a character to play; the Human GM watches without one. */
  function play(of: GameView) {
    const you = of.members.find((m) => m.id === of.you.memberId);
    if (you?.role === 'player' && !you.hasCharacter) setCharacterOpen(true);
    else enterRoom(of);
  }

  useEffect(() => {
    if (enter && initial?.status === 'started' && !initial.closed) play(initial);
    // ISK-103: a new round (lobby, no character yet) opens its character step at once.
    else if (enter === 'round' && initial?.status === 'lobby') {
      const you = initial.members.find((m) => m.id === initial.you.memberId);
      if (you?.role === 'player' && !you.hasCharacter) setCharacterOpen(true);
    }
  }, []);

  // ISK-022: every entry refreshes this game's row in เกมของฉัน (its name and code, for a later rejoin with that code + name).
  useEffect(() => {
    if (!game) return;
    const name = game.members.find((m) => m.id === game.you.memberId)?.name;
    rememberSession({ token, gameId: game.id, gameName: game.name, inviteCode: game.inviteCode, ...(name ? { playerName: name } : {}) });
  }, [token, game?.id]);

  // C4: the game went from lobby to started while the character page was open. Nothing can be edited any
  // more: go to Play. (A started game whose player has no character yet still opens the page, GEN-056 C2.)
  const status = game?.status;
  const lastStatus = useRef(status);
  useEffect(() => {
    const was = lastStatus.current;
    lastStatus.current = status;
    if (was === 'lobby' && status === 'started' && characterOpen && game) enterRoom(game);
  }, [status]);

  // ISK-007: our own avatar on our row (GameView has none; another member's is never linked to their lobby name).
  const [mine, setMine] = useState<Pick<CharacterView, 'name' | 'avatarId'> | null>(null);
  const hasCharacter = game?.members.find((m) => m.id === game.you.memberId)?.hasCharacter === true;
  useEffect(() => {
    if (!hasCharacter || characterOpen || roomOpen) return;
    let cancelled = false;
    void characterCall(apiBaseUrl, token, 'GET').then((result) => {
      if (!cancelled && result.kind === 'ok') setMine(result.character);
    });
    return () => {
      cancelled = true;
    };
  }, [apiBaseUrl, token, hasCharacter, characterOpen, roomOpen]);

  // ISK-002: a closed game shows only the modal (nothing behind it can be used), then its end page or home.
  if (closed) {
    if (summaryOpen) return <GameSummaryPage apiBaseUrl={apiBaseUrl} token={token} onBack={() => onLeave?.()} {...(onEnterRound ? { onEnterRound } : {})} />;
    return <GameClosedModal closed={closed} onSummary={() => setSummaryOpen(true)} onHome={() => onLeave?.()} />;
  }

  // ISK-210 (ISK-233): the owner deleted the room: only the modal, then home.
  if (deleted) return <RoomDeletedModal onHome={() => onLeave?.()} />;

  // ISK-016: a player of a started game who has not spawned yet prepares first; no lobby, no Play until then.
  const ownRow = game?.members.find((m) => m.id === game.you.memberId);
  if (game && !spawned && game.status === 'started' && game.you.role === 'player' && (needSetup || loadLateJoin(token) !== null || ownRow?.hasCharacter === false)) {
    return (
      <LateJoinSetup
        apiBaseUrl={apiBaseUrl}
        token={token}
        gameName={game.name}
        {...(onGameList ? { onGameList } : {})}
        onSessionLost={onSessionLost}
        onSpawned={() => {
          setSpawned(true);
          setNeedSetup(false);
          enterRoom(game);
          void run();
        }}
      />
    );
  }

  if (characterOpen) {
    return (
      <CharacterScreen
        apiBaseUrl={apiBaseUrl}
        token={token}
        gameId={game?.id}
        onSessionLost={onSessionLost}
        onGameStarted={() => {
          if (game) enterRoom({ ...game, status: 'started' });
          void run();
        }}
        onBack={() => {
          setCharacterOpen(false);
          void run();
        }}
      />
    );
  }

  if (roomOpen) {
    return (
      <>
        {originOpen && game && (
          <OriginCard
            apiBaseUrl={apiBaseUrl}
            token={token}
            onClose={() => {
              rememberOriginSeen(game);
              setOriginOpen(false);
            }}
            // Not read this time (server unreachable, story not ready): it is offered again on the next entry.
            onUnavailable={() => setOriginOpen(false)}
          />
        )}
        <PlayRoom
          apiBaseUrl={apiBaseUrl}
          token={token}
          onSessionLost={onSessionLost}
          onBack={() => setRoomOpen(false)}
          onGameList={() => {
            setRoomOpen(false);
            onGameList?.();
          }}
          onNeedCharacter={() => {
            setRoomOpen(false);
            if (game?.status === 'started') setNeedSetup(true);
            else setCharacterOpen(true);
          }}
          onClosed={setClosedEvent}
          {...(onEnterRound ? { onEnterRound } : {})}
          {...(onLeaveRoom ? { onLeaveRoom } : {})}
        />
      </>
    );
  }

  if (!game) {
    return error ? (
      <div className="pregame">
        <Panel title="ห้องรอ" className="pregame__panel lobby">
          <ErrorState message={`${lobbyText.loadFailed}: ${error}`} onRetry={() => !busy && void run()} />
        </Panel>
      </div>
    ) : (
      <Skeleton lines={4} label={lobbyText.loading} />
    );
  }

  const lobby = game.status === 'lobby';
  // Only the Human GM reads and edits the scenario (Q-028); ISK-245: editable until the game starts.
  const gmOfGame = game.humanGm && game.you.role === 'gm';

  if (scenarioOpen) {
    return <GameScenarioEditor apiBaseUrl={apiBaseUrl} token={token} onClose={() => setScenarioOpen(false)} onSessionLost={onSessionLost} />;
  }
  const you = game.members.find((m) => m.id === game.you.memberId);
  const code = formatInviteCode(game.inviteCode);
  /** ISK-210: the room's owner starts the game (ISK-232); a Single game still starts by itself on [พร้อม]. */
  const ownerStarts = game.youAreOwner === true && game.mode !== 'single';
  const reason = startReason(game);
  const ownerWhy = startError ?? blocked ?? reason ?? lobbyText.startReady;
  const toneLabel = game.tone ? label(toneText.tones, game.tone) : undefined;

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(code);
      setCopyError(undefined);
      setCopied(true);
    } catch {
      setCopied(false);
      setCopyError(lobbyText.copyFailed);
    }
  }

  return (
    <>
      <FeedbackButton apiBaseUrl={apiBaseUrl} token={token} page="lobby" />
      <div className="pregame lobby" role="region" aria-label="ห้องรอ" data-design="page">
        <section className="lobby__main" data-design="lobby-main">
          <div className="lobby__head">
            <h1 className="lobby__title">{game.name}</h1>
            <p className="lobby__subtitle">{lobby ? lobbyText.subtitle : 'เกมเริ่มแล้ว โหมดและสมาชิกล็อกแล้ว'}</p>
          </div>
          {!lobby && you && (
            <div className="lobby__actions">
              <Button variant="primary" onClick={() => play(game)}>
                เข้าห้องเล่น
              </Button>
            </div>
          )}

          <div className="lobby__panel">
            <h2 className="lobby__h2">{lobbyText.players(game.players.count, game.players.max)}</h2>
            <ul aria-label="สมาชิก" className="members">
              {game.members.map((m) => {
                const mine_ = m.id === game.you.memberId;
                return (
                  <li key={m.id} className="members__row">
                    {/* ISK-007: only our own face is drawn; others get the letter placeholder. */}
                    {mine_ && mine ? <Face name={mine.name} avatarId={mine.avatarId} alt={AVATAR_PRESETS.find((p) => p.id === mine.avatarId)?.alt} /> : <Face name={m.name} />}
                    <div className="members__who">
                      <div>
                        <strong className="members__name">{m.name}</strong>
                        {m.id === game.ownerMemberId && <span className="help"> {lobbyText.owner}</span>}
                        {mine_ && <span className="help members__tag"> {lobbyText.you}</span>}
                      </div>
                      <div className="help members__status">{memberStatus(m)}</div>
                    </div>
                    {m.role === 'player' && <span className={`chip members__chip ${m.ready ? 'chip--ok' : 'chip--warn'}`}>{m.ready ? lobbyText.readyMark : lobbyText.waitMark}</span>}
                  </li>
                );
              })}
            </ul>
          </div>

          {lobby && (
            <div className="lobby__actions">
              {ownerStarts && (
                <>
                  <Button variant="ornate" disabled={reason !== null || starting} loading={starting} loadingText={lobbyText.starting} aria-describedby="lobby-why" onClick={() => void startGame()}>
                    {lobbyText.start}
                  </Button>
                  <span className={`help lobby__why${startError || blocked ? ' lobby__why--alert' : ''}`} id="lobby-why" {...(startError || blocked ? { role: 'alert' } : {})}>
                    {ownerWhy}
                  </span>
                </>
              )}
              {!ownerStarts && (
                <span className="help lobby__why" id="lobby-why" role="status">
                  {readyLine(game)}
                </span>
              )}
              {you?.role === 'player' && (
                <Button
                  variant={you.ready ? 'secondary' : 'primary'}
                  className="lobby__ready"
                  aria-pressed={you.ready}
                  loading={busy}
                  loadingText={you.ready ? lobbyText.unready : lobbyText.ready}
                  onClick={() => void run(!you.ready)}
                >
                  {you.ready ? lobbyText.unready : lobbyText.ready}
                </Button>
              )}
            </div>
          )}
          {lobby && blocked && !ownerStarts && (
            <div role="alert" className="lobby__blocked">
              <p>{blocked}</p>
              {you?.role === 'player' && (
                <Button variant="primary" disabled={busy} onClick={() => void run(true)}>
                  {lobbyText.retry}
                </Button>
              )}
            </div>
          )}
          {error && (
            <p role="alert" className="field-error">
              {error}
            </p>
          )}
        </section>

        <aside className="lobby__aside" data-design="lobby-aside" aria-label="ข้อมูลห้อง">
          <div className="lobby__code">
            <span className="lobby__lbl">{lobbyText.codeLabel}</span>
            <strong className="invite__code num">{code}</strong>
            <div className="lobby__code-row">
              <Button className="lobby__copy" onClick={() => void copyCode()}>
                {copyIcon}
                {lobbyText.copy}
              </Button>
              <Button className="lobby__copy lobby__refresh" disabled={busy} onClick={() => void run()}>
                {lobbyText.refresh}
              </Button>
            </div>
            {copyError && (
              <p role="alert" className="field-error lobby__copy-error">
                {copyError}
              </p>
            )}
          </div>

          <section className="lobby__panel lobby__settings" aria-labelledby="lobby-locked">
            <h2 className="lobby__h2" id="lobby-locked">
              {lobbyText.lockedTitle}
            </h2>
            <dl className="lobby__facts">
              {toneLabel && (
                <>
                  <dt>{lobbyText.toneLine}</dt>
                  <dd>{toneLabel}</dd>
                </>
              )}
              <dt>{lobbyText.npcLine}</dt>
              <dd>{label(npcDialogueText.levels, game.npcDialogue ?? 'normal')}</dd>
              <dt>{lobbyText.lengthLine}</dt>
              <dd>{lobbyText.days(SCENARIO_DAYS)}</dd>
              {(game.mode === 'single' || game.humanGm) && (
                <>
              <dt>{lobbyText.modeLine}</dt>
              <dd>
                {modeLabel[game.mode]} · {game.humanGm ? 'GM คน' : 'AI GM'}
              </dd>
                </>
              )}
              {game.memory && (
                <>
                  <dt>{lobbyText.memoryLine}</dt>
                  <dd>{game.memory.enabled ? `เปิด (${game.memory.sources.map((s) => s.name).join(', ')})` : 'ปิด'}</dd>
                </>
              )}
            </dl>
            {gmOfGame && (
              <p className="lobby__row">
                <span>{lobbyText.scenarioLine}</span>
                <Button onClick={() => setScenarioOpen(true)}>{lobbyText.scenarioEdit}</Button>
                <small>{lobbyText.scenarioNote}</small>
              </p>
            )}
          </section>

          {lobby && you?.role === 'player' && (
            <Button className="lobby__mine" onClick={() => setCharacterOpen(true)}>
              {peopleIcon}
              {lobbyText.myCharacter}
            </Button>
          )}

          {lobby && game.youAreOwner === true && (
            <div className="lobby__panel lobby__danger">
              <strong>{lobbyText.deleteTitle}</strong>
              <p className="help">{lobbyText.deleteHint}</p>
              <Button variant="danger" className="lobby__delete" onClick={() => setDeleteOpen(true)}>
                {trashIcon}
                {lobbyText.deleteButton}
              </Button>
            </div>
          )}
        </aside>
      </div>
      {copied && (
        <div className="lobby__toast" role="status" aria-live="polite">
          {copyIcon}
          <span>{lobbyText.copied(code)}</span>
        </div>
      )}
      {deleteOpen && (
        <ConfirmDialog
          framed
          solidDanger
          title={lobbyText.deleteAsk(game.name)}
          confirmLabel={lobbyText.deleteButton}
          cancelLabel={lobbyText.deleteCancel}
          busy={deleting}
          busyLabel={lobbyText.deleting}
          error={deleteError ?? null}
          onConfirm={() => void deleteGame()}
          onCancel={() => {
            setDeleteOpen(false);
            setDeleteError(undefined);
          }}
        >
          {lobbyText.deleteHint}
        </ConfirmDialog>
      )}
    </>
  );
}
