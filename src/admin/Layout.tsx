import * as D from '@radix-ui/react-dialog';
import { BookOpen, ExternalLink, LayoutDashboard, Library, ListOrdered, LogOut, Menu as MenuIcon, MessageSquare, Monitor, Moon, Puzzle, Settings, Sun, Users } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router';
import { ADMIN_PATH, BASE_URL } from '../config';
import { backend } from '../lib/backend';
import { IconButton, Menu } from '../ui';
import { Emblem } from '../ui/Emblem';
import { useDashboard } from './api';
import { PuzzleSwitcher } from './pages/Puzzles';
import { useStyleRequirements } from './puzzles';
import type { ThemePref } from './theme';
import s from './admin.module.css';

const NAV = [
  { to: '', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: 'puzzles', label: 'Puzzles', icon: Puzzle },
  { to: 'stages', label: 'Stages', icon: ListOrdered },
  { to: 'teams', label: 'Teams', icon: Users },
  { to: 'messages', label: 'Messages', icon: MessageSquare },
  { to: 'settings', label: 'Settings', icon: Settings },
  { to: 'guide', label: 'Guide', icon: BookOpen },
];

/**
 * Pages reached from the sidebar footer rather than the main nav: reference
 * material you rarely need while building a puzzle.
 */
const FOOT_NAV = [{ to: 'library', label: 'Library', icon: Library }];

export function Layout({ email, theme, setTheme, children }: { email: string; theme: ThemePref; setTheme: (t: ThemePref) => void; children: ReactNode }) {
  const dash = useDashboard();
  const [drawer, setDrawer] = useState(false);
  const location = useLocation();
  const title = dash.data?.settings.title ?? 'The Gauntlet';
  const campaigns = dash.data?.campaigns ?? [];
  const online = dash.data?.players.filter((p) => p.active).length ?? 0;
  const gameUrl = BASE_URL;
  // Puzzles always meet their style's requirements (see ThemeModule.requires).
  useStyleRequirements(dash.data?.campaigns);

  const nav = (
    <>
    {campaigns.length > 0 && dash.data && <PuzzleSwitcher campaigns={campaigns} currentId={dash.data.campaign.id} />}
    <nav className={s.nav} aria-label="Control panel">
      {NAV.map(({ to, label, icon: Icon, end }) => (
        <NavLink
          key={label}
          to={`/${ADMIN_PATH}${to ? `/${to}` : ''}`}
          end={end}
          className={({ isActive }) => [s.navItem, (isActive || (to === 'teams' && location.pathname.includes('/players'))) && s.active].filter(Boolean).join(' ')}
          onClick={() => setDrawer(false)}
        >
          <Icon />
          {label}
          {label === 'Overview' && online > 0 && <span className={s.navCount}>{online}</span>}
        </NavLink>
      ))}
    </nav>
    </>
  );

  const themeIcon = theme === 'dark' ? <Moon /> : theme === 'light' ? <Sun /> : <Monitor />;
  const foot = (
    <div className={s.sideFoot}>
      {FOOT_NAV.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={`/${ADMIN_PATH}/${to}`}
          className={({ isActive }) => [s.navItem, s.navQuiet, isActive && s.active].filter(Boolean).join(' ')}
          onClick={() => setDrawer(false)}
        >
          <Icon />
          {label}
        </NavLink>
      ))}
      <a className={s.navItem} href={gameUrl} target="_blank" rel="noreferrer">
        <ExternalLink />
        Open the game
      </a>
      <div className={s.account}>
        <span title={email}>{email}</span>
        <Menu
          trigger={<IconButton label="Appearance" icon={themeIcon} size="sm" />}
          items={[
            { heading: 'Appearance' },
            { label: 'System', icon: <Monitor />, onSelect: () => setTheme('system') },
            { label: 'Light', icon: <Sun />, onSelect: () => setTheme('light') },
            { label: 'Dark', icon: <Moon />, onSelect: () => setTheme('dark') },
          ]}
        />
        <IconButton label="Sign out" icon={<LogOut />} size="sm" onClick={() => backend().admin.signOut()} />
      </div>
    </div>
  );

  const brand = (
    <div className={s.brand}>
      <Emblem size={30} />
      <div className={s.brandText}>
        <div className={s.brandTitle}>{title}</div>
        <div className={s.brandSub}>Control panel</div>
      </div>
    </div>
  );

  return (
    <div className={s.shell}>
      <aside className={s.sidebar}>
        {brand}
        {nav}
        {foot}
      </aside>
      <div style={{ minWidth: 0 }}>
        <header className={s.topbar}>
          <D.Root open={drawer} onOpenChange={setDrawer}>
            <D.Trigger asChild>
              <IconButton label="Menu" icon={<MenuIcon />} tooltip={false} />
            </D.Trigger>
            <D.Portal>
              <D.Overlay className="gm-drawer-overlay" style={{ position: 'fixed', inset: 0, background: 'var(--overlay)', zIndex: 'var(--z-overlay)' as never }} />
              <D.Content className={s.drawer} aria-describedby={undefined}>
                <D.Title className="sr-only">Navigation</D.Title>
                {brand}
                {nav}
                {foot}
              </D.Content>
            </D.Portal>
          </D.Root>
          <div className={s.topTitle}>
            {[...NAV, ...FOOT_NAV].find((n) => n.to && location.pathname.includes(`/${n.to}`))?.label ?? (location.pathname.includes('/players') ? 'Teams' : 'Overview')}
          </div>
          <Emblem size={26} />
        </header>
        <main className={s.main}>
          <div className={s.page} key={location.pathname.split('/').slice(0, 3).join('/')}>
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
