import { useMutation, useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { ApiError, backend } from '../lib/backend';
import { usePageVisible } from '../lib/hooks';
import type { StageMetaInfo } from '../stages/types';
import { useToast } from '../ui';

/* ---------- Types (mirror the JSON built in db/core/40_admin_api.sql) ---------- */

export type PlayMode = 'board' | 'path';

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
  playMode: PlayMode;
  finaleLat: number | null;
  finaleLng: number | null;
  finaleLabel: string;
  finaleNote: string;
  finaleMapLink: boolean;
  waitingNote: string;
  /** The game master's time budget for a full team, in minutes. */
  targetMinutes: number;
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
  checkpoint: boolean;
  estMinutes: number | null;
}

export interface StageRecord extends StageSummary {
  publicConfig: any;
  secretConfig: any;
  meta: StageMetaInfo;
  gmNotes: string;
  createdAt: string;
  updatedAt: string;
}

/** One real solve, for calibrating estimates. */
export interface SolveSample {
  teamId: string;
  isTest: boolean;
  /** First opened → solved, wall clock. */
  seconds: number;
  /** Person-seconds with it open and visible. */
  activeSeconds: number;
}

export interface StageListItem extends StageRecord {
  /** Players with it open right now. */
  viewers: string[];
  solves: number;
  testSolves: number;
  attempts: number;
  samples: SolveSample[];
}

export interface StageTeamRow {
  teamId: string;
  name: string;
  isTest: boolean;
  available: boolean;
  unlockedAt: string | null;
  firstOpenedAt: string | null;
  solvedAt: string | null;
  solvedBy: string | null;
  solvedByPlayer: string | null;
  attempts: number;
  activeSeconds: number;
  live: any;
  viewers: string[];
}

export type ScriptTarget = 'trigger' | 'player' | 'team';
export type ScriptTrigger = 'open' | 'minutes' | 'attempts' | 'solved';
export type MessageKind = 'hint' | 'note' | 'taunt';

export interface ScriptedMessage {
  id: string;
  stageId: string;
  target: ScriptTarget;
  targetPlayerId: string | null;
  trigger: ScriptTrigger;
  threshold: number;
  kind: MessageKind;
  body: string;
  enabled: boolean;
  position: number;
  createdAt: string;
  sentCount: number;
}

export interface StageDetail extends StageRecord {
  teams: StageTeamRow[];
  scripted: ScriptedMessage[];
  attemptLog: GameEvent[];
}

export interface PlayerSummary {
  id: string;
  username: string;
  displayName: string;
  teamId: string;
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
  gmNotes: string;
  lastSeenAt: string | null;
  online: boolean;
  active: boolean;
  viewingStageId: string | null;
  activeSeconds: number;
  solvedByThem: number;
  unseenMessages: number;
}

export interface TeamSummary {
  id: string;
  name: string;
  isTest: boolean;
  requireAll: boolean;
  createdAt: string;
  unlockedAt: string | null;
  completedAt: string | null;
  gmNotes: string;
  gateOpen: boolean;
  memberIds: string[];
  solvedCount: number;
  availableIds: string[];
  phase: number | null;
  activeSeconds: number;
}

export interface GameEvent {
  id: number;
  kind: string;
  data: any;
  createdAt: string;
  playerId: string | null;
  teamId: string | null;
  stageId: string | null;
}

export interface Dashboard {
  serverTime: string;
  settings: Settings;
  stages: StageSummary[];
  teams: TeamSummary[];
  players: PlayerSummary[];
  events: GameEvent[];
}

export interface TimelineRow {
  stageId: string;
  title: string;
  type: string;
  enabled: boolean;
  number: number | null;
  checkpoint: boolean;
  phase: number | null;
  available: boolean;
  unlockedAt: string | null;
  firstOpenedAt: string | null;
  solvedAt: string | null;
  solvedBy: string | null;
  solvedByPlayer: string | null;
  attempts: number;
  activeSeconds: number;
  members: { playerId: string; firstOpenedAt: string; activeSeconds: number; attempts: number }[];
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
  teamId?: string;
  kind: MessageKind;
  body: string;
  stageId: string | null;
  scripted?: boolean;
  createdAt: string;
  seenAt: string | null;
}

export interface TeamDetail extends TeamSummary {
  members: PlayerSummary[];
  timeline: TimelineRow[];
  events: GameEvent[];
  messages: AdminMessage[];
}

export interface PlayerStageRow {
  stageId: string;
  title: string;
  type: string;
  number: number | null;
  firstOpenedAt: string;
  activeSeconds: number;
  attempts: number;
  solvedByThem: boolean;
}

