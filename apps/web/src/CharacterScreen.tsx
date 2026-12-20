import {
  APPEARANCE_CATEGORIES,
  AVATAR_PRESETS,
  CHARACTER_NAME_MAX_LENGTH,
  characterFieldErrors,
  PERSONALITY_MAX_LENGTH,
  randomPersonality,
  type PersonalityChoices,
  type CharacterView,
  type LootView,
} from '@isekai/protocol';
import { Fragment, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { AvatarPanel, completeTraits, LooksPanel, missingLooks, looksSentence, NO_LOOKS, type Looks, type LooksOptions } from './AppearancePicker.tsx';
import { useFieldErrors } from './form-state.ts';
import { appearanceOptionsCall, characterCall, lootCall, personalityOptionsCall, type LooksField } from './game-api.ts';
import { LootIcon, LootStep, splitName, TRIGGER_LABEL as TRIGGER_WORD } from './LootStep.tsx';
import { useCompact } from './play/chat/useCompact.ts';
import { avatarArt } from './play/ring-art.ts';
import { StatusChip } from './play/SelfColumn.tsx';
import { ConfirmDialog } from './ui/ConfirmDialog.tsx';
import { FeedbackButton } from './ui/FeedbackDialog.tsx';
import { Button, Field, PageLayout, Panel, Skeleton, Stepper, VisibilityBadge, type Visibility } from './ui/index.ts';
import { personalityRollText as roll, reviewGearText } from './ui/strings.ts';
import './pregame.css';

const STEPS = ['ตัวตน', 'ของติดตัว', 'ตรวจทาน'] as const;
type Step = 0 | 1 | 2;

/** ISK-213: where a gallery design frame starts (replaces the empty first state; only the mock scenarios build one). */
export interface CharacterInitial {
  step: Step;
  looks: Looks;
  name: string;
  personality: string;
  /** The skill / item card already picked on step 2. */
  pick?: { skillId?: string; itemId?: string };
}

/** The typed fields; the looks (ISK-007) are picked in AppearancePicker. */
type TextField = 'name' | 'personality';
const fields: { field: TextField; label: string; sees: Visibility; hint: string; max: number; multiline: boolean }[] = [
  { field: 'name', label: 'ชื่อจริง', sees: 'secret', hint: 'เห็นคนเดียว จนเป็นพันธมิตรสนิท', max: CHARACTER_NAME_MAX_LENGTH, multiline: false },
  { field: 'personality', label: 'บุคลิก', sees: 'secret', hint: 'ไม่มีใครเห็น ใช้หาจุดแข็ง จุดอ่อน และของติดตัวในขั้นถัดไป', max: PERSONALITY_MAX_LENGTH, multiline: true },
];

/** Code points, the unit the server counts (Thai vowel and tone marks count as one each). */
function remaining(value: string, max: number): string {
  const left = max - [...value].length;
  return left >= 0 ? `เหลือ ${left} ตัวอักษร` : `เกิน ${-left} ตัวอักษร`;
}

type Identity = Record<TextField, string>;
const empty: Identity = { name: '', personality: '' };
const identityOf = (c: CharacterView): Identity => ({ name: c.name, personality: c.personality });
const looksOf = (c: CharacterView): Looks => {
  const { extra = '', ...traits } = c.appearanceTraits ?? {};
  return { avatarId: c.avatarId, traits, extra };
};
const sameLooks = (a: Looks, b: Looks) => a.avatarId === b.avatarId && a.extra.trim() === b.extra.trim() && APPEARANCE_CATEGORIES.every((c) => a.traits[c] === b.traits[c]);

/** ISK-007 (8): the unsaved avatar + chips + free text per game, in sessionStorage; a blocked storage only loses the draft. */
const draftKey = (gameId: string) => `charDraft:${gameId}`;
function readDraft(gameId: string | undefined): Looks | null {
  if (!gameId) return null;
  try {
    const raw = sessionStorage.getItem(draftKey(gameId));
    const draft = raw ? (JSON.parse(raw) as Partial<Looks>) : null;
    if (!draft || typeof draft !== 'object') return null;
    return { avatarId: typeof draft.avatarId === 'string' ? draft.avatarId : null, traits: typeof draft.traits === 'object' && draft.traits ? draft.traits : {}, extra: typeof draft.extra === 'string' ? draft.extra : '' };
  } catch {
    return null;
  }
}
function writeDraft(gameId: string | undefined, looks: Looks | null) {
  if (!gameId) return;
  try {
    if (looks) sessionStorage.setItem(draftKey(gameId), JSON.stringify(looks));
    else sessionStorage.removeItem(draftKey(gameId));
  } catch {
    // shortcut: a blocked storage means no draft across a reload, the form itself keeps working.
  }
}

/**
 * Character creation v2 (GEN-090, Screens and Flows v2 §3): three steps, ตัวตน → ของติดตัว → ตรวจทาน, with
 * the step bar saying where you are ("ขั้นที่ 2 / 3"). Every earlier step can be opened and changed again
 * until the game starts (C1). The origin is not a step: the server rolls it at the start and the origin
 * card shows it on the way into Play. Once the game has started nothing here can change, so the page asks
 * for the play room instead (C4). The player never sees Karma or the Reputation number, only words.
 */
export function CharacterScreen({
  apiBaseUrl,
  token,
  onBack,
  onSessionLost,
  onGameStarted,
  onConfirm = onBack,
  gameId,
  initial,
  lateJoin,
}: {
  apiBaseUrl: string;
  token: string;
  /** กลับห้องรอ; none = no lobby to go back to (ISK-016 late joiner). */
  onBack?: () => void;
  /** ยืนยันตัวละคร (default: back to the lobby). */
  onConfirm?: (() => void) | undefined;
  onSessionLost: () => void;
  /** The game has started: open the play room instead of this page. */
  onGameStarted?: () => void;
  /** Keys the looks draft (ISK-007); left out = no draft. */
  gameId?: string | undefined;
  /** ISK-213: the state the gallery's design frames open in (step, typed fields, looks, the pick); the app never sets it. */
  initial?: CharacterInitial;
  /** ISK-219: the late-join page: step 1 is a PageLayout with this h1 + subtitle and `box` (the time to prepare); steps 2-3 show `box` over the step bar. */
  lateJoin?: { title: string; subtitle?: string; box: ReactNode };
}) {
  /** undefined while loading; null when the player has no character yet. */
  const [character, setCharacter] = useState<CharacterView | null>();
  const [step, setStep] = useState<Step>(initial?.step ?? 0);
  const [values, setValues] = useState<Identity>(initial ? { name: initial.name, personality: initial.personality } : empty);
  const [draft] = useState(() => readDraft(gameId));
  const [looks, setLooks] = useState<Looks>(draft ?? initial?.looks ?? NO_LOOKS);
  const [options, setOptions] = useState<LooksOptions>({ kind: 'loading' });
  const [optionsTry, setOptionsTry] = useState(0);
  // ISK-191: the phrase library (once per mount), the last rolled text (kept only here) and a roll waiting for an answer.
  const [library, setLibrary] = useState<{ kind: 'loading' } | { kind: 'error' } | { kind: 'ok'; categories: PersonalityChoices }>({ kind: 'loading' });
  const [lastRolled, setLastRolled] = useState<string | null>(null);
  const [pendingRoll, setPendingRoll] = useState<string | null>(null);
  const [looksErrors, setLooksErrors] = useState<Partial<Record<LooksField, string>>>({});
  const [missing, setMissing] = useState<string>();
  const [loot, setLoot] = useState<LootView>();
  const [formError, setFormError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const compact = useCompact();
  const errors = useFieldErrors<TextField>(characterFieldErrors(values));
  const labels = options.kind === 'ok' ? options.labels : undefined;

  const started = character ? !character.editable : false;
  // ISK-216: [ยืนยันและเข้าสู่โลก] calls onConfirm once; the ref also holds when two presses land before the page redraws.
  const [confirmed, setConfirmed] = useState(false);
  const confirmedOnce = useRef(false);
  function confirm() {
    if (confirmedOnce.current) return;
    confirmedOnce.current = true;
    setConfirmed(true);
    onConfirm?.();
  }

  useEffect(() => {
    let cancelled = false;
    void characterCall(apiBaseUrl, token, 'GET').then((result) => {
      if (cancelled) return;
      if (result.kind === 'session_lost') return onSessionLost();
      if (result.kind !== 'ok') return setFormError(result.kind === 'error' ? result.message : 'โหลดตัวละครไม่ได้');
      setCharacter(result.character);
      if (result.character) {
        setValues(identityOf(result.character));
        // An unsaved draft wins over what was saved; a character made before ISK-006 has no looks to fill in.
        if (!draft && result.character.avatarId) setLooks(looksOf(result.character));
        // With an identity already saved, the page opens on the step that still needs a choice.
        setStep(initial?.step ?? 1);
      }
    });
    return () => {
      cancelled = true;
    };
    // Loaded once per token.
  }, [apiBaseUrl, token]);

  // ISK-213: a frame that opens on the review step has not passed the loot step, so it reads the kept set itself.
  useEffect(() => {
    if (initial?.step !== 2) return;
    let cancelled = false;
    void lootCall(apiBaseUrl, token, { kind: 'get' }).then((result) => {
      if (!cancelled && result.kind === 'ok') setLoot(result.loot);
    });
    return () => {
      cancelled = true;
    };
  }, [apiBaseUrl, token]);

  useEffect(() => {
    let cancelled = false;
    setOptions({ kind: 'loading' });
    void appearanceOptionsCall(apiBaseUrl).then((result) => {
      if (!cancelled) setOptions(result.kind === 'ok' ? { kind: 'ok', labels: result.labels } : result);
    });
    return () => {
      cancelled = true;
    };
  }, [apiBaseUrl, optionsTry]);

  useEffect(() => {
    let cancelled = false;
    void personalityOptionsCall(apiBaseUrl).then((result) => {
      if (!cancelled) setLibrary(result.kind === 'ok' ? { kind: 'ok', categories: result.categories } : { kind: 'error' });
    });
    return () => {
      cancelled = true;
    };
  }, [apiBaseUrl]);

  function putPersonality(text: string) {
    setValues((v) => ({ ...v, personality: text }));
    setLastRolled(text);
    errors.edited('personality');
  }

  /** Empty or still the last roll: fill at once; typed or edited text (or one saved before a reload): ask first. */
  function rollPersonality() {
    if (library.kind !== 'ok') return;
    const text = randomPersonality(library.categories);
    if (values.personality.trim() === '' || values.personality === lastRolled) putPersonality(text);
    else setPendingRoll(text);
  }

  function changeLooks(next: Looks, field: LooksField) {
    setLooks(next);
    // A new avatar rewrites every chip, so every message about them goes.
    setLooksErrors(({ [field]: _gone, ...rest }) => (field === 'avatar' ? {} : rest));
    setMissing(undefined);
    writeDraft(gameId, next);
  }

  useEffect(() => {
    if (started) onGameStarted?.();
  }, [started]);

  async function saveIdentity(event: FormEvent) {
    event.preventDefault();
    setFormError(undefined);
    if (errors.invalid) return errors.touchAll();
    if (busy) return;
    const notChosen = missingLooks(looks, labels);
    if (notChosen.length > 0) return setMissing(`ยังไม่เลือก${notChosen.join(', ')}`);
    // Nothing changed: go on without asking the server (an edit of the personality would clear the loot).
    const before = character ? identityOf(character) : null;
    if (before && character && fields.every(({ field }) => before[field] === values[field]) && sameLooks(looksOf(character), looks)) return setStep(1);

    setBusy(true);
    const body = { ...values, avatarId: looks.avatarId!, appearanceTraits: completeTraits(looks, labels)! };
    const result = await characterCall(apiBaseUrl, token, character ? 'PUT' : 'POST', body);
    setBusy(false);
    if (result.kind === 'session_lost') return onSessionLost();
    if (result.kind === 'invalid') return errors.setServer(result.fields);
    if (result.kind === 'looks') return setLooksErrors({ [result.field]: result.message });
    if (result.kind === 'error') return setFormError(result.message);
    writeDraft(gameId, null);
    setCharacter(result.character);
    // The loot step loads again: a changed personality clears what was kept (Q-081).
    setLoot(undefined);
    if (result.character?.editable) setStep(1);
  }

  const back = onBack && (
    <Button className="pregame__back" onClick={onBack}>
      กลับห้องรอ
    </Button>
  );

  if (character === undefined) {
    return (
      <div className="pregame">
        <section aria-label="สร้างตัวละคร">
          {back}
          {formError ? <p role="alert">โหลดตัวละครไม่ได้: {formError}</p> : <Skeleton lines={4} label="กำลังโหลดตัวละคร…" />}
        </section>
      </div>
    );
  }

  if (character && started) {
    return (
      <div className="pregame">
        <Panel title="สร้างตัวละคร" className="pregame__panel">
          <h2 className="pregame__title">{character.name}</h2>
          <p role="status">เกมเริ่มแล้ว แก้ตัวละครไม่ได้ ตัวละครและของติดตัวของคุณอยู่ในหน้าเล่น</p>
          <div className="pregame__actions">
            <Button variant="primary" onClick={() => onGameStarted?.()}>
              ไปหน้าเล่น
            </Button>
          </div>
        </Panel>
      </div>
    );
  }

  const canOpen = (index: number) => index === 0 || (character !== null && (index === 1 || Boolean(loot?.chosen)));
  const chosen = loot?.chosen ?? null;

  const preset = AVATAR_PRESETS.find((p) => p.id === looks.avatarId);
  const pickedAvatar = preset && { alt: preset.alt, art: avatarArt(preset.id) };

  // ISK-215 (UI-E6): step 2 is one column under the step bar, with its own [ย้อนกลับ] / [ถัดไป: ตรวจทาน] row (the next button also saves the pick).
  if (step === 1) {
    return (
      <div className="pregame loot-page" data-design="page">
        <FeedbackButton apiBaseUrl={apiBaseUrl} token={token} page="loot" />
        <div className="loot-page__main" data-design="loot-main">
          {lateJoin?.box}
          <Stepper label="ขั้นตอนสร้างตัวละคร" steps={STEPS} current={step} canOpen={canOpen} onOpen={(index) => setStep(index as Step)} numbered />
          <LootStep apiBaseUrl={apiBaseUrl} token={token} onSessionLost={onSessionLost} onLoot={setLoot} onBack={() => setStep(0)} onNext={() => setStep(2)} {...(initial?.pick ? { initialPick: initial.pick } : {})} />
          <p className="pregame__note">แก้บุคลิกในขั้นตัวตน = ล้างของติดตัวที่เลือกไว้</p>
          {back}
        </div>
      </div>
    );
  }

  // ISK-216 (UI-E7): step 3 is the character card on the left and, on the right, the heading and three panels (ตัวตน, ของติดตัว, ค่าเริ่มต้น) with the way out.
  // Nothing is sent here: the character was saved by steps 1-2 and stays editable until the game starts (Q-081); karma shows as its word only (Q-091).
  if (step === 2 && character) {
    const art = avatarArt(character.avatarId ?? '');
    const kept = chosen && { ...chosen, itemName: chosen.item ? splitName(chosen.item.name).title : '', skillRank: chosen.skill.rank };
    const bar = (label: string, now: number, max: number, tone: 'hp' | 'stamina') => (
      <div className="review-bar">
        <div className="review-bar__top">
          <span className="review-bar__label">{label}</span>
          <span className="review-bar__value">{`${now}/${max}`}</span>
        </div>
        <span className="review-bar__track" aria-hidden="true">
          <i className={`review-bar__fill review-bar__fill--${tone}`} style={{ width: `${max > 0 ? Math.min(100, Math.max(0, (now / max) * 100)) : 0}%` }} />
        </span>
      </div>
    );
    return (
      <div className="pregame loot-page review-page" data-design="page">
        <FeedbackButton apiBaseUrl={apiBaseUrl} token={token} page="character" />
        <div className="loot-page__main">
          {lateJoin?.box}
          <Stepper label="ขั้นตอนสร้างตัวละคร" steps={STEPS} current={step} canOpen={canOpen} onOpen={(index) => setStep(index as Step)} numbered />
          <section className="review-grid" aria-label="ตัวละครของคุณ">
            <aside className="review-card" data-design="review-card" aria-label="การ์ดตัวละคร">
              {art ? <img className="review-card__art" src={art.src} srcSet={art.srcSet} alt={AVATAR_PRESETS.find((p) => p.id === character.avatarId)?.alt ?? ''} width={332} height={420} /> : <div className="review-card__art review-card__art--blank" />}
              <div className="review-card__name">{character.name}</div>
            </aside>
            <div className="review-main" data-design="review-main">
              <h1 className="loot__title">ตรวจทานก่อนเข้าโลก</h1>
              <section className="review-panel" aria-label="ตัวตน">
                <h2 className="review-panel__title">ตัวตน</h2>
                <p className="review-panel__text">{character.personality}</p>
                <button type="button" className="review-edit" onClick={() => setStep(0)}>
                  แก้ไข
                </button>
              </section>
              <section className="review-panel" aria-label="ของติดตัว">
                <h2 className="review-panel__title">ของติดตัว</h2>
                {kept ? (
                  <div className="review-gear">
                    <LootIcon option={kept.skill ?? kept.item} named size={64} />
                    <div className="review-gear__body">
                      {kept.item && <strong className="review-gear__name">{kept.itemName}</strong>}
                      {kept.skill && <div className="review-gear__meta">{reviewGearText.skillPicked(kept.skill.name, kept.skill.triggerType ? (TRIGGER_WORD[kept.skill.triggerType] ?? kept.skill.triggerType) : null, kept.skillRank)}</div>}
                      {kept.item?.description && <p className="review-gear__text">{kept.item.description}</p>}
                    </div>
                  </div>
                ) : (
                  <p className="review-panel__text">ยังไม่ได้เลือกของติดตัว</p>
                )}
              </section>
              <section className="review-panel" aria-label="ค่าเริ่มต้น">
                <h2 className="review-panel__title">ค่าเริ่มต้น</h2>
                <div className="review-bars">
                  {bar('HP', character.hp.current, character.hp.max, 'hp')}
                  {bar('Stamina', character.stamina.current, character.stamina.max, 'stamina')}
                  <div className="review-bar">
                    <div className="review-bar__top">
                      <span className="review-bar__label">กรรม</span>
                      <span className="review-bar__value">{character.conduct}</span>
                    </div>
                  </div>
                </div>
                {character.statuses.length > 0 && (
                  <ul aria-label="สถานะ" className="play-chips review-status">
                    {character.statuses.map((s) => (
                      <StatusChip key={s.label} status={s} />
                    ))}
                  </ul>
                )}
              </section>
              <div className="review-go">
                <p className="review-go__note">
                  <span aria-hidden="true">🔒</span> ยังกลับมาแก้ได้ทุกขั้นจนกว่าเกมจะเริ่ม
                </p>
                <Button className="review-go__back" onClick={() => setStep(1)}>
                  ย้อนกลับ
                </Button>
                <Button variant="ornate" className="review-go__confirm" disabled={confirmed} onClick={confirm}>
                  ยืนยันและเข้าสู่โลก
                </Button>
              </div>
            </div>
          </section>
          {back}
        </div>
      </div>
    );
  }

  // ISK-214 (UI-E5): step 1 is the board's two columns under the step bar: the form (heading, ตัวตน, เลือกหน้าตา, ลักษณะ) and the preview card.
  const sentence = looksSentence(looks, labels);
  const notChosen = missingLooks(looks, labels);
  const looksBlocked = !errors.invalid && notChosen.length > 0;
  const name = values.name.trim();
  const stepper = <Stepper label="ขั้นตอนสร้างตัวละคร" steps={STEPS} current={step} canOpen={canOpen} onOpen={(index) => setStep(index as Step)} numbered />;
  // ISK-219: in the late-join page the page title is the h1 (PageLayout), so this heading steps down to h2.
  const Heading = lateJoin ? 'h2' : 'h1';
  const parts = (
    <>
            <Heading className="loot__title">เจ้าคือใครในโลกนี้</Heading>
            <section className="panel char-card" aria-label="ตัวตน">
              <h2 className="char-card__title">ตัวตน</h2>
              {fields.map(({ field, label, sees, hint, max, multiline }) => (
                <Fragment key={field}>
                  {field === 'personality' && (
                    <div className="pregame__roll">
                      <Button disabled={library.kind !== 'ok'} disabledReason={library.kind === 'error' ? roll.failed : roll.loading} onClick={rollPersonality}>
                        {roll.button}
                      </Button>
                    </div>
                  )}
                  <Field
                    id={`character-${field}`}
                    label={label}
                    error={errors.errorOf(field)}
                    hint={
                      <>
                        <VisibilityBadge visibility={sees} /> {hint}
                      </>
                    }
                    note={remaining(values[field], max)}
                  >
                    {(control) => {
                      const common = {
                        ...control,
                        name: field,
                        value: values[field],
                        onBlur: () => errors.touch(field),
                        onChange: (e: { target: { value: string } }) => {
                          setValues((v) => ({ ...v, [field]: e.target.value }));
                          errors.edited(field);
                        },
                      };
                      return multiline ? <textarea {...common} rows={4} /> : <input {...common} autoComplete="off" />;
                    }}
                  </Field>
                </Fragment>
              ))}
              {pendingRoll !== null && (
                <ConfirmDialog
                  title={roll.askTitle}
                  confirmLabel={roll.replace}
                  cancelLabel={roll.keep}
                  onConfirm={() => {
                    putPersonality(pendingRoll);
                    setPendingRoll(null);
                  }}
                  onCancel={() => setPendingRoll(null)}
                >
                  {roll.askBody}
                </ConfirmDialog>
              )}
              {character && <p className="pregame__note">แก้บุคลิกแล้วของติดตัวที่เลือกไว้จะถูกล้าง ต้องให้ AI วิเคราะห์บุคลิกใหม่</p>}
            </section>
            <AvatarPanel looks={looks} error={looksErrors.avatar} missing={missing} onChange={changeLooks} />
            <LooksPanel looks={looks} options={options} errors={looksErrors} compact={compact} onChange={changeLooks} onRetry={() => setOptionsTry((n) => n + 1)} />
            {formError && (
              <p className="field-error pregame__form-error" role="alert">
                {formError}
              </p>
            )}
    </>
  );
  const asideFrame = (
            <div className="char-aside__frame">
              <div role="group" aria-label="ตัวอย่างลักษณะภายนอก" className="char-aside__preview">
                {pickedAvatar ? (
                  <img className="char-aside__art" src={pickedAvatar.art?.src} srcSet={pickedAvatar.art?.srcSet} alt={pickedAvatar.alt} width={300} height={330} />
                ) : (
                  <div className="char-aside__art char-aside__art--blank">ยังไม่ได้เลือกหน้าตา</div>
                )}
                <h2 className={name ? 'char-aside__name' : 'char-aside__name char-aside__name--blank'}>{name || 'ยังไม่ได้ตั้งชื่อ'}</h2>
                <p className="char-aside__text" data-testid="char-description">
                  {sentence ?? 'เลือกรูปและชิปให้ครบทุกหมวด แล้วประโยคที่คนอื่นเห็นจะขึ้นที่นี่'}
                </p>
              </div>
              <div className="char-aside__divider" aria-hidden="true" />
              <div className="char-aside__go">
              <Button
                type="submit"
                variant="primary"
                className="char-aside__next"
                disabled={errors.invalid}
                loading={busy}
                loadingText="กำลังบันทึก…"
                disabledReason="ใส่ชื่อจริงและบุคลิกให้ครบก่อน"
                {...(looksBlocked && { 'aria-disabled': true, 'aria-describedby': 'char-next-why' })}
              >
                ถัดไป: ของติดตัว
              </Button>
              {looksBlocked && (
                <small id="char-next-why" className="btn-reason">
                  เลือกลักษณะให้ครบก่อน
                </small>
              )}
              </div>
            </div>
  );
  return (
    <div className="pregame loot-page char-page" data-design="page">
      <FeedbackButton apiBaseUrl={apiBaseUrl} token={token} page="character" />
      <div className="loot-page__main" data-design="char-main">
        <form aria-label="สร้างตัวละคร" className={lateJoin ? 'char-form char-form--late' : 'char-form'} onSubmit={saveIdentity} noValidate>
          {lateJoin ? (
            // ISK-219: PageLayout (h1, the game's name, the step bar on top); the aside is the time box over the preview card (a phone: the box opens the main column, the card is only [ถัดไป])
            <PageLayout
              className="late-page"
              title={lateJoin.title}
              {...(lateJoin.subtitle ? { subtitle: lateJoin.subtitle } : {})}
              top={stepper}
              aside={
                <>
                  {!compact && lateJoin.box}
                  <div className="char-aside" role="group" aria-label="สรุปตัวละคร" data-design="char-aside">
                    {asideFrame}
                  </div>
                </>
              }
            >
              {compact && lateJoin.box}
              {parts}
            </PageLayout>
          ) : (
            <>
              <div className="char-form__main">
                {stepper}
                {parts}
              </div>
              <aside className="char-aside" aria-label="สรุปตัวละคร" data-design="char-aside">
                {asideFrame}
              </aside>
            </>
          )}
        </form>
        {back}
      </div>
    </div>
  );
}
