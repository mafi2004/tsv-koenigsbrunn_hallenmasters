// server/routes/minis5/matches.js
// -----------------------------------------------------------------------------
// API-Routen für den 5v5-Spielbetrieb.
//
// Hauptaufgaben:
// - Alle 5v5-Matches laden
// - Alle 5v5-Matches löschen
// - Spielplan generieren (Round-Robin für Gruppen A und B)
// - Ergebnisse aktualisieren
// - Live-Events an den 5v5-Viewer senden
//
// Diese Datei ist das zentrale Backend-Modul für den 5v5-Modus.
// -----------------------------------------------------------------------------

const express = require('express');
const db = require('../../db');
const { generateScheduleForGroups } = require('./generator');

module.exports = function(io5) {
  const router = express.Router();

  /* -------------------------------------------------------------------------
     GET /api/minis5/matches
     Liefert alle 5v5-Matches inkl. Teamnamen.
     Sortierung: Reihenfolge der generierten Spiele
  ------------------------------------------------------------------------- */
  router.get('/', (req, res) => {
    db.all(
      `SELECT m.*, 
              ta.name AS teamA_name,
              tb.name AS teamB_name
       FROM matches m
       LEFT JOIN teams ta ON ta.id = m.teamA
       LEFT JOIN teams tb ON tb.id = m.teamB
       WHERE m.mode='5v5'
       ORDER BY m.id`,
      (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(rows);
      }
    );
  });

  /* -------------------------------------------------------------------------
     DELETE /api/minis5/matches
     Löscht alle 5v5-Matches.
     Sendet danach ein Live-Event.
  ------------------------------------------------------------------------- */
  router.delete('/', (req, res) => {
    db.run(
      `DELETE FROM matches WHERE mode='5v5'`,
      function (err) {
        if (err) return res.status(500).json({ error: err.message });

        io5.emit('matches:updated');
        res.json({ ok: true });
      }
    );
  });

  /* -------------------------------------------------------------------------
     POST /api/minis5/matches/generate
     Erzeugt den kompletten 5v5-Spielplan.

     Ablauf:
     1) Schedule validieren
     2) Teams für A und B laden (je 6 Teams erforderlich)
     3) Round-Robin-Spielplan generieren
     4) Alte Matches löschen
     5) Neue Matches einfügen
     6) Live-Event senden
  ------------------------------------------------------------------------- */
  router.post('/generate', async (req, res) => {
    const { timeHHMM, dur, brk } = req.body;

    if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(timeHHMM || '') ||
        dur == null || brk == null || !Number.isFinite(Number(dur)) ||
        !Number.isFinite(Number(brk)) || Number(dur) <= 0 || Number(brk) < 0) {
      return res.status(400).json({ error: "Missing schedule parameters" });
    }

    const all = (sql) => new Promise((resolve, reject) =>
      db.all(sql, (err, rows) => err ? reject(err) : resolve(rows)));
    const run = (sql, params = []) => new Promise((resolve, reject) =>
      db.run(sql, params, err => err ? reject(err) : resolve()));
    try {
      const teams = await all(`SELECT * FROM teams WHERE mode='5v5' ORDER BY groupName, id`);
      const groupA = teams.filter(t => t.groupName === 'A').map(t => t.id);
      const groupB = teams.filter(t => t.groupName === 'B').map(t => t.id);

      if (groupA.length !== 6 || groupB.length !== 6) {
        return res.status(400).json({
          error: "Für 5v5 müssen beide Gruppen exakt 6 Teams enthalten."
        });
      }

      const schedule = { timeHHMM, dur, brk };
      const matches = generateScheduleForGroups(groupA, groupB, schedule);

      await run('BEGIN IMMEDIATE');
      try {
        await run(`DELETE FROM matches WHERE mode='5v5'`);
        for (const m of matches) {
          await run(`
            INSERT INTO matches
            (teamA, teamB, groupName, round, field, scoreA, scoreB, winner, plannedStart, mode)
            VALUES (?, ?, ?, ?, ?, NULL, NULL, NULL, ?, '5v5')
          `, [m.teamA, m.teamB, m.groupName, m.round, m.field, m.plannedStart]);
        }
        await run('COMMIT');
      } catch (error) {
        try { await run('ROLLBACK'); } catch (rollbackError) {
          console.error('Rollback des 5v5-Spielplans fehlgeschlagen:', rollbackError);
        }
        throw error;
      }
      io5.emit('matches:updated');
      res.json({ ok: true, inserted: matches.length });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  /* -------------------------------------------------------------------------
     POST /api/minis5/matches/updateResult
     Aktualisiert das Ergebnis eines 5v5-Matches.

     Body:
       { id, scoreA, scoreB }

     winner:
       - 'A' wenn scoreA > scoreB
       - 'B' wenn scoreB > scoreA
       - null bei Gleichstand oder fehlenden Werten
  ------------------------------------------------------------------------- */
  router.post('/updateResult', (req, res) => {
    const { id, scoreA, scoreB } = req.body;

    if (!id) return res.status(400).json({ error: "Missing match id" });

    let winner = null;
    if (scoreA != null && scoreB != null) {
      if (Number(scoreA) > Number(scoreB)) winner = 'A';
      if (Number(scoreB) > Number(scoreA)) winner = 'B';
    }

    db.run(
      `UPDATE matches
       SET scoreA=?, scoreB=?, winner=?
       WHERE id=? AND mode='5v5'`,
      [scoreA, scoreB, winner, id],
      function (err) {
        if (err) return res.status(500).json({ error: err.message });

        io5.emit('matches:updated');
        res.json({ ok: true });
      }
    );
  });

  return router;
};
