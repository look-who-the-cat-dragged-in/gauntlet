import type { RoomStyle } from '../types';
import { ROOM_STYLES } from './objects';

/**
 * The room behind the objects: wall, window, skirting, a perspective floor
 * and the door (closed and padlocked until the room is done). Drawn in a
 * 1000 × 700 box; the board lays objects over it with percentages.
 */
export function Room({ style, doorOpen, night = false }: { style: RoomStyle; doorOpen: boolean; night?: boolean }) {
  const c = ROOM_STYLES[style] ?? ROOM_STYLES.lobby;
  return (
    <svg viewBox="0 0 1000 700" width="100%" height="100%" preserveAspectRatio="none" aria-hidden style={{ position: 'absolute', inset: 0 }}>
      <defs>
        <linearGradient id="esc-wall" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={c.wall2} />
          <stop offset="1" stopColor={c.wall} />
        </linearGradient>
        <radialGradient id="esc-light" cx="50%" cy="0%" r="80%">
          <stop offset="0" stopColor="#fff8e1" stopOpacity="0.35" />
          <stop offset="1" stopColor="#000" stopOpacity="0.25" />
        </radialGradient>
      </defs>
      <rect width="1000" height="440" fill="url(#esc-wall)" />
      {/* wallpaper stripes */}
      {Array.from({ length: 20 }, (_, i) => (
        <rect key={i} x={i * 50} y="0" width="22" height="440" fill="#000" opacity="0.035" />
      ))}
      {/* window */}
      <rect x="60" y="70" width="170" height="170" fill={night ? '#0b2442' : '#9ad7ff'} stroke={c.trim} strokeWidth="10" />
      <line x1="145" y1="70" x2="145" y2="240" stroke={c.trim} strokeWidth="6" />
      <line x1="60" y1="155" x2="230" y2="155" stroke={c.trim} strokeWidth="6" />
      {night ? <circle cx="195" cy="105" r="16" fill="#f4f1d0" /> : <circle cx="100" cy="110" r="18" fill="#ffe066" />}
      {/* skirting */}
      <rect y="430" width="1000" height="16" fill={c.trim} />
      {/* floor with perspective boards */}
      <rect y="446" width="1000" height="254" fill={c.floor} />
      {Array.from({ length: 17 }, (_, i) => {
        const x0 = i * 62.5;
        const x1 = 500 + (x0 - 500) * 1.9;
        return <line key={i} x1={x0} y1="446" x2={x1} y2="700" stroke={c.floor2} strokeWidth="4" />;
      })}
      {[500, 560, 630].map((y) => (
        <line key={y} x1="0" y1={y} x2="1000" y2={y} stroke={c.floor2} strokeWidth="2" opacity="0.6" />
      ))}
      {/* door */}
      <rect x="840" y="190" width="120" height="250" fill={doorOpen ? '#1a1206' : c.trim} />
      {doorOpen ? (
        <>
          <path d="M840 190 L800 210 L800 455 L840 440 Z" fill={c.trim} opacity="0.95" />
          <rect x="850" y="200" width="100" height="240" fill="#fff4c2" opacity="0.18" />
          <path d="M880 330 L920 330 M905 312 L922 330 L905 348" stroke="#ffe066" strokeWidth="8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </>
      ) : (
        <>
          <rect x="852" y="204" width="96" height="100" rx="4" fill="#000" opacity="0.12" />
          <rect x="852" y="318" width="96" height="108" rx="4" fill="#000" opacity="0.12" />
          <circle cx="940" cy="320" r="7" fill="#c99a1a" />
          <rect x="925" y="335" width="26" height="22" rx="4" fill="#9ca3af" stroke="#374151" strokeWidth="3" />
          <path d="M931 335 v-8 a7 7 0 0 1 14 0 v8" stroke="#374151" strokeWidth="3" fill="none" />
        </>
      )}
      <rect width="1000" height="700" fill="url(#esc-light)" />
    </svg>
  );
}
