import type { ReactElement } from 'react';
import type { ObjectKind, RoomStyle } from './types';

/**
 * The escape room's furniture. Each object is drawn in a 100 × 100 box and
 * anchored at its bottom centre, so (x, y) in a placement is where it stands.
 * `wall: true` objects hang on the wall (their default spot is higher up).
 * `opened` says what the "open" look shows, for the control panel.
 */
export const OBJECTS: { id: ObjectKind; label: string; wall?: boolean; w: number; opened: string }[] = [
  { id: 'safe', label: 'The safe', w: 13, opened: 'The door swings open on a gold bar and an envelope.' },
  { id: 'painting', label: 'A painting', wall: true, w: 15, opened: 'It swings aside on a hinge, showing a hidey-hole in the wall.' },
  { id: 'bookshelf', label: 'The bookshelf', w: 17, opened: 'It swings open like a door onto a secret staircase.' },
  { id: 'desk', label: 'The desk', w: 19, opened: 'A drawer slides out with a key and a note in it.' },
  { id: 'clock', label: 'The clock', wall: true, w: 9, opened: 'The clock face swings open on a hidden key.' },
  { id: 'chest', label: 'An old chest', w: 14, opened: 'The lid lifts on a pile of gold.' },
  { id: 'computer', label: 'The computer', w: 13, opened: 'The screen flips to ACCESS GRANTED.' },
  { id: 'plant', label: 'A potted plant', w: 10, opened: 'The plant’s lifted out of its pot, and there’s a key in the soil.' },
  { id: 'lamp', label: 'A floor lamp', w: 8, opened: 'It switches on and lights up the floor.' },
  { id: 'piano', label: 'The piano', w: 20, opened: 'The lid’s propped open, with sheet music on the stand.' },
  { id: 'fridge', label: 'The fridge', w: 12, opened: 'Both doors swing open and the light comes on.' },
  { id: 'tv', label: 'The TV', wall: true, w: 16, opened: 'It tunes in to a clear picture: SIGNAL FOUND.' },
  { id: 'mirror', label: 'A mirror', wall: true, w: 10, opened: 'It swings open like a cabinet with a key on the shelf.' },
  { id: 'vase', label: 'A vase', w: 7, opened: 'It’s smashed, and a key lies in the pieces.' },
  { id: 'phone', label: 'The phone', w: 9, opened: 'The handset’s off the hook.' },
  { id: 'crate', label: 'A crate', w: 12, opened: 'The lid’s pried off and leaning on the side; there’s straw inside.' },
  { id: 'radio', label: 'The radio', w: 10, opened: 'It’s switched on and playing, with the dial lit.' },
  { id: 'globe', label: 'The globe', w: 10, opened: 'The top half flips up on a hidden bar.' },
  { id: 'cabinet', label: 'The filing cabinet', w: 11, opened: 'A drawer rolls out, stuffed with folders.' },
  { id: 'espresso', label: 'The espresso machine', w: 11, opened: 'It’s brewing: a steaming cup with the light on.' },
];

export const objectInfo = (id: ObjectKind | undefined) => OBJECTS.find((o) => o.id === id) ?? OBJECTS[0];

/**
 * Which drawing to show:
 *   'closed'  as it starts (and how 'stay' objects look once solved)
 *   'open'    opened up (see OBJECTS[].opened)
 *   'removed' taken away: just the trace it left on the wall or floor
 */
export type ObjectState = 'closed' | 'open' | 'removed';

/** What taking an object away leaves behind, in words (for the control panel). */
export const removedText = (kind: ObjectKind) =>
  objectInfo(kind).wall ? 'It’s taken down. All that’s left is a clean patch on the wall and the nail it hung from.' : 'It’s carried off. All that’s left is a ring in the dust where it stood.';

/**
 * One object, drawn in a 100 × 100 box.
 * `ghost` (removed only) also draws a faint outline of the object that's gone,
 * so the control panel can show where it was.
 */
export function ObjectArt({ kind, size = '100%', state = 'closed', ghost = false }: { kind: ObjectKind; size?: number | string; state?: ObjectState; ghost?: boolean }) {
  const wall = !!objectInfo(kind).wall;
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} style={{ overflow: 'visible' }} aria-hidden data-state={state}>
      {state === 'removed' ? (
        <>
          {wall ? wallTrace(kind) : FLOOR_TRACE}
          {ghost && (
            <g opacity="0.22" style={{ filter: 'grayscale(1)' }}>
              {ART[kind] ?? ART.crate}
            </g>
          )}
        </>
      ) : (
        <>
          {!wall && <ellipse cx="50" cy="98" rx="40" ry="4" fill="#0004" />}
          {state === 'open' ? (OPEN_ART[kind] ?? ART[kind] ?? ART.crate) : (ART[kind] ?? ART.crate)}
        </>
      )}
    </svg>
  );
}

/** A ring in the dust and the scuffs where the legs stood. */
const FLOOR_TRACE = (
  <g>
    <ellipse cx="50" cy="96" rx="40" ry="5" fill="#ffffff" opacity="0.16" />
    <ellipse cx="50" cy="96" rx="40" ry="5" fill="none" stroke="#00000055" strokeWidth="1.8" strokeDasharray="4 3" />
    {[18, 34, 66, 82].map((x, i) => (
      <rect key={x} x={x - 3} y={i % 2 ? 93.5 : 96.5} width="6" height="2" rx="1" fill="#0000002e" />
    ))}
  </g>
);

