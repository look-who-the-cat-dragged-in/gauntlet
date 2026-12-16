/**
 * Unit tests for the December fixes that don't need a database:
 *   • the over/under starter list (every count equals its full ingredient list)
 *   • upgrading a stage made from the older list, without touching the GM's own items
 *   • the rock-truck counter with two people unloading at once
 *   • the stage-contract flag that lets Connections pause on the last group
 */
import { describe, expect, it, vi } from 'vitest';
import { INGREDIENT_FOODS } from '../src/stages/overunder/foods';
import { hasStaleStarters, NEW_RULE_SENTENCE, OLD_RULE_SENTENCE, upgradeStarterFoods } from '../src/stages/overunder/upgrade';
import type { OUItem } from '../src/stages/overunder/types';
import { createRockSync } from '../src/stages/rocks/sync';

/** The ids the first researched list shipped with — existing stages hold these, so none may disappear. */
const ORIGINAL_IDS = [
  'lays', 'fritos', 'triscuit', 'larabar', 'parm', 'kettle', 'tostitos', 'frank', 'haagen', 'coke', 'jif', 'spam', 'breyers', 'cholula',
  'nutella', 'peeps', 'mms', 'heinz', 'sriracha', 'cheezit', 'rxbar', 'hellmanns', 'pringles', 'wheatthins', 'skittles', 'snickers',
  'naturevalley', 'campbells', 'oreo', 'gatorade', 'coolwhip', 'twizzlers', 'newtons', 'velveeta', 'poptarts', 'doritos',
];

describe('over/under starter list (every ingredient counts)', () => {
  it('every count is exactly the length of its full ingredient list', () => {
    for (const food of INGREDIENT_FOODS) {
      expect(food.list.length, food.id).toBeGreaterThan(0);
      expect(food.count, food.id).toBe(food.list.length);
    }
  });
  it('lists contain no blank or repeated ingredients', () => {
    for (const food of INGREDIENT_FOODS) {
      const names = food.list.map((x) => x.trim().toLowerCase());
      expect(names.every(Boolean), food.id).toBe(true);
      expect(new Set(names).size, `${food.id} repeats an ingredient`).toBe(names.length);
    }
  });
  it('keeps every original id so existing stages can be upgraded in place', () => {
    const ids = new Set(INGREDIENT_FOODS.map((x) => x.id));
    for (const id of ORIGINAL_IDS) expect(ids.has(id), id).toBe(true);
  });
  it('every food is checked, sourced, and has a margin that grows with the list', () => {
    for (const food of INGREDIENT_FOODS) {
      expect(food.source).toBe('checked');
      expect(food.ref.length).toBeGreaterThan(3);
      expect(food.margin).toBeGreaterThanOrEqual(2);
      if (food.count >= 20) expect(food.margin, food.id).toBeGreaterThanOrEqual(3);
    }
  });
  it('the corrected headline numbers', () => {
    const by = Object.fromEntries(INGREDIENT_FOODS.map((x) => [x.id, x.count]));
    // A few that were badly undercounted under the old "brackets count as one" rule.
    expect(by.mms).toBe(24);
    expect(by.cheezit).toBe(21);
    expect(by.doritos).toBe(34);
    expect(by.poptarts).toBe(34);
    expect(by.lays).toBe(6);
  });
});

describe('upgrading a stage made from the older list', () => {
  const oldItems: OUItem[] = [
    { id: 'mms', name: 'M&M’s Milk Chocolate', count: 7, note: 'old note', margin: 2, source: 'label', image: { path: 'media/mms.jpg' } as never },
    { id: 'lays', name: 'Lay’s Classic potato chips', count: 3, note: 'Potatoes, oil, salt. That’s it.', margin: 2, source: 'label' },
    { id: 'mine', name: 'Grandma’s fudge', count: 4, note: 'butter, sugar, cocoa, love' },
  ];
  const cfg = {
    public: { body: `Health-food expert, are we? Ten in a row. ${OLD_RULE_SENTENCE}`, mode: 'line' as const, streak: 10, unit: 'ingredients' },
    secret: { items: oldItems, margin: 2 },
  };

  it('spots the stale copy', () => {
    expect(hasStaleStarters(oldItems)).toBe(true);
    expect(hasStaleStarters([oldItems[2]])).toBe(false);
  });
  it('refreshes starter facts, keeps pictures and the GM’s own items, swaps the rule sentence', () => {
    const r = upgradeStarterFoods(cfg);
    const [mms, lays, mine] = r.config.secret.items;
    expect(r.refreshed).toBe(2);
    expect(r.custom).toBe(1);
    expect(r.bodyUpdated).toBe(true);
    expect(r.config.public.body).toContain(NEW_RULE_SENTENCE);
    expect(r.config.public.body).not.toContain(OLD_RULE_SENTENCE);
    expect(mms.count).toBe(24);
    expect(mms.list).toHaveLength(24);
    expect(mms.image).toEqual({ path: 'media/mms.jpg' }); // their picture survives
    expect(lays.count).toBe(6);
    expect(mine).toBe(oldItems[2]); // untouched, same object
    expect(r.changes).toEqual([
      { name: 'M&M’s Milk Chocolate', from: 7, to: 24 },
      { name: 'Lay’s Classic potato chips', from: 3, to: 6 },
    ]);
    expect(hasStaleStarters(r.config.secret.items)).toBe(false);
  });
  it('leaves instructions the GM rewrote alone', () => {
    const r = upgradeStarterFoods({ ...cfg, public: { ...cfg.public, body: 'My own words.' } });
    expect(r.bodyUpdated).toBe(false);
    expect(r.config.public.body).toBe('My own words.');
  });
  it('does not mutate what it was given', () => {
    const before = JSON.stringify(cfg);
    upgradeStarterFoods(cfg);
    expect(JSON.stringify(cfg)).toBe(before);
  });
});

