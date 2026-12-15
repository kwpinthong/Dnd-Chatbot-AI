import {
  APPEARANCE_CATEGORIES,
  APPEARANCE_CHIP_CATEGORIES,
  AVATAR_PRESETS,
  CHARACTER_NAME_MAX_LENGTH,
  characterFieldErrors,
  PERSONALITY_MAX_LENGTH,
  randomPersonality,
  type PersonalityChoices,
  type CharacterView,
  type LootView,
} from '@isekai/protocol';
import { Fragment, useEffect, useState, type FormEvent } from 'react';
import { AvatarPanel, CATEGORY_WORD, completeTraits, LooksPanel, missingLooks, looksSentence, NO_LOOKS, type Looks, type LooksOptions } from './AppearancePicker.tsx';
import { useFieldErrors } from './form-state.ts';
import { appearanceOptionsCall, characterCall, lootCall, personalityOptionsCall, type LooksField } from './game-api.ts';
import { LootIcon, LootStep, lootSummary } from './LootStep.tsx';
import { Avatar } from './play/chat/Bubbles.tsx';
import { useCompact } from './play/chat/useCompact.ts';
import { avatarArt } from './play/ring-art.ts';
import { StatusChip } from './play/SelfColumn.tsx';
import { ConfirmDialog } from './ui/ConfirmDialog.tsx';
import { FeedbackButton } from './ui/FeedbackDialog.tsx';
import { Banner, Button, Field, Panel, Skeleton, Stepper, VisibilityBadge, type Visibility } from './ui/index.ts';
import { personalityRollText as roll } from './ui/strings.ts';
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
  /** The chip the player picked in each category, in words. */
  const chipLabels = APPEARANCE_CHIP_CATEGORIES.map((c) => [CATEGORY_WORD[c], labels?.[c].find((o) => o.id === looks.traits[c])?.label ?? '-'] as const);

  // ISK-215 (UI-E6): step 2 is one column under the step bar, with its own [ย้อนกลับ] / [ถัดไป: ตรวจทาน] row (the next button also saves the pick).
  if (step === 1) {
    return (
      <div className="pregame loot-page" data-design="page">
        <FeedbackButton apiBaseUrl={apiBaseUrl} token={token} page="loot" />
        <div className="loot-page__main" data-design="loot-main">
          <Stepper label="ขั้นตอนสร้างตัวละคร" steps={STEPS} current={step} canOpen={canOpen} onOpen={(index) => setStep(index as Step)} numbered />
          <LootStep apiBaseUrl={apiBaseUrl} token={token} onSessionLost={onSessionLost} onLoot={setLoot} onBack={() => setStep(0)} onNext={() => setStep(2)} {...(initial?.pick ? { initialPick: initial.pick } : {})} />
          <p className="pregame__note">แก้บุคลิกในขั้นตัวตน = ล้างของติดตัวที่เลือกไว้</p>
          {back}
        </div>
      </div>
    );
  }

  // ISK-214 (UI-E5): step 1 is the board's two columns under the step bar: the form (heading, ตัวตน, เลือกหน้าตา, ลักษณะ) and the preview card.
  if (step === 0) {
    const sentence = looksSentence(looks, labels);
    const notChosen = missingLooks(looks, labels);
    const looksBlocked = !errors.invalid && notChosen.length > 0;
    const name = values.name.trim();
    return (
      <div className="pregame loot-page char-page" data-design="page">
        <FeedbackButton apiBaseUrl={apiBaseUrl} token={token} page="character" />
        <div className="loot-page__main" data-design="char-main">
          <form aria-label="สร้างตัวละคร" className="char-form" onSubmit={saveIdentity} noValidate>
            <div className="char-form__main">
              <Stepper label="ขั้นตอนสร้างตัวละคร" steps={STEPS} current={step} canOpen={canOpen} onOpen={(index) => setStep(index as Step)} numbered />
              <h1 className="loot__title">เจ้าคือใครในโลกนี้</h1>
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
            </div>
            <aside className="char-aside" aria-label="สรุปตัวละคร" data-design="char-aside">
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
            </aside>
          </form>
          {back}
        </div>
      </div>
    );
  }

  return (
    <div className="pregame pregame--wide">
      <FeedbackButton apiBaseUrl={apiBaseUrl} token={token} page="character" />
      <div className="wizard__head">
        {back}
        <h2 className="pregame__title">สร้างตัวละคร</h2>
      </div>
      <Stepper label="ขั้นตอนสร้างตัวละคร" steps={STEPS} current={step} canOpen={canOpen} onOpen={(index) => setStep(index as Step)} />

      <div className={step === 2 ? 'wizard wizard--review' : 'wizard'}>
        <div className="wizard__main">
          {step === 2 && character && (
            <Panel title="ตัวละครของคุณ" variant="framed" className="pregame__panel review">
              <Banner level={3}>ตรวจทานก่อนเข้าโลก</Banner>
              <div className="review__who">
                <Avatar name={character.name} avatarId={character.avatarId} own size="lg" />
                <h3 className="review__name display">{character.name}</h3>
              </div>
              <dl className="review__list">
                <dt>
                  ลักษณะภายนอก <VisibilityBadge visibility="public" />
                </dt>
                <dd>{character.appearance}</dd>
                <dt>
                  บุคลิก <VisibilityBadge visibility="secret" />
                </dt>
                <dd>{character.personality}</dd>
              </dl>
              <ul aria-label="ลักษณะที่เลือก" className="review__chips">
                {chipLabels.map(([term, label]) => (
                  <li key={term}>
                    <small>{term}</small> {label}
                  </li>
                ))}
              </ul>
              <ul aria-label="ค่าเริ่มต้น" className="review__stats">
                <li>
                  HP {character.hp.current}/{character.hp.max}
                </li>
                <li>
                  Stamina {character.stamina.current}/{character.stamina.max}
                </li>
                <li>ฉายา: {character.socialTitle}</li>
                <li>ความประพฤติ: {character.conduct}</li>
              </ul>
              {character.statuses.length > 0 ? (
                <ul aria-label="สถานะ" className="review__stats play-chips">
                  {character.statuses.map((s) => (
                    <StatusChip key={s.label} status={s} />
                  ))}
                </ul>
              ) : null}
              {chosen && (
                <ul aria-label="ของติดตัวที่จะใช้" className="loot__kept">
                  <li>จุดแข็ง: {chosen.strength.label}</li>
                  <li>จุดอ่อน: {chosen.weakness.label}</li>
                  <li>
                    ความสามารถ: <LootIcon option={chosen.skill} named />
                    {lootSummary(chosen.skill)} — {chosen.skill.description}
                  </li>
                  <li>
                    ของติดตัว: <LootIcon option={chosen.item} named />
                    {lootSummary(chosen.item)} — {chosen.item.description}
                  </li>
                </ul>
              )}
              <p className="pregame__note">จุดเกิดของคุณจะสุ่มตอนเกมเริ่ม จาก 15 แบบ (บางแบบหายาก) แล้วแสดงเป็นการ์ดตอนเข้าหน้าเล่น</p>
              <p className="pregame__note">ยังกลับมาแก้ได้ทุกขั้นจนกว่าเกมจะเริ่ม</p>
              <div className="pregame__actions pregame__actions--split">
                <Button onClick={() => setStep(1)}>ย้อนกลับ</Button>
                <Button variant="primary" onClick={onConfirm}>
                  ยืนยันตัวละคร
                </Button>
              </div>
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}