/** A clean, unfaded patch of wall the shape of what hung there, and its nail. */
function wallTrace(kind: ObjectKind): ReactElement {
  const patch = { fill: '#ffffff', opacity: 0.2 };
  const edge = { fill: 'none', stroke: '#00000030', strokeWidth: 1.5, strokeDasharray: '4 3' };
  const nail = (y: number) => (
    <g>
      <line x1="50" y1={y} x2="53" y2={y + 4} stroke="#0003" strokeWidth="2" />
      <circle cx="50" cy={y} r="2.4" fill="#4b5563" />
    </g>
  );
  switch (kind) {
    case 'clock':
      return (
        <g>
          <circle cx="50" cy="50" r="40" {...patch} />
          <circle cx="50" cy="50" r="40" {...edge} />
          {nail(14)}
        </g>
      );
    case 'mirror':
      return (
        <g>
          <ellipse cx="50" cy="50" rx="34" ry="46" {...patch} />
          <ellipse cx="50" cy="50" rx="34" ry="46" {...edge} />
          {nail(8)}
        </g>
      );
    case 'tv':
      return (
        <g>
          <rect x="4" y="14" width="92" height="58" rx="4" {...patch} />
          <rect x="4" y="14" width="92" height="58" rx="4" {...edge} />
          <rect x="38" y="38" width="24" height="10" rx="2" fill="#6b7280" />
          <circle cx="42" cy="43" r="1.6" fill="#1f2937" />
          <circle cx="58" cy="43" r="1.6" fill="#1f2937" />
        </g>
      );
    default:
      return (
        <g>
          <rect x="4" y="16" width="92" height="70" rx="3" {...patch} />
          <rect x="4" y="16" width="92" height="70" rx="3" {...edge} />
          {nail(10)}
        </g>
      );
  }
}

const wood = '#8a5a37';
const woodD = '#5c3b22';
const metal = '#7d8b95';

