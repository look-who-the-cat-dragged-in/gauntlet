import { useId } from 'react';

/** The game's mark: a keyhole set in a warm medallion. */
export function Emblem({ className, size = 28 }: { className?: string; size?: number }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <defs>
        <linearGradient id={`g${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f7cd84" />
          <stop offset="1" stopColor="#d9902f" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="32" r="30" fill="none" stroke={`url(#g${id})`} strokeWidth="2.5" />
      <circle cx="32" cy="32" r="23" fill="none" stroke={`url(#g${id})`} strokeOpacity="0.35" strokeWidth="1.2" />
      <circle cx="32" cy="27" r="7" fill={`url(#g${id})`} />
      <path d="M28.6 31h6.8l2.4 13.5H26.2z" fill={`url(#g${id})`} />
    </svg>
  );
}
