import { ArrowRightLeft, Ellipsis, KeyRound, LogOut, Pencil, Send, Smartphone, Trash2, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ADMIN_PATH } from '../../config';
import { describeDevice, fmtAgo, fmtDateTime, fmtDuration } from '../../lib/format';
import { useNow } from '../../lib/hooks';
import { Badge, Button, CardSection, CenteredSpinner, ConfirmDialog, Dialog, EmptyState, Field, IconButton, Input, Markdown, Menu, Select, Stack, TextArea } from '../../ui';
import { adminApi, allStageTitles, describeError, liveTotal, useDashboard, useGmMutation, usePlayer, type PlayerDetail } from '../api';
import { ActivityFeed, stageLink } from '../components/ActivityFeed';
import { Avatar, PageHeader, presenceOf, StageIcon, TestBadge, Tile, whereIs } from '../components/bits';
import { ComposeMessage } from '../components/ComposeMessage';
import { KeyInput } from '../components/NewPlayerDialog';
import { teamLink } from './Teams';
import s from '../admin.module.css';

type Dialogs = 'edit' | 'key' | 'move' | 'delete' | 'signout' | 'message' | null;

export function PlayerDetailPage() {
  const { id = '' } = useParams();
  const q = usePlayer(id);
  const dash = useDashboard();
  const now = useNow(1000);
  const navigate = useNavigate();
  const [dialog, setDialog] = useState<Dialogs>(null);

  const signOut = useGmMutation(adminApi.signOutPlayer, { success: (r) => (r.count ? 'Signed out of every device' : 'They weren’t signed in anywhere') });
  const remove = useGmMutation(adminApi.deletePlayer, { success: 'Player deleted' });
  const delMsg = useGmMutation(adminApi.deleteMessage, { success: 'Message deleted' });

  if (q.error) return <EmptyState title="Player not found" body={describeError(q.error)} action={<Button onClick={() => navigate(`/${ADMIN_PATH}/teams`)}>Back to teams</Button>} />;
  if (!q.data || !dash.data) return <CenteredSpinner />;
  const p = q.data;
  const d = dash.data;
  const total = liveTotal(d, p.team?.campaignId);
  const stageTitle = (sid: string | null) => (sid && d.stageTitles?.[sid]) || 'a deleted stage';
  const mates = d.players.filter((x) => x.teamId === p.teamId && x.id !== p.id);

  return (
    <>
      <PageHeader
        back={{ to: teamLink(p.teamId), label: p.team.name }}
        title={
          <>
            <Avatar name={p.displayName} presence={presenceOf(p)} />
            {p.displayName}
            {p.active ? (
              <Badge tone="success" dot live>
                Playing now
              </Badge>
            ) : p.online ? (
              <Badge tone="warning" dot>
                Tab in background
              </Badge>
            ) : !p.startedAt ? (
              <Badge>Hasn’t signed in</Badge>
            ) : null}
          </>
        }
        description={
          <>
            @{p.username} · on <Link to={teamLink(p.teamId)}>{p.team.name}</Link> <TestBadge t={p.team} />
            {mates.length ? ` with ${mates.map((m) => m.displayName).join(' & ')}` : ''} · {whereIs(p, allStageTitles(d))}
          </>
        }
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
                { label: 'Move to another team', icon: <ArrowRightLeft />, onSelect: () => setDialog('move') },
                { label: 'Sign out everywhere', icon: <LogOut />, onSelect: () => setDialog('signout') },
                { separator: true },
                { label: 'Delete player…', icon: <Trash2 />, danger: true, onSelect: () => setDialog('delete') },
              ]}
            />
          </>
        }
      />

      <div className={s.tiles}>
        <Tile icon={<Users />} label="Team progress" value={`${p.team.solvedCount} / ${total}`} sub={p.team.completedAt ? `Finished ${fmtDateTime(p.team.completedAt)}` : p.team.gateOpen ? 'In progress' : 'Waiting for everyone'} />
        <Tile label="Solved by them" value={p.solvedByThem} sub={mates.length ? `of the team’s ${p.team.solvedCount}` : undefined} />
        <Tile label="Their screen time" value={fmtDuration(p.activeSeconds)} sub="with a challenge open and visible" />
        <Tile label="Last seen" value={p.online ? 'Now' : fmtAgo(p.lastSeenAt, now)} sub={p.startedAt ? `First sign-in ${fmtDateTime(p.startedAt)}` : 'Never signed in'} />
      </div>

      <Stack gap={20}>
        <CardSection title="What they’ve worked on" description="Their own share of each challenge: when they first opened it, how long they had it open, and their tries.">
          {p.stages.length === 0 ? (
            <p style={{ fontSize: 13, color: 'var(--text-3)' }}>Nothing yet.</p>
          ) : (
            <div className={s.tableWrap}>
              <table className={s.table}>
                <thead>
                  <tr>
                    <th>Stage</th>
                    <th>First opened</th>
                    <th>Time on it</th>
                    <th>Tries</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {p.stages.map((r) => (
                    <tr key={r.stageId}>
                      <td>
                        <Link to={stageLink(r.stageId)} className={s.cellStage}>
                          <StageIcon type={r.type} size="sm" />
                          <span>
                            {r.number != null ? `${r.number}. ` : ''}
                            {r.title}
                          </span>
                        </Link>
                      </td>
                      <td className={s.nowrap}>{fmtDateTime(r.firstOpenedAt)}</td>
                      <td className={s.nowrap}>{r.activeSeconds ? fmtDuration(r.activeSeconds) : '—'}</td>
                      <td className={s.nowrap}>{r.attempts ? r.attempts.toLocaleString('en-US') : '—'}</td>
                      <td>{r.solvedByThem && <Badge tone="success">Solved it</Badge>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardSection>

        <div className={s.split}>
          <CardSection title="Activity" description="Everything they did.">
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
                          {m.scripted && <Badge>scripted</Badge>}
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
            <CardSection title="Devices" icon={<Smartphone />} description="Sign-ins, newest first. Each person can be signed in on one device at a time.">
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

      <ComposeMessage open={dialog === 'message'} onOpenChange={(o) => setDialog(o ? 'message' : null)} dash={d} initialPlayer={p.id} />
      <EditDialog open={dialog === 'edit'} onOpenChange={(o) => setDialog(o ? 'edit' : null)} p={p} />
      <KeyDialog open={dialog === 'key'} onOpenChange={(o) => setDialog(o ? 'key' : null)} p={p} />
      <MoveDialog open={dialog === 'move'} onOpenChange={(o) => setDialog(o ? 'move' : null)} p={p} teams={d.teams} />
      <ConfirmDialog
        open={dialog === 'signout'}
        onOpenChange={(o) => setDialog(o ? 'signout' : null)}
        tone="neutral"
        title={`Sign ${p.displayName} out?`}
        body="Their device is signed out. The team’s progress is untouched."
        confirmLabel="Sign out"
        onConfirm={() => signOut.mutateAsync([p.id])}
      />
      <ConfirmDialog
        open={dialog === 'delete'}
        onOpenChange={(o) => setDialog(o ? 'delete' : null)}
        title={`Delete ${p.displayName}?`}
        body="Their login, messages and history are permanently deleted. The team keeps its progress. This can’t be undone."
        requireText={p.username}
        confirmLabel="Delete forever"
        onConfirm={async () => {
          await remove.mutateAsync([p.id]);
          navigate(teamLink(p.teamId));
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
      <KeyInput value={key} onChange={setKey} autoFocus />
    </Dialog>
  );
}

function MoveDialog({ open, onOpenChange, p, teams }: { open: boolean; onOpenChange: (o: boolean) => void; p: PlayerDetail; teams: { id: string; name: string; isTest: boolean }[] }) {
  const others = teams.filter((t) => t.id !== p.teamId);
  const [pick, setPick] = useState('');
  const move = useGmMutation(adminApi.movePlayer, { success: 'Moved' });
  useEffect(() => {
    if (open) setPick(others[0]?.id ?? '');
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Move ${p.displayName}`}
      description="Progress belongs to teams: they’ll pick up wherever the new team is."
      footer={
        <>
          <Button onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant="primary" disabled={!pick} loading={move.isPending} onClick={() => move.mutate([p.id, pick], { onSuccess: () => onOpenChange(false) })}>
            Move
          </Button>
        </>
      }
    >
      {others.length ? (
        <Field label="New team">
          <Select value={pick} onChange={(e) => setPick(e.target.value)}>
            {others.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
                {t.isTest ? ' (playtest)' : ''}
              </option>
            ))}
          </Select>
        </Field>
      ) : (
        <p style={{ fontSize: 14, color: 'var(--text-3)' }}>There’s no other team yet. Create one on the Teams page.</p>
      )}
    </Dialog>
  );
}
