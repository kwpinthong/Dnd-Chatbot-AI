
import {
  APPEARANCE_CATEGORIES,
  APPEARANCE_CHIP_CATEGORIES,
  APPEARANCE_EXTRA_MAX_LENGTH,
  AVATAR_PRESETS,
  composeAppearance,
  type AppearanceCategory,
  type AppearanceLabels,
  type AppearanceTraits,
} from '@isekai/protocol';
import { useState, type KeyboardEvent } from 'react';
import type { LooksField } from './game-api.ts';
import { avatarArt } from './play/ring-art.ts';
import { BottomSheet, Button, ErrorState, Field, Skeleton, VisibilityBadge } from './ui/index.ts';

/** ISK-007: what the player has picked so far (nothing yet = null / missing key). */
export interface Looks {
  avatarId: string | null;
  traits: Partial<Record<AppearanceCategory, string | undefined>>;
  extra: string;
}
export const NO_LOOKS: Looks = { avatarId: null, traits: {}, extra: '' };

/** The chip list of GET /api/appearance-options as the page holds it. */
export type LooksOptions = { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ok'; labels: AppearanceLabels };

export const CATEGORY_WORD: Record<AppearanceCategory, string> = { sex: 'เพศ', age: 'อายุ', hairColor: 'สีผม', hairStyle: 'ทรงผม', eyes: 'ดวงตา', build: 'รูปร่าง', outfit: 'ชุด', feature: 'จุดเด่น' };
const AVATAR_WORD = 'รูป avatar';

/** Picking an avatar puts its default chip in every chip category (over what was there); sex, age and the free text stay (the avatar says nothing of them). */
export function withAvatar(looks: Looks, avatarId: string): Looks {
  const preset = AVATAR_PRESETS.find((p) => p.id === avatarId);
  if (!preset) return looks;
  const { sex, age } = looks.traits;
  return { ...looks, avatarId, traits: { ...(sex ? { sex } : {}), ...(age ? { age } : {}), ...Object.fromEntries(APPEARANCE_CHIP_CATEGORIES.map((c) => [c, preset[c]])) } };
}

const pick = <T,>(list: readonly T[], random: () => number): T => list[Math.floor(random() * list.length)]!;

/** [สุ่ม]: any avatar and any offered chip per category (sex and age too); the free text stays. */
export function randomLooks(looks: Looks, labels: AppearanceLabels, random: () => number = Math.random): Looks {
  return {
    ...looks,
    avatarId: pick(AVATAR_PRESETS, random).id,
    traits: Object.fromEntries(APPEARANCE_CATEGORIES.map((c) => [c, pick(labels[c], random).id])),
  };
}

/** The words of every part not chosen yet; a chip that is not offered (any more) counts as not chosen once the list is in. Sex and age are optional (old characters have none). */
export function missingLooks(looks: Looks, labels: AppearanceLabels | undefined): string[] {
  const missing = looks.avatarId && AVATAR_PRESETS.some((p) => p.id === looks.avatarId) ? [] : [AVATAR_WORD];
  for (const c of APPEARANCE_CHIP_CATEGORIES) {
    const id = looks.traits[c];
    if (!id || (labels && !labels[c].some((o) => o.id === id))) missing.push(CATEGORY_WORD[c]);
  }
  return missing;
}

/** Every chip picked (and offered): the traits the server takes (sex and age only when picked and offered); otherwise null. */
export function completeTraits(looks: Looks, labels: AppearanceLabels | undefined): AppearanceTraits | null {
  if (missingLooks(looks, labels).some((w) => w !== AVATAR_WORD)) return null;
  const extra = looks.extra.trim();
  const traits = { ...(looks.traits as Record<AppearanceCategory, string>) };
  for (const c of ['sex', 'age'] as const) {
    const id = traits[c];
    if (id !== undefined && (!id || (labels && !labels[c].some((o) => o.id === id)))) delete (traits as Partial<typeof traits>)[c];
  }
  return { ...traits, ...(extra ? { extra } : {}) };
}

/** The sentence the server will store for these looks (composeAppearance), or null while a chip is missing / the list loads. */
export function looksSentence(looks: Looks, labels: AppearanceLabels | undefined): string | null {
  const traits = completeTraits(looks, labels);
  return labels && traits ? composeAppearance(traits, labels) : null;
}

/** The chip words of the parts still to pick ("จุดเด่น", "สีผม"), for the live line under the chips. */
export function missingChipWords(looks: Looks, labels: AppearanceLabels | undefined): string[] {
  return missingLooks(looks, labels).filter((w) => w !== AVATAR_WORD);
}

/** Code points, the unit the server counts. */
const clip = (value: string) => [...value].slice(0, APPEARANCE_EXTRA_MAX_LENGTH).join('');

/** Arrow keys move between the buttons of one group (Tab still goes through each; Enter / Space press the native button). */
function moveFocus(event: KeyboardEvent<HTMLElement>) {
  const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0;
  if (step === 0) return;
  const buttons = [...event.currentTarget.querySelectorAll('button')];
  const at = buttons.indexOf(event.target as HTMLButtonElement);
  if (at < 0) return;
  event.preventDefault();
  const next = buttons[(at + step + buttons.length) % buttons.length]!;
  next.focus();
  if (next.getAttribute('role') === 'radio') next.click(); // radios choose as they take focus
}

type Change = (next: Looks, field: LooksField) => void;
const errorLine = (message: string | undefined) =>
  message ? (
    <p className="field-error looks__error" role="alert">
      {message}
    </p>
  ) : null;

/** UI-E5 panel 'เลือกหน้าตา': the 12 preset pictures as round radios (the chosen one has the highlight ring). */
export function AvatarPanel({ looks, error, missing, onChange }: { looks: Looks; error?: string | undefined; missing?: string | undefined; onChange: Change }) {
  return (
    <section className="panel char-card" aria-label="เลือกหน้าตา" data-design="char-avatars">
      <h2 className="char-card__title">เลือกหน้าตา</h2>
      <div role="radiogroup" aria-label="รูปตัวละคร" className="looks__group looks__group--avatars" onKeyDown={moveFocus}>
        <div className="looks__avatars">
          {AVATAR_PRESETS.map((p) => {
            const art = avatarArt(p.id);
            return (
              <button key={p.id} type="button" role="radio" className="looks__avatar" aria-checked={looks.avatarId === p.id} onClick={() => onChange(withAvatar(looks, p.id), 'avatar')}>
                <img src={art?.src} srcSet={art?.srcSet} alt={p.alt} width={92} height={92} />
              </button>
            );
          })}
        </div>
        {errorLine(error)}
        {missing && (
          <p className="field-error looks__error" role="alert">
            {missing}
          </p>
        )}
      </div>
    </section>
  );
}

/** One row per category: its word, then the chips (one pressed). Used in the panel (desktop) and in the phone's sheet. */
function LookRows({ looks, labels, errors, onChange }: { looks: Looks; labels: AppearanceLabels; errors: Partial<Record<LooksField, string>>; onChange: Change }) {
  return (
    <>
      {APPEARANCE_CATEGORIES.map((c) => (
        <div key={c} role="group" aria-label={CATEGORY_WORD[c]} className="looks__row" onKeyDown={moveFocus}>
          <span className="looks__label" aria-hidden="true">
            {CATEGORY_WORD[c]}
          </span>
          <div className="looks__rowbody">
            <div className="looks__chips">
              {labels[c].map((o) => (
                <button key={o.id} type="button" className="looks__chip" aria-pressed={looks.traits[c] === o.id} onClick={() => onChange({ ...looks, traits: { ...looks.traits, [c]: o.id } }, c)}>
                  {o.label}
                </button>
              ))}
            </div>
            {errorLine(errors[c])}
          </div>
        </div>
      ))}
    </>
  );
}

const DiceIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 2l9 5v10l-9 5-9-5V7z M12 2v20 M3 7l9 5 9-5" />
  </svg>
);
const CrossIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);