const ART: Record<ObjectKind, ReactElement> = {
  safe: (
    <g>
      <rect x="14" y="26" width="72" height="70" rx="6" fill="#4b5563" stroke="#1f2937" strokeWidth="3" />
      <rect x="22" y="34" width="56" height="54" rx="4" fill="#6b7280" />
      <circle cx="50" cy="61" r="14" fill="#d1d5db" stroke="#1f2937" strokeWidth="2" />
      {Array.from({ length: 12 }, (_, i) => (
        <line key={i} x1="50" y1="49" x2="50" y2="52" stroke="#1f2937" strokeWidth="1.5" transform={`rotate(${i * 30} 50 61)`} />
      ))}
      <rect x="72" y="52" width="5" height="18" rx="2" fill="#d1d5db" />
    </g>
  ),
  painting: (
    <g>
      <rect x="4" y="16" width="92" height="70" rx="3" fill="#c99a1a" stroke="#7a5b0a" strokeWidth="3" />
      <rect x="12" y="24" width="76" height="54" fill="#9ad7ff" />
      <path d="M12 78 L36 48 L52 66 L66 52 L88 78 Z" fill="#3f9d48" />
      <circle cx="72" cy="38" r="7" fill="#ffe066" />
    </g>
  ),
  bookshelf: (
    <g>
      <rect x="10" y="4" width="80" height="94" fill={wood} stroke={woodD} strokeWidth="3" />
      {[30, 54, 78].map((y) => (
        <rect key={y} x="12" y={y} width="76" height="4" fill={woodD} />
      ))}
      {[8, 32, 56].map((y, row) =>
        Array.from({ length: 9 }, (_, i) => (
          <rect
            key={`${y}-${i}`}
            x={15 + i * 8}
            y={y + (i % 3 === 1 ? 4 : 2)}
            width="6"
            height={i % 3 === 1 ? 18 : 20}
            fill={['#e4572e', '#2e86de', '#ffd23f', '#29bf12', '#5f27cd', '#c44569'][(i + row) % 6]}
          />
        )),
      )}
    </g>
  ),
  desk: (
    <g>
      <rect x="4" y="46" width="92" height="8" fill={wood} stroke={woodD} strokeWidth="2" />
      <rect x="8" y="54" width="26" height="44" fill={wood} stroke={woodD} strokeWidth="2" />
      <rect x="12" y="60" width="18" height="12" fill={woodD} opacity="0.4" />
      <rect x="12" y="78" width="18" height="12" fill={woodD} opacity="0.4" />
      <rect x="86" y="54" width="6" height="44" fill={woodD} />
      <rect x="54" y="30" width="22" height="16" fill="#f5f6fa" transform="rotate(-8 65 38)" />
      <path d="M60 46 L66 22 L70 22 L68 46 Z" fill="#ffd23f" />
    </g>
  ),
  clock: (
    <g>
      <circle cx="50" cy="50" r="40" fill="#f5f6fa" stroke={woodD} strokeWidth="6" />
      {Array.from({ length: 12 }, (_, i) => (
        <line key={i} x1="50" y1="15" x2="50" y2="21" stroke="#333" strokeWidth="2.5" transform={`rotate(${i * 30} 50 50)`} />
      ))}
      <line x1="50" y1="50" x2="50" y2="26" stroke="#333" strokeWidth="3.5" strokeLinecap="round" />
      <line x1="50" y1="50" x2="68" y2="56" stroke="#333" strokeWidth="3" strokeLinecap="round" />
      <circle cx="50" cy="50" r="3" fill="#e4572e" />
    </g>
  ),
  chest: (
    <g>
      <path d="M10 46 Q50 22 90 46 L90 52 L10 52 Z" fill={wood} stroke={woodD} strokeWidth="3" />
      <rect x="10" y="52" width="80" height="44" fill={wood} stroke={woodD} strokeWidth="3" />
      <rect x="10" y="50" width="80" height="6" fill="#c99a1a" />
      <rect x="44" y="52" width="12" height="16" rx="2" fill="#c99a1a" stroke="#7a5b0a" />
      <circle cx="50" cy="60" r="2.5" fill="#222" />
    </g>
  ),
  computer: (
    <g>
      <rect x="12" y="20" width="76" height="52" rx="4" fill="#d1d5db" stroke="#6b7280" strokeWidth="3" />
      <rect x="18" y="26" width="64" height="40" fill="#0f172a" />
      <text x="22" y="40" fill="#29bf12" fontSize="9" fontFamily="monospace">
        &gt; PASSWORD?_
      </text>
      <rect x="42" y="72" width="16" height="10" fill="#9ca3af" />
      <rect x="20" y="82" width="60" height="14" rx="3" fill="#d1d5db" stroke="#6b7280" strokeWidth="2" />
    </g>
  ),
  plant: (
    <g>
      <path d="M30 66 L70 66 L64 98 L36 98 Z" fill="#c2643b" />
      <path d="M50 66 C40 40 20 40 18 26 C34 30 44 40 50 60 C52 36 60 20 76 14 C70 30 60 44 52 64 C64 50 78 48 88 52 C76 58 62 60 52 66 Z" fill="#3f9d48" />
    </g>
  ),
  lamp: (
    <g>
      <path d="M30 6 L70 6 L80 34 L20 34 Z" fill="#ffe8a3" stroke="#c99a1a" strokeWidth="2" />
      <rect x="47" y="34" width="6" height="58" fill="#555" />
      <ellipse cx="50" cy="94" rx="18" ry="4" fill="#555" />
    </g>
  ),
  piano: (
    <g>
      <rect x="4" y="22" width="92" height="50" rx="3" fill="#1f2937" />
      <rect x="8" y="52" width="84" height="14" fill="#f5f6fa" />
      {Array.from({ length: 13 }, (_, i) => (
        <line key={i} x1={8 + i * 6.5} y1="52" x2={8 + i * 6.5} y2="66" stroke="#9ca3af" />
      ))}
      {Array.from({ length: 12 }, (_, i) => (i % 7 === 2 || i % 7 === 6 ? null : <rect key={i} x={12 + i * 6.5} y="52" width="3.5" height="8" fill="#111" />))}
      <rect x="10" y="72" width="6" height="26" fill="#1f2937" />
      <rect x="84" y="72" width="6" height="26" fill="#1f2937" />
    </g>
  ),
  fridge: (
    <g>
      <rect x="16" y="2" width="68" height="96" rx="8" fill="#e5e7eb" stroke={metal} strokeWidth="3" />
      <line x1="16" y1="36" x2="84" y2="36" stroke={metal} strokeWidth="3" />
      <rect x="72" y="12" width="4" height="16" rx="2" fill={metal} />
      <rect x="72" y="44" width="4" height="24" rx="2" fill={metal} />
      <rect x="26" y="48" width="12" height="10" fill="#ffd23f" transform="rotate(-6 32 53)" />
      <circle cx="46" cy="54" r="4" fill="#e4572e" />
    </g>
  ),
  tv: (
    <g>
      <rect x="4" y="14" width="92" height="58" rx="4" fill="#111827" stroke="#374151" strokeWidth="3" />
      <rect x="10" y="20" width="80" height="46" fill="#1e3a5f" />
      {Array.from({ length: 8 }, (_, i) => (
        <rect key={i} x={10 + i * 10} y="20" width="10" height="46" fill={['#f5f6fa', '#ffd23f', '#17bebb', '#29bf12', '#c44569', '#e4572e', '#2e86de', '#222'][i]} opacity="0.85" />
      ))}
    </g>
  ),
  mirror: (
    <g>
      <ellipse cx="50" cy="50" rx="34" ry="46" fill="#c99a1a" />
      <ellipse cx="50" cy="50" rx="27" ry="39" fill="#cfe8f3" />
      <path d="M34 30 L44 22 M34 42 L52 26" stroke="#fff" strokeWidth="3" opacity="0.8" />
    </g>
  ),
  vase: (
    <g>
      <path d="M38 40 C20 56 26 96 50 98 C74 96 80 56 62 40 L62 30 L38 30 Z" fill="#2e86de" stroke="#1b4f8a" strokeWidth="2" />
      <path d="M30 66 Q50 74 70 66" stroke="#ffd23f" strokeWidth="4" fill="none" />
      <path d="M44 30 C40 12 30 8 24 6 M56 30 C60 14 70 10 78 8" stroke="#3f9d48" strokeWidth="3" fill="none" />
      <circle cx="24" cy="6" r="5" fill="#e46aa6" />
      <circle cx="78" cy="8" r="5" fill="#ffd23f" />
    </g>
  ),
  phone: (
    <g>
      <rect x="20" y="56" width="60" height="40" rx="8" fill="#b8322d" />
      <circle cx="50" cy="76" r="12" fill="#f5f6fa" stroke="#7a1f1b" strokeWidth="2" />
      <path d="M16 50 Q50 34 84 50 L80 58 Q50 46 20 58 Z" fill="#b8322d" stroke="#7a1f1b" strokeWidth="2" />
    </g>
  ),
  crate: (
    <g>
      <rect x="10" y="30" width="80" height="68" fill="#c79c5e" stroke={woodD} strokeWidth="3" />
      <path d="M10 30 L90 98 M90 30 L10 98" stroke={woodD} strokeWidth="4" />
      <text x="50" y="70" textAnchor="middle" fontSize="12" fontWeight="bold" fill="#5c3b22" fontFamily="monospace">
        FRAGILE
      </text>
    </g>
  ),
  radio: (
    <g>
      <rect x="10" y="40" width="80" height="56" rx="10" fill="#c79c5e" stroke={woodD} strokeWidth="3" />
      <circle cx="34" cy="68" r="16" fill="#f5e6c8" stroke={woodD} strokeWidth="2" />
      {[60, 66, 72, 78].map((y) => (
        <line key={y} x1="56" y1={y} x2="80" y2={y} stroke={woodD} strokeWidth="2" />
      ))}
      <line x1="70" y1="40" x2="86" y2="10" stroke="#555" strokeWidth="2" />
    </g>
  ),
  globe: (
    <g>
      <rect x="44" y="76" width="12" height="16" fill={woodD} />
      <ellipse cx="50" cy="94" rx="20" ry="4" fill={woodD} />
      <path d="M50 76 A32 32 0 0 1 22 30" stroke="#c99a1a" strokeWidth="3" fill="none" />
      <circle cx="50" cy="44" r="28" fill="#2e86de" />
      <path d="M34 30 C44 26 48 40 40 46 C34 50 30 40 34 30 Z M54 44 C64 40 72 52 64 62 C58 66 50 56 54 44 Z" fill="#3f9d48" />
    </g>
  ),
  cabinet: (
    <g>
      <rect x="18" y="6" width="64" height="92" rx="3" fill="#9ca3af" stroke="#4b5563" strokeWidth="3" />
      {[10, 40, 70].map((y) => (
        <g key={y}>
          <rect x="24" y={y + 2} width="52" height="24" rx="2" fill="#b8c0c9" stroke="#4b5563" />
          <rect x="42" y={y + 10} width="16" height="4" rx="2" fill="#4b5563" />
        </g>
      ))}
    </g>
  ),
  espresso: (
    <g>
      <rect x="14" y="16" width="72" height="80" rx="6" fill="#c0c6cc" stroke="#6b7280" strokeWidth="3" />
      <rect x="20" y="8" width="60" height="12" rx="3" fill="#374151" />
      <circle cx="68" cy="36" r="9" fill="#f5f6fa" stroke="#374151" strokeWidth="2" />
      <line x1="68" y1="36" x2="73" y2="31" stroke="#e4572e" strokeWidth="2" />
      <rect x="28" y="48" width="30" height="8" rx="3" fill="#1f2937" />
      <rect x="34" y="70" width="18" height="16" rx="3" fill="#f5f6fa" stroke="#6b7280" />
      <path d="M40 56 L40 68 M46 56 L46 68" stroke="#7a4b2a" strokeWidth="2" />
    </g>
  ),
};

