const { io: connect } = require('socket.io-client');
const { startTestServer } = require('../helpers/testServer');
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

let server;
let makeSnapshot;
let restoreFromSnapshot;
const run = (sql, params = []) => new Promise((resolve, reject) =>
  server.db.run(sql, params, function (error) {
    if (error) reject(error);
    else resolve(this);
  }));
const all = (sql, params = []) => new Promise((resolve, reject) =>
  server.db.all(sql, params, (error, rows) => error ? reject(error) : resolve(rows)));

beforeAll(async () => {
  server = await startTestServer();
  ({ makeSnapshot, restoreFromSnapshot } = require('../../utils/recovery'));
});
afterAll(async () => { if (server) await server.close(); });
beforeEach(async () => {
  for (const table of ['matches', 'teams', 'group_state', 'match_history']) {
    await run(`DELETE FROM ${table}`);
  }
});

test('3v3-Gruppenstart und History bleiben auf ihren Modus beschränkt', async () => {
  for (let i = 0; i < 6; i++) {
    await run(`INSERT INTO teams (name, groupName, mode) VALUES (?, 'A', '5v5')`, [`5-${i}`]);
    await run(`INSERT INTO teams (name, groupName, mode) VALUES (?, 'A', '3v3')`, [`3-${i}`]);
  }
  await run(`INSERT INTO teams (name, groupName, mode) VALUES ('fremd', '0', '5v5')`);
  const started = await server.agent.post('/api/matches/start/A')
    .send({ schedule: { timeHHMM: '09:00', dur: 10, brk: 0 } }).expect(200);
  expect(started.body.plannedStart).toBe('09:00');
  const games = await all(`SELECT t.mode FROM matches m JOIN teams t ON t.id=m.teamA WHERE m.mode='3v3'`);
  expect(games).toHaveLength(3);
  expect(games.every(game => game.mode === '3v3')).toBe(true);

  const other = await run(`INSERT INTO match_history (batchId, groupName, round, teamA, teamB, mode) VALUES ('other', 'A', 1, 1, 2, '5v5')`);
  expect((await server.agent.get('/api/history/batches').expect(200)).body).toEqual([]);
  await server.agent.patch(`/api/history/${other.lastID}/winner`).send({ winner: 1 }).expect(404);
  await server.agent.delete('/api/matches/reset').expect(200);
  expect(await all(`SELECT id FROM match_history WHERE id=?`, [other.lastID])).toHaveLength(1);
});

test('3v3-Statistik zählt aktuelle und archivierte Siege ohne doppelte Runden', async () => {
  await run(`INSERT INTO teams (id, name, groupName, mode) VALUES
    (1, 'Anna', 'A', '3v3'), (2, 'Berta', 'A', '3v3'),
    (3, 'Celia', 'A', '3v3'), (4, 'Andere', 'A', '5v5')`);
  await run(`INSERT INTO match_history (groupName, round, field, teamA, teamB, winner, mode) VALUES
    ('A', 1, 1, 1, 2, 1, '3v3'), ('A', 1, 1, 1, 2, 2, '3v3'),
    ('A', 2, 1, 1, 2, 1, '3v3'), ('A', 3, 1, 1, 2, 2, '3v3'),
    ('A', 4, 1, 1, 2, 2, '5v5')`);
  await run(`INSERT INTO matches (groupName, round, field, teamA, teamB, winner, mode) VALUES
    ('A', 3, 1, 1, 2, 1, '3v3'), ('A', 3, 2, 2, 3, NULL, '3v3'),
    ('A', 4, 1, 1, 2, 2, '5v5')`);
  const stats = async () => (await server.agent.get('/api/teams/statistics').expect(200)).body
    .sort((a, b) => a.id - b.id);
  expect(await stats()).toEqual([
    { id: 1, name: 'Anna', wins: 2 },
    { id: 2, name: 'Berta', wins: 1 },
    { id: 3, name: 'Celia', wins: 0 }
  ]);
  const latest = (await all(`SELECT MAX(id) AS id FROM match_history WHERE mode='3v3' AND round=1`))[0].id;
  await server.agent.patch(`/api/history/${latest}/winner`).send({ winner: 1 }).expect(200);
  expect(await stats()).toEqual([
    { id: 1, name: 'Anna', wins: 3 },
    { id: 2, name: 'Berta', wins: 0 },
    { id: 3, name: 'Celia', wins: 0 }
  ]);
});

