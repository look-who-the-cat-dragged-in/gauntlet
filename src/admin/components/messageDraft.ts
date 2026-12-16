import { safeStorage } from '../../lib/storage';
import type { MessageKind } from '../api';

/**
 * Drafts for "Send a message".
 * ─────────────────────────────────────────────────────────────────────────
 * Whatever you've typed is kept in this browser (localStorage) as you type,
 * so closing the dialog, clicking away, going to another page, refreshing or
 * even closing the tab doesn't lose it. Reopening the dialog from the same
 * place brings it back; sending it (or "Discard draft") clears it.
 *
 * One draft per place you can compose from, so a taunt you were writing to
 * one player doesn't turn up in another player's dialog:
 *   all           the Overview / Messages pages (pick recipients yourself)
 *   player:<id>   a player's page
 *   team:<id>     a team's page
 */

export interface MessageDraft {
  body: string;
  kind: MessageKind;
  /** 'viewing' | 'none' | a stage id (hints only). */
  stageMode: string;
  /** Chosen recipients (player ids). Empty = everyone. */
  to: string[];
  /** When it was last edited (ms). */
  at: number;
}

const PREFIX = 'gauntlet.gm.messageDraft.v1:';
/** Old drafts are dropped rather than ambushing you next Christmas. */
export const DRAFT_MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;

export const draftKey = (initialPlayer?: string, initialTeam?: string) => (initialPlayer ? `player:${initialPlayer}` : initialTeam ? `team:${initialTeam}` : 'all');

export function loadDraft(key: string, now = Date.now()): MessageDraft | null {
  const raw = safeStorage.get(PREFIX + key);
  if (!raw) return null;
  try {
    const d = JSON.parse(raw) as Partial<MessageDraft>;
    if (typeof d.body !== 'string' || !d.body.trim() || typeof d.at !== 'number' || now - d.at > DRAFT_MAX_AGE_MS) {
      safeStorage.remove(PREFIX + key);
      return null;
    }
    return {
      body: d.body,
      kind: d.kind === 'hint' || d.kind === 'note' || d.kind === 'taunt' ? d.kind : 'taunt',
      stageMode: typeof d.stageMode === 'string' ? d.stageMode : 'viewing',
      to: Array.isArray(d.to) ? d.to.filter((x): x is string => typeof x === 'string') : [],
      at: d.at,
    };
  } catch {
    safeStorage.remove(PREFIX + key);
    return null;
  }
}

/** Saves the draft — or forgets it once the message box is empty. */
export function saveDraft(key: string, d: Omit<MessageDraft, 'at'>, now = Date.now()): void {
  if (!d.body.trim()) clearDraft(key);
  else safeStorage.set(PREFIX + key, JSON.stringify({ ...d, at: now }));
}

export function clearDraft(key: string): void {
  safeStorage.remove(PREFIX + key);
}
