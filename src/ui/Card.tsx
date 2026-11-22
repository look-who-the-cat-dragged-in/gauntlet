import type { CSSProperties, ReactNode } from 'react';
import s from './Card.module.css';

export function Card({
  children,
  padded,
  className,
  style,
}: {
  children: ReactNode;
  padded?: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <section className={[s.card, padded && s.pad, className].filter(Boolean).join(' ')} style={style}>
      {children}
    </section>
  );
}

export function CardSection({
  title,
  description,
  icon,
  actions,
  children,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <Card className={className}>
      <div className={s.header}>
        <div className={s.headerText}>
          <h3 className={s.title}>
            {icon}
            {title}
          </h3>
          {description && <p className={s.description}>{description}</p>}
        </div>
        {actions && <div className={s.actions}>{actions}</div>}
      </div>
      {children != null && <div className={s.body}>{children}</div>}
    </Card>
  );
}

export function Stack({ children, gap, className }: { children: ReactNode; gap?: number; className?: string }) {
  return (
    <div className={[s.stack, className].filter(Boolean).join(' ')} style={gap != null ? { gap } : undefined}>
      {children}
    </div>
  );
}

export function Row({ children, min, className }: { children: ReactNode; min?: number; className?: string }) {
  return (
    <div
      className={[s.row, className].filter(Boolean).join(' ')}
      style={min ? { gridTemplateColumns: `repeat(auto-fit, minmax(min(100%, ${min}px), 1fr))` } : undefined}
    >
      {children}
    </div>
  );
}

export function Divider() {
  return <div className={s.divider} role="separator" />;
}
