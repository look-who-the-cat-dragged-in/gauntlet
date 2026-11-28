import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { makeFixture, type Fixture } from './helpers/fixture';

/**
 * Team play: two people, two logins, one shared board.
 */
let f: Fixture;
beforeAll(async () => {
  f = await makeFixture();
});
afterAll(() => f.db.close());

/** Fresh team of two with only `stages` live. */
async function duo(tag: string) {
  const team = await f.createTeam(`Team ${tag}`);
  const a = await f.createPlayer(`${tag}-sam`, 'DUCKS1', team.id);
  const b = await f.createPlayer(`${tag}-jess`, 'DUCKS2', team.id);
  return { team, a, b };
}

async function onlyLive(...stageIds: string[]) {
  await f.db.sql('update game.stages set enabled = (id = any($1::uuid[]))', [stageIds]);
}

describe('the gate: nothing opens until both have signed in', () => {
  it('waits for the teammate, then unlocks for both', async () => {
    const s = await f.createStage('answer', 'Gate stage', { body: 'b' }, { answer: { mode: 'text', accepted: ['x'] } });
    await onlyLive(s.id);
    const { team } = await duo('gate');
    const sam = await f.login('gate-sam', 'DUCKS1');
    const st = await f.state(sam);
    expect(st.status).toBe('waiting');
    expect(st.team.members.map((m: any) => [m.displayName, m.joined])).toEqual([
      ['gate-sam', true],
      ['gate-jess', false],
    ]);
    // Can't sneak an answer in either.
    expect(await f.act(sam, s.id, 'submit', { answer: 'x' })).toMatchObject({ ok: false, error: 'waiting' });
    const hb1 = await f.anon('player_heartbeat', { p_token: sam });

    const jess = await f.login('gate-jess', 'DUCKS2');
    // Sam's heartbeat notices (the stamp changes) without him doing anything.
    const hb2 = await f.anon('player_heartbeat', { p_token: sam });
    expect(hb2.stamp).not.toBe(hb1.stamp);
    expect((await f.state(sam)).status).toBe('board');
    expect((await f.state(jess)).status).toBe('board');
    const t = (await f.admin('admin_dashboard')).teams.find((x: any) => x.id === team.id);
    expect(t.unlockedAt).toBeTruthy();
    expect(t.gateOpen).toBe(true);
  });

  it('can be switched off per team', async () => {
    const s = await f.createStage('page', 'Hello', { body: 'hi' });
    await onlyLive(s.id);
    const { team } = await duo('nogate');
    await f.admin('admin_team_update', { p_id: team.id, p: { requireAll: false } });
    const sam = await f.login('nogate-sam', 'DUCKS1');
    expect((await f.state(sam)).status).toBe('board');
  });
});

