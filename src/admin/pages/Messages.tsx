import { MessageSquare, Send, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { fmtAgo } from '../../lib/format';
import { useNow } from '../../lib/hooks';
import { Badge, Button, Card, CenteredSpinner, EmptyState, IconButton, Markdown, Segmented } from '../../ui';
import { adminApi, useDashboard, useGmMutation, useMessages } from '../api';
import { Avatar, PageHeader } from '../components/bits';
import { ComposeMessage } from '../components/ComposeMessage';
import s from '../admin.module.css';

export function Messages() {
  const dash = useDashboard();
  const msgs = useMessages();
  const now = useNow(30_000);
  const [compose, setCompose] = useState(false);
  const [filter, setFilter] = useState<'all' | 'unseen'>('all');
  const del = useGmMutation(adminApi.deleteMessage, { success: 'Message deleted' });

  if (!dash.data || !msgs.data) return <CenteredSpinner />;
  const d = dash.data;
  const list = msgs.data.filter((m) => filter === 'all' || !m.seenAt);
  const player = (id?: string) => d.players.find((p) => p.id === id);
  const stage = (id: string | null) => (id && d.stageTitles?.[id] ? { id, title: d.stageTitles[id] } : undefined);

  return (
    <>
      <PageHeader
        title="Messages"
        description="Hints, notes and taunts — sent by you, or fired by a stage’s scripted messages. They pop up on the player’s screen within seconds if they’re playing."
        actions={
          <Button variant="primary" icon={<Send />} onClick={() => setCompose(true)} disabled={!d.players.length}>
            New message
          </Button>
        }
      />
      <div style={{ marginBottom: 14 }}>
        <Segmented
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: `All (${msgs.data.length})` },
            { value: 'unseen', label: `Not seen yet (${msgs.data.filter((m) => !m.seenAt).length})` },
          ]}
        />
      </div>
      <Card padded>
        {list.length === 0 ? (
          <EmptyState icon={<MessageSquare />} title={filter === 'all' ? 'No messages yet' : 'Everything’s been read'} body="Send a hint when someone’s been stuck for a while — or a taunt when they’re flying through." />
        ) : (
          list.map((m) => {
            const p = player(m.playerId);
            const st = stage(m.stageId);
            return (
              <div key={m.id} className={s.msgItem}>
                <Avatar name={p?.displayName ?? '?'} size="sm" />
                <div className={s.msgBody}>
                  <Markdown text={m.body} />
                  <div className={s.msgMeta}>
                    <b style={{ color: 'var(--text)' }}>{p?.displayName ?? 'Deleted player'}</b>
                    {p && <span>{d.teams.find((t) => t.id === p.teamId)?.name}</span>}
                    <Badge tone={m.kind === 'hint' ? 'accent' : m.kind === 'taunt' ? 'danger' : 'info'}>{m.kind}</Badge>
                    {m.scripted && <Badge>scripted</Badge>}
                    {st && <span>pinned to {st.title}</span>}
                    <span>sent {fmtAgo(m.createdAt, now)}</span>
                    <span>{m.seenAt ? `seen ${fmtAgo(m.seenAt, now)}` : 'not seen yet'}</span>
                  </div>
                </div>
                <IconButton label="Delete message" icon={<Trash2 />} size="sm" variant="dangerGhost" onClick={() => del.mutate([m.id])} />
              </div>
            );
          })
        )}
      </Card>
      <ComposeMessage open={compose} onOpenChange={setCompose} dash={d} />
    </>
  );
}
