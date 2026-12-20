import { PHASE_LABEL, actionTextProblem, type Member, type RoomEntry, type RoomState } from '@isekai/protocol';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { GameClosure } from './GameClosed.tsx';
import { GameSummaryPage } from './GameHistory.tsx';
import { GmConsole } from './GmConsole.tsx';
import { GmNarrating } from './play/GmNarrating.tsx';
import { ActionBar, EMPTY_DRAFT, type ActionDraft } from './play/chat/ActionBar.tsx';
import { ChatFeed } from './play/chat/ChatFeed.tsx';
import { DesktopLayout } from './play/chat/DesktopLayout.tsx';
import { HitPin } from './play/chat/HitPin.tsx';
import { placeNotes } from './play/chat/chat-model.ts';
import { HudBar } from './play/chat/Hud.tsx';
import { PartyColumn } from './play/chat/PartyColumn.tsx';
import { InfoTabBody, InfoTabs, type InfoData, type InfoTab } from './play/chat/InfoPanel.tsx';
import { Stage, type StageNotes } from './play/chat/Stage.tsx';
import { MobileLayout } from './play/chat/MobileLayout.tsx';
import { SkillDialog } from './play/chat/SkillDialog.tsx';
import { useInfoSheet } from './play/chat/useInfoSheet.ts';
import { TurnBar } from './play/chat/TurnBar.tsx';
import { NpcChatBox, httpNpcChatApi, type NpcChatSent } from './play/chat/NpcChat.tsx';
import { useCompact } from './play/chat/useCompact.ts';
import { useEntryVotes } from './play/chat/useEntryVotes.ts';
import { OmenBox, TravelSheet } from './play/PlaceColumn.tsx';
import { hitAcknowledged, rememberHitAcknowledged } from './play/hit-ack.ts';
import { changeCompanion, usePlayData } from './play/play-api.ts';
import { MapPanel } from './play/map/MapPanel.tsx';
import { PrivateColumn } from './play/PrivateColumn.tsx';
import { RoomMenu, TopBar } from './play/TopBar.tsx';
import { getGame } from './game-api.ts';
import { connectRoom, type RoomConnection, type RoomConnectionStatus } from './room-api.ts';
import { secretQuota } from './screen-models.ts';
import { ConfirmDialog } from './ui/ConfirmDialog.tsx';
import { FeedbackDialog } from './ui/FeedbackDialog.tsx';
import { Button, Skeleton, playText } from './ui/index.ts';
import './play/play.css';
import './play/chat/chat.css';
import './play/chat/art.css';
import './play/chat/stage.css';

const t = playText;

/** For screen readers: "วันที่ 1 · EOSORIA (เช้า 06:00-11:59) · เทิร์น 1/2" (GEN-063: 4 periods x 2 turns). */
const timeLabel = (room: Pick<RoomEntry, 'day' | 'phase' | 'turn'>) => `วันที่ ${room.day} · ${PHASE_LABEL[room.phase]} · เทิร์น ${room.turn}/2`;

/**
 * The Play page v3 (GEN-122, docs/design/ui-v3-chat): a left-right chat. HUD on top, the chat feed in the middle,
 * the four-tab info panel on the right, the action bar at the bottom (`DesktopLayout` only places them). Real
 * data since GEN-101: the socket (GEN-056) reconnects by itself and fills in what it missed. The Human GM gets
 * the console and a read-only feed instead.
 */
