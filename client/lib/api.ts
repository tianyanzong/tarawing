// lib/api.ts — thin fetch wrapper. In dev, next.config.js rewrites /api/*
// to the Express server; in production set NEXT_PUBLIC_API_BASE to your
// deployed API origin (e.g. https://api.tarawing.app) and requests become
// absolute URLs instead.
import { getAdminToken, getUserToken } from './authStorage';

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

interface Options { timeoutMs?: number }

async function request<T>(path: string, opts: RequestInit = {}, useAdmin = false, { timeoutMs = TIMEOUT_MS }: Options = {}): Promise<T> {
  const t = useAdmin ? getAdminToken() : getUserToken();
  const headers: Record<string, string> = { 'Content-Type': 'application/json', ...(opts.headers as Record<string, string>) };
  if (t) headers.Authorization = `Bearer ${t}`;
  return answered(timeoutMs, async (signal) => {
    const res = await fetch(`${API_BASE}${path}`, { ...opts, headers, signal });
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
export async function serverLoad<T>(path: string): Promise<T | null> {
  const base = process.env.API_PROXY_TARGET || 'http://localhost:3301';
  const res = await fetch(`${base}${path}`, { cache: 'no-store', signal: AbortSignal.timeout(3000) });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`The API answered ${res.status} for ${path}`);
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
  del: <T>(path: string, admin = false) => request<T>(path, { method: 'DELETE' }, admin),
};

/** Downloads a binary response (e.g. the PDF export) and triggers a save-as. */
export async function downloadFile(path: string, filename: string): Promise<void> {
  const t = getUserToken();
  const headers: Record<string, string> = {};
  if (t) headers.Authorization = `Bearer ${t}`;
  const blob = await answered(DOWNLOAD_TIMEOUT_MS, async (signal) => {
    const res = await fetch(`${API_BASE}${path}`, { headers, signal });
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
