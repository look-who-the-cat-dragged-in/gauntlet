import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { BACKEND } from '../config';
import { Game } from './Game';
import { SetupRequired } from './Screens';
import { clearSession, loadSession, saveSession, type PlayerSession } from './session';
import { SignIn } from './SignIn';
import s from './player.module.css';

export function PlayerApp() {
  const qc = useQueryClient();
  const [session, setSession] = useState<PlayerSession | null>(() => (BACKEND === 'unconfigured' ? null : loadSession()));
  const [ended, setEnded] = useState<string | null>(null);

  useEffect(() => {
    // A note for anyone poking around in the dev tools (printed once per page load).
    const w = window as { __devNote?: boolean };
    if (!w.__devNote) {
      w.__devNote = true;
      console.log(
        '%cLooking for answers?%c\nThey live in the database and never come down the wire. Back to the puzzles.',
        'font-size:16px;font-weight:700',
        'font-size:12px;color:#877f71',
      );
    }
    document.documentElement.dataset.surface = 'player';
    document.documentElement.removeAttribute('data-mode');
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#0f0e0c');
  }, []);

  if (BACKEND === 'unconfigured') return <SetupRequired />;

  return (
    <div className={s.app}>
      {session ? (
        <Game
          key={session.token}
          session={session}
          onEnded={(reason) => {
            clearSession(session.preview);
            qc.removeQueries({ queryKey: ['player-state'] });
            setSession(null);
            setEnded(reason);
          }}
        />
      ) : (
        <SignIn
          ended={ended}
          onSignedIn={(token) => {
            saveSession(token);
            setEnded(null);
            setSession({ token, preview: false });
          }}
        />
      )}
    </div>
  );
}
