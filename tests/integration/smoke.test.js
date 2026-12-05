const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { promisify } = require('util');
const request = require('supertest');
const { io: connect } = require('socket.io-client');
const { startTestServer } = require('../helpers/testServer');

let testServer;

beforeAll(async () => { testServer = await startTestServer(); });
afterAll(async () => { if (testServer) await testServer.close(); });

test.each([
  '/', '/config.html', '/3v3/admin', '/3v3/viewer', '/5v5/admin.html', '/5v5/viewer.html',
  '/festival/g1/admin', '/festival/g1/viewer', '/festival/g2/admin', '/festival/g2/viewer',
  '/api/teams', '/api/matches', '/api/meta', '/api/funino',
  '/api/history/batches', '/api/adminOps/ops', '/api/adminOps/snapshots',
  '/api/minis5/teams', '/api/minis5/matches',
  '/api/festival/g1/teams', '/api/festival/g1/matches', '/api/festival/g1/meta',
  '/api/festival/g2/teams', '/api/festival/g2/matches', '/api/festival/g2/meta',
  '/api/qr?text=test'
])('%s antwortet', async (url) => {
  await request(testServer.app).get(url).expect(200);
});

test.each(['/minis3', '/minis5', '/festival_g1', '/festival_g2'])(
  'Socket-Handshake für %s', async (namespace) => {
    const socket = connect(testServer.baseUrl + namespace, { reconnection: false, timeout: 3000 });
    try {
      await new Promise((resolve, reject) => {
        socket.once('connect', resolve);
        socket.once('connect_error', reject);
      });
    } finally {
      socket.disconnect();
    }
  }
);

test('Seed verweigert einen normalen Server ohne lokale Kennzeichnung', async () => {
  const port = new URL(testServer.baseUrl).port;
  await expect(promisify(execFile)(process.execPath, ['scripts/seed.js'], {
    cwd: path.join(__dirname, '..', '..'),
    env: { ...process.env, PORT: port }
  })).rejects.toMatchObject({ code: 1 });
  const response = await request(testServer.app).get('/api/teams').expect(200);
  expect(response.body).toEqual([]);
});

test('Teamänderung speichert Snapshot im isolierten Datenverzeichnis', async () => {
  await request(testServer.app).post('/api/teams').send({ name: 'Testteam', groupName: 'A' }).expect(200);
  const response = await request(testServer.app).get('/api/teams').expect(200);
  expect(response.body.map(team => team.name)).toContain('Testteam');
  const snapshots = fs.readdirSync(path.join(testServer.dir, 'logs', 'snapshots'));
  expect(snapshots.some(file => file.endsWith('.json'))).toBe(true);
});

test('History-Protokoll wird im isolierten Datenverzeichnis geschrieben', async () => {
  await new Promise((resolve, reject) => testServer.db.run(
    `INSERT INTO match_history (groupName, round, field, teamA, teamB, mode) VALUES ('A', 1, 1, 1, 2, '3v3')`,
    error => error ? reject(error) : resolve()
  ));
  await request(testServer.app).patch('/api/history/1/winner').send({ winner: 1 }).expect(200);
  expect(fs.readFileSync(path.join(testServer.dir, 'logs', 'admin.log'), 'utf8')).toContain('HISTORY_UPDATE');
});
