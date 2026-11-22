import { ArrowRight, CircleCheck, CircleX, Hourglass } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { fmtClock } from '../../lib/format';
import { useNow } from '../../lib/hooks';
import { Button, Input } from '../../ui';
import type { ActResult } from '../types';
import s from './stage.module.css';

const WRONG = ['Not quite.', 'Nope.', 'Not it.', 'Try again.', 'Close? Maybe not.'];

/**
 * The standard "type an answer" control: submits to the server, shakes on a
 * miss, shows a countdown when rate limited, and celebrates on success.
 */
export function AnswerBox({
  submit,
  onSolved,
  placeholder,
  submitLabel = 'Submit',
  inputMode = 'text',
  mono,
  sticky,
  autoFocus,
}: {
  submit: (value: string) => Promise<ActResult>;
  onSolved: () => void;
  placeholder?: string;
  submitLabel?: string;
  inputMode?: 'text' | 'decimal' | 'numeric' | 'time';
  mono?: boolean;
  sticky?: boolean;
  autoFocus?: boolean;
}) {
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState<{ kind: 'idle' } | { kind: 'wrong'; text: string } | { kind: 'right' } | { kind: 'wait'; until: number } | { kind: 'error'; text: string }>({ kind: 'idle' });
  const input = useRef<HTMLInputElement>(null);
  const row = useRef<HTMLDivElement>(null);
  const shake = () =>
    row.current?.animate(
      [{ transform: 'translateX(0)' }, { transform: 'translateX(-7px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(3px)' }, { transform: 'translateX(0)' }],
      { duration: 380, easing: 'ease-out' },
    );
  const now = useNow(state.kind === 'wait' ? 250 : 60_000);
  const waitLeft = state.kind === 'wait' ? Math.max(0, (state.until - now) / 1000) : 0;

  useEffect(() => {
    if (state.kind === 'wait' && waitLeft <= 0) setState({ kind: 'idle' });
  }, [state.kind, waitLeft]);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!value.trim() || busy || state.kind === 'right' || waitLeft > 0) return;
    setBusy(true);
    try {
      const r = await submit(value.trim());
      if (r.solved) {
        setState({ kind: 'right' });
        window.setTimeout(onSolved, 650);
      } else if (r.error === 'rate_limited') {
        setState({ kind: 'wait', until: Date.now() + (r.retryAfter ?? 30) * 1000 });
      } else if (r.ok === false && r.error) {
        setState({ kind: 'error', text: r.error === 'empty' ? 'Type something first.' : 'That didn’t go through. Try again.' });
      } else {
        setState({ kind: 'wrong', text: WRONG[Math.floor(Math.random() * WRONG.length)] });
        shake();
        input.current?.focus();
        input.current?.select();
      }
    } catch {
      setState({ kind: 'error', text: 'Couldn’t reach the server. Try again.' });
    } finally {
      setBusy(false);
    }
  };

  const htmlInputMode = inputMode === 'time' ? 'text' : inputMode;

  return (
    <form className={[s.answer, sticky && s.sticky].filter(Boolean).join(' ')} onSubmit={onSubmit} noValidate>
      <div ref={row} className={[s.answerRow, state.kind === 'right' && s.success].filter(Boolean).join(' ')}>
        <Input
          ref={input}
          size="lg"
          className={[s.answerInput, mono && s.mono].filter(Boolean).join(' ')}
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            if (state.kind === 'wrong' || state.kind === 'error') setState({ kind: 'idle' });
          }}
          placeholder={placeholder || (inputMode === 'time' ? 'm:ss' : 'Your answer')}
          inputMode={htmlInputMode}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint="go"
          aria-label="Answer"
          autoFocus={autoFocus}
          disabled={state.kind === 'right'}
        />
        <Button
          type="submit"
          variant="primary"
          size="lg"
          loading={busy}
          disabled={!value.trim() || waitLeft > 0 || state.kind === 'right'}
          iconRight={<ArrowRight />}
        >
          {submitLabel}
        </Button>
      </div>
      <div className={[s.feedback, state.kind === 'wrong' || state.kind === 'error' ? s.wrong : state.kind === 'right' ? s.right : state.kind === 'wait' ? s.wait : ''].join(' ')} role="status" aria-live="polite">
        {state.kind === 'wrong' && (
          <>
            <CircleX /> {state.text}
          </>
        )}
        {state.kind === 'error' && (
          <>
            <CircleX /> {state.text}
          </>
        )}
        {state.kind === 'right' && (
          <>
            <CircleCheck /> Correct.
          </>
        )}
        {state.kind === 'wait' && (
          <>
            <Hourglass /> Too many guesses. Next try in {fmtClock(waitLeft)}.
          </>
        )}
      </div>
    </form>
  );
}
