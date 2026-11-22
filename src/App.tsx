import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router';
import { ADMIN_PATH, BASE_URL } from './config';
import { PlayerApp } from './player/PlayerApp';
import { CenteredSpinner, ToastProvider, TooltipProvider } from './ui';

// The control panel is its own chunk: players never download it.
const AdminApp = lazy(() => import('./admin/AdminApp'));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { refetchOnWindowFocus: false, staleTime: 5_000 },
  },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <ToastProvider>
          <BrowserRouter basename={BASE_URL.replace(/\/$/, '') || '/'}>
            <Routes>
              <Route
                path={`/${ADMIN_PATH}/*`}
                element={
                  <Suspense fallback={<CenteredSpinner />}>
                    <AdminApp />
                  </Suspense>
                }
              />
              <Route path="*" element={<PlayerApp />} />
            </Routes>
          </BrowserRouter>
        </ToastProvider>
      </TooltipProvider>
    </QueryClientProvider>
  );
}
