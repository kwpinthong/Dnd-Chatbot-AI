import { HealthResponse, type GameView, type Member } from '@isekai/protocol';
import { useEffect, useState } from 'react';
import { CreateGameForm } from './CreateGameForm.tsx';
import { HomeContinue } from './HomeContinue.tsx';
import { JoinForm } from './JoinForm.tsx';
import { Lobby } from './Lobby.tsx';
import { GameHistory, GameSummaryPage } from './GameHistory.tsx';
import { MyStyle } from './MyStyle.tsx';
import { MyGames, type MyGameOpen } from './MyGames.tsx';
import { getGame } from './game-api.ts';
import { takeLateJoin } from './late-join.ts';
import { apiUrl, fetchMe, fetchWithTimeout, loadKnownSessions, loadToken, postJoin, rememberSession, saveToken, type KnownSession } from './session.ts';
import keyart from './assets/illustrations/home-keyart.webp';
import { AppShell, Button, ErrorState, Skeleton, type ShellView } from './ui/index.ts';
import './pregame.css';
import './home-art.css';
import { homeText, lateJoinText, uiText } from './ui/strings.ts';

type Status = 'checking' | 'connected' | 'unreachable';

async function checkHealth(baseUrl: string, signal: AbortSignal): Promise<Status> {
  try {
    const res = await fetchWithTimeout(apiUrl(baseUrl, '/health'), {}, signal);
    const body = HealthResponse.safeParse(await res.json());
    return res.ok && body.success && body.data.db === 'connected' ? 'connected' : 'unreachable';
  } catch {
    return 'unreachable';
  }
}

/** 'restoring' while a kept token is being checked with GET /api/me. */
/** `game` is set right after creating a game (or from เกมของฉัน, then `enter`), so the lobby opens without another request. */
type Auth =
  | { state: 'restoring' }
  | { state: 'guest' }
  | { state: 'member'; member: Member; token: string; game?: GameView; enter?: boolean | 'round' };

