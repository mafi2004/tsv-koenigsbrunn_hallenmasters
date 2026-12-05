const { spawnSync } = require('child_process');

if (process.env.SQLITE_FROM_SOURCE === '1') {
  const npm = process.env.npm_execpath;
  if (!npm) {
    console.error('npm_execpath fehlt; SQLite kann nicht aus dem Quelltext gebaut werden.');
    process.exitCode = 1;
  } else {
    const result = spawnSync(process.execPath, [npm, 'rebuild', 'sqlite3', '--build-from-source'], {
      stdio: 'inherit'
    });
    if (result.error) {
      console.error('SQLite-Build konnte nicht gestartet werden:', result.error);
      process.exitCode = 1;
    } else {
      process.exitCode = result.status === null ? 1 : result.status;
    }
  }
}
