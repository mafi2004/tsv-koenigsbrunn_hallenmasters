// server/utils/recovery.js
// -----------------------------------------------------------------------------
// Diese Datei stellt alle Funktionen bereit, die für das Recovery-System
// des Turniers verantwortlich sind.
//
// Hauptaufgaben:
// - appendOp:   Admin-Operationen in admin_ops protokollieren
// - makeSnapshot: Snapshot der Turnierdaten erzeugen
// - readSnapshotData / restoreSnapshotData: Daten für Sicherungsdateien lesen
//   und wieder einspielen
// - restoreFromSnapshot: Snapshot wiederherstellen (atomar, mit Transaktion)
// - SNAP_DIR: Speicherort aller Snapshots
//
// Snapshots werden als JSON-Dateien abgelegt und enthalten alle relevanten
// Turnierdaten, um den Zustand exakt wiederherstellen zu können.
// -----------------------------------------------------------------------------

const fs = require('fs');
const path = require('path');
const { randomUUID } = require('crypto');

const SNAP_DIR = path.join(process.env.DATA_DIR || process.cwd(), 'logs', 'snapshots');

// ---------------------------------------------------------------------------
// ensureDir(path)
// Legt ein Verzeichnis rekursiv an, falls es nicht existiert.
// ---------------------------------------------------------------------------
function ensureDir(p) {
  if (!fs.existsSync(p)) fs.mkdirSync(p, { recursive: true });
}

// ---------------------------------------------------------------------------
// appendOp(db, op, payloadObj)
// Protokolliert eine Admin-Operation in admin_ops.
//
// Parameter:
// - op: Name der Operation (z. B. "team:add", "funino:reset")
// - payloadObj: beliebige Zusatzdaten (werden als JSON gespeichert)
//
// Rückgabe: Promise mit lastID des Eintrags
// ---------------------------------------------------------------------------
function appendOp(db, op, payloadObj) {
  return new Promise((resolve, reject) => {
    const ts = new Date().toISOString();
    const payload = JSON.stringify(payloadObj || {});
    db.run(
      `INSERT INTO admin_ops (ts, op, payload, status)
       VALUES (?, ?, ?, 'COMMITTED')`,
      [ts, op, payload],
      function (err) {
        if (err) return reject(err);
        resolve(this.lastID);
      }
    );
  });
}

// ---------------------------------------------------------------------------
// readSnapshotData(db)
// Liest die Turnierdaten aller Module, ohne eine Datei zu schreiben.
// Dient als Inhalt für Snapshots und herunterladbare Sicherungsdateien.
// ---------------------------------------------------------------------------
async function readSnapshotData(db) {
  const readAll = (sql) =>
    new Promise((resolve, reject) =>
      db.all(sql, [], (err, rows) => (err ? reject(err) : resolve(rows)))
    );

  return {
    ts: new Date().toISOString(),
    teams:       await readAll(`SELECT * FROM teams ORDER BY id ASC`),
    matches:     await readAll(`SELECT * FROM matches ORDER BY id ASC`),
    group_state: await readAll(`SELECT * FROM group_state ORDER BY groupName ASC`),
    match_history: await readAll(`SELECT * FROM match_history ORDER BY id ASC`),
    tournament_meta: await readAll(`SELECT * FROM tournament_meta ORDER BY id ASC`),
    festival_meta: await readAll(`SELECT * FROM festival_meta ORDER BY mode ASC`),
    minis5_tournament: await readAll(`SELECT * FROM minis5_tournament ORDER BY id ASC`)
  };
}

// ---------------------------------------------------------------------------
// makeSnapshot(db)
// Erzeugt einen vollständigen Snapshot der Turnierdaten.
//
// Snapshot enthält:
// - teams
// - matches
// - group_state, match_history, tournament_meta, festival_meta
//
// Ablauf:
// 1) Snapshot-Verzeichnis sicherstellen
// 2) Daten aus DB lesen
// 3) JSON-Datei schreiben
// 4) Eintrag in admin_snapshots erzeugen
//
// Rückgabe: { path, ts }
// ---------------------------------------------------------------------------
async function makeSnapshot(db) {
  ensureDir(SNAP_DIR);

  const data = await readSnapshotData(db);
  const tsIso = data.ts;
  const safeTs = tsIso.replace(/[:.]/g, '-');
  const filePath = path.join(SNAP_DIR, `snapshot-${safeTs}-${randomUUID()}.json`);

  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), { encoding: 'utf8', flag: 'wx' });

  await new Promise((resolve, reject) =>
    db.run(
      `INSERT INTO admin_snapshots (ts, path) VALUES (?, ?)`,
      [tsIso, filePath],
      function (err) {
        if (err) return reject(err);
        resolve(this.lastID);
      }
    )
  );

  return { path: filePath, ts: tsIso };
}

