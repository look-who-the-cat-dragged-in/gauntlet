import { CircleCheck, CloudOff, Hourglass, LogIn, Settings2, Smartphone, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '../ui';
import s from './player.module.css';

export function Screen({ icon, title, body, actions }: { icon: ReactNode; title: ReactNode; body?: ReactNode; actions?: ReactNode }) {
  return (
    <div className={s.screen}>
      <div className={s.screenInner}>
        <div className={s.screenIcon}>{icon}</div>
        <h1 className={s.screenTitle}>{title}</h1>
        {body && <p className={s.screenBody}>{body}</p>}
        {actions && <div className={s.screenActions}>{actions}</div>}
      </div>
    </div>
  );
}

export function NetworkError({ onRetry }: { onRetry: () => void }) {
  return (
    <Screen
      icon={<CloudOff />}
      title="Can’t reach the server"
      body="Check your connection and try again. Your progress is saved."
      actions={
        <Button variant="primary" onClick={onRetry}>
          Try again
        </Button>
      }
    />
  );
}

export function SetupRequired() {
  return (
    <div className={s.app}>
      <Screen
        icon={<Settings2 />}
        title="Almost ready"
        body="This site hasn’t been connected to its database yet. Add the SUPABASE_URL and SUPABASE_ANON_KEY repository variables and redeploy — see docs/SETUP.md."
      />
    </div>
  );
}

export function PreviewDone({ title }: { title?: string }) {
  return (
    <Screen
      icon={<CircleCheck />}
      title="Solved in preview"
      body={`${title ? `“${title}” ` : 'This stage '}works end to end. Nothing here affected any player. Open the preview again from the control panel to replay it.`}
      actions={
        <Button variant="secondary" icon={<X />} onClick={() => window.close()}>
          Close preview
        </Button>
      }
    />
  );
}

export function EmptyGame() {
  return <Screen icon={<Hourglass />} title="Nothing here yet" body="The challenges aren’t ready. Check back soon — this page updates by itself." />;
}

export const END_REASONS: Record<string, { title: string; body: string }> = {
  session_replaced: {
    title: 'Signed in somewhere else',
    body: 'Each person can play on one device at a time, so this one was signed out. Your team’s progress is safe.',
  },
  session_revoked: { title: 'You’ve been signed out', body: 'Sign in again to keep going. Your progress is safe.' },
  session_signed_out: { title: 'Signed out', body: 'See you soon.' },
  session_expired: { title: 'Session expired', body: 'It’s been a while. Sign in again to pick up where you left off.' },
};

export function EndedNotice({ reason }: { reason: string }) {
  const r = END_REASONS[reason];
  if (!r) return null;
  return (
    <div className={s.notice} role="status">
      {reason === 'session_replaced' ? <Smartphone /> : <LogIn />}
      <div>
        <strong>{r.title}.</strong> {r.body}
      </div>
    </div>
  );
}
