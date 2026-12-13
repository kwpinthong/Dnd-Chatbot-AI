import type { ReactNode } from 'react';

/**
 * The desktop frame of the chat Play page (mockup P1, ISK-250; >= 768): the masthead on top (`TopBar`, its own <header>;
 * the party is in it since ISK-249), the stage under it (`Stage`: the place, the story and the NPC, all the rest of the
 * height) and the action bar at the bottom. What the old right column held opens from the masthead as a sheet. It only places
 * the slots; every piece in them is a reusable component, so the phone makes its own frame from the same pieces.
 */
export function DesktopLayout({ hud, notices, stage, actions }: { hud: ReactNode; notices?: ReactNode; stage: ReactNode; actions: ReactNode }) {
  return (
    <div className="v3 v3--core">
      {hud}
      <div className="v3-notices">{notices}</div>
      {stage}
      <footer className="v3-bar">{actions}</footer>
    </div>
  );
}