function invalidSnapshot(message) {
  return Object.assign(new Error(message), { code: 'INVALID_SNAPSHOT' });
}

// ---------------------------------------------------------------------------
// restoreSnapshotData(db, data)
// Stellt Snapshot-Daten vollständig wieder her, etwa aus einer Snapshot-Datei
// oder einer hochgeladenen Sicherungsdatei.
//
// Ablauf (atomar):
// 1) BEGIN IMMEDIATE
// 2) Enthaltene Turniertabellen löschen
// 3) Daten aus Snapshot einfügen (mit festen IDs!)
// 4) COMMIT
//
// Bei Fehler: ROLLBACK
// ---------------------------------------------------------------------------
async function restoreSnapshotData(db, data) {
  const columns = {
    teams: ['id', 'name', 'groupName', 'mode', 'wins', 'field'],
    matches: ['id', 'teamA', 'teamB', 'groupName', 'round', 'field', 'scoreA', 'scoreB', 'winner', 'plannedStart', 'mode'],
    group_state: ['groupName', 'lastRound'],
    match_history: ['id', 'batchId', 'groupName', 'round', 'field', 'teamA', 'teamB', 'scoreA', 'scoreB', 'winner', 'plannedStart', 'originalMatchId', 'mode', 'archivedAt'],
    tournament_meta: ['id', 'yearLabel', 'timeHHMM', 'dur', 'brk', 'updatedAt', 'viewerTitle', 'viewerDate'],
    festival_meta: ['mode', 'settings', 'updatedAt'],
    minis5_tournament: ['id', 'tournamentId', 'data', 'updatedAt']
  };
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw invalidSnapshot('Ungültiger Snapshot');
  }
  for (const table of Object.keys(columns)) {
    if (['teams', 'matches', 'group_state'].includes(table) || table in data) {
      if (!Array.isArray(data[table]) || data[table].some(row => !row || typeof row !== 'object' || Array.isArray(row))) {
        throw invalidSnapshot(`Ungültige Snapshot-Tabelle: ${table}`);
      }
    }
  }

  const begin    = () => new Promise((resolve, reject) => db.run(`BEGIN IMMEDIATE`, (err) => (err ? reject(err) : resolve())));
  const run      = (sql, params=[]) => new Promise((resolve, reject) => db.run(sql, params, (err) => (err ? reject(err) : resolve())));
  const commit   = () => new Promise((resolve, reject) => db.run(`COMMIT`, (err) => (err ? reject(err) : resolve())));
  const rollback = () => new Promise((resolve, reject) => db.run(`ROLLBACK`, (err) => (err ? reject(err) : resolve())));

  await begin();
  try {
    for (const table of Object.keys(columns)) {
      if (!(table in data)) continue;
      await run(`DELETE FROM ${table}`);
      for (const row of data[table]) {
        const present = columns[table].filter(column => Object.hasOwn(row, column));
        if (!present.length) throw invalidSnapshot(`Ungültiger Eintrag in ${table}`);
        if (present.some(column => row[column] !== null && typeof row[column] === 'object')) {
          throw invalidSnapshot(`Ungültiger Wert in ${table}`);
        }
        await run(`INSERT INTO ${table} (${present.join(', ')}) VALUES (${present.map(() => '?').join(', ')})`,
          present.map(column => row[column]));
      }
    }

    await commit();
  } catch (e) {
    try { await rollback(); } catch (rollbackError) {
      console.error('Rollback der Wiederherstellung fehlgeschlagen:', rollbackError);
    }
    throw e;
  }
}

// restoreFromSnapshot(db, snapPath): liest eine Snapshot-Datei und stellt sie wieder her.
async function restoreFromSnapshot(db, snapPath) {
  return restoreSnapshotData(db, JSON.parse(fs.readFileSync(snapPath, 'utf8')));
}

module.exports = {
  appendOp, makeSnapshot, readSnapshotData, restoreFromSnapshot, restoreSnapshotData, SNAP_DIR
};
