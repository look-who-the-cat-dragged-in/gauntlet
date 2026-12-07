import { ArchiveRestore, Copy, ExternalLink, TriangleAlert } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router';
import { fmtDate, plural } from '../../lib/format';
import { STAGE_PLUGIN_PROBLEMS, stageModulesByCategory } from '../../stages/registry';
import type { StageModule } from '../../stages/types';
import { THEME_PLUGIN_PROBLEMS, THEMES, themeModule } from '../../themes/registry';
import type { ThemeModule } from '../../themes/types';
import { Badge, Button, CardSection, CenteredSpinner, EmptyState, Segmented, Stack } from '../../ui';
import { adminApi, useDashboard, useGmMutation, type Campaign } from '../api';
import { useSetCampaignId } from '../campaign';
import { PageHeader, PluginIcon } from '../components/bits';
import { describeRequirements } from '../puzzles';
import { puzzleLink } from './Puzzles';
import s from '../admin.module.css';

/**
 * The Library: reference material kept out of the way of puzzle-building.
 * Linked from the sidebar footer, not the main nav.
 *
 *   Previous puzzles — archived puzzles, to restore or copy for next time
 *   Puzzle types     — every installed stage plugin, by category
 *   Styles           — every installed style plugin and its starter sets
 *   For developers   — where plugins live and any loading problems
 *
 * Everything here is read from the plugin registries, so a new plugin shows
 * up without touching this page.
 */
type Tab = 'previous' | 'types' | 'styles' | 'dev';
const TABS: { value: Tab; label: string }[] = [
  { value: 'previous', label: 'Previous puzzles' },
  { value: 'types', label: 'Puzzle types' },
  { value: 'styles', label: 'Styles' },
  { value: 'dev', label: 'For developers' },
];

export function Library() {
  const [params, setParams] = useSearchParams();
  const tab = (TABS.find((t) => t.value === params.get('tab'))?.value ?? 'previous') as Tab;
  const problems = STAGE_PLUGIN_PROBLEMS.length + THEME_PLUGIN_PROBLEMS.length;
  return (
    <>
      <PageHeader title="Library" description="What’s installed on this site, and the puzzles you’ve finished. Reference only — you don’t need it to build a puzzle." />
      <Stack gap={16}>
        <div>
          <Segmented<Tab>
            value={tab}
            onChange={(t) => setParams(t === 'previous' ? {} : { tab: t }, { replace: true })}
            options={TABS.map((t) => ({ ...t, label: t.value === 'dev' && problems ? `${t.label} (${problems})` : t.label }))}
          />
        </div>
        {tab === 'previous' && <PreviousPuzzles />}
        {tab === 'types' && <PuzzleTypes />}
        {tab === 'styles' && <Styles />}
        {tab === 'dev' && <ForDevelopers />}
      </Stack>
    </>
  );
}

/* ---------- Previous puzzles ---------- */

function PreviousPuzzles() {
  const dash = useDashboard();
  if (!dash.data) return <CenteredSpinner />;
  const archived = dash.data.campaigns.filter((c) => c.archived).sort((a, b) => (b.archivedAt ?? '').localeCompare(a.archivedAt ?? ''));
  if (!archived.length)
    return <EmptyState title="Nothing archived yet" body="When a puzzle is over, archive it from its settings page. It’s kept here to restore, or to copy as a starting point next time." />;
  return (
    <CardSection title={plural(archived.length, 'archived puzzle')}>
      {archived.map((c) => (
        <ArchivedRow key={c.id} c={c} />
      ))}
    </CardSection>
  );
}

function ArchivedRow({ c }: { c: Campaign }) {
  const navigate = useNavigate();
  const setCurrent = useSetCampaignId();
  const theme = themeModule(c.theme);
  const restore = useGmMutation(() => adminApi.saveCampaign(c.id, { archived: false }), { success: `“${c.name}” restored` });
  const copy = useGmMutation(() => adminApi.createCampaign(`${c.name} (copy)`, c.theme, c.id), { success: (n) => `“${n.name}” created from “${c.name}”` });
  return (
    <div className={s.rowItem}>
      <PluginIcon icon={theme.icon} hue={theme.hue} />
      <div className={s.rowText}>
        <div className={s.rowTitle}>{c.name}</div>
        <div className={s.rowSub}>
          {theme.label} · {plural(c.stageCount, 'stage')} · {plural(c.teamCount, 'team')} · made {fmtDate(c.createdAt)}
          {c.archivedAt ? ` · archived ${fmtDate(c.archivedAt)}` : ''}
        </div>
      </div>
      <Button size="sm" variant="ghost" icon={<ExternalLink />} onClick={() => navigate(puzzleLink(c.id))}>
        Open
      </Button>
      <Button
        size="sm"
        variant="ghost"
        icon={<Copy />}
        loading={copy.isPending}
        onClick={() => copy.mutate([], { onSuccess: (n) => (setCurrent(n.id), navigate(puzzleLink(n.id))) })}
      >
        Copy
      </Button>
      <Button size="sm" icon={<ArchiveRestore />} loading={restore.isPending} onClick={() => restore.mutate([])}>
        Restore
      </Button>
    </div>
  );
}

