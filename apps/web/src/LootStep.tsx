import { fallbackIcon, type LootOption, type LootView } from '@isekai/protocol';
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { lootCall, type LootAction } from './game-api.ts';
import { itemArt, skillArt } from './ui/gen-art.ts';
import { Button, EmptyState, ErrorState, GameIcon, Skeleton } from './ui/index.ts';
import { lootText as t } from './ui/strings.ts';
import './pregame.css';

/** The sheet's Trigger_Type in words. */
export const TRIGGER_LABEL: Record<string, string> = {
  Active: 'กดใช้',
  Passive: 'ติดตัว',
  'Passive + Active': 'ติดตัว + กดใช้',
};

function useText(o: LootOption): string {
  const trigger = (o.triggerType && TRIGGER_LABEL[o.triggerType]) ?? o.triggerType ?? '';
  return o.dailyLimit > 0 ? `${trigger} (วันละ ${o.dailyLimit} ครั้ง)` : trigger;
}

/** "name · Rank B · กดใช้ (วันละ 3 ครั้ง)"; an old GEN-048 option (not in the sheet) says so. */
export const lootSummary = (o: LootOption) => (o.rank === null ? `${o.name} · ของเดิม (Common)` : `${o.name} · Rank ${o.rank} · ${useText(o)}`);

/**
 * ISK-124: the option's picture (its own, else by trigger type). `named`: the name is its accessible name; otherwise
 * the name sits right beside it and the picture is decoration (so a label lookup by name finds the one option).
 */
export function LootIcon({ option, named = false, size = 20 }: { option: LootOption; named?: boolean; size?: number }) {
  const icon = <GameIcon icon={option.icon} label={named ? option.name : ''} size={size} fallback={fallbackIcon(option)} art={skillArt(option.name) ?? itemArt(option.name) ?? undefined} />;
  return named ? icon : <span aria-hidden="true">{icon}</span>;
}

/** The sheet's item names are "English (ไทย)": the Thai one is the card's title, the English one sits under it. */
export function splitName(name: string): { title: string; sub: string | null } {
  const m = /^(.*?)\s*\((.+)\)\s*$/.exec(name);
  return m && /[฀-๿]/.test(m[2]!) ? { title: m[2]!, sub: m[1]! } : { title: name, sub: null };
}

/** [reroll button text]: how many asks are left ("ไม่จำกัด" with no limit). */
function rerollLabel(loot: LootView): string {
  if (loot.rerollLimit === null) return t.reroll(t.unlimited);
  return t.reroll(t.left(Math.max(0, loot.rerollLimit - loot.rerollsUsed)));
}

/** While the AI works (C3): an S1 card that says so, with placeholder bars where the offer will be. */
function Analysing() {
  return (
    <div className="state state--empty loot__wait" role="status" aria-busy="true" aria-label={t.analysing}>
      <h3 className="state__title">{t.analysing}</h3>
      <p className="state__text">{t.analysingText}</p>
      <div className="skeleton" aria-hidden="true">
        <span className="skeleton__line" />
        <span className="skeleton__line" />
        <span className="skeleton__line" />
      </div>
    </div>
  );
}

/**
 * Character creation step 2 "ของติดตัว" (GDD §4.1, GEN-048, GEN-073; E6 look ISK-215): the AI reads the
 * personality and offers a strength, a weakness and up to 3 Rank B skills / items from the Asset sheet, shown
 * as two groups of horizontal cards; the player keeps one of each. A kept set from before the sheet (Common)
 * must be chosen again. While a request runs the buttons are off and say so, so nothing is sent twice (C3).
 * A failed AI call keeps the shown set and offers a retry. The kept set can be changed until the game starts
 * (Q-081). [ถัดไป: ตรวจทาน] is also the confirm: it saves the pick, then `onNext` opens the review.
 * `onLoot` tells the page around it what is kept now.
 */