describe('the board: parallel, shared progress', () => {
  let ids: string[];
  let sam: string;
  let jess: string;
  let teamId: string;
  let samId: string;
  beforeAll(async () => {
    await f.setMode('board');
    const a = await f.createStage('answer', 'Alpha', { body: 'a' }, { answer: { mode: 'text', accepted: ['alpha'] }, attemptsPerMinute: 3 });
    const b = await f.createStage('answer', 'Bravo', { body: 'b' }, { answer: { mode: 'text', accepted: ['bravo'] } });
    const c = await f.createStage('page', 'Checkpoint page', { body: 'Section two' });
    const d = await f.createStage('answer', 'Delta', { body: 'd' }, { answer: { mode: 'text', accepted: ['delta'] } });
    ids = [a.id, b.id, c.id, d.id];
    await onlyLive(...ids);
    await f.admin('admin_stage_meta', { p_id: c.id, p: { checkpoint: true } });
    const t = await duo('board');
    teamId = t.team.id;
    samId = t.a.id;
    sam = await f.login('board-sam', 'DUCKS1');
    jess = await f.login('board-jess', 'DUCKS2');
  });

  it('shows the whole first section at once, and nothing past the checkpoint', async () => {
    const st = await f.state(sam);
    expect(st.status).toBe('board');
    expect(st.board.items.map((x: any) => x.title)).toEqual(['Alpha', 'Bravo']);
    expect(JSON.stringify(st)).not.toContain('Checkpoint page');
    expect(JSON.stringify(st)).not.toContain('Delta');
  });

  it('each player can open a different challenge; the board shows who is where', async () => {
    expect((await f.state(sam, ids[0])).stage.title).toBe('Alpha');
    expect((await f.state(jess, ids[1])).stage.title).toBe('Bravo');
    const board = (await f.state(sam)).board.items;
    expect(board.find((x: any) => x.id === ids[1]).here.map((h: any) => h.name)).toEqual(['board-jess']);
    const dash = await f.admin('admin_dashboard');
    expect(dash.players.find((p: any) => p.username === 'board-jess').viewingStageId).toBe(ids[1]);
  });

  it('guess limits are shared by the team (splitting up is how you go faster)', async () => {
    for (let i = 0; i < 2; i++) expect((await f.act(sam, ids[0], 'submit', { answer: `no${i}` })).correct).toBe(false);
    expect((await f.act(jess, ids[0], 'submit', { answer: 'nope' })).correct).toBe(false);
    expect(await f.act(jess, ids[0], 'submit', { answer: 'alpha' })).toMatchObject({ ok: false, error: 'rate_limited' });
    await f.db.sql(`update game.events set created_at = created_at - interval '2 minutes' where kind = 'attempt'`);
  });

  it('a solve by one teammate counts for both, and the other is told who did it', async () => {
    // Jess is looking at Bravo when Sam solves it from his phone.
    await f.state(jess, ids[1]);
    expect((await f.act(sam, ids[1], 'submit', { answer: 'bravo' })).solved).toBe(true);
    const back = await f.state(jess, ids[1]);
    expect(back.status).toBe('board');
    expect(back.closed).toMatchObject({ id: ids[1], solved: true, solvedBy: 'board-sam', solvedByMe: false });
    // Acting on it now just says it's done.
    expect(await f.act(jess, ids[1], 'submit', { answer: 'whatever' })).toMatchObject({ ok: true, already: true, solvedBy: 'board-sam' });
    const item = back.board.items.find((x: any) => x.id === ids[1]);
    expect(item).toMatchObject({ solved: true, solvedBy: 'board-sam' });
  });

  it('the next section (the checkpoint and everything after it) opens only when the current one is done', async () => {
    expect((await f.act(sam, ids[3], 'submit', { answer: 'delta' }))).toMatchObject({ ok: false, error: 'stale_stage' });
    expect((await f.act(jess, ids[0], 'submit', { answer: 'alpha' })).solved).toBe(true);
    const st = await f.state(sam);
    expect(st.board.items.map((x: any) => [x.title, x.solved])).toEqual([
      ['Alpha', true],
      ['Bravo', true],
      ['Checkpoint page', false],
      ['Delta', false],
    ]);
    expect((await f.act(sam, ids[2], 'continue')).solved).toBe(true);
  });

  it('finishes together, and only then reveals the finale', async () => {
    await f.admin('admin_settings_save', {
      p: { finaleLat: 38.2611, finaleLng: -77.1719, finaleLabel: 'Under the big oak', finaleNote: 'Bring a shovel, {player}.' },
    });
    const before = await f.state(jess);
    expect(JSON.stringify(before)).not.toContain('38.2611');
    expect(JSON.stringify(before)).not.toContain('big oak');
    expect((await f.act(jess, ids[3], 'submit', { answer: 'delta' })).solved).toBe(true);
    for (const [tok, name] of [
      [sam, 'board-sam'],
      [jess, 'board-jess'],
    ]) {
      const done = await f.state(tok);
      expect(done.status).toBe('complete');
      expect(done.complete.finale).toMatchObject({ lat: 38.2611, lng: -77.1719, label: 'Under the big oak', note: `Bring a shovel, ${name}.` });
    }
    const t = await f.admin('admin_team', { p_id: teamId });
    expect(t.completedAt).toBeTruthy();
    expect(t.timeline.find((x: any) => x.stageId === ids[1]).solvedByPlayer).toBe(samId);
  });

  it('rejects nonsense coordinates', async () => {
    await expect(f.admin('admin_settings_save', { p: { finaleLat: 123 } })).rejects.toThrow('bad_coordinates');
  });

  it('a playtest team can be reset — even back to the gate', async () => {
    await f.admin('admin_team_reset', { p_id: teamId, p_rejoin: true });
    await expect(f.state(sam)).rejects.toThrow('session_revoked');
    const again = await f.login('board-sam', 'DUCKS1');
    expect((await f.state(again)).status).toBe('waiting');
    await f.login('board-jess', 'DUCKS2');
    const st = await f.state(again);
    expect(st.status).toBe('board');
    expect(st.board.items.every((x: any) => !x.solved)).toBe(true);
  });

  it('players can be moved between teams', async () => {
    const other = await f.createTeam('Solo', { isTest: true });
    const jessRow = (await f.admin('admin_dashboard')).players.find((p: any) => p.username === 'board-jess');
    await f.admin('admin_player_set_team', { p_id: jessRow.id, p_team_id: other.id });
    const team = await f.admin('admin_team', { p_id: teamId });
    expect(team.members.map((m: any) => m.username)).toEqual(['board-sam']);
    await expect(f.admin('admin_team_delete', { p_id: teamId })).rejects.toThrow('team_not_empty');
  });
});

