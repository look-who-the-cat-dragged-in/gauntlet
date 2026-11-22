import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { localBackend } from './dev/localBackend';

// BASE_PATH is set by the GitHub Pages workflow ("/<repo>/"); "/" locally.
export default defineConfig({
  base: process.env.BASE_PATH || '/',
  plugins: [react(), localBackend()],
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 900,
  },
  test: {
    include: ['tests/**/*.test.ts'],
    testTimeout: 120_000,
    hookTimeout: 120_000,
    fileParallelism: true,
  },
});
