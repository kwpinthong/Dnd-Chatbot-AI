import type { ReactNode } from 'react';
import { playText } from '../../ui/index.ts';

/**
 * The desktop frame of the chat Play page (mockup P1, ISK-174; >= 768): the masthead on top (`TopBar`, its own <header>;
 * the party is in it since ISK-249), then two columns, the story with the action bar under it (the rest) and the
 * character with its tabs (300). It only places the slots; every piece in them is a reusable component, so the phone
 * makes its own frame from the same pieces.
 */
export function DesktopLayout({ hud, notices, turn, feed, side, actions }: { hud: ReactNode; notices?: ReactNode; /** ISK-198: the turn bar over the story. */ turn?: ReactNode; feed: ReactNode; side: ReactNode; actions: ReactNode }) {
  const cols = playText.chat.cols;
  return (
    <div className="v3">
      {hud}
      <div className="v3-notices">{notices}</div>
      <div className="v3-main" data-design="play-main">
        <section className="v3-story" aria-label={cols.story} data-design="feed">
          {turn && <div className="v3-turn">{turn}</div>}
          <main className="v3-feed" aria-label={playText.chat.feedMain}>
            {feed}
          </main>
          <footer className="v3-bar">{actions}</footer>
        </section>
        <section className="v3-char" aria-label={cols.character}>
          {side}
        </section>
      </div>
    </div>
  );
}
