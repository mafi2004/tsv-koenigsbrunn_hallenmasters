const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hallenmasters-e2e-'));
const noProxy = [process.env.npm_config_no_proxy, process.env.NO_PROXY, process.env.no_proxy,
  '127.0.0.1,localhost,::1'].filter(Boolean).join(',');
try {
  const result = spawnSync(process.execPath, [
    require.resolve('@playwright/test/cli'), 'test', ...process.argv.slice(2)
  ], {
    stdio: 'inherit',
    env: { ...process.env, E2E_DATA_DIR: dataDir, NO_PROXY: noProxy, npm_config_no_proxy: noProxy }
  });
  if (result.error) throw result.error;
  process.exitCode = result.status === null ? 1 : result.status;
} finally {
  fs.rmSync(dataDir, { recursive: true, force: true });
}