export function PlayRoom({
  apiBaseUrl,
  token,
  onBack,
  onGameList,
  onNeedCharacter,
  onSessionLost,
  onClosed,
  onEnterRound,
  onLeaveRoom,
  startWithMap = false,
  mock,
}: {
  /** ISK-261: [ออกจากห้อง] (the masthead's door, first in the menu): the seat stays, this device closes the game (the app's `leaveRoom`). Left out = no such button. */
  onLeaveRoom?: () => void;
  /** ISK-248: the gallery's start state of a mock scenario (who we talk to, the text in the box); the app never sets it. */
  mock?: { talkingTo?: string | undefined; draft?: string | undefined; /** ISK-250: short names, lines and counts the server does not send yet. */ scene?: StageNotes | undefined };
  /** ISK-156: open with the map showing (the dev gallery's map screens). */
  startWithMap?: boolean;
  apiBaseUrl: string;
  token: string;
  onBack: () => void;
  /** Q-265: Play is its own page, so it has its own way to the game list. */
  onGameList: () => void;
  /** The server says this player has no character yet (C2). */
  onNeedCharacter: () => void;
  onSessionLost: () => void;
  /** ISK-002: the server owner closed the game (the lobby shows the modal). */
  onClosed?: (closed: GameClosure) => void;
  /** ISK-103: the end page opened by [ประวัติ] gets the rematch panel. */
  onEnterRound?: (member: Member, token: string) => void;
}) {
  const [connection, setConnection] = useState<RoomConnectionStatus>('connecting');
  const [room, setRoom] = useState<RoomState>();
  const [entries, setEntries] = useState<RoomEntry[]>([]);
  const [fatal, setFatal] = useState<string>();
  const [draft, setDraft] = useState<ActionDraft>({ ...EMPTY_DRAFT, text: mock?.draft ?? '' });
  const [problem, setProblem] = useState<string>();
  const [waitingReply, setWaitingReply] = useState(false);
  const [whisperText, setWhisperText] = useState('');
  const [whisperProblem, setWhisperProblem] = useState<string>();
  const [omenProblem, setOmenProblem] = useState<string>();
  const [travelOpen, setTravelOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(startWithMap);
  const [moveProblem, setMoveProblem] = useState<string>();
  const [moving, setMoving] = useState(false);
  const [moves, setMoves] = useState(0);
  const [acknowledged, setAcknowledged] = useState<ReadonlySet<number>>(new Set());
  const [menuOpen, setMenuOpen] = useState(false);
  /** ISK-178: the phone's [☰], where the menu sheet gives the focus back. */
  const menuBtn = useRef<HTMLButtonElement>(null);
  /** ISK-249: the desktop masthead's buttons: the info sheet, the skill dialog, and the button the focus goes back to. */
  const sheet = useInfoSheet();
  const [skillsOpen, setSkillsOpen] = useState(false);
  const mastFrom = useRef<HTMLElement | null>(null);
  const { tab: sheetTab, close: sheetClose } = sheet;
  const closeSheet = () => {
    sheetClose();
    mastFrom.current?.focus();
  };
  useEffect(() => {
    if (!sheetTab) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      sheetClose();
      mastFrom.current?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [sheetTab, sheetClose]);
  /** ISK-261: leaving with a text still in the box asks first; `from` is what opened the question, where the focus goes back if we stay. */
  const [leaveAsk, setLeaveAsk] = useState<'door' | 'gear' | 'phone' | null>(null);
  const askLeave = (from: 'door' | 'gear' | 'phone') => {
    if (!onLeaveRoom) return;
    if (draft.text.trim() === '') onLeaveRoom();
    else setLeaveAsk(from);
  };
  const stayInRoom = () => {
    const from = leaveAsk;
    setLeaveAsk(null);
    const back = from === 'door' ? root.current?.querySelector<HTMLElement>('[data-design=leave-room]') : from === 'gear' ? root.current?.querySelector<HTMLElement>('[data-menu-trigger]') : menuBtn.current;
    back?.focus();
  };
  const [historyOpen, setHistoryOpen] = useState(false);
  /** ISK-011: the report box, opened from the menu; mounted here so a draft outlives the menu and the layout. */
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [companionTick, setCompanionTick] = useState(0);
  const [companionProblem, setCompanionProblem] = useState<string>();
  /** GEN-149: the NPC whose chat box is open. */
  const [chatWith, setChatWith] = useState<{ ref: string; name: string } | null>(mock?.talkingTo ? { ref: mock.talkingTo, name: '' } : null);
  /** ISK-250: on the desktop stage, whether the talk's answers and its text box are in the feed (the mock starts talking without them). */
  const [talkOpen, setTalkOpen] = useState(false);
  /** ISK-269: 'แนะนำ' lines of the NPC replies we got, by the reply's entry seq (the feed draws them; a reload drops them). */
  const [hints, setHints] = useState<ReadonlyMap<number, string>>(() => new Map());
  const keepHint = ({ seq, hint }: NpcChatSent) => {
    if (hint !== null) setHints((all) => new Map(all).set(seq, hint));
  };
  const talk = (npc: { ref: string; name: string } | null) => {
    setChatWith(npc);
    setTalkOpen(npc !== null);
  };
  const chatApi = useMemo(() => httpNpcChatApi(apiBaseUrl, token), [apiBaseUrl, token]);
  const compact = useCompact();
  const votes = useEntryVotes(apiBaseUrl, token);
  const conn = useRef<RoomConnection | undefined>(undefined);
  const isOnline = useRef(false);
  const live = useRef(new Map<number, number>());
  const root = useRef<HTMLElement>(null);
  /** ISK-174: the game's name for the top bar (the room itself does not carry it). */
  const [gameName, setGameName] = useState<string>();
  useEffect(() => {
    let alive = true;
    void getGame(apiBaseUrl, token).then((r) => {
      if (alive && r.kind === 'ok') setGameName(r.game.name);
    });
    return () => {
      alive = false;
    };
  }, [apiBaseUrl, token]);
  // ISK-174: Escape closes the menu and gives the focus back to [☰]. (On a phone the menu is a sheet that does this itself.)
  useEffect(() => {
    if (!menuOpen || compact) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      setMenuOpen(false);
      root.current?.querySelector<HTMLElement>('[data-menu-trigger]')?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [menuOpen, compact]);

  useEffect(() => {
    const c = connectRoom(apiBaseUrl, token, {
      status: (status) => {
        isOnline.current = status === 'online';
        setConnection(status);
      },
      room: setRoom,
      entry: (entry) => {
        // GEN-148: what came after `ready` streams in; the history and a reconnect's catch-up appear whole.
        if (isOnline.current) live.current.set(entry.seq, Date.now());
        setEntries((list) => [...list, entry]);
      },
      actionReply: (reply) => {
        setWaitingReply(false);
        if (reply.ok) {
          setProblem(undefined);
          setDraft(EMPTY_DRAFT);
        } else setProblem(reply.message);
      },
      whisperReply: (reply) => {
        if (reply.ok) {
          setWhisperProblem(undefined);
          setWhisperText('');
        } else setWhisperProblem(reply.message);
      },
      moveReply: (reply) => {
        setMoving(false);
        if (reply.ok) {
          setMoveProblem(undefined);
          setTravelOpen(false);
          setMapOpen(false);
          setMoves((n) => n + 1);
        } else setMoveProblem(reply.message);
      },
      omenReply: (reply) => setOmenProblem(reply.ok ? undefined : reply.message),
      gameClosed: (closed) => onClosed?.(closed),
      fatal: (code, message) => {
        if (code === 'no_character') onNeedCharacter();
        else if (code === 'unauthorized') onSessionLost();
        else setFatal(message);
      },
    });
    conn.current = c;
    return () => c.close();
    // One socket per token; the callbacks are stable enough for the life of the page.
  }, [apiBaseUrl, token]);

  const you = room?.you;
  const isPlayer = you?.role === 'player';
  const hits = entries.filter((e) => e.kind === 'hit').length;
  // GEN-155: your own `changes` entry (GEN-114) is the server saying your values / items moved, room snapshot or not.
  const changed = entries.filter((e) => e.kind === 'changes').length;
  // Your own numbers and who is around change with the turn, a move, a lock, a hit or a change log: load them again then.
  const refreshKey = room && isPlayer ? [room.day, room.phase, room.turn, room.status, you?.place?.id ?? '', you?.lock?.code ?? '', hits, changed, moves, companionTick].join('|') : null;
  const data = usePlayData(apiBaseUrl, token, refreshKey, onSessionLost);

  // Q-267: a hit acknowledged on this device stays acknowledged after a reload.
  const acked = new Set(acknowledged);
  if (room) for (const e of entries) if (e.kind === 'hit' && hitAcknowledged(room.gameId, room.you.memberId, e.seq)) acked.add(e.seq);
  function acknowledge(seq: number) {
    if (room) rememberHitAcknowledged(room.gameId, room.you.memberId, seq);
    setAcknowledged((set) => new Set(set).add(seq));
  }

  async function companion(action: { save: string } | { release: string }) {
    const result = await changeCompanion(apiBaseUrl, token, action);
    if (result.ok) {
      setCompanionProblem(undefined);
      setCompanionTick((n) => n + 1);
    } else if (result.sessionLost) onSessionLost();
    else setCompanionProblem(result.message);
  }

  function sendAction(next: ActionDraft) {
    // A chip or [พัก / นอน] alone is a whole action: its own words stand in for an empty box.
    const chip = room?.you.placeActions?.find((a) => a.id === next.placeAction);
    const text = next.text.trim() === '' ? (chip?.label ?? (next.rest ? t.action.rest : next.train ? t.action.trainText : '')) : next.text;
    const bad = actionTextProblem(text);
    if (bad) return setProblem(bad.message);
    if (!conn.current?.sendAction(text, next.visibility, next.rest, next.train, next.placeAction ?? undefined)) return setProblem(t.notConnected);
    setProblem(undefined);
    setWaitingReply(true);
  }

  function sendWhisper(to: string) {
    const bad = actionTextProblem(whisperText);
    if (bad) return setWhisperProblem(bad.code === 'empty' ? t.whisper.empty : bad.message);
    if (!conn.current?.sendWhisper(to, whisperText)) setWhisperProblem(t.notConnected);
  }

  function sendMove(to: string) {
    if (!conn.current?.sendMove(to)) return setMoveProblem(t.notConnected);
    setMoveProblem(undefined);
    setMoving(true);
  }


  const online = connection === 'online';
  const pinned = entries.filter((e) => e.kind === 'hit' && !acked.has(e.seq));
  // Votes only for a player (the server leaves `myVote` out for the Human GM, so the feed has none to show anyway).
  const voting = isPlayer
    ? {
        local: votes.local,
        busy: votes.busy,
        onVote: (entry: RoomEntry, next: Parameters<typeof votes.vote>[1]) => void votes.vote(entry, next),
        // GEN-168: the reason chips after a 👎.
        reasons: votes.reasons,
        onReasons: (entry: RoomEntry, next: Parameters<typeof votes.setReasons>[1]) => void votes.setReasons(entry, next),
      }
    : undefined;

  const notices = (
    <>
      {room && menuOpen && !compact && (
        <RoomMenu
          room={room}
          {...(onLeaveRoom
            ? {
                onLeave: () => {
                  setMenuOpen(false);
                  askLeave('gear');
                },
              }
            : {})}
          onBack={() => {
            setMenuOpen(false);
            onBack();
          }}
          onGameList={() => {
            setMenuOpen(false);
            onGameList();
          }}
          onFeedback={() => {
            setMenuOpen(false);
            setFeedbackOpen(true);
          }}
          onHistory={() => {
            setMenuOpen(false);
            setHistoryOpen(true);
          }}
          onSelf={() => {
            setMenuOpen(false);
            mastFrom.current = root.current?.querySelector<HTMLElement>('[data-menu-trigger]') ?? null;
            sheet.show('self');
          }}
        />
      )}
      <p role="status" aria-label={t.connectionLabel} data-connection={connection} className={online ? 'sr-only' : 'play-conn'}>
        {t.connection[connection]}
      </p>
      {room?.status === 'resolving' && !room.gmStatus && <GmNarrating key={`${room.day}-${room.phase}-${room.turn}`} />}
      {fatal && (
        <p role="alert" className="play-fatal">
          {fatal}
        </p>
      )}
      {votes.problem && <p role="alert">{votes.problem}</p>}
    </>
  );

  // Q-268a: the game log of this game over the page; the socket and the draft keep running underneath.
  const history = room && you && historyOpen && (
    <div className="play-history">
      <GameSummaryPage apiBaseUrl={apiBaseUrl} token={token} onBack={() => setHistoryOpen(false)} {...(onEnterRound ? { onEnterRound } : {})} />
    </div>
  );

  return (
    <section ref={root} className={you?.astral ? 'play play--astral' : 'play'} aria-label={t.room}>
      <h2 className="sr-only">
        {t.room}
        {room && ` · ${timeLabel(room)}`}
        {room?.mode === 'single' && ` · ${t.single}`}
      </h2>
      {!(room && you) && (
        <div className="play-frame">
          {notices}
          <div className="play-wait">
            {!fatal && <Skeleton lines={4} />}
            <Button onClick={onBack}>{t.back}</Button>
          </div>
        </div>
      )}

      {room && you && isPlayer && (() => {
        const chatFeed = (extra: { core: boolean; tail?: ReactNode }) => (
          <ChatFeed entries={entries} day={room.day} placeId={you.place?.id ?? null} placeName={you.place?.name} astral={Boolean(you.astral)} acknowledged={acked} ownAction={you.action} self={data.character ?? undefined} voting={voting} live={live.current} hints={hints} {...extra} />
        );
        const sheets = (
          <>
            {travelOpen && (
              <TravelSheet
                apiBaseUrl={apiBaseUrl}
                token={token}
                problem={moveProblem}
                busy={moving}
                onGo={sendMove}
                onClose={() => {
                  setTravelOpen(false);
                  setMoveProblem(undefined);
                }}
              />
            )}
            {mapOpen && (
              <MapPanel
                apiBaseUrl={apiBaseUrl}
                token={token}
                refreshKey={`${room.phase}|${you.place?.id ?? ''}`}
                problem={moveProblem}
                onMove={sendMove}
                onTalk={() => {
                  setMapOpen(false);
                  const npc = data.npcs[0];
                  if (data.npcs.length === 1 && npc) talk({ ref: npc.ref, name: npc.name ?? '' });
                }}
                onClose={() => {
                  setMapOpen(false);
                  setMoveProblem(undefined);
                }}
              />
            )}
          </>
        );
        // C5: the NPC left (a new turn or a move reloads who is here): the talk closes with it.
        const talkNpc = chatWith && data.npcs.find((n) => n.ref === chatWith.ref);
        const notes = placeNotes(entries, room.day);
        // ISK-253: the desktop and the phone are the same stage; `showTab` opens the info sheet of the frame it is in
        const stageEl = (showTab: (tab: InfoTab) => void, openTab: InfoTab | null) => (
          <Stage
            place={you.astral ? null : (you.place ?? null)}
            phase={room.phase}
            npcs={data.npcs}
            companions={data.companions}
            entries={entries}
            talkingTo={chatWith?.ref}
            notes={mock?.scene}
            counts={{ news: notes.news.length, clues: notes.clues.length }}
            onNews={() => showTab('place')}
            onClues={() => showTab('place')}
            onTalk={talk}
            story={
              <>
                <TurnBar room={room} />
                <HitPin pinned={pinned} onAcknowledge={acknowledge} />
                {chatFeed({
                  core: true,
                  tail: talkOpen && talkNpc && chatWith ? <NpcChatBox key={chatWith.ref} npc={chatWith} api={chatApi} onClose={() => talk(null)} onSent={keepHint} inline /> : undefined,
                })}
              </>
            }
            overlay={sheets}
            lock={you.astral && !openTab ? you.lock?.message : undefined} // the info sheet's place tab says it too: once
          />
        );
        const info: InfoData = {
          room,
          data,
          entries,
          secret: secretQuota(room).status,
          onTravel: you.astral ? null : () => setTravelOpen(true),
          onMap: you.astral ? null : () => setMapOpen(true),
          onSave: you.astral ? null : (ref) => void companion({ save: ref }),
          onRelease: you.astral ? null : (ref) => void companion({ release: ref }),
          onUse: you.lock ? null : (name) => setDraft((d) => ({ ...d, text: `${t.inventory.insert(name)}${d.text}`, editing: d.editing || Boolean(you.action) })),
          companionProblem,
          whisper: { text: whisperText, setText: setWhisperText },
          whisperProblem,
          onWhisper: sendWhisper,
          onChat: you.astral ? null : talk,
        };
        const actions = you.astral ? (
          <OmenBox
            room={room}
            problem={omenProblem}
            onSend={(to, text) => {
              if (!conn.current?.sendOmen(to, text)) setOmenProblem(t.notConnected);
            }}
          />
        ) : (
          <ActionBar room={room} seenBy={data.seenBy} draft={draft} setDraft={setDraft} problem={problem} sending={waitingReply} onSend={sendAction} onRetry={() => conn.current?.sendRetry()} compact={compact} skills={data.inventory?.skills} character={data.character} onUseSkill={info.onUse} />
        );
        return (
        <>
          <div className="play-frame" hidden={historyOpen}>
            {compact ? (
              <MobileLayout
                hud={(open) => (
                  <TopBar
                    room={room}
                    character={data.character}
                    menuOpen={menuOpen}
                    onMenu={() => setMenuOpen((v) => !v)}
                    menuRef={menuBtn}
                    onStatus={open.status}
                    onPick={(kind, from) => {
                      if (kind === 'skills') {
                        mastFrom.current = from;
                        setSkillsOpen(true);
                      } else if (kind === 'map') info.onMap?.();
                      else open.tab(kind, from);
                    }}
                  />
                )}
                menu={{
                  open: menuOpen,
                  onClose: () => setMenuOpen(false),
                  trigger: menuBtn,
                  actions: { onHistory: () => setHistoryOpen(true), onBack, onGameList, onFeedback: () => setFeedbackOpen(true), ...(onLeaveRoom ? { onLeaveRoom: () => askLeave('phone') } : {}) },
                }}
                notices={notices}
                feed={(open) => stageEl(open.tab, null)}
                onMap={info.onMap ?? null}
                // ISK-143: [เดินทาง] / [คุย] open their box in the feed, under this sheet: the sheet steps aside first.
                panel={(tab, close) => (
                  <>
                    {/* ISK-178: who is in the party (the phone header has your own values) */}
                    {tab === 'people' && <PartyColumn room={room} selfAvatarId={data.character?.avatarId} />}
                    <InfoTabBody
                      tab={tab}
                      {...info}
                      onTravel={info.onTravel && (() => { close(); info.onTravel?.(); })}
                      onChat={info.onChat ? (npc) => { close(); info.onChat?.(npc); } : null}
                    />
                  </>
                )}
                inventory={data.inventory}
                character={data.character}
                onUseSkill={info.onUse}
                actions={actions}
              />
            ) : (
              <DesktopLayout
                hud={
                  <TopBar
                    room={room}
                    character={data.character}
                    gameName={gameName}
                    menuOpen={menuOpen}
                    onMenu={() => setMenuOpen((v) => !v)}
                    {...(onLeaveRoom ? { onLeave: () => askLeave('door') } : {})}
                    onPick={(kind, from) => {
                      mastFrom.current = from;
                      if (kind === 'skills') setSkillsOpen(true);
                      else if (kind === 'map') info.onMap?.();
                      else sheet.show(kind);
                    }}
                  />
                }
                notices={notices}
                stage={stageEl(sheet.show, sheet.tab)}
                actions={actions}
              />
            )}
          </div>
          <SkillDialog open={skillsOpen} onClose={() => setSkillsOpen(false)} returnTo={mastFrom} skills={data.inventory?.skills ?? []} character={data.character} onUse={info.onUse} />
          {!compact && (
            <>
              {/* ISK-249: what the right panel holds opens as the phone's sheet, from the masthead's buttons */}
              {sheet.tab && (
                <div className="v3m-sheet v3d-sheet" role="dialog" aria-modal="true" aria-label={t.chat.panel.label}>
                  <div className="v3m-sheet__head">
                    <button type="button" className="v3m-sheet__close" onClick={closeSheet}>
                      {t.chat.bar.close}
                    </button>
                  </div>
                  <InfoTabs tab={sheet.tab} onPick={sheet.show}>
                    <InfoTabBody
                      tab={sheet.tab}
                      {...info}
                      onTravel={info.onTravel && (() => { sheet.close(); info.onTravel?.(); })}
                      onChat={info.onChat ? (npc) => { sheet.close(); info.onChat?.(npc); } : null}
                    />
                  </InfoTabs>
                </div>
              )}
            </>
          )}
          {history}
        </>
        );
      })()}

      {/* GEN-058: the Human GM has no character: the console (it reloads whenever the turn or the GM status moves), then the room's entries. */}
      {room && you && !isPlayer && (
        <div className="play-frame">
          <header role="banner" className="v3-hud">
            <HudBar room={room} gameName={gameName} menuOpen={menuOpen} onMenu={() => setMenuOpen((v) => !v)} />
          </header>
          {notices}
          {history}
          <div className="play-gm" hidden={historyOpen}>
            {room.gmStatus && (
              <div className="play-gm-status">
                <p role="alert">{room.gmStatus.message}</p>
                {room.gmStatus.canRetry && <Button onClick={() => conn.current?.sendRetry()}>{t.retry}</Button>}
              </div>
            )}
            <GmConsole apiBaseUrl={apiBaseUrl} token={token} refreshKey={`${room.day}-${room.phase}-${room.turn}-${room.status}-${room.gmStatus?.code ?? ''}`} gmStatus={room.gmStatus} entries={entries} />
            <PrivateColumn
              entries={entries}
              you={you}
              acknowledged={acked}
              onAcknowledge={acknowledge}
              whisper={{ text: whisperText, setText: setWhisperText }}
              whisperProblem={whisperProblem}
              onWhisper={sendWhisper}
            />
          </div>
        </div>
      )}
      {leaveAsk && (
        <ConfirmDialog title={t.top.leave.title} confirmLabel={t.top.leave.label} cancelLabel={t.top.leave.stay} onConfirm={() => { setLeaveAsk(null); onLeaveRoom?.(); }} onCancel={stayInRoom}>
          {t.top.leave.text}
        </ConfirmDialog>
      )}
      <FeedbackDialog apiBaseUrl={apiBaseUrl} token={token} page="play" open={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
    </section>
  );
}
