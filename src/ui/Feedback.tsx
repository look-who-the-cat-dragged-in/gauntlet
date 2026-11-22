import type { CSSProperties, ReactNode } from 'react';
import s from './Feedback.module.css';

export type Tone = 'neutral' | 'accent' | 'success' | 'danger' | 'warning' | 'info';

export function Badge({
  tone = 'neutral',
  dot,
  live,
  icon,
  children,
  className,
  title,
}: {
  tone?: Tone;
  dot?: boolean;
  live?: boolean;
  icon?: ReactNode;
  children?: ReactNode;
  className?: string;
  title?: string;
}) {
  return (
    <span className={[s.badge, tone !== 'neutral' && s[tone], live && s.live, className].filter(Boolean).join(' ')} title={title}>
      {dot && <span className={s.dot} />}
      {icon}
      {children}
    </span>
  );
}

export function Spinner({ size = 18, className }: { size?: number; className?: string }) {
  return <span className={[s.spinner, className].filter(Boolean).join(' ')} style={{ '--size': `${size}px` } as CSSProperties} role="status" aria-label="Loading" />;
}

export function CenteredSpinner({ size = 22 }: { size?: number }) {
  return (
    <div className={s.center}>
      <Spinner size={size} />
    </div>
  );
}

export function Skeleton({ width, height = 14, style }: { width?: number | string; height?: number | string; style?: CSSProperties }) {
  return <div className={s.skeleton} style={{ width, height, ...style }} />;
}

export function EmptyState({ icon, title, body, action }: { icon?: ReactNode; title: ReactNode; body?: ReactNode; action?: ReactNode }) {
  return (
    <div className={s.empty}>
      {icon && <div className={s.emptyIcon}>{icon}</div>}
      <div className={s.emptyTitle}>{title}</div>
      {body && <div className={s.emptyBody}>{body}</div>}
      {action && <div className={s.emptyAction}>{action}</div>}
    </div>
  );
}
