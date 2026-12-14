import { createGameFieldErrors, MEMORY_MAX_SOURCES, SCENARIO_DAYS, type CreateGameField, type GameView, type Member, type MemorySourceGame } from '@isekai/protocol';
import { useEffect, useState, type FormEvent } from 'react';
import { useFieldErrors } from './form-state.ts';
import { memorySourcesCall, postCreateGame, type CreateGameInput } from './game-api.ts';
import { NpcDialoguePicker } from './NpcDialoguePicker.tsx';
import { TonePicker } from './TonePicker.tsx';
import keyart from './assets/illustrations/home-keyart.webp';
import { createGameText, npcDialogueText, toneText } from './ui/strings.ts';
import { Button, Field } from './ui/index.ts';
import './pregame.css';

type TextField = 'gameName' | 'name';
type Base = Omit<CreateGameInput, 'playerCode' | 'noStyle' | 'memory'>;

/** ISK-019: the half-filled form of this tab. */
export const CREATE_DRAFT_KEY = 'createDraft';
export interface CreateDraft {
  values: Partial<Base>;
}

const EMPTY: Base = { gameName: '', mode: 'online', humanGm: false, npcDialogue: 'normal', name: '' };

// sessionStorage can throw (blocked site data, private mode): the form then simply works without a draft.
function loadDraft(): CreateDraft | undefined {
  try {
    const raw = sessionStorage.getItem(CREATE_DRAFT_KEY);
    const draft = raw ? (JSON.parse(raw) as CreateDraft) : undefined;
    return draft && typeof draft.values === 'object' ? draft : undefined;
  } catch {
    return undefined;
  }
}
function saveDraft(draft: CreateDraft): void {
  try {
    sessionStorage.setItem(CREATE_DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // no storage: no draft
  }
}
function dropDraft(): void {
  try {
    sessionStorage.removeItem(CREATE_DRAFT_KEY);
  } catch {
    // no storage: nothing kept
  }
}

const endedOn = (iso: string) => new Date(iso).toLocaleDateString('th-TH', { day: 'numeric', month: 'short' });

/**
 * Create game v2 (GEN-090, Screens and Flows v2 §2): game name, mode, Human GM and the creator's own login.
 * A field says what is wrong once the creator leaves it; the create button stays off until everything passes (C2).
 * "ความทรงจำจากเกมก่อน" (GEN-083, off by default) lists the ended games found by the creator's player code (Q-225);
 * with none the toggle stays off and says why.
 * ISK-019: every setting is fixed here, in one POST /api/games. ISK-244: no create code and no scenario step (a new
 * game starts with the default scenario; the Human GM edits it after creating); the 5-rooms-a-day refusal is shown
 * under the create button. The half-filled form is kept in sessionStorage until the game is created or [ยกเลิก].
 */
export function CreateGameForm({
  apiBaseUrl,
  onCreated,
  onBack,
  draft: given,
}: {
  apiBaseUrl: string;
  onCreated: (member: Member, token: string, game: GameView) => void;
  onBack: () => void;
  /** The gallery's filled form; the app reads the tab's draft instead. */
  draft?: CreateDraft;
}) {
  const [start] = useState(() => given ?? loadDraft());
  const [values, setValues] = useState<Base>(() => {
    // ISK-244 / ISK-259: a draft saved before may still hold a create code or a PIN; neither is sent any more.
    const { createCode: _old, pin: _pin, ...kept } = (start?.values ?? {}) as Partial<Base> & { createCode?: unknown; pin?: unknown };
    return { ...EMPTY, ...kept };
  });
  const [formError, setFormError] = useState<string>();
  // ISK-244: the 429 `create_limit` message, shown under the create button.
  const [limitError, setLimitError] = useState<string>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (given) return;
    saveDraft({ values });
  }, [values]);

  // ISK-209: mode, Human GM, player code and memory are folded under "ตัวเลือกเพิ่ม".
  const [moreOpen, setMoreOpen] = useState(false);
  const [memoryOn, setMemoryOn] = useState(false);
  const [playerCode, setPlayerCode] = useState('');
  const [noStyle, setNoStyle] = useState(false);
  /** undefined = not looked up yet. */
  const [sources, setSources] = useState<MemorySourceGame[]>();
  const [picked, setPicked] = useState<string[]>([]);
  const [sourcesError, setSourcesError] = useState<string>();
  const [looking, setLooking] = useState(false);

  // Single is AI GM only, so the Human GM choice is dropped with it.
  const base: Base = { ...values, humanGm: values.mode === 'online' && values.humanGm };
  const errors = useFieldErrors<CreateGameField>(createGameFieldErrors(base));
  const noSources = !sources || sources.length === 0;
  const memoryMissing = memoryOn && picked.length === 0;
  const blocked = errors.invalid || memoryMissing;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setFormError(undefined);
    setLimitError(undefined);
    if (blocked) return errors.touchAll();
    if (busy) return;

    const code = playerCode.trim();
    const body: CreateGameInput = {
      ...base,
      ...(code === '' ? {} : { playerCode: code }),
      ...(noStyle ? { noStyle } : {}),
      ...(memoryOn ? { memory: { enabled: true, sourceGameIds: picked } } : {}),
    };
    setBusy(true);
    const result = await postCreateGame(apiBaseUrl, body);
    setBusy(false);
    if (result.ok) {
      dropDraft();
      return onCreated(result.member, result.token, result.game);
    }
    errors.setServer(result.fields);
    // Q-400: a memory refusal (409 not_allowed) is a message for the whole form.
    setFormError(result.form);
    setLimitError(result.limit);
  }

  function cancel() {
    dropDraft();
    onBack();
  }

  async function lookUpSources() {
    setLooking(true);
    setSourcesError(undefined);
    const result = await memorySourcesCall(apiBaseUrl, playerCode.trim());
    setLooking(false);
    if (result.kind === 'error') return setSourcesError(result.message);
    setSources(result.games);
    setPicked((ids) => ids.filter((id) => result.games.some((g) => g.id === id)));
    if (result.games.length === 0) setMemoryOn(false);
  }

  const bind = (field: TextField) => ({
    name: field,
    value: values[field],
    onChange: (e: { target: { value: string } }) => {
      setValues((v) => ({ ...v, [field]: e.target.value }));
      errors.edited(field);
    },
    onBlur: () => errors.touch(field),
  });

  const tone = toneText.tones.find((t) => t.value === values.tone);
  const npc = npcDialogueText.levels.find((l) => l.value === (values.npcDialogue ?? 'normal'));
  const single = values.mode === 'single';
  const optionsOpen = moreOpen || Boolean(errors.errorOf('humanGm'));
  const reason = blocked ? (errors.invalid ? 'ใส่ชื่อเกมและชื่อผู้เล่นให้ครบก่อน' : 'เลือกเกมของความทรงจำก่อน') : createGameText.ready;

  return (
    <div className="pregame create" data-design="page">
      <form id="create-game-form" className="create__form" data-design="create-form" onSubmit={submit} noValidate>
        <h1 className="create__title">สร้างเกมใหม่</h1>
        <p className="create__lead">{createGameText.lead(SCENARIO_DAYS)}</p>

        <section className="create__sec" aria-labelledby="create-h-name">
          <div>
            <h2 id="create-h-name">ชื่อและรหัส</h2>
          </div>
          <div className="create__body">
            <Field id="create-gameName" label="ชื่อเกม" error={errors.errorOf('gameName')}>
              {(control) => <input {...control} {...bind('gameName')} autoComplete="off" />}
            </Field>
          </div>
        </section>

        <section className="create__sec" aria-labelledby="create-h-tone">
          <div>
            <h2 id="create-h-tone">โทนเรื่อง</h2>
          </div>
          <div className="create__body">
            <TonePicker value={values.tone} onChange={(t) => setValues((v) => ({ ...v, tone: t }))} note={values.tone ? undefined : toneText.unset} />
          </div>
        </section>

        <section className="create__sec" aria-labelledby="create-h-npc">
          <div>
            <h2 id="create-h-npc">บทพูด NPC</h2>
          </div>
          <div className="create__body">
            <NpcDialoguePicker value={values.npcDialogue ?? 'normal'} onChange={(npcDialogue) => setValues((v) => ({ ...v, npcDialogue }))} />
            <label className="create__switch">
              <input type="checkbox" role="switch" checked={!noStyle} onChange={(e) => setNoStyle(!e.target.checked)} />
              <i aria-hidden="true" />
              <span>{createGameText.keepStyle}</span>
            </label>
          </div>
        </section>

        <section className="create__sec" aria-labelledby="create-h-you">
          <div>
            <h2 id="create-h-you">ตัวคุณ</h2>
          </div>
          <div className="create__body">
            <Field id="create-name" label="ชื่อผู้เล่นของคุณ" hint="ใช้เข้าเกมนี้ครั้งหน้า คู่กับโค้ดเกม" error={errors.errorOf('name')}>
              {(control) => <input {...control} {...bind('name')} autoComplete="username" />}
            </Field>
          </div>
        </section>

        <div className="create__more">
          <Button className="create__more-btn" aria-expanded={optionsOpen} aria-controls="create-more" onClick={() => setMoreOpen(!optionsOpen)}>
            {createGameText.more}
          </Button>
          {optionsOpen && (
            <div id="create-more" className="create__more-body">
              <fieldset className="pregame__group">
                <legend>โหมด</legend>
                <label className="check">
                  <input type="radio" name="mode" checked={values.mode === 'online'} onChange={() => setValues((v) => ({ ...v, mode: 'online' }))} />
                  <span>Online 2-6 คน</span>
                </label>
                <label className="check">
                  <input type="radio" name="mode" checked={values.mode === 'single'} onChange={() => setValues((v) => ({ ...v, mode: 'single' }))} />
                  <span>เล่นคนเดียว (AI GM)</span>
                </label>
              </fieldset>
              {values.mode === 'online' && (
                <fieldset className="pregame__group">
                  <legend>Game Master</legend>
                  <p className="pregame__note">AI GM เล่าเรื่องและตัดสินผลเสมอ</p>
                  <label className="check">
                    <input type="checkbox" checked={values.humanGm} onChange={(e) => setValues((v) => ({ ...v, humanGm: e.target.checked }))} />
                    <span>มี GM คน (คุณเป็น GM ไม่มีตัวละคร ไม่นับเป็นผู้เล่น)</span>
                  </label>
                  <p className="pregame__note">GM คนตรวจและอนุมัติผลทุกเทิร์นก่อนผู้เล่นเห็น</p>
                  {errors.errorOf('humanGm') && (
                    <p className="field-error" role="alert">
                      {errors.errorOf('humanGm')}
                    </p>
                  )}
                </fieldset>
              )}
              <section className="memory" aria-label="ความทรงจำจากเกมก่อน">
                <Field id="create-playerCode" label="รหัสผู้เล่นของคุณ (ไม่บังคับ)" hint="ผูกสไตล์การเล่นของคุณข้ามเกม และใช้หาเกมที่จบแล้วซึ่งคุณเคยเล่น">
                  {(control) => (
                    <input {...control} name="playerCode" value={playerCode} onChange={(e) => {
                        // Another code = another list: look it up again before the memory can be on.
                        setPlayerCode(e.target.value);
                        setSources(undefined);
                        setMemoryOn(false);
                      }} className="code-input" autoComplete="off" spellCheck={false} />
                  )}
                </Field>
                <Button onClick={() => void lookUpSources()} disabled={playerCode.trim() === ''} loading={looking} loadingText="กำลังหาเกม…" disabledReason="ใส่รหัสผู้เล่นก่อน">
                  ดูเกมที่ใช้ได้
                </Button>
                {sourcesError && (
                  <p className="field-error" role="alert">
                    {sourcesError}
                  </p>
                )}
                <div className="memory__head">
                  <label className="switch">
                    <input type="checkbox" role="switch" aria-label="ความทรงจำจากเกมก่อน" aria-describedby="memory-why" checked={memoryOn} disabled={noSources} onChange={(e) => setMemoryOn(e.target.checked)} />
                    <span className="switch__track" aria-hidden="true" />
                    <span className="switch__title">ความทรงจำจากเกมก่อน</span>
                  </label>
                  <span className="memory__state">{memoryOn ? 'เปิดอยู่' : 'ปิดอยู่'}</span>
                </div>
                <p className="pregame__note" id="memory-why">
                  {sources === undefined
                    ? 'ใส่รหัสผู้เล่นแล้วกด "ดูเกมที่ใช้ได้" ก่อน จึงจะเปิดได้'
                    : sources.length === 0
                      ? 'ยังไม่มีเกมที่จบแล้วที่คุณเป็นสมาชิก จึงเปิดความทรงจำไม่ได้'
                      : `เมื่อเปิด AI GM จะรู้ตำนานโลก ข้อเสนอจากผู้เล่น การตัดสินที่ดี และสไตล์ของผู้เล่นในเกมนี้ จากเกมที่เลือก (ไม่เกิน ${MEMORY_MAX_SOURCES} เกม)`}
                </p>
                {memoryOn && sources && sources.length > 0 && (
                  <>
                    <fieldset className="pregame__group">
                      <legend>เลือกเกมที่จะให้ AI GM จำ</legend>
                      {sources.map((g) => (
                        <label className="check" key={g.id}>
                          <input
                            type="checkbox"
                            checked={picked.includes(g.id)}
                            disabled={!picked.includes(g.id) && picked.length >= MEMORY_MAX_SOURCES}
                            onChange={(e) => setPicked((ids) => (e.target.checked ? [...ids, g.id] : ids.filter((id) => id !== g.id)))}
                          />
                          <span>
                            {g.name} <span className="memory__meta">{g.score === null ? 'ยังไม่มีคะแนน' : `คะแนน ${g.score}`} จบ {endedOn(g.endedAt)}</span>
                          </span>
                        </label>
                      ))}
                    </fieldset>
                    {memoryMissing && <p className="pregame__note">เลือกอย่างน้อย 1 เกม หรือปิดความทรงจำ จึงจะสร้างเกมได้</p>}
                    <p className="pregame__note">ตั้งแล้วแก้ไม่ได้หลังเริ่มเกม</p>
                  </>
                )}
              </section>
            </div>
          )}
        </div>
        <Button className="create__cancel" onClick={cancel}>
          {createGameText.cancel}
        </Button>
      </form>

      <aside className="create__aside" data-design="create-aside" aria-label="ตัวอย่างเกม">
        <div className="create__card">
          <img className="create__art" src={keyart} alt="" />
          <h2 className="create__card-name">{values.gameName.trim() || createGameText.noName}</h2>
          <dl className="create__facts">
            <dt>โทน</dt>
            <dd>{tone?.label ?? createGameText.defaultTone}</dd>
            <dt>NPC</dt>
            <dd>{npc?.label}</dd>
            <dt>ผู้เล่น</dt>
            <dd>{single ? '1 คน' : '2–6 คน'}</dd>
          </dl>
          <Button type="submit" form="create-game-form" variant="primary" disabled={blocked} loading={busy} loadingText="กำลังสร้างเกม…" aria-describedby="create-reason">
            สร้างเกม
          </Button>
          <span className="create__reason" id="create-reason">
            {reason}
          </span>
          {formError && (
            <p className="field-error create__alert" role="alert">
              {formError}
            </p>
          )}
          {limitError && (
            <p className="field-error create__alert" role="alert">
              {limitError}
            </p>
          )}
        </div>
      </aside>
    </div>
  );
}
