import { Ellipsis, FlaskConical, LogOut, Pencil, RotateCcw, Send, SkipForward, Trash2, Undo2, UserPlus, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ADMIN_PATH } from '../../config';
import { fmtAgo, fmtDateTime, fmtDuration, secondsBetween } from '../../lib/format';
import { useNow } from '../../lib/hooks';
import { Badge, Button, CardSection, CenteredSpinner, ConfirmDialog, Dialog, EmptyState, Field, IconButton, Input, Markdown, Menu, Select, Stack, Switch, TextArea } from '../../ui';
import { adminApi, allStageTitles, campaignName, describeError, liveTotal, useDashboard, useGmMutation, useTeam, type PlayerSummary, type TeamDetail, type TimelineRow } from '../api';
import { ActivityFeed, playerLink, stageLink } from '../components/ActivityFeed';
import { Avatar, LiveFacts, PageHeader, presenceOf, StageIcon, TeamStatus, TestBadge, Tile, whereIs } from '../components/bits';
import { ComposeMessage } from '../components/ComposeMessage';
import { NewPlayerDialog } from '../components/NewPlayerDialog';
import s from '../admin.module.css';

type Dialogs = 'edit' | 'reset' | 'delete' | 'signout' | 'message' | 'add' | 'move' | null;

export function TeamDetailPage() {
  const { id = '' } = useParams();
  const q = useTeam(id);
  const dash = useDashboard();
  const now = useNow(1000);
  const navigate = useNavigate();
  const [dialog, setDialog] = useState<Dialogs>(null);
  const [rejoin, setRejoin] = useState(false);

  const reset = useGmMutation(adminApi.resetTeam, { success: 'Progress reset — they start from the top' });
  const remove = useGmMutation(adminApi.deleteTeam, { success: 'Team deleted' });
  const signOut = useGmMutation(adminApi.signOutTeam, { success: (r) => (r.count ? `Signed out ${r.count} device${r.count === 1 ? '' : 's'}` : 'Nobody was signed in') });
  const setSolved = useGmMutation(adminApi.setSolved);
  const resetStage = useGmMutation(adminApi.resetStageProgress, { success: 'Stage reset for this team' });
  const delMsg = useGmMutation(adminApi.deleteMessage, { success: 'Message deleted' });

  if (q.error) return <EmptyState title="Team not found" body={describeError(q.error)} action={<Button onClick={() => navigate(`/${ADMIN_PATH}/teams`)}>Back to teams</Button>} />;
  if (!q.data || !dash.data) return <CenteredSpinner />;
  const t = q.data;
  const d = dash.data;
  const total = liveTotal(d, t.campaignId);
  const name = (pid: string | null) => t.members.find((m) => m.id === pid)?.displayName ?? d.players.find((p) => p.id === pid)?.displayName ?? 'Someone';
  const stageTitle = (sid: string | null) => t.timeline.find((x) => x.stageId === sid)?.title ?? 'a deleted stage';
  const open = t.timeline.filter((x) => x.available);
  // The server counts sections from 0 when the first stage isn't a checkpoint; show them from 1.
  const offset = t.timeline.find((x) => x.enabled)?.phase === 0 ? 1 : 0;
  const elapsed = t.unlockedAt ? secondsBetween(t.unlockedAt, t.completedAt ?? now) : null;

  return (
    <>
      <PageHeader
        back={{ to: `/${ADMIN_PATH}/teams`, label: 'Teams' }}
        title={
          <>
            {t.name}
            <TestBadge t={t} />
            <TeamStatus t={t} totalStages={total} />
          </>
        }
        description={`${campaignName(d, t.campaignId)} · ${t.members.length} player${t.members.length === 1 ? '' : 's'} · ${t.requireAll ? 'waits for everyone to sign in' : 'starts on the first sign-in'} · created ${fmtAgo(t.createdAt, now)}`}
        actions={
          <>
            <Button icon={<Send />} onClick={() => setDialog('message')} disabled={!t.members.length}>
              Message team
            </Button>
            <Menu
              trigger={<IconButton label="More" icon={<Ellipsis />} variant="secondary" />}
              items={[
                { label: 'Team settings', icon: <Pencil />, onSelect: () => setDialog('edit') },
                { label: 'Add a new player', icon: <UserPlus />, onSelect: () => setDialog('add') },
                { label: 'Move a player here', icon: <Users />, onSelect: () => setDialog('move') },
                { label: 'Sign everyone out', icon: <LogOut />, onSelect: () => setDialog('signout') },
                { separator: true },
                { label: 'Reset progress…', icon: <RotateCcw />, danger: true, onSelect: () => setDialog('reset') },
                { label: 'Delete team…', icon: <Trash2 />, danger: true, onSelect: () => setDialog('delete') },
              ]}
            />
          </>
        }
      />

      <div className={s.tiles}>
        <Tile label="Progress" value={`${t.solvedCount} / ${total}`} sub={t.completedAt ? `Finished ${fmtDateTime(t.completedAt)}` : t.phase != null ? `Section ${t.phase + offset} · ${open.length} open` : '—'} />
        <Tile label="Since the start" value={elapsed != null ? fmtDuration(elapsed, { precise: elapsed < 3600 }) : '—'} sub={t.unlockedAt ? `Unlocked ${fmtDateTime(t.unlockedAt)}` : t.gateOpen ? 'Not started' : 'Waiting for everyone'} />
        <Tile label="Person-time" value={fmtDuration(t.activeSeconds)} sub="everyone’s screen time on challenges, added up" />
        <Tile label="Open now" value={open.length} sub={open.slice(0, 2).map((x) => x.title).join(', ') || '—'} />
      </div>

      <Stack gap={20}>
        <CardSection title="Players" icon={<Users />}>
          {t.members.length === 0 ? (
            <p style={{ fontSize: 13, color: 'var(--text-3)' }}>Nobody on this team yet. Add a player, or move one here.</p>
          ) : (
            <div className={s.rowList}>
              {t.members.map((p) => (
                <MemberRow key={p.id} p={p} where={whereIs(p, allStageTitles(d))} now={now} />
              ))}
            </div>
          )}
        </CardSection>

        <CardSection title="Stages" description="In order, grouped by section. Times run from the first time anyone opened a stage to the moment it was solved.">
          <Timeline t={t} offset={offset} now={now} name={name} onSolved={(sid, v) => setSolved.mutate([t.id, sid, v])} onReset={(sid) => resetStage.mutate([t.id, sid])} />
        </CardSection>

        <div className={s.split}>
          <CardSection title="Activity" description="Every guess, solve and sign-in, by whoever did it.">
            <ActivityFeed events={t.events} playerName={name} stageTitle={stageTitle} teamName={() => t.name} limit={100} />
          </CardSection>
          <Stack gap={16}>
            <CardSection title="Messages" actions={<Button size="sm" icon={<Send />} onClick={() => setDialog('message')}>New</Button>}>
              {t.messages.length === 0 ? (
                <p style={{ fontSize: 13, color: 'var(--text-3)' }}>None sent yet.</p>
              ) : (
                <div>
                  {t.messages.slice(0, 40).map((m) => (
                    <div key={m.id} className={s.msgItem}>
                      <Avatar name={name(m.playerId ?? null)} size="sm" />
                      <div className={s.msgBody}>
                        <Markdown text={m.body} />
                        <div className={s.msgMeta}>
                          <b style={{ color: 'var(--text)' }}>{name(m.playerId ?? null)}</b>
                          <Badge tone={m.kind === 'hint' ? 'accent' : m.kind === 'taunt' ? 'danger' : 'info'}>{m.kind}</Badge>
                          {m.scripted && <Badge>scripted</Badge>}
                          {m.stageId && <span>on {stageTitle(m.stageId)}</span>}
                          <span>{fmtAgo(m.createdAt, now)}</span>
                          <span>{m.seenAt ? `seen ${fmtAgo(m.seenAt, now)}` : 'not seen yet'}</span>
                        </div>
                      </div>
                      <IconButton label="Delete message" icon={<Trash2 />} size="sm" variant="dangerGhost" onClick={() => delMsg.mutate([m.id])} />
                    </div>
                  ))}
                </div>
              )}
            </CardSection>
            <NotesCard t={t} />
          </Stack>
        </div>
      </Stack>

      <ComposeMessage open={dialog === 'message'} onOpenChange={(o) => setDialog(o ? 'message' : null)} dash={d} initialTeam={t.id} />
      <EditTeamDialog open={dialog === 'edit'} onOpenChange={(o) => setDialog(o ? 'edit' : null)} t={t} />
      <NewPlayerDialog open={dialog === 'add'} onOpenChange={(o) => setDialog(o ? 'add' : null)} teams={d.teams} initialTeam={t.id} />
      <MoveHereDialog open={dialog === 'move'} onOpenChange={(o) => setDialog(o ? 'move' : null)} t={t} players={d.players.filter((p) => p.teamId !== t.id)} teamName={(tid) => d.teams.find((x) => x.id === tid)?.name ?? ''} />
      <ConfirmDialog
        open={dialog === 'signout'}
        onOpenChange={(o) => setDialog(o ? 'signout' : null)}
        tone="neutral"
        title={`Sign everyone on ${t.name} out?`}
        body="Every device is signed out. Progress is untouched."
        confirmLabel="Sign out"
        onConfirm={() => signOut.mutateAsync([t.id])}
      />
      <ConfirmDialog
        open={dialog === 'reset'}
        onOpenChange={(o) => {
          setDialog(o ? 'reset' : null);
          if (!o) setRejoin(false);
        }}
        title={`Reset ${t.name}’s progress?`}
        body={
          <>
            Every solve, timer, counter and best score is wiped; scripted taunts can fire again. Messages and sign-in history are kept.
            <span style={{ display: 'block', marginTop: 12 }}>
              <Switch checked={rejoin} onCheckedChange={setRejoin} label="Full dress rehearsal" hint="Also sign everyone out and forget they’d signed in, so the “wait for your teammate” screen comes back." />
            </span>
          </>
        }
        requireText={t.isTest ? undefined : t.name}
        confirmLabel="Reset progress"
        onConfirm={() => reset.mutateAsync([t.id, rejoin])}
      />
      <ConfirmDialog
        open={dialog === 'delete'}
        onOpenChange={(o) => setDialog(o ? 'delete' : null)}
        title={`Delete ${t.name}?`}
        body={t.members.length ? `This also deletes its ${t.members.length} player${t.members.length === 1 ? '' : 's'} — their logins, progress, messages and history. To keep them, move them to another team first.` : 'The team is empty, so nothing else is lost.'}
        requireText={t.name}
        confirmLabel="Delete forever"
        onConfirm={async () => {
          await remove.mutateAsync([t.id, true]);
          navigate(`/${ADMIN_PATH}/teams`);
        }}
      />
    </>
  );
}

