import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  // The API allows this origin only (ADMIN_WEB_URL), so fail rather than move to another port.
  server: {
    port: 5173,
    strictPort: true,
    // Set in Docker: a mounted folder sends no file events into the container.
    watch:
      process.env.VITE_WATCH_POLLING === 'true'
        ? { usePolling: true }
        : undefined,
  },
  test: {
    environment: 'jsdom',
    include: ['tests/**/*.test.{ts,tsx}'],
    setupFiles: ['./tests/setup.ts'],
    env: { VITE_API_URL: 'http://localhost:3000' },
  },
});
