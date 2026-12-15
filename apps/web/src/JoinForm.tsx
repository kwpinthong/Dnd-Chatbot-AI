import { joinFieldErrors, type JoinField, type Member } from '@isekai/protocol';
import { useState, type FormEvent, type ReactNode } from 'react';
import { useFieldErrors } from './form-state.ts';
import { postJoin } from './session.ts';
import { Button, Field } from './ui/index.ts';
import { homeText, myGamesText } from './ui/strings.ts';
import './pregame.css';

const t = homeText.join;

type Values = Record<JoinField, string>;

/**
 * Join frame of the home page (UI-E1, GEN-090): invite code + the name the friends see in one form (ISK-259: no PIN; the
 * same name again is the same seat). A field says what is wrong once the player leaves it and the join button stays
 * off until both pass (C2).
 * GEN-082: the optional player code + style opt-out go in the same body, folded behind [ตัวเลือกเพิ่ม] (ISK-207); the
 * server keeps only a hash of the code.
 * ISK-022 `rejoin`: a kept game whose session went: code + name come filled in.
 */
export function JoinForm({
  apiBaseUrl,
  onJoined,
  rejoin,
  notice,
  status,
}: {
  apiBaseUrl: string;
  onJoined: (member: Member, token: string) => void;
  rejoin?: { inviteCode: string; name: string };
  notice?: string;
  /** ISK-207: the home page's wait bar / failure + [ลองใหม่] (the server is not answering) sit at the top of this frame. */
  status?: ReactNode;
}) {
  const [moreOpen, setMoreOpen] = useState(false);
  const [values, setValues] = useState<Values>({ inviteCode: rejoin?.inviteCode ?? '', name: rejoin?.name ?? '' });
  const [playerCode, setPlayerCode] = useState('');
  const [noStyle, setNoStyle] = useState(false);
  const [formError, setFormError] = useState<string | undefined>(notice);
  const [busy, setBusy] = useState(false);
  const errors = useFieldErrors<JoinField>(joinFieldErrors(values));

  async function submit(event: FormEvent) {
    event.preventDefault();
    setFormError(undefined);
    if (errors.invalid) return errors.touchAll();
    if (busy) return;

    setBusy(true);
    // Only what the player filled in: an empty code / unticked box changes nothing on a rejoin.
    const code = playerCode.trim();
    const result = await postJoin(apiBaseUrl, { ...values, ...(code ? { playerCode: code } : {}), ...(noStyle ? { noStyle } : {}) });
    setBusy(false);
    if (result.ok) return onJoined(result.member, result.token);
    errors.setServer(result.fields);
    setFormError(result.form);
  }

  const bind = (field: JoinField) => ({
    name: field,
    value: values[field],
    onChange: (e: { target: { value: string } }) => {
      setValues((v) => ({ ...v, [field]: e.target.value }));
      errors.edited(field);
    },
    onBlur: () => errors.touch(field),
  });

  return (
    <div className="pregame home-join" data-design="home-join">
      <form className="panel framed home-join__form" aria-labelledby="join-title" onSubmit={submit} noValidate>
        <h2 id="join-title" className="home-join__title">
          {t.title}
        </h2>
        {status}
        {rejoin && <p className="pregame__lead">{myGamesText.rejoinLead}</p>}
        <Field id="join-inviteCode" label={t.code} error={errors.errorOf('inviteCode')}>
          {(control) => <input {...control} {...bind('inviteCode')} className="code-input" autoComplete="off" autoCapitalize="characters" spellCheck={false} />}
        </Field>
        <Field id="join-name" label={t.name} error={errors.errorOf('name')}>
          {(control) => <input {...control} {...bind('name')} placeholder={t.namePlaceholder} autoComplete="username" />}
        </Field>
        <Button className="home-join__more" aria-expanded={moreOpen} aria-controls="join-more" onClick={() => setMoreOpen(!moreOpen)}>
          {t.more}
        </Button>
        {moreOpen && (
          <div id="join-more" className="home-join__more-body">
            <Field id="join-playerCode" label="รหัสผู้เล่น (ไม่บังคับ)" hint="ตั้งรหัสของคุณเอง แล้วใช้รหัสเดิมทุกเกม ระบบจะจำสไตล์การเล่นของคุณข้ามเกม ไม่มีใครเห็นรหัสนี้">
              {(control) => (
                <input {...control} name="playerCode" value={playerCode} onChange={(e) => setPlayerCode(e.target.value)} className="code-input" autoComplete="off" spellCheck={false} maxLength={64} />
              )}
            </Field>
            <label className="check">
              <input type="checkbox" checked={noStyle} onChange={(e) => setNoStyle(e.target.checked)} />
              <span>ไม่ต้องเก็บสไตล์ของฉัน</span>
            </label>
          </div>
        )}
        {formError && (
          <p className="field-error pregame__form-error" role="alert">
            {formError}
          </p>
        )}
        <div className="pregame__actions">
          <Button type="submit" variant="primary" disabled={errors.invalid} loading={busy} loadingText="กำลังเข้าร่วม…" disabledReason="ใส่โค้ดเกมและชื่อให้ครบก่อน">
            {t.submit}
          </Button>
        </div>
      </form>
    </div>
  );
}