function MemberRow({ p, where, now }: { p: PlayerSummary; where: string; now: number }) {
  return (
    <div className={s.rowItem}>
      <Avatar name={p.displayName} size="sm" presence={presenceOf(p)} />
      <div className={s.rowText}>
        <div className={s.rowTitle}>
          <Link to={playerLink(p.id)} style={{ color: 'inherit', textDecoration: 'none' }}>
            {p.displayName}
          </Link>
          <span style={{ fontWeight: 400, color: 'var(--text-3)' }}>@{p.username}</span>
          {!p.startedAt && <Badge tone="warning">Hasn’t signed in</Badge>}
        </div>
        <div className={s.rowSub}>
          {where} · solved {p.solvedByThem} · {fmtDuration(p.activeSeconds)} on challenges
          {p.lastSeenAt && !p.online ? ` · last seen ${fmtAgo(p.lastSeenAt, now)}` : ''}
        </div>
      </div>
    </div>
  );
}

function Timeline({ t, offset, now, name, onSolved, onReset }: { t: TeamDetail; offset: number; now: number; name: (id: string | null) => string; onSolved: (stageId: string, v: boolean) => void; onReset: (stageId: string) => void }) {
  let lastPhase: number | null | undefined;
  return (
    <div className={s.tableWrap}>
      <table className={s.table}>
        <thead>
          <tr>
            <th>Stage</th>
            <th>Status</th>
            <th>Time to solve</th>
            <th>Person-time</th>
            <th>Tries</th>
            <th>Live</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {t.timeline.map((row) => {
            const divider = row.enabled && row.phase !== lastPhase && lastPhase !== undefined;
            lastPhase = row.enabled ? row.phase : lastPhase;
            return [
              divider ? (
                <tr key={`${row.stageId}-div`} className={s.sectionRow}>
                  <td colSpan={7}>Section {(row.phase ?? 0) + offset} · unlocks when everything above is solved</td>
                </tr>
              ) : null,
              <tr key={row.stageId} className={row.available ? s.current : !row.firstOpenedAt && !row.solvedAt ? s.locked : undefined}>
                <td>
                  <Link to={stageLink(row.stageId)} className={s.cellStage}>
                    <StageIcon type={row.type} size="sm" />
                    <span>
                      {row.number != null ? `${row.number}. ` : ''}
                      {row.title}
                    </span>
                  </Link>
                </td>
                <td className={s.nowrap}>
                  <RowStatus row={row} name={name} />
                </td>
                <td className={s.nowrap}>
                  {row.solvedAt && row.solvedBy === 'gm'
                    ? '—'
                    : row.solvedAt
                    ? fmtDuration(secondsBetween(row.firstOpenedAt ?? row.unlockedAt, row.solvedAt))
                    : row.available && row.firstOpenedAt
                      ? `${fmtDuration(secondsBetween(row.firstOpenedAt, now))}…`
                      : '—'}
                </td>
                <td className={s.nowrap}>
                  {row.activeSeconds ? fmtDuration(row.activeSeconds) : '—'}
                  {row.members.length > 1 && <div className={s.split2}>{row.members.map((m) => `${name(m.playerId).split(' ')[0]} ${fmtDuration(m.activeSeconds)}`).join(' · ')}</div>}
                </td>
                <td className={s.nowrap}>{row.attempts ? row.attempts.toLocaleString('en-US') : '—'}</td>
                <td>
                  <LiveFacts type={row.type} live={row.live} now={now} names={name} />
                </td>
                <td>
                  <Menu
                    trigger={<IconButton label="Stage actions" icon={<Ellipsis />} size="sm" tooltip={false} />}
                    items={[
                      row.solvedAt
                        ? { label: 'Mark unsolved', icon: <Undo2 />, onSelect: () => onSolved(row.stageId, false) }
                        : { label: 'Skip — mark solved', icon: <SkipForward />, onSelect: () => onSolved(row.stageId, true) },
                      { label: 'Reset this stage', icon: <RotateCcw />, onSelect: () => onReset(row.stageId), disabled: !row.unlockedAt },
                    ]}
                  />
                </td>
              </tr>,
            ];
          })}
        </tbody>
      </table>
    </div>
  );
}

