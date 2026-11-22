import { Ellipsis, KeyRound, LogOut, Pencil, RotateCcw, Send, SkipForward, Smartphone, Trash2, Undo2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ADMIN_PATH } from '../../config';
import { describeDevice, fmtAgo, fmtDateTime, fmtDuration, secondsBetween } from '../../lib/format';
import { useNow } from '../../lib/hooks';
import { Markdown } from '../../ui';
import { Badge, Button, CardSection, CenteredSpinner, ConfirmDialog, Dialog, EmptyState, Field, IconButton, Input, Menu, Stack, TextArea } from '../../ui';
import { adminApi, describeError, useDashboard, useGmMutation, usePlayer, type PlayerDetail, type TimelineRow } from '../api';
import { ActivityFeed, stageLink } from '../components/ActivityFeed';
import { Avatar, LiveFacts, PageHeader, PlayerStatus, presenceOf, StageIcon, Tile } from '../components/bits';
import { ComposeMessage } from '../components/ComposeMessage';
import { randomKey } from './Players';
import s from '../admin.module.css';

type Dialogs = 'edit' | 'key' | 'reset' | 'delete' | 'signout' | 'message' | null;

export function PlayerDetailPage() {
  const { id = '' } = useParams();
  const q = usePlayer(id);
  const dash = useDashboard();
  const now = useNow(1000);
  const navigate = useNavigate();
  const [dialog, setDialog] = useState<Dialogs>(null);

  const signOut = useGmMutation(adminApi.signOutPlayer, { success: (r) => (r.count ? 'Signed out of every device' : 'They weren’t signed in anywhere') });
  const reset = useGmMutation(adminApi.resetPlayer, { success: 'Progress reset — they’ll start from stage 1' });
  const remove = useGmMutation(adminApi.deletePlayer, { success: 'Player deleted' });
  const setSolved = useGmMutation(adminApi.setSolved);
  const resetStage = useGmMutation(adminApi.resetStageProgress, { success: 'Stage reset for this player' });
  const delMsg = useGmMutation(adminApi.deleteMessage, { success: 'Message deleted' });

  if (q.error) return <EmptyState title="Player not found" body={describeError(q.error)} action={<Button onClick={() => navigate(`/${ADMIN_PATH}/players`)}>Back to players</Button>} />;
  if (!q.data || !dash.data) return <CenteredSpinner />;
  const p = q.data;
  const d = dash.data;
  const total = d.stages.filter((x) => x.enabled).length;
  const current = p.timeline.find((t) => t.stageId === p.currentStageId);
  const stageTitle = (sid: string | null) => p.timeline.find((t) => t.stageId === sid)?.title ?? 'a deleted stage';

  return (
    <>
      <PageHeader
        back={{ to: `/${ADMIN_PATH}/players`, label: 'Players' }}
        title={
          <>
            <Avatar name={p.displayName} presence={presenceOf(p)} />
            {p.displayName}
            <PlayerStatus p={p} totalStages={total} />
          </>
        }
        description={`@${p.username} · added ${fmtAgo(p.createdAt, now)}`}
        actions={
          <>
            <Button icon={<Send />} onClick={() => setDialog('message')}>
              Message
            </Button>
            <Menu
              trigger={<IconButton label="More" icon={<Ellipsis />} variant="secondary" />}
              items={[
                { label: 'Edit name & username', icon: <Pencil />, onSelect: () => setDialog('edit') },
                { label: 'Change key', icon: <KeyRound />, onSelect: () => setDialog('key') },
                { label: 'Sign out everywhere', icon: <LogOut />, onSelect: () => setDialog('signout') },
                { separator: true },
                { label: 'Reset all progress…', icon: <RotateCcw />, danger: true, onSelect: () => setDialog('reset') },
                { label: 'Delete player…', icon: <Trash2 />, danger: true, onSelect: () => setDialog('delete') },
              ]}
            />
          </>
        }
      />

      <div className={s.tiles}>
        <Tile label="Progress" value={`${p.solvedCount} / ${total}`} sub={p.completedAt ? `Finished ${fmtDateTime(p.completedAt)}` : current ? `On ${current.number}. ${current.title}` : '—'} />
        <Tile
          label="On this stage"
          value={current?.firstSeenAt && !p.completedAt ? fmtDuration(secondsBetween(current.firstSeenAt, now), { precise: true }) : '—'}
          sub={current ? `${current.attempts.toLocaleString('en-US')} tries so far` : undefined}
        />
        <Tile label="Since first sign-in" value={fmtDuration(secondsBetween(p.startedAt, p.completedAt ?? now))} sub={p.startedAt ? fmtDateTime(p.startedAt) : 'Not started'} />
        <Tile label="Active time" value={fmtDuration(p.activeSeconds)} sub="with the game open and visible" />
      </div>

      <Stack gap={20}>
        <CardSection title="Stages" description="In the current order. Times run from the moment they first opened a stage to the moment they solved it.">
          <Timeline p={p} now={now} onSolved={(sid, v) => setSolved.mutate([p.id, sid, v])} onReset={(sid) => resetStage.mutate([p.id, sid])} />
        </CardSection>

        <div className={s.split}>
          <CardSection title="Activity" description="Every guess, run and sign-in.">
            <ActivityFeed events={p.events} playerName={() => p.displayName} stageTitle={stageTitle} showPlayer={false} limit={80} />
          </CardSection>
          <Stack gap={16}>
            <CardSection title="Messages" actions={<Button size="sm" icon={<Send />} onClick={() => setDialog('message')}>New</Button>}>
              {p.messages.length === 0 ? (
                <p style={{ fontSize: 13, color: 'var(--text-3)' }}>None sent yet.</p>
              ) : (
                <div>
                  {p.messages.map((m) => (
                    <div key={m.id} className={s.msgItem}>
                      <div className={s.msgBody}>
                        <Markdown text={m.body} />
                        <div className={s.msgMeta}>
                          <Badge tone={m.kind === 'hint' ? 'accent' : m.kind === 'taunt' ? 'danger' : 'info'}>{m.kind}</Badge>
                          {m.stageId && <span>on {stageTitle(m.stageId)}</span>}
                          <span>{fmtAgo(m.createdAt, now)}</span>
                          <span>{m.seenAt ? `Seen ${fmtAgo(m.seenAt, now)}` : 'Not seen yet'}</span>
                        </div>
                      </div>
                      <IconButton label="Delete message" icon={<Trash2 />} size="sm" variant="dangerGhost" onClick={() => delMsg.mutate([m.id])} />
                    </div>
                  ))}
                </div>
              )}
            </CardSection>
            <CardSection title="Devices" icon={<Smartphone />} description="Sign-ins, newest first. More than one recent device can mean they shared their key.">
              {p.sessions.length === 0 ? (
                <p style={{ fontSize: 13, color: 'var(--text-3)' }}>Never signed in.</p>
              ) : (
                <div className={s.rowList}>
                  {p.sessions.slice(0, 8).map((x) => (
                    <div key={x.id} className={s.rowItem}>
                      <div className={s.rowText}>
                        <div className={s.rowTitle}>
                          {describeDevice(x.userAgent)}
                          {!x.endedAt && <Badge tone="success">Signed in</Badge>}
                        </div>
                        <div className={s.rowSub}>
                          {fmtDateTime(x.createdAt)} · last seen {fmtAgo(x.lastSeenAt, now)}
                          {x.ip ? ` · ${x.ip}` : ''}
                          {x.endReason ? ` · ${END[x.endReason] ?? x.endReason}` : ''}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardSection>
            <NotesCard p={p} />
          </Stack>
        </div>
      </Stack>

      <ComposeMessage open={dialog === 'message'} onOpenChange={(o) => setDialog(o ? 'message' : null)} players={d.players} stages={d.stages} initialPlayer={p.id} />
      <EditDialog open={dialog === 'edit'} onOpenChange={(o) => setDialog(o ? 'edit' : null)} p={p} />
      <KeyDialog open={dialog === 'key'} onOpenChange={(o) => setDialog(o ? 'key' : null)} p={p} />
      <ConfirmDialog
        open={dialog === 'signout'}
        onOpenChange={(o) => setDialog(o ? 'signout' : null)}
        tone="neutral"
        title={`Sign ${p.displayName} out?`}
        body="Every device they’re signed in on is signed out. Their progress is untouched."
        confirmLabel="Sign out"
        onConfirm={() => signOut.mutateAsync([p.id])}
      />
      <ConfirmDialog
        open={dialog === 'reset'}
        onOpenChange={(o) => setDialog(o ? 'reset' : null)}
        title={`Reset all of ${p.displayName}’s progress?`}
        body="Every solve, timer, counter and best score is wiped and they start again from the first stage. Messages and sign-in history are kept."
        requireText={p.username}
        confirmLabel="Reset progress"
        onConfirm={() => reset.mutateAsync([p.id])}
      />
      <ConfirmDialog
        open={dialog === 'delete'}
        onOpenChange={(o) => setDialog(o ? 'delete' : null)}
        title={`Delete ${p.displayName}?`}
        body="Their login, progress, messages and history are permanently deleted. This can’t be undone."
        requireText={p.username}
        confirmLabel="Delete forever"
        onConfirm={async () => {
          await remove.mutateAsync([p.id]);
          navigate(`/${ADMIN_PATH}/players`);
        }}
      />
    </>
  );
}

const END: Record<string, string> = {
  replaced: 'replaced by a newer sign-in',
  revoked: 'signed out by you',
  signed_out: 'signed out',
  expired: 'expired',
};

function Timeline({ p, now, onSolved, onReset }: { p: PlayerDetail; now: number; onSolved: (stageId: string, v: boolean) => void; onReset: (stageId: string) => void }) {
  return (
    <div className={s.tableWrap}>
      <table className={s.table}>
        <thead>
          <tr>
            <th>Stage</th>
            <th>Status</th>
            <th>Time to solve</th>
            <th>Active</th>
            <th>Tries</th>
            <th>Live</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {p.timeline.map((t) => {
            const isCurrent = t.stageId === p.currentStageId;
            return (
              <tr key={t.stageId} className={isCurrent ? s.current : !t.firstSeenAt ? s.locked : undefined}>
                <td>
                  <Link to={stageLink(t.stageId)} className={s.cellStage}>
                    <StageIcon type={t.type} size="sm" />
                    <span>
                      {t.number != null ? `${t.number}. ` : ''}
                      {t.title}
                    </span>
                  </Link>
                </td>
                <td className={s.nowrap}>
                  <TimelineStatus t={t} isCurrent={isCurrent} />
                </td>
                <td className={s.nowrap}>
                  {t.solvedAt ? fmtDuration(secondsBetween(t.firstSeenAt, t.solvedAt)) : isCurrent && t.firstSeenAt ? `${fmtDuration(secondsBetween(t.firstSeenAt, now))}…` : '—'}
                </td>
                <td className={s.nowrap}>{t.activeSeconds ? fmtDuration(t.activeSeconds) : '—'}</td>
                <td className={s.nowrap}>{t.attempts ? t.attempts.toLocaleString('en-US') : '—'}</td>
                <td>
                  <LiveFacts type={t.type} live={t.live} now={now} />
                </td>
                <td>
                  <Menu
                    trigger={<IconButton label="Stage actions" icon={<Ellipsis />} size="sm" tooltip={false} />}
                    items={[
                      t.solvedAt
                        ? { label: 'Mark unsolved', icon: <Undo2 />, onSelect: () => onSolved(t.stageId, false) }
                        : { label: 'Skip — mark solved', icon: <SkipForward />, onSelect: () => onSolved(t.stageId, true) },
                      { label: 'Reset this stage', icon: <RotateCcw />, onSelect: () => onReset(t.stageId), disabled: !t.firstSeenAt },
                    ]}
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function TimelineStatus({ t, isCurrent }: { t: TimelineRow; isCurrent: boolean }) {
  if (!t.enabled) return <Badge>Draft</Badge>;
  if (t.solvedAt) return <Badge tone="success">{t.solvedBy === 'gm' ? 'Skipped' : 'Solved'}</Badge>;
  if (isCurrent) return <Badge tone="accent" dot>Current</Badge>;
  if (t.firstSeenAt) return <Badge tone="warning">Re-opened</Badge>;
  return <Badge>Locked</Badge>;
}

function NotesCard({ p }: { p: PlayerDetail }) {
  const [notes, setNotes] = useState(p.gmNotes);
  const save = useGmMutation(adminApi.updatePlayer, { success: 'Notes saved' });
  useEffect(() => setNotes(p.gmNotes), [p.gmNotes]);
  return (
    <CardSection title="Private notes">
      <Stack gap={10}>
        <TextArea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Only you can see this." />
        {notes !== p.gmNotes && (
          <div>
            <Button size="sm" variant="primary" loading={save.isPending} onClick={() => save.mutate([p.id, p.username, p.displayName, notes])}>
              Save notes
            </Button>
          </div>
        )}
      </Stack>
    </CardSection>
  );
}

function EditDialog({ open, onOpenChange, p }: { open: boolean; onOpenChange: (o: boolean) => void; p: PlayerDetail }) {
  const [name, setName] = useState(p.displayName);
  const [username, setUsername] = useState(p.username);
  const save = useGmMutation(adminApi.updatePlayer, { success: 'Saved' });
  useEffect(() => {
    if (open) {
      setName(p.displayName);
      setUsername(p.username);
    }
  }, [open, p]);
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Edit player"
      footer={
        <>
          <Button onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant="primary" loading={save.isPending} onClick={() => save.mutate([p.id, username, name, p.gmNotes], { onSuccess: () => onOpenChange(false) })}>
            Save
          </Button>
        </>
      }
    >
      <Stack gap={14}>
        <Field label="Name">
          <Input value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Username" hint="Changing it doesn’t sign them out, but they’ll need the new one next time.">
          <Input value={username} onChange={(e) => setUsername(e.target.value.toLowerCase())} autoCapitalize="none" spellCheck={false} />
        </Field>
      </Stack>
    </Dialog>
  );
}

function KeyDialog({ open, onOpenChange, p }: { open: boolean; onOpenChange: (o: boolean) => void; p: PlayerDetail }) {
  const [key, setKey] = useState('');
  const save = useGmMutation(adminApi.setKey, { success: 'Key changed' });
  useEffect(() => {
    if (open) setKey('');
  }, [open]);
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={`New key for ${p.displayName}`}
      description="Keys are stored hashed, so the old one can’t be shown. Changing it also clears any sign-in lockout. Existing sessions stay signed in."
      footer={
        <>
          <Button onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant="primary" disabled={key.replace(/[^a-z0-9]/gi, '').length < 3} loading={save.isPending} onClick={() => save.mutate([p.id, key], { onSuccess: () => onOpenChange(false) })}>
            Change key
          </Button>
        </>
      }
    >
      <div style={{ display: 'flex', gap: 8 }}>
        <Input value={key} onChange={(e) => setKey(e.target.value.toUpperCase())} mono autoFocus spellCheck={false} autoComplete="off" />
        <Button onClick={() => setKey(randomKey())}>Random</Button>
      </div>
    </Dialog>
  );
}

