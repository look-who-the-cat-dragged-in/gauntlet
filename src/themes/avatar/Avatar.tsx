import { memo, useId, type CSSProperties } from 'react';
import { normalizeLook, type AvatarLook } from './look';

/**
 * Renders an AvatarLook as a little SVG person (viewBox 100 × 130).
 *
 * Layers, back to front: back hair → body/outfit → neck → head → face →
 * facial hair → front hair → accessory. A `photo` URL replaces the drawn
 * face with a round crop of the photo (hair and accessories still apply on
 * top, so a photo-faced resident still wears their crown).
 *
 * `pose` drives small CSS-free variations used by the games:
 *   'idle'   — standing
 *   'wave'   — one arm up (greeting)
 *   'scratch'— one hand to the head (the itchy one in the lineup game)
 *   'sit'    — knees bent (seat finder)
 */
export type Pose = 'idle' | 'wave' | 'scratch' | 'sit';

export interface AvatarProps {
  look?: Partial<AvatarLook> | null;
  photo?: string | null;
  size?: number;
  pose?: Pose;
  /** Show only the head and shoulders (for chips and lists). */
  bust?: boolean;
  className?: string;
  style?: CSSProperties;
  title?: string;
}

const shade = (hex: string, amt: number) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex ?? '');
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v + amt * 255)));
  const r = c((n >> 16) & 255);
  const g = c((n >> 8) & 255);
  const b = c(n & 255);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
};

function headPath(shape: AvatarLook['head']): string {
  switch (shape) {
    case 'oval':
      return 'M50 14 C70 14 78 30 78 48 C78 68 66 80 50 80 C34 80 22 68 22 48 C22 30 30 14 50 14 Z';
    case 'square':
      return 'M28 18 Q50 12 72 18 Q80 22 80 40 L80 58 Q80 78 50 80 Q20 78 20 58 L20 40 Q20 22 28 18 Z';
    case 'heart':
      return 'M50 16 C72 14 82 30 80 46 C78 64 64 80 50 82 C36 80 22 64 20 46 C18 30 28 14 50 16 Z';
    default:
      return 'M50 16 C70 16 82 30 82 48 C82 66 68 80 50 80 C32 80 18 66 18 48 C18 30 30 16 50 16 Z';
  }
}

function BackHair({ l }: { l: AvatarLook }) {
  const c = l.hairColor;
  switch (l.hair) {
    case 'long':
      return <path d="M18 44 C16 24 30 10 50 10 C70 10 84 24 82 44 L86 98 Q50 106 14 98 Z" fill={c} />;
    case 'bob':
      return <path d="M17 46 C15 24 30 10 50 10 C70 10 85 24 83 46 L84 74 Q50 82 16 74 Z" fill={c} />;
    case 'ponytail':
      return <path d="M74 30 C92 34 94 62 84 88 C80 70 80 50 72 40 Z" fill={c} />;
    case 'pigtails':
      return (
        <>
          <path d="M20 40 C4 44 2 70 10 84 C14 70 18 58 24 50 Z" fill={c} />
          <path d="M80 40 C96 44 98 70 90 84 C86 70 82 58 76 50 Z" fill={c} />
        </>
      );
    case 'curly':
      return <path d="M14 50 C6 30 22 6 50 8 C78 6 94 30 86 50 C92 62 84 70 78 64 L22 64 C16 70 8 62 14 50 Z" fill={c} />;
    default:
      return null;
  }
}

