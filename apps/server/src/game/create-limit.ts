import type { Clock } from '../auth/join.ts';

const DAY = 86_400_000;
/** Asia/Bangkok is UTC+7 all year (no daylight saving). */
const BANGKOK_OFFSET = 7 * 3_600_000;

/** ISK-244: rooms one client IP may create per day (Asia/Bangkok day, from 00:00). */
export const CREATE_LIMIT_PER_DAY = 5;
export const CREATE_LIMIT_MESSAGE = 'สร้างห้องครบ 5 ห้องของวันนี้แล้ว ลองใหม่พรุ่งนี้';

/** The Bangkok day number of `t` (days since 1970-01-01 there). */
const bangkokDay = (t: number) => Math.floor((t + BANGKOK_OFFSET) / DAY);
/** Epoch ms of 00:00 Bangkok on the day after `t`. */
export const nextBangkokMidnight = (t: number) => (bangkokDay(t) + 1) * DAY - BANGKOK_OFFSET;

export type CreateLimitCheck = { kind: 'ok' } | { kind: 'limit'; retryAt: number };

/**
 * ISK-244: counts the rooms each client IP created today, in memory (a restart starts the count again, accepted).
 * `take` reserves one before creating (so parallel requests cannot slip past the limit); `refund` gives it back
 * when the create is refused after all (409), so only a room really created counts.
 * `perDay`: tests that create more rooms from one address raise it.
 */
export function createLimiter(now: Clock, perDay: number = CREATE_LIMIT_PER_DAY) {
  const counts = new Map<string, { day: number; n: number }>();
  const today = (ip: string, day: number) => {
    const entry = counts.get(ip);
    return entry && entry.day === day ? entry.n : 0;
  };
  return {
    take(ip: string): CreateLimitCheck {
      const t = now();
      const day = bangkokDay(t);
      const n = today(ip, day);
      if (n >= perDay) return { kind: 'limit', retryAt: nextBangkokMidnight(t) };
      // Older days' entries are dropped, so the map holds only today's addresses.
      for (const [key, entry] of counts) if (entry.day !== day) counts.delete(key);
      counts.set(ip, { day, n: n + 1 });
      return { kind: 'ok' };
    },
    refund(ip: string): void {
      const entry = counts.get(ip);
      if (entry && entry.n > 0) entry.n -= 1;
    },
  };
}
