import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { makeFixture, type Fixture } from './helpers/fixture';

let f: Fixture;
beforeAll(async () => {
  f = await makeFixture();
});
afterAll(() => f.db.close());

describe('access control', () => {
  it('first signed-in user claims the game master seat; nobody else can', async () => {
    const intruder = await f.db.signIn('gm@example.com', 'wrong');
    expect(intruder.ok).toBe(false);

    // A second auth user (e.g. if sign-ups were left open) is never an admin.
    await f.db.sql(`insert into auth.users (email, encrypted_password) values ('other@example.com', 'x')`);
    const [{ id }] = await f.db.sql<{ id: string }>(`select id from auth.users where email = 'other@example.com'`);
    const other = { role: 'authenticated' as const, userId: id, email: 'other@example.com' };
    const who = await f.db.rpc<any>('admin_whoami', {}, other);
    expect(who).toMatchObject({ signedIn: true, isAdmin: false, claimed: false });
    await expect(f.db.rpc('admin_dashboard', {}, other)).rejects.toThrow('not_admin');
    await expect(f.db.rpc('admin_stage', { p_id: '00000000-0000-0000-0000-000000000000' }, other)).rejects.toThrow('not_admin');
  });

  it('anon cannot call admin functions at all', async () => {
    await expect(f.anon('admin_dashboard')).rejects.toThrow(/permission denied/);
    await expect(f.anon('admin_stage_create', { p_type: 'answer', p_title: 'x' })).rejects.toThrow(/permission denied/);
    await expect(f.anon('admin_preview_session', { p_stage: '00000000-0000-0000-0000-000000000000' })).rejects.toThrow(
      /permission denied/,
    );
  });

  it('anon and authenticated cannot touch the game schema directly', async () => {
    for (const role of ['anon', 'authenticated']) {
      for (const table of ['game.stages', 'game.players', 'game.progress', 'game.sessions']) {
        const attempt = async () => {
          try {
            await f.db.pg.exec(`begin; set local role ${role}; select * from ${table};`);
          } finally {
            await f.db.pg.exec('rollback');
          }
        };
        await expect(attempt()).rejects.toThrow(/permission denied/);
      }
    }
  });

  it('internal helpers are not reachable through the API', async () => {
    await expect(f.db.rpc('check_answer', {}, { role: 'anon' })).rejects.toThrow();
    const rows = await f.db.sql<{ n: string }>(
      `select count(*)::text as n from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname like 'admin\\_%' and has_function_privilege('anon', p.oid, 'execute')`,
    );
    expect(rows[0].n).toBe('0');
  });

  it('never sends secret config or future stages to players', async () => {
    const s1 = await f.createStage('answer', 'First', { body: 'Look closely.' }, { answer: { mode: 'text', accepted: ['SUPERSECRET'] } });
    const s2 = await f.createStage('answer', 'Second stage title', { body: 'Hidden body' }, { answer: { mode: 'text', accepted: ['NEXTANSWER'] } });
    // In board mode a checkpoint keeps the second section hidden until the first is done.
    await f.admin('admin_stage_meta', { p_id: s2.id, p: { checkpoint: true } });
    await f.createPlayer('sec', 'KEYKEY');
    const token = await f.login('sec', 'KEYKEY');
    const board = await f.state(token);
    expect(board.status).toBe('board');
    expect(board.board.items.map((x: any) => x.id)).toEqual([s1.id]);
    const state = await f.state(token, s1.id);
    const blob = JSON.stringify(state);
    expect(state.stage.id).toBe(s1.id);
    expect(blob).not.toContain('SUPERSECRET');
    expect(blob).not.toContain('NEXTANSWER');
    expect(blob).not.toContain('Second stage title');
    expect(blob).not.toContain('Hidden body');
    expect(blob).not.toContain('secret');
  });

  it('rejects acting on any stage other than the current one', async () => {
    const stages = await f.admin<any[]>('admin_stages');
    const token = await f.login('sec', 'KEYKEY');
    const second = stages.find((s) => s.title === 'Second stage title');
    const res = await f.act(token, second.id, 'submit', { answer: 'NEXTANSWER' });
    expect(res).toMatchObject({ ok: false, error: 'stale_stage' });
  });

  it('stores only a hash of session tokens and access keys', async () => {
    const token = await f.login('sec', 'KEYKEY');
    const rows = await f.db.sql<{ token_hash: string; key_hash: string }>(
      `select s.token_hash, p.key_hash from game.sessions s join game.players p on p.id = s.player_id where p.username = 'sec'`,
    );
    for (const r of rows) {
      expect(r.token_hash).not.toBe(token);
      expect(r.key_hash).not.toContain('KEYKEY');
    }
  });
});
