import { ApiError, backend } from '../lib/backend';
import type { ActResult, StageMeta } from '../stages/types';
import type { Placement, ThemeConfig, ThemeId } from '../themes/types';

/* ---------- Shapes (mirror the JSON built in db/core/20_sessions.sql and 30_player_api.sql) ---------- */

export type PlayMode = 'board' | 'path';

/** The puzzle the player's team is on (v3: one database, several puzzles). */
export interface GameInfo {
  campaignId: string;
  title: string;
  tagline: string;
  /** The puzzle's style: the id of a plugin in src/themes/ (unknown ids fall back to the default). */
  theme: ThemeId;
  themeConfig: ThemeConfig;
  playMode: PlayMode;
  waitingNote: string;
  showStageNumbers: boolean;
  showStageTotal: boolean;
}

export interface PlayerInfo {
  id: string;
  username: string;
  displayName: string;
  isPreview: boolean;
  teamId: string;
  startedAt: string | null;
}

/** Where a person is right now. */
export interface Presence {
  online: boolean;
  active: boolean;
  viewingStageId: string | null;
  lastSeenAt: string | null;
}

export interface TeamMember extends Presence {
  id: string;
  displayName: string;
  me: boolean;
  /** Has signed in at least once (the gate waits for everyone). */
  joined: boolean;
}

export interface TeamInfo {
  id: string;
  name: string;
  requireAll: boolean;
  unlockedAt: string | null;
  completedAt: string | null;
  members: TeamMember[];
}

export interface BoardItem {
  id: string;
  type: string;
  title: string;
  number: number | null;
  /** Section the stage is in (escape room: its floor). */
  phase: number | null;
  /** Where it sits in the puzzle's theme (island resident, escape-room object…). */
  placement: Placement;
  solved: boolean;
  solvedAt: string | null;
  /** Display name of whoever solved it, or "gm" if the game master skipped it. */
  solvedBy: string | null;
  solvedByMe: boolean;
  openedAt: string | null;
  /** Teammates with it open right now. */
  here: { id: string; name: string }[];
}

export interface Board {
  phase: number | null;
  solved: number;
  total: number | null;
  items: BoardItem[];
}

export interface Finale {
  lat: number;
  lng: number;
  label: string;
  note: string;
  mapLink: boolean;
}

export type MessageKind = 'hint' | 'note' | 'taunt';

export interface PlayerMessage {
  id: string;
  kind: MessageKind;
  body: string;
  stageId: string | null;
  createdAt: string;
  seenAt: string | null;
}

export interface StageState extends StageMeta {
  view: any;
  placement?: Placement;
  hints: { id: string; body: string; createdAt: string }[];
}

/** Why a stage you asked for isn't open any more (usually: a teammate solved it). */
export interface ClosedInfo {
  id: string;
  title: string;
  solved: boolean;
  solvedBy: string | null;
  solvedByMe: boolean;
}

export interface CompleteInfo {
  title: string;
  body: string;
  image: string | null;
  startedAt: string | null;
  completedAt: string | null;
  finale: Finale | null;
}

interface Base {
  player: PlayerInfo;
  team: TeamInfo;
  game: GameInfo;
  messages: PlayerMessage[];
  stamp: string;
}

export type PlayerState =
  | (Base & { status: 'waiting' })
  | (Base & { status: 'empty' })
  | (Base & { status: 'board'; board: Board; closed: ClosedInfo | null })
  | (Base & { status: 'playing'; stage: StageState; board: Board | null })
  | (Base & { status: 'complete'; complete: CompleteInfo; board: Board })
  | (Base & { status: 'preview_done'; stage?: { id: string; title: string } });

export interface Heartbeat {
  stamp: string;
  stageId: string | null;
  available: string[];
  team: (Presence & { id: string })[];
  unseen: number;
}

export interface LoginResult {
  ok: boolean;
  token?: string;
  player?: PlayerInfo;
  error?: 'invalid_credentials' | 'throttled';
  retryAfter?: number;
}

export const SESSION_ERRORS = new Set([
  'session_invalid',
  'session_replaced',
  'session_revoked',
  'session_signed_out',
  'session_expired',
  'session_ended',
]);

export const isSessionError = (err: unknown) => err instanceof ApiError && SESSION_ERRORS.has(err.code);

const rpc = <T,>(fn: string, args?: Record<string, unknown>) => backend().rpc<T>(fn, args);

export const playerApi = {
  game: () => rpc<{ title: string; tagline: string; signinNote: string }>('player_game'),
  login: (username: string, key: string) => rpc<LoginResult>('player_login', { p_username: username, p_key: key }),
  logout: (token: string) => rpc('player_logout', { p_token: token }),
  /** Pass `stageId` to open that stage from the board. */
  state: (token: string, stageId: string | null = null) => rpc<PlayerState>('player_state', { p_token: token, p_stage_id: stageId }),
  heartbeat: (token: string, visible: boolean, stageId: string | null) =>
    rpc<Heartbeat>('player_heartbeat', { p_token: token, p_visible: visible, p_stage_id: stageId }),
  act: <R extends ActResult = ActResult>(token: string, stageId: string, action: string, payload: unknown = {}) =>
    rpc<R>('player_act', { p_token: token, p_stage_id: stageId, p_action: action, p_payload: payload ?? {} }),
  ack: (token: string, ids: string[]) => rpc('player_ack_messages', { p_token: token, p_ids: ids }),
};
