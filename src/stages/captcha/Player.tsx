import { Check, Hourglass, RotateCw } from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { mediaUrl } from '../../lib/backend';
import { fmtClock } from '../../lib/format';
import { useNow } from '../../lib/hooks';
import { Button } from '../../ui';
import type { ActResult, PlayerStageProps } from '../types';
import type { CaptchaView } from './index';
import s from './captcha.module.css';

interface VerifyResult extends ActResult {
  correct?: boolean;
  state?: CaptchaView;
}

export default function CaptchaPlayer({ view, act, complete }: PlayerStageProps<CaptchaView>) {
  const [state, setState] = useState(view);
  const [checked, setChecked] = useState(view.round > 0);
  const [checking, setChecking] = useState(false);
  const [picks, setPicks] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'bad' | 'wait' | 'good'; text: string; until?: number } | null>(null);
  const grid = useRef<HTMLDivElement>(null);
  const now = useNow(msg?.until ? 250 : 60_000);

  useEffect(() => setState(view), [view]);
  useEffect(() => {
    if (msg?.until && now >= msg.until) setMsg(null);
  }, [msg, now]);

  const cur = state.current;
  const toggle = (i: number) =>
    setPicks((p) => {
      const n = new Set(p);
      if (n.has(i)) n.delete(i);
      else n.add(i);
      return n;
    });

  // The checkbox "thinks" for a moment, because of course it does.
  const tick = () => {
    if (checked || checking) return;
    setChecking(true);
    window.setTimeout(() => {
      setChecking(false);
      setChecked(true);
    }, 900);
  };

  const verify = async () => {
    if (!cur || busy) return;
    setBusy(true);
    try {
      const r = await act<VerifyResult>('verify', { round: state.round, picks: [...picks] });
      if (r.error === 'rate_limited') {
        setMsg({ tone: 'wait', text: 'Too many tries. Wait', until: Date.now() + (r.retryAfter ?? 30) * 1000 });
        return;
      }
      if (r.state) setState(r.state);
      setPicks(new Set());
      if (r.error === 'stale_round') {
        setMsg({ tone: 'good', text: 'Your teammate got that one. Next round…' });
        return;
      }
      if (r.solved) {
        setMsg({ tone: 'good', text: 'Verified. You’re (probably) human.' });
        window.setTimeout(complete, 700);
      } else if (r.correct) {
        setMsg({ tone: 'good', text: 'Good. Now this one.' });
      } else {
        setMsg({ tone: 'bad', text: r.state && r.state.round === 0 && state.round > 0 ? 'Please try again. From the start.' : 'Please try again.' });
        grid.current?.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(5px)' }, { transform: 'translateX(0)' }], { duration: 320 });
      }
    } finally {
      setBusy(false);
    }
  };

  if (!checked) {
    return (
      <div className={s.gate}>
        <button className={s.checkRow} onClick={tick} aria-pressed={checking}>
          <span className={[s.box, checking && s.spinning].filter(Boolean).join(' ')}>{checking && <RotateCw />}</span>
          <span>{state.checkboxLabel || 'I’m not a robot'}</span>
        </button>
        <span className={s.brand}>
          NOT·A·BOT
          <small>Privacy · Ducks</small>
        </span>
      </div>
    );
  }

  if (!cur) return null;
  const cols = cur.mode === 'tiles' ? cur.cols : cur.tiles <= 4 ? 2 : cur.tiles <= 9 ? 3 : 4;
  const rows = cur.mode === 'tiles' ? cur.rows : Math.ceil(cur.tiles / cols);
  const waitLeft = msg?.until ? Math.max(0, (msg.until - now) / 1000) : 0;

  return (
    <div className={s.panel}>
      <div className={s.head}>
        <div className={s.headSmall}>{state.rounds > 1 ? `Round ${state.round + 1} of ${state.rounds}` : 'Select all that apply'}</div>
        <div className={s.prompt}>{cur.prompt}</div>
      </div>
      <div
        ref={grid}
        className={[s.grid, cur.mode === 'tiles' && s.tiled].filter(Boolean).join(' ')}
        style={{ '--cols': cols, '--rows': rows, ...(cur.mode === 'tiles' && cur.image ? { backgroundImage: `url(${mediaUrl(cur.image.path)})` } : {}) } as CSSProperties}
      >
        {Array.from({ length: cur.tiles }, (_, i) => {
          const img = cur.mode === 'photos' ? cur.images[i] : null;
          const on = picks.has(i);
          const r = Math.floor(i / cols);
          const c = i % cols;
          return (
            <button key={`${state.round}-${i}`} className={[s.tile, on && s.on].filter(Boolean).join(' ')} onClick={() => toggle(i)} aria-pressed={on} aria-label={`Tile ${i + 1}`}>
              {img ? (
                <img src={mediaUrl(img.thumb ?? img.path)} alt="" draggable={false} />
              ) : (
                <span
                  className={s.slice}
                  style={{
                    backgroundImage: cur.image ? `url(${mediaUrl(cur.image.path)})` : undefined,
                    backgroundSize: `${cols * 100}% ${rows * 100}%`,
                    backgroundPosition: `${cols > 1 ? (c / (cols - 1)) * 100 : 0}% ${rows > 1 ? (r / (rows - 1)) * 100 : 0}%`,
                  }}
                />
              )}
              {on && (
                <span className={s.tick}>
                  <Check />
                </span>
              )}
            </button>
          );
        })}
      </div>
      <div className={s.foot}>
        <span className={[s.msg, msg && s[msg.tone]].filter(Boolean).join(' ')} role="status">
          {msg?.tone === 'wait' ? (
            <>
              <Hourglass /> {msg.text} {fmtClock(waitLeft)}.
            </>
          ) : (
            msg?.text
          )}
        </span>
        <Button variant="primary" onClick={verify} loading={busy} disabled={waitLeft > 0}>
          {picks.size ? 'Verify' : 'Skip'}
        </Button>
      </div>
    </div>
  );
}
