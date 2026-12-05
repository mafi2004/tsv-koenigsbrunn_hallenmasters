const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

test('SQLite-Quelltext-Build wird nur auf ausdrücklichen Wunsch gestartet', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hallenmasters-install-'));
  try {
    const npm = path.join(dir, 'fake-npm.js');
    const output = path.join(dir, 'arguments.json');
    fs.writeFileSync(npm, `require('fs').writeFileSync(process.env.OUTPUT, JSON.stringify(process.argv.slice(2)))`);
    const script = path.join(__dirname, '..', '..', 'scripts', 'postinstall.js');
    const env = { ...process.env, npm_execpath: npm, OUTPUT: output };
    delete env.SQLITE_FROM_SOURCE;
    const normal = spawnSync(process.execPath, [script], { env, encoding: 'utf8' });
    expect(normal.status).toBe(0);
    expect(fs.existsSync(output)).toBe(false);

    const source = spawnSync(process.execPath, [script], {
      env: { ...env, SQLITE_FROM_SOURCE: '1' }, encoding: 'utf8'
    });
    expect(source.status).toBe(0);
    expect(JSON.parse(fs.readFileSync(output, 'utf8'))).toEqual(['rebuild', 'sqlite3', '--build-from-source']);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
