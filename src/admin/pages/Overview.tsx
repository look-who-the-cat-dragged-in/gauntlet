import { Activity, Flag, ListOrdered, Plus, Send, Users, Wifi } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { ADMIN_PATH } from '../../config';
import { fmtDuration, secondsBetween } from '../../lib/format';
import { useNow } from '../../lib/hooks';
import { Badge, Button, Card, CardSection, CenteredSpinner, EmptyState } from '../../ui';
import { useDashboard, type Dashboard, type PlayerSummary } from '../api';
import { ActivityFeed, playerLink } from '../components/ActivityFeed';
import { Avatar, PageHeader, PlayerStatus, presenceOf, StageIcon, Tile } from '../components/bits';
import { ComposeMessage } from '../components/ComposeMessage';
import s from '../admin.module.css';

export function Overview() {
  const dash = useDashboard();
  const [compose, setCompose] = useState<{ open: boolean; player?: string }>({ open: false });
  const navigate = useNavigate();

  if (!dash.data) return <CenteredSpinner />;
  const d = dash.data;
  const live = d.stages.filter((x) => x.enabled);
  const playerName = (id: string | null) => d.players.find((p) => p.id === id)?.displayName ?? 'Someone';
  const stageTitle = (id: string | null) => d.stages.find((x) => x.id === id)?.title ?? 'a deleted stage';

  return (
    <>
      <PageHeader
        title={
          <>
            Overview
            <Badge tone="success" dot live>
              Live
            </Badge>
          </>
        }
        description="Everything updates on its own every few seconds."
        actions={
          <>
            <Button icon={<Send />} onClick={() => setCompose({ open: true })} disabled={!d.players.length}>
              Send a message
            </Button>
          </>
        }
      />

      <div className={s.tiles}>
        <Tile icon={<Users />} label="Players" value={d.players.length} sub={`${d.players.filter((p) => p.startedAt).length} started`} />
        <Tile icon={<Wifi />} label="Playing now" value={d.players.filter((p) => p.active).length} sub={`${d.players.filter((p) => p.online).length} online`} />
        <Tile icon={<ListOrdered />} label="Live stages" value={live.length} sub={`${d.stages.length - live.length} draft${d.stages.length - live.length === 1 ? '' : 's'}`} />
        <Tile icon={<Flag />} label="Finished" value={d.players.filter((p) => p.completedAt).length} />
      </div>

      <div className={s.split}>
        <div>
          <div className={s.sectionTitle}>Players</div>
          {d.players.length === 0 ? (
            <Card>
              <EmptyState
                icon={<Users />}
                title="No players yet"
                body="Create a login for whoever’s playing — a username plus a secret key."
                action={
                  <Button variant="primary" icon={<Plus />} onClick={() => navigate(`/${ADMIN_PATH}/players?new=1`)}>
                    Add a player
                  </Button>
                }
              />
            </Card>
          ) : (
            <div className={s.playerGrid}>
              {d.players.map((p) => (
                <PlayerCard key={p.id} p={p} d={d} onMessage={() => setCompose({ open: true, player: p.id })} />
              ))}
            </div>
          )}
          {d.stages.length === 0 && (
            <Card style={{ marginTop: 16 }}>
              <EmptyState
                icon={<ListOrdered />}
                title="No stages yet"
                body="Add your first puzzle, then flip it live when it’s ready."
                action={
                  <Button variant="primary" icon={<Plus />} onClick={() => navigate(`/${ADMIN_PATH}/stages?add=1`)}>
                    Add a stage
                  </Button>
                }
              />
            </Card>
          )}
        </div>
        <div className={s.stickySide}>
          <CardSection title="Activity" icon={<Activity />}>
            <ActivityFeed events={d.events} playerName={playerName} stageTitle={stageTitle} />
          </CardSection>
        </div>
      </div>

      <ComposeMessage
        open={compose.open}
        onOpenChange={(open) => setCompose((c) => ({ ...c, open }))}
        players={d.players}
        stages={d.stages}
        initialPlayer={compose.player}
      />
    </>
  );
}

function PlayerCard({ p, d, onMessage }: { p: PlayerSummary; d: Dashboard; onMessage: () => void }) {
  const now = useNow(1000);
  const stage = d.stages.find((x) => x.id === p.currentStageId);
  const total = d.stages.filter((x) => x.enabled).length;
  const onIt = secondsBetween(p.currentStageSince, now);
  return (
    <Link to={playerLink(p.id)} className={s.playerCard}>
      <div className={s.playerTop}>
        <Avatar name={p.displayName} presence={presenceOf(p)} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className={s.playerName}>{p.displayName}</div>
          <div className={s.playerMeta}>@{p.username}</div>
        </div>
        <PlayerStatus p={p} totalStages={total} />
      </div>
      <div className={s.playerNow}>
        <div className={s.nowLabel}>{p.completedAt ? 'Finished' : 'On stage'}</div>
        {p.completedAt ? (
          <div className={s.nowStage}>
            <span>Every stage solved</span>
          </div>
        ) : stage ? (
          <>
            <div className={s.nowStage}>
              <StageIcon type={stage.type} size="sm" />
              <span>
                {stage.number}. {stage.title}
              </span>
            </div>
            <div className={s.nowTime}>{p.currentStageSince ? `On it for ${fmtDuration(onIt, { precise: (onIt ?? 0) < 3600 })}` : 'Hasn’t opened it yet'}</div>
          </>
        ) : (
          <div className={s.nowTime}>{total ? 'Hasn’t signed in yet' : 'No live stages'}</div>
        )}
      </div>
      <div>
        <div className={s.progressRow}>
          <span>
            {p.solvedCount} of {total} solved
          </span>
          <span>{fmtDuration(p.activeSeconds)} active</span>
        </div>
        <div className={s.progress}>
          <div className={s.progressFill} style={{ width: `${total ? (p.solvedCount / total) * 100 : 0}%` }} />
        </div>
      </div>
      <div style={{ display: 'flex', gap: 8 }} onClick={(e) => e.preventDefault()}>
        <Button size="sm" icon={<Send />} onClick={onMessage}>
          Message
        </Button>
        {p.unseenMessages > 0 && <Badge tone="accent">{p.unseenMessages} unread</Badge>}
      </div>
    </Link>
  );
}
