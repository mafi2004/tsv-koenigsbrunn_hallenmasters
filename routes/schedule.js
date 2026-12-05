const express = require('express');
const db = require('../db');
const { appendOp, makeSnapshot } = require('../utils/recovery');
const { addMinutesHHMM } = require('../utils/time');

module.exports = (io3) => {
  const router = express.Router();
  const all = (sql) => new Promise((resolve, reject) =>
    db.all(sql, (error, rows) => error ? reject(error) : resolve(rows)));
  const run = (sql, params = []) => new Promise((resolve, reject) =>
    db.run(sql, params, function (error) { error ? reject(error) : resolve(this); }));

  router.post('/recalculate', async (req, res) => {
    const { timeHHMM, dur: duration, brk: pause } = req.body?.schedule || {};
    const dur = Number(duration);
    const brk = Number(pause);
    if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(timeHHMM || '') ||
        duration == null || pause == null || !Number.isFinite(dur) || dur <= 0 ||
        !Number.isFinite(brk) || brk < 0) {
      return res.status(400).json({ error: 'Ungültige Startzeit, Dauer oder Pause im Schedule' });
    }

    try {
      const groups = (await all(`SELECT DISTINCT UPPER(TRIM(groupName)) AS g FROM teams
        WHERE mode='3v3' AND groupName IS NOT NULL AND TRIM(groupName) <> '' ORDER BY g`)).map(row => row.g);
      const active = (await all(`SELECT DISTINCT UPPER(groupName) AS g FROM matches WHERE mode='3v3'`)).map(row => row.g);
      const state = new Map((await all(`SELECT groupName, lastRound FROM group_state`))
        .map(row => [String(row.groupName).toUpperCase(), Number(row.lastRound || 1)]));
      if (!groups.length || !active.length) {
        return res.json({ success: true, info: 'Keine aktiven Gruppen, nichts zu tun.' });
      }

      await run('BEGIN IMMEDIATE');
      let updated = 0;
      try {
        for (const group of active) {
          const index = groups.indexOf(group);
          if (index < 0) continue;
          const slot = ((state.get(group) || 1) - 1) * groups.length + index;
          const result = await run(`UPDATE matches SET plannedStart=? WHERE UPPER(groupName)=? AND mode='3v3'`,
            [addMinutesHHMM(timeHHMM, slot * (dur + brk)), group]);
          updated += result.changes;
        }
        await run('COMMIT');
      } catch (error) {
        try { await run('ROLLBACK'); } catch (rollbackError) {
          console.error('Rollback des Zeitplans fehlgeschlagen:', rollbackError);
        }
        throw error;
      }

      try {
        await appendOp(db, 'schedule:recalc', { schedule: req.body.schedule });
        await makeSnapshot(db);
      } catch (error) {
        console.error('Zeitplan: Protokollierung fehlgeschlagen:', error);
      }
      io3.emit('schedule:recalculated');
      io3.emit('resultUpdate', { type: 'schedule:recalculated' });
      return res.json({ success: true, updated });
    } catch (error) {
      return res.status(500).json({ error: error.message });
    }
  });
  return router;
};