export interface PlayerDetail extends PlayerSummary {
  team: TeamSummary;
  stages: PlayerStageRow[];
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
  /** Checkpoint flag and/or the GM's own estimate (null clears it). */
  stageMeta: (id: string, patch: { checkpoint?: boolean; estMinutes?: number | null }) => rpc<StageRecord>('admin_stage_meta', { p_id: id, p: patch }),
  setEnabled: (id: string, enabled: boolean) => rpc<StageRecord>('admin_stage_set_enabled', { p_id: id, p_enabled: enabled }),
  reorder: (ids: string[]) => rpc('admin_stage_reorder', { p_ids: ids }),
  duplicate: (id: string) => rpc<StageRecord>('admin_stage_duplicate', { p_id: id }),
  deleteStage: (id: string) => rpc<{ ok: boolean; mediaPaths: string[] }>('admin_stage_delete', { p_id: id }),
  previewSession: (stageId: string) => rpc<{ token: string }>('admin_preview_session', { p_stage: stageId }),

  saveScripted: (id: string | null, stageId: string, patch: Partial<ScriptedMessage>) =>
    rpc<ScriptedMessage>('admin_scripted_save', { p_id: id, p_stage: stageId, p: patch }),
  deleteScripted: (id: string) => rpc('admin_scripted_delete', { p_id: id }),
  rearmScripted: (id: string) => rpc<{ count: number }>('admin_scripted_rearm', { p_id: id }),

  team: (id: string) => rpc<TeamDetail>('admin_team', { p_id: id }),
  createTeam: (name: string, isTest: boolean, requireAll = true) =>
    rpc<TeamSummary>('admin_team_create', { p_name: name, p_is_test: isTest, p_require_all: requireAll }),
  updateTeam: (id: string, patch: { name?: string; isTest?: boolean; requireAll?: boolean; gmNotes?: string }) =>
    rpc<TeamSummary>('admin_team_update', { p_id: id, p: patch }),
  resetTeam: (id: string, rejoin: boolean) => rpc('admin_team_reset', { p_id: id, p_rejoin: rejoin }),
  deleteTeam: (id: string, withPlayers: boolean) => rpc('admin_team_delete', { p_id: id, p_with_players: withPlayers }),
  signOutTeam: (id: string) => rpc<{ count: number }>('admin_team_signout', { p_id: id }),
  setSolved: (teamId: string, stageId: string, solved: boolean) =>
    rpc('admin_team_progress_set', { p_team: teamId, p_stage: stageId, p_solved: solved }),
  resetStageProgress: (teamId: string, stageId: string) => rpc('admin_team_progress_reset', { p_team: teamId, p_stage: stageId }),

  player: (id: string) => rpc<PlayerDetail>('admin_player', { p_id: id }),
  /** New player on `teamId`, or (teamId null) on a new team named `teamName`. */
  createPlayer: (username: string, displayName: string, key: string, teamId: string | null, teamName?: string, teamIsTest = false) =>
    rpc<PlayerSummary>('admin_player_create', {
      p_username: username,
      p_display_name: displayName,
      p_key: key,
      p_team_id: teamId,
      p_team_name: teamName ?? null,
      p_team_is_test: teamIsTest,
    }),
  updatePlayer: (id: string, username: string, displayName: string, gmNotes: string) =>
    rpc<PlayerSummary>('admin_player_update', { p_id: id, p_username: username, p_display_name: displayName, p_gm_notes: gmNotes }),
  movePlayer: (id: string, teamId: string) => rpc<PlayerSummary>('admin_player_set_team', { p_id: id, p_team_id: teamId }),
  setKey: (id: string, key: string) => rpc('admin_player_set_key', { p_id: id, p_key: key }),
  signOutPlayer: (id: string) => rpc<{ count: number }>('admin_player_signout', { p_id: id }),
  deletePlayer: (id: string) => rpc('admin_player_delete', { p_id: id }),

  messages: () => rpc<AdminMessage[]>('admin_messages'),
  /** `playerIds` null = every player on a real (non-playtest) team. */
  sendMessage: (playerIds: string[] | null, kind: MessageKind, body: string, stageId: string | null) =>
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
  team: (id: string) => ['gm', 'team', id] as QueryKey,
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
export const useTeam = (id: string) => useQuery({ queryKey: keys.team(id), queryFn: () => adminApi.team(id), refetchInterval: usePoll(5_000) });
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
    schema_missing: 'The database functions are missing or out of date. Run supabase/setup.sql in the Supabase SQL editor.',
    not_found: 'That no longer exists.',
    upload_failed: 'The upload failed.',
    team_not_empty: 'That team still has players. Move or delete them first.',
    bad_coordinates: 'Latitude must be −90…90 and longitude −180…180.',
    bad_target: 'Pick who that message is for.',
  };
  return map[code] ?? (err as Error)?.message ?? 'Unknown error';
}
