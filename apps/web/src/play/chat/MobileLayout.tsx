import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { fallbackIcon, type CharacterView, type InventoryView, type StatusView } from '@isekai/protocol';
import { BottomSheet, GameIcon, playText } from '../../ui/index.ts';
import { skillArt } from '../../ui/gen-art.ts';
import { feedbackText } from '../../ui/strings.ts';
import { InfoTabs, PHONE_TAB_DEFS, type InfoTab } from './InfoPanel.tsx';
import { PhoneStatusSheet } from './PhoneSheets.tsx';
import { SkillDialog } from './SkillDialog.tsx';
import { useInfoSheet } from './useInfoSheet.ts';
import '../phone-core.css';

const t = playText.chat.panel;

/**
 * Keeps the frame the size of what the person can see: on a phone the keyboard shrinks `visualViewport` (iOS does not
 * resize the layout viewport), so the text box and [ส่ง] stay in view. `data-keyboard` lets the CSS drop the tab bar then.
 */
function useVisibleHeight(frame: RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const vv = window.visualViewport;
    const play = frame.current?.closest<HTMLElement>('.play');
    if (!vv || !play || !frame.current) return;
    const fit = () => {
      if (!frame.current) return;
      play.style.height = `${vv.height}px`;
      frame.current.toggleAttribute('data-keyboard', vv.height < window.innerHeight * 0.75);
      if (window.scrollY !== 0) window.scrollTo(0, 0);
    };
    fit();
    vv.addEventListener('resize', fit);
    vv.addEventListener('scroll', fit);
    return () => {
      vv.removeEventListener('resize', fit);
      vv.removeEventListener('scroll', fit);
      play.style.height = '';
    };
  }, [frame]);
}

/** What the phone's ☰ menu does besides opening the info sheet / the map; each closes the menu first. */
export interface MobileMenuActions {
  onHistory: () => void;
  onBack: () => void;
  onGameList: () => void;
  onFeedback: () => void;
  /** ISK-261: [ออกจากห้อง], first in the menu; left out = no such item. PlayRoom asks before it leaves a typed text. */
  onLeaveRoom?: () => void;
}

/**
 * The row of skill icons above the box (mockup M1): a tap opens that skill's sheet (M2) with its words and [ใช้ <สกิล>].
 * Nothing to show while the inventory loads or failed; a loaded empty one says so in one line.
 */
function SkillRow({ inventory, character, onUse }: { inventory: InventoryView | null | undefined; character: CharacterView | null | undefined; onUse: ((name: string) => void) | null }) {
  const [open, setOpen] = useState<string | null>(null);
  const btns = useRef(new Map<string, HTMLButtonElement>());
  if (!inventory) return null;
  const chosen = inventory.skills.find((s) => s.id === open);
  const back = { get current() { return (open && btns.current.get(open)) || null; } } as RefObject<HTMLElement | null>;
  if (inventory.skills.length === 0) return <p className="muted skill-row__none">{playText.skillSheet.empty}</p>;
  return (
    <>
      <div className="skill-row" role="group" aria-label={playText.chat.card.skills}>
        {inventory.skills.map((s) => (
          <button
            key={s.id}
            ref={(el) => {
              if (el) btns.current.set(s.id, el);
              else btns.current.delete(s.id);
            }}
            type="button"
            className="skill-row__btn"
            aria-label={s.name}
            aria-haspopup="dialog"
            onClick={() => setOpen(s.id)}
          >
            <GameIcon icon={s.icon} label={s.name} size={50} fallback={fallbackIcon(s)} art={skillArt(s.name) ?? undefined} />
          </button>
        ))}
      </div>
      <SkillDialog open={chosen !== undefined} onClose={() => setOpen(null)} returnTo={back} skills={inventory.skills} character={character} onUse={onUse} />
    </>
  );
}

/** ISK-253: what the masthead's buttons open inside the frame. */
export interface MobileHudOpen {
  tab: (tab: InfoTab, from?: HTMLElement) => void;
  status: (status: StatusView, from: HTMLElement) => void;
}

/**
 * The phone frame of the chat Play page (ISK-178, mockups M1 / M2): the character header, the feed full width, the row of
 * skill icons and the action bar. The four tabs are in the ☰ menu (a sheet): สถานที่ / กระเป๋า / คนรอบตัว open the info sheet
 * (closed with [ปิด], Escape and the device back button; the focus goes back to [☰]), แผนที่ opens the map, and the room's own
 * doors (history, back to the lobby, game list, report) are there too. It only places the slots, like `DesktopLayout`.
 */