function RowStatus({ row, name }: { row: TimelineRow; name: (id: string | null) => string }) {
  if (!row.enabled) return <Badge>Draft</Badge>;
  if (row.solvedAt) return <Badge tone="success">{row.solvedBy === 'gm' ? 'Skipped' : `Solved by ${name(row.solvedByPlayer)}`}</Badge>;
  if (row.available)
    return (
      <Badge tone="accent" dot>
        {row.firstOpenedAt ? 'Open · started' : 'Open'}
      </Badge>
    );
  if (row.unlockedAt) return <Badge tone="warning">Re-opened</Badge>;
  return <Badge>Locked</Badge>;
}

function NotesCard({ t }: { t: TeamDetail }) {
  const [notes, setNotes] = useState(t.gmNotes);
  const save = useGmMutation(adminApi.updateTeam, { success: 'Notes saved' });
  useEffect(() => setNotes(t.gmNotes), [t.gmNotes]);
  return (
    <CardSection title="Private notes">
      <Stack gap={10}>
        <TextArea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Only you can see this. Handy for playtest observations." />
        {notes !== t.gmNotes && (
          <div>
            <Button size="sm" variant="primary" loading={save.isPending} onClick={() => save.mutate([t.id, { gmNotes: notes }])}>
              Save notes
            </Button>
          </div>
        )}
      </Stack>
    </CardSection>
  );
}

