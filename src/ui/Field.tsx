import {
  forwardRef,
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import s from './Field.module.css';

export interface FieldProps {
  label?: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  aside?: ReactNode;
  htmlFor?: string;
  className?: string;
  children: ReactNode;
}

export function Field({ label, hint, error, aside, htmlFor, className, children }: FieldProps) {
  return (
    <div className={[s.field, className].filter(Boolean).join(' ')}>
      {(label || aside) && (
        <div className={s.labelRow}>
          {label && (
            <label className={s.label} htmlFor={htmlFor}>
              {label}
            </label>
          )}
          {aside && <span className={s.aside}>{aside}</span>}
        </div>
      )}
      {children}
      {error ? <div className={s.error}>{error}</div> : hint ? <div className={s.hint}>{hint}</div> : null}
    </div>
  );
}

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> {
  invalid?: boolean;
  mono?: boolean;
  size?: 'md' | 'lg';
  suffix?: ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { invalid, mono, size = 'md', suffix, className, ...rest },
  ref,
) {
  const cls = [s.input, size === 'lg' && s.lg, mono && s.mono, invalid && s.invalid, className].filter(Boolean).join(' ');
  const input = <input ref={ref} className={cls} aria-invalid={invalid || undefined} {...rest} />;
  if (!suffix) return input;
  return (
    <div className={s.affix}>
      {input}
      <span className={s.suffix}>{suffix}</span>
    </div>
  );
});

export interface TextAreaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  invalid?: boolean;
  mono?: boolean;
}

export const TextArea = forwardRef<HTMLTextAreaElement, TextAreaProps>(function TextArea(
  { invalid, mono, className, ...rest },
  ref,
) {
  return (
    <textarea
      ref={ref}
      className={[s.textarea, mono && s.mono, invalid && s.invalid, className].filter(Boolean).join(' ')}
      aria-invalid={invalid || undefined}
      {...rest}
    />
  );
});

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(function Select(
  { className, children, ...rest },
  ref,
) {
  return (
    <select ref={ref} className={[s.select, className].filter(Boolean).join(' ')} {...rest}>
      {children}
    </select>
  );
});

export interface NumberFieldProps extends Omit<InputProps, 'value' | 'onChange' | 'type'> {
  value: number | null | undefined;
  onChange: (value: number | null) => void;
  integer?: boolean;
}

/** Number input that tolerates empty/intermediate text and reports `null` for blank. */
export const NumberInput = forwardRef<HTMLInputElement, NumberFieldProps>(function NumberInput(
  { value, onChange, integer, ...rest },
  ref,
) {
  return (
    <Input
      ref={ref}
      type="number"
      inputMode={integer ? 'numeric' : 'decimal'}
      step={integer ? 1 : 'any'}
      value={value ?? ''}
      onChange={(e) => {
        const raw = e.target.value;
        if (raw === '') return onChange(null);
        const n = Number(raw);
        if (Number.isFinite(n)) onChange(integer ? Math.trunc(n) : n);
      }}
      {...rest}
    />
  );
});

export function useFieldId(prefix = 'f'): string {
  return `${prefix}-${useId().replace(/:/g, '')}`;
}
