import { Dices, Plus, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { fmtAgo, fmtDuration, secondsBetween } from '../../lib/format';
import { useNow } from '../../lib/hooks';
import { Button, Card, CenteredSpinner, Dialog, EmptyState, Field, Input, Stack } from '../../ui';
import { adminApi, useDashboard, useGmMutation } from '../api';
import { playerLink } from '../components/ActivityFeed';
import { Avatar, PageHeader, PlayerStatus, presenceOf, StageIcon } from '../components/bits';
import s from '../admin.module.css';

export function Players() {
  const dash = useDashboard();
  const now = useNow(1000);
  const [params, setParams] = useSearchParams();
  const [creating, setCreating] = useState(params.get('new') === '1');
  if (!dash.data) return <CenteredSpinner />;
  const d = dash.data;
  const total = d.stages.filter((x) => x.enabled).length;

  return (
    <>
      <PageHeader
        title="Players"
        description="Each player signs in with a username and a key. Only one device can be signed in per player — a new sign-in kicks the old one."
        actions={
          <Button variant="primary" icon={<Plus />} onClick={() => setCreating(true)}>
            New player
          </Button>
        }
      />
      {d.players.length === 0 ? (
        <Card>
          <EmptyState icon={<Users />} title="No players yet" body="Create one for each person who’ll play — including a test account for whoever’s helping you playtest." />
        </Card>
      ) : (
        <Card>
          <div className={s.tableWrap}>
            <table className={s.table}>
              <thead>
                <tr>
                  <th>Player</th>
                  <th>Status</th>
                  <th>Current stage</th>
                  <th>On it for</th>
                  <th>Progress</th>
                  <th>Active</th>
                  <th>Last seen</th>
                </tr>
              </thead>
              <tbody>
                {d.players.map((p) => {
                  const st = d.stages.find((x) => x.id === p.currentStageId);
                  return (
                    <tr key={p.id}>
                      <td>
                        <Link to={playerLink(p.id)} className={s.cellStage} style={{ minWidth: 160 }}>
                          <Avatar name={p.displayName} size="sm" presence={presenceOf(p)} />
                          <span>
                            {p.displayName}
                            <span style={{ display: 'block', fontSize: 12, color: 'var(--text-3)', fontWeight: 400 }}>@{p.username}</span>
                          </span>
                        </Link>
                      </td>
                      <td className={s.nowrap}>
                        <PlayerStatus p={p} totalStages={total} />
                      </td>
                      <td>
                        {st ? (
                          <span className={s.cellStage} style={{ minWidth: 180 }}>
                            <StageIcon type={st.type} size="sm" />
                            {st.number}. {st.title}
                          </span>
                        ) : p.completedAt ? (
                          'Finished'
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className={s.nowrap}>{p.currentStageSince && !p.completedAt ? fmtDuration(secondsBetween(p.currentStageSince, now)) : '—'}</td>
                      <td className={s.nowrap}>
                        {p.solvedCount} / {total}
                      </td>
                      <td className={s.nowrap}>{fmtDuration(p.activeSeconds)}</td>
                      <td className={s.nowrap}>{p.online ? 'Now' : fmtAgo(p.lastSeenAt, now)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
      <NewPlayerDialog
        open={creating}
        onOpenChange={(o) => {
          setCreating(o);
          if (!o && params.get('new')) setParams({}, { replace: true });
        }}
      />
    </>
  );
}

export function randomKey(len = 7): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  return [...bytes].map((b) => alphabet[b % alphabet.length]).join('');
}

function NewPlayerDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [touched, setTouched] = useState(false);
  const [key, setKey] = useState('');
  const create = useGmMutation(adminApi.createPlayer, { success: (p) => `${p.displayName} can sign in now` });

  useEffect(() => {
    if (open) {
      setName('');
      setUsername('');
      setTouched(false);
      setKey('');
    }
  }, [open]);

  const suggested = name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '').slice(0, 32);
  const user = touched ? username : suggested;

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="New player"
      description="They’ll sign in with the username and key. You can change either later."
      footer={
        <>
          <Button onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button
            variant="primary"
            loading={create.isPending}
            disabled={!user || key.replace(/[^a-z0-9]/gi, '').length < 3}
            onClick={() =>
              create.mutate([user, name || user, key], {
                onSuccess: (p) => {
                  onOpenChange(false);
                  navigate(playerLink(p.id));
                },
              })
            }
          >
            Create player
          </Button>
        </>
      }
    >
      <Stack gap={14}>
        <Field label="Name" hint="Shown in the game, e.g. in “Well played, {player}.”">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Alex" autoFocus />
        </Field>
        <Field label="Username" hint="Lowercase letters, numbers, dots or dashes.">
          <Input
            value={user}
            onChange={(e) => {
              setTouched(true);
              setUsername(e.target.value.toLowerCase());
            }}
            placeholder="alex"
            autoCapitalize="none"
            spellCheck={false}
          />
        </Field>
        <Field label="Key" hint="Their password. Capitals, spaces and dashes are ignored, so “red fox-7” works for REDFOX7.">
          <div style={{ display: 'flex', gap: 8 }}>
            <Input value={key} onChange={(e) => setKey(e.target.value.toUpperCase())} mono placeholder="REDFOX7" spellCheck={false} autoComplete="off" />
            <Button icon={<Dices />} onClick={() => setKey(randomKey())}>
              Random
            </Button>
          </div>
        </Field>
      </Stack>
    </Dialog>
  );
}
