import type { AdminSession } from '../lib/backend';

/**
 * What the control panel should do when the sign-in library reports the
 * session (it does so on load, on sign-in/out, every time the tab comes back
 * into view, and on its hourly quiet refresh).
 *
 *   'set'    first report: remember who's signed in, nothing cached to clear
 *   'ignore' same person as before: change nothing (this is the common case —
 *            rebuilding here is what used to wipe half-typed messages and
 *            unsaved stage edits whenever you switched tabs)
 *   'reset'  someone else, or signed out: clear the cached GM data and rebuild
 */
export type AuthChange = 'set' | 'ignore' | 'reset';

export function authChange(prev: AdminSession | null | undefined, next: AdminSession | null): AuthChange {
  if (prev === undefined) return 'set';
  const same = (prev?.userId ?? null) === (next?.userId ?? null) && (prev?.email ?? null) === (next?.email ?? null);
  return same ? 'ignore' : 'reset';
}