/** A little gold key, drawn around (x, y), turned by `rot` degrees. */
function Key({ x, y, rot = 0, scale = 1 }: { x: number; y: number; rot?: number; scale?: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${scale})`}>
      <circle cx="-7" cy="0" r="5" fill="none" stroke="#ffd23f" strokeWidth="3" />
      <path d="M-2 0 H11 M7 0 V4 M10 0 V3" stroke="#ffd23f" strokeWidth="3" strokeLinecap="round" />
    </g>
  );
}

/** A sealed envelope. */
function Envelope({ x, y, w = 18, rot = 0 }: { x: number; y: number; w?: number; rot?: number }) {
  const h = w * 0.66;
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot})`}>
      <rect x={-w / 2} y={-h / 2} width={w} height={h} fill="#f5f6fa" stroke="#9ca3af" />
      <path d={`M${-w / 2} ${-h / 2} L0 ${h / 6} L${w / 2} ${-h / 2}`} fill="none" stroke="#9ca3af" />
      <circle cx="0" cy={h / 6} r="2" fill="#c0392b" />
    </g>
  );
}

/** Four-point sparkle. */
const Sparkle = ({ x, y, r = 4 }: { x: number; y: number; r?: number }) => (
  <path d={`M${x} ${y - r} L${x + r * 0.3} ${y - r * 0.3} L${x + r} ${y} L${x + r * 0.3} ${y + r * 0.3} L${x} ${y + r} L${x - r * 0.3} ${y + r * 0.3} L${x - r} ${y} L${x - r * 0.3} ${y - r * 0.3} Z`} fill="#fff7c2" />
);

