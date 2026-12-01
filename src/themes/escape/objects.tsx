import type { ReactElement } from 'react';
import type { ObjectKind, RoomStyle } from '../types';

/**
 * The escape room's furniture. Each object is drawn in a 100 × 100 box and
 * anchored at its bottom centre, so (x, y) in a placement is where it stands.
 * `wall: true` objects hang on the wall (their default spot is higher up).
 */
export const OBJECTS: { id: ObjectKind; label: string; wall?: boolean; w: number }[] = [
  { id: 'safe', label: 'The safe', w: 13 },
  { id: 'painting', label: 'A painting', wall: true, w: 15 },
  { id: 'bookshelf', label: 'The bookshelf', w: 17 },
  { id: 'desk', label: 'The desk', w: 19 },
  { id: 'clock', label: 'The clock', wall: true, w: 9 },
  { id: 'chest', label: 'An old chest', w: 14 },
  { id: 'computer', label: 'The computer', w: 13 },
  { id: 'plant', label: 'A potted plant', w: 10 },
  { id: 'lamp', label: 'A floor lamp', w: 8 },
  { id: 'piano', label: 'The piano', w: 20 },
  { id: 'fridge', label: 'The fridge', w: 12 },
  { id: 'tv', label: 'The TV', wall: true, w: 16 },
  { id: 'mirror', label: 'A mirror', wall: true, w: 10 },
  { id: 'vase', label: 'A vase', w: 7 },
  { id: 'phone', label: 'The phone', w: 9 },
  { id: 'crate', label: 'A crate', w: 12 },
  { id: 'radio', label: 'The radio', w: 10 },
  { id: 'globe', label: 'The globe', w: 10 },
  { id: 'cabinet', label: 'The filing cabinet', w: 11 },
  { id: 'espresso', label: 'The espresso machine', w: 11 },
];

export const objectInfo = (id: ObjectKind | undefined) => OBJECTS.find((o) => o.id === id) ?? OBJECTS[0];

export function ObjectArt({ kind, size = '100%' }: { kind: ObjectKind; size?: number | string }) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} style={{ overflow: 'visible' }} aria-hidden>
      {!objectInfo(kind).wall && <ellipse cx="50" cy="98" rx="40" ry="4" fill="#0004" />}
      {ART[kind] ?? ART.crate}
    </svg>
  );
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