test('Festival-Metadaten und 3v3-Jahrgang bleiben unabhängig', async () => {
  await server.agent.post('/api/festival/g1/meta').send({ ageGroup: 'U8' }).expect(200);
  const saved = await server.agent.post('/api/festival/g2/meta').send({ ageGroup: 'U9' }).expect(200);
  expect(saved.body.festival).toMatchObject({ g1: { ageGroup: 'U8' }, g2: { ageGroup: 'U9' } });
  await server.agent.post('/api/meta').send({ yearLabel: 'U10' }).expect(200);
  expect((await server.agent.get('/api/meta')).body.yearLabel).toBe('U10');
  expect((await server.agent.get('/api/festival/g1/meta')).body.festival.ageGroup).toBe('U8');
  expect((await server.agent.get('/api/festival/g2/meta')).body.festival.ageGroup).toBe('U9');
});

test('allgemeine Einstellungen erhalten den Zeitplan und überleben Snapshots', async () => {
  await server.agent.post('/api/meta')
    .send({ yearLabel: 'Alt', schedule: { timeHHMM: '09:00', dur: 10, brk: 2 } }).expect(200);
  const settings = { viewerTitle: 'Hallenmasters 2027', viewerDate: '20./21.02.2027', yearLabel: 'U10' };
  await server.agent.patch('/api/meta/settings').send(settings).expect(200);
  let meta = (await server.agent.get('/api/meta').expect(200)).body;
  expect(meta).toMatchObject({ ...settings, schedule: { timeHHMM: '09:00', dur: 10, brk: 2 } });
  await server.agent.post('/api/meta')
    .send({ schedule: { timeHHMM: '10:00', dur: 12, brk: 0 } }).expect(200);
  meta = (await server.agent.get('/api/meta').expect(200)).body;
  expect(meta).toMatchObject({ ...settings, schedule: { timeHHMM: '10:00', dur: 12, brk: 0 } });
  const snapshot = await makeSnapshot(server.db);
  await server.agent.patch('/api/meta/settings')
    .send({ viewerTitle: 'Anders', viewerDate: 'Später', yearLabel: '' }).expect(200);
  await restoreFromSnapshot(server.db, snapshot.path);
  expect((await server.agent.get('/api/meta').expect(200)).body).toMatchObject(settings);
  await server.agent.patch('/api/meta/settings')
    .send({ ...settings, viewerTitle: '' }).expect(400);
  expect((await server.agent.get('/api/meta').expect(200)).body).toMatchObject(settings);
  await run('DELETE FROM tournament_meta');
  await server.agent.patch('/api/meta/settings').send(settings).expect(200);
  expect((await server.agent.get('/api/meta').expect(200)).body).toMatchObject(settings);
});

test('5v5-Spielplan speichert fünf Runden mit Pause null und Tageswechsel', async () => {
  for (const group of ['A', 'B']) {
    for (let i = 0; i < 6; i++) {
      await run(`INSERT INTO teams (name, groupName, mode) VALUES (?, ?, '5v5')`, [`${group}${i}`, group]);
    }
  }
  await server.agent.post('/api/minis5/matches/generate')
    .send({ timeHHMM: '23:50', dur: 10, brk: 0 }).expect(200);
  const response = await server.agent.get('/api/minis5/matches').expect(200);
  expect(response.body[0].plannedStart).toBe('23:50');
  expect(response.body[2].plannedStart).toBe('00:00');
  const games = await all(`SELECT groupName, round, plannedStart FROM matches WHERE mode='5v5'`);
  expect(games).toHaveLength(30);
  for (const group of ['A', 'B']) {
    expect(games.filter(game => game.groupName === group).map(game => game.round).sort())
      .toEqual([1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4, 5, 5, 5]);
  }
  expect(games.some(game => game.plannedStart === '00:10')).toBe(true);
  await run(`CREATE TRIGGER fail_5v5 BEFORE INSERT ON matches WHEN NEW.mode='5v5' BEGIN SELECT RAISE(FAIL, 'insert failed'); END`);
  try {
    await server.agent.post('/api/minis5/matches/generate')
      .send({ timeHHMM: '09:00', dur: 10, brk: 0 }).expect(500);
    expect(await all(`SELECT groupName, round, plannedStart FROM matches WHERE mode='5v5'`)).toEqual(games);
  } finally {
    await run(`DROP TRIGGER fail_5v5`);
  }
});

