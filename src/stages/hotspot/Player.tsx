import { CircleCheck, Hourglass } from 'lucide-react';
import { useState } from 'react';
import { mediaUrl } from '../../lib/backend';
import { useCooldown } from '../shared/play';
import type { ActResult, PlayerStageProps } from '../types';
import type { HotspotView } from './index';
import { ZoomView } from './ZoomView';
import g from '../shared/games.module.css';
import s from './hotspot.module.css';

interface Tap extends ActResult {
  hit?: boolean;
}

const MISSES = ['Nope.', 'Not there.', 'That’s a shadow.', 'Cold. Very cold.', 'Nice try.', 'That’s just a bush.'];

export default function HotspotPlayer({ view, act, complete }: PlayerStageProps<HotspotView>) {
  const [found, setFound] = useState<Set<string>>(() => new Set(view.images.filter((x) => x.found).map((x) => x.id)));
  const [mark, setMark] = useState<{ x: number; y: number; hit: boolean; at: number } | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const cool = useCooldown();
  const current = view.images.find((x) => !found.has(x.id));
  const index = current ? view.images.indexOf(current) : view.images.length;

  const tap = async (x: number, y: number) => {
    if (!current || cool.waiting || mark?.hit) return;
    const r = cool.feed(await act<Tap>('tap', { id: current.id, x, y })) as Tap;
    if (r.error === 'rate_limited') return setNote('Easy — too many guesses. Take a breath.');
    if (!r.ok) return;
    setMark({ x, y, hit: !!r.hit, at: Date.now() });
    if (r.hit) {
      setNote(`Found ${view.target}!`);
      window.setTimeout(() => {
        setFound((f) => new Set(f).add(current.id));
        setMark(null);
        setNote(null);
        if (r.solved) complete();
      }, 1100);
    } else setNote(MISSES[Math.floor(Math.random() * MISSES.length)]);
  };

  if (!current)
    return (
      <div className={[g.banner, g.good].join(' ')}>
        <CircleCheck /> Every picture done.
      </div>
    );
  const ratio = current.image.w && current.image.h ? current.image.w / current.image.h : 4 / 3;
  return (
    <div className={g.stack}>
      <div className={g.bar}>
        <span>
          Picture <b>{index + 1}</b> of {view.images.length}
          {current.prompt ? ` — ${current.prompt}` : ''}
        </span>
        <span className={g.muted}>
          {cool.waiting ? (
            <>
              <Hourglass size={13} /> {cool.left}s
            </>
          ) : (
            'Pinch or scroll to zoom. Tap when you spot it.'
          )}
        </span>
      </div>
      <ZoomView key={current.id} src={mediaUrl(current.image.path)} ratio={ratio} onTap={tap}>
        {mark && <span className={[s.mark, mark.hit ? s.hit : s.miss].join(' ')} key={mark.at} style={{ left: `${mark.x * 100}%`, top: `${mark.y * 100}%` }} />}
      </ZoomView>
      {note && <div className={[g.banner, mark?.hit ? g.good : g.info].join(' ')}>{note}</div>}
    </div>
  );
}
