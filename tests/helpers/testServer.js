const fs = require('fs');
const os = require('os');
const path = require('path');
const request = require('supertest');

async function startTestServer() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hallenmasters-test-'));
  const previous = { DB_PATH: process.env.DB_PATH, DATA_DIR: process.env.DATA_DIR, ADMIN_PASSWORD: process.env.ADMIN_PASSWORD };
  process.env.DB_PATH = path.join(dir, 'tournament.db');
  process.env.DATA_DIR = dir;
  process.env.ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'integration-test-password';

  const { app, server, io } = require('../../server');
  const db = require('../../db');
  await db.ready;
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const agent = request.agent(app);
  await agent.post('/api/auth/login').send({ password: process.env.ADMIN_PASSWORD }).expect(200);

  return {
    app,
    agent,
    db,
    dir,
    baseUrl: `http://127.0.0.1:${server.address().port}`,
    async close() {
      await new Promise(resolve => io.close(resolve));
      await new Promise((resolve, reject) => db.close(error => error ? reject(error) : resolve()));
      for (const [name, value] of Object.entries(previous)) {
        if (value === undefined) delete process.env[name];
        else process.env[name] = value;
      }
      fs.rmSync(dir, { recursive: true, force: true });
    }
  };
}

module.exports = { startTestServer };