test('Snapshot stellt Teamattribute und History wieder her', async () => {
  await run(`INSERT INTO teams (id, name, mode, wins, field) VALUES (1, 'Festival', 'g1', 4, 2)`);
  await run(`INSERT INTO match_history (groupName, mode) VALUES ('A', '3v3')`);
  await server.agent.post('/api/meta').send({ yearLabel: 'U10' }).expect(200);
  await server.agent.post('/api/festival/g1/meta').send({ ageGroup: 'U8' }).expect(200);
  const snapshot = await makeSnapshot(server.db);
  await run(`UPDATE teams SET wins=0, field=0`);
  await run(`DELETE FROM match_history`);
  await run(`UPDATE tournament_meta SET yearLabel=NULL`);
  await run(`DELETE FROM festival_meta`);
  await restoreFromSnapshot(server.db, snapshot.path);
  expect(await all(`SELECT wins, field FROM teams WHERE id=1`)).toEqual([{ wins: 4, field: 2 }]);
  expect(await all(`SELECT groupName FROM match_history`)).toEqual([{ groupName: 'A' }]);
  expect((await server.agent.get('/api/meta')).body.yearLabel).toBe('U10');
  expect((await server.agent.get('/api/festival/g1/meta')).body.festival.ageGroup).toBe('U8');
});

test('defekte und alte Snapshots werden sicher behandelt', async () => {
  await run(`INSERT INTO teams (id, name, mode) VALUES (1, 'Bleibt', '3v3')`);
  const brokenPath = path.join(server.dir, 'broken.json');
  fs.writeFileSync(brokenPath, JSON.stringify({ teams: [], matches: 'ungültig', group_state: [] }));
  const entry = await run(`INSERT INTO admin_snapshots (ts, path) VALUES (?, ?)`, ['now', brokenPath]);
  await server.agent.post(`/api/adminOps/recover/${entry.lastID}`).expect(500);
  await server.agent.post('/api/adminOps/recover').expect(500);
  expect(await all(`SELECT name FROM teams`)).toEqual([{ name: 'Bleibt' }]);
  await server.agent.get('/api/teams').expect(200);
  fs.writeFileSync(brokenPath, JSON.stringify({
    teams: [{ id: 2, name: null, mode: '3v3' }], matches: [], group_state: []
  }));
  await server.agent.post(`/api/adminOps/recover/${entry.lastID}`).expect(500);
  expect(await all(`SELECT name FROM teams`)).toEqual([{ name: 'Bleibt' }]);
  const oldPath = path.join(server.dir, 'old.json');
  fs.writeFileSync(oldPath, JSON.stringify({ teams: [{ id: 2, name: 'Alt', mode: '3v3' }], matches: [], group_state: [] }));
  await restoreFromSnapshot(server.db, oldPath);
  expect(await all(`SELECT name, wins, field FROM teams`)).toEqual([{ name: 'Alt', wins: 0, field: 0 }]);
  fs.writeFileSync(oldPath, JSON.stringify({
    teams: [], matches: [], group_state: [],
    tournament_meta: [{ id: 1, yearLabel: 'Alt', timeHHMM: '09:00', dur: 10, brk: 0 }]
  }));
  await restoreFromSnapshot(server.db, oldPath);
  expect((await server.agent.get('/api/meta').expect(200)).body).toMatchObject({
    yearLabel: 'Alt', viewerTitle: '3. Königsbrunner Mini‑Fußball Hallenmasters', viewerDate: '21./22.02.2026'
  });
});

