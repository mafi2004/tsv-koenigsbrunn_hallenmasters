const sqlite3 = require('sqlite3').verbose();

let db;
const opened = new Promise((resolve, reject) => {
  db = new sqlite3.Database(process.env.DB_PATH || './tournament.db', error => {
    if (error) reject(error);
    else resolve();
  });
});

const run = (sql, params = []) => new Promise((resolve, reject) => {
  db.run(sql, params, (err) => err ? reject(err) : resolve());
});
const get = (sql, params = []) => new Promise((resolve, reject) => {
  db.get(sql, params, (err, row) => err ? reject(err) : resolve(row));
});
const all = (sql, params = []) => new Promise((resolve, reject) => {
  db.all(sql, params, (err, rows) => err ? reject(err) : resolve(rows));
});

async function initialize() {
  await run(`CREATE TABLE IF NOT EXISTS teams (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    groupName TEXT,
    mode TEXT NOT NULL,
    wins INTEGER DEFAULT 0,
    field INTEGER DEFAULT 0
  )`);
  await run(`CREATE TABLE IF NOT EXISTS group_state (
    groupName TEXT PRIMARY KEY,
    lastRound INTEGER NOT NULL
  )`);

  const matches = await get(`SELECT name FROM sqlite_master WHERE type='table' AND name='matches'`);
  if (!matches) {
    await run(`CREATE TABLE IF NOT EXISTS matches (
      id INTEGER PRIMARY KEY,
      teamA INTEGER,
      teamB INTEGER,
      groupName TEXT,
      round INTEGER,
      field INTEGER,
      scoreA INTEGER,
      scoreB INTEGER,
      winner INTEGER,
      plannedStart TEXT,
      mode TEXT NOT NULL,
      FOREIGN KEY(teamA) REFERENCES teams(id),
      FOREIGN KEY(teamB) REFERENCES teams(id)
    )`);
  } else {
    const columns = await all('PRAGMA table_info(matches)');
    const typeOf = (name) => String(columns.find(column => column.name === name)?.type || '').trim().toUpperCase();
    const hasPlannedStart = columns.some(column => column.name === 'plannedStart');
    const hasMode = columns.some(column => column.name === 'mode');
    if (typeOf('winner') !== 'INTEGER' || typeOf('field') !== 'INTEGER' ||
        typeOf('round') !== 'INTEGER' || !hasPlannedStart) {
      console.log('Migration matches: winner/field/round -> INTEGER, plannedStart TEXT hinzufügen …');
      await run('BEGIN IMMEDIATE');
      try {
        await run(`CREATE TABLE IF NOT EXISTS matches_migr (
          id INTEGER PRIMARY KEY, teamA INTEGER, teamB INTEGER, groupName TEXT,
          round INTEGER, field INTEGER, scoreA INTEGER, scoreB INTEGER,
          winner INTEGER, plannedStart TEXT, mode TEXT
        )`);
        await run(`INSERT INTO matches_migr
          (id, teamA, teamB, groupName, round, field, scoreA, scoreB, winner, plannedStart, mode)
          SELECT id, teamA, teamB, groupName,
            CASE WHEN round IS NULL THEN NULL ELSE CAST(round AS INTEGER) END,
            CASE WHEN field IS NULL THEN NULL ELSE CAST(field AS INTEGER) END,
            scoreA, scoreB,
            CASE WHEN winner IS NULL THEN NULL ELSE CAST(winner AS INTEGER) END,
            ${hasPlannedStart ? 'plannedStart' : 'NULL'}, ${hasMode ? 'mode' : "'3v3'"}
          FROM matches`);
        await run('DROP TABLE matches');
        await run('ALTER TABLE matches_migr RENAME TO matches');
        await run('COMMIT');
        console.log('Migration matches abgeschlossen.');
      } catch (error) {
        try {
          await run('ROLLBACK');
        } catch (rollbackError) {
          console.error('Rollback der matches-Migration fehlgeschlagen:', rollbackError);
        }
        throw error;
      }
    }
  }

  await run(`CREATE TABLE IF NOT EXISTS match_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT, batchId TEXT, groupName TEXT,
    round INTEGER, field INTEGER, teamA INTEGER, teamB INTEGER, scoreA INTEGER,
    scoreB INTEGER, winner INTEGER, plannedStart TEXT, originalMatchId INTEGER,
    mode TEXT, archivedAt TEXT DEFAULT (datetime('now'))
  )`);
  await run(`CREATE TABLE IF NOT EXISTS admin_ops (
    id INTEGER PRIMARY KEY AUTOINCREMENT, ts TEXT NOT NULL, op TEXT NOT NULL,
    payload TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'COMMITTED'
  )`);
  await run(`CREATE TABLE IF NOT EXISTS admin_snapshots (
    id INTEGER PRIMARY KEY AUTOINCREMENT, ts TEXT NOT NULL, path TEXT NOT NULL
  )`);
  await run(`CREATE TABLE IF NOT EXISTS minis5_tournament (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    tournamentId TEXT NOT NULL,
    data TEXT NOT NULL,
    updatedAt TEXT NOT NULL
  )`);
  await run(`CREATE TABLE IF NOT EXISTS tournament_meta (
    id INTEGER PRIMARY KEY CHECK (id = 1), yearLabel TEXT, timeHHMM TEXT,
    dur INTEGER, brk INTEGER, updatedAt TEXT,
    viewerTitle TEXT DEFAULT '3. Königsbrunner Mini‑Fußball Hallenmasters',
    viewerDate TEXT DEFAULT '21./22.02.2026'
  )`);
  const metaColumns = await all('PRAGMA table_info(tournament_meta)');
  if (!metaColumns.some(column => column.name === 'viewerTitle')) {
    await run(`ALTER TABLE tournament_meta ADD COLUMN viewerTitle TEXT DEFAULT '3. Königsbrunner Mini‑Fußball Hallenmasters'`);
  }
  if (!metaColumns.some(column => column.name === 'viewerDate')) {
    await run(`ALTER TABLE tournament_meta ADD COLUMN viewerDate TEXT DEFAULT '21./22.02.2026'`);
  }
  await run(`INSERT OR IGNORE INTO tournament_meta
    (id, yearLabel, timeHHMM, dur, brk, updatedAt)
    VALUES (1, NULL, NULL, NULL, NULL, datetime('now'))`);

  const festivalTable = await get(`SELECT name FROM sqlite_master WHERE type='table' AND name='festival_meta'`);
  if (!festivalTable) {
    await run('BEGIN IMMEDIATE');
    try {
      await run(`CREATE TABLE festival_meta (
        mode TEXT PRIMARY KEY CHECK (mode IN ('g1', 'g2')),
        settings TEXT NOT NULL, updatedAt TEXT
      )`);
      const row = await get(`SELECT yearLabel FROM tournament_meta WHERE id=1`);
      let legacy;
      try { legacy = JSON.parse(row?.yearLabel); } catch { legacy = null; }
      const festival = legacy && typeof legacy === 'object' && !Array.isArray(legacy) &&
        Object.keys(legacy).length === 1 && legacy.festival;
      if (festival && typeof festival === 'object' && !Array.isArray(festival) &&
          Object.keys(festival).length > 0 &&
          Object.keys(festival).every(key => ['g1', 'g2'].includes(key)) &&
          Object.values(festival).every(value => value && typeof value === 'object' && !Array.isArray(value))) {
        for (const [mode, settings] of Object.entries(festival)) {
          await run(`INSERT INTO festival_meta (mode, settings, updatedAt) VALUES (?, ?, datetime('now'))`,
            [mode, JSON.stringify(settings)]);
        }
        await run(`UPDATE tournament_meta SET yearLabel=NULL WHERE id=1`);
      }
      await run('COMMIT');
    } catch (error) {
      try { await run('ROLLBACK'); } catch (rollbackError) {
        console.error('Rollback der Festival-Migration fehlgeschlagen:', rollbackError);
      }
      throw error;
    }
  }
}

db.ready = opened.then(initialize);
module.exports = db;