/* ---------- Puzzle types ---------- */

function PuzzleTypes() {
  return (
    <>
      {stageModulesByCategory(true).map((g) => (
        <CardSection key={g.category} title={g.label}>
          <div className={s.typeList}>
            {g.modules.map((m) => (
              <TypeCard key={m.type} m={m} />
            ))}
          </div>
        </CardSection>
      ))}
    </>
  );
}

function TypeCard({ m }: { m: StageModule }) {
  return (
    <div className={s.typeItem}>
      <PluginIcon icon={m.icon} hue={m.hue} />
      <div className={s.guide} style={{ minWidth: 0 }}>
        <b>{m.label}</b> <PluginBadges version={m.version} author={m.author} retired={m.retired} />
        <p>{m.description}</p>
        {m.coop && <p style={{ color: 'var(--text-3)' }}>Together: {m.coop}</p>}
        <p className={s.libraryMeta}>
          Templates: {m.templates.map((t) => t.label).join(' · ')} — <code>{m.type}</code>
        </p>
      </div>
    </div>
  );
}

/* ---------- Styles ---------- */

function Styles() {
  return (
    <>
      {THEMES.map((t) => (
        <StyleCard key={t.id} t={t} />
      ))}
    </>
  );
}

/** Which hooks a style implements, in words. */
function styleFeatures(t: ThemeModule): string[] {
  return [
    t.Board && 'its own board',
    t.Banner && 'a banner above each challenge',
    t.ConfigEditor && 'puzzle settings',
    t.PlacementEditor && 'a place for each stage',
    t.cast && 'characters other stages can use',
  ].filter(Boolean) as string[];
}

function StyleCard({ t }: { t: ThemeModule }) {
  const features = styleFeatures(t);
  const req = describeRequirements(t);
  return (
    <CardSection
      title={
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
          <PluginIcon icon={t.icon} hue={t.hue} size="sm" /> {t.label} <PluginBadges version={t.version} author={t.author} retired={t.retired} />
        </span>
      }
      description={t.description}
    >
      <div className={s.guide}>
        <p className={s.libraryMeta}>
          {features.length ? `Adds ${features.join(', ')}.` : 'Uses the default board.'} {req} — <code>{t.id}</code>
        </p>
        {(t.starters ?? []).length > 0 && (
          <div className={s.typeList}>
            {(t.starters ?? []).map((st) => (
              <div key={st.id} className={s.typeItem}>
                <div style={{ minWidth: 0 }}>
                  <b>{st.label}</b> <Badge>{plural(st.stages.length, 'challenge')}</Badge>
                  <p>{st.description}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </CardSection>
  );
}

function PluginBadges({ version, author, retired }: { version?: string; author?: string; retired?: boolean }) {
  return (
    <>
      {retired && <Badge tone="warning">Retired</Badge>}
      {version && <Badge>v{version}</Badge>}
      {author && author !== 'Built-in' && <Badge>by {author}</Badge>}
    </>
  );
}

/* ---------- For developers ---------- */

function ForDevelopers() {
  const problems = [...STAGE_PLUGIN_PROBLEMS.map((p) => ({ ...p, kind: 'stage' })), ...THEME_PLUGIN_PROBLEMS.map((p) => ({ ...p, kind: 'style' }))];
  return (
    <>
      {problems.length > 0 && (
        <CardSection title="Plugin problems" icon={<TriangleAlert />}>
          <div className={s.guide}>
            <ul>
              {problems.map((p) => (
                <li key={`${p.kind}:${p.folder}:${p.problem}`}>
                  <code>
                    src/{p.kind === 'stage' ? 'stages' : 'themes'}/{p.folder}
                  </code>{' '}
                  — {p.problem}
                </li>
              ))}
            </ul>
          </div>
        </CardSection>
      )}
      <CardSection title="Writing a plugin" description="Everything a developer needs is in the repository; this is the short version.">
        <div className={s.guide}>
          <ul>
            <li>
              A <b>puzzle type</b> is one folder, <code>src/stages/&lt;type&gt;/</code>: <code>index.ts</code> (metadata), <code>Player.tsx</code>,{' '}
              <code>Editor.tsx</code> and <code>server.sql</code> (where answers are checked). Start one with <code>npm run new:stage &lt;type&gt;</code>.
            </li>
            <li>
              A <b>style</b> is one folder, <code>src/themes/&lt;id&gt;/</code>: <code>index.ts</code> plus whichever hooks it needs (board, banner,
              editors, starter sets). Start one with <code>npm run new:theme &lt;id&gt;</code>.
            </li>
            <li>
              Both are found automatically — no list to edit. Plugins import from <code>src/sdk</code> only. Retire one with <code>retired: true</code>{' '}
              rather than deleting it, so old puzzles keep working.
            </li>
            <li>
              The full guide is <code>docs/PLUGINS.md</code>. <code>npm test</code> checks every plugin against the contract.
            </li>
          </ul>
          <p className={s.libraryMeta}>
            Installed: {plural(stageModulesByCategory(true).reduce((n, g) => n + g.modules.length, 0), 'puzzle type')}, {plural(THEMES.length, 'style')}.
          </p>
        </div>
      </CardSection>
    </>
  );
}
