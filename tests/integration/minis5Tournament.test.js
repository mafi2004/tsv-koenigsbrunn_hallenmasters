const request = require('supertest');
const { startTestServer } = require('../helpers/testServer');
const { tournamentFixture } = require('../helpers/tournamentFixture');

let server;
let originalFetch;

function providerResponse(data) {
  const body = Buffer.from(JSON.stringify(data));
  let sent = false;
  return {
    ok: true, status: 200,
    body: { getReader: () => ({
      read: async () => {
        if (sent) return { done: true };
        sent = true;
        return { done: false, value: body };
      }
    }) }
  };
}

beforeAll(async () => {
  server = await startTestServer();
  originalFetch = global.fetch;
});
afterAll(async () => {
  global.fetch = originalFetch;
  if (server) await server.close();
});

test('manueller Admin-Abruf speichert eine getrennte Momentaufnahme und sichert sie', async () => {
  global.fetch = jest.fn().mockResolvedValue(providerResponse(tournamentFixture()));
  await request(server.app).post('/api/minis5/tournament/refresh').send({ tournamentId: 'test123' }).expect(401);
  await server.agent.post('/api/minis5/tournament/refresh').send({ tournamentId: 'https://example.com' }).expect(400);
  expect(global.fetch).not.toHaveBeenCalled();

  await server.agent.post('/api/minis5/teams').send({ name: 'Vorhandenes Team', groupName: 'A' }).expect(200);
  const response = await server.agent.post('/api/minis5/tournament/refresh').send({ tournamentId: 'test123' }).expect(200);
  expect(response.body.tournament.matches).toHaveLength(3);
  expect(response.body.updatedAt).toBeTruthy();
  expect(global.fetch).toHaveBeenCalledTimes(1);
  const publicView = await request(server.app).get('/api/minis5/tournament').expect(200);
  expect(publicView.body).toEqual(response.body);
  expect(global.fetch).toHaveBeenCalledTimes(1);
  expect((await server.agent.get('/api/minis5/teams')).body[0].name).toBe('Vorhandenes Team');

  const backup = (await server.agent.get('/api/adminOps/backup').expect(200)).body;
  await server.agent.post('/admin/reset-5v5').expect(200);
  expect((await request(server.app).get('/api/minis5/tournament')).body.tournament.name).toBe('Testturnier');
  await server.agent.post('/admin/reset-all').expect(200);
  expect((await request(server.app).get('/api/minis5/tournament')).body.tournament).toBeNull();
  await server.agent.post('/api/adminOps/restore').send(backup).expect(200);
  expect((await request(server.app).get('/api/minis5/tournament')).body).toEqual(response.body);
});

test('ein fehlgeschlagener Abruf überschreibt den letzten Stand nicht', async () => {
  global.fetch = jest.fn().mockResolvedValue(providerResponse(tournamentFixture()));
  await server.agent.post('/api/minis5/tournament/refresh').send({ tournamentId: 'test123' }).expect(200);
  const before = (await request(server.app).get('/api/minis5/tournament').expect(200)).body;
  global.fetch = jest.fn().mockResolvedValue(providerResponse({ name: 'Ungültig' }));
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  try {
    await server.agent.post('/api/minis5/tournament/refresh').send({ tournamentId: 'another' }).expect(502);
    expect((await request(server.app).get('/api/minis5/tournament').expect(200)).body).toEqual(before);
  } finally {
    log.mockRestore();
  }
});
