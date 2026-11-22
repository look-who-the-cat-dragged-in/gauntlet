import { ApiError, backend } from '../lib/backend';
import type { ActResult, StageMeta } from '../stages/types';

export interface GameInfo {
  title: string;
  tagline: string;
  showStageNumbers: boolean;
  showStageTotal: boolean;
}

export interface PlayerInfo {
  id: string;
  username: string;
  displayName: string;
  isPreview: boolean;
  startedAt: string | null;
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
  hints: { id: string; body: string; createdAt: string }[];
}

interface Base {
  player: PlayerInfo;
  game: GameInfo;
  messages: PlayerMessage[];
  stamp: string;
}

export type PlayerState =
  | (Base & { status: 'playing'; stage: StageState })
  | (Base & {
      status: 'complete';
      complete: { title: string; body: string; image: string | null; startedAt: string | null; completedAt: string | null };
    })
  | (Base & { status: 'preview_done'; stage?: { id: string; title: string } });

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
  state: (token: string) => rpc<PlayerState>('player_state', { p_token: token }),
  heartbeat: (token: string, visible: boolean) =>
    rpc<{ stamp: string; stageId: string | null; unseen: number }>('player_heartbeat', { p_token: token, p_visible: visible }),
  act: <R extends ActResult = ActResult>(token: string, stageId: string, action: string, payload: unknown = {}) =>
    rpc<R>('player_act', { p_token: token, p_stage_id: stageId, p_action: action, p_payload: payload ?? {} }),
  ack: (token: string, ids: string[]) => rpc('player_ack_messages', { p_token: token, p_ids: ids }),
};
