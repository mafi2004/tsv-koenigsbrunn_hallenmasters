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

test('behält den vorhandenen Spielmodus bei der Matches-Migration', async () => {
  const dbPath = path.join(dir, 'legacy-modes.db');
  const legacy = new sqlite3.Database(dbPath);
  await new Promise((resolve, reject) => legacy.exec(`
    CREATE TABLE matches (
      id INTEGER PRIMARY KEY, teamA INTEGER, teamB INTEGER, groupName TEXT,
      round TEXT, field TEXT, scoreA INTEGER, scoreB INTEGER, winner TEXT, mode TEXT
    );
    INSERT INTO matches VALUES (1, 1, 2, 'A', '1', '1', 0, 0, NULL, '5v5');
  `, error => error ? reject(error) : resolve()));
  await new Promise((resolve, reject) => legacy.close(error => error ? reject(error) : resolve()));
  const result = spawnSync(process.execPath, ['-e', `
    const db = require('./db');
    db.ready.then(() => db.get('SELECT mode FROM matches WHERE id=1', (error, row) => {
      if (error) throw error;
      console.log(JSON.stringify(row));
      db.close();
    })).catch(error => { console.error(error); process.exitCode = 1; });
  `], {
    cwd: path.join(__dirname, '..', '..'), env: { ...process.env, DB_PATH: dbPath }, encoding: 'utf8', timeout: 10000
  });
  expect(result.status).toBe(0);
  expect(JSON.parse(result.stdout.trim().split('\n').pop()).mode).toBe('5v5');
});

test('meldet eine fehlgeschlagene Datenbanköffnung und startet nicht', () => {
  const result = spawnSync(process.execPath, ['server.js'], {
    cwd: path.join(__dirname, '..', '..'),
    env: { ...process.env, ADMIN_PASSWORD: 'integration-test-password', DB_PATH: path.join(dir, 'missing', 'db.sqlite') },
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

test('migriert Festival-Metadaten einmalig und überschreibt spätere Änderungen nicht', async () => {
  const dbPath = path.join(dir, 'festival.db');
  const legacy = new sqlite3.Database(dbPath);
  const label = JSON.stringify({ festival: { g1: { ageGroup: 'U8' }, g2: { ageGroup: 'U9' } } });
  await new Promise((resolve, reject) => legacy.run(
    `CREATE TABLE tournament_meta (id INTEGER PRIMARY KEY, yearLabel TEXT, timeHHMM TEXT, dur INTEGER, brk INTEGER, updatedAt TEXT)`,
    error => error ? reject(error) : resolve()));
  await new Promise((resolve, reject) => legacy.run(
    `INSERT INTO tournament_meta (id, yearLabel) VALUES (1, ?)`, [label],
    error => error ? reject(error) : resolve()));
  await new Promise((resolve, reject) => legacy.close(error => error ? reject(error) : resolve()));
  const script = `
    const db = require('./db');
    db.ready.then(() => db.all("SELECT mode, settings FROM festival_meta ORDER BY mode", (err, rows) => {
      if (err) throw err;
      db.get("SELECT yearLabel, viewerTitle, viewerDate FROM tournament_meta WHERE id=1", (error, meta) => {
        if (error) throw error;
        console.log(JSON.stringify({ rows, meta }));
        db.close();
      });
    })).catch(err => { console.error(err); process.exitCode = 1; });
  `;
  const start = () => spawnSync(process.execPath, ['-e', script], {
    cwd: path.join(__dirname, '..', '..'), env: { ...process.env, DB_PATH: dbPath }, encoding: 'utf8', timeout: 10000
  });
  const first = start();
  expect(first.status).toBe(0);
  const migrated = JSON.parse(first.stdout.trim().split('\n').pop());
  expect(migrated.meta.yearLabel).toBeNull();
  expect(migrated.meta).toMatchObject({
    viewerTitle: '3. Königsbrunner Mini‑Fußball Hallenmasters', viewerDate: '21./22.02.2026'
  });
  expect(migrated.rows.map(row => [row.mode, JSON.parse(row.settings).ageGroup])).toEqual([['g1', 'U8'], ['g2', 'U9']]);
  const existing = new sqlite3.Database(dbPath);
  await new Promise((resolve, reject) => existing.run(
    `UPDATE festival_meta SET settings=? WHERE mode='g1'`, [JSON.stringify({ ageGroup: 'U10' })],
    error => error ? reject(error) : resolve()));
  await new Promise((resolve, reject) => existing.run(
    `UPDATE tournament_meta SET yearLabel=?, viewerTitle=?, viewerDate=? WHERE id=1`,
    [label, 'Turnier 2027', '2027'],
    error => error ? reject(error) : resolve()));
  await new Promise((resolve, reject) => existing.close(error => error ? reject(error) : resolve()));
  const second = start();
  expect(second.status).toBe(0);
  const afterRestart = JSON.parse(second.stdout.trim().split('\n').pop());
  expect(JSON.parse(afterRestart.rows[0].settings).ageGroup).toBe('U10');
  expect(afterRestart.meta.yearLabel).toBe(label);
  expect(afterRestart.meta).toMatchObject({ viewerTitle: 'Turnier 2027', viewerDate: '2027' });
});