test('Sicherungsdatei stellt nach Datenverlust alle Module wieder her', async () => {
  await run(`INSERT INTO teams (id, name, groupName, mode, wins, field) VALUES
    (1, 'Anna', 'A', '3v3', 0, 0), (2, 'Berta', 'A', '3v3', 0, 0), (3, 'Festival', NULL, 'g1', 4, 2)`);
  await run(`INSERT INTO matches (id, teamA, teamB, groupName, round, field, winner, plannedStart, mode)
    VALUES (1, 1, 2, 'A', 2, 1, 1, '09:00', '3v3')`);
  await run(`INSERT INTO match_history (groupName, round, field, teamA, teamB, winner, mode)
    VALUES ('A', 1, 1, 1, 2, 2, '3v3')`);
  const settings = { viewerTitle: 'Turnier 2027', viewerDate: '2027', yearLabel: 'U10' };
  await server.agent.patch('/api/meta/settings').send(settings).expect(200);
  const backup = (await server.agent.get('/api/adminOps/backup').expect(200)).body;

  await server.agent.post('/admin/reset-all').expect(200);
  await server.agent.patch('/api/meta/settings')
    .send({ viewerTitle: 'Leer', viewerDate: 'Leer', yearLabel: '' }).expect(200);
  expect(await all(`SELECT id FROM teams`)).toEqual([]);

  const socket = connect(server.baseUrl + '/festival_g1', { reconnection: false });
  try {
    await new Promise((resolve, reject) => {
      socket.once('connect', resolve);
      socket.once('connect_error', reject);
    });
    const reload = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Ereignis zum Neuladen fehlt')), 1500);
      socket.once('reset-all', () => { clearTimeout(timer); resolve(); });
    });
    await server.agent.post('/api/adminOps/restore').send(backup).expect(200);
    await reload;
  } finally {
    socket.disconnect();
  }
  expect(await all(`SELECT id, name, mode, wins, field FROM teams ORDER BY id`)).toEqual([
    { id: 1, name: 'Anna', mode: '3v3', wins: 0, field: 0 },
    { id: 2, name: 'Berta', mode: '3v3', wins: 0, field: 0 },
    { id: 3, name: 'Festival', mode: 'g1', wins: 4, field: 2 }
  ]);
  expect(await all(`SELECT round, winner FROM matches`)).toEqual([{ round: 2, winner: 1 }]);
  expect(await all(`SELECT round, winner FROM match_history`)).toEqual([{ round: 1, winner: 2 }]);
  expect((await server.agent.get('/api/meta').expect(200)).body).toMatchObject(settings);
});

test('Sicherung lehnt fremde Dateien ab und akzeptiert große Sicherungen', async () => {
  await run(`INSERT INTO teams (id, name, mode) VALUES (1, 'Bleibt', '3v3')`);
  const rejected = [
    { meta: { yearLabel: 'U10' }, teams: [{ name: 'Turnierdatei', groupName: 'A' }] },
    { teams: [{ id: 2, name: null, mode: '3v3' }], matches: [], group_state: [] },
    { teams: [{ id: 2, name: { text: 'Objekt' }, mode: '3v3' }], matches: [], group_state: [] }
  ];
  for (const body of rejected) {
    await server.agent.post('/api/adminOps/restore').send(body).expect(400);
  }
  expect(await all(`SELECT name FROM teams`)).toEqual([{ name: 'Bleibt' }]);

  const teams = Array.from({ length: 1500 }, (_, index) => ({
    id: index + 1, name: `Team ${index} ${'x'.repeat(70)}`, groupName: 'A', mode: '3v3'
  }));
  expect(JSON.stringify(teams).length).toBeGreaterThan(100 * 1024);
  await server.agent.post('/api/adminOps/restore')
    .send({ teams, matches: [], group_state: [] }).expect(200);
  expect(await all(`SELECT COUNT(*) AS count FROM teams`)).toEqual([{ count: 1500 }]);
});

