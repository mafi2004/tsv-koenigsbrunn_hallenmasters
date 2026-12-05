const { defineConfig } = require('@playwright/test');
const path = require('path');

const external = Boolean(process.env.E2E_BASE_URL);
const port = process.env.E2E_PORT || '34853';
const baseURL = process.env.E2E_BASE_URL || `http://127.0.0.1:${port}`;
const parsed = new URL(baseURL);
if (parsed.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(parsed.hostname) ||
    parsed.username || parsed.password || parsed.pathname !== '/' || parsed.search || parsed.hash) {
  throw new Error('E2E_BASE_URL muss eine lokale HTTP-Origin ohne Pfad sein.');
}
if (external && (process.env.E2E_ALLOW_DESTRUCTIVE !== '1' || !process.env.E2E_ADMIN_PASSWORD)) {
  throw new Error('E2E_BASE_URL erfordert E2E_ALLOW_DESTRUCTIVE=1 und E2E_ADMIN_PASSWORD für einen separaten Testserver.');
}
if (!external && !process.env.E2E_DATA_DIR) {
  throw new Error('Bitte die Tests mit npm run test:e2e starten.');
}

module.exports = defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: parsed.origin,
    browserName: 'chromium',
    launchOptions: process.env.E2E_BROWSER_PATH ? { executablePath: process.env.E2E_BROWSER_PATH } : {},
    trace: 'retain-on-failure'
  },
  webServer: external ? undefined : {
    command: 'node scripts/dev-local.js',
    url: `${parsed.origin}/__local/status`,
    reuseExistingServer: false,
    timeout: 30000,
    env: {
      ...process.env,
      PORT: port,
      DATA_DIR: process.env.E2E_DATA_DIR,
      DB_PATH: path.join(process.env.E2E_DATA_DIR, 'tournament.db'),
      ADMIN_PASSWORD: 'e2e-only-test-password',
      ALLOWED_ORIGINS: '',
      TRUST_PROXY: '0'
    }
  }
});
