import {
  Ban,
  CircleCheck,
  DoorOpen,
  Lock,
  MessageSquareQuote,
  UserCheck,
  Users,
  CircleX,
  Coins,
  Eye,
  Flag,
  Footprints,
  KeyRound,
  LogIn,
  LogOut,
  MousePointerClick,
  Play,
  RotateCcw,
  SkipForward,
  TriangleAlert,
  Trophy,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { describeDevice, fmtAgo, fmtDuration, fmtInt } from '../../lib/format';
import { useNow } from '../../lib/hooks';
import { ADMIN_PATH } from '../../config';
import { EmptyState } from '../../ui';
import type { GameEvent } from '../api';
import s from '../admin.module.css';

interface Ctx {
  playerName: (id: string | null) => string;
  stageTitle: (id: string | null) => string;
  teamName: (id: string | null) => string;
  showPlayer: boolean;
}

type Tone = 'good' | 'bad' | 'warn' | 'accent' | undefined;

interface Line {
  id: number;
  group: string | null;
  ev: GameEvent;
  count: number;
}

const val = (v: unknown) => <code>{String(v ?? '').slice(0, 80)}</code>;

function describe(e: GameEvent, c: Ctx, count: number): { icon: ReactNode; tone: Tone; text: ReactNode } {
  // Team-wide events (the clock starting, a GM skip) have no player: name the team instead.
  const who = c.showPlayer ? (
    <>
      <b>{e.playerId ? c.playerName(e.playerId) : c.teamName(e.teamId)}</b>{' '}
    </>
  ) : null;
  const team = <b>{c.teamName(e.teamId)}</b>;
  const stage = e.stageId ? <b>{c.stageTitle(e.stageId)}</b> : null;
  const d = e.data ?? {};
  switch (e.kind) {
    case 'login':
      return { icon: <LogIn />, tone: d.replacedSessions ? 'warn' : undefined, text: <>{who}signed in on {describeDevice(d.userAgent)}{d.replacedSessions ? ' — and kicked another device off' : ''}</> };
    case 'login_failed':
      return { icon: <Ban />, tone: 'bad', text: count > 1 ? <>{who}tried {count} wrong keys, last {val(d.key)}</> : <>{who}tried a wrong key {val(d.key)}</> };
    case 'logout':
      return { icon: <LogOut />, tone: undefined, text: <>{who}signed out</> };
    case 'joined':
      return { icon: <UserCheck />, tone: 'accent', text: <>{who}signed in for the first time</> };
    case 'team_unlocked':
      return { icon: <Lock />, tone: 'good', text: <>{team} unlocked — everyone’s in and the clock is running</> };
    case 'stage_opened':
      return { icon: <DoorOpen />, tone: undefined, text: <>{who}opened {stage}</> };
    case 'scripted_sent':
      return {
        icon: <MessageSquareQuote />,
        tone: 'accent',
        text: (
          <>
            A scripted {String(d.kind ?? 'message')} went {d.target === 'team' ? 'to the whole team' : <>to {who}</>} on {stage}
          </>
        ),
      };
    case 'sync_perfect':
      return { icon: <Users />, tone: 'good', text: <>{who}and team pressed in perfect sync (0 ms) on {stage}</> };
    case 'gm_moved':
      return { icon: <Users />, tone: undefined, text: <>You moved {who}to another team</> };
    case 'stage_started':
      return { icon: <Play />, tone: 'accent', text: <>{who}reached {stage}</> };
    case 'attempt':
      if (d.correct) return { icon: <CircleCheck />, tone: 'good', text: <>{who}answered {val(d.value)} on {stage}</> };
      return {
        icon: <CircleX />,
        tone: 'bad',
        text: count > 1 ? <>{who}made {fmtInt(count)} wrong guesses on {stage}, latest {val(d.value)}</> : <>{who}guessed {val(d.value)} on {stage}</>,
      };
    case 'solved':
      return { icon: <Trophy />, tone: 'good', text: <>{who}solved {stage} in {fmtDuration(d.seconds)}{d.attempts ? ` · ${plural(d.attempts, 'attempt')}` : ''}</> };
    case 'completed':
      return { icon: <Flag />, tone: 'good', text: <>{team} finished every stage — total {fmtDuration(d.seconds)}</> };
    case 'messages_seen':
      return { icon: <Eye />, tone: undefined, text: <>{who}read {plural(d.count, 'message')}</> };
    case 'runner_run':
      return d.won
        ? { icon: <Footprints />, tone: 'good', text: <>{who}hit {fmtInt(d.score)} on {stage}</> }
        : { icon: <Footprints />, tone: undefined, text: count > 1 ? <>{who}ran {count} times on {stage}, last {fmtInt(d.score)}</> : <>{who}ran {fmtInt(d.score)} on {stage}</> };
    case 'runner_rejected':
      return { icon: <TriangleAlert />, tone: 'warn', text: <>{who}had a run rejected on {stage} ({String(d.reason).replace(/_/g, ' ')}, claimed {fmtInt(d.claimedScore)})</> };
    case 'coin_best':
      return { icon: <Coins />, tone: 'accent', text: <>{who}hit a new best streak of {d.streak} on {stage}</> };
    case 'clicker_progress':
      return { icon: <MousePointerClick />, tone: 'accent', text: <>{who}passed {fmtInt(d.count)} clicks on {stage}</> };
    case 'clicker_rejected':
      return { icon: <TriangleAlert />, tone: 'warn', text: <>{who}had a click rejected on {stage}</> };
    case 'passcode_reset':
      return { icon: <KeyRound />, tone: undefined, text: <>The code on {stage} re-rolled{c.showPlayer ? <> for {who}</> : ''} after {plural(d.attempts, 'guess', 'guesses')}</> };
    case 'passcode_round':
      return { icon: <KeyRound />, tone: 'accent', text: <>{who}picked the {d.digits}-digit lock on {stage}</> };
    case 'passcode_expired':
      return { icon: <KeyRound />, tone: 'bad', text: <>{who}ran out of time on {stage} after {plural(d.attempts, 'guess', 'guesses')}</> };
    case 'gm_solved':
      return { icon: <SkipForward />, tone: 'accent', text: <>You skipped {stage} for {team}</> };
    case 'gm_unsolved':
      return { icon: <RotateCcw />, tone: undefined, text: <>You re-opened {stage} for {team}</> };
    case 'gm_reset':
      return { icon: <RotateCcw />, tone: 'warn', text: <>You reset all progress for {team}{d.rejoin ? ' (back to the waiting screen)' : ''}</> };
    case 'gm_stage_reset':
      return { icon: <RotateCcw />, tone: undefined, text: <>You reset {stage} for {team}</> };
    default:
      return { icon: <Play />, tone: undefined, text: <>{who}{e.kind.replace(/_/g, ' ')}</> };
  }
}

function plural(n: number, one: string, many = `${one}s`) {
  return `${fmtInt(n)} ${n === 1 ? one : many}`;
}

/** Collapse bursts of the same thing (e.g. 300 passcode guesses) into one line. */
const GROUPABLE = new Set(['attempt', 'login_failed', 'runner_run']);

export function ActivityFeed({
  events,
  playerName,
  stageTitle,
  teamName = () => 'The team',
  showPlayer = true,
  limit = 40,
}: {
  events: GameEvent[];
  playerName: (id: string | null) => string;
  stageTitle: (id: string | null) => string;
  teamName?: (id: string | null) => string;
  showPlayer?: boolean;
  limit?: number;
}) {
  const now = useNow(30_000);
  const ctx: Ctx = { playerName, stageTitle, teamName, showPlayer };
  const lines: Line[] = [];
  for (const e of events) {
    const milestone = (e.kind === 'attempt' && e.data?.correct) || (e.kind === 'runner_run' && e.data?.won);
    const group = GROUPABLE.has(e.kind) && !milestone ? `${e.kind}:${e.playerId}:${e.stageId}` : null;
    const prev = lines[lines.length - 1];
    if (group && prev?.group === group) {
      prev.count++;
      continue;
    }
    if (lines.length >= limit) break;
    lines.push({ id: e.id, group, ev: e, count: 1 });
  }
  if (!lines.length) return <EmptyState title="Nothing yet" body="Sign-ins, guesses and solves will show up here as they happen." />;
  return (
    <div className={s.feed}>
      {lines.map((l) => {
        const d = describe(l.ev, ctx, l.count);
        return (
          <div key={l.id} className={s.feedItem}>
            <span className={[s.feedIcon, d.tone && s[d.tone]].filter(Boolean).join(' ')}>{d.icon}</span>
            <div>
              <div className={s.feedText}>{d.text}</div>
              <div className={s.feedTime}>{fmtAgo(l.ev.createdAt, now)}</div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function stageLink(id: string) {
  return `/${ADMIN_PATH}/stages/${id}`;
}

export function playerLink(id: string) {
  return `/${ADMIN_PATH}/players/${id}`;
}

export function StageLink({ id, children }: { id: string; children: ReactNode }) {
  return <Link to={stageLink(id)}>{children}</Link>;
}
