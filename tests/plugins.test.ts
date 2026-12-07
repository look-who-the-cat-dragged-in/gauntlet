import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { STAGE_MODULES, STAGE_PLUGIN_PROBLEMS, STAGE_TYPE_PATTERN, stageModule } from '../src/stages/registry';
import { DEFAULT_THEME_ID, THEME_PLUGIN_PROBLEMS, THEMES } from '../src/themes/registry';
import { makeFixture, type Fixture } from './helpers/fixture';

/**
 * Plugin conformance. Every stage type and style found in src/ is checked
 * against the contract in src/stages/types.ts and src/themes/types.ts, so a
 * new plugin that forgets something fails here rather than on the day.
 * Nothing in this file names a specific plugin — it loops over what's installed.
 */
const ROOT = join(__dirname, '..');
const pluginFolders = (dir: string) =>
  readdirSync(join(ROOT, dir), { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith('_') && existsSync(join(ROOT, dir, d.name, 'index.ts')))
    .map((d) => d.name);

describe('stage plugins (client side)', () => {
  it('load without problems', () => {
    expect(STAGE_PLUGIN_PROBLEMS).toEqual([]);
  });

  it('every plugin folder is registered under its own name', () => {
    expect(STAGE_MODULES.map((m) => m.type).sort()).toEqual(pluginFolders('src/stages').sort());
  });

  for (const m of STAGE_MODULES) {
    describe(m.type, () => {
      it('has the required metadata', () => {
        expect(m.type).toMatch(STAGE_TYPE_PATTERN);
        expect(m.label.trim()).not.toBe('');
        expect(m.description.trim()).not.toBe('');
        expect(m.category.trim()).not.toBe('');
        expect(typeof m.icon).toBe('object');
        expect(m.templates.length).toBeGreaterThan(0);
      });

      it('templates are unique and produce { public, secret } configs that summarize cleanly', () => {
        const ids = m.templates.map((t) => t.id);
        expect(new Set(ids).size).toBe(ids.length);
        for (const t of m.templates) {
          const cfg = t.config();
          expect(cfg).toHaveProperty('public');
          expect(cfg).toHaveProperty('secret');
          expect(typeof m.summarize(cfg, {})).toBe('string');
          if (m.issues) expect(Array.isArray(m.issues(cfg, {}))).toBe(true);
          if (m.estimate) {
            const e = m.estimate(cfg, {});
            if (e) expect(e.minutes).toBeGreaterThan(0);
          }
          // Fresh objects each call, so two stages from one template never share state.
          expect(t.config()).not.toBe(cfg);
        }
      });

      it('has a server.sql whose functions are named after the type', () => {
        const file = join(ROOT, 'src/stages', m.type, 'server.sql');
        expect(existsSync(file)).toBe(true);
        const sql = readFileSync(file, 'utf8');
        // Any game.view_/act_/live_/meta_ function in the file must belong to this type.
        for (const [, hook, owner] of sql.matchAll(/function\s+game\.(view|act|live|meta)_([a-z0-9_]+)\s*\(/g)) {
          expect(`${hook}_${owner}`).toBe(`${hook}_${m.type}`);
        }
      });
    });
  }
});

describe('style plugins', () => {
  it('load without problems, and the default style is installed', () => {
    expect(THEME_PLUGIN_PROBLEMS).toEqual([]);
    expect(THEMES.some((t) => t.id === DEFAULT_THEME_ID)).toBe(true);
  });

  it('every plugin folder is registered under its own name', () => {
    expect(THEMES.map((t) => t.id).sort()).toEqual(pluginFolders('src/themes').sort());
  });

  for (const t of THEMES) {
    describe(t.id, () => {
      it('has the required metadata and a JSON-safe default config', () => {
        expect(t.label.trim()).not.toBe('');
        expect(t.description.trim()).not.toBe('');
        const cfg = t.defaultConfig();
        expect(JSON.parse(JSON.stringify(cfg))).toEqual(cfg);
        expect(t.defaultConfig()).not.toBe(cfg);
      });

      it('lends a well-formed cast, if it has one', () => {
        for (const c of t.cast?.(t.defaultConfig()) ?? []) {
          expect(c.id).toBeTruthy();
          expect(c.name).toBeTruthy();
        }
      });

      it('starter sets only use installed stage types and templates', () => {
        for (const st of t.starters ?? []) {
          expect(st.stages.length).toBeGreaterThan(0);
          for (const stage of st.stages) {
            const mod = stageModule(stage.type);
            expect(mod, `${st.id} uses unknown type ${stage.type}`).toBeTruthy();
            if (stage.template) expect(mod!.templates.map((x) => x.id)).toContain(stage.template);
            if (t.describePlacement) expect(typeof (t.describePlacement(t.defaultConfig(), stage.placement, 0) ?? '')).toBe('string');
          }
        }
      });
    });
  }
});

describe('stage plugins (server side)', () => {
  let f: Fixture;
  beforeAll(async () => {
    f = await makeFixture();
  });
  afterAll(() => f.db.close());

  // Every type's first template must survive the round trip a game master
  // makes on day one: create it, preview it, open it, and send it nonsense.
  for (const m of STAGE_MODULES) {
    it(`${m.type}: creates, renders, and rejects a bogus action without crashing`, async () => {
      const cfg = m.templates[0].config();
      const stage = await f.admin('admin_stage_create', { p_type: m.type, p_title: m.templates[0].title, p_public: cfg.public, p_secret: cfg.secret });
      const full = await f.admin('admin_stage', { p_id: stage.id });
      expect(typeof full.meta).toBe('object');
      const { token } = await f.admin('admin_preview_session', { p_stage: stage.id });
      const view = await f.state(token);
      expect(view.status).toBe('playing');
      expect(view.stage.type).toBe(m.type);
      const r = await f.act(token, stage.id, '__not_an_action__', { junk: true });
      expect(r.solved ?? false).toBe(false);
    });
  }

  it('meta_<type> hooks reach the control panel', async () => {
    // Find any installed type with a meta hook and check its result arrives.
    const withMeta = STAGE_MODULES.filter((m) => /function\s+game\.meta_/.test(readFileSync(join(ROOT, 'src/stages', m.type, 'server.sql'), 'utf8')));
    for (const m of withMeta) {
      const cfg = m.templates[0].config();
      const stage = await f.admin('admin_stage_create', { p_type: m.type, p_title: 'meta', p_public: cfg.public, p_secret: cfg.secret });
      const full = await f.admin('admin_stage', { p_id: stage.id });
      expect(Object.keys(full.meta).length).toBeGreaterThan(0);
    }
  });
});

describe('style requirements (control panel)', () => {
  it('are applied to new puzzles and repaired on old ones, for every style that has them', async () => {
    const { requirementsPatch, unmetRequirements, describeRequirements } = await import('../src/admin/puzzles');
    for (const t of THEMES) {
      const patch = requirementsPatch(t);
      expect(Object.keys(patch).length > 0).toBe(!!t.requires && Object.keys(t.requires).length > 0);
      // A puzzle with the opposite of every required setting needs exactly the patch.
      const opposite = Object.fromEntries(
        Object.entries(patch).map(([k, v]) => [k, typeof v === 'boolean' ? !v : v === 'board' ? 'path' : 'board']),
      );
      expect(unmetRequirements({ theme: t.id, ...opposite } as never)).toEqual(patch);
      expect(unmetRequirements({ theme: t.id, ...patch } as never)).toEqual({});
      if (Object.keys(patch).length) expect(describeRequirements(t)).toContain(t.label);
    }
  });
});
