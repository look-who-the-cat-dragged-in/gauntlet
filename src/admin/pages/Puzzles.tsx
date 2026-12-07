import { Copy, Plus, Puzzle as PuzzleIcon, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { ADMIN_PATH } from '../../config';
import { DEFAULT_THEME_ID, offeredThemes, themeModule } from '../../themes/registry';
import { Badge, Button, Card, CenteredSpinner, Dialog, Field, Input, Select, Stack } from '../../ui';
import { useDashboard, useGmMutation, type Campaign } from '../api';
import { useCampaignId, useSetCampaignId } from '../campaign';
import { PageHeader } from '../components/bits';
import { activePuzzles, createPuzzle } from '../puzzles';
import s from '../admin.module.css';

export const puzzleLink = (id: string) => `/${ADMIN_PATH}/puzzles/${id}`;

/**
 * Puzzles: one per team (or group of teams). Each has its own stages, style,
 * finish screen and prize; every team plays exactly one. Archived puzzles
 * live in the Library under "Previous puzzles".
 */
export function Puzzles() {
  const dash = useDashboard();
  const current = useCampaignId();
  const setCurrent = useSetCampaignId();
  const [creating, setCreating] = useState(false);
  if (!dash.data) return <CenteredSpinner />;
  const d = dash.data;
  const currentId = current && d.campaigns.some((c) => c.id === current) ? current : d.campaign.id;
  const active = activePuzzles(d.campaigns);

  return (
    <>
      <PageHeader
        title="Puzzles"
        description="Run several puzzles at once — one for each team, each with its own challenges, style and hidden prize. Pick one to make it the puzzle the Stages page edits."
        actions={
          <Button variant="primary" icon={<Plus />} onClick={() => setCreating(true)}>
            New puzzle
          </Button>
        }
      />
      <div className={s.puzzleGrid}>
        {active.map((c) => (
          <PuzzleCard key={c.id} c={c} current={c.id === currentId} teams={d.teams.filter((t) => t.campaignId === c.id).map((t) => t.name)} onPick={() => setCurrent(c.id)} />
        ))}
      </div>
      {!active.length && <p style={{ color: 'var(--text-3)' }}>Every puzzle is archived. Make a new one, or restore one from the Library.</p>}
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
          Settings & style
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

const NO_STARTER = '__none__';

/**
 * New puzzle: a name, then either a copy of an existing puzzle or a style
 * with an optional starter set. Styles and starter sets come from the style
 * plugins; this dialog only lists them.
 */
export function NewPuzzleDialog({ open, onOpenChange, campaigns }: { open: boolean; onOpenChange: (o: boolean) => void; campaigns: Campaign[] }) {
  const navigate = useNavigate();
  const setCurrent = useSetCampaignId();
  const themes = offeredThemes();
  const [name, setName] = useState('');
  const [themeId, setThemeId] = useState(DEFAULT_THEME_ID);
  const [copyFrom, setCopyFrom] = useState('');
  const theme = themeModule(themeId);
  const starters = theme.starters ?? [];
  const [starterId, setStarterId] = useState<string>(NO_STARTER);
  const starter = starters.find((x) => x.id === starterId) ?? null;
  const create = useGmMutation(createPuzzle, { success: (c) => `“${c.name}” created` });

  // A fresh dialog each time it opens; the first starter set is the default.
  useEffect(() => {
    if (open) {
      setName('');
      setThemeId(DEFAULT_THEME_ID);
      setCopyFrom('');
    }
  }, [open]);
  useEffect(() => setStarterId(themeModule(themeId).starters?.[0]?.id ?? NO_STARTER), [themeId]);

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
              create.mutate([{ name, themeId, copyFrom: copyFrom || null, starter: copyFrom ? null : starter }], {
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
        <Field label="Name" hint="For you — players see the title, which you can set next.">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Team A" autoFocus />
        </Field>
        <Field label="Start from">
          <Select value={copyFrom} onChange={(e) => setCopyFrom(e.target.value)}>
            <option value="">A new puzzle</option>
            {campaigns.map((c) => (
              <option key={c.id} value={c.id}>
                A copy of “{c.name}”{c.archived ? ' (archived)' : ''}
              </option>
            ))}
          </Select>
        </Field>
        {!copyFrom && (
          <>
            <Field label="Style">
              <Select value={themeId} onChange={(e) => setThemeId(e.target.value)}>
                {themes.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </Select>
            </Field>
            {starters.length > 0 && (
              <Field label="Challenges" hint="Starter challenges are created as drafts — edit them, then flip them live.">
                <Select value={starterId} onChange={(e) => setStarterId(e.target.value)}>
                  {starters.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.label} ({st.stages.length} drafts)
                    </option>
                  ))}
                  <option value={NO_STARTER}>None — start empty</option>
                </Select>
              </Field>
            )}
          </>
        )}
        {copyFrom && (
          <div style={{ fontSize: 13, color: 'var(--text-3)', display: 'flex', gap: 6, alignItems: 'center' }}>
            <Copy size={14} /> Stages come across as drafts. The copy gets its own prize location — set it on its page.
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
        {campaigns
          .filter((c) => !c.archived || c.id === currentId)
          .map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
              {c.archived ? ' (archived)' : ''}
            </option>
          ))}
        <option value="__new">＋ Manage puzzles…</option>
      </select>
    </label>
  );
}