/**
 * UI-E5 panel 'ลักษณะ': [สุ่ม] at the right, one chip row per category (sex, age, hair colour, hair style, eyes, build,
 * outfit, feature), the free text with its counter, and the live line of what is still to pick. On a phone (M1) the
 * panel holds the picked chips as a summary and [แก้ลักษณะ] opens the rows in a sheet.
 */
export function LooksPanel({
  looks,
  options,
  errors,
  compact,
  onChange,
  onRetry,
}: {
  looks: Looks;
  options: LooksOptions;
  errors: Partial<Record<LooksField, string>>;
  compact: boolean;
  onChange: Change;
  onRetry: () => void;
}) {
  const labels = options.kind === 'ok' ? options.labels : undefined;
  const [sheet, setSheet] = useState(false);
  const still = missingChipWords(looks, labels);
  const picked = labels ? APPEARANCE_CATEGORIES.flatMap((c) => labels[c].filter((o) => o.id === looks.traits[c]).map((o) => ({ c, label: o.label }))) : [];
  // The server's 400 for a chip: shown in the card too, since a closed sheet has no row to hold it.
  const chipErrors = compact ? APPEARANCE_CATEGORIES.filter((c) => errors[c]) : [];

  return (
    <section className="panel char-card char-looks" aria-label="ลักษณะ" data-design="char-looks">
      <div className="char-card__head">
        <h2 className="char-card__title">ลักษณะ</h2>
        <VisibilityBadge visibility="public" />
        <Button className="looks__roll" disabled={!labels} disabledReason="รอตัวเลือกหน้าตาโหลดก่อน" onClick={() => labels && onChange(randomLooks(looks, labels), 'avatar')}>
          <DiceIcon />
          สุ่ม
        </Button>
      </div>

      {options.kind === 'loading' && <Skeleton lines={3} label="กำลังโหลดตัวเลือกหน้าตา…" />}
      {options.kind === 'error' && (
        <>
          <ErrorState message={`โหลดตัวเลือกหน้าตาไม่ได้: ${options.message}`} />
          <Button onClick={onRetry}>ลองใหม่</Button>
        </>
      )}
      {labels && !compact && <LookRows looks={looks} labels={labels} errors={errors} onChange={onChange} />}
      {labels && compact && (
        <div className="looks__summary">
          <ul aria-label="ลักษณะที่เลือกไว้" className="looks__picked">
            {picked.map(({ c, label }) => (
              <li key={c} className="looks__tag">
                {label}
              </li>
            ))}
          </ul>
          {chipErrors.map((c) => (
            <div key={c}>{errorLine(`${CATEGORY_WORD[c]}: ${errors[c]}`)}</div>
          ))}
          <Button className="looks__edit" onClick={() => setSheet(true)}>
            แก้ลักษณะ
          </Button>
          <BottomSheet open={sheet} onClose={() => setSheet(false)} label="แก้ลักษณะ">
            <div className="pregame looks-sheet">
              <LookRows looks={looks} labels={labels} errors={errors} onChange={onChange} />
            </div>
          </BottomSheet>
        </div>
      )}

      <Field id="character-extra" label="รายละเอียดเพิ่มเติม" hint="ไม่บังคับ เช่น ถือย่ามผ้า" note={`${[...looks.extra].length}/${APPEARANCE_EXTRA_MAX_LENGTH}`} error={errors.extra}>
        {(control) => <input {...control} name="extra" autoComplete="off" value={looks.extra} onChange={(e) => onChange({ ...looks, extra: clip(e.target.value) }, 'extra')} />}
      </Field>
      {labels && still.length > 0 && (looks.avatarId || Object.values(looks.traits).some(Boolean)) && (
        <p className="looks__need">
          <CrossIcon />
          ยังไม่ได้เลือก{still.join(', ')}
        </p>
      )}
    </section>
  );
}
