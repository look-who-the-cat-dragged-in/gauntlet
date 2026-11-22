import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { ApiError, toApiError, type AdminSession, type Backend } from './types';

const BUCKET = 'stage-media';

export function createSupabaseBackend(url: string, key: string): Backend {
  const client: SupabaseClient = createClient(url, key, {
    auth: { persistSession: true, autoRefreshToken: true, storageKey: 'gauntlet.gm.auth', detectSessionInUrl: false },
  });

  const toSession = (s: { user: { id: string; email?: string | null } } | null): AdminSession | null =>
    s ? { userId: s.user.id, email: s.user.email ?? '' } : null;

  return {
    kind: 'supabase',
    async rpc<T>(fn: string, args: Record<string, unknown> = {}) {
      let res;
      try {
        res = await client.rpc(fn, args);
      } catch (err) {
        throw toApiError(err);
      }
      if (res.error) throw toApiError(res.error);
      return res.data as T;
    },
    admin: {
      async session() {
        const { data } = await client.auth.getSession();
        return toSession(data.session);
      },
      async signIn(email, password) {
        const { data, error } = await client.auth.signInWithPassword({ email, password });
        if (error || !data.session) throw new ApiError('invalid_login', error?.message);
        return toSession(data.session)!;
      },
      async signOut() {
        await client.auth.signOut();
      },
      onChange(cb) {
        const { data } = client.auth.onAuthStateChange((_event, session) => cb(toSession(session)));
        return () => data.subscription.unsubscribe();
      },
    },
    media: {
      async upload(file, ext) {
        const path = `media/${crypto.randomUUID()}.${ext}`;
        const { error } = await client.storage.from(BUCKET).upload(path, file, {
          cacheControl: '31536000',
          contentType: file.type || undefined,
          upsert: false,
        });
        if (error) throw new ApiError('upload_failed', error.message);
        return path;
      },
      url(path) {
        return client.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
      },
      async remove(paths) {
        if (paths.length) await client.storage.from(BUCKET).remove(paths);
      },
    },
  };
}
