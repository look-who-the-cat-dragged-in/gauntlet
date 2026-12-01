import type { ReactElement } from 'react';
import type { BuildKind } from '../types';

/**
 * Little drawings of the things a solved challenge can build on the island.
 * Each is drawn in an 80 × 80 box, anchored at the bottom centre (so it sits
 * on the grass at its spot). Original art, kept intentionally chunky.
 */
export function BuildArt({ kind, size = '100%' }: { kind: BuildKind; size?: number | string }) {
  return (
    <svg viewBox="0 0 80 80" width={size} height={size} aria-hidden style={{ overflow: 'visible' }}>
      <ellipse cx="40" cy="77" rx="26" ry="4" fill="#0003" />
      {ART[kind] ?? ART.flag}
    </svg>
  );
}

const ART: Record<BuildKind, ReactElement> = {
  house: (
    <g>
      <rect x="16" y="38" width="48" height="38" fill="#ffe8c2" stroke="#8a5a37" strokeWidth="2" />
      <path d="M10 40 L40 14 L70 40 Z" fill="#e4572e" stroke="#9b2f14" strokeWidth="2" />
      <rect x="34" y="54" width="12" height="22" fill="#7a4b2a" />
      <rect x="21" y="46" width="10" height="10" fill="#9ad7ff" stroke="#8a5a37" />
      <rect x="50" y="46" width="10" height="10" fill="#9ad7ff" stroke="#8a5a37" />
    </g>
  ),
  tree: (
    <g>
      <rect x="35" y="44" width="10" height="34" rx="3" fill="#8a5a37" />
      <circle cx="40" cy="30" r="22" fill="#2e8b3e" />
      <circle cx="26" cy="40" r="14" fill="#3fa64f" />
      <circle cx="54" cy="40" r="14" fill="#3fa64f" />
      <circle cx="33" cy="26" r="3" fill="#e4572e" />
      <circle cx="49" cy="34" r="3" fill="#e4572e" />
    </g>
  ),
  fountain: (
    <g>
      <ellipse cx="40" cy="70" rx="30" ry="8" fill="#b8c4cc" stroke="#7d8b95" strokeWidth="2" />
      <ellipse cx="40" cy="68" rx="24" ry="5" fill="#59c3f0" />
      <rect x="36" y="38" width="8" height="30" fill="#b8c4cc" />
      <ellipse cx="40" cy="38" rx="14" ry="4" fill="#b8c4cc" stroke="#7d8b95" />
      <path d="M40 34 C34 20 26 24 24 34 M40 34 C46 20 54 24 56 34 M40 34 L40 16" stroke="#59c3f0" strokeWidth="3" fill="none" strokeLinecap="round" />
    </g>
  ),
  lighthouse: (
    <g>
      <path d="M30 76 L34 20 L46 20 L50 76 Z" fill="#f5f6fa" stroke="#8395a7" strokeWidth="2" />
      <path d="M32 50 L48 50 L49 60 L31 60 Z M33 32 L47 32 L47.6 40 L32.4 40 Z" fill="#e4572e" />
      <rect x="31" y="10" width="18" height="10" fill="#ffd23f" stroke="#8395a7" />
      <path d="M28 10 L40 2 L52 10 Z" fill="#222f3e" />
      <path d="M49 14 L78 6 L78 22 Z" fill="#ffd23f" opacity="0.45" />
    </g>
  ),
  garden: (
    <g>
      <rect x="10" y="60" width="60" height="16" rx="4" fill="#7a4b2a" />
      {[16, 28, 40, 52, 64].map((x, i) => (
        <g key={x}>
          <line x1={x} y1="62" x2={x} y2="44" stroke="#29bf12" strokeWidth="2.5" />
          <circle cx={x} cy="42" r="6" fill={['#e46aa6', '#ffd23f', '#e4572e', '#5f27cd', '#f5f6fa'][i]} />
          <circle cx={x} cy="42" r="2" fill="#ffd23f" />
        </g>
      ))}
    </g>
  ),
  statue: (
    <g>
      <rect x="24" y="62" width="32" height="14" fill="#b8c4cc" stroke="#7d8b95" />
      <circle cx="40" cy="24" r="10" fill="#cfd8dc" />
      <rect x="32" y="34" width="16" height="28" rx="5" fill="#cfd8dc" />
      <path d="M48 38 L60 22" stroke="#cfd8dc" strokeWidth="6" strokeLinecap="round" />
      <path d="M56 14 L64 22 L60 26 Z" fill="#ffd23f" />
    </g>
  ),
  bench: (
    <g>
      <rect x="10" y="44" width="60" height="7" rx="2" fill="#b5763c" />
      <rect x="10" y="56" width="60" height="7" rx="2" fill="#b5763c" />
      <rect x="14" y="62" width="5" height="14" fill="#555" />
      <rect x="61" y="62" width="5" height="14" fill="#555" />
    </g>
  ),
  windmill: (
    <g>
      <path d="M28 76 L33 30 L47 30 L52 76 Z" fill="#f5f6fa" stroke="#8395a7" strokeWidth="2" />
      <rect x="36" y="60" width="8" height="16" fill="#7a4b2a" />
      <g transform="translate(40 30)">
        <g className="spin" style={{ transformOrigin: '0 0', animation: 'islandSpin 6s linear infinite' }}>
          {[0, 90, 180, 270].map((a) => (
            <rect key={a} x="-3" y="-30" width="6" height="28" fill="#b5763c" transform={`rotate(${a})`} />
          ))}
        </g>
        <circle r="4" fill="#555" />
      </g>
    </g>
  ),
  campfire: (
    <g>
      <path d="M22 72 L58 64 M22 64 L58 72" stroke="#7a4b2a" strokeWidth="6" strokeLinecap="round" />
      <path d="M40 66 C26 56 34 44 40 30 C44 42 56 48 46 66 Z" fill="#ff9f43" />
      <path d="M40 66 C34 58 38 50 40 44 C42 52 48 56 44 66 Z" fill="#ffd23f" />
    </g>
  ),
  pier: (
    <g>
      <rect x="4" y="52" width="72" height="8" fill="#b5763c" />
      {[10, 26, 42, 58, 72].map((x) => (
        <rect key={x} x={x} y="58" width="5" height="18" fill="#7a4b2a" />
      ))}
      <path d="M60 52 L60 20 L74 30 L60 38" fill="#e4572e" stroke="#7a4b2a" />
    </g>
  ),
  hottub: (
    <g>
      <ellipse cx="40" cy="62" rx="30" ry="13" fill="#b5763c" />
      <ellipse cx="40" cy="58" rx="25" ry="9" fill="#59c3f0" />
      {[26, 38, 52].map((x, i) => (
        <circle key={x} cx={x} cy={56 - (i % 2) * 3} r="3" fill="#fff" opacity="0.8" />
      ))}
      <path d="M30 44 q4 -6 0 -12 M44 42 q4 -6 0 -12" stroke="#fff" strokeWidth="2" fill="none" opacity="0.7" />
    </g>
  ),
  ferris: (
    <g>
      <path d="M40 40 L22 76 M40 40 L58 76" stroke="#555" strokeWidth="3" />
      <g style={{ transformOrigin: '40px 40px', animation: 'islandSpin 14s linear infinite' }}>
        <circle cx="40" cy="40" r="30" fill="none" stroke="#e46aa6" strokeWidth="3" />
        {Array.from({ length: 8 }, (_, i) => {
          const a = (i / 8) * Math.PI * 2;
          return <line key={i} x1="40" y1="40" x2={40 + Math.cos(a) * 30} y2={40 + Math.sin(a) * 30} stroke="#e46aa6" strokeWidth="1.5" />;
        })}
      </g>
      {Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2;
        return <rect key={i} x={36 + Math.cos(a) * 30} y={36 + Math.sin(a) * 30} width="8" height="7" rx="2" fill={['#ffd23f', '#17bebb', '#e4572e', '#5f27cd'][i % 4]} />;
      })}
    </g>
  ),
  flag: (
    <g>
      <rect x="22" y="8" width="4" height="70" fill="#555" />
      <path d="M26 10 Q44 4 60 12 Q50 20 60 30 Q44 24 26 30 Z" fill="#e4572e" />
      <circle cx="40" cy="19" r="4" fill="#ffd23f" />
    </g>
  ),
  rocket: (
    <g>
      <path d="M40 4 C54 18 54 48 50 64 L30 64 C26 48 26 18 40 4 Z" fill="#f5f6fa" stroke="#8395a7" strokeWidth="2" />
      <circle cx="40" cy="30" r="7" fill="#59c3f0" stroke="#8395a7" strokeWidth="2" />
      <path d="M30 50 L18 70 L30 64 Z M50 50 L62 70 L50 64 Z" fill="#e4572e" />
      <path d="M34 64 L40 78 L46 64 Z" fill="#ff9f43" />
    </g>
  ),
};
