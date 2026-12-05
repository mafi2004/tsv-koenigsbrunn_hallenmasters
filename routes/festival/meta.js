// server/routes/festival/meta.js
// -----------------------------------------------------------------------------
// Festival-Meta-Einstellungen für g1 und g2.
// -----------------------------------------------------------------------------

const express = require('express');
const db = require('../../db');
const { appendOp, makeSnapshot } = require('../../utils/recovery');

module.exports = (ioF) => {
  const router = express.Router();

  // Festival-Meta laden
  function loadFestivalMeta(mode) {
    return new Promise((resolve, reject) => {
      db.get(
        `SELECT settings FROM festival_meta WHERE mode=?`,
        [mode],
        (err, row) => {
          if (err) return reject(err);

          try {
            resolve(row ? JSON.parse(row.settings) : {});
          } catch (error) {
            reject(error);
          }
        }
      );
    });
  }

  // Festival-Meta speichern
  function saveFestivalMeta(mode, meta, otherMeta) {
    return new Promise((resolve, reject) => {
      const now = new Date().toISOString();

      db.run(
        `
        INSERT INTO festival_meta (mode, settings, updatedAt)
        VALUES (?, ?, ?)
        ON CONFLICT(mode) DO UPDATE SET
          settings = excluded.settings,
          updatedAt = excluded.updatedAt
        `,
        [mode, JSON.stringify(meta), now],
        (err2) => {
          if (err2) return reject(err2);
          resolve({
            ok: true,
            updatedAt: now,
            festival: mode === 'g1' ? { g1: meta, g2: otherMeta } : { g1: otherMeta, g2: meta }
          });
        }
      );
    });
  }

  // Modus aus Base-URL extrahieren (g1 oder g2)
  function getMode(req) {
    return req.baseUrl.split('/').pop();
  }

  // GET /api/festival/g1/meta
  router.get('/meta', async (req, res) => {
    try {
      const mode = getMode(req);
      const meta = await loadFestivalMeta(mode);

      res.json({
        ok: true,
        festival: meta
      });

    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // POST /api/festival/g1/meta
  router.post('/meta', async (req, res) => {
    try {
      const mode = getMode(req);
      const fieldCount = Number(req.body?.fieldCount);
      const gameType = req.body?.gameType;
      const startTime    = req.body?.startTime;     // "HH:MM"
      const gameDuration = Number(req.body?.gameDuration); // Minuten
      const gameCount    = Number(req.body?.gameCount);    // Anzahl Spiele
      const ageGroup = req.body?.ageGroup;

      const newMeta = {};

      // Feldanzahl aktualisieren
      if (Number.isFinite(fieldCount) && fieldCount > 0) {
        newMeta.fieldCount = fieldCount;
      }

      // Spieltyp aktualisieren
      if (gameType === "3v3" || gameType === "5v5") {
        newMeta.gameType = gameType;
      }

      if (typeof startTime === "string" && startTime.length >= 4)
      newMeta.startTime = startTime;

      if (Number.isFinite(gameDuration) && gameDuration > 0)
        newMeta.gameDuration = gameDuration;

      if (Number.isFinite(gameCount) && gameCount > 0)
        newMeta.gameCount = gameCount;

      if (typeof ageGroup === "string")
        newMeta.ageGroup = ageGroup;

      if (!Object.keys(newMeta).length) {
        return res.status(400).json({ error: 'Keine gültigen Meta-Daten' });
      }

      const meta = {
        ...await loadFestivalMeta(mode),
        ...newMeta
      };

      const otherMeta = await loadFestivalMeta(mode === 'g1' ? 'g2' : 'g1');
      const saved = await saveFestivalMeta(mode, meta, otherMeta);

      try {
        await appendOp(db, `festival:${mode}:meta:update`, newMeta);
        await makeSnapshot(db);
      } catch (error) {
        console.error('Festival-Metadaten: Protokollierung fehlgeschlagen:', error);
      }

      ioF.emit('festival:meta:updated', { mode, ...newMeta });

      res.json(saved);

    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  return router;
};
