const express = require('express');
const db = require('../../db');
const { normalizeTournament } = require('../../utils/minis5Tournament');

const MAX_BYTES = 2 * 1024 * 1024;

module.exports = function (io) {
  const router = express.Router();
  let refreshing = false;

  router.get('/', (req, res) => {
    db.get('SELECT tournamentId, data, updatedAt FROM minis5_tournament WHERE id=1', (error, row) => {
      if (error) return res.status(500).json({ error: 'Turnierdaten konnten nicht gelesen werden.' });
      res.set('Cache-Control', 'no-store');
      if (!row) return res.json({ tournament: null });
      try {
        res.json({ tournamentId: row.tournamentId, updatedAt: row.updatedAt, tournament: JSON.parse(row.data) });
      } catch (parseError) {
        console.error('Gespeicherte Turnierdaten sind ungültig:', parseError);
        res.status(500).json({ error: 'Gespeicherte Turnierdaten sind ungültig.' });
      }
    });
  });

  router.post('/refresh', async (req, res) => {
    const tournamentId = req.body && typeof req.body.tournamentId === 'string' ? req.body.tournamentId.trim() : '';
    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(tournamentId)) {
      return res.status(400).json({ error: 'Bitte eine gültige Turnier-ID eingeben.' });
    }
    if (refreshing) return res.status(409).json({ error: 'Ein Turnierabruf läuft bereits.' });
    refreshing = true;
    try {
      const url = `https://www.meinturnierplan.de/json/json.php?id=${encodeURIComponent(tournamentId)}`;
      const response = await fetch(url, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(15000),
        redirect: 'error'
      });
      if (!response.ok || !response.body) throw new Error(`Anbieter antwortet mit HTTP ${response.status}.`);
      const reader = response.body.getReader();
      const chunks = [];
      let size = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > MAX_BYTES) {
          await reader.cancel();
          throw new Error('Die Antwort des Anbieters ist zu groß.');
        }
        chunks.push(Buffer.from(value));
      }
      const source = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      const tournament = normalizeTournament(source);
      const updatedAt = new Date().toISOString();
      await new Promise((resolve, reject) => db.run(
        `INSERT INTO minis5_tournament (id, tournamentId, data, updatedAt) VALUES (1, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET tournamentId=excluded.tournamentId, data=excluded.data, updatedAt=excluded.updatedAt`,
        [tournamentId, JSON.stringify(tournament), updatedAt],
        error => error ? reject(error) : resolve()
      ));
      io.emit('tournament:updated');
      res.json({ tournamentId, updatedAt, tournament });
    } catch (error) {
      console.error('Turnierabruf fehlgeschlagen:', error);
      const status = error.code && error.code.startsWith('SQLITE_') ? 500 : 502;
      const certificateError = error.cause && ['SELF_SIGNED_CERT_IN_CHAIN', 'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
        'UNABLE_TO_GET_ISSUER_CERT_LOCALLY'].includes(error.cause.code);
      const detail = certificateError ? ' Das TLS-Zertifikat des Anbieters konnte nicht geprüft werden.' : '';
      res.status(status).json({ error: `Turnier konnte nicht aktualisiert werden. Der letzte Stand bleibt erhalten.${detail}` });
    } finally {
      refreshing = false;
    }
  });

  return router;
};
