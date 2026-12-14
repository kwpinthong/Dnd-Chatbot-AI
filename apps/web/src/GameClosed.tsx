import { useEffect, useId, useRef, type ReactNode } from 'react';
import stunnedArt from './assets/statuses/status-stunned.webp';
import { Button } from './ui/Button.tsx';
import { Divider } from './ui/kit.tsx';
import { Panel } from './ui/parts.tsx';
import { gameClosedText as t, lobbyText } from './ui/strings.ts';
import './ui/confirm-dialog.css';

export interface GameClosure {
  reason: string | null;
  hasSummary: boolean;
}

/**
 * ISK-210 (mockup P3): the one-button modal of a room that is gone: the icon, the title, a line, the kit divider,
 * the way out. No Escape, no backdrop click: nothing is left to do in that room. Focus starts on the button.
 */
export function P3Modal({ title, text, children }: { title: string; text?: string | null; children: ReactNode }) {
  const id = useId();
  const actions = useRef<HTMLDivElement>(null);
  useEffect(() => actions.current?.querySelector('button')?.focus(), []);
  return (
    <div className="dialog-backdrop">
      <div role="alertdialog" aria-modal="true" aria-labelledby={`${id}title`} className="dialog dialog--closed dialog--p3">
        <Panel title={title} variant="framed" className="dialog__panel">
          <img className="dialog__icon" src={stunnedArt} alt="" width={64} height={64} />
          <h3 id={`${id}title`} className="dialog__title">
            {title}
          </h3>
          {text && <p className="dialog__text">{text}</p>}
          <Divider />
          <div className="dialog__actions" ref={actions}>
            {children}
          </div>
        </Panel>
      </div>
    </div>
  );
}

/**
 * ISK-002: the server owner closed this game. Nothing is left to do in it, so the modal has no way out but its
 * one button: the end page when the game was played (`hasSummary`), else home.
 */
export function GameClosedModal({ closed, onSummary, onHome }: { closed: GameClosure; onSummary: () => void; onHome: () => void }) {
  return (
    <P3Modal title={t.title} text={closed.reason ? t.reason(closed.reason) : null}>
      {closed.hasSummary ? (
        <Button variant="primary" onClick={onSummary}>
          {t.toSummary}
        </Button>
      ) : (
        <Button variant="primary" onClick={onHome}>
          {t.home}
        </Button>
      )}
    </P3Modal>
  );
}

/** ISK-210 (ISK-233): the room's owner deleted the game while we were in its waiting room. */
export function RoomDeletedModal({ onHome }: { onHome: () => void }) {
  return (
    <P3Modal title={lobbyText.roomDeleted} text={lobbyText.roomDeletedHint}>
      <Button variant="primary" onClick={onHome}>
        {lobbyText.home}
      </Button>
    </P3Modal>
  );
}
