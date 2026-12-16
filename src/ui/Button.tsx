import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Tip } from './Tooltip';
import s from './Button.module.css';

export type ButtonVariant = 'primary' | 'secondary' | 'subtle' | 'ghost' | 'danger' | 'dangerGhost';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: ReactNode;
  iconRight?: ReactNode;
  block?: boolean;
  /**
   * Let a long label wrap onto more lines (the button grows taller) instead
   * of staying on one line. Use for text the game master writes — choices,
   * answers — which can be any length and must never run off a phone screen.
   */
  wrap?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', loading, icon, iconRight, block, wrap, className, children, disabled, type = 'button', ...rest },
  ref,
) {
  const cls = [s.btn, s[variant], size !== 'md' && s[size], block && s.block, wrap && s.wrap, loading && s.loading, className]
    .filter(Boolean)
    .join(' ');
  return (
    <button ref={ref} type={type} className={cls} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {icon}
      {children != null && <span>{children}</span>}
      {iconRight}
      {loading && <span className={s.spinner} aria-hidden />}
    </button>
  );
});

export interface IconButtonProps extends Omit<ButtonProps, 'icon' | 'iconRight' | 'children'> {
  label: string;
  icon: ReactNode;
  tooltip?: boolean;
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, icon, tooltip = true, variant = 'ghost', className, ...rest },
  ref,
) {
  const btn = (
    <Button ref={ref} variant={variant} aria-label={label} className={[s.icon, className].filter(Boolean).join(' ')} {...rest}>
      {icon}
    </Button>
  );
  return tooltip ? <Tip content={label}>{btn}</Tip> : btn;
});
