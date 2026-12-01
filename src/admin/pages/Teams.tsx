import { FlaskConical, Plus, UserPlus, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { ADMIN_PATH } from '../../config';
import { fmtDuration, secondsBetween } from '../../lib/format';
import { useNow } from '../../lib/hooks';
import { themeModule } from '../../themes/registry';
import { Button, Card, CenteredSpinner, Dialog, EmptyState, Field, Input, Select, Stack, Switch } from '../../ui';
import { adminApi, allStageTitles, liveTotal, useDashboard, useGmMutation, type Dashboard, type TeamSummary } from '../api';
import { puzzleLink } from './Puzzles';
import { playerLink } from '../components/ActivityFeed';
import { Avatar, PageHeader, presenceOf, TeamStatus, TestBadge, whereIs } from '../components/bits';
import { NewPlayerDialog } from '../components/NewPlayerDialog';
import s from '../admin.module.css';

export const teamLink = (id: string) => `/${ADMIN_PATH}/teams/${id}`;

/**
 * Teams: who plays together. Progress belongs to a team — whoever solves a
 * challenge solves it for everyone on it. Playtest teams are listed apart so
 * trial runs never get mixed up with the real thing.
 */
export function Teams() {
  const dash = useDashboard();
  const [params, setParams] = useSearchParams();
  const [newPlayer, setNewPlayer] = useState<{ open: boolean; team?: string | null }>({ open: params.get('new') === '1' });
  const [newTeam, setNewTeam] = useState(params.get('team') === '1');
  if (!dash.data) return <CenteredSpinner />;
  const d = dash.data;
  const real = d.teams.filter((t) => !t.isTest);
  const tests = d.teams.filter((t) => t.isTest);

  return (
    <>
      <PageHeader
        title="Teams"
        description="Everyone on a team shares one board and one set of progress. Each person still has their own login, so you always know who’s doing what."
        actions={
          <>
            <Button icon={<Plus />} onClick={() => setNewTeam(true)}>
              New team
            </Button>
            <Button variant="primary" icon={<UserPlus />} onClick={() => setNewPlayer({ open: true })}>
              New player
            </Button>
          </>
        }
      />
      {d.teams.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Users />}
            title="No teams yet"
            body="Make a team for the real players, and a playtest team for trial runs. Then add a player for each person."
            action={
              <Button variant="primary" icon={<Plus />} onClick={() => setNewTeam(true)}>
                New team
              </Button>
            }
          />
        </Card>
      ) : (
        <Stack gap={24}>
          {real.length > 0 && (
            <section>
              <div className={s.sectionTitle}>Players</div>
              <TeamsByPuzzle d={d} teams={real} onAddPlayer={(team) => setNewPlayer({ open: true, team })} />
            </section>
          )}
          {tests.length > 0 && (
            <section>
              <div className={s.sectionTitle}>
                <FlaskConical size={13} style={{ verticalAlign: -2, marginRight: 6 }} />
                Playtest teams
              </div>
              <TeamsByPuzzle d={d} teams={tests} onAddPlayer={(team) => setNewPlayer({ open: true, team })} />
            </section>
          )}
        </Stack>
      )}
      <NewPlayerDialog
        open={newPlayer.open}
        initialTeam={newPlayer.team}
        teams={d.teams}
        onOpenChange={(open) => {
          setNewPlayer((x) => ({ ...x, open }));
          if (!open && params.get('new')) setParams({}, { replace: true });
        }}
      />
      <NewTeamDialog
        open={newTeam}
        onOpenChange={(o) => {
          setNewTeam(o);
          if (!o && params.get('team')) setParams({}, { replace: true });
        }}
      />
    </>
  );
}

/**
 * Teams grouped under the puzzle they play (v3). With one puzzle it's just
 * the grid, as before.
 */
export function TeamsByPuzzle({ d, teams, onAddPlayer }: { d: Dashboard; teams: TeamSummary[]; onAddPlayer?: (teamId: string) => void }) {
  const groups = d.campaigns.map((c) => ({ c, teams: teams.filter((t) => t.campaignId === c.id) })).filter((g) => g.teams.length);
  if (d.campaigns.length <= 1)
    return (
      <div className={s.teamGrid}>
        {teams.map((t) => (
          <TeamCard key={t.id} t={t} d={d} onAddPlayer={onAddPlayer && (() => onAddPlayer(t.id))} />
        ))}
      </div>
    );
  return (
    <>
      {groups.map(({ c, teams: list }) => {
        const Icon = themeModule(c.theme).icon;
        return (
          <div key={c.id}>
            <div className={s.puzzleGroupHead}>
              <Icon size={14} /> <Link to={puzzleLink(c.id)}>{c.name}</Link>
            </div>
            <div className={s.teamGrid}>
              {list.map((t) => (
                <TeamCard key={t.id} t={t} d={d} onAddPlayer={onAddPlayer && (() => onAddPlayer(t.id))} />
              ))}
            </div>
          </div>
        );
      })}
    </>
  );
}