test('Komplett-Reset entfernt Festival-Metadaten', async () => {
  await server.agent.post('/api/festival/g1/meta').send({ ageGroup: 'U8' }).expect(200);
  await server.agent.post('/admin/reset-all').expect(200);
  expect((await server.agent.get('/api/festival/g1/meta').expect(200)).body.festival).toEqual({});
});

test('Zeitplan-Ereignis folgt auf persistierte Updates', async () => {
  await run(`INSERT INTO teams (id, name, groupName, mode) VALUES (1, 'A', 'A', '3v3')`);
  await run(`INSERT INTO matches (teamA, groupName, round, plannedStart, mode) VALUES (1, 'A', 1, '00:00', '3v3')`);
  const socket = connect(server.baseUrl + '/minis3', { reconnection: false });
  try {
    await new Promise((resolve, reject) => {
      socket.once('connect', resolve);
      socket.once('connect_error', reject);
    });
    const event = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Zeitplan-Ereignis fehlt')), 1500);
      socket.once('schedule:recalculated', () => { clearTimeout(timer); resolve(); });
    });
    await server.agent.post('/api/schedule/recalculate')
      .send({ schedule: { timeHHMM: '10:00', dur: 10, brk: 0 } }).expect(200);
    await event;
    expect(await all(`SELECT plannedStart FROM matches`)).toEqual([{ plannedStart: '10:00' }]);
  } finally {
    socket.disconnect();
  }
});

test('3v3-Viewer zeigt Sieger und neuen Zeitplan über echte Socket-Ereignisse', async () => {
  await run(`INSERT INTO teams (id, name, groupName, mode) VALUES
    (1, 'Team A', 'A', '3v3'), (2, 'Team B', 'A', '3v3')`);
  const game = await run(`INSERT INTO matches (teamA, teamB, groupName, round, field, plannedStart, mode)
    VALUES (1, 2, 'A', 1, 1, '09:00', '3v3')`);
  const root = path.join(__dirname, '..', '..', 'public', '3v3');
  const html = fs.readFileSync(path.join(root, 'viewer.html'), 'utf8');
  const script = fs.readFileSync(path.join(root, 'js', 'viewer.js'), 'utf8');
  const dom = new JSDOM(html, { url: server.baseUrl, runScripts: 'outside-only' });
  const socket = connect(server.baseUrl + '/minis3', { reconnection: false });
  dom.window.document.addEventListener = () => {};
  dom.window.io = () => socket;
  dom.window.fetch = (url, options) => fetch(new URL(url, server.baseUrl), options);
  dom.window.eval(fs.readFileSync(path.join(root, '..', 'viewer-logos.js'), 'utf8'));
  dom.window.eval(fs.readFileSync(path.join(root, '..', 'viewer-header.js'), 'utf8'));
  dom.window.eval(script);
  const waitFor = async (predicate) => {
    const deadline = Date.now() + 3000;
    while (!predicate()) {
      if (Date.now() > deadline) throw new Error('Viewer wurde nicht rechtzeitig aktualisiert');
      await new Promise(resolve => setTimeout(resolve, 25));
    }
  };
  try {
    await new Promise((resolve, reject) => {
      socket.once('connect', resolve);
      socket.once('connect_error', reject);
    });
    await dom.window.refresh();
    const table = () => dom.window.document.querySelector('#matchesTable tbody');
    const tiles = () => dom.window.document.querySelector('#tilesContainer');
    expect(table().textContent).toContain('Team A');
    await server.agent.post('/api/results/winner').send({ matchId: game.lastID, winner: 1 }).expect(200);
    await waitFor(() => table().querySelector('.winIcon') && tiles().querySelector('.winIcon'));
    await server.agent.post('/api/schedule/recalculate')
      .send({ schedule: { timeHHMM: '10:15', dur: 10, brk: 0 } }).expect(200);
    await waitFor(() => table().textContent.includes('10:15') && tiles().textContent.includes('10:15'));
  } finally {
    socket.disconnect();
    dom.window.close();
  }
});

