// lib/api.ts — thin fetch wrapper. In dev, next.config.js rewrites /api/*
// to the Express server; in production set NEXT_PUBLIC_API_BASE to your
// deployed API origin (e.g. https://api.tarawing.app) and requests become
// absolute URLs instead.
import { hasSession, isLeaving, setLeaving, type Who } from './authStorage';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || '';

// Longer than the server's own limits for the slowest thing a request waits for.
const TIMEOUT_MS = 30_000;
const DOWNLOAD_TIMEOUT_MS = 60_000;

/** `status` is 0 when no answer came: offline, unreachable or too slow. */
export class ApiError extends Error {
  status: number;
  details?: unknown;
  constructor(message: string, status: number, details?: unknown) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

/** Runs a request and reads its body within the time given; says plainly why no answer came. */
async function answered<T>(timeoutMs: number, send: (signal: AbortSignal) => Promise<T>): Promise<T> {
  // Not AbortSignal.timeout: older phones do not have it.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await send(controller.signal);
  } catch (e) {
    if (e instanceof ApiError) throw e;
    if (controller.signal.aborted) {
      throw new ApiError('The server took too long to answer. Try again in a moment.', 0, { code: 'TIMEOUT' });
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      throw new ApiError('You are offline. Check your connection, then try again.', 0, { code: 'OFFLINE' });
    }
    throw new ApiError('The server could not be reached. Check your connection, then try again.', 0, { code: 'UNREACHABLE' });
  } finally {
    clearTimeout(timer);
  }
}

interface Options {
  timeoutMs?: number;
  /** For signing in and registering: the answer brings the cookie. */
  startsSession?: boolean;
}

// The server takes a change from a signed-in browser only with this header, which a
// page of another site cannot send.
const OUR_HEADERS = { 'X-Tarawing-Client': 'web' };

/** The sign-in cookie goes along only while somebody is signed in here. */
const credentials = (withCookie: boolean): RequestCredentials => {
  if (!withCookie) return 'omit';
  return API_BASE ? 'include' : 'same-origin';
};

let ending: Promise<void> = Promise.resolve();

/** Has the server take the cookie back. Without an answer it stays noted, for the next page to try. */
export function endSession(who: Who) {
  setLeaving(who, true);
  ending = answered(TIMEOUT_MS, (signal) => fetch(`${API_BASE}/api/${who === 'admin' ? 'admin' : 'auth'}/logout`, {
    method: 'POST', headers: OUR_HEADERS, credentials: credentials(true), signal, keepalive: true,
  })).then((res) => { if (res.ok) setLeaving(who, false); }).catch(() => {});
}

/** Tries again to end a sign-in that the server did not hear about. */
export function finishLeaving(who: Who) {
  if (isLeaving(who) && !hasSession(who)) endSession(who);
}

async function request<T>(path: string, opts: RequestInit = {}, useAdmin = false, { timeoutMs = TIMEOUT_MS, startsSession = false }: Options = {}): Promise<T> {
  const headers = { 'Content-Type': 'application/json', ...OUR_HEADERS, ...(opts.headers as Record<string, string>) };
  // A sign-out still on its way must not take the new cookie with it.
  if (startsSession) await ending;
  const withCookie = startsSession || hasSession(useAdmin ? 'admin' : 'user');
  return answered(timeoutMs, async (signal) => {
    const res = await fetch(`${API_BASE}${path}`, { ...opts, headers, credentials: credentials(withCookie), signal });
    const body = await res.json().catch((e) => {
      // Cut off while reading is no answer; a body that is not JSON is an empty one.
      if (signal.aborted) throw e;
      return {};
    });
    if (!res.ok) throw new ApiError(body.error || `Request failed (${res.status})`, res.status, body.details);
    return body.data as T;
  });
}

/**
 * What a page built on the server is about, asked of the API directly and signed
 * out. Null when it does not exist; throws when the API cannot answer, so the
 * page is an error and not an empty page that search engines would keep.
 */
export async function serverLoad<T>(path: string, headers?: Record<string, string>): Promise<T | null> {
  const base = process.env.API_PROXY_TARGET || 'http://localhost:3301';
  const res = await fetch(`${base}${path}`, { cache: 'no-store', headers, signal: AbortSignal.timeout(3000) });
  if (res.status === 404) return null;
  if (!res.ok) throw new ApiError(`The API answered ${res.status} for ${path}`, res.status);
  return (await res.json()).data as T;
}

/** For what a page can do without, such as its title: null when the API cannot answer. */
export const serverGet = <T>(path: string): Promise<T | null> => serverLoad<T>(path).catch(() => null);

/** The address of an image the API names by path; a chosen file's data: address stays as it is. */
export const imageUrl = (src: string) => (src.startsWith('/api/') ? `${API_BASE}${src}` : src);

export const api = {
  get: <T>(path: string, admin = false, options?: Options) => request<T>(path, { method: 'GET' }, admin, options),
  post: <T>(path: string, body?: unknown, admin = false, options?: Options) => request<T>(path, { method: 'POST', body: body ? JSON.stringify(body) : undefined }, admin, options),
  put: <T>(path: string, body?: unknown, admin = false) => request<T>(path, { method: 'PUT', body: body ? JSON.stringify(body) : undefined }, admin),
  del: <T>(path: string, admin = false, body?: unknown) => request<T>(path, { method: 'DELETE', body: body ? JSON.stringify(body) : undefined }, admin),
};

/** Downloads a binary response (e.g. the PDF export) and triggers a save-as. */
export async function downloadFile(path: string, filename: string): Promise<void> {
  const blob = await answered(DOWNLOAD_TIMEOUT_MS, async (signal) => {
    const res = await fetch(`${API_BASE}${path}`, { headers: OUR_HEADERS, credentials: credentials(hasSession('user')), signal });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new ApiError(body.error || `Download failed (${res.status})`, res.status);
    }
    return res.blob();
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