function FrontHair({ l }: { l: AvatarLook }) {
  const c = l.hairColor;
  const d = shade(c, -0.12);
  switch (l.hair) {
    case 'short':
      return <path d="M19 44 C18 22 34 12 52 12 C70 12 84 24 81 44 C74 32 60 26 46 28 C34 29 26 34 19 44 Z" fill={c} />;
    case 'spiky':
      return (
        <path
          d="M18 46 L20 26 L28 32 L30 14 L40 26 L46 8 L54 24 L62 10 L66 28 L76 18 L76 34 L84 32 L82 46 C72 34 58 30 48 31 C36 32 26 38 18 46 Z"
          fill={c}
        />
      );
    case 'long':
    case 'bob':
      return <path d="M18 48 C16 24 32 12 50 12 C70 12 84 24 82 48 C76 34 66 26 50 26 C40 30 34 40 30 50 C28 40 24 42 18 48 Z" fill={c} />;
    case 'bun':
      return (
        <>
          <circle cx="50" cy="9" r="10" fill={c} />
          <path d="M19 44 C18 22 34 14 50 14 C68 14 84 24 81 44 C72 30 60 26 50 26 C40 26 28 32 19 44 Z" fill={c} />
        </>
      );
    case 'ponytail':
      return <path d="M19 44 C18 22 34 12 50 12 C70 12 84 24 81 42 C72 30 58 26 46 27 C34 28 26 34 19 44 Z" fill={c} />;
    case 'curly':
      return (
        <g fill={c}>
          {[22, 32, 42, 52, 62, 72, 80].map((x, i) => (
            <circle key={i} cx={x} cy={i % 2 ? 22 : 18} r="9" />
          ))}
          <circle cx="18" cy="34" r="8" />
          <circle cx="82" cy="34" r="8" />
        </g>
      );
    case 'mohawk':
      return <path d="M42 30 C40 16 44 4 50 2 C56 4 60 16 58 30 C54 26 46 26 42 30 Z" fill={c} />;
    case 'swoop':
      return <path d="M18 44 C14 20 36 8 58 12 C76 14 86 26 82 40 C70 28 50 24 30 40 C26 42 22 44 18 44 Z" fill={c} stroke={d} strokeWidth="1" />;
    case 'buzz':
      return <path d="M20 42 C20 24 34 15 50 15 C66 15 80 24 80 42 C70 32 30 32 20 42 Z" fill={c} opacity="0.75" />;
    case 'pigtails':
      return <path d="M19 44 C18 22 34 12 50 12 C70 12 84 24 81 44 C74 30 62 26 50 30 C38 26 26 30 19 44 Z" fill={c} />;
    default:
      return null; // bald
  }
}

function Eyes({ l }: { l: AvatarLook }) {
  const c = l.eyeColor;
  const L = 38;
  const R = 62;
  const y = 50;
  switch (l.eyes) {
    case 'happy':
      return (
        <g stroke={c} strokeWidth="3" fill="none" strokeLinecap="round">
          <path d={`M${L - 5} ${y + 1} Q${L} ${y - 5} ${L + 5} ${y + 1}`} />
          <path d={`M${R - 5} ${y + 1} Q${R} ${y - 5} ${R + 5} ${y + 1}`} />
        </g>
      );
    case 'sleepy':
      return (
        <g stroke={c} strokeWidth="3" strokeLinecap="round">
          <line x1={L - 5} y1={y} x2={L + 5} y2={y} />
          <line x1={R - 5} y1={y} x2={R + 5} y2={y} />
        </g>
      );
    case 'wide':
      return (
        <g>
          <circle cx={L} cy={y} r="6.5" fill="#fff" stroke="#0002" />
          <circle cx={R} cy={y} r="6.5" fill="#fff" stroke="#0002" />
          <circle cx={L} cy={y} r="3.4" fill={c} />
          <circle cx={R} cy={y} r="3.4" fill={c} />
          <circle cx={L + 1.3} cy={y - 1.3} r="1" fill="#fff" />
          <circle cx={R + 1.3} cy={y - 1.3} r="1" fill="#fff" />
        </g>
      );
    case 'wink':
      return (
        <g>
          <circle cx={L} cy={y} r="3.4" fill={c} />
          <path d={`M${R - 5} ${y} Q${R} ${y + 4} ${R + 5} ${y}`} stroke={c} strokeWidth="3" fill="none" strokeLinecap="round" />
        </g>
      );
    case 'shades':
      return (
        <g>
          <rect x={L - 9} y={y - 6} width="18" height="11" rx="4" fill="#111" />
          <rect x={R - 9} y={y - 6} width="18" height="11" rx="4" fill="#111" />
          <line x1={L + 9} y1={y - 2} x2={R - 9} y2={y - 2} stroke="#111" strokeWidth="2.5" />
          <line x1={L - 6} y1={y - 3} x2={L - 1} y2={y - 3} stroke="#fff6" strokeWidth="1.5" />
        </g>
      );
    case 'lashes':
      return (
        <g>
          <circle cx={L} cy={y} r="3.6" fill={c} />
          <circle cx={R} cy={y} r="3.6" fill={c} />
          <g stroke="#1b1b1b" strokeWidth="1.6" strokeLinecap="round">
            <line x1={L - 4} y1={y - 3} x2={L - 7} y2={y - 6} />
            <line x1={L + 4} y1={y - 3} x2={L + 7} y2={y - 6} />
            <line x1={R - 4} y1={y - 3} x2={R - 7} y2={y - 6} />
            <line x1={R + 4} y1={y - 3} x2={R + 7} y2={y - 6} />
          </g>
        </g>
      );
    default:
      return (
        <g fill={c}>
          <circle cx={L} cy={y} r="3.4" />
          <circle cx={R} cy={y} r="3.4" />
        </g>
      );
  }
}

