import { useEffect, useState } from 'react';
import { safeStorage } from '../lib/storage';

export type ThemePref = 'system' | 'light' | 'dark';
const KEY = 'gauntlet.gm.theme';

export function useAdminTheme(): [ThemePref, (t: ThemePref) => void] {
  const [pref, setPref] = useState<ThemePref>(() => (safeStorage.get(KEY) as ThemePref) || 'system');
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = pref === 'dark' || (pref === 'system' && mq.matches);
      const root = document.documentElement;
      root.dataset.surface = 'admin';
      if (dark) root.dataset.mode = 'dark';
      else root.removeAttribute('data-mode');
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#131210' : '#f6f4ef');
    };
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [pref]);
  return [
    pref,
    (t) => {
      safeStorage.set(KEY, t);
      setPref(t);
    },
  ];
}
