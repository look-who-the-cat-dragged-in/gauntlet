import { BACKEND, SUPABASE_KEY, SUPABASE_URL } from '../../config';
import { createLocalBackend } from './local';
import { createSupabaseBackend } from './supabase';
import type { Backend } from './types';

export { ApiError, type AdminSession, type Backend } from './types';

let instance: Backend | null = null;

export function backend(): Backend {
  if (!instance) {
    if (BACKEND === 'supabase') instance = createSupabaseBackend(SUPABASE_URL, SUPABASE_KEY);
    else if (BACKEND === 'local') instance = createLocalBackend();
    else throw new Error('Backend is not configured');
  }
  return instance;
}

export function mediaUrl(path: string | null | undefined): string {
  if (!path) return '';
  if (/^(https?:|data:|blob:)/.test(path)) return path;
  return backend().media.url(path);
}