/** The "open" look of every object (same box and anchor as ART). */
const OPEN_ART: Record<ObjectKind, ReactElement> = {
  safe: (
    <g>
      <rect x="14" y="26" width="72" height="70" rx="6" fill="#4b5563" stroke="#1f2937" strokeWidth="3" />
      <rect x="22" y="34" width="56" height="54" rx="3" fill="#111827" />
      <rect x="22" y="60" width="56" height="3" fill="#374151" />
      <Envelope x={40} y={51} w={20} rot={-6} />
      <path d="M44 88 L48 78 L70 78 L74 88 Z" fill="#ffd23f" stroke="#b8860b" />
      <Sparkle x={66} y={74} />
      {/* the door, swung open on its left hinge */}
      <path d="M14 27 L0 33 L0 89 L14 95 Z" fill="#6b7280" stroke="#1f2937" strokeWidth="2" />
      <ellipse cx="7" cy="61" rx="3.5" ry="9" fill="#d1d5db" stroke="#1f2937" />
    </g>
  ),
  painting: (
    <g>
      {/* the hole behind it */}
      <rect x="14" y="24" width="72" height="54" rx="2" fill="#2b1d12" stroke="#00000055" strokeWidth="3" />
      <rect x="14" y="66" width="72" height="12" fill="#1a110a" />
      <Envelope x={38} y={60} w={22} rot={-8} />
      <Key x={66} y={64} rot={-15} />
      <Sparkle x={72} y={52} />
      {/* the painting, swung aside on its left hinge */}
      <path d="M14 16 L-2 22 L-2 80 L14 86 Z" fill="#c99a1a" stroke="#7a5b0a" strokeWidth="2" />
      <path d="M12 22 L1 26 L1 76 L12 80 Z" fill="#7ab8de" />
    </g>
  ),
  bookshelf: (
    <g>
      {/* secret passage */}
      <rect x="10" y="4" width="80" height="94" fill="#0b0b0f" stroke={woodD} strokeWidth="3" />
      {[0, 1, 2, 3, 4].map((i) => (
        <rect key={i} x={18 + i * 6} y={84 - i * 14} width={52 - i * 6} height="5" fill="#2a2a33" />
      ))}
      <rect x="12" y="6" width="76" height="90" fill="url(#esc-passage)" opacity="0.6" />
      <defs>
        <radialGradient id="esc-passage" cx="40%" cy="10%" r="80%">
          <stop offset="0" stopColor="#ffcf70" stopOpacity="0.5" />
          <stop offset="1" stopColor="#000" stopOpacity="0" />
        </radialGradient>
      </defs>
      {/* the shelf, swung open on its right hinge */}
      <path d="M90 4 L104 12 L104 90 L90 98 Z" fill={wood} stroke={woodD} strokeWidth="2" />
      {[20, 44, 68].map((y) => (
        <path key={y} d={`M91 ${y} L103 ${y + 4}`} stroke="#e4572e" strokeWidth="3" />
      ))}
    </g>
  ),
  desk: (
    <g>
      <rect x="4" y="46" width="92" height="8" fill={wood} stroke={woodD} strokeWidth="2" />
      <rect x="8" y="54" width="26" height="44" fill={wood} stroke={woodD} strokeWidth="2" />
      <rect x="12" y="78" width="18" height="12" fill={woodD} opacity="0.4" />
      <rect x="86" y="54" width="6" height="44" fill={woodD} />
      <rect x="54" y="30" width="22" height="16" fill="#f5f6fa" transform="rotate(-8 65 38)" />
      <path d="M60 46 L66 22 L70 22 L68 46 Z" fill="#ffd23f" />
      {/* the top drawer, pulled out */}
      <rect x="12" y="58" width="18" height="14" fill="#1f140c" />
      <path d="M2 62 L26 62 L32 56 L8 56 Z" fill="#3d2616" />
      <rect x="2" y="62" width="24" height="12" fill={wood} stroke={woodD} strokeWidth="2" />
      <rect x="11" y="66" width="6" height="2.5" rx="1" fill="#c99a1a" />
      <rect x="10" y="53" width="12" height="6" fill="#f5f6fa" transform="rotate(-6 16 56)" />
      <Key x={22} y={58} rot={-10} scale={0.6} />
    </g>
  ),
  clock: (
    <g>
      <circle cx="50" cy="50" r="40" fill="#1f140c" stroke={woodD} strokeWidth="6" />
      <circle cx="50" cy="50" r="30" fill="#2b1d12" />
      <Key x={52} y={52} rot={-30} scale={1.2} />
      <Sparkle x={66} y={36} />
      {/* the clock face, swung open on its left hinge */}
      <ellipse cx="6" cy="50" rx="9" ry="38" fill="#f5f6fa" stroke={woodD} strokeWidth="3" />
      <line x1="6" y1="50" x2="6" y2="30" stroke="#333" strokeWidth="2" />
    </g>
  ),
  chest: (
    <g>
      {/* the lid, lifted right up */}
      <path d="M12 50 L16 12 Q50 2 84 12 L88 50 Z" fill="#3d2616" stroke={woodD} strokeWidth="3" />
      <path d="M16 12 Q50 2 84 12" stroke="#c99a1a" strokeWidth="4" fill="none" />
      {/* gold heaped inside */}
      {[22, 32, 42, 52, 62, 72, 80, 28, 46, 58, 68].map((x, i) => (
        <ellipse key={i} cx={x} cy={i > 6 ? 46 : 51} rx="6" ry="3.5" fill="#ffd23f" stroke="#b8860b" strokeWidth="1" />
      ))}
      <Sparkle x={38} y={40} />
      <Sparkle x={70} y={38} r={3} />
      <rect x="10" y="52" width="80" height="44" fill={wood} stroke={woodD} strokeWidth="3" />
      <rect x="10" y="52" width="80" height="5" fill="#c99a1a" />
      <rect x="44" y="57" width="12" height="12" rx="2" fill="#c99a1a" stroke="#7a5b0a" />
    </g>
  ),
  computer: (
    <g>
      <rect x="12" y="20" width="76" height="52" rx="4" fill="#d1d5db" stroke="#6b7280" strokeWidth="3" />
      <rect x="18" y="26" width="64" height="40" fill="#052e16" />
      <circle cx="50" cy="40" r="8" fill="none" stroke="#4ade80" strokeWidth="2.5" />
      <path d="M45.5 40 L49 43.5 L55 36.5" stroke="#4ade80" strokeWidth="2.5" fill="none" />
      <text x="50" y="60" textAnchor="middle" fill="#4ade80" fontSize="8" fontWeight="bold" fontFamily="monospace">
        ACCESS GRANTED
      </text>
      <rect x="42" y="72" width="16" height="10" fill="#9ca3af" />
      <rect x="20" y="82" width="60" height="14" rx="3" fill="#d1d5db" stroke="#6b7280" strokeWidth="2" />
    </g>
  ),
  plant: (
    <g>
      <path d="M8 66 L48 66 L42 98 L14 98 Z" fill="#c2643b" />
      <ellipse cx="28" cy="67" rx="19" ry="3.5" fill="#3b2412" />
      <Key x={30} y={66} rot={-35} scale={0.8} />
      <Sparkle x={36} y={58} r={3} />
      {/* the plant, lifted out and laid on its side */}
      <g transform="rotate(62 76 90)">
        <ellipse cx="76" cy="92" rx="10" ry="7" fill="#5a3a1e" />
        <path d="M76 86 C70 66 58 64 56 54 C66 58 72 66 76 80 C78 62 84 52 94 48 C90 60 84 70 78 84 Z" fill="#3f9d48" />
      </g>
    </g>
  ),
  lamp: (
    <g>
      <path d="M50 34 L-14 98 L114 98 Z" fill="#fff6c0" opacity="0.32" />
      <path d="M30 6 L70 6 L80 34 L20 34 Z" fill="#fff3b0" stroke="#e0b420" strokeWidth="2" />
      <ellipse cx="50" cy="34" rx="30" ry="3" fill="#fffbe6" />
      <rect x="47" y="34" width="6" height="58" fill="#555" />
      <ellipse cx="50" cy="94" rx="18" ry="4" fill="#555" />
    </g>
  ),
  piano: (
    <g>
      {/* the top lid, propped up */}
      <path d="M8 22 L92 22 L84 0 L16 4 Z" fill="#374151" stroke="#111" strokeWidth="1.5" />
      <line x1="76" y1="22" x2="80" y2="4" stroke="#9ca3af" strokeWidth="2" />
      <rect x="4" y="22" width="92" height="50" rx="3" fill="#1f2937" />
      <rect x="10" y="24" width="80" height="6" fill="#000" />
      {/* sheet music on the stand */}
      <rect x="36" y="32" width="28" height="18" fill="#f5f6fa" />
      {[36, 40, 44].map((y) => (
        <line key={y} x1="39" y1={y} x2="61" y2={y} stroke="#9ca3af" strokeWidth="0.8" />
      ))}
      <circle cx="45" cy="40" r="1.6" fill="#111" />
      <circle cx="53" cy="36" r="1.6" fill="#111" />
      <rect x="8" y="52" width="84" height="14" fill="#f5f6fa" />
      {Array.from({ length: 13 }, (_, i) => (
        <line key={i} x1={8 + i * 6.5} y1="52" x2={8 + i * 6.5} y2="66" stroke="#9ca3af" />
      ))}
      {Array.from({ length: 12 }, (_, i) => (i % 7 === 2 || i % 7 === 6 ? null : <rect key={i} x={12 + i * 6.5} y="52" width="3.5" height="8" fill="#111" />))}
      <rect x="10" y="72" width="6" height="26" fill="#1f2937" />
      <rect x="84" y="72" width="6" height="26" fill="#1f2937" />
    </g>
  ),
  fridge: (
    <g>
      <rect x="16" y="2" width="68" height="96" rx="8" fill="#f8fafc" stroke={metal} strokeWidth="3" />
      <rect x="20" y="6" width="60" height="88" rx="5" fill="#fffbe6" />
      {[30, 56, 76].map((y) => (
        <rect key={y} x="20" y={y} width="60" height="2.5" fill="#cbd5e1" />
      ))}
      <rect x="26" y="16" width="8" height="14" rx="2" fill="#2e86de" />
      <rect x="38" y="20" width="14" height="10" fill="#ffd23f" />
      <circle cx="64" cy="50" r="5" fill="#e4572e" />
      <circle cx="54" cy="51" r="4" fill="#29bf12" />
      <Envelope x={48} y={69} w={18} />
      <rect x="28" y="80" width="40" height="12" rx="2" fill="#e2e8f0" />
      {/* the doors, swung open to the left */}
      <path d="M16 3 L0 9 L0 33 L16 36 Z" fill="#e5e7eb" stroke={metal} strokeWidth="2" />
      <path d="M16 37 L0 41 L0 92 L16 97 Z" fill="#e5e7eb" stroke={metal} strokeWidth="2" />
    </g>
  ),
  tv: (
    <g>
      <rect x="4" y="14" width="92" height="58" rx="4" fill="#111827" stroke="#374151" strokeWidth="3" />
      <rect x="10" y="20" width="80" height="46" fill="#0c4a6e" />
      <rect x="10" y="20" width="80" height="46" fill="url(#esc-tvglow)" />
      <defs>
        <radialGradient id="esc-tvglow" cx="50%" cy="50%" r="60%">
          <stop offset="0" stopColor="#7dd3fc" stopOpacity="0.7" />
          <stop offset="1" stopColor="#0c4a6e" stopOpacity="0" />
        </radialGradient>
      </defs>
      <text x="50" y="40" textAnchor="middle" fill="#f0f9ff" fontSize="9" fontWeight="bold" fontFamily="monospace">
        SIGNAL
      </text>
      <text x="50" y="52" textAnchor="middle" fill="#f0f9ff" fontSize="9" fontWeight="bold" fontFamily="monospace">
        FOUND ✓
      </text>
      <circle cx="86" cy="62" r="1.8" fill="#4ade80" />
    </g>
  ),
  mirror: (
    <g>
      <ellipse cx="50" cy="50" rx="34" ry="46" fill="#c99a1a" />
      <ellipse cx="50" cy="50" rx="27" ry="39" fill="#2b1d12" />
      <rect x="26" y="52" width="48" height="3" fill="#5c3b22" />
      <rect x="34" y="36" width="7" height="16" rx="2" fill="#17bebb" />
      <Key x={58} y={49} rot={-10} scale={0.8} />
      <Sparkle x={62} y={38} r={3} />
      {/* the mirror door, swung open on its left hinge */}
      <ellipse cx="10" cy="50" rx="9" ry="44" fill="#cfe8f3" stroke="#c99a1a" strokeWidth="4" />
    </g>
  ),
  vase: (
    <g>
      {/* pieces of the vase */}
      <path d="M14 98 L22 84 L30 92 L26 98 Z" fill="#2e86de" stroke="#1b4f8a" />
      <path d="M66 98 L70 86 L84 90 L80 98 Z" fill="#2e86de" stroke="#1b4f8a" />
      <path d="M36 98 L40 90 L48 96 Z" fill="#2e86de" stroke="#1b4f8a" />
      <path d="M56 97 L62 92 L64 98 Z" fill="#2e86de" stroke="#1b4f8a" />
      <path d="M74 80 Q80 76 86 80" stroke="#ffd23f" strokeWidth="3" fill="none" />
      {/* flowers on the floor */}
      <path d="M8 94 C20 90 30 92 40 88" stroke="#3f9d48" strokeWidth="3" fill="none" />
      <circle cx="8" cy="94" r="5" fill="#e46aa6" />
      <path d="M92 96 C84 92 76 94 68 92" stroke="#3f9d48" strokeWidth="3" fill="none" />
      <circle cx="92" cy="96" r="5" fill="#ffd23f" />
      <Key x={52} y={90} rot={-12} />
      <Sparkle x={60} y={80} />
    </g>
  ),
  phone: (
    <g>
      <rect x="20" y="56" width="60" height="40" rx="8" fill="#b8322d" />
      <circle cx="50" cy="76" r="12" fill="#f5f6fa" stroke="#7a1f1b" strokeWidth="2" />
      {/* empty cradle */}
      <rect x="24" y="50" width="8" height="8" rx="2" fill="#7a1f1b" />
      <rect x="68" y="50" width="8" height="8" rx="2" fill="#7a1f1b" />
      {/* the handset, off the hook */}
      <path d="M80 70 C92 64 84 52 94 46 C102 40 96 30 104 26" stroke="#111" strokeWidth="1.6" fill="none" strokeDasharray="2.5 1.5" />
      <g transform="rotate(-38 84 24)">
        <path d="M60 30 Q84 18 108 30 L104 38 Q84 28 64 38 Z" fill="#b8322d" stroke="#7a1f1b" strokeWidth="2" />
      </g>
    </g>
  ),
  crate: (
    <g>
      {/* straw poking out of the top */}
      {[16, 24, 32, 40, 48, 56, 64, 72, 80].map((x, i) => (
        <path key={x} d={`M${x} 32 L${x + (i % 2 ? 5 : -4)} ${18 + (i % 3) * 4}`} stroke="#c9a23c" strokeWidth="3" strokeLinecap="round" />
      ))}
      <rect x="10" y="30" width="80" height="68" fill="#c79c5e" stroke={woodD} strokeWidth="3" />
      <rect x="10" y="30" width="80" height="6" fill="#3d2616" />
      <text x="50" y="70" textAnchor="middle" fontSize="12" fontWeight="bold" fill="#5c3b22" fontFamily="monospace">
        FRAGILE
      </text>
      {/* the lid, pried off and leant against the side */}
      <g transform="rotate(14 96 98)">
        <rect x="86" y="26" width="14" height="72" fill="#d9b277" stroke={woodD} strokeWidth="2" />
        <circle cx="93" cy="32" r="1.5" fill="#555" />
        <circle cx="93" cy="92" r="1.5" fill="#555" />
      </g>
    </g>
  ),
  radio: (
    <g>
      <rect x="10" y="40" width="80" height="56" rx="10" fill="#c79c5e" stroke={woodD} strokeWidth="3" />
      <circle cx="34" cy="68" r="16" fill="#ffd27a" stroke={woodD} strokeWidth="2" />
      <circle cx="34" cy="68" r="16" fill="#fff3b0" opacity="0.6" />
      <line x1="34" y1="68" x2="42" y2="58" stroke="#c0392b" strokeWidth="2" />
      {[60, 66, 72, 78].map((y) => (
        <line key={y} x1="56" y1={y} x2="80" y2={y} stroke={woodD} strokeWidth="2" />
      ))}
      <line x1="70" y1="40" x2="86" y2="10" stroke="#555" strokeWidth="2" />
      {/* music coming out */}
      {[6, 12, 18].map((r) => (
        <path key={r} d={`M${92 + r * 0.2} ${60 - r} Q${98 + r} 68 ${92 + r * 0.2} ${76 + r}`} stroke="#d98e04" strokeWidth="2.5" fill="none" strokeLinecap="round" opacity={1 - r / 30} />
      ))}
      <text x="4" y="34" fontSize="16" fontWeight="bold" fill="#d98e04">
        ♪
      </text>
      <text x="38" y="30" fontSize="13" fontWeight="bold" fill="#d98e04">
        ♫
      </text>
    </g>
  ),
  globe: (
    <g>
      <rect x="44" y="76" width="12" height="16" fill={woodD} />
      <ellipse cx="50" cy="94" rx="20" ry="4" fill={woodD} />
      <path d="M50 76 A32 32 0 0 1 22 30" stroke="#c99a1a" strokeWidth="3" fill="none" />
      {/* lower half with the hidden bar */}
      <path d="M22 44 A28 28 0 0 0 78 44 Z" fill="#2e86de" />
      <path d="M54 52 C62 50 70 56 64 64 C58 66 52 58 54 52 Z" fill="#3f9d48" />
      <rect x="34" y="30" width="6" height="15" rx="2" fill="#7a3b1e" />
      <rect x="44" y="26" width="6" height="19" rx="2" fill="#2f6b3a" />
      <rect x="55" y="32" width="9" height="13" rx="2" fill="#f5f6fa" opacity="0.85" />
      <ellipse cx="50" cy="44" rx="28" ry="6" fill="#3d2616" opacity="0.65" />
      {/* top half, flipped up and back */}
      <g transform="rotate(-38 22 44)">
        <path d="M22 44 A28 28 0 0 1 78 44 Z" fill="#2e86de" stroke="#1b4f8a" />
        <path d="M34 30 C44 26 48 40 40 44 L30 44 C28 38 30 32 34 30 Z" fill="#3f9d48" />
      </g>
    </g>
  ),
  cabinet: (
    <g>
      <rect x="18" y="6" width="64" height="92" rx="3" fill="#9ca3af" stroke="#4b5563" strokeWidth="3" />
      {[10, 70].map((y) => (
        <g key={y}>
          <rect x="24" y={y + 2} width="52" height="24" rx="2" fill="#b8c0c9" stroke="#4b5563" />
          <rect x="42" y={y + 10} width="16" height="4" rx="2" fill="#4b5563" />
        </g>
      ))}
      <rect x="24" y="42" width="52" height="24" fill="#374151" />
      {/* the middle drawer, rolled out with folders standing up */}
      {['#ffd23f', '#e4572e', '#2e86de', '#29bf12'].map((c, i) => (
        <rect key={c} x={18 + i * 12} y={40 + (i % 2) * 3} width="14" height="16" fill={c} stroke="#00000040" />
      ))}
      <path d="M14 52 L74 52 L80 46 L20 46 Z" fill="#6b7280" />
      <rect x="14" y="52" width="60" height="22" rx="2" fill="#b8c0c9" stroke="#4b5563" strokeWidth="2" />
      <rect x="36" y="60" width="16" height="4" rx="2" fill="#4b5563" />
    </g>
  ),
  espresso: (
    <g>
      <rect x="14" y="16" width="72" height="80" rx="6" fill="#c0c6cc" stroke="#6b7280" strokeWidth="3" />
      <rect x="20" y="8" width="60" height="12" rx="3" fill="#374151" />
      <circle cx="68" cy="36" r="9" fill="#f5f6fa" stroke="#374151" strokeWidth="2" />
      <line x1="68" y1="36" x2="72" y2="28" stroke="#e4572e" strokeWidth="2" />
      <circle cx="24" cy="26" r="2.5" fill="#4ade80" />
      <rect x="28" y="48" width="30" height="8" rx="3" fill="#1f2937" />
      <path d="M40 56 L40 70 M46 56 L46 70" stroke="#5a3214" strokeWidth="2" />
      <rect x="34" y="70" width="18" height="16" rx="3" fill="#f5f6fa" stroke="#6b7280" />
      <ellipse cx="43" cy="72" rx="8" ry="2" fill="#5a3214" />
      {/* steam off the cup */}
      {[38, 48].map((x) => (
        <path key={x} d={`M${x} 68 C${x - 5} 62 ${x + 5} 58 ${x} 52`} stroke="#ffffff" strokeWidth="2.5" fill="none" strokeLinecap="round" opacity="0.9" />
      ))}
    </g>
  ),
};

