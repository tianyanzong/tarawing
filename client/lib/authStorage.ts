// The sign-in itself is a cookie that scripts cannot read. This keeps only that
// somebody is signed in, and until when: useless to whoever might read it.
export type Who = 'user' | 'admin';

export const sessionKey = (who: Who) => `tarawing_${who}_session`;
/** Set while the server has not yet been told that somebody signed out. */
const leavingKey = (who: Who) => `tarawing_${who}_leaving`;
// Earlier versions kept the sign-in itself here.
const OLD_TOKENS = ['tarawing_token', 'tarawing_admin_token'];

const storage = () => (typeof window === 'undefined' ? null : window.localStorage);

export const hasSession = (who: Who) => Boolean(storage()?.getItem(sessionKey(who)));

/** When the sign-in ends, in milliseconds; null when that is not known. */
export function sessionEnd(who: Who) {
  const end = Number(storage()?.getItem(sessionKey(who)));
  return Number.isFinite(end) && end > 0 ? end : null;
}

export function keepSession(who: Who, expiresAt: number) {
  storage()?.setItem(sessionKey(who), String(expiresAt));
  storage()?.removeItem(leavingKey(who));
}

export const dropSession = (who: Who) => storage()?.removeItem(sessionKey(who));

export const isLeaving = (who: Who) => Boolean(storage()?.getItem(leavingKey(who)));
export function setLeaving(who: Who, leaving: boolean) {
  if (leaving) storage()?.setItem(leavingKey(who), '1');
  else storage()?.removeItem(leavingKey(who));
}

export const dropOldTokens = () => OLD_TOKENS.forEach((key) => storage()?.removeItem(key));
