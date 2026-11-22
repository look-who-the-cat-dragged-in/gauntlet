import { safeSession, safeStorage } from '../lib/storage';

const KEY = 'gauntlet.session';
const PREVIEW_KEY = 'gauntlet.preview';

export interface PlayerSession {
  token: string;
  preview: boolean;
}

/** Hand a preview token to a new tab without putting it in the URL. */
export function stashPreviewToken(token: string): string {
  const nonce = Math.random().toString(36).slice(2, 10);
  safeStorage.set(`${PREVIEW_KEY}.${nonce}`, token);
  return nonce;
}

export function loadSession(): PlayerSession | null {
  const params = new URLSearchParams(window.location.search);
  const nonce = params.get('preview');
  if (nonce) {
    const token = safeStorage.get(`${PREVIEW_KEY}.${nonce}`);
    if (token) {
      safeStorage.remove(`${PREVIEW_KEY}.${nonce}`);
      safeSession.set(PREVIEW_KEY, token);
    }
    const kept = safeSession.get(PREVIEW_KEY);
    if (kept) return { token: kept, preview: true };
  }
  const token = safeStorage.get(KEY);
  return token ? { token, preview: false } : null;
}

export function saveSession(token: string) {
  safeStorage.set(KEY, token);
}

export function clearSession(preview: boolean) {
  if (preview) safeSession.remove(PREVIEW_KEY);
  else safeStorage.remove(KEY);
}