export function TeamCard({ t, d, onAddPlayer }: { t: TeamSummary; d: Dashboard; onAddPlayer?: () => void }) {
  const now = useNow(1000);
  const members = t.memberIds.map((id) => d.players.find((p) => p.id === id)).filter((p): p is NonNullable<typeof p> => !!p);
  const total = liveTotal(d, t.campaignId);
  const elapsed = t.unlockedAt ? secondsBetween(t.unlockedAt, t.completedAt ?? now) : null;
  return (
    <div className={s.teamCard}>
      <Link to={teamLink(t.id)} className={s.teamTop}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className={s.playerName}>{t.name}</div>
          <div className={s.playerMeta}>
            {members.length} player{members.length === 1 ? '' : 's'}
            {elapsed != null ? ` · ${fmtDuration(elapsed)} since start` : ''}
          </div>
        </div>
        <TestBadge t={t} />
        <TeamStatus t={t} totalStages={total} />
      </Link>
      <div className={s.memberList}>
        {members.map((p) => (
          <Link key={p.id} to={playerLink(p.id)} className={s.memberRow}>
            <Avatar name={p.displayName} size="sm" presence={presenceOf(p)} />
            <span className={s.memberName}>{p.displayName}</span>
            <span className={s.memberWhere}>{whereIs(p, allStageTitles(d))}</span>
          </Link>
        ))}
        {members.length === 0 && <span className={s.memberWhere}>No players on this team yet.</span>}
      </div>
      <div>
        <div className={s.progressRow}>
          <span>
            {t.solvedCount} of {total} solved
          </span>
          <span>{fmtDuration(t.activeSeconds)} person-time</span>
        </div>
        <div className={s.progress}>
          <div className={s.progressFill} style={{ width: `${total ? (t.solvedCount / total) * 100 : 0}%` }} />
        </div>
      </div>
      {onAddPlayer && (
        <div>
          <Button size="sm" variant="ghost" icon={<UserPlus />} onClick={onAddPlayer}>
            Add player
          </Button>
        </div>
      )}
    </div>
  );
}

export function NewTeamDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const navigate = useNavigate();
  const dash = useDashboard();
  const [name, setName] = useState('');
  const [isTest, setIsTest] = useState(false);
  const [requireAll, setRequireAll] = useState(true);
  const [campaignId, setCampaignId] = useState('');
  const create = useGmMutation(adminApi.createTeam, { success: (t) => `Team “${t.name}” created` });
  useEffect(() => {
    if (open) {
      setName('');
      setIsTest(false);
      setRequireAll(true);
      setCampaignId(dash.data?.campaign.id ?? '');
    }
  }, [open, dash.data?.campaign.id]);
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="New team"
      footer={
        <>
          <Button onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant="primary" disabled={!name.trim()} loading={create.isPending} onClick={() => create.mutate([name, isTest, requireAll, campaignId || null], { onSuccess: (t) => (onOpenChange(false), navigate(teamLink(t.id))) })}>
            Create team
          </Button>
        </>
      }
    >
      <Stack gap={14}>
        <Field label="Name" hint="Players see it on their board.">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Sam & Jess" autoFocus />
        </Field>
        {(dash.data?.campaigns.length ?? 0) > 1 && (
          <Field label="Puzzle" hint="Which puzzle this team plays. You can move them later.">
            <Select value={campaignId} onChange={(e) => setCampaignId(e.target.value)}>
              {dash.data?.campaigns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <Switch checked={requireAll} onCheckedChange={setRequireAll} label="Wait for everyone" hint="Nothing unlocks until every player on the team has signed in once — so nobody can start before their teammate opens their box." />
        <Switch checked={isTest} onCheckedChange={setIsTest} label="Playtest team" hint="For trial runs: kept out of “everyone” messages and real stats, and easy to reset between runs." />
      </Stack>
    </Dialog>
  );
}
