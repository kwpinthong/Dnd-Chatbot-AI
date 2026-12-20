import { PLAYER_TEXT_MAX, playerTextLength, type ActionVisibility, type CharacterView, type InventoryEntry, type PlaceActionId, type RoomState } from '@isekai/protocol';
import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent, type RefObject } from 'react';
import { lockDetail, lockTitle, secretQuota, sentHow } from '../../screen-models.ts';
import { Button, playText, uiText } from '../../ui/index.ts';
import { limitPlayerText, prefillAction, type QuickWord } from './chat-model.ts';
import './dock.css';
import { SkillDialog } from './SkillDialog.tsx';

const t = playText;
const bar = t.chat.bar;
const VISIBILITY_LABEL = { public: uiText.visibility.public.label, secret: uiText.visibility.secret.label } as const;

/** What the player is composing for this turn. `editing`: changing an action that is already sent. */
export interface ActionDraft {
  text: string;
  visibility: ActionVisibility;
  rest: boolean;
  train: boolean;
  placeAction: PlaceActionId | null;
  editing: boolean;
}
export const EMPTY_DRAFT: ActionDraft = { text: '', visibility: 'public', rest: false, train: false, placeAction: null, editing: false };

/** ISK-251: the 24-grid line icons of the action dock (UI-P1.html `section.action-dock`, lucide paths, stroke 1.6). */
const TOOL_ICON = {
  skill: 'M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594zM20 2v4M22 4h-4M2 20a2 2 0 1 0 4 0a2 2 0 1 0-4 0',
  secret: 'M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0M9 12a3 3 0 1 0 6 0a3 3 0 1 0-6 0',
  chat: 'M16 10a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 14.286V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2zM20 9a2 2 0 0 1 2 2v10.286a.71.71 0 0 1-1.212.502l-2.202-2.202A2 2 0 0 0 17.172 19H10a2 2 0 0 1-2-2v-1',
  search: 'm21 21-4.34-4.34M3 11a8 8 0 1 0 16 0a8 8 0 1 0-16 0',
  swords: 'M14.5 17.5 3 6V3h3l11.5 11.5M13 19l6-6m-3 3 4 4m-1 1 2-2M9.5 17.5 21 6V3h-3l-7.5 7.5M5 13l6 6m-3-3-4 4m-1-1 2 2',
  moon: 'M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401',
  send: 'M7 7h10v10M7 17 17 7',
} as const;
type ToolIconName = keyof typeof TOOL_ICON;
/** The four type chips, in the order of `bar.types`. */
const TYPE_ICON: readonly ToolIconName[] = ['chat', 'search', 'swords', 'moon'];
function ToolIcon({ name }: { name: ToolIconName }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={TOOL_ICON[name]} />
    </svg>
  );
}

/** A warning of the bar as a small one-line chip: the whole text stays in the DOM and in the title. */
function BarChip({ text, tone, hidden, children }: { text: string; tone?: 'lock'; hidden?: boolean; children?: React.ReactNode }) {
  return (
    <span className={[tone ? `chat-chip chat-chip--${tone}` : 'chat-chip', hidden && 'sr-only'].filter(Boolean).join(' ')} title={text}>
      {children ?? text}
    </span>
  );
}

/** ISK-012: "x/200" under a player's text box, and why a long paste got shorter. */
export function TextCount({ text, cut }: { text: string; cut: boolean }) {
  return (
    // data-near: the phone shows the count only when the limit is close (its box is one line high)
    <p className="chat-bar__count" role="status" data-near={cut || playerTextLength(text) >= PLAYER_TEXT_MAX * 0.8 ? '' : undefined}>
      <span>{t.textLimit.count(playerTextLength(text), PLAYER_TEXT_MAX)}</span>
      {/* the box is emptied after a send while `cut` is still set: no notice on an empty box */}
      {cut && text !== '' && <span> {t.textLimit.cut(PLAYER_TEXT_MAX)}</span>}
    </p>
  );
}

/**
 * ISK-266: the notes bar floats over the foot of the feed (and the phone's skill row), so the feed keeps that much room at its end.
 * Sets `--dock-notes-h` (px the bar covers of the feed, 0 when empty) on the frame (`.v3` / `.v3m`); no ResizeObserver = not set.
 */