function Brows({ l }: { l: AvatarLook }) {
  const c = shade(l.hairColor, -0.1);
  const p = { stroke: c, strokeWidth: l.brows === 'bushy' ? 4.5 : 2.6, strokeLinecap: 'round' as const, fill: 'none' };
  switch (l.brows) {
    case 'flat':
    case 'bushy':
      return (
        <g {...p}>
          <line x1="32" y1="41" x2="44" y2="41" />
          <line x1="56" y1="41" x2="68" y2="41" />
        </g>
      );
    case 'arched':
      return (
        <g {...p}>
          <path d="M32 42 Q38 36 44 41" />
          <path d="M56 41 Q62 36 68 42" />
        </g>
      );
    case 'angry':
      return (
        <g {...p}>
          <line x1="32" y1="38" x2="44" y2="43" />
          <line x1="56" y1="43" x2="68" y2="38" />
        </g>
      );
    case 'worried':
      return (
        <g {...p}>
          <line x1="32" y1="43" x2="44" y2="38" />
          <line x1="56" y1="38" x2="68" y2="43" />
        </g>
      );
    default:
      return null;
  }
}

function Mouth({ l }: { l: AvatarLook }) {
  const s = { stroke: '#5a2b20', strokeWidth: 2.6, strokeLinecap: 'round' as const, fill: 'none' };
  switch (l.mouth) {
    case 'grin':
      return <path d="M40 62 Q50 72 60 62 Z" fill="#7a2e22" stroke="#5a2b20" strokeWidth="2" strokeLinejoin="round" />;
    case 'teeth':
      return (
        <g>
          <path d="M39 61 Q50 73 61 61 Z" fill="#7a2e22" stroke="#5a2b20" strokeWidth="2" strokeLinejoin="round" />
          <path d="M41 62 L59 62 L57 65 L43 65 Z" fill="#fff" />
        </g>
      );
    case 'flat':
      return <line x1="43" y1="64" x2="57" y2="64" {...s} />;
    case 'open':
      return <ellipse cx="50" cy="65" rx="6" ry="5" fill="#7a2e22" />;
    case 'o':
      return <circle cx="50" cy="65" r="3.4" fill="#7a2e22" />;
    case 'smirk':
      return <path d="M43 64 Q52 66 58 60" {...s} />;
    default:
      return <path d="M42 62 Q50 69 58 62" {...s} />;
  }
}