/**
 * A tiny stand-in for act_rocks: one team total, a per-person rate limit
 * (2 + 4/s, like the SQL) and a cap at the truck's size.
 */
function fakeServer(count: number) {
  let total = 0;
  const last = new Map<string, number>();
  let now = 0;
  return {
    advance: (ms: number) => (now += ms),
    total: () => total,
    sender: (who: string) => async (action: 'unload' | 'start', payload?: { n: number }) => {
      if (action === 'start') return { ok: true, unloaded: total };
      const n = payload?.n ?? 0;
      const allow = Math.max(0, Math.min(n, 2 + Math.floor(((now - (last.get(who) ?? now - 5000)) / 1000) * 4), count - total));
      total += allow;
      last.set(who, now);
      return { ok: true, unloaded: total, accepted: allow };
    },
  };
}

describe('rock truck counter (two people at once)', () => {
  it('teammates’ rocks come off the heap and never come back while my batches are in flight', async () => {
    const server = fakeServer(40);
    const seenA: number[] = [];
    const a = createRockSync({ count: 40, initialTotal: 0, send: server.sender('a'), onChange: (s) => seenA.push(s.others), isVisible: () => true });
    const b = createRockSync({ count: 40, initialTotal: 0, send: server.sender('b'), onChange: () => {}, isVisible: () => true });
    for (let round = 0; round < 8; round++) {
      a.add(2);
      b.add(3);
      server.advance(1000);
      await b.flush();
      await a.flush();
      await a.poll();
    }
    // Everyone's rocks are counted once…
    expect(server.total()).toBe(40);
    expect(a.snapshot().pending + b.snapshot().pending).toBe(0);
    // …A's view of "everyone else" only ever grew (that's what stops rocks reappearing)…
    for (let i = 1; i < seenA.length; i++) expect(seenA[i]).toBeGreaterThanOrEqual(seenA[i - 1]);
    // …and lands exactly on B's share.
    expect(a.snapshot().others).toBe(24);
  });

  it('drops queued rocks once the truck is already empty (a teammate got them)', async () => {
    const server = fakeServer(5);
    const a = createRockSync({ count: 5, initialTotal: 0, send: server.sender('a'), onChange: () => {}, isVisible: () => true });
    const b = createRockSync({ count: 5, initialTotal: 0, send: server.sender('b'), onChange: () => {}, isVisible: () => true });
    b.add(5);
    server.advance(2000);
    await b.flush();
    a.add(2); // A grabbed two that B had already taken on their screen
    server.advance(2000);
    expect(await a.flush()).toBe(true);
    expect(a.snapshot()).toMatchObject({ pending: 0, total: 5 });
  });

  it('stops talking to the server once a teammate has solved the stage', async () => {
    const send = vi.fn(async () => ({ ok: true, already: true, solved: false }));
    const a = createRockSync({ count: 5, initialTotal: 0, send, onChange: () => {}, isVisible: () => true });
    await a.poll();
    a.add(1);
    await a.flush();
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('backs off after a failed request instead of retrying every second', async () => {
    vi.useFakeTimers();
    try {
      const send = vi.fn(async () => {
        throw new Error('offline');
      });
      const a = createRockSync({ count: 5, initialTotal: 0, send, onChange: () => {}, isVisible: () => true, tickMs: 100, pollMs: 100 });
      a.start();
      await vi.advanceTimersByTimeAsync(150);
      expect(send).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(3000); // still inside the back-off
      expect(send).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(8000);
      expect(send.mock.calls.length).toBeGreaterThan(1);
      a.stop();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('stage contract', () => {
  it('Connections waits for Continue; quick stages keep the automatic solved screen', async () => {
    const { default: connections } = await import('../src/stages/connections/index');
    const { default: rocks } = await import('../src/stages/rocks/index');
    expect(connections.holdsSolve).toBe(true);
    expect(rocks.holdsSolve).toBeUndefined();
  });
});
