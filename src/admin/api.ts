import { useMutation, useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { ApiError, backend } from '../lib/backend';
import { usePageVisible } from '../lib/hooks';
import type { StageMetaInfo } from '../stages/types';
import { useToast } from '../ui';

/* ---------- Types (mirror the JSON built in db/core/40_admin_api.sql) ---------- */

export interface Settings {
  title: string;
  tagline: string;
  signinNote: string;
  completeTitle: string;
  completeBody: string;
  completeImage: string | null;
  showStageNumbers: boolean;
  showStageTotal: boolean;
  defaultAttemptsPerMinute: number;
  revision: number;
  updatedAt: string;
}

export interface StageSummary {
  id: string;
  type: string;
  title: string;
  enabled: boolean;
  position: number;
  number: number | null;
}

export interface StageRecord extends StageSummary {
  publicConfig: any;
  secretConfig: any;
  meta: StageMetaInfo;
  gmNotes: string;
  createdAt: string;
  updatedAt: string;
}

export interface StageListItem extends StageRecord {
  playersHere: string[];
  solves: number;
  attempts: number;
}

export interface StagePlayerRow {
  playerId: string;
  displayName: string;
  username: string;
  isCurrent: boolean;
  firstSeenAt: string | null;
  solvedAt: string | null;
  solvedBy: string | null;
  attempts: number;
  activeSeconds: number;
  live: any;
}

export interface StageDetail extends StageRecord {
  players: StagePlayerRow[];
  attemptLog: GameEvent[];
}

export interface PlayerSummary {
  id: string;
  username: string;
  displayName: string;
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
  gmNotes: string;
  lastSeenAt: string | null;
  online: boolean;
  active: boolean;
  currentStageId: string | null;
  currentStageSince: string | null;
  solvedCount: number;
  activeSeconds: number;
  unseenMessages: number;
}

export interface GameEvent {
  id: number;
  kind: string;
  data: any;
  createdAt: string;
  playerId: string | null;
  stageId: string | null;
}

export interface Dashboard {
  serverTime: string;
  settings: Settings;
  stages: StageSummary[];
  players: PlayerSummary[];
  events: GameEvent[];
}

export interface TimelineRow {
  stageId: string;
  title: string;
  type: string;
  enabled: boolean;
  number: number | null;
  firstSeenAt: string | null;
  solvedAt: string | null;
  solvedBy: string | null;
  attempts: number;
  activeSeconds: number;
  live: any;
}

export interface SessionRow {
  id: string;
  createdAt: string;
  lastSeenAt: string;
  userAgent: string | null;
  ip: string | null;
  endedAt: string | null;
  endReason: string | null;
}

export interface AdminMessage {
  id: string;
  playerId?: string;
  kind: 'hint' | 'note' | 'taunt';
  body: string;
  stageId: string | null;
  createdAt: string;
  seenAt: string | null;
}

export interface PlayerDetail extends PlayerSummary {
  timeline: TimelineRow[];
  sessions: SessionRow[];
  events: GameEvent[];
  messages: AdminMessage[];
}

export interface WhoAmI {
  signedIn: boolean;
  isAdmin: boolean;
  email?: string;
  claimed?: boolean;
}

/* ---------- Calls ---------- */

const rpc = <T,>(fn: string, args?: Record<string, unknown>) => backend().rpc<T>(fn, args);

export const adminApi = {
  whoami: () => rpc<WhoAmI>('admin_whoami'),
  dashboard: () => rpc<Dashboard>('admin_dashboard'),
  stages: () => rpc<StageListItem[]>('admin_stages'),
  stage: (id: string) => rpc<StageDetail>('admin_stage', { p_id: id }),
  createStage: (type: string, title: string, pub: unknown, secret: unknown, after?: string) =>
    rpc<StageRecord>('admin_stage_create', { p_type: type, p_title: title, p_public: pub, p_secret: secret, p_after: after ?? null }),
  saveStage: (id: string, title: string, pub: unknown, secret: unknown, gmNotes: string) =>
    rpc<StageRecord>('admin_stage_save', { p_id: id, p_title: title, p_public: pub, p_secret: secret, p_gm_notes: gmNotes }),
  setEnabled: (id: string, enabled: boolean) => rpc<StageRecord>('admin_stage_set_enabled', { p_id: id, p_enabled: enabled }),
  reorder: (ids: string[]) => rpc('admin_stage_reorder', { p_ids: ids }),
  duplicate: (id: string) => rpc<StageRecord>('admin_stage_duplicate', { p_id: id }),
  deleteStage: (id: string) => rpc<{ ok: boolean; mediaPaths: string[] }>('admin_stage_delete', { p_id: id }),
  previewSession: (stageId: string) => rpc<{ token: string }>('admin_preview_session', { p_stage: stageId }),

  player: (id: string) => rpc<PlayerDetail>('admin_player', { p_id: id }),
  createPlayer: (username: string, displayName: string, key: string) =>
    rpc<PlayerSummary>('admin_player_create', { p_username: username, p_display_name: displayName, p_key: key }),
  updatePlayer: (id: string, username: string, displayName: string, gmNotes: string) =>
    rpc<PlayerSummary>('admin_player_update', { p_id: id, p_username: username, p_display_name: displayName, p_gm_notes: gmNotes }),
  setKey: (id: string, key: string) => rpc('admin_player_set_key', { p_id: id, p_key: key }),
  signOutPlayer: (id: string) => rpc<{ count: number }>('admin_player_signout', { p_id: id }),
  resetPlayer: (id: string) => rpc('admin_player_reset', { p_id: id }),
  deletePlayer: (id: string) => rpc('admin_player_delete', { p_id: id }),
  setSolved: (playerId: string, stageId: string, solved: boolean) =>
    rpc('admin_progress_set', { p_player: playerId, p_stage: stageId, p_solved: solved }),
  resetStageProgress: (playerId: string, stageId: string) => rpc('admin_progress_reset', { p_player: playerId, p_stage: stageId }),

  messages: () => rpc<AdminMessage[]>('admin_messages'),
  sendMessage: (playerIds: string[] | null, kind: AdminMessage['kind'], body: string, stageId: string | null) =>
    rpc<{ count: number }>('admin_message_send', { p_player_ids: playerIds, p_kind: kind, p_body: body, p_stage: stageId }),
  deleteMessage: (id: string) => rpc('admin_message_delete', { p_id: id }),

  saveSettings: (patch: Partial<Settings>) => rpc<Settings>('admin_settings_save', { p: patch }),
  resetAll: () => rpc('admin_reset_all_progress'),
};

/* ---------- Queries (poll while the tab is visible) ---------- */

export const keys = {
  dashboard: ['gm', 'dashboard'] as QueryKey,
  stages: ['gm', 'stages'] as QueryKey,
  stage: (id: string) => ['gm', 'stage', id] as QueryKey,
  player: (id: string) => ['gm', 'player', id] as QueryKey,
  messages: ['gm', 'messages'] as QueryKey,
};

function usePoll(ms: number) {
  const visible = usePageVisible();
  return visible ? ms : false;
}

export const useDashboard = () => useQuery({ queryKey: keys.dashboard, queryFn: adminApi.dashboard, refetchInterval: usePoll(5_000) });
export const useStages = () => useQuery({ queryKey: keys.stages, queryFn: adminApi.stages, refetchInterval: usePoll(10_000) });
export const useStage = (id: string) => useQuery({ queryKey: keys.stage(id), queryFn: () => adminApi.stage(id), refetchInterval: usePoll(6_000) });
export const usePlayer = (id: string) => useQuery({ queryKey: keys.player(id), queryFn: () => adminApi.player(id), refetchInterval: usePoll(5_000) });
export const useMessages = () => useQuery({ queryKey: keys.messages, queryFn: adminApi.messages, refetchInterval: usePoll(10_000) });

/** Mutation that refreshes all control-panel data and reports failures as a toast. */
export function useGmMutation<A extends unknown[], R>(fn: (...args: A) => Promise<R>, opts: { success?: string | ((r: R) => string) } = {}) {
  const qc = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: (args: A) => fn(...args),
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: ['gm'] });
      if (opts.success) toast({ title: typeof opts.success === 'function' ? opts.success(r) : opts.success, tone: 'success' });
    },
    onError: (err) => toast({ title: 'That didn’t work', body: describeError(err), tone: 'error' }),
  });
}

export function describeError(err: unknown): string {
  const code = err instanceof ApiError ? err.code : '';
  const map: Record<string, string> = {
    username_taken: 'That username is already in use.',
    bad_username: 'Usernames are 1–32 lowercase letters, numbers, dots, dashes or underscores.',
    key_too_short: 'Keys need at least 3 letters or numbers.',
    not_admin: 'This account isn’t the game master.',
    reorder_mismatch: 'The stage list changed underneath you. Refresh and try again.',
    network: 'Can’t reach the server. Check your connection.',
    schema_missing: 'The database functions are missing. Run supabase/setup.sql in the Supabase SQL editor.',
    not_found: 'That no longer exists.',
    upload_failed: 'The upload failed.',
  };
  return map[code] ?? (err as Error)?.message ?? 'Unknown error';
}
