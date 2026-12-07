import { ChevronLeft, Puzzle, type LucideIcon } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';
import { Link } from 'react-router';
import { fmtAgo, initials } from '../../lib/format';
import { stageModule } from '../../stages/registry';
import type { LiveFact } from '../../stages/types';
import { Badge, Tip } from '../../ui';
import type { PlayerSummary, StageSummary, TeamSummary } from '../api';
import s from '../admin.module.css';

export function hueFor(text: string): number {
  let h = 0;
  for (const ch of text) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return h;
}

export function Avatar({ name, size = 'md', presence }: { name: string; size?: 'sm' | 'md'; presence?: 'on' | 'idle' | 'off' }) {
  return (
    <span className={[s.avatar, size === 'sm' && s.avatarSm].filter(Boolean).join(' ')} style={{ '--hue': hueFor(name) } as CSSProperties} aria-hidden>
      {initials(name)}
      {presence && <span className={[s.presence, presence !== 'off' && s[presence]].filter(Boolean).join(' ')} />}
    </span>
  );
}

export function presenceOf(p: PlayerSummary): 'on' | 'idle' | 'off' {
  return p.active ? 'on' : p.online ? 'idle' : 'off';
}

/** What a player is doing right now, in words: "on “Click it”", "on the board", "offline". */
export function whereIs(p: PlayerSummary, stages: Pick<StageSummary, 'id' | 'title'>[]): string {
  if (!p.online) return p.startedAt ? `offline · seen ${fmtAgo(p.lastSeenAt)}` : 'hasn’t signed in';
  if (!p.active) return 'tab in the background';
  if (!p.viewingStageId) return 'on the board';
  const st = stages.find((x) => x.id === p.viewingStageId);
  return st ? `on “${st.title}”` : 'on a stage';
}

export function TeamStatus({ t, totalStages }: { t: TeamSummary; totalStages: number }) {
  if (t.completedAt) return <Badge tone="success">Finished</Badge>;
  if (!t.memberIds.length) return <Badge>No players</Badge>;
  if (!t.gateOpen) return <Badge tone="warning">Waiting for everyone to sign in</Badge>;
  if (!t.unlockedAt) return <Badge>Not started</Badge>;
  if (totalStages === 0) return <Badge>No live stages</Badge>;
  return (
    <Badge tone="accent" dot>
      In progress
    </Badge>
  );
}

export function TestBadge({ t }: { t: Pick<TeamSummary, 'isTest'> }) {
  return t.isTest ? <Badge tone="info">Playtest</Badge> : null;
}

export function PlayerStatus({ p, totalStages }: { p: PlayerSummary; totalStages: number }) {
  if (p.completedAt) return <Badge tone="success">Finished</Badge>;
  if (p.active)
    return (
      <Badge tone="success" dot live>
        Playing now
      </Badge>
    );
  if (p.online)
    return (
      <Badge tone="warning" dot>
        Tab in background
      </Badge>
    );
  if (!p.startedAt) return <Badge>Not started</Badge>;
  if (totalStages === 0) return <Badge>No live stages</Badge>;
  return <Badge>Seen {fmtAgo(p.lastSeenAt)}</Badge>;
}

/** A plugin's icon on a tinted tile (stage types and styles both use it). */
export function PluginIcon({ icon: Icon = Puzzle, hue = 30, size }: { icon?: LucideIcon; hue?: number; size?: 'sm' }) {
  return (
    <span className={[s.typeIcon, size === 'sm' && s.sm].filter(Boolean).join(' ')} style={{ '--hue': hue } as CSSProperties} aria-hidden>
      <Icon />
    </span>
  );
}

export function StageIcon({ type, size }: { type: string; size?: 'sm' }) {
  const mod = stageModule(type);
  return <PluginIcon icon={mod?.icon} hue={mod?.hue} size={size} />;
}

export function PageHeader({
  title,
  description,
  actions,
  back,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  back?: { to: string; label: string };
}) {
  return (
    <div className={s.pageHeader}>
      <div style={{ minWidth: 0, flex: 1 }}>
        {back && (
          <Link to={back.to} className={s.crumb}>
            <ChevronLeft />
            {back.label}
          </Link>
        )}
        <h1 className={s.pageTitle}>{title}</h1>
        {description && <p className={s.pageDesc}>{description}</p>}
      </div>
      {actions && <div className={s.pageActions}>{actions}</div>}
    </div>
  );
}

export function LiveFacts({ type, live, now, names }: { type: string; live: unknown; now: number; names?: (playerId: string) => string }) {
  const mod = stageModule(type);
  if (!live || !mod?.describeLive) return null;
  const facts: LiveFact[] = mod.describeLive(live, now, names);
  if (!facts.length) return null;
  return (
    <div className={s.facts}>
      {facts.map((f) => (
        <span key={f.label}>
          {f.label}{' '}
          {f.secret ? (
            <Tip content="Hover to reveal">
              <b className={s.secret} tabIndex={0}>
                {f.value}
              </b>
            </Tip>
          ) : (
            <b>{f.value}</b>
          )}
        </span>
      ))}
    </div>
  );
}

export function Tile({ label, value, sub, icon }: { label: ReactNode; value: ReactNode; sub?: ReactNode; icon?: ReactNode }) {
  return (
    <div className={s.tile}>
      <div className={s.tileLabel}>
        {icon}
        {label}
      </div>
      <div className={s.tileValue}>{value}</div>
      {sub && <div className={s.tileSub}>{sub}</div>}
    </div>
  );
}
