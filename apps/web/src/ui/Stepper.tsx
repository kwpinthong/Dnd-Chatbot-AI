import { uiText } from './strings.ts';

/**
 * The step bar of a flow with a fixed order (GEN-090: character creation). It says the place in words
 * ("ขั้นที่ 2 / 3"), marks the current step with aria-current, and a step that can be opened is a button.
 * Done / current / to do differ by mark shape and by words, not by colour alone.
 * `numbered` (ISK-215, UI-E6): the board's round marks (a tick when done, the number otherwise) joined by short lines;
 * the "ขั้นที่ n / 3" words stay for readers.
 */
export function Stepper({
  label,
  steps,
  current,
  canOpen,
  onOpen,
  numbered = false,
}: {
  /** Names the navigation, e.g. "ขั้นตอนสร้างตัวละคร". */
  label: string;
  steps: readonly string[];
  /** Index of the step shown now. */
  current: number;
  /** Whether another step may be opened from here (earlier steps, or later ones already filled in). */
  canOpen: (index: number) => boolean;
  onOpen: (index: number) => void;
  numbered?: boolean;
}) {
  return (
    <nav className={numbered ? 'stepper stepper--numbered' : 'stepper'} aria-label={label}>
      <p className={numbered ? 'stepper__count sr-only' : 'stepper__count'}>{uiText.stepper.count(current + 1, steps.length)}</p>
      <ol className="stepper__steps">
        {steps.map((name, index) => {
          const state = index === current ? 'current' : index < current ? 'done' : 'todo';
          const mark = numbered ? (
            state === 'done' ? (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M5 12l5 5L20 7" />
              </svg>
            ) : (
              index + 1
            )
          ) : (
            uiText.stepper.mark[state]
          );
          const text = (
            <>
              <span className="stepper__mark" aria-hidden="true">
                {mark}
              </span>
              <span className="stepper__name">{name}</span>
              {state === 'done' && <span className="sr-only"> {uiText.stepper.done}</span>}
            </>
          );
          return (
            <li key={name} className={`stepper__step stepper__step--${state}`} aria-current={state === 'current' ? 'step' : undefined}>
              {state !== 'current' && canOpen(index) ? (
                <button type="button" className="stepper__open" onClick={() => onOpen(index)}>
                  {text}
                </button>
              ) : (
                <span className="stepper__label">{text}</span>
              )}
              {numbered && index < steps.length - 1 && <span className="stepper__line" aria-hidden="true" />}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