function FacialHair({ l }: { l: AvatarLook }) {
  const c = shade(l.hairColor, -0.05);
  switch (l.facialHair) {
    case 'mustache':
      return <path d="M38 60 Q44 54 50 58 Q56 54 62 60 Q56 61 50 60 Q44 61 38 60 Z" fill={c} />;
    case 'handlebar':
      return <path d="M34 56 Q36 62 42 60 Q46 56 50 58 Q54 56 58 60 Q64 62 66 56 Q66 64 58 63 Q54 61 50 61 Q46 61 42 63 Q34 64 34 56 Z" fill={c} />;
    case 'beard':
      return <path d="M22 54 C24 72 36 84 50 84 C64 84 76 72 78 54 C72 64 64 70 50 70 C36 70 28 64 22 54 Z M40 61 Q50 56 60 61 Q50 64 40 61 Z" fill={c} />;
    case 'stubble':
      return <path d="M26 58 C30 74 40 80 50 80 C60 80 70 74 74 58 C66 70 34 70 26 58 Z" fill={c} opacity="0.35" />;
    case 'goatee':
      return <path d="M44 68 Q50 80 56 68 Q50 72 44 68 Z" fill={c} />;
    default:
      return null;
  }
}

function Accessory({ l }: { l: AvatarLook }) {
  const c = l.accessoryColor;
  switch (l.accessory) {
    case 'glasses':
      return (
        <g stroke="#222" strokeWidth="2" fill="#ffffff30">
          <rect x="29" y="44" width="18" height="12" rx="3" />
          <rect x="53" y="44" width="18" height="12" rx="3" />
          <line x1="47" y1="49" x2="53" y2="49" />
        </g>
      );
    case 'round-glasses':
      return (
        <g stroke={c} strokeWidth="2" fill="#ffffff25">
          <circle cx="38" cy="50" r="8" />
          <circle cx="62" cy="50" r="8" />
          <line x1="46" y1="50" x2="54" y2="50" />
        </g>
      );
    case 'cap':
      return (
        <g>
          <path d="M20 36 C20 18 34 10 50 10 C66 10 80 18 80 36 Z" fill={c} />
          <path d="M50 34 L92 36 Q90 42 78 40 L50 38 Z" fill={shade(c, -0.15)} />
        </g>
      );
    case 'beanie':
      return (
        <g>
          <path d="M18 38 C18 16 34 6 50 6 C66 6 82 16 82 38 Z" fill={c} />
          <rect x="16" y="32" width="68" height="9" rx="4" fill={shade(c, -0.15)} />
          <circle cx="50" cy="5" r="5" fill={shade(c, 0.2)} />
        </g>
      );
    case 'crown':
      return <path d="M30 22 L34 6 L42 16 L50 2 L58 16 L66 6 L70 22 Z" fill="#f5c542" stroke="#c99a1a" strokeWidth="1.5" />;
    case 'headband':
      return <path d="M19 36 C30 24 70 24 81 36 L81 41 C70 30 30 30 19 41 Z" fill={c} />;
    case 'bow':
      return (
        <g transform="translate(68 18) rotate(20)">
          <path d="M0 0 L-12 -8 L-12 8 Z M0 0 L12 -8 L12 8 Z" fill={c} />
          <circle r="3" fill={shade(c, -0.2)} />
        </g>
      );
    case 'earrings':
      return (
        <g fill={c}>
          <circle cx="19" cy="60" r="3" />
          <circle cx="81" cy="60" r="3" />
        </g>
      );
    case 'tophat':
      return (
        <g>
          <rect x="32" y="-6" width="36" height="26" rx="3" fill="#1d1d1d" />
          <rect x="22" y="18" width="56" height="6" rx="3" fill="#1d1d1d" />
          <rect x="32" y="12" width="36" height="5" fill={c} />
        </g>
      );
    case 'flower':
      return (
        <g transform="translate(26 22)">
          {[0, 72, 144, 216, 288].map((a) => (
            <circle key={a} cx={Math.cos((a * Math.PI) / 180) * 5} cy={Math.sin((a * Math.PI) / 180) * 5} r="4" fill={c} />
          ))}
          <circle r="3" fill="#ffd23f" />
        </g>
      );
    case 'headphones':
      return (
        <g>
          <path d="M18 50 C16 22 32 10 50 10 C68 10 84 22 82 50" stroke="#222" strokeWidth="4" fill="none" />
          <rect x="11" y="44" width="11" height="18" rx="5" fill={c} />
          <rect x="78" y="44" width="11" height="18" rx="5" fill={c} />
        </g>
      );
    default:
      return null;
  }
}

