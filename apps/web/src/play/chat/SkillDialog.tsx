import { fallbackIcon, type CharacterView, type InventoryEntry } from '@isekai/protocol';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { GameIcon, playText, uiText } from '../../ui/index.ts';
import { skillArt } from '../../ui/gen-art.ts';
import { isActive } from '../SelfColumn.tsx';
import './skill-dialog.css';

const sheet = playText.skillSheet;
const bar = playText.chat.bar;
const SPARK = 'M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z M20 2v4 M22 4h-4 M2 20a2 2 0 1 0 4 0 2 2 0 1 0-4 0';
export const CAT_CLASS: Record<string, string> = { Buff: 'buff', Offensive: 'off', Defensive: 'def', Debuff: 'debuff', 'Mind-Control': 'mind' };

/** What stands at the right of a row: Passive = on you, no use left today = spent, else ready. */
function stateOf(s: InventoryEntry): { text: string; off: boolean; tone: 'ok' | 'used' | 'passive' } {
  if (isActive(s)) return { text: sheet.state.ready, off: false, tone: 'ok' };
  const spent = s.usesLeftToday === 0 && /active/i.test(s.triggerType ?? '');
  return { text: spent ? `${sheet.state.spent} ${s.usesLeftToday}/${s.dailyLimit}` : sheet.state.passive, off: true, tone: spent ? 'used' : 'passive' };
}

/**
 * ISK-252 (mockups P2 / M2): the one skill window of desktop and phone: "สกิลของ<ชื่อ>", the line of conduct + statuses, one row
 * per skill (icon, name, kind · rank, words, state) and [ยกเลิก] + [ใช้ <สกิล>] (off until a ready row is chosen). A press on a
 * Passive / spent row does nothing. Esc, [×] and a press outside close it; Tab stays inside; the focus goes back to `returnTo`.
 */
export function SkillDialog({ open, onClose, returnTo, skills, character, onUse }: { open: boolean; onClose: () => void; returnTo: RefObject<HTMLElement | null>; skills: readonly InventoryEntry[]; character: CharacterView | null | undefined; onUse: ((name: string) => void) | null }) {
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  const [pick, setPick] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const from = returnTo.current;
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close.current();
      if (e.key !== 'Tab' || !panel.current) return;
      const items = [...panel.current.querySelectorAll<HTMLElement>('button:not([disabled])')];
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) return;
      if (!panel.current.contains(document.activeElement) || (e.shiftKey && (document.activeElement === first || document.activeElement === panel.current))) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      setPick(null);
      from?.focus();
    };
  }, [open, returnTo]);

  // ISK-205: a ready row picked → the focus moves to [ใช้ <สกิล>]
  // a disabled button cannot take focus: when `onUse` arrives after the pick, focus again then
  const canUse = onUse !== null;
  useEffect(() => {
    if (pick && canUse) panel.current?.querySelector<HTMLElement>('.skill-dlg__use')?.focus();
  }, [pick, canUse]);

  if (!open) return null;
  const chosen = skills.find((s) => s.id === pick);
  const name = character?.name ?? '';
  const statuses = character?.statuses.map((s) => s.label) ?? [];
  return createPortal(
    <div className="skill-dlg">
      <div className="skill-dlg__backdrop" onClick={onClose} />
      <div ref={panel} className="skill-dlg__panel" role="dialog" aria-modal="true" aria-label={bar.skillTitle(name)} data-design="skill-dialog" tabIndex={-1}>
        <div className="skill-dlg__head">
          <h2 className="skill-dlg__title">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d={SPARK} />
            </svg>
            {bar.skillTitle(name)}
          </h2>
          <button type="button" className="skill-dlg__close" aria-label={uiText.sheet.close} onClick={onClose}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        <div className="skill-dlg__body">
          <p>
            {name} · {bar.skillConduct} {character?.conduct}
            {statuses.length > 0 && (
              <>
                {' '}
                · {bar.skillStatuses} <strong>{statuses.join(', ')}</strong>
              </>
            )}
          </p>
          <p>{bar.skillHint}</p>
          {skills.length === 0 ? (
            <p className="skill-dlg__empty">{sheet.empty}</p>
          ) : (
            <ul className="skill-dlg__list">
              {skills.map((s) => {
                const st = stateOf(s);
                return (
                  <li key={s.id}>
                    <button type="button" className="skill-dlg__row" aria-label={s.name} aria-pressed={pick === s.id} aria-disabled={st.off} onClick={() => !st.off && setPick(s.id)}>
                      <GameIcon icon={s.icon} label={s.name} size={44} fallback={fallbackIcon(s)} art={skillArt(s.name) ?? undefined} />
                      <span className="skill-dlg__text">
                        <strong>{s.name}</strong>
                        <span className="skill-dlg__cat" data-cat={CAT_CLASS[s.category]}>
                          {sheet.category[s.category] ?? s.category}
                          {s.rank ? ` · ${s.rank}` : ''}
                        </span>
                        <span className="skill-dlg__desc">{s.description}</span>
                      </span>
                      <span className="skill-dlg__state" data-tone={st.tone}>
                        {st.text}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="skill-dlg__foot">
            <button type="button" className="skill-dlg__ghost" onClick={onClose}>
              {bar.skillCancel}
            </button>
            <button
              type="button"
              className="skill-dlg__use"
              disabled={!chosen || !onUse}
              onClick={() => {
                if (!chosen || !onUse) return;
                onUse(chosen.name);
                onClose();
              }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d={SPARK} />
              </svg>
              {chosen && onUse ? playText.inventory.useName(chosen.name) : bar.skill}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
