const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const sqlite3 = require('sqlite3');

let dir;

beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hallenmasters-db-')); });
afterEach(() => { fs.rmSync(dir, { recursive: true, force: true }); });

test('wartet auf die Migration einer vorhandenen Datenbank', async () => {
  const dbPath = path.join(dir, 'legacy.db');
  const legacy = new sqlite3.Database(dbPath);
  await new Promise((resolve, reject) => legacy.exec(`
    CREATE TABLE matches (
      id INTEGER PRIMARY KEY, teamA INTEGER, teamB INTEGER, groupName TEXT,
      round TEXT, field TEXT, scoreA INTEGER, scoreB INTEGER, winner TEXT
    );
    INSERT INTO matches VALUES (1, 1, 2, 'A', '2', '1', 0, 0, '1');
  `, error => error ? reject(error) : resolve()));
  await new Promise((resolve, reject) => legacy.close(error => error ? reject(error) : resolve()));

  const script = `
    const db = require('./db');
    db.ready.then(() => db.get('SELECT * FROM matches WHERE id = 1', (err, row) => {
      if (err) throw err;
      console.log(JSON.stringify(row));
      db.close();
    })).catch(err => { console.error(err); process.exitCode = 1; });
  `;
  const result = spawnSync(process.execPath, ['-e', script], {
    cwd: path.join(__dirname, '..', '..'),
    env: { ...process.env, DB_PATH: dbPath },
    encoding: 'utf8',
    timeout: 10000
  });
  expect(result.status).toBe(0);
  const row = JSON.parse(result.stdout.trim().split('\n').pop());
  expect(row).toMatchObject({ id: 1, round: 2, field: 1, winner: 1, plannedStart: null, mode: '3v3' });
});

test('meldet eine fehlgeschlagene Datenbanköffnung und startet nicht', () => {
  const result = spawnSync(process.execPath, ['server.js'], {
    cwd: path.join(__dirname, '..', '..'),
    env: { ...process.env, DB_PATH: path.join(dir, 'missing', 'db.sqlite') },
    encoding: 'utf8',
    timeout: 10000
  });
  expect(result.status).not.toBe(0);
  expect(result.stderr).toContain('Datenbankinitialisierung fehlgeschlagen');
});

test('Standardpfade bleiben im aktuellen Arbeitsverzeichnis', () => {
  const { DB_PATH, DATA_DIR, ...env } = process.env;
  const dbModule = path.join(__dirname, '..', '..', 'db.js');
  const recoveryModule = path.join(__dirname, '..', '..', 'utils', 'recovery.js');
  const script = `
    const db = require(${JSON.stringify(dbModule)});
    const { SNAP_DIR } = require(${JSON.stringify(recoveryModule)});
    db.ready.then(() => {
      console.log(SNAP_DIR);
      db.close();
    }).catch(err => { console.error(err); process.exitCode = 1; });
  `;
  const result = spawnSync(process.execPath, ['-e', script], {
    cwd: dir, env, encoding: 'utf8', timeout: 10000
  });
  expect(result.status).toBe(0);
  expect(fs.existsSync(path.join(dir, 'tournament.db'))).toBe(true);
  expect(result.stdout.trim()).toBe(path.join(dir, 'logs', 'snapshots'));
});

test('lokaler Server verweigert die versionierte Datenbank', () => {
  const root = path.join(__dirname, '..', '..');
  const result = spawnSync(process.execPath, ['scripts/dev-local.js'], {
    cwd: root,
    env: { ...process.env, DATA_DIR: root, DB_PATH: path.join(root, 'tournament.db') },
    encoding: 'utf8',
    timeout: 10000
  });
  expect(result.status).not.toBe(0);
  expect(result.stderr).toContain('außerhalb der versionierten tournament.db');
});
