import { Activity, Flag, ListOrdered, Plus, Send, Users, Wifi } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { ADMIN_PATH } from '../../config';
import { Badge, Button, Card, CardSection, CenteredSpinner, EmptyState } from '../../ui';
import { useDashboard } from '../api';
import { themeModule } from '../../themes/registry';
import { ActivityFeed } from '../components/ActivityFeed';
import { PageHeader, Tile } from '../components/bits';
import { ComposeMessage } from '../components/ComposeMessage';
import { TeamsByPuzzle } from './Teams';
import s from '../admin.module.css';

export function Overview() {
  const dash = useDashboard();
  const [compose, setCompose] = useState<{ open: boolean; team?: string }>({ open: false });
  const navigate = useNavigate();

  if (!dash.data) return <CenteredSpinner />;
  const d = dash.data;
  const live = d.stages.filter((x) => x.enabled);
  const real = d.teams.filter((t) => !t.isTest);
  const shown = real.length ? [...real, ...d.teams.filter((t) => t.isTest && t.unlockedAt && !t.completedAt)] : d.teams;
  const playerName = (id: string | null) => d.players.find((p) => p.id === id)?.displayName ?? 'Someone';
  const teamName = (id: string | null) => d.teams.find((t) => t.id === id)?.name ?? 'A team';
  const stageTitle = (id: string | null) => (id && d.stageTitles?.[id]) || 'a deleted stage';
  const theme = themeModule(d.campaign.theme);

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
        description={`Everything updates on its own every few seconds. ${d.campaigns.length > 1 ? `${d.campaigns.length} puzzles running — teams are grouped by the puzzle they play.` : d.campaign.playMode === 'board' ? 'Board mode: teams see every challenge in their current section at once.' : 'Path mode: one stage at a time.'}`}
        actions={
          <Button icon={<Send />} onClick={() => setCompose({ open: true })} disabled={!d.players.length}>
            Send a message
          </Button>
        }
      />

      <div className={s.tiles}>
        <Tile icon={<Users />} label="Teams" value={real.length} sub={`${d.teams.length - real.length} playtest · ${d.players.length} players`} />
        <Tile icon={<Wifi />} label="Playing now" value={d.players.filter((p) => p.active).length} sub={`${d.players.filter((p) => p.online).length} online`} />
        <Tile icon={<ListOrdered />} label="Live stages" value={live.length} sub={`in ${d.campaign.name} (${theme.label}) · ${d.stages.length - live.length} draft${d.stages.length - live.length === 1 ? '' : 's'}`} />
        <Tile icon={<Flag />} label="Finished" value={d.teams.filter((t) => t.completedAt).length} sub="teams" />
      </div>

      <div className={s.split}>
        <div>
          <div className={s.sectionTitle}>Teams</div>
          {d.teams.length === 0 ? (
            <Card>
              <EmptyState
                icon={<Users />}
                title="No teams yet"
                body="Make a team, then a login for each person on it. A playtest team is handy for trial runs."
                action={
                  <Button variant="primary" icon={<Plus />} onClick={() => navigate(`/${ADMIN_PATH}/teams?team=1`)}>
                    New team
                  </Button>
                }
              />
            </Card>
          ) : (
            <TeamsByPuzzle d={d} teams={shown} />
          )}
          {d.stages.length === 0 && (
            <Card style={{ marginTop: 16 }}>
              <EmptyState
                icon={<ListOrdered />}
                title="No stages yet"
                body="Add your first challenge, then flip it live when it’s ready."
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
            <ActivityFeed events={d.events} playerName={playerName} stageTitle={stageTitle} teamName={teamName} />
          </CardSection>
        </div>
      </div>

      <ComposeMessage open={compose.open} onOpenChange={(open) => setCompose((c) => ({ ...c, open }))} dash={d} initialTeam={compose.team} />
    </>
  );
}
