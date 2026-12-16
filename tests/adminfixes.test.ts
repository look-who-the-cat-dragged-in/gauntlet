/**
 * Control-panel fixes:
 *   • switching tabs (the sign-in library re-announcing the same login) no
 *     longer rebuilds the panel and wipes what you were typing
 *   • "Send a message" keeps a draft until it's sent
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { authChange } from '../src/admin/authChange';
import { clearDraft, DRAFT_MAX_AGE_MS, draftKey, loadDraft, saveDraft } from '../src/admin/components/messageDraft';

const gm = { userId: 'u1', email: 'gm@example.com' };

describe('auth announcements', () => {
  it('the same person re-announced (tab refocus, token refresh) changes nothing', () => {
    expect(authChange(gm, { ...gm })).toBe('ignore');
  });
  it('first report just records the session', () => {
    expect(authChange(undefined, gm)).toBe('set');
    expect(authChange(undefined, null)).toBe('set');
  });
  it('signing out, or someone else signing in, resets', () => {
    expect(authChange(gm, null)).toBe('reset');
    expect(authChange(gm, { userId: 'u2', email: 'x@example.com' })).toBe('reset');
    expect(authChange(null, gm)).toBe('reset');
  });
});

describe('message drafts', () => {
  // A tiny in-memory localStorage (tests run without a browser).
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    (globalThis as { window?: unknown }).window = {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => void store.set(k, v),
        removeItem: (k: string) => void store.delete(k),
      },
    };
  });
  afterEach(() => {
    delete (globalThis as { window?: unknown }).window;
  });

  it('one draft per place you compose from', () => {
    expect(draftKey()).toBe('all');
    expect(draftKey('p1')).toBe('player:p1');
    expect(draftKey(undefined, 't1')).toBe('team:t1');
  });
  it('round-trips what you typed, who it is to, and the kind', () => {
    saveDraft('all', { body: '{player}, the rocks miss you', kind: 'taunt', stageMode: 'viewing', to: ['p1', 'p2'] }, 1000);
    expect(loadDraft('all', 2000)).toEqual({ body: '{player}, the rocks miss you', kind: 'taunt', stageMode: 'viewing', to: ['p1', 'p2'], at: 1000 });
    expect(loadDraft('player:p1', 2000)).toBeNull(); // other places have their own
  });
  it('an emptied box forgets the draft; clearDraft forgets it too', () => {
    saveDraft('all', { body: 'hi', kind: 'note', stageMode: 'none', to: [] });
    saveDraft('all', { body: '   ', kind: 'note', stageMode: 'none', to: [] });
    expect(loadDraft('all')).toBeNull();
    saveDraft('all', { body: 'hi', kind: 'note', stageMode: 'none', to: [] });
    clearDraft('all');
    expect(loadDraft('all')).toBeNull();
  });
  it('drops stale or garbled drafts', () => {
    saveDraft('all', { body: 'old', kind: 'hint', stageMode: 'viewing', to: [] }, 0);
    expect(loadDraft('all', DRAFT_MAX_AGE_MS + 1)).toBeNull();
    store.set('gauntlet.gm.messageDraft.v1:all', '{not json');
    expect(loadDraft('all')).toBeNull();
  });
  it('works (quietly) when storage is unavailable', () => {
    delete (globalThis as { window?: unknown }).window;
    expect(() => saveDraft('all', { body: 'x', kind: 'note', stageMode: 'none', to: [] })).not.toThrow();
    expect(loadDraft('all')).toBeNull();
  });
});
