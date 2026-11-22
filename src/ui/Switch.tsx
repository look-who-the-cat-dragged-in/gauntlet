import * as R from '@radix-ui/react-switch';
import { useId, type ReactNode } from 'react';
import s from './Controls.module.css';

export interface SwitchProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label?: ReactNode;
  hint?: ReactNode;
  disabled?: boolean;
  size?: 'sm' | 'md';
  'aria-label'?: string;
}

export function Switch({ checked, onCheckedChange, label, hint, disabled, size = 'md', ...rest }: SwitchProps) {
  const id = useId();
  const control = (
    <R.Root
      id={id}
      className={[s.switch, size === 'sm' && s.switchSm].filter(Boolean).join(' ')}
      checked={checked}
      onCheckedChange={onCheckedChange}
      disabled={disabled}
      aria-label={rest['aria-label']}
    >
      <R.Thumb className={s.thumb} />
    </R.Root>
  );
  if (!label) return control;
  return (
    <label className={s.switchRow} htmlFor={id}>
      <span className={s.switchText}>
        <span className={s.switchLabel}>{label}</span>
        {hint && <span className={s.switchHint} style={{ display: 'block' }}>{hint}</span>}
      </span>
      {control}
    </label>
  );
}
