import { CircleCheck, Puzzle, SkipForward, Sparkles } from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { initials } from '../lib/format';
import { shouldIgnoreKey } from '../lib/keys';
import { stageModule } from '../stages/registry';
import type { Board as BoardData, BoardItem, PlayerInfo, TeamMember } from './api';
import { presenceText } from './Team';
import s from './player.module.css';

/**
 * The challenge board: every challenge in the team's current section. Each
 * person opens whichever they like; ticked ones stay listed with who did it.
 */
export function Board({
  board,
  members,
  me,
  teamName,
  onOpen,
}: {
  board: BoardData;
  members: TeamMember[];
  me: PlayerInfo;
  teamName: string;
  onOpen: (id: string) => void;
}) {
  const open = board.items.filter((x) => !x.solved);
  const done = board.items.filter((x) => x.solved);
  const others = members.filter((m) => !m.me);
  const titleOf = (id: string | null) => board.items.find((x) => x.id === id)?.title ?? null;
  const parade = useDuckParade();

  return (
    <main className={`${s.main} ${s.wide}`}>
      <header className={s.boardHead}>
        <div className={s.eyebrow} onClick={parade.tap}>
          {teamName}
        </div>
        <h1 className={s.title}>{open.length === 0 ? 'Hold tight…' : open.length === 1 ? 'One to go in this round' : `${open.length} challenges open`}</h1>
        <p className={s.boardSub}>
          {others.length > 0
            ? 'Split them up — every one has to be solved, and you can work on different ones at the same time.'
            : 'Every one of these has to be solved. Take them in any order.'}
        </p>
        {others.length > 0 && (
          <div className={s.whoWhere}>
            {others.map((m) => (
              <span key={m.id} className={s.whoChip}>
                <i className={[s.mateDot, m.active ? s.on : m.online ? s.idle : ''].filter(Boolean).join(' ')} />
                <b>{m.displayName}</b> {presenceText(m, titleOf)}
              </span>
            ))}
          </div>
        )}
      </header>

      <div className={s.cards}>
        {open.map((item, i) => (
          <Card key={item.id} item={item} meId={me.id} onOpen={onOpen} index={i} />
        ))}
      </div>

      {done.length > 0 && (
        <>
          <div className={s.doneHead}>
            <CircleCheck /> Done · {done.length}
          </div>
          <div className={s.cards}>
            {done.map((item, i) => (
              <Card key={item.id} item={item} meId={me.id} onOpen={onOpen} index={i} />
            ))}
          </div>
        </>
      )}
      {parade.on && <DuckParade />}
    </main>
  );
}

function Card({ item, meId, onOpen, index }: { item: BoardItem; meId: string; onOpen: (id: string) => void; index: number }) {
  const mod = stageModule(item.type);
  const Icon = mod?.icon ?? Puzzle;
  const here = item.here.filter((h) => h.id !== meId);
  return (
    <button
      className={[s.card, item.solved && s.cardDone].filter(Boolean).join(' ')}
      onClick={() => !item.solved && onOpen(item.id)}
      disabled={item.solved}
      style={{ '--hue': mod?.hue ?? 30, animationDelay: `${index * 40}ms` } as CSSProperties}
    >
      <span className={s.cardIcon}>
        <Icon />
      </span>
      <span className={s.cardText}>
        <span className={s.cardKicker}>
          {item.number != null ? `#${String(item.number).padStart(2, '0')} · ` : ''}
          {mod?.label ?? 'Challenge'}
        </span>
        <span className={s.cardTitle}>{item.title}</span>
        <span className={s.cardState}>
          {item.solved ? (
            item.solvedBy === 'gm' ? (
              <>
                <SkipForward /> Skipped
              </>
            ) : (
              <>
                <CircleCheck /> {item.solvedByMe ? 'You solved it' : `${item.solvedBy} solved it`}
              </>
            )
          ) : here.length ? (
            <>
              {here.map((h) => (
                <span key={h.id} className={s.miniAvatar}>
                  {initials(h.name)}
                </span>
              ))}
              {here.map((h) => h.name).join(' & ')} {here.length === 1 ? 'is' : 'are'} on it
            </>
          ) : item.openedAt ? (
            'Started'
          ) : (
            <>
              <Sparkles /> Untouched
            </>
          )}
        </span>
      </span>
    </button>
  );
}

/* ---------- Easter egg: ↑↑↓↓←→←→BA (or tap the team name 7 times) ---------- */

const KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];

function useDuckParade() {
  const [on, setOn] = useState(false);
  const seq = useRef(0);
  const taps = useRef<number[]>([]);
  const go = () => {
    setOn(true);
    window.setTimeout(() => setOn(false), 6500);
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (shouldIgnoreKey(e)) return;
      const want = KONAMI[seq.current];
      seq.current = e.key.toLowerCase() === want.toLowerCase() ? seq.current + 1 : e.key === KONAMI[0] ? 1 : 0;
      if (seq.current === KONAMI.length) {
        seq.current = 0;
        go();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const tap = () => {
    const now = Date.now();
    taps.current = [...taps.current.filter((t) => now - t < 2500), now];
    if (taps.current.length >= 7) {
      taps.current = [];
      go();
    }
  };
  return { on, tap };
}

function DuckParade() {
  return (
    <div className={s.parade} aria-hidden>
      {Array.from({ length: 9 }, (_, i) => (
        <span key={i} style={{ animationDelay: `${i * 0.32}s`, fontSize: i === 0 ? 46 : 30 } as CSSProperties}>
          🦆
        </span>
      ))}
      <em>quack.</em>
    </div>
  );
}