export function LootStep({
  apiBaseUrl,
  token,
  onSessionLost,
  onLoot,
  onBack,
  onNext,
  initialPick,
}: {
  apiBaseUrl: string;
  token: string;
  onSessionLost: () => void;
  onLoot?: (loot: LootView) => void;
  /** [ย้อนกลับ]; left out = no such button. */
  onBack?: () => void;
  /** The pick is saved: go to the review. Given = the step has its own [ย้อนกลับ] / [ถัดไป: ตรวจทาน] row in every state. */
  onNext?: () => void;
  /** ISK-213: the gallery's design frames open with a card already picked; the app never sets it. */
  initialPick?: { skillId?: string; itemId?: string };
}) {
  const uid = useId();
  /** undefined while loading. */
  const [loot, setLoot] = useState<LootView>();
  const [skillId, setSkillId] = useState<string | undefined>(initialPick?.skillId);
  const [itemId, setItemId] = useState<string | undefined>(initialPick?.itemId);
  const [error, setError] = useState<string>();
  /** The call to repeat from the error's retry button. */
  const [retry, setRetry] = useState<LootAction>();
  /** The kind of call running now; undefined when idle. */
  const [running, setRunning] = useState<LootAction['kind']>();
  const inflight = useRef(false);
  const errorRef = useRef<HTMLDivElement>(null);
  const busy = running !== undefined;
  const rolling = running === 'roll';

  async function run(action: LootAction) {
    if (inflight.current) return;
    inflight.current = true;
    setRunning(action.kind);
    setError(undefined);
    setRetry(undefined);
    const result = await lootCall(apiBaseUrl, token, action);
    inflight.current = false;
    setRunning(undefined);
    if (result.kind === 'session_lost') return onSessionLost();
    if (result.kind === 'error') {
      setError(result.message);
      if (action.kind !== 'choose') setRetry(action);
      return;
    }
    if (action.kind === 'roll') {
      setSkillId(undefined);
      setItemId(undefined);
    }
    setLoot(result.loot);
    onLoot?.(result.loot);
    if (action.kind === 'choose') onNext?.();
  }

  useEffect(() => {
    void run({ kind: 'get' });
    // Loaded once per token.
  }, [apiBaseUrl, token]);

  // A failure shows right above the buttons; bring it into view when it is off screen.
  useEffect(() => {
    if (error) errorRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [error]);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || !loot) return;
    if (loot.offer) {
      if (skillId && itemId) return void run({ kind: 'choose', body: { skillIds: [skillId], itemIds: [itemId] } });
      // Nothing picked from a new offer but a set is kept: go on with the kept one.
      if (!skillId && !itemId && loot.chosen) onNext?.();
      return;
    }
    if (loot.chosen) onNext?.();
  }

  const errorBox = error && (
    <div className="loot__error" ref={errorRef}>
      <ErrorState message={error} {...(retry && { onRetry: () => !inflight.current && void run(retry) })} />
    </div>
  );

  const offer = loot?.offer ?? null;
  const keepKept = !skillId && !itemId && Boolean(loot?.chosen);
  /** What is missing before [ถัดไป: ตรวจทาน] can go on (nothing = it can). */
  const reason = !loot
    ? t.needKept
    : offer
      ? keepKept || (skillId && itemId)
        ? undefined
        : !skillId && !itemId
          ? t.needBoth
          : !skillId
            ? t.needSkill
            : t.needItem
      : loot.chosen
        ? undefined
        : t.needKept;
  const asksLeft = loot && loot.rerollLimit !== null ? loot.rerollLimit - loot.rerollsUsed : Infinity;
  const canRoll = Boolean(loot?.canReroll) && asksLeft > 0;

  const kept = loot?.chosen && (
    <ul aria-label={t.keptList} className="loot__kept">
      <li>จุดแข็ง: {loot.chosen.strength.label}</li>
      <li>จุดอ่อน: {loot.chosen.weakness.label}</li>
      <li>
        skill: <LootIcon option={loot.chosen.skill} />
        {lootSummary(loot.chosen.skill)}
      </li>
      <li>
        ไอเท็ม: <LootIcon option={loot.chosen.item} />
        {lootSummary(loot.chosen.item)}
      </li>
    </ul>
  );

  const group = (kind: 'skill' | 'item', label: string, options: LootOption[], value: string | undefined, set: (id: string) => void) => (
    <section className="loot__group" key={kind}>
      <h2 className="loot__group-title" id={`${uid}-${kind}`}>
        {label}
      </h2>
      <div role="radiogroup" aria-labelledby={`${uid}-${kind}`} className="loot__cards">
        {options.map((o) => {
          const { title, sub } = splitName(o.name);
          const on = value === o.id;
          const id = `${uid}-${o.id}`;
          return (
            <label key={o.id} className={on ? 'loot-card loot-card--on' : 'loot-card'}>
              <input type="radio" className="loot-card__input" name={`loot-${kind}`} value={o.id} checked={on} onChange={() => set(o.id)} aria-labelledby={`${id}-t`} aria-describedby={`${id}-d ${id}-x`} />
              <span className="loot-card__top">
                <span className="loot-card__icon">
                  <LootIcon option={o} size={64} />
                </span>
                <span className="loot-card__names">
                  <strong className="loot-card__title" id={`${id}-t`}>
                    {title}
                  </strong>
                  <span className="loot-card__sub">{sub ?? (kind === 'skill' ? t.skill : t.item)}</span>
                </span>
              </span>
              <span className="loot-card__tags" id={`${id}-d`}>
                <span className={`cat cat--${o.rank === null ? 'old' : o.triggerType === 'Active' ? 'active' : 'passive'}`}>{o.rank === null ? t.old : ((o.triggerType && TRIGGER_LABEL[o.triggerType]) ?? o.triggerType ?? '')}</span>
                <span className="loot-card__rank">{o.rank === null ? 'Common' : `${t.rank} ${o.rank}${o.dailyLimit > 0 ? ` · ${t.daily(o.dailyLimit)}` : ''}`}</span>
              </span>
              <span className="loot-card__text" id={`${id}-x`}>
                {o.description}
              </span>
              {on ? <span className="loot-card__badge">{t.picked}</span> : <span className="loot-card__hint">{t.tap}</span>}
            </label>
          );
        })}
      </div>
    </section>
  );

  const ask = loot?.canReroll ? (
    <Button variant="primary" loading={rolling} loadingText={t.analysingShort} disabled={busy} onClick={() => void run({ kind: 'roll' })}>
      {t.ask}
    </Button>
  ) : (
    <p role="status">{t.noMore}</p>
  );

  /** What the step shows between its head and its buttons, by state. */
  let body: ReactNode;
  if (!loot) {
    body = errorBox || <Skeleton lines={3} label={t.loading} />;
  } else if (offer) {
    body = (
      <>
        {kept && (
          <>
            <p className="loot__note">{t.keptNow}</p>
            {kept}
          </>
        )}
        {rolling && <Analysing />}
        {group('item', t.items, offer.items, itemId, setItemId)}
        {group('skill', t.skills, offer.skills, skillId, setSkillId)}
        <div className="loot__traits">
          <p>
            จุดแข็ง: {offer.strength.label} — {offer.strength.description}
          </p>
          <p>
            จุดอ่อน: {offer.weakness.label} — {offer.weakness.description}
          </p>
        </div>
        {errorBox}
      </>
    );
  } else if (loot.chosen) {
    // Q-081: a kept set can be changed until the game starts (reroll, then choose again).
    body = (
      <>
        {kept}
        {loot.canReroll ? (
          <Button className="loot__change" loading={rolling} loadingText={t.analysingShort} disabled={busy} onClick={() => void run({ kind: 'roll' })}>
            {t.change}
          </Button>
        ) : (
          <p role="status">{t.started}</p>
        )}
        {rolling && <Analysing />}
        {errorBox}
      </>
    );
  } else {
    body = (
      <>
        {loot.needsNewChoice ? (
          <div className="state state--empty loot__need" role="alert">
            <h3 className="state__title">{t.needNewTitle}</h3>
            <p className="state__text">{t.needNew}</p>
            {ask}
          </div>
        ) : (
          <EmptyState title={t.emptyTitle} action={ask}>
            {t.emptyText}
          </EmptyState>
        )}
        {rolling && <Analysing />}
        {errorBox}
      </>
    );
  }

  // One tree for every state (the buttons stay the same elements while the offer loads or changes).
  return (
    <section className="loot" aria-label={t.region}>
      <div className="loot__head">
        <div>
          <h1 className="loot__title">{t.title}</h1>
          <p className="loot__lead">{t.lead}</p>
        </div>
        {offer && (
          <Button className="loot__reroll" loading={rolling} loadingText={t.analysingShort} disabled={busy || !canRoll} onClick={() => void run({ kind: 'roll' })}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 2l9 5v10l-9 5-9-5V7z M12 2v20 M3 7l9 5 9-5" />
            </svg>
            {rerollLabel(loot!)}
          </Button>
        )}
      </div>
      <form onSubmit={submit} noValidate className="loot__form">
        {body}
        {(onNext || offer) && (
          <div className="loot__actions">
            {onBack && (
              <Button className="loot__back" onClick={onBack}>
                {t.back}
              </Button>
            )}
            <Button type="submit" variant="primary" className="loot__next" loading={running === 'choose'} loadingText={t.saving} disabled={Boolean(reason) || busy} {...(reason && { disabledReason: reason })}>
              {t.next}
            </Button>
          </div>
        )}
      </form>
    </section>
  );
}