function Body({ l, pose }: { l: AvatarLook; pose: Pose }) {
  const c = l.shirt;
  const t = l.trim;
  const dark = shade(c, -0.15);
  const skin = l.skin;
  const sit = pose === 'sit';
  // Arms: left arm changes for wave / scratch.
  const leftArm =
    pose === 'wave' ? (
      <path d="M26 92 Q14 78 12 62" stroke={c} strokeWidth="9" strokeLinecap="round" fill="none" />
    ) : pose === 'scratch' ? (
      <path d="M26 92 Q12 80 22 62" stroke={c} strokeWidth="9" strokeLinecap="round" fill="none" />
    ) : (
      <path d="M27 90 Q20 104 22 114" stroke={c} strokeWidth="9" strokeLinecap="round" fill="none" />
    );
  const leftHand = pose === 'wave' ? <circle cx="12" cy="60" r="5" fill={skin} /> : pose === 'scratch' ? <circle cx="23" cy="60" r="5" fill={skin} /> : <circle cx="22" cy="116" r="5" fill={skin} />;
  return (
    <g>
      {/* legs */}
      {sit ? (
        <g fill={l.outfit === 'dress' ? skin : shade(t, -0.25)}>
          <rect x="36" y="112" width="26" height="9" rx="4" />
          <rect x="38" y="112" width="9" height="16" rx="4" transform="translate(16 6)" />
          <rect x="54" y="112" width="9" height="16" rx="4" transform="translate(10 6)" />
        </g>
      ) : (
        <g fill={l.outfit === 'dress' ? skin : shade(t, -0.25)}>
          <rect x="38" y="110" width="9" height="18" rx="4" />
          <rect x="53" y="110" width="9" height="18" rx="4" />
        </g>
      )}
      {/* torso */}
      {l.outfit === 'dress' ? (
        <path d="M34 82 Q50 76 66 82 L76 118 Q50 124 24 118 Z" fill={c} />
      ) : l.outfit === 'cape' ? (
        <>
          <path d="M28 82 Q50 74 72 82 L84 124 Q50 116 16 124 Z" fill={t} />
          <rect x="31" y="80" width="38" height="34" rx="12" fill={c} />
        </>
      ) : (
        <rect x="30" y="80" width="40" height="36" rx="13" fill={c} />
      )}
      {l.outfit === 'hoodie' && (
        <g>
          <path d="M34 80 Q50 92 66 80" stroke={dark} strokeWidth="5" fill="none" />
          <line x1="44" y1="86" x2="44" y2="98" stroke={t} strokeWidth="2" />
          <line x1="56" y1="86" x2="56" y2="98" stroke={t} strokeWidth="2" />
          <rect x="40" y="100" width="20" height="9" rx="3" fill={dark} />
        </g>
      )}
      {l.outfit === 'suit' && (
        <g>
          <path d="M42 80 L50 100 L58 80 Z" fill="#fff" />
          <path d="M48 84 L50 100 L52 84 L50 82 Z" fill={t} />
          <path d="M36 82 L50 104 L36 112 Z M64 82 L50 104 L64 112 Z" fill={dark} />
        </g>
      )}
      {l.outfit === 'overalls' && (
        <g>
          <rect x="34" y="94" width="32" height="22" rx="6" fill={t} />
          <line x1="38" y1="82" x2="38" y2="96" stroke={t} strokeWidth="4" />
          <line x1="62" y1="82" x2="62" y2="96" stroke={t} strokeWidth="4" />
          <circle cx="38" cy="96" r="2" fill="#ffd23f" />
          <circle cx="62" cy="96" r="2" fill="#ffd23f" />
        </g>
      )}
      {l.outfit === 'tank' && <path d="M38 80 L38 88 M62 80 L62 88" stroke={skin} strokeWidth="6" />}
      {l.outfit === 'sweater' && (
        <g stroke={t} strokeWidth="2.5" fill="none">
          <path d="M32 96 L40 100 L48 96 L56 100 L64 96 L68 98" />
          <path d="M32 104 L40 108 L48 104 L56 108 L64 104 L68 106" />
        </g>
      )}
      {l.outfit === 'tee' && <path d="M42 80 Q50 86 58 80" stroke={dark} strokeWidth="2.5" fill="none" />}
      {/* arms */}
      {leftArm}
      {leftHand}
      <path d="M73 90 Q80 104 78 114" stroke={c} strokeWidth="9" strokeLinecap="round" fill="none" />
      <circle cx="78" cy="116" r="5" fill={skin} />
    </g>
  );
}

