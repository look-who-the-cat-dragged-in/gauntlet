import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { makeFixture, type Fixture } from './helpers/fixture';

let f: Fixture;
const ids: Record<string, string> = {};

beforeAll(async () => {
  f = await makeFixture();
  // These suites are about the original one-at-a-time flow.
  await f.setMode('path');
  for (const [name, answer] of [
    ['A', 'alpha'],
    ['B', 'bravo'],
    ['C', 'charlie'],
  ] as const) {
    const s = await f.createStage('answer', `Stage ${name}`, { body: `Body ${name}` }, { answer: { mode: 'text', accepted: [answer] } });
    ids[name] = s.id;
  }
  await f.createPlayer('alex', 'red fox-7');
});
afterAll(() => f.db.close());

describe('sign-in & sessions', () => {
  it('keys are case/space/punctuation-insensitive', async () => {
    expect(await f.login('ALEX', 'REDFOX7')).toHaveLength(64);
    expect(await f.login('alex', 'r-e-d f o x 7')).toHaveLength(64);
    const bad = await f.anon('player_login', { p_username: 'alex', p_key: 'REDFOX8' });
    expect(bad).toMatchObject({ ok: false, error: 'invalid_credentials' });
  });

  it('only one device at a time: a new sign-in ends the old session', async () => {
    const first = await f.login('alex', 'REDFOX7');
    await f.state(first);
    const second = await f.login('alex', 'REDFOX7');
    await expect(f.state(first)).rejects.toThrow('session_replaced');
    expect((await f.state(second)).status).toBe('playing');
  });

  it('throttles repeated wrong keys', async () => {
    await f.createPlayer('throttle', 'RIGHTKEY');
    for (let i = 0; i < 10; i++) await f.anon('player_login', { p_username: 'throttle', p_key: `WRONG${i}` });
    const r = await f.anon('player_login', { p_username: 'throttle', p_key: 'RIGHTKEY' });
    expect(r).toMatchObject({ ok: false, error: 'throttled' });
    expect(r.retryAfter).toBeGreaterThan(0);
    // The GM resetting the key clears the lockout.
    const players = (await f.admin('admin_dashboard')).players;
    const p = players.find((x: any) => x.username === 'throttle');
    await f.admin('admin_player_set_key', { p_id: p.id, p_key: 'NEWKEY' });
    expect(await f.login('throttle', 'NEWKEY')).toHaveLength(64);
  });

  it('logs failed keys so the GM can see near misses', async () => {
    const dash = await f.admin('admin_dashboard');
    const alex = dash.players.find((x: any) => x.username === 'alex');
    const failed = dash.events.find((e: any) => e.kind === 'login_failed' && e.playerId === alex.id);
    expect(failed.data.key).toBe('REDFOX8');
  });

  it('signing out from the control panel revokes the session', async () => {
    const token = await f.login('alex', 'REDFOX7');
    const alex = (await f.admin('admin_dashboard')).players.find((x: any) => x.username === 'alex');
    await f.admin('admin_player_signout', { p_id: alex.id });
    await expect(f.state(token)).rejects.toThrow('session_revoked');
  });
});

