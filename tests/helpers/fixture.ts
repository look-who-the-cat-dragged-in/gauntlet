import { LocalDb, type Caller } from '../../dev/localDb';

/**
 * A fresh in-memory database running the real setup.sql, with a signed-in
 * game master and helpers for the calls tests make most.
 */
export interface Fixture {
  db: LocalDb;
  gm: Caller;
  admin<T = any>(fn: string, args?: Record<string, unknown>): Promise<T>;
  anon<T = any>(fn: string, args?: Record<string, unknown>): Promise<T>;
  createStage(type: string, title: string, pub: object, secret?: object, enabled?: boolean): Promise<any>;
  /** A player on their own new team (or on `teamId` when given). */
  createPlayer(username: string, key: string, teamId?: string | null): Promise<any>;
  createTeam(name: string, opts?: { isTest?: boolean; requireAll?: boolean }): Promise<any>;
  login(username: string, key: string): Promise<string>;
  /** player_state, optionally opening `stageId` from the board. */
  state(token: string, stageId?: string | null): Promise<any>;
  act(token: string, stageId: string, action: string, payload?: object): Promise<any>;
  setMode(mode: 'board' | 'path'): Promise<void>;
}

export async function makeFixture(): Promise<Fixture> {
  const db = await LocalDb.create();
  const u = await db.signIn('gm@example.com', 'correct horse');
  const gm: Caller = { role: 'authenticated', userId: u.id, email: u.email };
  await db.rpc('admin_whoami', {}, gm);
  const f: Fixture = {
    db,
    gm,
    admin: (fn, args = {}) => db.rpc(fn, args, gm),
    anon: (fn, args = {}) => db.rpc(fn, args, { role: 'anon' }),
    async createStage(type, title, pub, secret = {}, enabled = true) {
      const s = await f.admin('admin_stage_create', { p_type: type, p_title: title, p_public: pub, p_secret: secret });
      if (enabled) await f.admin('admin_stage_set_enabled', { p_id: s.id, p_enabled: true });
      return s;
    },
    async createPlayer(username, key, teamId = null) {
      return f.admin('admin_player_create', { p_username: username, p_display_name: username, p_key: key, p_team_id: teamId });
    },
    async createTeam(name, opts = {}) {
      return f.admin('admin_team_create', { p_name: name, p_is_test: opts.isTest ?? false, p_require_all: opts.requireAll ?? true });
    },
    async login(username, key) {
      const r = await f.anon('player_login', { p_username: username, p_key: key });
      if (!r.ok) throw new Error(`login failed: ${r.error}`);
      return r.token as string;
    },
    state: (token, stageId = null) => f.anon('player_state', { p_token: token, p_stage_id: stageId }),
    act: (token, stageId, action, payload = {}) =>
      f.anon('player_act', { p_token: token, p_stage_id: stageId, p_action: action, p_payload: payload }),
    async setMode(mode) {
      await f.admin('admin_settings_save', { p: { playMode: mode } });
    },
  };
  return f;
}
