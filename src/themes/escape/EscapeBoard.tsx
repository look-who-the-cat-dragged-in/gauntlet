import { ArrowUpFromLine, CircleCheck, DoorClosed, DoorOpen, Search, X } from 'lucide-react';
import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { initials } from '../../lib/format';
import { safeSession } from '../../lib/storage';
import { presenceText } from '../../player/Team';
import { Button } from '../../ui';
import type { ThemeBoardProps } from '../types';
import type { EscapeConfig } from './types';
import { artState, floorConfig, floorsOf, lookOf, placeObjects, type PlacedObject } from './layout';
import { ObjectArt, objectInfo } from './objects';
import { useJustSolved } from './useJustSolved';
import { Room } from './Room';
import s from './escape.module.css';

/**
 * The escape-room board: one floor per section. Every challenge is an object
 * in the room; inspecting it tells you what it'll take ("the safe is locked —
 * beat the game to get the code"). Solve everything in a room and the door
 * unlocks to the next floor — which the server only reveals at that moment.
 *
 * Once solved, an object does what the game master picked for it (its
 * placement's afterSolve): stays put with a tick, is drawn opened up, or is
 * taken away, leaving only a trace. Solves that land while you're looking
 * animate; ones that happened before you arrived don't.
 */
export default function EscapeBoard({ board, members, me, teamName, title, config, onOpen }: ThemeBoardProps<EscapeConfig>) {
  const floors = useMemo(() => floorsOf(board.items), [board.items]);
  const top = Math.max(0, floors.length - 1);
  const [view, setView] = useState(top);
  const [inspect, setInspect] = useState<PlacedObject | null>(null);
  const [arrival, setArrival] = useState<number | null>(null);
  const titleOf = (id: string | null) => board.items.find((x) => x.id === id)?.title ?? null;

  // A new floor just opened: go there, and say where you are.
  useEffect(() => {
    const key = `gauntlet.escape.floor.${me.teamId}`;
    const seen = Number(safeSession.get(key) ?? '-1');
    setView(top);
    if (top > seen) {
      setArrival(top);
      safeSession.set(key, String(top));
    }
  }, [top, me.teamId]);

  const items = floors[view] ?? [];
  const objects = placeObjects(items);
  const justSolved = useJustSolved(board.items);
  const floor = floorConfig(config, view);
  const left = items.filter((x) => !x.solved).length;
  const others = members.filter((m) => !m.me);
  const building = config.buildingName?.trim() || title;

  return (
    <main className={s.wrap}>
      <header className={s.head}>
        <div className={s.kicker}>
          {teamName} · {building}
        </div>
        <h1 className={s.floorName}>{floor.name}</h1>
        <div className={s.status}>
          {left === 0 ? (
            <>
              <DoorOpen /> Room cleared
            </>
          ) : (
            <>
              <DoorClosed /> {left} thing{left === 1 ? '' : 's'} left to crack in this room
            </>
          )}
        </div>
        {others.length > 0 && (
          <div className={s.mates}>
            {others.map((m) => (
              <span key={m.id}>
                <b>{m.displayName}</b> {presenceText(m, titleOf)}
              </span>
            ))}
          </div>
        )}
      </header>

      <div className={s.layout}>
        <nav className={s.elevator} aria-label="Floors">
          <div className={s.elevatorTitle}>
            <ArrowUpFromLine /> Floors
          </div>
          {floors
            .map((f, i) => ({ f, i }))
            .reverse()
            .map(({ f, i }) => {
              const done = f.every((x) => x.solved);
              return (
                <button key={i} className={[s.floorBtn, i === view && s.here].filter(Boolean).join(' ')} onClick={() => setView(i)} aria-current={i === view}>
                  <span className={s.floorNum}>{i === 0 ? 'G' : i}</span>
                  <span className={s.floorLabel}>{floorConfig(config, i).name}</span>
                  {done && <CircleCheck className={s.floorDone} />}
                </button>
              );
            })}
          <div className={s.floorLocked}>
            <span className={s.floorNum}>?</span> Higher floors are locked
          </div>
        </nav>

        <div className={s.room}>
          <Room style={floor.style} doorOpen={left === 0} />
          {objects.map((o) => {
            const info = objectInfo(o.kind);
            const mates = o.item.here.filter((h) => h.id !== me.id);
            const look = lookOf(o.item.solved, o.afterSolve);
            const fresh = justSolved.has(o.item.id);
            return (
              <button
                key={o.item.id}
                className={[s.object, o.item.solved && s.solved, s[`look_${look}`], fresh && s.fresh].filter(Boolean).join(' ')}
                // Taken-away objects drop to the back so their trace never covers something still to solve.
                style={{ left: `${o.x * 100}%`, top: `${o.y * 100}%`, width: `${info.w}%`, zIndex: look === 'removed' ? 1 : 10 + o.z } as CSSProperties}
                onClick={() => setInspect(o)}
                aria-label={`${o.label}${o.item.solved ? ` (done${look === 'open' ? ', opened' : look === 'removed' ? ', taken away' : ''})` : ''}`}
                data-look={look}
              >
                {/* key={look}: a fresh element per look, so the change animates */}
                <span key={look} className={s.art}>
                  <ObjectArt kind={o.kind} state={artState(look)} />
                </span>
                {fresh && look === 'removed' && (
                  <span className={s.vanish} aria-hidden>
                    <ObjectArt kind={o.kind} />
                  </span>
                )}
                {o.item.solved ? (
                  <span className={s.check}>
                    <CircleCheck />
                  </span>
                ) : mates.length ? (
                  <span className={s.mateTag}>{initials(mates[0].name)}</span>
                ) : (
                  <span className={s.glint} />
                )}
              </button>
            );
          })}
          {left === 0 && view < top && (
            <button className={s.door} onClick={() => setView(view + 1)} aria-label="Go up a floor">
              Up ↑
            </button>
          )}
        </div>
      </div>

      {inspect && (
        <Inspect
          o={inspect}
          meId={me.id}
          onClose={() => setInspect(null)}
          onOpen={() => {
            setInspect(null);
            onOpen(inspect.item.id);
          }}
        />
      )}
      {arrival != null && <Arrival config={config} index={arrival} onClose={() => setArrival(null)} />}
    </main>
  );
}