describe('progression', () => {
  let token: string;
  let alexId: string;
  let alexTeam: string;
  beforeAll(async () => {
    token = await f.login('alex', 'REDFOX7');
    const alex = (await f.admin('admin_dashboard')).players.find((x: any) => x.username === 'alex');
    alexId = alex.id;
    alexTeam = alex.teamId;
  });

  it('starts on the first live stage with a number', async () => {
    const st = await f.state(token);
    expect(st.stage).toMatchObject({ id: ids.A, number: 1, total: null, title: 'Stage A' });
    expect(st.stage.view.body).toBe('Body A');
  });

  it('wrong answers are recorded; right answers advance', async () => {
    const wrong = await f.act(token, ids.A, 'submit', { answer: 'nope' });
    expect(wrong).toMatchObject({ ok: true, solved: false, correct: false });
    const right = await f.act(token, ids.A, 'submit', { answer: '  ALPHA ' });
    expect(right).toMatchObject({ ok: true, solved: true });
    expect((await f.state(token)).stage.id).toBe(ids.B);
    const detail = await f.admin('admin_team', { p_id: alexTeam });
    const a = detail.timeline.find((t: any) => t.stageId === ids.A);
    expect(a.attempts).toBe(2);
    expect(a.solvedAt).toBeTruthy();
    expect(a.solvedByPlayer).toBe(alexId);
    expect(detail.events.some((e: any) => e.kind === 'attempt' && e.data.value === 'nope')).toBe(true);
  });

  it('rate-limits answer attempts per minute', async () => {
    await f.admin('admin_settings_save', { p: { defaultAttemptsPerMinute: 3 } });
    for (let i = 0; i < 3; i++) expect((await f.act(token, ids.B, 'submit', { answer: `x${i}` })).ok).toBe(true);
    const blocked = await f.act(token, ids.B, 'submit', { answer: 'bravo' });
    expect(blocked).toMatchObject({ ok: false, error: 'rate_limited' });
    // Age the attempts past the window.
    await f.db.sql(`update game.events set created_at = created_at - interval '2 minutes' where kind = 'attempt'`);
    expect(await f.act(token, ids.B, 'submit', { answer: 'bravo' })).toMatchObject({ solved: true });
    await f.admin('admin_settings_save', { p: { defaultAttemptsPerMinute: 6 } });
  });

  it('reordering moves players to the first unsolved live stage', async () => {
    // Order is A, B, C; Alex solved A and B → on C. Move C first, then disable it.
    await f.admin('admin_stage_reorder', { p_ids: [ids.C, ids.A, ids.B] });
    const st = await f.state(token);
    expect(st.stage).toMatchObject({ id: ids.C, number: 1 });
    const fresh = await f.admin('admin_stage_create', {
      p_type: 'interstitial',
      p_title: 'Halfway',
      p_public: { heading: 'Only {remaining} to go, {player}', body: '{solved} of {total} done ({percent}%)' },
      p_after: ids.C,
    });
    expect(fresh.enabled).toBe(false);
    // Drafts are invisible to players…
    expect((await f.state(token)).stage.id).toBe(ids.C);
    await f.admin('admin_stage_set_enabled', { p_id: fresh.id, p_enabled: true });
    await f.admin('admin_stage_set_enabled', { p_id: ids.C, p_enabled: false });
    const after = await f.state(token);
    expect(after.stage.id).toBe(fresh.id);
    expect(after.stage.view.heading).toBe('Only 1 to go, alex');
    expect(after.stage.view.body).toBe('2 of 3 done (67%)');
    expect((await f.act(token, fresh.id, 'continue')).solved).toBe(true);
  });

  it('completes when every live stage is solved', async () => {
    const st = await f.state(token);
    expect(st.status).toBe('complete');
    expect(st.complete.body).toContain('alex');
    const team = (await f.admin('admin_dashboard')).teams.find((x: any) => x.id === alexTeam);
    expect(team.completedAt).toBeTruthy();
  });

  it('GM can un-solve and skip stages for a player', async () => {
    await f.admin('admin_team_progress_set', { p_team: alexTeam, p_stage: ids.A, p_solved: false });
    const st = await f.state(token);
    expect(st.stage.id).toBe(ids.A);
    await f.admin('admin_team_progress_set', { p_team: alexTeam, p_stage: ids.A, p_solved: true });
    expect((await f.state(token)).status).toBe('complete');
  });

  it('heartbeats accrue active time and expose a change stamp', async () => {
    await f.admin('admin_team_progress_set', { p_team: alexTeam, p_stage: ids.B, p_solved: false });
    const hb1 = await f.anon('player_heartbeat', { p_token: token, p_visible: true });
    await f.db.sql(`update game.sessions set last_active_at = now() - interval '20 seconds' where ended_at is null`);
    // Time accrues to the stage the player reports having open.
    const hb2 = await f.anon('player_heartbeat', { p_token: token, p_visible: true, p_stage_id: ids.B });
    expect(hb2.stageId).toBe(ids.B);
    expect(hb2.stamp).toBe(hb1.stamp);
    const detail = await f.admin('admin_team', { p_id: alexTeam });
    expect(detail.timeline.find((t: any) => t.stageId === ids.B).activeSeconds).toBeGreaterThanOrEqual(19);
    await f.admin('admin_stage_save', { p_id: ids.B, p_title: 'Stage B!', p_public: null, p_secret: null });
    const hb3 = await f.anon('player_heartbeat', { p_token: token, p_visible: true });
    expect(hb3.stamp).not.toBe(hb2.stamp);
  });
});

