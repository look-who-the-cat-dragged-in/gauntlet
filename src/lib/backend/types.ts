/** A failed API call. `code` is the stable error code raised by the database (e.g. "session_replaced"). */
export class ApiError extends Error {
  readonly code: string;
  constructor(code: string, message?: string) {
    super(message ?? code);
    this.name = 'ApiError';
    this.code = code;
  }
}

export interface AdminSession {
  userId: string;
  email: string;
}

/**
 * Everything the app needs from a backend. Implemented by Supabase in
 * production and by a PGlite sandbox in `npm run dev`; both run the same SQL.
 */
export interface Backend {
  readonly kind: 'supabase' | 'local';
  rpc<T = unknown>(fn: string, args?: Record<string, unknown>): Promise<T>;
  readonly admin: {
    session(): Promise<AdminSession | null>;
    signIn(email: string, password: string): Promise<AdminSession>;
    signOut(): Promise<void>;
    onChange(cb: (session: AdminSession | null) => void): () => void;
  };
  readonly media: {
    /** Upload a file; resolves to its storage path ("media/<uuid>.<ext>"). */
    upload(file: Blob, ext: string): Promise<string>;
    url(path: string): string;
    remove(paths: string[]): Promise<void>;
  };
}

/** Map database / transport errors to stable codes the UI can rely on. */
export function toApiError(err: unknown): ApiError {
  if (err instanceof ApiError) return err;
  const e = err as { message?: string; code?: string };
  const message = String(e?.message ?? err ?? 'unknown_error');
  if (/^[a-z_]+$/.test(message)) return new ApiError(message);
  if (/permission denied/i.test(message)) return new ApiError('forbidden', message);
  if (/failed to fetch|networkerror|load failed|network request failed/i.test(message)) return new ApiError('network', message);
  if (/could not find the function|PGRST202/i.test(message)) return new ApiError('schema_missing', message);
  return new ApiError('unknown_error', message);
}
