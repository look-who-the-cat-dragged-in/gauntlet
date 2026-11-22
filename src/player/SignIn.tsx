import { useQuery } from '@tanstack/react-query';
import { ArrowRight } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ApiError } from '../lib/backend';
import { Button, Field, Input, Markdown } from '../ui';
import { Emblem } from '../ui/Emblem';
import { playerApi } from './api';
import { EndedNotice } from './Screens';
import s from './player.module.css';

export function SignIn({ onSignedIn, ended }: { onSignedIn: (token: string) => void; ended: string | null }) {
  const game = useQuery({ queryKey: ['player-game'], queryFn: playerApi.game, staleTime: 60_000 });
  const [username, setUsername] = useState('');
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [shake, setShake] = useState(false);
  const userRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (game.data?.title) document.title = game.data.title;
  }, [game.data?.title]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !key.trim()) {
      setError('Enter your username and key.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const r = await playerApi.login(username, key);
      if (r.ok && r.token) return onSignedIn(r.token);
      setShake(true);
      window.setTimeout(() => setShake(false), 500);
      setError(
        r.error === 'throttled'
          ? `Too many tries. Take a breath and try again in ${Math.ceil((r.retryAfter ?? 60) / 60)} min.`
          : 'That username and key don’t match.',
      );
    } catch (err) {
      setError(err instanceof ApiError && err.code === 'network' ? 'Can’t reach the server. Check your connection.' : 'Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={s.signin}>
      <div className={s.signinCard}>
        {ended && <EndedNotice reason={ended} />}
        <Emblem className={s.signinEmblem} size={56} />
        <h1 className={s.signinTitle}>{game.data?.title ?? ' '}</h1>
        <p className={s.signinTagline}>{game.data?.tagline ?? ' '}</p>

        <form className={s.signinForm} onSubmit={submit} style={shake ? { animation: 'shake 420ms' } : undefined} noValidate>
          <Field label="Username" htmlFor="u">
            <Input
              ref={userRef}
              id="u"
              size="lg"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="your name"
            />
          </Field>
          <Field label="Key" htmlFor="k">
            <Input
              id="k"
              size="lg"
              className={s.keyInput}
              autoComplete="current-password"
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              value={key}
              onChange={(e) => setKey(e.target.value)}
              placeholder="the key you found"
            />
          </Field>
          <div className={s.formError} role="alert">
            {error}
          </div>
          <Button type="submit" variant="primary" size="lg" block loading={busy} iconRight={<ArrowRight />}>
            Enter
          </Button>
        </form>

        {game.data?.signinNote ? (
          <div className={s.signinNote}>
            <Markdown text={game.data.signinNote} />
          </div>
        ) : null}
      </div>
    </div>
  );
}