describe('messages', () => {
  it('delivers hints, notes and taunts; tracks when they are seen', async () => {
    const token = await f.login('alex', 'REDFOX7');
    const st = await f.state(token);
    const alex = (await f.admin('admin_dashboard')).players.find((x: any) => x.username === 'alex');
    const before = (await f.anon('player_heartbeat', { p_token: token })).stamp;
    await f.admin('admin_message_send', { p_player_ids: [alex.id], p_kind: 'hint', p_body: 'Look closer.', p_stage: st.stage.id });
    await f.admin('admin_message_send', { p_player_ids: null, p_kind: 'taunt', p_body: 'Tick tock.' });
    const hb = await f.anon('player_heartbeat', { p_token: token });
    expect(hb.stamp).not.toBe(before);
    expect(hb.unseen).toBe(2);
    const next = await f.state(token);
    expect(next.stage.hints.map((h: any) => h.body)).toEqual(['Look closer.']);
    expect(next.messages).toHaveLength(2);
    await f.anon('player_ack_messages', { p_token: token, p_ids: next.messages.map((m: any) => m.id) });
    expect((await f.anon('player_heartbeat', { p_token: token })).unseen).toBe(0);
    const all = await f.admin('admin_messages');
    expect(all.filter((m: any) => m.playerId === alex.id).every((m: any) => m.seenAt)).toBe(true);
    expect(all.filter((m: any) => m.playerId !== alex.id).some((m: any) => !m.seenAt)).toBe(true);
  });
});

describe('stage management', () => {
  it('duplicates as a draft right after the original', async () => {
    const copy = await f.admin('admin_stage_duplicate', { p_id: ids.A });
    expect(copy).toMatchObject({ title: 'Stage A (copy)', enabled: false });
    const list = await f.admin<any[]>('admin_stages');
    const idx = list.findIndex((s) => s.id === ids.A);
    expect(list[idx + 1].id).toBe(copy.id);
    expect(list[idx + 1].secretConfig.answer.accepted).toEqual(['alpha']);
  });

  it('reorder must include every stage', async () => {
    await expect(f.admin('admin_stage_reorder', { p_ids: [ids.A] })).rejects.toThrow('reorder_mismatch');
  });

  it('delete returns referenced media for cleanup', async () => {
    const s = await f.createStage(
      'answer',
      'With photos',
      { images: [{ path: 'media/a.jpg', thumb: 'media/a-t.jpg' }], body: 'x' },
      { answer: { mode: 'text', accepted: ['x'] } },
      false,
    );
    const res = await f.admin('admin_stage_delete', { p_id: s.id });
    expect(res.mediaPaths.sort()).toEqual(['media/a-t.jpg', 'media/a.jpg']);
  });

  it('setup.sql can be re-run without losing data', async () => {
    const before = await f.admin<any[]>('admin_stages');
    await f.db.migrate();
    const after = await f.admin<any[]>('admin_stages');
    expect(after.map((s) => s.id)).toEqual(before.map((s) => s.id));
  });
});

describe('preview', () => {
  it('pins a hidden preview player to any stage, drafts included', async () => {
    const draft = await f.createStage('answer', 'Draft', { body: 'd' }, { answer: { mode: 'text', accepted: ['ok'] } }, false);
    const { token } = await f.admin('admin_preview_session', { p_stage: draft.id });
    const st = await f.state(token);
    expect(st.stage).toMatchObject({ id: draft.id, isDraft: true, number: null });
    expect(st.player.isPreview).toBe(true);
    expect((await f.act(token, draft.id, 'submit', { answer: 'ok' })).solved).toBe(true);
    expect((await f.state(token)).status).toBe('preview_done');
    const dash = await f.admin('admin_dashboard');
    expect(dash.players.some((p: any) => p.username.startsWith('preview-'))).toBe(false);
    // Preview players can't sign in with a key.
    const pv = await f.db.sql<{ username: string }>(`select username from game.players where is_preview`);
    const r = await f.anon('player_login', { p_username: pv[0].username, p_key: 'anything' });
    expect(r.ok).toBe(false);
  });
});
