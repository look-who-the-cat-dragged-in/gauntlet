import { useEffect, useRef, useState } from 'react';

/** How long a freshly solved object plays its "opening" / "carried off" animation. */
export const JUST_SOLVED_MS = 1600;

/**
 * Ids that are solved now but weren't in `before` (the ones that changed
 * since the last look). Pure, so it's easy to test.
 */
export function newlySolved(before: ReadonlySet<string>, items: readonly { id: string; solved: boolean }[]): string[] {
  return items.filter((x) => x.solved && !before.has(x.id)).map((x) => x.id);
}

/**
 * Objects that got solved while this board was on screen, for a short
 * while — so the board can animate the change (the safe swinging open, the
 * painting being carried off) instead of it just snapping. Things that were
 * already solved when the board first appeared never animate.
 */
export function useJustSolved(items: readonly { id: string; solved: boolean }[]): ReadonlySet<string> {
  const seen = useRef<Set<string> | null>(null);
  const [fresh, setFresh] = useState<ReadonlySet<string>>(() => new Set());
  const ids = items.filter((x) => x.solved).map((x) => x.id).sort().join('|');

  useEffect(() => {
    const solvedNow = new Set(ids ? ids.split('|') : []);
    if (seen.current == null) {
      seen.current = solvedNow; // first look: nothing animates
      return;
    }
    const added = newlySolved(seen.current, items);
    seen.current = solvedNow;
    if (!added.length) return;
    setFresh((f) => new Set([...f, ...added]));
    const t = window.setTimeout(() => setFresh((f) => new Set([...f].filter((id) => !added.includes(id)))), JUST_SOLVED_MS);
    return () => window.clearTimeout(t);
    // `ids` captures everything about `items` this cares about.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids]);

  return fresh;
}