function useNotesGap(notes: RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const el = notes.current;
    const frame = el?.closest<HTMLElement>('.v3, .v3m');
    if (!el || !frame || typeof ResizeObserver === 'undefined') return;
    const measure = () => {
      const feed = frame.querySelector('.chat-scroll');
      const bar = el.getBoundingClientRect();
      const covered = feed && bar.height > 0 ? Math.max(0, feed.getBoundingClientRect().bottom - bar.top) : 0;
      frame.style.setProperty('--dock-notes-h', `${Math.round(covered)}px`);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
      frame.style.removeProperty('--dock-notes-h');
    };
  }, [notes]);
}

/** The AI GM could not finish the turn: why, and [ลองใหม่] when it helps. */
export function GmStatus({ room, onRetry }: { room: RoomState; onRetry: () => void }) {
  if (!room.gmStatus) return null;
  return (
    <div className="play-gm-status">
      <p role="alert">{room.gmStatus.message}</p>
      {room.gmStatus.canRetry && <Button onClick={onRetry}>{t.retry}</Button>}
    </div>
  );
}

/**
 * The warnings of the box as small chips: the lock, the Secret quota, "เปิดเผย…" / the Secret effect, the night, Drowsy.
 * The desktop bar shows them in its tools row; the phone (ISK-202, M1) shows the same chips after the status chips, under the header.
 */
export function ActionChips({ room, seenBy, draft, quiet = false }: { room: RoomState; seenBy: number | null; draft: ActionDraft; /** the dock (UI-P1) shows no chip for a plain public action (it stays for screen readers) */ quiet?: boolean }) {
  const { you } = room;
  const lock = you.lock;
  const off = Boolean(lock) || (Boolean(you.action) && !draft.editing);
  const visibility: ActionVisibility = draft.visibility === 'secret' && you.secretUsed ? 'public' : draft.visibility;
  const quota = secretQuota(room);
  return (
    <>
      {lock && (
        <span className="chat-chip chat-chip--lock" role="note" aria-label={lockTitle(lock.code)} title={[lockTitle(lock.code), lock.message, lockDetail(room, lock.code)].filter(Boolean).join(' ')}>
          <strong>{lockTitle(lock.code)}</strong> <span>{lock.message}</span> <span>{lockDetail(room, lock.code)}</span>
        </span>
      )}
      {quota.blocked && <BarChip text={quota.blocked} />}
      {!off && (
        <>
          <BarChip hidden={quiet && visibility === 'public'} text={visibility === 'secret' ? t.action.secretEffect : t.action.publicEffect(seenBy)} />
          {room.phase === 'NOCTHERION' && <BarChip text={t.action.night} />}
        </>
      )}
      {you.drowsy && (
        <span role="note" className="chat-chip" title={t.action.drowsy}>
          {t.action.drowsy}
        </span>
      )}
    </>
  );
}

export interface ActionBarProps {
  room: RoomState;
  /** People + NPCs at your place who would see a public action; null = not known yet. */
  seenBy: number | null;
  draft: ActionDraft;
  setDraft: (next: ActionDraft) => void;
  problem: string | undefined;
  sending: boolean;
  onSend: (draft: ActionDraft) => void;
  onRetry: () => void;
  /** The phone (< 768): the same bar as the desktop one, but no [ใช้สกิล] (the skill row of ISK-178 is there). */
  compact?: boolean;
  /** ISK-177: the skills for [ใช้สกิล] (desktop) and what a press of [ใช้ <สกิล>] does; null = locked. */
  skills?: readonly InventoryEntry[] | undefined;
  /** ISK-252: the name, conduct and statuses at the head of the skill window */
  character?: CharacterView | null | undefined;
  onUseSkill?: ((name: string) => void) | null;
}

/**
 * The bottom bar of the chat Play page (GEN-122): eight quick words that only prefill the box, [ลับ], the
 * rounded box and [ส่ง]. Nothing is sent until [ส่ง]. When it cannot be used it says why in words (a lock, a sent
 * action waiting for the turn, the AI GM stuck).
 */
