import { Check, Hourglass, KeyRound } from 'lucide-react';
import { fmtAgo, initials } from '../lib/format';
import { Markdown, Tip } from '../ui';
import { Emblem } from '../ui/Emblem';
import type { TeamInfo, TeamMember } from './api';
import s from './player.module.css';

/** "on Button marathon" / "on the board" / "offline". */
export function presenceText(m: TeamMember, titleOf: (id: string | null) => string | null): string {
  if (!m.online) return m.lastSeenAt ? `offline · seen ${fmtAgo(m.lastSeenAt)}` : m.joined ? 'offline' : 'hasn’t signed in yet';
  if (!m.active) return 'away from the screen';
  const t = titleOf(m.viewingStageId);
  return m.viewingStageId ? `on ${t ? `“${t}”` : 'a challenge'}` : 'on the board';
}

/** Teammates' faces in the header, with a presence dot and what they're on. */
export function TeamAvatars({ members, titleOf }: { members: TeamMember[]; titleOf: (id: string | null) => string | null }) {
  const others = members.filter((m) => !m.me);
  if (!others.length) return null;
  return (
    <div className={s.mates}>
      {others.map((m) => (
        <Tip key={m.id} content={`${m.displayName} — ${presenceText(m, titleOf)}`}>
          <span className={s.mate} tabIndex={0} aria-label={`${m.displayName}: ${presenceText(m, titleOf)}`}>
            {initials(m.displayName)}
            <i className={[s.mateDot, m.active ? s.on : m.online ? s.idle : ''].filter(Boolean).join(' ')} />
          </span>
        </Tip>
      ))}
    </div>
  );
}

/**
 * The gate: your challenges are locked until everyone on the team has signed
 * in once. Polled by the game's heartbeat, so it opens by itself.
 */
export function Waiting({ team, note }: { team: TeamInfo; note: string }) {
  const missing = team.members.filter((m) => !m.joined);
  const names = missing.map((m) => m.displayName).join(' & ');
  return (
    <div className={s.screen}>
      <div className={s.screenInner}>
        <Emblem className={s.waitEmblem} size={64} />
        <h1 className={s.screenTitle}>Waiting for {names || 'your team'}</h1>
        <p className={s.screenBody}>
          This one takes all of you. The challenges unlock the moment {missing.length === 1 ? `${names} signs` : 'everyone signs'} in with {missing.length === 1 ? 'their' : 'their own'} key.
        </p>
        {note && (
          <div className={s.waitNote}>
            <Markdown text={note} />
          </div>
        )}
        <div className={s.roster}>
          {team.members.map((m) => (
            <div key={m.id} className={[s.rosterRow, m.joined && s.joined].filter(Boolean).join(' ')}>
              <span className={s.avatar}>{initials(m.displayName)}</span>
              <span className={s.rosterName}>
                {m.displayName}
                {m.me ? ' (you)' : ''}
              </span>
              <span className={s.rosterState}>
                {m.joined ? (
                  <>
                    <Check /> in
                  </>
                ) : (
                  <>
                    <KeyRound /> hasn’t found their key
                  </>
                )}
              </span>
            </div>
          ))}
        </div>
        <p className={s.waitHint}>
          <Hourglass /> This page checks every few seconds — no need to refresh.
        </p>
      </div>
    </div>
  );
}
