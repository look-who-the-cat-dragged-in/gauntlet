import { FlaskConical, Plus, UserPlus, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { ADMIN_PATH } from '../../config';
import { fmtDuration, secondsBetween } from '../../lib/format';
import { useNow } from '../../lib/hooks';
import { Button, Card, CenteredSpinner, Dialog, EmptyState, Field, Input, Stack, Switch } from '../../ui';
import { adminApi, useDashboard, useGmMutation, type Dashboard, type TeamSummary } from '../api';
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
              <div className={s.teamGrid}>
                {real.map((t) => (
                  <TeamCard key={t.id} t={t} d={d} onAddPlayer={() => setNewPlayer({ open: true, team: t.id })} />
                ))}
              </div>
            </section>
          )}
          {tests.length > 0 && (
            <section>
              <div className={s.sectionTitle}>
                <FlaskConical size={13} style={{ verticalAlign: -2, marginRight: 6 }} />
                Playtest teams
              </div>
              <div className={s.teamGrid}>
                {tests.map((t) => (
                  <TeamCard key={t.id} t={t} d={d} onAddPlayer={() => setNewPlayer({ open: true, team: t.id })} />
                ))}
              </div>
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

export function TeamCard({ t, d, onAddPlayer }: { t: TeamSummary; d: Dashboard; onAddPlayer?: () => void }) {
  const now = useNow(1000);
  const members = t.memberIds.map((id) => d.players.find((p) => p.id === id)).filter((p): p is NonNullable<typeof p> => !!p);
  const total = d.stages.filter((x) => x.enabled).length;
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
            <span className={s.memberWhere}>{whereIs(p, d.stages)}</span>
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
  const [name, setName] = useState('');
  const [isTest, setIsTest] = useState(false);
  const [requireAll, setRequireAll] = useState(true);
  const create = useGmMutation(adminApi.createTeam, { success: (t) => `Team “${t.name}” created` });
  useEffect(() => {
    if (open) {
      setName('');
      setIsTest(false);
      setRequireAll(true);
    }
  }, [open]);
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="New team"
      footer={
        <>
          <Button onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant="primary" disabled={!name.trim()} loading={create.isPending} onClick={() => create.mutate([name, isTest, requireAll], { onSuccess: (t) => (onOpenChange(false), navigate(teamLink(t.id))) })}>
            Create team
          </Button>
        </>
      }
    >
      <Stack gap={14}>
        <Field label="Name" hint="Players see it on their board.">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Sam & Jess" autoFocus />
        </Field>
        <Switch checked={requireAll} onCheckedChange={setRequireAll} label="Wait for everyone" hint="Nothing unlocks until every player on the team has signed in once — so nobody can start before their teammate opens their box." />
        <Switch checked={isTest} onCheckedChange={setIsTest} label="Playtest team" hint="For trial runs: kept out of “everyone” messages and real stats, and easy to reset between runs." />
      </Stack>
    </Dialog>
  );
}
