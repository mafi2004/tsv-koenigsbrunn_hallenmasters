const fs = require('fs');
const path = require('path');

const dataDir = path.resolve(process.env.DATA_DIR || path.join(__dirname, '..', '.local'));
const dbPath = path.resolve(process.env.DB_PATH || path.join(dataDir, 'tournament.db'));
const relativeDbPath = path.relative(dataDir, dbPath);
const trackedDbPath = path.resolve(__dirname, '..', 'tournament.db');
const samePath = process.platform === 'win32'
  ? dbPath.toLowerCase() === trackedDbPath.toLowerCase()
  : dbPath === trackedDbPath;
if (!relativeDbPath || relativeDbPath === '..' || relativeDbPath.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relativeDbPath) || samePath) {
  throw new Error('Die lokale Datenbank muss innerhalb von DATA_DIR und außerhalb der versionierten tournament.db liegen.');
}
fs.mkdirSync(dataDir, { recursive: true });
process.env.DATA_DIR = dataDir;
process.env.DB_PATH = dbPath;
const usingDefaultPassword = !process.env.ADMIN_PASSWORD;
process.env.ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'lokal-nur-entwicklung';

const { app, server } = require('../server');
const db = require('../db');
const port = process.env.PORT || 3001;

app.get('/__local/status', (req, res) => {
  res.json({ service: 'hallenmasters-local' });
});

db.ready.then(() => {
  server.listen(port, '127.0.0.1', () => {
    console.log(`Lokaler Server: http://127.0.0.1:${server.address().port}`);
    console.log(`Datenbank: ${process.env.DB_PATH}`);
    console.log(`Datenverzeichnis: ${dataDir}`);
    if (usingDefaultPassword) console.log('Lokales Entwicklungspasswort: lokal-nur-entwicklung');
  });
}).catch((error) => {
  console.error('Datenbankinitialisierung fehlgeschlagen:', error);
  process.exitCode = 1;
});
