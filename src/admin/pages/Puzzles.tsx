import { Copy, Plus, Puzzle as PuzzleIcon, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { ADMIN_PATH } from '../../config';
import { stageModule } from '../../stages/registry';
import { themeModule, THEMES } from '../../themes/registry';
import { STARTERS, type Starter } from '../../themes/starters';
import type { ThemeId } from '../../themes/types';
import { Badge, Button, Card, CenteredSpinner, Dialog, Field, Input, Select, Stack, Switch } from '../../ui';
import { adminApi, useDashboard, useGmMutation, type Campaign } from '../api';
import { useCampaignId, useSetCampaignId } from '../campaign';
import { PageHeader } from '../components/bits';
import s from '../admin.module.css';

export const puzzleLink = (id: string) => `/${ADMIN_PATH}/puzzles/${id}`;

/**
 * Puzzles: one per family team (or group of teams). Each has its own stages,
 * theme, finish screen and prize; every team plays exactly one.
 */
export function Puzzles() {
  const dash = useDashboard();
  const current = useCampaignId();
  const setCurrent = useSetCampaignId();
  const [creating, setCreating] = useState(false);
  if (!dash.data) return <CenteredSpinner />;
  const d = dash.data;
  const currentId = current && d.campaigns.some((c) => c.id === current) ? current : d.campaign.id;

  return (
    <>
      <PageHeader
        title="Puzzles"
        description="Run several puzzles at once — one for each team, each with its own challenges, theme and hidden prize. Pick one to make it the puzzle the Stages page edits."
        actions={
          <Button variant="primary" icon={<Plus />} onClick={() => setCreating(true)}>
            New puzzle
          </Button>
        }
      />
      <div className={s.puzzleGrid}>
        {d.campaigns.map((c) => (
          <PuzzleCard key={c.id} c={c} current={c.id === currentId} teams={d.teams.filter((t) => t.campaignId === c.id).map((t) => t.name)} onPick={() => setCurrent(c.id)} />
        ))}
      </div>
      <NewPuzzleDialog open={creating} onOpenChange={setCreating} campaigns={d.campaigns} />
    </>
  );
}

function PuzzleCard({ c, current, teams, onPick }: { c: Campaign; current: boolean; teams: string[]; onPick: () => void }) {
  const theme = themeModule(c.theme);
  const Icon = theme.icon;
  const navigate = useNavigate();
  return (
    <Card className={[s.puzzleCard, current && s.puzzleCurrent].filter(Boolean).join(' ')}>
      <div className={s.puzzleTop}>
        <span className={s.puzzleIcon} style={{ color: `hsl(${theme.hue} 60% 55%)` }}>
          <Icon />
        </span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <Link to={puzzleLink(c.id)} className={s.playerName}>
            {c.name}
          </Link>
          <div className={s.playerMeta}>
            {theme.label} · “{c.title}”
          </div>
        </div>
        {current && <Badge tone="success">Editing</Badge>}
      </div>
      <div className={s.puzzleStats}>
        <span>
          <b>{c.liveCount}</b> live / {c.stageCount} stages
        </span>
        <span>
          <Users size={13} /> {teams.length ? teams.join(', ') : 'No teams yet'}
        </span>
        <span>{c.finaleLat != null ? '📍 Prize location set' : '⚠️ No prize location yet'}</span>
      </div>
      <div className={s.puzzleActions}>
        <Button size="sm" onClick={() => (onPick(), navigate(`/${ADMIN_PATH}/stages`))}>
          Edit stages
        </Button>
        <Button size="sm" variant="ghost" onClick={() => navigate(puzzleLink(c.id))}>
          Settings & theme
        </Button>
        {!current && (
          <Button size="sm" variant="ghost" onClick={onPick}>
            Switch to this
          </Button>
        )}
      </div>
    </Card>
  );
}

export function NewPuzzleDialog({ open, onOpenChange, campaigns }: { open: boolean; onOpenChange: (o: boolean) => void; campaigns: Campaign[] }) {
  const navigate = useNavigate();
  const setCurrent = useSetCampaignId();
  const [name, setName] = useState('');
  const [theme, setTheme] = useState<ThemeId>('classic');
  const [copyFrom, setCopyFrom] = useState('');
  const [useStarter, setUseStarter] = useState(true);
  const starter: Starter | undefined = STARTERS[theme]?.[0];
  const create = useGmMutation(
    async (n: string, t: ThemeId, from: string | null, kit: Starter | null) => {
      const c = await adminApi.createCampaign(n, t, from);
      if (from) return c;
      // Brand-new themed puzzles start from the theme's starter (residents, floors…)…
      const saved = await adminApi.saveCampaign(c.id, { themeConfig: themeModule(t).defaultConfig() });
      // …and optionally a starter set of challenges, as drafts, already placed.
      for (const st of kit?.stages ?? []) {
        const mod = stageModule(st.type);
        const tpl = mod?.templates.find((x) => x.id === st.template) ?? mod?.templates[0];
        if (!mod || !tpl) continue;
        const cfg = tpl.config();
        const made = await adminApi.createStage(mod.type, st.title || tpl.title, cfg.public, cfg.secret, undefined, c.id, st.placement);
        if (st.checkpoint) await adminApi.stageMeta(made.id, { checkpoint: true });
      }
      return saved;
    },
    { success: (c) => `“${c.name}” created` },
  );
  useEffect(() => {
    if (open) {
      setName('');
      setTheme('classic');
      setCopyFrom('');
      setUseStarter(true);
    }
  }, [open]);
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="New puzzle"
      footer={
        <>
          <Button onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button
            variant="primary"
            disabled={!name.trim()}
            loading={create.isPending}
            onClick={() =>
              create.mutate([name, theme, copyFrom || null, !copyFrom && useStarter && starter ? starter : null], {
                onSuccess: (c) => {
                  onOpenChange(false);
                  setCurrent(c.id);
                  navigate(puzzleLink(c.id));
                },
              })
            }
          >
            Create puzzle
          </Button>
        </>
      }
    >
      <Stack gap={14}>
        <Field label="Name" hint="For you — e.g. who it’s for. Players see the title, which you can set next.">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Mom & Dad" autoFocus />
        </Field>
        <Field label="Start from">
          <Select value={copyFrom} onChange={(e) => setCopyFrom(e.target.value)}>
            <option value="">An empty puzzle</option>
            {campaigns.map((c) => (
              <option key={c.id} value={c.id}>
                A copy of “{c.name}” (stages come across as drafts)
              </option>
            ))}
          </Select>
        </Field>
        {!copyFrom && (
          <Field label="Theme">
            <div className={s.themePick}>
              {THEMES.map((t) => {
                const Icon = t.icon;
                return (
                  <button key={t.id} type="button" className={[s.themeOption, theme === t.id && s.themeOn].filter(Boolean).join(' ')} onClick={() => setTheme(t.id)}>
                    <Icon style={{ color: `hsl(${t.hue} 60% 55%)` }} />
                    <b>{t.label}</b>
                    <span>{t.description}</span>
                  </button>
                );
              })}
            </div>
          </Field>
        )}
        {!copyFrom && starter && (
          <Switch
            checked={useStarter}
            onCheckedChange={setUseStarter}
            label={`Start with “${starter.label}” (${starter.stages.length} challenges, as drafts)`}
            hint={starter.description}
          />
        )}
        {copyFrom && (
          <div style={{ fontSize: 13, color: 'var(--text-3)', display: 'flex', gap: 6, alignItems: 'center' }}>
            <Copy size={14} /> The copy gets its own prize location — set it on its page.
          </div>
        )}
      </Stack>
    </Dialog>
  );
}

/** Sidebar switcher: which puzzle the Stages page (and friends) are editing. */
export function PuzzleSwitcher({ campaigns, currentId }: { campaigns: Campaign[]; currentId: string }) {
  const setCurrent = useSetCampaignId();
  const navigate = useNavigate();
  if (!campaigns.length) return null;
  return (
    <label className={s.switcher}>
      <PuzzleIcon />
      <select
        value={currentId}
        onChange={(e) => {
          if (e.target.value === '__new') return navigate(`/${ADMIN_PATH}/puzzles`);
          setCurrent(e.target.value);
        }}
        aria-label="Puzzle"
      >
        {campaigns.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
        <option value="__new">＋ Manage puzzles…</option>
      </select>
    </label>
  );
}
