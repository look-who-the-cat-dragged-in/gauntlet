import { INGREDIENT_FOODS } from './foods';
import type { OUItem, OUPublic, OUSecret } from './types';

/**
 * Upgrading a stage that was made from an older starter list.
 * ─────────────────────────────────────────────────────────────────────────
 * A stage keeps its own copy of the food list (it was copied out of the
 * template when the stage was created), so fixing foods.ts alone doesn't
 * change a stage that already exists — and a stage can't simply be re-made
 * without losing the team's progress on it. This rewrites the starter
 * foods INSIDE an existing config instead:
 *
 *   • items whose id matches a starter food get its current count, full
 *     ingredient list, note, margin and source — but keep the stage's own
 *     picture (and anything else the GM added);
 *   • items the GM wrote themselves are left exactly as they are;
 *   • the instructions sentence explaining the OLD counting rule is swapped
 *     for the new one, but only if it's still word-for-word the original —
 *     instructions the GM rewrote are left alone.
 *
 * Pure: takes a config, returns a new one plus a summary for the dialog.
 */

/** The counting-rule sentence the original templates shipped with. */
export const OLD_RULE_SENTENCE = '(We count each ingredient on the label once — the bits in brackets are part of the one before them.)';

/** The rule as it stands now (see the long comment at the top of foods.ts). */
export const NEW_RULE_SENTENCE =
  '(We count **every** ingredient on the label, the way an allergy-parent would: everything inside brackets counts, and so does every “and/or” option.)';

export interface UpgradeChange {
  name: string;
  from: number;
  to: number;
}

export interface UpgradeResult {
  config: { public: OUPublic; secret: OUSecret };
  /** Starter foods that were refreshed (whether or not their number moved). */
  refreshed: number;
  /** The subset whose number changed, for the dialog. */
  changes: UpgradeChange[];
  /** Items the GM wrote themselves (left untouched). */
  custom: number;
  /** Whether the instructions sentence was updated. */
  bodyUpdated: boolean;
}

const STARTERS = new Map(INGREDIENT_FOODS.map((x) => [x.id, x]));

/** True when the stage holds at least one starter food that differs from the current list. */
export function hasStaleStarters(items: OUItem[] | undefined): boolean {
  return (items ?? []).some((it) => {
    const cur = STARTERS.get(it.id);
    return !!cur && (it.count !== cur.count || it.note !== cur.note || JSON.stringify(it.list ?? null) !== JSON.stringify(cur.list));
  });
}

export function upgradeStarterFoods(config: { public: OUPublic; secret: OUSecret }): UpgradeResult {
  const changes: UpgradeChange[] = [];
  let refreshed = 0;
  let custom = 0;
  const items = (config.secret.items ?? []).map((it): OUItem => {
    const cur = STARTERS.get(it.id);
    if (!cur) {
      custom += 1;
      return it;
    }
    refreshed += 1;
    if (it.count !== cur.count) changes.push({ name: cur.name, from: it.count, to: cur.count });
    // Starter data wins for the facts; the stage keeps its own picture.
    return { ...it, name: cur.name, count: cur.count, note: cur.note, margin: cur.margin, source: cur.source, list: [...cur.list], ref: cur.ref };
  });
  const body = config.public.body ?? '';
  const bodyUpdated = body.includes(OLD_RULE_SENTENCE);
  return {
    config: {
      public: bodyUpdated ? { ...config.public, body: body.replace(OLD_RULE_SENTENCE, NEW_RULE_SENTENCE) } : config.public,
      secret: { ...config.secret, items },
    },
    refreshed,
    changes,
    custom,
    bodyUpdated,
  };
}
