import { Heart, MessageCircle, Sparkles, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { mediaUrl } from '../../lib/backend';
import { initials } from '../../lib/format';
import { hash31 } from '../../lib/prng';
import type { BoardItem } from '../../player/api';
import { presenceText } from '../../player/Team';
import { Button } from '../../ui';
import { Avatar } from '../avatar/Avatar';
import type { ThemeBoardProps } from '../types';
import type { BuildKind, IslandConfig, IslandPlacement, Resident } from './types';
import { BuildArt } from './builds';
import { DEFAULT_CHATTER, defaultIslandConfig } from './defaults';
import s from './island.module.css';

/**
 * The island board. The scene is a square (1000 × 1000 units) so HTML
 * residents (real buttons, for taps and screen readers) line up exactly with
 * the SVG island drawn underneath them.
 *
 *   • A resident with an open challenge has a "!" over their head.
 *   • Tap them: they tell you what's wrong, and "Help" opens the challenge.
 *   • Solved: they get a heart, and whatever the challenge built appears.
 *   • Challenges nobody is asking for go on the notice board.
 */

/** Hand-placed spots on the grass, in scene units, for residents. */
const SPOTS: [number, number][] = [
  [330, 380], [520, 330], [690, 420], [250, 560], [450, 520], [640, 600],
  [360, 700], [560, 760], [760, 560], [180, 450], [820, 420], [470, 640],
  [300, 470], [600, 480], [420, 800], [700, 720], [230, 650], [540, 400],
];
/** Spots for things that get built. */
const BUILD_SPOTS: [number, number][] = [
  [420, 260], [610, 260], [780, 330], [160, 380], [860, 530], [140, 560],
  [780, 690], [250, 790], [650, 850], [460, 880], [330, 300], [700, 300],
  [870, 640], [120, 470],
];
const BOARD_SPOT: [number, number] = [520, 560];

interface Seat {
  resident: Resident;
  items: BoardItem[];
  x: number;
  y: number;
}

export default function IslandBoard({ board, members, me, title, config: raw, onOpen }: ThemeBoardProps<IslandConfig>) {
  const config: IslandConfig = { ...defaultIslandConfig(), ...raw };
  const residents = config.residents?.length ? config.residents : defaultIslandConfig().residents;
  const [talking, setTalking] = useState<{ resident: Resident | null; items: BoardItem[] } | null>(null);
  const ducks = useSunTaps();
  const titleOf = (id: string | null) => board.items.find((x) => x.id === id)?.title ?? null;

  // Who asks for what. Unknown / missing residents → the notice board.
  const { seats, notice } = useMemo(() => {
    const byResident = new Map<string, BoardItem[]>();
    const notice: BoardItem[] = [];
    for (const item of board.items) {
      const p = (item.placement ?? {}) as IslandPlacement;
      if (p.residentId && residents.some((r) => r.id === p.residentId)) {
        byResident.set(p.residentId, [...(byResident.get(p.residentId) ?? []), item]);
      } else notice.push(item);
    }
    const seats: Seat[] = residents.map((r, i) => {
      const [x, y] = SPOTS[i % SPOTS.length];
      // Past the hand-placed spots, nudge extras so nobody stands on anybody.
      const k = Math.floor(i / SPOTS.length);
      return { resident: r, items: byResident.get(r.id) ?? [], x: x + k * 36, y: y + k * 28 };
    });
    return { seats, notice };
  }, [board.items, residents]);

  const builds = board.items
    .filter((it) => it.solved && (it.placement as IslandPlacement)?.build)
    .map((it, i) => ({ id: it.id, kind: (it.placement as IslandPlacement).build as BuildKind, spot: BUILD_SPOTS[i % BUILD_SPOTS.length] }));

  const total = board.total ?? board.items.length;
  const happy = total ? Math.min(1, board.solved / total) : 0;
  const others = members.filter((m) => !m.me);
  const here = (item: BoardItem) => item.here.filter((h) => h.id !== me.id);

  return (
    <main className={s.wrap}>
      <header className={s.head}>
        <div className={s.kicker}>{title}</div>
        <h1 className={s.name}>{config.islandName}</h1>
        <Meter label={config.meterLabel} value={happy} solved={board.solved} total={total} />
        {others.length > 0 && (
          <div className={s.mates}>
            {others.map((m) => (
              <span key={m.id} className={s.mate}>
                <i className={[s.dot, m.active ? s.on : m.online ? s.idle : ''].filter(Boolean).join(' ')} />
                <b>{m.displayName}</b> {presenceText(m, titleOf)}
              </span>
            ))}
          </div>
        )}
      </header>

      <div className={[s.scene, s[config.sky] ?? ''].join(' ')}>
        <IslandArt sky={config.sky} onSun={ducks.tap} />
        {builds.map((b) => (
          <div key={b.id} className={s.build} style={pos(b.spot[0], b.spot[1])}>
            <BuildArt kind={b.kind} />
          </div>
        ))}

        {notice.length > 0 && (
          <button className={s.notice} style={pos(...BOARD_SPOT)} onClick={() => setTalking({ resident: null, items: notice })} aria-label={config.noticeBoardTitle}>
            <NoticeBoardArt />
            {notice.some((x) => !x.solved) && <span className={s.bang}>!</span>}
          </button>
        )}

        {seats.map((seat, i) => {
          const open = seat.items.filter((x) => !x.solved);
          const done = seat.items.length > 0 && open.length === 0;
          const helpers = open.flatMap(here);
          return (
            <button
              key={seat.resident.id}
              className={[s.resident, open.length && s.asking, done && s.happy].filter(Boolean).join(' ')}
              style={{ ...pos(seat.x, seat.y), '--d': `${(hash31(i + 11) % 2000) / 1000}s`, '--w': `${6 + (hash31(i + 3) % 5)}s` } as CSSProperties}
              onClick={() => setTalking({ resident: seat.resident, items: seat.items })}
              aria-label={`${seat.resident.name}${open.length ? ' needs help' : done ? ' is happy' : ''}`}
            >
              <span className={s.body}>
                <Avatar look={seat.resident.look} photo={seat.resident.photo?.path ? mediaUrl(seat.resident.photo.path) : null} size={56} pose={open.length ? 'wave' : 'idle'} />
                {/* A badge on the resident themselves, so it can't be mistaken for a neighbour's. */}
                <span className={s.badge}>
                  {open.length > 0 && !helpers.length && <span className={s.bang}>!</span>}
                  {helpers.length > 0 && <span className={s.helper}>{initials(helpers[0].name)}</span>}
                  {done && (
                    <span className={s.heart}>
                      <Heart />
                    </span>
                  )}
                </span>
              </span>
              <span className={s.tag}>{seat.resident.name}</span>
            </button>
          );
        })}

        <Bottle />
        {ducks.on && <DuckRain />}
      </div>

      {talking && (
        <Conversation
          resident={talking.resident}
          items={talking.items}
          config={config}
          meId={me.id}
          onOpen={(id) => {
            setTalking(null);
            onOpen(id);
          }}
          onClose={() => setTalking(null)}
        />
      )}
    </main>
  );
}

const pos = (x: number, y: number): CSSProperties => ({ left: `${x / 10}%`, top: `${y / 10}%` });

/* ---------- Happiness meter ---------- */

function Meter({ label, value, solved, total }: { label: string; value: number; solved: number; total: number }) {
  const hearts = 10;
  const full = value * hearts;
  return (
    <div className={s.meter} aria-label={`${label}: ${solved} of ${total}`}>
      <span className={s.meterLabel}>{label}</span>
      <span className={s.hearts}>
        {Array.from({ length: hearts }, (_, i) => {
          const fill = Math.max(0, Math.min(1, full - i));
          return (
            <span key={i} className={s.heartSlot}>
              <Heart className={s.heartBg} />
              <span className={s.heartFill} style={{ width: `${fill * 100}%` }}>
                <Heart />
              </span>
            </span>
          );
        })}
      </span>
      <span className={s.meterNum}>
        {solved}/{total}
      </span>
    </div>
  );
}

/* ---------- Talking to a resident (or reading the notice board) ---------- */

function Conversation({
  resident,
  items,
  config,
  meId,
  onOpen,
  onClose,
}: {
  resident: Resident | null;
  items: BoardItem[];
  config: IslandConfig;
  meId: string;
  onOpen: (id: string) => void;
  onClose: () => void;
}) {
  const open = items.filter((x) => !x.solved);
  const solved = items.filter((x) => x.solved);
  const current = open[0];
  const p = (current?.placement ?? {}) as IslandPlacement;
  const lastThanks = solved.length ? ((solved[solved.length - 1].placement ?? {}) as IslandPlacement).thanks : null;
  const chatter = useMemo(() => {
    const pool = config.chatter?.length ? config.chatter : DEFAULT_CHATTER;
    return resident?.chatter || pool[Math.floor(Math.random() * pool.length)];
  }, [resident, config.chatter]);

  const line = resident
    ? current
      ? p.request?.trim() || `Oh, thank goodness you’re here. I need help with “${current.title}”. Would you…?`
      : solved.length
        ? lastThanks?.trim() || 'You’re the best! Everything’s wonderful now.'
        : chatter
    : null;
  const busy = current ? current.here.filter((h) => h.id !== meId) : [];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className={s.sheetBack} onClick={onClose}>
      <div className={s.sheet} role="dialog" aria-label={resident ? resident.name : config.noticeBoardTitle} onClick={(e) => e.stopPropagation()}>
        <button className={s.close} onClick={onClose} aria-label="Close">
          <X />
        </button>
        {resident ? (
          <div className={s.talk}>
            <div className={s.talkAvatar}>
              <Avatar look={resident.look} photo={resident.photo?.path ? mediaUrl(resident.photo.path) : null} size={96} pose={current ? 'wave' : 'idle'} />
            </div>
            <div className={s.speech}>
              <div className={s.speaker}>{resident.name}</div>
              <p>{line}</p>
            </div>
          </div>
        ) : (
          <div className={s.noticeHead}>
            <MessageCircle /> {config.noticeBoardTitle}
          </div>
        )}

        {resident && current && (
          <div className={s.actions}>
            {busy.length > 0 && <div className={s.busy}>{busy.map((b) => b.name).join(' & ')} {busy.length === 1 ? 'is' : 'are'} already helping.</div>}
            <Button variant="primary" size="lg" icon={<Sparkles />} onClick={() => onOpen(current.id)}>
              Help {resident.name.split(' ')[0]}
            </Button>
            {open.length > 1 && <div className={s.more}>…and {open.length - 1} more favour{open.length > 2 ? 's' : ''} after that.</div>}
          </div>
        )}

        {!resident && (
          <ul className={s.noticeList}>
            {items.map((it) => (
              <li key={it.id}>
                <button disabled={it.solved} onClick={() => onOpen(it.id)} className={it.solved ? s.noticeDone : ''}>
                  <span>{it.title}</span>
                  {it.solved ? <Heart /> : <span className={s.noticeGo}>Help</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/* ---------- Scenery ---------- */

function IslandArt({ sky, onSun }: { sky: IslandConfig['sky']; onSun: () => void }) {
  // A wobbly blob, fixed so the island doesn't change shape between visits.
  const blob = (cx: number, cy: number, r: number, wobble: number, seed: number) => {
    const n = 18;
    const pts = Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2;
      const rr = r * (1 + (((hash31(seed + i) % 1000) / 1000 - 0.5) * wobble));
      return [cx + Math.cos(a) * rr * 1.08, cy + Math.sin(a) * rr * 0.86] as const;
    });
    // Smooth closed curve through the points (Catmull-Rom → Bézier).
    let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n];
      const p1 = pts[i];
      const p2 = pts[(i + 1) % n];
      const p3 = pts[(i + 2) % n];
      const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
      const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
      d += ` C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
    }
    return d + 'Z';
  };
  const night = sky === 'night';
  const trees: [number, number, number][] = [
    [210, 330, 1], [800, 300, 0.9], [130, 620, 1.1], [880, 600, 0.8], [300, 860, 0.9], [740, 840, 1], [600, 190, 0.8], [400, 190, 0.9],
  ];
  return (
    <svg className={s.art} viewBox="0 0 1000 1000" aria-hidden>
      <defs>
        <radialGradient id="isl-sea" cx="50%" cy="55%" r="70%">
          <stop offset="0%" stopColor={night ? '#1d4e7a' : '#48c6e8'} />
          <stop offset="100%" stopColor={night ? '#0b2442' : '#1b7fbf'} />
        </radialGradient>
      </defs>
      <rect width="1000" height="1000" fill="url(#isl-sea)" />
      {/* waves */}
      <g stroke="#ffffff" strokeOpacity={night ? 0.12 : 0.35} strokeWidth="4" fill="none" strokeLinecap="round">
        {Array.from({ length: 14 }, (_, i) => {
          const x = (hash31(i * 3) % 900) + 40;
          const y = (hash31(i * 5 + 1) % 900) + 40;
          return <path key={i} d={`M${x} ${y} q12 -10 24 0 t24 0`} className={s.wave} style={{ animationDelay: `${i * 0.4}s` }} />;
        })}
      </g>
      <path d={blob(500, 540, 430, 0.18, 7)} fill={night ? '#c7b27a' : '#f3dc9b'} />
      <path d={blob(500, 545, 380, 0.16, 19)} fill={night ? '#2f6b3d' : '#69c25a'} />
      <path d={blob(500, 550, 300, 0.22, 31)} fill={night ? '#2a6038' : '#5db54f'} opacity="0.7" />
      {/* paths */}
      <path d="M520 560 C460 640 380 660 320 760 M520 560 C600 520 700 520 780 470 M520 560 C520 470 480 380 450 300" stroke={night ? '#a8956a' : '#e7cf8d'} strokeWidth="22" fill="none" strokeLinecap="round" opacity="0.8" />
      {trees.map(([x, y, k], i) => (
        <g key={i} transform={`translate(${x} ${y}) scale(${k})`}>
          <rect x="-6" y="-10" width="12" height="44" rx="5" fill="#8a5a37" />
          <circle cx="0" cy="-26" r="34" fill={night ? '#245a31' : '#3f9d48'} />
          <circle cx="-18" cy="-12" r="22" fill={night ? '#2b6a3a' : '#4cae52'} />
          <circle cx="18" cy="-14" r="24" fill={night ? '#2b6a3a' : '#4cae52'} />
        </g>
      ))}
      {/* the sun (or moon) — tap it a few times… */}
      <g onClick={onSun} style={{ cursor: 'pointer', pointerEvents: 'all' }} className={s.sun}>
        {night ? (
          <>
            {Array.from({ length: 24 }, (_, i) => (
              <circle key={i} cx={hash31(i + 100) % 1000} cy={hash31(i + 200) % 160} r={1.5 + (i % 3)} fill="#fff" opacity="0.7" />
            ))}
            <circle cx="880" cy="90" r="46" fill="#f4f1d0" />
            <circle cx="900" cy="78" r="40" fill="#0b2442" />
          </>
        ) : (
          <circle cx="880" cy="100" r="56" fill={sky === 'sunset' ? '#ff9f43' : '#ffe066'} />
        )}
      </g>
    </svg>
  );
}

function NoticeBoardArt() {
  return (
    <svg viewBox="0 0 80 80" width="100%" height="100%" aria-hidden>
      <rect x="14" y="40" width="7" height="38" fill="#7a4b2a" />
      <rect x="59" y="40" width="7" height="38" fill="#7a4b2a" />
      <rect x="6" y="10" width="68" height="44" rx="5" fill="#b5763c" stroke="#7a4b2a" strokeWidth="3" />
      <rect x="14" y="18" width="20" height="14" fill="#fff8e1" transform="rotate(-6 24 25)" />
      <rect x="40" y="16" width="24" height="18" fill="#fffde7" transform="rotate(5 52 25)" />
      <rect x="22" y="34" width="22" height="14" fill="#fff3e0" transform="rotate(3 33 41)" />
    </svg>
  );
}

/* ---------- Easter eggs ---------- */

/** Tap the sun (or moon) seven times quickly and it rains ducks. */
function useSunTaps() {
  const [on, setOn] = useState(false);
  const taps = useRef<number[]>([]);
  const tap = () => {
    const now = Date.now();
    taps.current = [...taps.current.filter((t) => now - t < 3000), now];
    if (taps.current.length >= 7) {
      taps.current = [];
      setOn(true);
      window.setTimeout(() => setOn(false), 5000);
    }
  };
  return { on, tap };
}

function DuckRain() {
  return (
    <div className={s.duckRain} aria-hidden>
      {Array.from({ length: 22 }, (_, i) => (
        <span key={i} style={{ left: `${(hash31(i + 40) % 96) + 2}%`, animationDelay: `${(hash31(i + 90) % 1500) / 1000}s` }}>
          🦆
        </span>
      ))}
    </div>
  );
}

const BOTTLE_NOTES = [
  'Help! I’ve been trapped in a puzzle factory for years. The puzzles are fine though.',
  'If found, please return to sender. Sender is a duck.',
  'Day 41: the coconuts suspect nothing.',
  'Note to self: the answer is never “banana”. Probably.',
  'You found the bottle! This counts for nothing, but well done.',
];

/** A message in a bottle bobbing about in the sea. */
function Bottle() {
  const [note, setNote] = useState<string | null>(null);
  return (
    <>
      <button className={s.bottle} onClick={() => setNote(BOTTLE_NOTES[Math.floor(Math.random() * BOTTLE_NOTES.length)])} aria-label="A bottle in the sea">
        🍾
      </button>
      {note && (
        <button className={s.bottleNote} onClick={() => setNote(null)}>
          “{note}”
        </button>
      )}
    </>
  );
}