function EditTeamDialog({ open, onOpenChange, t }: { open: boolean; onOpenChange: (o: boolean) => void; t: TeamDetail }) {
  const [name, setName] = useState(t.name);
  const [isTest, setIsTest] = useState(t.isTest);
  const [requireAll, setRequireAll] = useState(t.requireAll);
  const [campaignId, setCampaignId] = useState(t.campaignId);
  const dash = useDashboard();
  const save = useGmMutation(adminApi.updateTeam, { success: 'Saved' });
  useEffect(() => {
    if (open) {
      setName(t.name);
      setIsTest(t.isTest);
      setRequireAll(t.requireAll);
      setCampaignId(t.campaignId);
    }
  }, [open, t]);
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Team settings"
      footer={
        <>
          <Button onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant="primary" loading={save.isPending} onClick={() => save.mutate([t.id, { name, isTest, requireAll, campaignId }], { onSuccess: () => onOpenChange(false) })}>
            Save
          </Button>
        </>
      }
    >
      <Stack gap={14}>
        <Field label="Name">
          <Input value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        {(dash.data?.campaigns.length ?? 0) > 1 && (
          <Field label="Puzzle" hint="Moving a team keeps what they did in the old puzzle (it’s there if you move them back).">
            <Select value={campaignId} onChange={(e) => setCampaignId(e.target.value)}>
              {dash.data?.campaigns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <Switch checked={requireAll} onCheckedChange={setRequireAll} label="Wait for everyone" hint="Nothing unlocks until every player on the team has signed in once." />
        <Switch checked={isTest} onCheckedChange={setIsTest} label={<><FlaskConical size={13} style={{ verticalAlign: -2 }} /> Playtest team</>} hint="Kept out of “everyone” messages and real stats." />
      </Stack>
    </Dialog>
  );
}

function MoveHereDialog({ open, onOpenChange, t, players, teamName }: { open: boolean; onOpenChange: (o: boolean) => void; t: TeamDetail; players: PlayerSummary[]; teamName: (id: string) => string }) {
  const [pick, setPick] = useState('');
  const move = useGmMutation(adminApi.movePlayer, { success: (p) => `${p.displayName} moved to ${t.name}` });
  useEffect(() => {
    if (open) setPick(players[0]?.id ?? '');
  }, [open, players]);
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Move a player to ${t.name}`}
      description="Progress belongs to teams, so they pick up wherever this team is. Their personal history comes with them."
      footer={
        <>
          <Button onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant="primary" disabled={!pick} loading={move.isPending} onClick={() => move.mutate([pick, t.id], { onSuccess: () => onOpenChange(false) })}>
            Move
          </Button>
        </>
      }
    >
      {players.length === 0 ? (
        <p style={{ fontSize: 14, color: 'var(--text-3)' }}>Every player is already on this team.</p>
      ) : (
        <Field label="Player">
          <Select value={pick} onChange={(e) => setPick(e.target.value)}>
            {players.map((p) => (
              <option key={p.id} value={p.id}>
                {p.displayName} (now on {teamName(p.teamId)})
              </option>
            ))}
          </Select>
        </Field>
      )}
    </Dialog>
  );
}
