import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ShieldAlert } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Route, Routes } from 'react-router';
import { BACKEND } from '../config';
import { backend, type AdminSession } from '../lib/backend';
import { SetupRequired } from '../player/Screens';
import { Button, CenteredSpinner, EmptyState } from '../ui';
import { adminApi, describeError } from './api';
import { authChange } from './authChange';
import { AdminSignIn } from './AdminSignIn';
import { CampaignProvider } from './campaign';
import { Layout } from './Layout';
import { Guide } from './pages/Guide';
import { Library } from './pages/Library';
import { Messages } from './pages/Messages';
import { Overview } from './pages/Overview';
import { PlayerDetailPage } from './pages/PlayerDetail';
import { PuzzleSettingsPage } from './pages/Puzzle';
import { Puzzles } from './pages/Puzzles';
import { Players } from './pages/Players';
import { SettingsPage } from './pages/Settings';
import { StageEditor } from './pages/StageEditor';
import { Stages } from './pages/Stages';
import { TeamDetailPage } from './pages/TeamDetail';
import { Teams } from './pages/Teams';
import { useAdminTheme } from './theme';
import s from './admin.module.css';

export default function AdminApp() {
  const [theme, setTheme] = useAdminTheme();
  if (BACKEND === 'unconfigured') return <SetupRequired />;
  return <Gate theme={theme} setTheme={setTheme} />;
}

function Gate({ theme, setTheme }: { theme: ReturnType<typeof useAdminTheme>[0]; setTheme: ReturnType<typeof useAdminTheme>[1] }) {
  const qc = useQueryClient();
  const [session, setSession] = useState<AdminSession | null | undefined>(undefined);
  const current = useRef<AdminSession | null | undefined>(undefined);

  useEffect(() => {
    document.title = 'Control panel';
    let alive = true;
    // Only a real change of who's signed in rebuilds the panel (see authChange.ts).
    const apply = (next: AdminSession | null) => {
      const what = authChange(current.current, next);
      if (what === 'ignore') return;
      current.current = next;
      setSession(next);
      if (what === 'reset') qc.removeQueries({ queryKey: ['gm'] });
    };
    backend()
      .admin.session()
      .then((s0) => alive && apply(s0));
    const off = backend().admin.onChange((s1) => apply(s1));
    return () => {
      alive = false;
      off();
    };
  }, [qc]);

  const who = useQuery({ queryKey: ['gm', 'whoami', session?.userId], queryFn: adminApi.whoami, enabled: !!session, staleTime: 60_000 });

  if (session === undefined || (session && who.isLoading)) return <CenteredSpinner />;
  if (!session) return <AdminSignIn />;
  if (who.error)
    return (
      <div className={s.signin}>
        <EmptyState icon={<ShieldAlert />} title="Couldn’t load the control panel" body={describeError(who.error)} action={<Button onClick={() => who.refetch()}>Try again</Button>} />
      </div>
    );
  if (!who.data?.isAdmin)
    return (
      <div className={s.signin}>
        <EmptyState
          icon={<ShieldAlert />}
          title="Not the game master"
          body={`${session.email} is signed in, but another account already runs this game.`}
          action={<Button onClick={() => backend().admin.signOut()}>Sign out</Button>}
        />
      </div>
    );

  return (
    <CampaignProvider>
    <Layout email={session.email} theme={theme} setTheme={setTheme}>
      <Routes>
        <Route index element={<Overview />} />
        <Route path="puzzles" element={<Puzzles />} />
        <Route path="puzzles/:id" element={<PuzzleSettingsPage />} />
        <Route path="stages" element={<Stages />} />
        <Route path="stages/:id" element={<StageEditor />} />
        <Route path="teams" element={<Teams />} />
        <Route path="teams/:id" element={<TeamDetailPage />} />
        <Route path="players" element={<Players />} />
        <Route path="players/:id" element={<PlayerDetailPage />} />
        <Route path="messages" element={<Messages />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="guide" element={<Guide />} />
        <Route path="library" element={<Library />} />
        <Route path="*" element={<Overview />} />
      </Routes>
    </Layout>
    </CampaignProvider>
  );
}
