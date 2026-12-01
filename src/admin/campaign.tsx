import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { safeStorage as safeLocal } from '../lib/storage';

/**
 * Which puzzle the control panel is looking at.
 *
 * One database runs several puzzles at once (one per family team). Pages
 * that are about one puzzle — Stages, the stage editor, the budget, the
 * puzzle's settings — read the current puzzle from here; pages about people
 * (Overview, Teams) show every puzzle at once, grouped.
 *
 * The choice is remembered per browser. `null` means "the first puzzle",
 * which is also what the server falls back to when it's given an id that
 * no longer exists (say, a puzzle deleted from another tab).
 */
interface CampaignCtx {
  campaignId: string | null;
  setCampaignId: (id: string | null) => void;
}

const KEY = 'gauntlet.gm.campaign';
const Ctx = createContext<CampaignCtx>({ campaignId: null, setCampaignId: () => undefined });

export function CampaignProvider({ children }: { children: ReactNode }) {
  const [campaignId, setState] = useState<string | null>(() => safeLocal.get(KEY));
  const setCampaignId = useCallback((id: string | null) => {
    setState(id);
    if (id) safeLocal.set(KEY, id);
    else safeLocal.remove(KEY);
  }, []);
  const value = useMemo(() => ({ campaignId, setCampaignId }), [campaignId, setCampaignId]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** The puzzle the control panel is scoped to (null = the first one). */
export const useCampaignId = () => useContext(Ctx).campaignId;
export const useSetCampaignId = () => useContext(Ctx).setCampaignId;
