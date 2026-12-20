/**
 * ISK-244: the rooms-per-IP-per-day override read from CREATE_LIMIT_PER_DAY.
 * It exists only so the e2e run (every browser is 127.0.0.1) can raise the limit, so it is ignored when
 * NODE_ENV=production: nobody can loosen the real limit by setting it on the host. Undefined = the default (5).
 */
export function resolveCreateLimitPerDay(env: NodeJS.ProcessEnv): number | undefined {
  if (env.NODE_ENV === 'production') return undefined;
  const text = env.CREATE_LIMIT_PER_DAY?.trim();
  if (!text) return undefined;
  const value = Number(text);
  if (!(Number.isInteger(value) && value > 0)) {
    throw new Error(`CREATE_LIMIT_PER_DAY must be a whole number above 0, got "${text}"`);
  }
  return value;
}
