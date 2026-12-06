const request = require('supertest');
const { startTestServer } = require('../helpers/testServer');
const { spawnSync } = require('child_process');
const path = require('path');
const { io: connect } = require('socket.io-client');

let server;
let previousPassword;

beforeAll(async () => {
  previousPassword = process.env.ADMIN_PASSWORD;
  process.env.ADMIN_PASSWORD = 'integration-test-password';
  server = await startTestServer();
});
afterAll(async () => {
  if (server) await server.close();
  if (previousPassword === undefined) delete process.env.ADMIN_PASSWORD;
  else process.env.ADMIN_PASSWORD = previousPassword;
});

test('Viewer bleibt öffentlich, History und Administration sind geschützt', async () => {
  await request(server.app).get('/api/matches').expect(200);
  await request(server.app).get('/api/teams/statistics').expect(200);
  await request(server.app).get('/api/festival/g1/teams').expect(200);
  await request(server.app).get('/api/history/batches').expect(401);
  await request(server.app).get('/api/adminOps/snapshots').expect(401);
  await request(server.app).get('/api/adminOps/backup').expect(401);
  await request(server.app).patch('/api/meta/settings')
    .send({ viewerTitle: 'Test', viewerDate: '2027', yearLabel: 'U10' }).expect(401);
});

test('Anmeldung schützt Sitzungs-Cookie und Abmeldung widerruft es', async () => {
  await request(server.app).post('/api/auth/login').send({ password: 'wrong' }).expect(401);
  const login = await request(server.app).post('/api/auth/login')
    .send({ password: 'integration-test-password' }).expect(200);
  const cookie = login.headers['set-cookie'][0];
  expect(cookie).toMatch(/HttpOnly/i);
  expect(cookie).toMatch(/SameSite=Lax/i);
  const tampered = cookie.replace(/(hallenmasters_session=[a-f0-9])/, '$1f');
  await request(server.app).get('/api/auth/me').set('Cookie', tampered).expect(401);
  await request(server.app).get('/api/auth/me').set('Cookie', cookie).expect(200);
  await request(server.app).post('/api/teams').set('Cookie', cookie)
    .send({ name: 'Team', groupName: 'A' }).expect(200);
  await request(server.app).post('/api/auth/logout').set('Cookie', cookie).expect(200);
  await request(server.app).get('/api/auth/me').set('Cookie', cookie).expect(401);
});

test('alle registrierten Schreib-Routen erfordern eine Anmeldung', async () => {
  const paths = [];
  for (const layer of server.app._router.stack) {
    if (layer.route) {
      for (const method of Object.keys(layer.route.methods)) {
        if (!['get', 'head', 'options'].includes(method) && layer.route.path.startsWith('/admin/')) {
          paths.push([method, layer.route.path]);
        }
      }
    } else if (layer.name === 'router') {
      const prefix = layer.regexp.source.match(/^\^((?:\\\/[A-Za-z0-9_-]+)+)/);
      if (!prefix) throw new Error(`Unbekanntes Router-Muster: ${layer.regexp}`);
      const base = prefix[1].replace(/\\\//g, '/');
      if (base === '/api/auth') continue;
      for (const child of layer.handle.stack) {
        if (!child.route) continue;
        for (const method of Object.keys(child.route.methods)) {
          if (!['get', 'head', 'options'].includes(method)) {
            paths.push([method, (base + child.route.path).replace(/:[A-Za-z0-9_]+/g, '1')]);
          }
        }
      }
    }
  }
  expect(paths.length).toBeGreaterThan(20);
  for (const [method, url] of paths) await request(server.app)[method](url).send({}).expect(401);
});

test('Server startet ohne Admin-Passwort nicht', () => {
  const { ADMIN_PASSWORD, ...env } = process.env;
  const result = spawnSync(process.execPath, ['server.js'], {
    cwd: path.join(__dirname, '..', '..'), env: { ...env, DB_PATH: ':memory:' }, encoding: 'utf8', timeout: 10000
  });
  expect(result.status).not.toBe(0);
  expect(result.stderr).toContain('ADMIN_PASSWORD');
});

test('alte Passwortdatei ist nicht mehr öffentlich', async () => {
  await request(server.app).get('/admin_password.js').expect(404);
});

test('fremde Herkunft darf keine Anmeldung oder Schreibaktion auslösen', async () => {
  await request(server.app).post('/api/auth/login').set('Origin', 'https://evil.example')
    .send({ password: 'integration-test-password' }).expect(403);
  await request(server.app).get('/api/matches').set('Origin', 'https://evil.example').expect(403);
});

test('Socket-Verbindungen fremder Herkunft werden abgewiesen', async () => {
  const socket = connect(server.baseUrl + '/minis3', {
    reconnection: false, timeout: 2000, extraHeaders: { Origin: 'https://evil.example' }
  });
  try {
    await expect(new Promise((resolve, reject) => {
      socket.once('connect', resolve);
      socket.once('connect_error', reject);
    })).rejects.toThrow();
  } finally {
    socket.disconnect();
  }
});

test('HTTPS-Sitzungen setzen das Secure-Cookie hinter einem vertrauenswürdigen Proxy', async () => {
  const previous = server.app.get('trust proxy');
  server.app.set('trust proxy', 1);
  try {
    const login = await request(server.app).post('/api/auth/login')
      .set('X-Forwarded-Proto', 'https').send({ password: 'integration-test-password' }).expect(200);
    expect(login.headers['set-cookie'][0]).toMatch(/;\s*Secure/i);
  } finally {
    server.app.set('trust proxy', previous);
  }
});

test.each([
  ['/api/teams', { groupName: 'A' }],
  ['/api/minis5/teams', { groupName: 'A' }],
  ['/api/festival/g1/teams', {}]
])('Teamnamen in %s werden gekürzt und begrenzt', async (url, extra) => {
  const created = await server.agent.post(url).send({ ...extra, name: '  Testteam  ' }).expect(200);
  expect(created.body.name).toBe('Testteam');
  await server.agent.post(url).send({ ...extra, name: ' '.repeat(3) }).expect(400);
  await server.agent.post(url).send({ ...extra, name: 'x'.repeat(81) }).expect(400);
});

test('zu viele falsche Anmeldungen werden begrenzt', async () => {
  for (let i = 0; i < 5; i++) {
    await request(server.app).post('/api/auth/login').send({ password: 'wrong' }).expect(401);
  }
  await request(server.app).post('/api/auth/login')
    .send({ password: 'integration-test-password' }).expect(429);
});
