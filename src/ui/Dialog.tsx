import * as D from '@radix-ui/react-dialog';
import * as A from '@radix-ui/react-alert-dialog';
import { TriangleAlert, X } from 'lucide-react';
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { Button } from './Button';
import { Input } from './Field';
import s from './Overlay.module.css';

export interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  width?: number;
}

export function Dialog({ open, onOpenChange, title, description, children, footer, width }: DialogProps) {
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className={s.overlay} />
        <D.Content className={s.content} style={{ '--w': width ? `${width}px` : undefined } as CSSProperties}>
          <div className={s.header}>
            <div className={s.headerText}>
              <D.Title className={s.title}>{title}</D.Title>
              {description ? <D.Description className={s.description}>{description}</D.Description> : <D.Description className="sr-only">{String(title)}</D.Description>}
            </div>
            <D.Close asChild>
              <Button variant="ghost" size="sm" className={s.close} aria-label="Close">
                <X />
              </Button>
            </D.Close>
          </div>
          {children && <div className={s.body}>{children}</div>}
          {footer && <div className={s.footer}>{footer}</div>}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

export interface ConfirmProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  body?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'neutral';
  /** Require typing this exact text before confirming. */
  requireText?: string;
  icon?: ReactNode;
  onConfirm: () => unknown | Promise<unknown>;
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  body,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'danger',
  requireText,
  icon,
  onConfirm,
}: ConfirmProps) {
  const [busy, setBusy] = useState(false);
  const [typed, setTyped] = useState('');
  useEffect(() => {
    if (!open) {
      setTyped('');
      setBusy(false);
    }
  }, [open]);
  const blocked = requireText != null && typed.trim() !== requireText;

  return (
    <A.Root open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <A.Portal>
        <A.Overlay className={s.overlay} />
        <A.Content className={s.content} style={{ '--w': '440px' } as CSSProperties}>
          <div className={s.header}>
            <div className={[s.confirmIcon, tone === 'neutral' && s.neutral].filter(Boolean).join(' ')}>{icon ?? <TriangleAlert />}</div>
            <div className={s.headerText}>
              <A.Title className={s.title}>{title}</A.Title>
              {body && <A.Description className={s.description}>{body}</A.Description>}
            </div>
          </div>
          {requireText != null && (
            <div className={s.body}>
              <p className={s.typeHint}>
                Type <code>{requireText}</code> to confirm.
              </p>
              <Input value={typed} onChange={(e) => setTyped(e.target.value)} autoFocus autoComplete="off" spellCheck={false} />
            </div>
          )}
          <div className={s.footer} style={requireText == null ? { paddingTop: 20 } : undefined}>
            <A.Cancel asChild>
              <Button variant="secondary" disabled={busy}>
                {cancelLabel}
              </Button>
            </A.Cancel>
            <Button
              variant={tone === 'danger' ? 'danger' : 'primary'}
              loading={busy}
              disabled={blocked}
              onClick={async () => {
                setBusy(true);
                try {
                  await onConfirm();
                  onOpenChange(false);
                } finally {
                  setBusy(false);
                }
              }}
            >
              {confirmLabel}
            </Button>
          </div>
        </A.Content>
      </A.Portal>
    </A.Root>
  );
}
