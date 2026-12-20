import type { PlayerStyleResponse } from '@isekai/protocol';
import { useRef, useState, type FormEvent } from 'react';
import { playerStyleCall, playerStyleItemCall } from './game-api.ts';
import { ConfirmDialog } from './ui/ConfirmDialog.tsx';
import { Button, EmptyState, ErrorState, Field } from './ui/index.ts';
import { myStyleText as t } from './ui/strings.ts';
import './pregame.css';

type Found = { code: string; data: PlayerStyleResponse };

/**
 * "สไตล์ของฉัน" (UI-E9) on the GEN-082 / ISK-235 routes: the player code (in the right-hand card) opens the list of what the AI kept,
 * one switch / "จาก n เกม" / bin per item, then "ลบความจำทั้งหมด" (asked first) and "ไม่ให้เก็บสไตล์ฉัน". The code stays in this
 * component's state only: it goes in request bodies, never a URL, a log or web storage. Item requests carry the verb (the tag), not the label.
 */
export function MyStyle({ apiBaseUrl, onClose }: { apiBaseUrl: string; onClose?: () => void }) {
  const [code, setCode] = useState('');
  /** The answer and the code it belongs to, so editing the field does not act on another code. */
  const [found, setFound] = useState<Found>();
  const [fieldError, setFieldError] = useState<string>();
  const [lookupError, setLookupError] = useState<string>();
  /** The failed switch / bin and why (shown under that row), and a failed opt-out (under its card). */
  const [rowError, setRowError] = useState<{ verb: string; message: string }>();
  const [asideError, setAsideError] = useState<string>();
  const [dialogError, setDialogError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  /** Verbs with a request on the way: a second press (a double click) is ignored. */
  const inflight = useRef(new Set<string>());
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set());

  async function lookUpCode(playerCode: string) {
    setBusy(true);
    setLookupError(undefined);
    setRowError(undefined);
    const result = await playerStyleCall(apiBaseUrl, 'view', playerCode);
    setBusy(false);
    if (result.kind === 'error') {
      setFound(undefined);
      setLookupError(result.message);
      return;
    }
    setFound({ code: playerCode, data: result.data });
  }

  function lookUp(event: FormEvent) {
    event.preventDefault();
    const trimmed = code.trim();
    if (!trimmed) return setFieldError(t.code.missing);
    setFieldError(undefined);
    if (!busy) void lookUpCode(trimmed);
  }

  function markPending(verb: string, on: boolean) {
    if (on) inflight.current.add(verb);
    else inflight.current.delete(verb);
    setPending(new Set(inflight.current));
  }

  function patchItems(verb: string, change: ((enabled: boolean) => boolean) | 'remove') {
    setFound((f) => {
      if (!f?.data.style) return f;
      const items = f.data.style.items.flatMap((i) => (i.verb !== verb ? [i] : change === 'remove' ? [] : [{ ...i, enabled: change(i.enabled) }]));
      return { ...f, data: { ...f.data, style: { ...f.data.style, items } } };
    });
  }

  async function toggle(verb: string, enabled: boolean) {
    if (!found || inflight.current.has(verb)) return;
    markPending(verb, true);
    setRowError(undefined);
    patchItems(verb, () => enabled);
    const result = await playerStyleItemCall(apiBaseUrl, { kind: 'set', verb, enabled }, found.code);
    markPending(verb, false);
    if (result.kind === 'error') {
      patchItems(verb, () => !enabled);
      setRowError({ verb, message: result.message });
    }
  }

  async function removeItem(verb: string) {
    if (!found || inflight.current.has(verb)) return;
    markPending(verb, true);
    setRowError(undefined);
    const result = await playerStyleItemCall(apiBaseUrl, { kind: 'delete', verb }, found.code);
    markPending(verb, false);
    if (result.kind === 'error') setRowError({ verb, message: result.message });
    else patchItems(verb, 'remove');
  }

  async function setOptOut(optOut: boolean) {
    if (!found) return;
    setBusy(true);
    setAsideError(undefined);
    const result = await playerStyleCall(apiBaseUrl, { optOut }, found.code);
    setBusy(false);
    if (result.kind === 'error') return setAsideError(result.message);
    // the list on the page is the one the player has been editing: only the switch comes from the answer
    setFound((f) => (f ? { ...f, data: { ...f.data, optOut: result.data.optOut } } : f));
  }

  async function removeAll() {
    if (!found) return;
    setBusy(true);
    setDialogError(undefined);
    const result = await playerStyleCall(apiBaseUrl, 'delete', found.code);
    setBusy(false);
    if (result.kind === 'error') return setDialogError(result.message);
    setFound({ code: found.code, data: result.data });
    setConfirming(false);
  }

  const items = found?.data.style?.items ?? [];
  const hasItems = items.length > 0;
  return (
    <div className="pregame my-style" data-design="page">
      <section className="my-style__main" data-design="style-main">
        <div className="my-style__head">
          <h1 className="my-style__title">{t.title}</h1>
          <p className="my-style__subtitle">{t.subtitle}</p>
        </div>
        <div className="my-style__box">
          {lookupError ? (
            <ErrorState message={lookupError} onRetry={() => void lookUpCode(code.trim())} />
          ) : !found ? (
            <EmptyState title={t.needCode}>{t.needCodeHint}</EmptyState>
          ) : hasItems ? (
            <>
              <h2 className="my-style__h2">{t.list(items.length)}</h2>
              <ul className="my-style__list" aria-label="สิ่งที่ AI จำได้">
                {items.map((item) => (
                  <li key={item.verb} className="my-style__row">
                    <div className="my-style__line">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={item.enabled}
                        aria-disabled={pending.has(item.verb) || undefined}
                        aria-label={item.label}
                        className="my-style__switch"
                        onClick={() => void toggle(item.verb, !item.enabled)}
                      >
                        <span className="my-style__track" aria-hidden="true" />
                      </button>
                      <div className="my-style__what">
                        <strong>{item.label}</strong>
                        <div className="my-style__games">{t.games(item.games)}</div>
                      </div>
                      <button
                        type="button"
                        className="my-style__bin"
                        aria-label={t.remove(item.label)}
                        aria-disabled={pending.has(item.verb) || undefined}
                        onClick={() => void removeItem(item.verb)}
                      >
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
                        </svg>
                      </button>
                    </div>
                    {rowError?.verb === item.verb && (
                      <p role="alert" className="my-style__error">
                        {rowError.message}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <EmptyState title={t.empty.title}>{t.empty.text}</EmptyState>
          )}
        </div>
      </section>

      <aside className="my-style__aside" data-design="style-aside" aria-label="รหัสและการตั้งค่าสไตล์">
        <form className="my-style__panel my-style__code" onSubmit={lookUp} noValidate>
          <Field id="my-style-code" label={t.code.label} hint={t.code.hint} error={fieldError}>
            {(control) => <input {...control} name="playerCode" value={code} onChange={(e) => setCode(e.target.value)} className="code-input" autoComplete="off" spellCheck={false} maxLength={64} />}
          </Field>
          <div className="pregame__actions">
            <Button type="submit" variant="primary" loading={busy && !found} loadingText={t.code.loading}>
              {t.code.submit}
            </Button>
            {onClose && <Button onClick={onClose}>ปิด</Button>}
          </div>
        </form>

        {found && (
          <div className="my-style__panel my-style__optout">
            <label className="switch">
              <input
                type="checkbox"
                role="switch"
                aria-label="ไม่ให้เก็บสไตล์ฉัน"
                aria-describedby="my-style-optout"
                checked={found.data.optOut}
                disabled={busy}
                onChange={(e) => void setOptOut(e.target.checked)}
              />
              <span className="switch__track" aria-hidden="true" />
              <span className="switch__title">ไม่ให้เก็บสไตล์ฉัน</span>
            </label>
            <p className="pregame__note" id="my-style-optout">
              {found.data.optOut ? 'เกมที่จบหลังจากนี้จะไม่เก็บสไตล์ของคุณ และ AI จะไม่ได้รับสไตล์นี้' : 'เปิดเพื่อหยุดเก็บสไตล์จากเกมที่จบหลังจากนี้'}
            </p>
            {asideError && (
              <p role="alert" className="my-style__error">
                {asideError}
              </p>
            )}
          </div>
        )}

        {found && (
          <div className="my-style__panel">
            <h2 className="my-style__h2">{t.how.title}</h2>
            <p className="my-style__help">{t.how.text}</p>
          </div>
        )}

        {found && hasItems && (
          <div className="my-style__panel my-style__all">
            <strong>{t.all.title}</strong>
            <p className="my-style__help">{t.all.text}</p>
            <Button variant="danger" className="my-style__danger" onClick={() => setConfirming(true)}>
              {t.all.button}
            </Button>
          </div>
        )}
      </aside>

      {confirming && (
        <ConfirmDialog
          title={t.confirm.title}
          confirmLabel={t.confirm.yes}
          cancelLabel={t.confirm.no}
          busy={busy}
          error={dialogError ?? null}
          onConfirm={() => void removeAll()}
          onCancel={() => {
            setConfirming(false);
            setDialogError(undefined);
          }}
        >
          {t.confirm.text}
        </ConfirmDialog>
      )}
    </div>
  );
}