/** Wall / floor colours for each room style. */
export const ROOM_STYLES: Record<RoomStyle, { label: string; wall: string; wall2: string; floor: string; floor2: string; trim: string }> = {
  lobby: { label: 'Lobby', wall: '#e9dcc4', wall2: '#d8c7a7', floor: '#9b6b43', floor2: '#86593a', trim: '#6e4a2c' },
  office: { label: 'Office', wall: '#cfd8dc', wall2: '#b0bec5', floor: '#78909c', floor2: '#6b808b', trim: '#455a64' },
  library: { label: 'Library', wall: '#5d3a3a', wall2: '#4a2c2c', floor: '#6d4c41', floor2: '#5d4037', trim: '#c99a1a' },
  lab: { label: 'Laboratory', wall: '#e0f2f1', wall2: '#b2dfdb', floor: '#eceff1', floor2: '#cfd8dc', trim: '#26a69a' },
  basement: { label: 'Basement', wall: '#6b6b6b', wall2: '#585858', floor: '#4a4a4a', floor2: '#3d3d3d', trim: '#2e2e2e' },
  attic: { label: 'Attic', wall: '#a1887f', wall2: '#8d6e63', floor: '#bcaaa4', floor2: '#a1887f', trim: '#5d4037' },
  kitchen: { label: 'Kitchen', wall: '#fff3e0', wall2: '#ffe0b2', floor: '#f5f5f5', floor2: '#e0e0e0', trim: '#ef6c00' },
  vault: { label: 'Vault', wall: '#37474f', wall2: '#263238', floor: '#546e7a', floor2: '#455a64', trim: '#c99a1a' },
};
