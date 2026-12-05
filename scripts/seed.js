const sampleTeams = require('../teams_sample.json');

const port = process.env.PORT || 3001;
const baseUrl = `http://127.0.0.1:${port}`;
let cookie;
const endpoints = [
  ['/api/teams', sampleTeams],
  ['/api/minis5/teams', ['A', 'B'].flatMap(groupName =>
    Array.from({ length: 6 }, (_, index) => ({ name: `5v5 ${groupName}${index + 1}`, groupName })))],
  ...['g1', 'g2'].map(group => [
    `/api/festival/${group}/teams`,
    Array.from({ length: 6 }, (_, index) => ({ name: `Festival ${group} Team ${index + 1}` }))
  ])
];

async function request(endpoint, options) {
  const response = await fetch(`${baseUrl}${endpoint}`, {
    ...options,
    headers: { ...options?.headers, ...(cookie ? { Cookie: cookie } : {}) }
  });
  if (!response.ok) {
    throw new Error(`${endpoint}: HTTP ${response.status} ${await response.text()}`);
  }
  return response.json();
}

async function seed() {
  const status = await request('/__local/status');
  if (status.service !== 'hallenmasters-local') {
    throw new Error('Der Server ist kein lokaler Hallenmasters-Entwicklungsserver.');
  }
  const login = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password: process.env.ADMIN_PASSWORD || 'lokal-nur-entwicklung' })
  });
  if (!login.ok) throw new Error(`Anmeldung beim lokalen Server fehlgeschlagen: HTTP ${login.status}`);
  const setCookie = login.headers.get('set-cookie');
  if (!setCookie) throw new Error('Der lokale Server hat kein Sitzungscookie ausgegeben.');
  cookie = setCookie.split(';')[0];
  for (const [endpoint] of endpoints) {
    const teams = await request(endpoint);
    if (!Array.isArray(teams) || teams.length !== 0) {
      throw new Error(`${endpoint} ist nicht leer; vorhandene Daten bleiben unverändert.`);
    }
  }
  for (const [endpoint, teams] of endpoints) {
    for (const team of teams) {
      await request(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(team)
      });
    }
    console.log(`${endpoint}: ${teams.length} Teams angelegt`);
  }
}

seed().catch(error => {
  console.error('Beispieldaten konnten nicht vollständig angelegt werden:', error.message);
  process.exitCode = 1;
});
