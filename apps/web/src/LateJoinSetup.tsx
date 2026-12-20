
import { useEffect, useState } from 'react';
import { CharacterScreen } from './CharacterScreen.tsx';
import { currentDay, loadLateJoin, saveLateJoin, spawnCall, takeLateJoin, type LateJoinMark } from './late-join.ts';
import { FeedbackButton } from './ui/FeedbackDialog.tsx';
import { Button, ErrorState, PageLayout, Panel, Skeleton } from './ui/index.ts';
import { lateJoinText as t } from './ui/strings.ts';
import './pregame.css';

/**
 * ISK-016: the setup of a player who joined a started game: the character steps (the usual page), then the spawn
 * step, under a banner with the day they joined on. Play opens only after the spawn (`onSpawned`); the crossing
 * story is the origin card on the way in.
 * ISK-219: the page is the nearest boards' shape: PageLayout (h1 'เข้าร่วมกลางเกม', the game's name under it), the E5 preview
 * card in the aside with a box for the join day and the one-period rule; a seat given back is the S1 error box.
 */
export function LateJoinSetup({
  apiBaseUrl,
  token,
  gameName,
  onSessionLost,
  onSpawned,
  onGameList,
}: {
  apiBaseUrl: string;
  token: string;
  /** The game's name: the subtitle. */
  gameName?: string;
  onSessionLost: () => void;
  /** Spawned, or already in the game: open Play. */
  onSpawned: () => void;
  /** The way out of the expired box: เกมของฉัน. */
  onGameList?: () => void;
}) {
  const [mark, setMark] = useState<LateJoinMark | null>(() => loadLateJoin(token));
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  // ISK-219: the seat was given back (the session is gone): the S1 box, no form; the app moves on to the join form with the same words.
  const [expired, setExpired] = useState(false);

  useEffect(() => {
    if (mark) return;
    let cancelled = false;
    void currentDay(apiBaseUrl, token).then((day) => {
      if (cancelled || loadLateJoin(token)) return;
      const first: LateJoinMark = { day, step: 'character' };
      saveLateJoin(token, first);
      setMark(first);
    });
    return () => {
      cancelled = true;
    };
  }, [apiBaseUrl, token]);

  function goTo(step: LateJoinMark['step']) {
    const next = { day: mark?.day ?? null, step };
    saveLateJoin(token, next);
    setMark(next);
    setProblem(undefined);
  }

  function done() {
    takeLateJoin(token);
    onSpawned();
  }

  function sessionLost() {
    setExpired(true);
    onSessionLost();
  }

  async function spawn() {
    if (busy) return;
    setBusy(true);
    const result = await spawnCall(apiBaseUrl, token);
    setBusy(false);
    if (result.kind === 'session_lost') return sessionLost();
    if (result.kind === 'error') return setProblem(result.message);
    done();
  }

  if (expired) {
    return (
      <div className="pregame late-join-page">
        <ErrorState message={t.expired} action={onGameList && <Button onClick={onGameList}>{t.toMyGames}</Button>} />
      </div>
    );
  }

  // Shown once the join day is known, so it never changes under the reader.
  if (!mark) {
    return (
      <div className="pregame late-join-page">
        <Skeleton lines={2} />
      </div>
    );
  }

  const banner = (
    <p className="late-join" role="status">
      {t.banner(mark.day)}
    </p>
  );
  const box = (
    <div className="panel late-box">
      <p className="late-box__text">{t.timeBox(mark.day)}</p>
    </div>
  );

  if (mark.step === 'spawn') {
    return (
      <div className="pregame late-join-page">
        <FeedbackButton apiBaseUrl={apiBaseUrl} token={token} page="spawn" />
        {banner}
        <PageLayout className="late-page" title={t.title} {...(gameName ? { subtitle: gameName } : {})} aside={box}>
          <Panel title={t.spawn.title} className="pregame__panel">
            <h2 className="pregame__title">{t.spawn.title}</h2>
            <p className="pregame__lead">{t.spawn.lead}</p>
            <p className="pregame__note">{t.spawn.note}</p>
            {problem && (
              <p className="field-error pregame__form-error" role="alert">
                {problem}
              </p>
            )}
            <div className="pregame__actions pregame__actions--split">
              <Button disabled={busy} onClick={() => goTo('character')}>
                {t.spawn.back}
              </Button>
              <Button variant="primary" loading={busy} loadingText={t.spawn.going} onClick={() => void spawn()}>
                {t.spawn.go}
              </Button>
            </div>
          </Panel>
        </PageLayout>
      </div>
    );
  }

  return (
    <div className="pregame late-join-page">
      {banner}
      <CharacterScreen
        apiBaseUrl={apiBaseUrl}
        token={token}
        onSessionLost={sessionLost}
        // A character that cannot be edited any more: they are in the game already.
        onGameStarted={done}
        onConfirm={() => goTo('spawn')}
        lateJoin={{ title: t.title, ...(gameName ? { subtitle: gameName } : {}), box }}
      />
    </div>
  );
}
