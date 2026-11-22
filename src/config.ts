/**
 * Build-time configuration. On GitHub Pages these come from repository
 * variables (see .github/workflows/deploy.yml). Without them, `npm run dev`
 * runs against the local sandbox backend.
 */
const env = import.meta.env;

export const SUPABASE_URL: string = (env.VITE_SUPABASE_URL ?? '').trim().replace(/\/+$/, '');
export const SUPABASE_KEY: string = (env.VITE_SUPABASE_ANON_KEY ?? '').trim();

/** URL segment of the control panel. Change it with the ADMIN_PATH repo variable. */
export const ADMIN_PATH: string = ((env.VITE_ADMIN_PATH ?? '').trim().replace(/^\/+|\/+$/g, '') || 'control').toLowerCase();

export type BackendKind = 'supabase' | 'local' | 'unconfigured';

export const BACKEND: BackendKind =
  SUPABASE_URL && SUPABASE_KEY ? 'supabase' : env.DEV || env.VITE_BACKEND === 'local' ? 'local' : 'unconfigured';

export const BASE_URL: string = env.BASE_URL;
