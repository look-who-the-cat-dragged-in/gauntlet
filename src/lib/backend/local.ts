import { BASE_URL } from '../../config';
import { safeStorage } from '../storage';
import { ApiError, toApiError, type AdminSession, type Backend } from './types';

const KEY = 'gauntlet.local.gm';
const root = `${BASE_URL.replace(/\/$/, '')}/__local`;

interface Stored extends AdminSession {
  token: string;
}

/** Talks to the PGlite sandbox served by the Vite dev server (dev/localBackend.ts). */
export function createLocalBackend(): Backend {
  const listeners = new Set<(s: AdminSession | null) => void>();
  const read = (): Stored | null => {
    const raw = safeStorage.get(KEY);
    try {
      return raw ? (JSON.parse(raw) as Stored) : null;
    } catch {
      return null;
    }
  };
  const emit = () => {
    const s = read();
    listeners.forEach((cb) => cb(s ? { userId: s.userId, email: s.email } : null));
  };

  async function post<T>(path: string, body: unknown, headers: Record<string, string> = {}): Promise<T> {
    let res: Response;
    try {
      res = await fetch(`${root}${path}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...headers },
        body: JSON.stringify(body),
      });
    } catch (err) {
      throw toApiError(err);
    }
    const json = (await res.json().catch(() => ({}))) as { data?: T; error?: { message: string } };
    if (!res.ok || json.error) throw toApiError(json.error ?? { message: `HTTP ${res.status}` });
    return json.data as T;
  }

  return {
    kind: 'local',
    rpc<T>(fn: string, args: Record<string, unknown> = {}) {
      const s = read();
      return post<T>('/rpc', { fn, args }, s ? { 'x-local-gm': s.token } : {});
    },
    admin: {
      async session() {
        const s = read();
        return s ? { userId: s.userId, email: s.email } : null;
      },
      async signIn(email, password) {
        try {
          const s = await post<Stored>('/auth', { email, password });
          safeStorage.set(KEY, JSON.stringify(s));
          emit();
          return { userId: s.userId, email: s.email };
        } catch (err) {
          throw new ApiError('invalid_login', (err as Error).message);
        }
      },
      async signOut() {
        safeStorage.remove(KEY);
        emit();
      },
      onChange(cb) {
        listeners.add(cb);
        return () => listeners.delete(cb);
      },
    },
    media: {
      async upload(file, ext) {
        const s = read();
        const res = await fetch(`${root}/media?ext=${encodeURIComponent(ext)}`, {
          method: 'POST',
          headers: { 'content-type': file.type || 'application/octet-stream', ...(s ? { 'x-local-gm': s.token } : {}) },
          body: file,
        });
        const json = (await res.json().catch(() => ({}))) as { data?: string; error?: { message: string } };
        if (!res.ok || !json.data) throw new ApiError('upload_failed', json.error?.message);
        return json.data;
      },
      url(path) {
        return `${root}/media/${path}`;
      },
      async remove(paths) {
        const s = read();
        if (paths.length) await post('/media-delete', { paths }, s ? { 'x-local-gm': s.token } : {});
      },
    },
  };
}
