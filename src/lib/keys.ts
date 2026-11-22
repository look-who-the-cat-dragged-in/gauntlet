/**
 * True when a global keyboard shortcut should stand down: the user is typing
 * in a field, or a dialog/overlay (e.g. the "Solved" screen) has focus.
 */
export function shouldIgnoreKey(e: KeyboardEvent): boolean {
  if (e.metaKey || e.ctrlKey || e.altKey) return true;
  const t = e.target as HTMLElement | null;
  if (!t || typeof t.closest !== 'function') return false;
  return !!t.closest('input, textarea, select, [contenteditable="true"], [role="dialog"], [role="alertdialog"]');
}
