import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { makeFixture, type Fixture } from './helpers/fixture';

/**
 * v3 · Several puzzles at once. Each team plays exactly one puzzle; stages,
 * finish screens, finales and themes never leak between puzzles.
 */
let f: Fixture;
beforeAll(async () => {
  f = await makeFixture();
});
afterAll(() => f.db.close());

const answerSpec = (a: string) => ({ answer: { mode: 'text', accepted: [a] } });

async function stageIn(campaign: string, title: string, answer: string, extra: Record<string, unknown> = {}) {
  const s = await f.admin('admin_stage_create', {
    p_type: 'answer',
    p_title: title,
    p_public: { body: title },
    p_secret: answerSpec(answer),
    p_campaign: campaign,
    ...extra,
  });
  await f.admin('admin_stage_set_enabled', { p_id: s.id, p_enabled: true });
  return s;
}

async function soloTeam(campaign: string, username: string) {
  const team = await f.admin('admin_team_create', { p_name: username, p_require_all: false, p_campaign: campaign });
  await f.createPlayer(username, 'KEY123', team.id);
  return { team, token: await f.login(username, 'KEY123') };
}

describe('puzzles', () => {
  let main: any;
  let island: any;
  let escape: any;

  it('an upgraded or fresh database always has a first puzzle', async () => {
    const list = await f.admin<any[]>('admin_campaigns');
    expect(list.length).toBe(1);
    main = list[0];
    expect(main.theme).toBe('classic');
  });

  it('creates puzzles with themes and keeps their stages apart', async () => {
    island = await f.admin('admin_campaign_create', { p_name: 'Sister & Wife', p_theme: 'island' });
    escape = await f.admin('admin_campaign_create', { p_name: 'Mom & Dad', p_theme: 'escape' });
    expect(island).toMatchObject({ theme: 'island', stageCount: 0, teamCount: 0 });

    await stageIn(island.id, 'Island one', 'coconut', { p_placement: { residentId: 'r1', request: 'Help me!' } });
    await stageIn(island.id, 'Island two', 'palm');
    await stageIn(escape.id, 'Lobby safe', '1234', { p_placement: { object: 'safe', x: 0.4, y: 0.6 } });

    const islandStages = await f.admin<any[]>('admin_stages', { p_campaign: island.id });
    expect(islandStages.map((s) => s.title)).toEqual(['Island one', 'Island two']);
    expect(islandStages.map((s) => s.number)).toEqual([1, 2]);
    expect(islandStages[0].placement).toEqual({ residentId: 'r1', request: 'Help me!' });

    const dash = await f.admin('admin_dashboard', { p_campaign: escape.id });
    expect(dash.campaign.id).toBe(escape.id);
    expect(dash.stages.map((s: any) => s.title)).toEqual(['Lobby safe']);
    expect(dash.campaigns.length).toBe(3);
  });

  it('each team sees only its own puzzle, theme and placement', async () => {
    const sis = await soloTeam(island.id, 'sis');
    const dad = await soloTeam(escape.id, 'dad');

    const a = await f.state(sis.token);
    expect(a.status).toBe('board');
    expect(a.game).toMatchObject({ theme: 'island', campaignId: island.id });
    expect(a.board.items.map((x: any) => x.title)).toEqual(['Island one', 'Island two']);
    expect(a.board.items[0].placement.request).toBe('Help me!');
    // The server has no per-style rules: the total follows the puzzle setting
    // (the control panel turns it on for styles that require it).
    expect(a.board.total).toBeNull();
    await f.admin('admin_campaign_save', { p_id: island.id, p: { showStageTotal: true } });
    expect((await f.state(sis.token)).board.total).toBe(2);

    const b = await f.state(dad.token);
    expect(b.game.theme).toBe('escape');
    expect(b.board.items.map((x: any) => x.title)).toEqual(['Lobby safe']);
    expect(b.board.items[0].phase).toBe(0); // sections count checkpoints, so the first is 0
    expect(b.board.total).toBeNull();

    // Can't act on another puzzle's stage.
    const lobby = b.board.items[0].id;
    expect(await f.act(sis.token, lobby, 'submit', { answer: '1234' })).toMatchObject({ ok: false, error: 'stale_stage' });
  });

  it('finishes per puzzle, with that puzzle’s finale only', async () => {
    await f.admin('admin_campaign_save', {
      p_id: escape.id,
      p: { completeTitle: 'Out!', finaleLat: 38.1, finaleLng: -77.2, finaleLabel: 'Garage shelf' },
    });
    await f.admin('admin_campaign_save', { p_id: island.id, p: { finaleLat: 10, finaleLng: 10, finaleLabel: 'Under the tree' } });
    const dad = await f.login('dad', 'KEY123');
    const lobby = (await f.state(dad)).board.items[0].id;
    expect((await f.act(dad, lobby, 'submit', { answer: '1234' })).solved).toBe(true);
    const done = await f.state(dad);
    expect(done.status).toBe('complete');
    expect(done.complete.title).toBe('Out!');
    expect(done.complete.finale).toMatchObject({ lat: 38.1, label: 'Garage shelf' });

    // The island team is untouched.
    const sis = await f.login('sis', 'KEY123');
    expect((await f.state(sis)).status).toBe('board');
  });

  it('copies a stage into another puzzle as a draft', async () => {
    const [first] = await f.admin<any[]>('admin_stages', { p_campaign: island.id });
    const copy = await f.admin('admin_stage_copy_to', { p_id: first.id, p_campaign: main.id });
    expect(copy).toMatchObject({ campaignId: main.id, enabled: false, title: 'Island one', placement: {} });
  });

  it('reorders within one puzzle only', async () => {
    const list = await f.admin<any[]>('admin_stages', { p_campaign: island.id });
    await f.admin('admin_stage_reorder', { p_ids: [list[1].id, list[0].id] });
    const after = await f.admin<any[]>('admin_stages', { p_campaign: island.id });
    expect(after.map((s) => s.title)).toEqual(['Island two', 'Island one']);
    // A list that mixes puzzles is refused.
    const other = await f.admin<any[]>('admin_stages', { p_campaign: escape.id });
    await expect(f.admin('admin_stage_reorder', { p_ids: [list[0].id, other[0].id] })).rejects.toThrow('reorder_mismatch');
  });

  it('moves a team to another puzzle', async () => {
    const t = await f.admin('admin_team_create', { p_name: 'Movers', p_require_all: false, p_campaign: main.id });
    const moved = await f.admin('admin_team_update', { p_id: t.id, p: { campaignId: island.id } });
    expect(moved.campaignId).toBe(island.id);
  });

  it('copies a whole puzzle, without its prize location', async () => {
    const copy = await f.admin('admin_campaign_create', { p_name: 'Island B', p_copy_from: island.id });
    expect(copy).toMatchObject({ theme: 'island', stageCount: 2, liveCount: 0, finaleLat: null });
  });

  it('refuses to delete a puzzle with teams, or the last one', async () => {
    await expect(f.admin('admin_campaign_delete', { p_id: island.id })).rejects.toThrow('campaign_has_teams');
    const lonely = await f.admin('admin_campaign_create', { p_name: 'Scratch' });
    expect((await f.admin('admin_campaign_delete', { p_id: lonely.id })).ok).toBe(true);
  });

  it('validates themes and coordinates', async () => {
    await expect(f.admin('admin_campaign_save', { p_id: island.id, p: { theme: 'Bad Theme!' } })).rejects.toThrow('bad_theme');
    await expect(f.admin('admin_campaign_save', { p_id: island.id, p: { finaleLat: 999 } })).rejects.toThrow('bad_coordinates');
  });

  it('previews render in the stage’s own puzzle', async () => {
    const [st] = await f.admin<any[]>('admin_stages', { p_campaign: escape.id });
    const { token } = await f.admin('admin_preview_session', { p_stage: st.id });
    const view = await f.state(token);
    expect(view.status).toBe('playing');
    expect(view.game.theme).toBe('escape');
    expect(view.stage.placement).toMatchObject({ object: 'safe' });
  });

  it('archives and restores a puzzle without touching its teams', async () => {
    const before = await f.admin<any[]>('admin_campaigns');
    const first = before[0];
    const saved = await f.admin('admin_campaign_save', { p_id: first.id, p: { archived: true } });
    expect(saved).toMatchObject({ archived: true });
    expect(saved.archivedAt).toBeTruthy();
    // Calls that don't name a puzzle skip archived ones.
    const dash = await f.admin('admin_dashboard');
    expect(dash.campaign.id).not.toBe(first.id);
    expect(dash.campaigns.find((c: any) => c.id === first.id).archived).toBe(true);
    const back = await f.admin('admin_campaign_save', { p_id: first.id, p: { archived: false } });
    expect(back).toMatchObject({ archived: false, archivedAt: null });
  });
});
