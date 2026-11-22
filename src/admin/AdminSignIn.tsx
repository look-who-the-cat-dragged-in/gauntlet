import { ArrowRight } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { backend } from '../lib/backend';
import { Button, Field, Input, Stack } from '../ui';
import { Emblem } from '../ui/Emblem';
import s from './admin.module.css';

export function AdminSignIn() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const sandbox = backend().kind === 'local';

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await backend().admin.signIn(email.trim(), password);
    } catch {
      setError('That email and password didn’t work.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={s.signin}>
      <form className={s.signinCard} onSubmit={submit}>
        <Emblem size={40} />
        <h1 className={s.signinTitle}>Control panel</h1>
        <p className={s.signinSub}>Sign in as the game master.</p>
        <Stack gap={14}>
          <div style={{ height: 8 }} />
          <Field label="Email" htmlFor="gm-email">
            <Input id="gm-email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </Field>
          <Field label="Password" htmlFor="gm-pass" error={error || undefined}>
            <Input id="gm-pass" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </Field>
          <Button type="submit" variant="primary" block loading={busy} iconRight={<ArrowRight />}>
            Sign in
          </Button>
        </Stack>
        {sandbox && (
          <p className={s.sandbox}>
            Local sandbox: the first email and password you use here become the game master account for this sandbox.
          </p>
        )}
      </form>
    </div>
  );
}