test('fehlerhafter Reset meldet Fehler und erhält alle Daten', async () => {
  await run(`INSERT INTO teams (name, mode) VALUES ('Bleibt', '3v3')`);
  await run(`CREATE TRIGGER fail_reset BEFORE DELETE ON teams BEGIN SELECT RAISE(FAIL, 'reset failed'); END`);
  try {
    await server.agent.post('/admin/reset-3v3').expect(500);
    expect(await all(`SELECT name FROM teams`)).toEqual([{ name: 'Bleibt' }]);
  } finally {
    await run(`DROP TRIGGER fail_reset`);
  }
});

test('sechs Spiele pro Team nach Neuverteilung anhand der dritten Runde', async () => {
  const schedule = { timeHHMM: '09:00', dur: 10, brk: 0 };
  for (const group of ['A', 'B', 'C']) {
    for (let i = 0; i < 6; i++) {
      await run(`INSERT INTO teams (name, groupName, mode) VALUES (?, ?, '3v3')`, [`${group}${i}`, group]);
    }
    await server.agent.post(`/api/matches/start/${group}`).send({ schedule }).expect(200);
  }
  await server.agent.post('/api/funino/reseedGroups').send({ schedule }).expect(400);
  async function complete(group, advance) {
    const games = await all(`SELECT id, teamA, teamB, field FROM matches WHERE groupName=? AND mode='3v3' ORDER BY field`, [group]);
    for (const game of games) {
      await server.agent.post('/api/results/winner').send({ matchId: game.id, winner: game.teamA }).expect(200);
    }
    if (advance) {
      await server.agent.post('/api/funino/nextRound').send({
        groupName: group, schedule,
        results: games.map(game => ({ field: game.field, winnerId: game.teamA, loserId: game.teamB }))
      }).expect(200);
    }
  }
  for (let round = 1; round <= 3; round++) {
    for (const group of ['A', 'B', 'C']) await complete(group, round < 3);
  }
  await server.agent.post('/api/funino/reseedGroups').send({ schedule }).expect(200);
  const groupCounts = await all(`SELECT groupName, COUNT(*) AS count FROM teams WHERE mode='3v3' GROUP BY groupName ORDER BY groupName`);
  expect(groupCounts).toEqual(['D', 'E', 'F'].map(groupName => ({ groupName, count: 6 })));
  const reseedTimes = await all(`SELECT DISTINCT groupName, plannedStart FROM matches WHERE mode='3v3' ORDER BY groupName`);
  expect(new Set(reseedTimes.map(row => row.plannedStart)).size).toBe(3);
  const { addMinutesHHMM } = require('../../utils/time');
  await complete('D', true);
  const nextD = await all(`SELECT DISTINCT plannedStart FROM matches WHERE groupName='D' AND mode='3v3'`);
  expect(nextD[0].plannedStart).toBe(addMinutesHHMM(reseedTimes[0].plannedStart, 30));
  for (const group of ['E', 'F']) await complete(group, true);
  for (let round = 5; round <= 6; round++) {
    for (const group of ['D', 'E', 'F']) await complete(group, round < 6);
  }
  await server.agent.post('/api/funino/nextRound').send({
    groupName: 'D', schedule, results: [{ field: 1 }, { field: 2 }, { field: 3 }]
  }).expect(400);
  const games = await all(`SELECT teamA, teamB FROM match_history WHERE mode='3v3'
    UNION ALL SELECT teamA, teamB FROM matches WHERE mode='3v3'`);
  const counts = new Map();
  for (const game of games) {
    for (const team of [game.teamA, game.teamB]) counts.set(team, (counts.get(team) || 0) + 1);
  }
  expect(counts.size).toBe(18);
  expect([...counts.values()].every(count => count === 6)).toBe(true);
});
