import { Hourglass, Layers, MapPin, Target } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { usePageVisible } from '../../lib/hooks';
import { Button } from '../../ui';
import { Gallery } from '../shared/Gallery';
import type { ActResult, PlayerStageProps } from '../types';
import type { GeoView } from './index';
import { MapView, type Pin, type Tiles } from '../../ui/map/MapView';
import { fmtDistance } from './units';
import s from './geo.module.css';

interface GuessResult extends ActResult {
  correct?: boolean;
  distance?: number | null;
  state?: GeoView;
}

/** How often to pick up the teammate's pins. */
const REFRESH_MS = 8_000;

export default function GeoPlayer({ view, act, complete }: PlayerStageProps<GeoView>) {
  const visible = usePageVisible();
  const [state, setState] = useState(view);
  const [tiles, setTiles] = useState<Tiles>(view.tiles);
  const [pending, setPending] = useState<{ lat: number; lng: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'good' | 'bad' | 'wait'; text: string } | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => setState(view), [view]);
  useEffect(() => {
    if (!visible || done) return;
    const id = window.setInterval(async () => {
      try {
        const r = await act<GuessResult>('status');
        if (r.state) setState(r.state);
      } catch {
        /* try again next time */
      }
    }, REFRESH_MS);
    return () => window.clearInterval(id);
  }, [act, visible, done]);

  const pins = useMemo<Pin[]>(() => {
    const list: Pin[] = state.guesses.map((g, i) => ({
      lat: Number(g.lat),
      lng: Number(g.lng),
      kind: 'guess',
      label: `#${i + 1}${g.by ? ` · ${g.by}` : ''}${g.d != null ? ` · ${fmtDistance(g.d, state.units)}` : ''}`,
    }));
    if (pending) list.push({ ...pending, kind: 'pending', label: 'Your pin' });
    return list;
  }, [state.guesses, state.units, pending]);

  const drop = async () => {
    if (!pending || busy) return;
    setBusy(true);
    try {
      const r = await act<GuessResult>('guess', pending);
      if (r.error === 'rate_limited') {
        setMsg({ tone: 'wait', text: `Too many pins. Next one in ${r.retryAfter ?? 30}s.` });
        return;
      }
      if (r.state) setState(r.state);
      setPending(null);
      if (r.solved) {
        setDone(true);
        setMsg({ tone: 'good', text: 'Found it.' });
        window.setTimeout(complete, 900);
      } else {
        setMsg({ tone: 'bad', text: r.distance != null ? `Not quite — ${fmtDistance(r.distance, state.units)} away.` : 'Not there.' });
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={s.root}>
      <Gallery images={state.images ?? []} />
      <div className={s.mapCard}>
        <MapView center={state.center} zoom={state.zoom} tiles={tiles} pins={pins} onPick={(p) => !done && setPending(p)} height={460} />
        <button className={s.layerBtn} onClick={() => setTiles((t) => (t === 'map' ? 'satellite' : 'map'))} aria-label="Switch map style">
          <Layers /> {tiles === 'map' ? 'Satellite' : 'Map'}
        </button>
      </div>
      <div className={s.bar}>
        <div className={[s.msg, msg && s[msg.tone]].filter(Boolean).join(' ')} role="status">
          {msg?.tone === 'wait' && <Hourglass />}
          {msg?.text ?? (pending ? 'Happy with that spot?' : 'Tap the map to place your pin.')}
        </div>
        <Button variant="primary" icon={<MapPin />} disabled={!pending || done} loading={busy} onClick={drop}>
          Drop pin
        </Button>
      </div>
      <div className={s.meta}>
        {state.radiusMeters != null && (
          <span>
            <Target /> Within <b>{fmtDistance(state.radiusMeters, state.units)}</b>
          </span>
        )}
        {state.best != null && (
          <span>
            Closest so far <b>{fmtDistance(state.best, state.units)}</b>
          </span>
        )}
        <span>
          <b>{state.guesses.length}</b> pin{state.guesses.length === 1 ? '' : 's'} dropped
        </span>
      </div>
    </div>
  );
}