export function ActionBar({ room, seenBy, draft, setDraft, problem, sending, onSend, onRetry, compact, skills, character, onUseSkill = null }: ActionBarProps) {
  const { you } = room;
  const textId = useId();
  const input = useRef<HTMLTextAreaElement>(null);
  const lock = you.lock;
  const sent = you.action;
  const waiting = Boolean(sent) && !draft.editing && !lock;
  const off = Boolean(lock) || waiting;
  const visibility: ActionVisibility = draft.visibility === 'secret' && you.secretUsed ? 'public' : draft.visibility;
  const [cut, setCut] = useState(false);
  const chips = you.placeActions;
  const [menu, setMenu] = useState(false);
  // ISK-251: the type chip pressed last (index of `bar.types`); an empty box goes back to the first
  const [kind, setKind] = useState(0);
  if (draft.text === '' && kind !== 0) setKind(0);
  const [skillOpen, setSkillOpen] = useState(false);
  const menuBtn = useRef<HTMLButtonElement>(null);
  const skillBtn = useRef<HTMLButtonElement>(null);
  const menuBox = useRef<HTMLDivElement>(null);
  const notes = useRef<HTMLDivElement>(null);
  useNotesGap(notes);

  // the [ประเภท] menu closes on a press outside it
  useEffect(() => {
    if (!menu) return;
    const away = (e: MouseEvent) => {
      if (!menuBox.current?.contains(e.target as Node)) setMenu(false);
    };
    menuBox.current?.querySelector<HTMLElement>('[role^="menuitem"]:not(:disabled)')?.focus();
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  }, [menu]);

  function closeMenuOnEscape(event: KeyboardEvent) {
    if (event.key !== 'Escape' || !menu) return;
    event.stopPropagation();
    setMenu(false);
    menuBtn.current?.focus();
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    onSend({ ...draft, visibility });
  }

  // GEN-137 (Q-301 B): every word, พัก too, only fills the box; the server reads REST from the text (GEN-113).
  function quick(word: QuickWord) {
    setDraft({ ...draft, rest: false, train: false, placeAction: null, text: prefillAction(draft.text, word) });
    setMenu(false);
    input.current?.focus();
  }

  function pickChip(id: PlaceActionId, label: string) {
    const on = draft.placeAction !== id;
    setDraft({ ...draft, placeAction: on ? id : null, rest: on && id !== 'train', train: on && id === 'train', text: on && draft.text.trim() === '' ? label : draft.text });
    setMenu(false);
    input.current?.focus();
  }

  // ISK-251: the four type chips of the board only fill the box with their word (QUICK_WORDS, GEN-137); no type goes to the server
  function pickType(i: number) {
    setKind(i);
    quick(bar.types[i]!.word);
  }
  // a place chip / TRAIN is pressed instead of the four (they set rest / train, as before)
  const special = draft.train || draft.placeAction !== null;
  const typeLabel = bar.types[kind]!.label;
  const typeBtns = (compact ? [] : bar.types).map((ty, i) => (
    <button key={ty.label} type="button" className="dock-btn" aria-pressed={!special && kind === i} disabled={off} onClick={() => pickType(i)}>
      <ToolIcon name={TYPE_ICON[i]!} />
      {ty.label}
    </button>
  ));
  const toggleTrain = () => {
    setDraft({ ...draft, train: !draft.train, rest: false, placeAction: null });
    setMenu(false);
  };
  // TRAIN (chips undefined) and the chips of the place: buttons after the four on the desktop, items of the [▾] list on the phone
  const extraChips = (
    <>
      {chips === undefined &&
        (compact ? (
          <button type="button" role="menuitemcheckbox" aria-checked={draft.train} className="chat-menu__item" onClick={toggleTrain}>
            {t.action.train}
          </button>
        ) : (
          <button type="button" className="dock-btn" aria-pressed={draft.train} disabled={off} onClick={toggleTrain}>
            {t.action.train}
          </button>
        ))}
      {chips?.map((chip) =>
        compact ? (
          <button key={chip.id} type="button" role="menuitem" className="chat-menu__item" disabled={chip.blocked !== null} title={chip.blocked ?? undefined} onClick={() => pickChip(chip.id, chip.label)}>
            {chip.label}
          </button>
        ) : (
          <button key={chip.id} type="button" className="dock-btn" aria-pressed={draft.placeAction === chip.id} disabled={off || chip.blocked !== null} title={chip.blocked ?? undefined} onClick={() => pickChip(chip.id, chip.label)}>
            {chip.label}
          </button>
        ),
      )}
    </>
  );
  const secretBtn = (
    <button type="button" className="dock-btn dock-btn--main dock-btn--secret" aria-pressed={visibility === 'secret'} disabled={off || you.secretUsed} onClick={() => setDraft({ ...draft, visibility: visibility === 'secret' ? 'public' : 'secret' })}>
      <ToolIcon name="secret" />
      {bar.secretAction}
    </button>
  );
  // the phone: one button with the pressed type, the four + the extra chips in its list
  const kindMenu = (
    <div className="dock-kind" ref={menuBox} onKeyDown={closeMenuOnEscape}>
      <button ref={menuBtn} type="button" className="dock-btn dock-btn--main" aria-label={bar.kindOf(typeLabel)} aria-haspopup="menu" aria-expanded={menu} disabled={off} onClick={() => setMenu(!menu)}>
        <ToolIcon name={TYPE_ICON[kind]!} />
        {typeLabel}
        <span aria-hidden="true">▾</span>
      </button>
      {menu && (
        <div className="chat-menu" role="menu" aria-label={bar.group}>
          {bar.types.map((ty, i) => (
            <button key={ty.label} type="button" role="menuitem" className="chat-menu__item" onClick={() => pickType(i)}>
              <ToolIcon name={TYPE_ICON[i]!} />
              {ty.label}
            </button>
          ))}
          {extraChips}
        </div>
      )}
    </div>
  );

  return (
    <>
      <section className={['action-dock', compact && 'action-dock--compact', visibility === 'secret' && !off && 'action-dock--secret'].filter(Boolean).join(' ')} data-design="action-dock" aria-label={bar.dock}>
        {/* the warnings of the box (lock, Secret quota, night, Drowsy) float over the stage's foot, on the phone too (ISK-253: its chip row under the header is gone) */}
        <div className="dock-chips">
          <ActionChips room={room} seenBy={seenBy} draft={draft} quiet />
        </div>
        <div className="dock-inner">
          <div className="dock-actions">
            <button ref={skillBtn} type="button" className="dock-btn dock-btn--main" aria-haspopup="dialog" disabled={off} onClick={() => setSkillOpen(true)}>
              <ToolIcon name="skill" />
              {bar.skill}
            </button>
            {secretBtn}
            {compact ? (
              kindMenu
            ) : (
              <>
                <span className="dock-sep" />
                {typeBtns}
                {extraChips}
              </>
            )}
          </div>
          <form className="dock-form" onSubmit={submit} aria-label={t.action.form}>
            {/* GmStatus, the sent action (+ [แก้ไข]) and a problem: they float over the feed, so the dock keeps its height */}
            <div className="chat-bar__notes" ref={notes}>
              <GmStatus room={room} onRetry={onRetry} />
              {sent && !draft.editing && !lock && (
                <div className="chat-bar__sent">
                  <p>{t.action.sent(sentHow(sent, VISIBILITY_LABEL), sent.text)}</p>
                  <p className="muted">{room.mode === 'single' ? t.action.waitResult : t.action.waitOthers(t.submitted(room.submittedCount, room.members.filter((m) => m.role === 'player').length))}</p>
                  {room.status === 'collecting' && (
                    <Button onClick={() => setDraft({ text: sent.text, visibility: sent.visibility, rest: sent.rest, train: Boolean(sent.train), placeAction: null, editing: true })}>{t.action.edit}</Button>
                  )}
                </div>
              )}
              {problem && <p role="alert">{problem}</p>}
            </div>
            <div className="dock-field">
              <label htmlFor={textId} className="sr-only">
                {bar.input}
              </label>
              <textarea
                ref={input}
                id={textId}
                rows={1}
                className="dock-input"
                autoComplete="off"
                value={off ? '' : draft.text}
                disabled={off}
                placeholder={lock ? t.action.closed : waiting ? bar.waiting : compact ? t.chat.phone.placeholder : bar.placeholder}
                onKeyDown={(e) => {
                  // [Enter] sends like the one-line box did; [Shift+Enter] is a new line
                  if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing || sending) return;
                  e.preventDefault();
                  e.currentTarget.form?.requestSubmit();
                }}
                onChange={(e) => {
                  const next = limitPlayerText(e.target.value);
                  setCut(next.cut);
                  setDraft({ ...draft, text: next.text });
                }}
              />
              {/* ISK-012: "x/200" in the corner of the box; the phone has none (its box is one line, M1) */}
              {!compact && !off && <TextCount text={draft.text} cut={cut} />}
            </div>
            <Button className="dock-send" variant="primary" type="submit" aria-label={sent ? bar.resend : bar.sendLabel} disabled={off || draft.text === ''} loading={sending} loadingText={t.action.sending}>
              <ToolIcon name="send" />
              {bar.send}
            </Button>
          </form>
          {/* the warnings of the box (lock, Secret quota, night, Drowsy) as chips; the phone has them under its header (ISK-202) */}
          {!compact && (
            <div className="dock-foot">
              <p className="dock-hint">{bar.editHint}</p>
            </div>
          )}
        </div>
      </section>
      {/* outside the dock: a portal still bubbles React events */}
      <SkillDialog open={skillOpen} onClose={() => setSkillOpen(false)} returnTo={skillBtn} skills={skills ?? []} character={character} onUse={onUseSkill} />
    </>
  );
}
