import type { ReactElement } from 'react';
import type { PieceType } from './rules';

/** An original, minimal piece set drawn on a 45×45 grid. */
const SHAPES: Record<PieceType, ReactElement> = {
  P: (
    <>
      <circle cx="22.5" cy="13" r="5.6" />
      <path d="M18.4 19.3h8.2l-.4 1.8c2 2.7 3.4 6.8 4 12.4H14.8c.6-5.6 2-9.7 4-12.4z" />
      <rect x="11" y="33.6" width="23" height="5.4" rx="2.7" />
    </>
  ),
  R: (
    <>
      <path d="M12 8.5h4.4v3.4h3.4V8.5h5.4v3.4h3.4V8.5H33v8.4H12z" />
      <path d="M15.2 17.6h14.6l-1.2 13.2H16.4z" />
      <rect x="12.6" y="30.6" width="19.8" height="3" rx="1.2" />
      <rect x="10" y="34" width="25" height="5" rx="2.5" />
    </>
  ),
  B: (
    <>
      <circle cx="22.5" cy="6.4" r="2.6" />
      <path d="M22.5 9c-4.9 4-7.6 8.6-7 12.6.5 3.1 3.3 4.8 7 4.8s6.5-1.7 7-4.8C30.1 17.6 27.4 13 22.5 9z" />
      <rect x="16.6" y="26.6" width="11.8" height="3" rx="1.4" />
      <path d="M18 29.4c-.4 2.2-2 3.6-4.4 4.6h17.8c-2.4-1-4-2.4-4.4-4.6z" />
      <rect x="11" y="33.8" width="23" height="5.2" rx="2.6" />
    </>
  ),
  N: (
    <>
      <path d="M14.2 34c.3-4.4 2.8-7.2 5.6-9.7 1.4-1.2 1.6-2.5.9-3.6l-3.6 2.4c-1.4.9-2.7 1.3-4.1 1-1.6-.4-2.4-1.8-1.9-3.4l1.6-4.9c1.3-3.9 4.1-6.9 7.6-8.6l.7-3.2 2.6 2.6c6.6.4 11 5 11.2 12.4.2 6.2-1.4 10.8-2.3 15z" />
      <rect x="10.5" y="33.8" width="24" height="5.2" rx="2.6" />
    </>
  ),
  Q: (
    <>
      <circle cx="8.6" cy="12.4" r="2.3" />
      <circle cx="15.4" cy="9" r="2.3" />
      <circle cx="22.5" cy="7.8" r="2.3" />
      <circle cx="29.6" cy="9" r="2.3" />
      <circle cx="36.4" cy="12.4" r="2.3" />
      <path d="M9 14.6l4.6 15.6h17.8L36 14.6l-6.6 8.6-.6-11.2-6.3 10.6-6.3-10.6-.6 11.2z" />
      <rect x="12.4" y="30.4" width="20.2" height="3" rx="1.4" />
      <rect x="10" y="34" width="25" height="5" rx="2.5" />
    </>
  ),
  K: (
    <>
      <rect x="21.2" y="3" width="2.6" height="8.6" rx="0.8" />
      <rect x="18.4" y="5.4" width="8.2" height="2.6" rx="0.8" />
      <path d="M22.5 12.2c-4.5 0-7.6 2.8-7.2 6.6l1.2 5.4h12l1.2-5.4c.4-3.8-2.7-6.6-7.2-6.6z" />
      <path d="M15.8 25h13.4l2.4 8.4H13.4z" />
      <rect x="10" y="34" width="25" height="5" rx="2.5" />
    </>
  ),
};

export function PieceSvg({ type, className }: { type: PieceType; className?: string }) {
  return (
    <svg viewBox="0 0 45 45" className={className} aria-hidden>
      <g fill="var(--piece-fill)" stroke="var(--piece-stroke)" strokeWidth="1.1" strokeLinejoin="round">
        {SHAPES[type]}
      </g>
      {type === 'N' && <circle cx="22.4" cy="13.6" r="1.3" fill="var(--piece-stroke)" />}
      {type === 'B' && <path d="M24.6 13.6l-3.8 6" stroke="var(--piece-stroke)" strokeWidth="1.4" strokeLinecap="round" />}
    </svg>
  );
}
