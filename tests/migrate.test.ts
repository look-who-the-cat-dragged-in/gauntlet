import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LocalDb, type Caller } from '../dev/localDb';

/**
 * Upgrading a live v1 database (one player = one progress track) to v2 teams
 * by re-running setup.sql, exactly as the game master would in Supabase.
 * tests/fixtures/setup-v1.sql is the setup.sql that shipped before teams.
 */
const ROOT = join(__dirname, '..');
let db: LocalDb;
let gm: Caller;
const ids: Record<string, string> = {};

beforeAll(async () => {
  db = await LocalDb.create(undefined, { migrate: false });
  await db.pg.exec(readFileSync(join(ROOT, 'db/local/stubs.sql'), 'utf8'));
  await db.pg.exec(readFileSync(join(ROOT, 'tests/fixtures/setup-v1.sql'), 'utf8'));
  const u = await db.signIn('gm@example.com', 'pw');
  gm = { role: 'authenticated', userId: u.id, email: u.email };
  await db.rpc('admin_whoami', {}, gm);

  // A v1 game in progress: two stages, a playtester halfway through.
  const admin = (fn: string, args: object = {}) => db.rpc<any>(fn, args as Record<string, unknown>, gm);
  for (const [k, answer] of [
    ['one', 'first'],
    ['two', 'second'],
  ]) {
    const s = await admin('admin_stage_create', { p_type: 'answer', p_title: `Stage ${k}`, p_public: { body: k }, p_secret: { answer: { mode: 'text', accepted: [answer] } } });
    await admin('admin_stage_set_enabled', { p_id: s.id, p_enabled: true });
    ids[k] = s.id;
  }
  const p = await admin('admin_player_create', { p_username: 'wife', p_display_name: 'Wife', p_key: 'TESTER' });
  ids.player = p.id;
  const login = await db.rpc<any>('player_login', { p_username: 'wife', p_key: 'TESTER' });
  await db.rpc('player_state', { p_token: login.token });
  await db.rpc('player_act', { p_token: login.token, p_stage_id: ids.one, p_action: 'submit', p_payload: { answer: 'nope' } });
  await db.rpc('player_act', { p_token: login.token, p_stage_id: ids.one, p_action: 'submit', p_payload: { answer: 'first' } });
  await admin('admin_message_send', { p_player_ids: [p.id], p_kind: 'taunt', p_body: 'Old taunt' });

  await db.migrate();
});
afterAll(() => db.close());

const admin = (fn: string, args: object = {}) => db.rpc<any>(fn, args as Record<string, unknown>, gm);

describe('v1 → v2 upgrade', () => {
  it('keeps every stage', async () => {
    const stages = await admin('admin_stages');
    expect(stages.map((s: any) => s.title)).toEqual(['Stage one', 'Stage two']);
    expect(stages.every((s: any) => s.checkpoint === false && s.estMinutes === null)).toBe(true);
  });

  it('puts each existing player on their own playtest team', async () => {
    const dash = await admin('admin_dashboard');
    expect(dash.teams).toHaveLength(1);
    expect(dash.teams[0]).toMatchObject({ name: 'Wife', isTest: true });
    expect(dash.players[0]).toMatchObject({ username: 'wife', teamId: dash.teams[0].id });
    expect(dash.campaign.playMode).toBe('board');
  });

  it('carries progress across to the team (who solved it, tries, events)', async () => {
    const teamId = (await admin('admin_dashboard')).teams[0].id;
    const t = await admin('admin_team', { p_id: teamId });
    const one = t.timeline.find((x: any) => x.stageId === ids.one);
    expect(one).toMatchObject({ attempts: 2, solvedBy: 'player', solvedByPlayer: ids.player });
    expect(t.events.some((e: any) => e.kind === 'attempt' && e.data.value === 'nope')).toBe(true);
    expect(t.messages.map((m: any) => m.body)).toEqual(['Old taunt']);
    const legacy = await db.sql<{ n: number }>('select count(*)::int as n from game.progress_legacy');
    expect(legacy[0].n).toBe(1); // stage two was never reached
  });

  it('old logins still work and land on the board', async () => {
    const login = await db.rpc<any>('player_login', { p_username: 'wife', p_key: 'TESTER' });
    const st = await db.rpc<any>('player_state', { p_token: login.token });
    expect(st.status).toBe('board');
    expect(st.board.items.map((x: any) => [x.title, x.solved])).toEqual([
      ['Stage one', true],
      ['Stage two', false],
    ]);
  });

  it('running setup.sql again changes nothing', async () => {
    const before = await admin('admin_dashboard');
    await db.migrate();
    const after = await admin('admin_dashboard');
    expect(after.teams).toEqual(before.teams);
    expect(after.players.map((p: any) => p.teamId)).toEqual(before.players.map((p: any) => p.teamId));
  });
});