function AvatarImpl({ look, photo, size = 64, pose = 'idle', bust = false, className, style, title }: AvatarProps) {
  const l = normalizeLook(look);
  const uid = useId().replace(/:/g, '');
  const clip = `av-clip-${uid}`;
  const vb = bust ? '4 -4 92 96' : '0 -8 100 140';
  const h = bust ? size : (size * 140) / 100;
  const scaleY = bust ? 1 : l.height;
  return (
    <svg
      viewBox={vb}
      width={size}
      height={h}
      className={className}
      style={{ overflow: 'visible', ...style }}
      role="img"
      aria-label={title ?? 'Avatar'}
    >
      {title && <title>{title}</title>}
      <defs>
        <clipPath id={clip}>
          <path d={headPath(l.head)} />
        </clipPath>
      </defs>
      <g transform={scaleY !== 1 ? `translate(0 ${128 * (1 - scaleY)}) scale(1 ${scaleY})` : undefined}>
        <BackHair l={l} />
        {!bust && <Body l={l} pose={pose} />}
        {bust && <rect x="22" y="78" width="56" height="30" rx="14" fill={l.shirt} />}
        <rect x="44" y="72" width="12" height="12" fill={shade(l.skin, -0.08)} />
        <path d={headPath(l.head)} fill={l.skin} />
        {/* ears */}
        <ellipse cx="19" cy="52" rx="4" ry="6" fill={shade(l.skin, -0.05)} />
        <ellipse cx="81" cy="52" rx="4" ry="6" fill={shade(l.skin, -0.05)} />
        {photo ? (
          <image href={photo} x="16" y="14" width="68" height="68" preserveAspectRatio="xMidYMid slice" clipPath={`url(#${clip})`} />
        ) : (
          <>
            {l.blush && (
              <g fill="#ff7b7b" opacity="0.35">
                <ellipse cx="30" cy="60" rx="5" ry="3" />
                <ellipse cx="70" cy="60" rx="5" ry="3" />
              </g>
            )}
            <Eyes l={l} />
            <Brows l={l} />
            <Mouth l={l} />
            <FacialHair l={l} />
          </>
        )}
        <FrontHair l={l} />
        <Accessory l={l} />
        {!bust && pose === 'scratch' && (
          // little motion lines: the giveaway in the lineup game
          <g stroke="#e4572e" strokeWidth="1.5" strokeLinecap="round">
            <line x1="8" y1="52" x2="3" y2="50" />
            <line x1="9" y1="58" x2="3" y2="60" />
          </g>
        )}
      </g>
    </svg>
  );
}

/** A little person. Memoised: islands re-render often and looks rarely change. */
export const Avatar = memo(AvatarImpl);
