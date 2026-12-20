import { fallbackIcon, type CharacterView, type CompanionView, type OriginView } from '@isekai/protocol';
import { useEffect, useId, useRef, useState } from 'react';
import keyart from './assets/illustrations/home-keyart.webp';
import { characterCall, originCall } from './game-api.ts';
import { currentDay } from './late-join.ts';
import { Avatar } from './play/chat/Bubbles.tsx';
import { placeCard } from './play/place-art.ts';
import { fetchCompanions } from './play/play-api.ts';
import { StatusChip } from './play/SelfColumn.tsx';
import { FeedbackButton } from './ui/FeedbackDialog.tsx';
import { itemArt, skillArt } from './ui/gen-art.ts';
import { Button, Divider, GameIcon, Skeleton, VisibilityBadge } from './ui/index.ts';
import './pregame.css';

/** "{label}" and, when the server says how rare ("1 in N players"), " · พบ 1 ใน {N}"; a common start has no odds (oneIn null). */
const rarityText = (r: OriginView['rarity']) => (r.oneIn ? `${r.label} · พบ 1 ใน ${r.oneIn}` : r.label);

/**
 * What the start gives, as the board shows it: a name and "ติดตัว · {effect}". The sheet's Passive is a free sentence;
 * "Name · ติดตัว · effect" is split on its dots, anything else is the effect itself under a plain name.
 */
function gift(passive: string): { name: string; effect: string } {
  const [name, ...rest] = passive.split(' · ');
  if (rest.length === 0) return { name: 'ของติดตัวจากจุดเกิด', effect: `ติดตัว · ${passive}` };
  const effect = rest.join(' · ');
  return { name: name!, effect: effect.startsWith('ติดตัว') ? effect : `ติดตัว · ${effect}` };
}

/**
 * The origin card (GEN-090, Screens and Flows v2 §4k, board UI-E8): the start scenario the server rolled when the game
 * started (GEN-065), shown once on the way into Play, over the play room. Only its owner ever gets it.
 * Left: the card of the place where you woke up, its name, how rare the start is, the private story of the crossing and
 * the start button (the day you start on). Right: what you have now (the gift of the start, the starting statuses and
 * numbers, the companions you start with, if any). Karma is a word, never a number. Nothing to show (before the start, or
 * the Human GM) closes it.
 */