/** ISK-206 / ISK-207: `sessions` = the games the home's 'เล่นต่อ' box lists, instead of this device's own (the gallery's design-e1 frame passes them). */
export function App({ apiBaseUrl, sessions }: { apiBaseUrl: string; sessions?: readonly KnownSession[] }) {
  const [status, setStatus] = useState<Status>('checking');
  const [auth, setAuth] = useState<Auth>(() => (loadToken() ? { state: 'restoring' } : { state: 'guest' }));
  const [guestView, setGuestView] = useState<'join' | 'create'>('join');
  /** ISK-022: the join form comes filled with the code + name of this kept game (its session went). */
  const [rejoin, setRejoin] = useState<{ inviteCode: string; name: string } | null>(null);
  /** ISK-022: the end page of a kept game, opened from เกมของฉัน (its token). */
  const [summary, setSummary] = useState<string | null>(null);
  /** ISK-135: the view the top bar picked (no router, the URL stays). */
  const [view, setView] = useState<ShellView>('home');
  /** The play room is open (reported by the lobby). */
  const [playing, setPlaying] = useState(false);
  /** A line the join form opens with (ISK-016: the seat was given back). */
  const [notice, setNotice] = useState<string>();
  /** ISK-260: the player just left the room by hand: the home page says the seat is still there. */
  const [left, setLeft] = useState(false);

  /** Bumped by [ลองใหม่] to ask /health again. */
  const [healthTry, setHealthTry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    checkHealth(apiBaseUrl, controller.signal).then((next) => {
      if (!controller.signal.aborted) setStatus(next);
    });
    return () => controller.abort();
  }, [apiBaseUrl, healthTry]);

  function retryHealth() {
    setStatus('checking');
    setHealthTry((n) => n + 1);
  }

  useEffect(() => {
    const token = loadToken();
    if (!token) return;
    let cancelled = false;
    fetchMe(apiBaseUrl, token).then((member) => {
      if (cancelled) return;
      if (member === null) {
        saveToken(null);
        if (takeLateJoin(token)) setNotice(lateJoinText.expired);
      }
      // A login kept from before the game list existed joins the list too.
      if (member && member !== 'unreachable') rememberSession({ token, gameId: member.gameId, playerName: member.name });
      // Server unreachable: keep the token for the next visit, show the form meanwhile.
      setAuth(member && member !== 'unreachable' ? { state: 'member', member, token } : { state: 'guest' });
    });
    return () => {
      cancelled = true;
    };
  }, [apiBaseUrl]);

  function joined(member: Member, token: string, game?: GameView, enter: boolean | 'round' = false) {
    saveToken(token);
    setView('home');
    setLeft(false);
    // ISK-022: a join of the same game again replaces its row (new token); the lobby adds the name and the code.
    rememberSession({ token, gameId: member.gameId, playerName: member.name, ...(game ? { gameName: game.name, inviteCode: game.inviteCode } : {}) });
    setRejoin(null);
    setNotice(undefined);
    setAuth({ state: 'member', member, token, ...(game ? { game } : {}), enter });
  }

  /** ISK-024: the new round's token (the old rows stay): on to its character step. */
  async function enterRound(member: Member, token: string) {
    // ISK-103: the round's own phase decides the page (started: Play, lobby: character step); a failed read opens the lobby.
    const result = await getGame(apiBaseUrl, token);
    setView('home');
    setSummary(null);
    if (result.kind === 'ok') joined(member, token, result.game, 'round');
    else joined(member, token);
  }

  /** ISK-022: a row of เกมของฉัน pressed. */
  function openGame(open: MyGameOpen) {
    if (open.kind === 'summary') return setSummary(open.session.token);
    if (open.kind === 'rejoin') return void rejoinRow(open.session);
    const { game, session } = open;
    const name = game.members.find((m) => m.id === game.you.memberId)?.name ?? session.playerName ?? '';
    joined({ id: game.you.memberId, gameId: game.id, name }, session.token, game, true);
  }

  /**
   * ISK-259: [เข้าใหม่] of an expired row: POST /api/join with the row's own code + name (no PIN, no form), then its game
   * with the new token. A row without both, or a refused join, opens the join form filled with what the row has.
   */
  async function rejoinRow(row: KnownSession) {
    if (!row.inviteCode || !row.playerName) return fillJoinForm(row);
    const result = await postJoin(apiBaseUrl, { inviteCode: row.inviteCode, name: row.playerName });
    if (!result.ok) {
      fillJoinForm(row);
      return setNotice(result.form ?? Object.values(result.fields)[0]);
    }
    const game = await getGame(apiBaseUrl, result.token);
    if (game.kind === 'ok') joined(result.member, result.token, game.game, true);
    else joined(result.member, result.token);
  }

  /** The join form with the kept code + name of that game (ISK-022), or blank when this device has neither. */
  function fillJoinForm(row: KnownSession | undefined) {
    setView('home');
    setGuestView('join');
    setRejoin(row?.inviteCode && row.playerName ? { inviteCode: row.inviteCode, name: row.playerName } : null);
  }

  /** The server refused the session (kicked or expired): back to the join form, filled with that game's code + name (ISK-022). */
  function sessionLost() {
    if (auth.state === 'member') {
      // ISK-016: the session went while they were still preparing: their seat was given back.
      setNotice(takeLateJoin(auth.token) ? lateJoinText.expired : undefined);
      // ISK-022 keeps the row (no forget) so เกมของฉัน still lists it.
      fillJoinForm(loadKnownSessions()?.find((s) => s.token === auth.token));
    }
    saveToken(null);
    setLeft(false);
    setGuestView('join');
    setAuth({ state: 'guest' });
  }

  /** Leaves the screen only (GEN-112): the session and the game stay, so the game stays on the list and its code + name still enter it. */
  function leave() {
    saveToken(null);
    setGuestView('join'); // ISK-169: leaving from the header always lands on the join form, not on a create form left open
    setAuth({ state: 'guest' });
  }

  /** ISK-260: [ออกจากห้อง] (the header button, the name menu): leave() + the home page + the line that says the seat is still there. No confirm page. */
  function leaveRoom() {
    leave();
    setView('home');
    setLeft(true);
  }

  const expiredSeat = notice === lateJoinText.expired;

  return (
    // Q-265: the play room is its own page: the app header is not rendered at all while it is open (nothing left behind to tab to).
    <main className={playing ? 'app--play' : undefined}>
      {!playing && (
        <AppShell view={view} onView={setView} {...(auth.state === 'member' ? { member: { name: auth.member.name, onLeave: leaveRoom } } : {})} />
      )}
      {!playing && view === 'games' && (
        <>
          {summary ? (
            <GameSummaryPage apiBaseUrl={apiBaseUrl} token={summary} onBack={() => setSummary(null)} onEnterRound={enterRound} />
          ) : (
            <MyGames
              apiBaseUrl={apiBaseUrl}
              onOpen={openGame}
              onCreate={() => {
                setView('home');
                setGuestView('create');
              }}
              // ISK-208: the old games list is behind [ดูประวัติเกมเก่า]; its [ปิด] folds it again
              history={(close) => <GameHistory apiBaseUrl={apiBaseUrl} onClose={close} onEnterRound={enterRound} />}
            />
          )}
        </>
      )}
      {!playing && view === 'style' && <MyStyle apiBaseUrl={apiBaseUrl} onClose={() => setView('home')} />}
      {view === 'home' && auth.state === 'guest' && guestView === 'join' && (
        <div className="home" data-design="page">
          {/* the painting has no words in it, so it is decoration */}
          <img className="home__art" src={keyart} alt="" width={1024} height={683} />
          {left && (
            <p role="status" className="home__left" data-design="left-line">
              <span>{uiText.shell.left}</span>
              <Button
                variant="secondary"
                onClick={() => {
                  setLeft(false);
                  setView('games');
                }}
              >
                {uiText.shell.openMyGames}
              </Button>
            </p>
          )}
          {expiredSeat && (
            // ISK-219: the seat given back while preparing (late join) is the S1 error box at the top, with the way out
            <div className="home__expired" data-design="expired-seat">
              <ErrorState message={lateJoinText.expired} action={<Button onClick={() => setView('games')}>{lateJoinText.toMyGames}</Button>} />
            </div>
          )}
          <div className="home__main">
            <section className="home__hero" data-design="home-hero">
              <h1 className="home__title">Isekai Chronicles</h1>
              <p className="home__lead">{homeText.lead}</p>
              <div className="home__actions">
                <Button variant="ornate" onClick={() => setGuestView('create')}>
                  <svg className="home__plus" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M12 5v14M5 12h14" />
                  </svg>
                  {homeText.create}
                </Button>
              </div>
            </section>
            <div className="home__side">
              <JoinForm
                key={rejoin ? `${rejoin.inviteCode} ${rejoin.name}` : 'blank'}
                apiBaseUrl={apiBaseUrl}
                onJoined={joined}
                {...(rejoin ? { rejoin } : {})}
                {...(notice && !expiredSeat ? { notice } : {})}
                status={
                  <>
                    {status === 'checking' && <Skeleton lines={1} label={homeText.checking} />}
                    {status === 'unreachable' && <ErrorState message={homeText.down} onRetry={retryHealth} />}
                  </>
                }
              />
              <HomeContinue apiBaseUrl={apiBaseUrl} sessions={sessions ?? loadKnownSessions() ?? []} onOpen={openGame} onAll={() => setView('games')} />
            </div>
          </div>
          <a className="home__admin" href="/admin">
            {homeText.admin}
          </a>
        </div>
      )}
      {view === 'home' && auth.state === 'guest' && guestView === 'create' && (
        <CreateGameForm apiBaseUrl={apiBaseUrl} onCreated={joined} onBack={() => setGuestView('join')} />
      )}
      {view === 'home' && auth.state === 'restoring' && <Skeleton lines={2} label={homeText.restoring} />}
      {auth.state === 'member' && (
        // Stays mounted (hidden) under the other views so the lobby keeps its state.
        <section aria-label="ผู้เล่น" hidden={view !== 'home' && !playing}>
          <Lobby
            key={auth.token}
            apiBaseUrl={apiBaseUrl}
            token={auth.token}
            {...(auth.game ? { initial: auth.game } : {})}
            enter={auth.enter ?? false}
            onSessionLost={sessionLost}
            onEnterRound={enterRound}
            onPlayingChange={setPlaying}
            onGameList={() => setView('games')}
            onLeave={() => {
              leave();
              setView('games');
            }}
            onLeaveRoom={leaveRoom}
          />
        </section>
      )}
    </main>
  );
}
