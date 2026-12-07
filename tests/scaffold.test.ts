import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { scaffold } from '../scripts/new-plugin.mjs';
import { makeFixture, type Fixture } from './helpers/fixture';

/**
 * `npm run new:stage` / `new:theme` produce plugins that work out of the box:
 * no placeholder left behind, and the stage's SQL runs on a real database.
 */
const ROOT = join(__dirname, '..');
let scratch: string;
let f: Fixture;

beforeAll(async () => {
  scratch = mkdtempSync(join(tmpdir(), 'gauntlet-scaffold-'));
  cpSync(join(ROOT, 'src/stages/_template'), join(scratch, 'src/stages/_template'), { recursive: true });
  cpSync(join(ROOT, 'src/themes/_template'), join(scratch, 'src/themes/_template'), { recursive: true });
  f = await makeFixture();
});
afterAll(async () => {
  rmSync(scratch, { recursive: true, force: true });
  await f.db.close();
});

describe('plugin scaffold', () => {
  it('makes a stage type with the new id everywhere', () => {
    scaffold('stage', 'zz_word', scratch);
    const dir = join(scratch, 'src/stages/zz_word');
    for (const file of ['index.ts', 'Player.tsx', 'Editor.tsx', 'server.sql']) {
      const text = readFileSync(join(dir, file), 'utf8');
      expect(text.toLowerCase()).not.toContain('skeleton');
    }
    expect(existsSync(join(dir, 'README.md'))).toBe(false);
    expect(readFileSync(join(dir, 'index.ts'), 'utf8')).toContain("type: 'zz_word'");
    expect(readFileSync(join(dir, 'Player.tsx'), 'utf8')).toContain('ZzWordPlayer');
  });

  it('makes a style with the new id everywhere', () => {
    scaffold('theme', 'zz_board', scratch);
    const dir = join(scratch, 'src/themes/zz_board');
    expect(readFileSync(join(dir, 'index.ts'), 'utf8')).toContain("id: 'zz_board'");
    expect(readFileSync(join(dir, 'types.ts'), 'utf8')).toContain('ZzBoardConfig');
  });

  it('generated SQL installs and plays: wrong guesses earn the hint, the answer solves it', async () => {
    await f.db.exec(readFileSync(join(scratch, 'src/stages/zz_word/server.sql'), 'utf8'));
    const stage = await f.admin('admin_stage_create', {
      p_type: 'zz_word',
      p_title: 'Word',
      p_public: { prompt: 'Hi {player}', hint: 'Rhymes with sword', hintAfter: 2 },
      p_secret: { answer: 'Board', attemptsPerMinute: 0 },
    });
    expect((await f.admin('admin_stage', { p_id: stage.id })).meta).toEqual({ answerLength: 5 });
    const { token } = await f.admin('admin_preview_session', { p_stage: stage.id });
    expect((await f.state(token)).stage.view.hint).toBeNull();
    expect(await f.act(token, stage.id, 'guess', { value: 'sword' })).toMatchObject({ solved: false });
    expect(await f.act(token, stage.id, 'guess', { value: 'lord' })).toMatchObject({ solved: false });
    expect((await f.state(token)).stage.view.hint).toBe("Rhymes with sword");
    expect(await f.act(token, stage.id, 'guess', { value: '  BOARD ' })).toMatchObject({ solved: true });
  });

  it('refuses bad or taken ids', () => {
    const exit = process.exit;
    const errors: string[] = [];
    const err = console.error;
    // The script exits on bad input; trap it.
    process.exit = ((code?: number) => {
      throw new Error(`exit ${code}`);
    }) as never;
    console.error = (m: string) => errors.push(m);
    try {
      expect(() => scaffold('stage', 'Bad-Id', scratch)).toThrow('exit 1');
      expect(() => scaffold('stage', 'zz_word', scratch)).toThrow('exit 1');
      expect(() => scaffold('widget', 'ok_id', scratch)).toThrow('exit 1');
    } finally {
      process.exit = exit;
      console.error = err;
    }
    expect(errors.join('\n')).toMatch(/valid id/);
  });
});