export function OriginCard({
  apiBaseUrl,
  token,
  onClose,
  onUnavailable = onClose,
}: {
  apiBaseUrl: string;
  token: string;
  /** The player read the card and pressed the start button. */
  onClose: () => void;
  /** There is no card to show now (not started, the Human GM, or the server did not answer): get out of the way of Play. */
  onUnavailable?: () => void;
}) {
  const titleId = useId();
  const [origin, setOrigin] = useState<OriginView>();
  const [character, setCharacter] = useState<CharacterView | null>(null);
  const [companions, setCompanions] = useState<CompanionView[]>([]);
  const [day, setDay] = useState<number | null>(null);
  const actions = useRef<HTMLDivElement>(null);
  // The start button takes focus when the card opens, but its ring stays off until the first key (the board draws none on the open card).
  const [quiet, setQuiet] = useState(true);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([originCall(apiBaseUrl, token), characterCall(apiBaseUrl, token, 'GET'), currentDay(apiBaseUrl, token), fetchCompanions(apiBaseUrl, token)]).then(([o, c, d, p]) => {
      if (cancelled) return;
      // The card is an extra on the way in: it never stands between the player and the play room.
      if (o.kind !== 'ok' || !o.origin) return onUnavailable();
      setOrigin(o.origin);
      if (c.kind === 'ok') setCharacter(c.character);
      setDay(d);
      if (p.kind === 'ok') setCompanions(p.data.companions);
    });
    return () => {
      cancelled = true;
    };
  }, [apiBaseUrl, token]);

  useEffect(() => {
    // Keyboard and screen-reader users land on the card's one action, not behind the veil.
    actions.current?.querySelector('button')?.focus();
  }, [origin]);

  const given = origin ? gift(origin.passive) : null;

  return (
    <div className="origin-veil">
      <FeedbackButton apiBaseUrl={apiBaseUrl} token={token} page="spawn" />
      <div className="origin-page" data-design="page">
        <div
          className="origin-card"
          data-design="origin-card"
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          onKeyDown={(e) => {
            setQuiet(false);
            if (e.key === 'Escape') onClose();
          }}
        >
          <header className="origin-card__head">
            <div className="origin-card__pic">
              {origin && <img className="origin-card__art" src={placeCard(origin.location.id) ?? keyart} alt={origin.location.name} />}
              {origin && <span className="origin-card__where">{origin.location.name}</span>}
              <span className="origin-card__private">
                <VisibilityBadge visibility="secret" /> เห็นคนเดียว
              </span>
            </div>
            <h2 id={titleId} className="origin-card__title">
              {origin ? origin.spawnLabel : 'จุดเกิดของคุณ'}
            </h2>
            {origin && <span className="origin-card__rarity">{rarityText(origin.rarity)}</span>}
          </header>

          {/* ISK-264: the head and the actions stay put; only this middle scrolls (a keyboard reaches it with Tab). */}
          <div className="origin-card__body" data-design="origin-body" role="region" tabIndex={0} aria-label="เรื่องจุดเกิด">
            {!origin && <Skeleton lines={5} label="กำลังเปิดการ์ดจุดเกิด…" />}
            {origin && (
              <div className="origin-card__story">
                {origin.narration ? (
                  <p>{origin.narration}</p>
                ) : (
                  <>
                    <p role="status">AI กำลังเขียนเรื่องการข้ามโลกของคุณ เปิดอ่านได้อีกครั้งในหน้าเล่น</p>
                    <div className="skeleton" aria-hidden="true">
                      <span className="skeleton__line" />
                      <span className="skeleton__line" />
                      <span className="skeleton__line" />
                    </div>
                  </>
                )}
              </div>
            )}
          </div>

          <div className="origin-card__actions" ref={actions} data-quiet={quiet || undefined}>
            <Divider />
            <Button variant="primary" onClick={onClose}>
              {day === null ? 'เริ่มเล่น' : `เริ่มวันที่ ${day}`}
            </Button>
          </div>
        </div>

        {origin && given && (
          <section className={companions.length > 0 ? 'origin-have' : 'origin-have origin-have--solo'} data-design="origin-have" aria-label="สิ่งที่เจ้ามีตอนนี้">
            <h2 className="origin-have__title">สิ่งที่เจ้ามีตอนนี้</h2>
            <div className="origin-have__box origin-have__gift">
              <GameIcon icon={null} label="" size={52} fallback={fallbackIcon({ triggerType: 'Passive' })} art={skillArt(given.name) ?? itemArt(given.name) ?? undefined} />
              <div className="origin-have__gift-text">
                <strong>{given.name}</strong>
                <div className="origin-have__help">{given.effect}</div>
              </div>
            </div>
            {character && (
              <div className="origin-have__box">
                <span className="origin-have__label">สถานะเริ่มต้น</span>
                {character.statuses.length > 0 && (
                  <ul aria-label="สถานะ" className="play-chips origin-have__chips">
                    {character.statuses.map((s) => (
                      <StatusChip key={s.label} status={s} />
                    ))}
                  </ul>
                )}
                <dl className="origin-have__facts">
                  <div>
                    <dt>เริ่มด้วย</dt>
                    <dd>
                      HP {character.hp.current}/{character.hp.max} · แรง {character.stamina.current}/{character.stamina.max} · เหรียญ {character.coins}
                    </dd>
                  </div>
                  <div>
                    <dt>ฉายาแรก</dt>
                    <dd>{origin.initialTitle}</dd>
                  </div>
                  {origin.illness && (
                    <div>
                      <dt>โรคเรื้อรัง</dt>
                      <dd>{origin.illness.treatmentsLeft > 0 ? `ต้องรักษาสำเร็จอีก ${origin.illness.treatmentsLeft} ครั้ง` : 'หายแล้ว'}</dd>
                    </div>
                  )}
                  <div>
                    <dt>ความประพฤติตอนนี้</dt>
                    <dd>{character.conduct}</dd>
                  </div>
                </dl>
              </div>
            )}
            {companions.length > 0 && (
              <div className="origin-have__box">
                <span className="origin-have__label">เพื่อนร่วมทาง</span>
                <ul aria-label="เพื่อนร่วมทาง" className="origin-have__party">
                  {companions.map((c) => (
                    <li key={c.ref} title={c.name}>
                      <Avatar name={c.name} size="lg" art={c.art} alt={c.name} />
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