export function MobileLayout({
  hud,
  notices,
  feed,
  actions,
  panel,
  inventory,
  character,
  onUseSkill = null,
  onMap,
  menu,
}: {
  /** ISK-157: the 'แผนที่' item; null / left out = none (an Astral Spirit) */
  onMap?: (() => void) | null;
  /** The masthead; a function gets what opens the frame's own sheets (the info sheet at a tab, the sheet of a status). */
  hud: ReactNode | ((open: MobileHudOpen) => ReactNode);
  notices?: ReactNode;
  /** The middle: the stage. A function gets what opens the sheets, like `hud`. */
  feed: ReactNode | ((open: MobileHudOpen) => ReactNode);
  actions: ReactNode;
  panel: (tab: InfoTab, close: () => void) => ReactNode;
  inventory?: InventoryView | null | undefined;
  character?: CharacterView | null | undefined;
  onUseSkill?: ((name: string) => void) | null;
  menu: { open: boolean; onClose: () => void; trigger: RefObject<HTMLElement | null>; actions: MobileMenuActions };
}) {
  const sheet = useInfoSheet();
  const frame = useRef<HTMLDivElement>(null);
  useVisibleHeight(frame);
  const { actions: act } = menu;
  /** Close the menu, then do the thing (the sheet / the map opens under the menu's focus return). */
  const pick = (go: () => void) => () => {
    menu.onClose();
    go();
  };

  // The info sheet is not a BottomSheet: Escape closes it here and the focus goes back to what opened it (the masthead's button, else [☰]).
  const sheetFrom = useRef<HTMLElement | null>(null);
  const { tab: sheetTab, close: closeSheet } = sheet;
  useEffect(() => {
    if (!sheetTab) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      closeSheet();
      (sheetFrom.current ?? menu.trigger.current)?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [sheetTab, closeSheet, menu.trigger]);

  const [statusSheet, setStatusSheet] = useState<StatusView | null>(null);
  const statusFrom = useRef<HTMLElement | null>(null);

  const open: MobileHudOpen = {
    tab: (tab, from) => {
      sheetFrom.current = from ?? null;
      sheet.show(tab);
    },
    status: (s, from) => {
      statusFrom.current = from;
      setStatusSheet(s);
    },
  };
  return (
    <div className="v3m" ref={frame} data-design="mobile-play">
      <div className="v3m-hud">{typeof hud === 'function' ? hud(open) : hud}</div>
      <div className="v3-notices">{notices}</div>
      {/* the stage (ISK-253: the desktop's `Stage`, shaped by CSS under `.v3m`) is the whole middle */}
      <div className="v3m-main">{typeof feed === 'function' ? feed(open) : feed}</div>
      {statusSheet && <PhoneStatusSheet status={statusSheet} onClose={() => setStatusSheet(null)} returnTo={statusFrom} />}
      <footer className="v3m-bar">
        <SkillRow inventory={inventory} character={character} onUse={onUseSkill} />
        {actions}
      </footer>
      {sheet.tab && (
        <div className="v3m-sheet" role="dialog" aria-modal="true" aria-label={t.label}>
          <div className="v3m-sheet__head">
            <button
              type="button"
              className="v3m-sheet__close"
              onClick={() => {
                sheet.close();
                (sheetFrom.current ?? menu.trigger.current)?.focus();
              }}
            >
              {playText.chat.bar.close}
            </button>
          </div>
          <InfoTabs tab={sheet.tab} onPick={sheet.show} tabs={PHONE_TAB_DEFS}>
            {panel(sheet.tab, sheet.close)}
          </InfoTabs>
        </div>
      )}
      <BottomSheet open={menu.open} onClose={menu.onClose} label={playText.top.menu} returnTo={menu.trigger}>
        <nav className="v3m-menu" aria-label={playText.top.menu}>
          {act.onLeaveRoom && (
            <ul className="v3m-menu__leave">
              <li>
                <button type="button" className="v3m-menu__item" onClick={pick(act.onLeaveRoom)}>
                  {playText.top.leave.label}
                </button>
              </li>
            </ul>
          )}
          <ul>
            {(['place', 'bag', 'people'] as const).map((id) => (
              <li key={id}>
                <button type="button" className="v3m-menu__item" aria-haspopup="dialog" onClick={pick(() => open.tab(id))}>
                  {t[id]}
                </button>
              </li>
            ))}
            {onMap && (
              <li>
                <button type="button" className="v3m-menu__item" aria-haspopup="dialog" onClick={pick(onMap)}>
                  {playText.tabs.map}
                </button>
              </li>
            )}
          </ul>
          <ul>
            {[
              [playText.top.history, act.onHistory],
              [playText.back, act.onBack],
              [playText.top.gameList, act.onGameList],
              [feedbackText.open, act.onFeedback],
            ].map(([label, go]) => (
              <li key={label as string}>
                <button type="button" className="v3m-menu__item" onClick={pick(go as () => void)}>
                  {label as string}
                </button>
              </li>
            ))}
          </ul>
        </nav>
      </BottomSheet>
    </div>
  );
}
