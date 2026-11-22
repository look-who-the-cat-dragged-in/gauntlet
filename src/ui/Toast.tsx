import { CircleAlert, CircleCheck, Info, X } from 'lucide-react';
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import s from './Feedback.module.css';

export type ToastTone = 'success' | 'error' | 'info';

export interface ToastOptions {
  title: ReactNode;
  body?: ReactNode;
  tone?: ToastTone;
  duration?: number;
  action?: ReactNode;
}

interface ToastItem extends ToastOptions {
  id: number;
  leaving?: boolean;
}

const Ctx = createContext<(t: ToastOptions) => void>(() => {});

export function useToast() {
  return useContext(Ctx);
}

const ICONS = { success: <CircleCheck />, error: <CircleAlert />, info: <Info /> };

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => {
    setItems((list) => list.map((t) => (t.id === id ? { ...t, leaving: true } : t)));
    window.setTimeout(() => setItems((list) => list.filter((t) => t.id !== id)), 220);
  }, []);

  const push = useCallback(
    (t: ToastOptions) => {
      const id = nextId.current++;
      setItems((list) => [...list.slice(-3), { ...t, id }]);
      window.setTimeout(() => dismiss(id), t.duration ?? (t.tone === 'error' ? 6500 : 4000));
    },
    [dismiss],
  );

  const value = useMemo(() => push, [push]);

  return (
    <Ctx.Provider value={value}>
      {children}
      <div className={s.toasts} aria-live="polite" aria-atomic="false">
        {items.map((t) => (
          <div
            key={t.id}
            role={t.tone === 'error' ? 'alert' : 'status'}
            className={[s.toast, t.leaving && s.leaving, s[`${t.tone ?? 'info'}Tone`]].filter(Boolean).join(' ')}
          >
            <span className={s.toastIcon}>{ICONS[t.tone ?? 'info']}</span>
            <div className={s.toastText}>
              <div className={s.toastTitle}>{t.title}</div>
              {t.body && <div className={s.toastBody}>{t.body}</div>}
              {t.action && <div className={s.toastAction}>{t.action}</div>}
            </div>
            <button className={s.toastClose} onClick={() => dismiss(t.id)} aria-label="Dismiss">
              <X />
            </button>
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}
