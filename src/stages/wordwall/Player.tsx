import { AArrowDown, AArrowUp } from 'lucide-react';
import { useMemo, useState } from 'react';
import { safeStorage } from '../../lib/storage';
import { IconButton } from '../../ui';
import { AnswerBox } from '../shared/AnswerBox';
import type { PlayerStageProps } from '../types';
import { decodeWords } from './codec';
import type { WordwallView } from './index';
import { WallCanvas } from './WallCanvas';
import s from './wordwall.module.css';

const SIZES = [14, 15, 16, 17, 18, 20, 22, 24];

export default function WordwallPlayer({ view, act, complete }: PlayerStageProps<WordwallView>) {
  // Each fetch is encoded with a fresh key; only re-layout if the words themselves changed.
  const decoded = useMemo(() => decodeWords(view.k, view.d), [view.k, view.d]);
  const signature = decoded.length + ':' + decoded.slice(0, 8).join('|') + decoded.slice(-8).join('|');
  const words = useMemo(() => decoded, [signature]);
  const [size, setSize] = useState(() => Number(safeStorage.get('gauntlet.wallSize')) || 17);
  const change = (d: number) => {
    const i = Math.max(0, Math.min(SIZES.length - 1, SIZES.indexOf(size) + d));
    const next = SIZES[i] ?? 17;
    setSize(next);
    safeStorage.set('gauntlet.wallSize', String(next));
  };

  return (
    <>
      <div className={s.prompt}>
        <div className={s.promptText}>{view.prompt}</div>
        <div className={s.tools}>
          <IconButton label="Smaller text" icon={<AArrowDown />} onClick={() => change(-1)} disabled={size <= SIZES[0]} />
          <IconButton label="Larger text" icon={<AArrowUp />} onClick={() => change(1)} disabled={size >= SIZES[SIZES.length - 1]} />
        </div>
      </div>
      {/* One wrapper so the answer bar stays pinned to the bottom while scrolling the whole wall. */}
      <div>
        <WallCanvas words={words} fontSize={size} />
        <div className={s.answer}>
          <AnswerBox submit={(answer) => act('submit', { answer })} onSolved={complete} placeholder="The word" sticky />
        </div>
      </div>
    </>
  );
}