describe('messages to one player or the whole team', () => {
  let stageId: string;
  let sam: string;
  let jess: string;
  let samId: string;
  let jessId: string;
  let teamId: string;
  beforeAll(async () => {
    const s = await f.createStage('answer', 'Taunt me', { body: 'x' }, { answer: { mode: 'text', accepted: ['yes'] }, attemptsPerMinute: 0 });
    stageId = s.id;
    await onlyLive(stageId);
    const t = await duo('msg');
    teamId = t.team.id;
    samId = t.a.id;
    jessId = t.b.id;
    sam = await f.login('msg-sam', 'DUCKS1');
    jess = await f.login('msg-jess', 'DUCKS2');
    const add = (p: object) => f.admin('admin_scripted_save', { p_id: null, p_stage: stageId, p });
    await add({ trigger: 'open', target: 'player', targetPlayerId: samId, kind: 'taunt', body: 'Oh look, {player} showed up.' });
    await add({ trigger: 'open', target: 'trigger', kind: 'note', body: 'Welcome, {player}. {teammate} is around somewhere.' });
    await add({ trigger: 'attempts', threshold: 3, target: 'team', kind: 'taunt', body: '{who} has tried {tries} times.' });
    await add({ trigger: 'minutes', threshold: 1, target: 'trigger', kind: 'hint', body: '{minutes} minutes in, {player}? Look up.' });
    await add({ trigger: 'solved', target: 'team', kind: 'note', body: '{who} got it.' });
  });

  const bodies = async (token: string) => ((await f.state(token)).messages as any[]).map((m) => m.body).sort();

  it('fires "on open" taunts for the right person only', async () => {
    await f.state(sam, stageId);
    await f.state(jess, stageId);
    await f.state(sam, stageId); // opening again doesn't repeat it
    expect(await bodies(sam)).toEqual(['Oh look, msg-sam showed up.', 'Welcome, msg-sam. msg-jess is around somewhere.']);
    expect(await bodies(jess)).toEqual(['Welcome, msg-jess. msg-sam is around somewhere.']);
  });

  it('fires team-wide taunts once, after enough tries', async () => {
    await f.act(sam, stageId, 'submit', { answer: 'a' });
    await f.act(jess, stageId, 'submit', { answer: 'b' });
    const r = await f.act(jess, stageId, 'submit', { answer: 'c' });
    expect(r.nudge).toBe(true);
    await f.act(sam, stageId, 'submit', { answer: 'd' });
    expect((await bodies(sam)).filter((b) => b.includes('tried'))).toEqual(['msg-jess has tried 3 times.']);
    expect((await bodies(jess)).filter((b) => b.includes('tried'))).toEqual(['msg-jess has tried 3 times.']);
  });

  it('fires "after N minutes" hints from heartbeat time, pinned to the stage', async () => {
    await f.anon('player_heartbeat', { p_token: sam, p_stage_id: stageId });
    await f.db.sql(`update game.sessions set last_active_at = now() - interval '40 seconds' where player_id = $1 and ended_at is null`, [samId]);
    await f.anon('player_heartbeat', { p_token: sam, p_stage_id: stageId });
    expect((await bodies(sam)).some((b) => b.startsWith('1 minutes'))).toBe(false);
    await f.db.sql(`update game.sessions set last_active_at = now() - interval '40 seconds' where player_id = $1 and ended_at is null`, [samId]);
    await f.anon('player_heartbeat', { p_token: sam, p_stage_id: stageId });
    const st = await f.state(sam, stageId);
    expect(st.stage.hints.map((h: any) => h.body)).toEqual(['1 minutes in, msg-sam? Look up.']);
    expect((await bodies(jess)).some((b) => b.includes('Look up'))).toBe(false);
  });

  it('manual messages fill in tokens per recipient', async () => {
    await f.admin('admin_message_send', { p_player_ids: [samId, jessId], p_kind: 'taunt', p_body: 'Faster, {player}.' });
    expect(await bodies(sam)).toContain('Faster, msg-sam.');
    expect(await bodies(jess)).toContain('Faster, msg-jess.');
  });

  it('"everyone" skips playtest teams', async () => {
    await f.admin('admin_team_update', { p_id: teamId, p: { isTest: true } });
    const r = await f.admin('admin_message_send', { p_player_ids: null, p_kind: 'note', p_body: 'Real players only' });
    expect(await bodies(sam)).not.toContain('Real players only');
    expect(r.count).toBeGreaterThanOrEqual(0);
    await f.admin('admin_team_update', { p_id: teamId, p: { isTest: false } });
  });

  it('fires on solve, and a re-armed rule fires again', async () => {
    await f.act(sam, stageId, 'submit', { answer: 'yes' });
    expect(await bodies(jess)).toContain('msg-sam got it.');
    const detail = await f.admin('admin_stage', { p_id: stageId });
    const open = detail.scripted.find((m: any) => m.trigger === 'open' && m.target === 'trigger');
    expect(open.sentCount).toBe(2);
    await f.admin('admin_scripted_rearm', { p_id: open.id });
    expect((await f.admin('admin_stage', { p_id: stageId })).scripted.find((m: any) => m.id === open.id).sentCount).toBe(0);
  });
});
