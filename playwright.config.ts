import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig } from '@playwright/test';

// ISK-164: `pnpm e2e -- <spec>`. Boots the real server (Mock AI, throw-away DB) and vite, then runs e2e/*.e2e.ts
// in headless chromium. `pnpm test` (vitest) never collects these files: they are not *.test.ts and live in e2e/.
const SERVER_PORT = 3100;
const WEB_PORT = 5174;

export default defineConfig({
  testDir: 'e2e',
  testMatch: '*.e2e.ts',
  outputDir: 'test-results',
  reporter: [['list']],
  timeout: 60_000,
  use: { baseURL: `http://localhost:${WEB_PORT}`, headless: true },
  webServer: [
    {
      command: 'pnpm --filter @isekai/server start',
      url: `http://127.0.0.1:${SERVER_PORT}/health`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        PORT: String(SERVER_PORT),
        HOST: '127.0.0.1',
        WEB_ORIGIN: `http://localhost:${WEB_PORT}`,
        DB_PATH: join(tmpdir(), `isekai-e2e-${process.pid}.sqlite`),
        AI_PROVIDER: 'mock',
        // ISK-244: every browser here is 127.0.0.1 (one IP), so the 5-rooms-a-day limit is raised for the run.
        CREATE_LIMIT_PER_DAY: '1000',
        ADMIN_PASSWORD: 'e2e-admin-password',
      },
    },
    {
      command: `pnpm --filter @isekai/web exec vite --port ${WEB_PORT} --strictPort`,
      url: `http://localhost:${WEB_PORT}`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: { API_PROXY_TARGET: `http://127.0.0.1:${SERVER_PORT}` },
    },
  ],
});
