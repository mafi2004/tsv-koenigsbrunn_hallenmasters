// server/routes/teams.js
// -----------------------------------------------------------------------------
// Diese Datei verwaltet alle Team-Operationen für den 3v3-Modus.
//
// Hauptaufgaben:
// - Alle Teams laden
// - Neues Team hinzufügen
// - Team löschen
// - Teamnamen ändern
// - Alle Teams löschen (inkl. Autoincrement-Reset)
// - Admin-Log + Snapshot erzeugen
// - Live-Events an Admin-UI und Viewer senden
//
// Die Teams sind Grundlage für Gruppenzuordnung, Spielplan und Reseed.
// -----------------------------------------------------------------------------

const express = require('express');
const db = require('../db');
const { appendOp, makeSnapshot } = require('../utils/recovery');
const { normalizeTeamName } = require('../utils/teamName');

module.exports = (io3) => {
  const router = express.Router();

  // ---------------------------------------------------------------------------
  // GET /api/teams
  // Liefert alle Teams im 3v3-Modus.
  // Wird vom Admin-Panel genutzt.
  // ---------------------------------------------------------------------------
  router.get('/', (req, res) => {
    db.all(
      `SELECT * FROM teams WHERE mode = '3v3'`,
      [],
      (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(rows);
      }
    );
  });

  router.get('/statistics', (req, res) => {
    db.all(`
      WITH results AS (
        SELECT groupName, round, field, teamA, teamB, winner, id, 1 AS current
        FROM matches WHERE mode='3v3'
        UNION ALL
        SELECT groupName, round, field, teamA, teamB, winner, id, 0 AS current
        FROM match_history WHERE mode='3v3'
      ), ranked AS (
        SELECT *, ROW_NUMBER() OVER (
          PARTITION BY UPPER(TRIM(groupName)), round, field
          -- Aktuelle Spiele und neuere Archive ersetzen ältere Einträge derselben Begegnung.
          ORDER BY current DESC, id DESC
        ) AS position
        FROM results
      )
      SELECT t.id, t.name, COUNT(r.winner) AS wins
      FROM teams t
      LEFT JOIN ranked r ON r.position=1 AND r.winner=t.id
        AND r.winner IN (r.teamA, r.teamB)
      WHERE t.mode='3v3'
      GROUP BY t.id, t.name
    `, (err, rows) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json(rows);
    });
  });

  // ---------------------------------------------------------------------------
  // POST /api/teams
  // Fügt ein neues Team hinzu.
  //
  // Body:
  //   { name, groupName }
  //
  // Ablauf:
  // - Name validieren
  // - Team einfügen
  // - Admin-Log + Snapshot
  // - Live-Event senden
  // ---------------------------------------------------------------------------
  router.post('/', async (req, res) => {
    const { groupName } = req.body;
    const name = normalizeTeamName(req.body.name);

    if (!name) {
      return res.status(400).json({ error: 'Teamname muss 1 bis 80 Zeichen enthalten.' });
    }

    const grp = groupName ? String(groupName).trim().toUpperCase() : null;

    db.run(
      `INSERT INTO teams (name, groupName, mode) VALUES (?, ?, '3v3')`,
      [name, grp],
      async function (err) {
        if (err) return res.status(500).json({ error: err.message });

        // Admin-Log + Snapshot
        try {
          await appendOp(db, 'team:add', { id: this.lastID, name, groupName: grp });
          await makeSnapshot(db);
        } catch {}

        io3.emit("teams:updated");

        res.json({ id: this.lastID, name, groupName: grp });
      }
    );
  });

  // ---------------------------------------------------------------------------
  // DELETE /api/teams/:id
  // Löscht ein einzelnes Team.
  //
  // Ablauf:
  // - Team löschen
  // - Admin-Log + Snapshot
  // - Live-Event senden
  // ---------------------------------------------------------------------------
  router.delete('/:id', (req, res) => {
    const id = Number(req.params.id);

    db.run(
      `DELETE FROM teams WHERE id = ? AND mode = '3v3'`,
      [id],
      async function (err) {
        if (err) return res.status(500).json({ error: err.message });

        try {
          await appendOp(db, 'team:del', { id });
          await makeSnapshot(db);
        } catch {}

        io3.emit("teams:updated");

        res.json({ success: true, deletedId: id });
      }
    );
  });

  // ---------------------------------------------------------------------------
  // PATCH /api/teams/:id
  // Ändert den Namen eines Teams.
  //
  // Body:
  //   { name }
  //
  // Ablauf:
  // - Validierung
  // - UPDATE teams
  // - Live-Event senden
  // ---------------------------------------------------------------------------
  router.patch('/:id', async (req, res) => {
    try {
      const id = Number(req.params.id);
      const name = normalizeTeamName(req.body.name);

      if (!id || !name) {
        return res.status(400).json({ ok: false, msg: 'Ungültige Daten.' });
      }

      await new Promise((resolve, reject) => db.run(
        `UPDATE teams SET name = ? WHERE id = ? AND mode='3v3'`,
        [name, id], error => error ? reject(error) : resolve()
      ));

      if (io3) {
        io3.emit('teams:updated', { id, name });
      }

      res.json({ ok: true });
    } catch (err) {
      console.error('PATCH /teams/:id Fehler:', err);
      res.status(500).json({ ok: false, msg: err.message });
    }
  });

  // ---------------------------------------------------------------------------
  // DELETE /api/teams
  // Löscht ALLE Teams im 3v3-Modus.
  //
  // Ablauf:
  // - DELETE FROM teams
  // - Autoincrement zurücksetzen (sqlite_sequence)
  // - Admin-Log + Snapshot
  // - Live-Event senden
  // ---------------------------------------------------------------------------
  router.delete('/', (req, res) => {
    db.run(
      `DELETE FROM teams WHERE mode = '3v3'`,
      [],
      async function (err) {
        if (err) return res.status(500).json({ error: err.message });

        db.run(
          `DELETE FROM sqlite_sequence WHERE name = 'teams'`,
          [],
          async () => {
            try {
              await appendOp(db, 'team:delAll', {});
              await makeSnapshot(db);
            } catch {}

            io3.emit("teams:updated");

            res.json({ ok: true, deletedAll: true });
          }
        );
      }
    );
  });

  return router;
};
