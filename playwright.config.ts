import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig } from '@playwright/test';

// ISK-164: `pnpm e2e -- <spec>`. Boots the real server (Mock AI, throw-away DB) and vite, then runs e2e/*.e2e.ts
// in headless chromium. `pnpm test` (vitest) never collects these files: they are not *.test.ts and live in e2e/.
const SERVER_PORT = 3100;
const WEB_PORT = 5174;
// ISK-277: a second server + vite (ports +10, own DB, AI_MOCK_FAIL) for the `*.mockfail.e2e.ts` files. Playwright's
// webServer only exists at the top level, so both pairs boot on every run.
const FAIL_SERVER_PORT = SERVER_PORT + 10;
const FAIL_WEB_PORT = WEB_PORT + 10;

const serverEnv = (port: number, webPort: number, dbName: string) => ({
  PORT: String(port),
  HOST: '127.0.0.1',
  WEB_ORIGIN: `http://localhost:${webPort}`,
  DB_PATH: join(tmpdir(), `${dbName}-${process.pid}.sqlite`),
  AI_PROVIDER: 'mock',
  // ISK-244: every browser here is 127.0.0.1 (one IP), so the 5-rooms-a-day limit is raised for the run.
  CREATE_LIMIT_PER_DAY: '1000',
  ADMIN_PASSWORD: 'e2e-admin-password',
});

export default defineConfig({
  testDir: 'e2e',
  outputDir: 'test-results',
  reporter: [['list']],
  timeout: 60_000,
  use: { headless: true },
  projects: [
    { name: 'main', testMatch: '*.e2e.ts', testIgnore: '*.mockfail.e2e.ts', use: { baseURL: `http://localhost:${WEB_PORT}` } },
    { name: 'mockfail', testMatch: '*.mockfail.e2e.ts', use: { baseURL: `http://localhost:${FAIL_WEB_PORT}` } },
  ],
  webServer: [
    {
      command: 'pnpm --filter @isekai/server start',
      url: `http://127.0.0.1:${SERVER_PORT}/health`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: serverEnv(SERVER_PORT, WEB_PORT, 'isekai-e2e'),
    },
    {
      command: `pnpm --filter @isekai/web exec vite --port ${WEB_PORT} --strictPort`,
      url: `http://localhost:${WEB_PORT}`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: { API_PROXY_TARGET: `http://127.0.0.1:${SERVER_PORT}` },
    },
    {
      command: 'pnpm --filter @isekai/server start',
      url: `http://127.0.0.1:${FAIL_SERVER_PORT}/health`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: { ...serverEnv(FAIL_SERVER_PORT, FAIL_WEB_PORT, 'isekai-e2e-mockfail'), AI_MOCK_FAIL: 'gm_adjudicate:provider_error_400' },
    },
    {
      command: `pnpm --filter @isekai/web exec vite --port ${FAIL_WEB_PORT} --strictPort`,
      url: `http://localhost:${FAIL_WEB_PORT}`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: { API_PROXY_TARGET: `http://127.0.0.1:${FAIL_SERVER_PORT}` },
    },
  ],
});
