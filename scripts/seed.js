const sampleTeams = require('../teams_sample.json');

const port = process.env.PORT || 3001;
const baseUrl = `http://127.0.0.1:${port}`;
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
  const response = await fetch(`${baseUrl}${endpoint}`, options);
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