function Inspect({ o, meId, onOpen, onClose }: { o: PlacedObject; meId: string; onOpen: () => void; onClose: () => void }) {
  const busy = o.item.here.filter((h) => h.id !== meId);
  const look = lookOf(o.item.solved, o.afterSolve);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className={s.back} onClick={onClose}>
      <div className={s.card} role="dialog" aria-label={o.label} onClick={(e) => e.stopPropagation()}>
        <button className={s.close} onClick={onClose} aria-label="Close">
          <X />
        </button>
        <div className={s.cardArt}>
          <ObjectArt kind={o.kind} state={artState(look)} ghost={look === 'removed'} />
        </div>
        <h2>{o.label}</h2>
        {o.item.solved ? (
          <p className={s.cardSolved}>
            <CircleCheck /> {o.item.solvedBy === 'gm' ? 'Skipped.' : `Cracked${o.item.solvedByMe ? ' by you' : o.item.solvedBy ? ` by ${o.item.solvedBy}` : ''}.`}{' '}
            {look === 'open' ? 'It’s open now — nothing more to find.' : look === 'removed' ? 'It’s been taken away.' : 'Nothing more to find here.'}
          </p>
        ) : (
          <>
            <p>{o.prompt || `Something about ${o.label.toLowerCase()} isn’t right. To get past it, you’ll have to solve “${o.item.title}”.`}</p>
            {busy.length > 0 && <p className={s.busy}>{busy.map((b) => b.name).join(' & ')} {busy.length === 1 ? 'is' : 'are'} already poking at it.</p>}
            <Button variant="primary" size="lg" icon={<Search />} onClick={onOpen}>
              Investigate
            </Button>
          </>
        )}
      </div>
    </div>
  );
}

function Arrival({ config, index, onClose }: { config: EscapeConfig; index: number; onClose: () => void }) {
  const f = floorConfig(config, index);
  useEffect(() => {
    const t = window.setTimeout(onClose, 6000);
    return () => window.clearTimeout(t);
  }, [onClose]);
  return (
    <button className={s.arrival} onClick={onClose}>
      <span className={s.ding}>{index === 0 ? '🔒 You’re locked in.' : '🛗 Ding!'}</span>
      <b>{f.name}</b>
      {f.intro && <span>{f.intro}</span>}
    </button>
  );
}
