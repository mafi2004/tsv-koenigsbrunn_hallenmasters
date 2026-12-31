const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

function loadViewer(html, script, extra = '') {
  const dom = new JSDOM(html, { url: 'http://localhost', runScripts: 'outside-only' });
  dom.window.document.addEventListener = () => {};
  dom.window.io = () => ({ on() {} });
  dom.window.eval(fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'viewer-logos.js'), 'utf8'));
  dom.window.eval(fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'viewer-header.js'), 'utf8'));
  dom.window.eval(fs.readFileSync(path.join(__dirname, '..', '..', 'public', ...script), 'utf8') + extra);
  return dom;
}

test('3v3-Viewer zeigt die letzte Runde bis alle Spiele entschieden sind', () => {
  const buttons = ['Table', 'Tiles', 'Hall', 'Teams', 'Rules', 'Statistics']
    .map(name => `<button id="btnView${name}"></button>`).join('');
  const dom = loadViewer(buttons, ['3v3', 'js', 'viewer.js']);
  try {
    const games = [1, 2, 3].map(field => ({ groupName: 'A', round: 3, field, winner: 1 }));
    expect(dom.window.computeCompletedByRules(games).A).toBe(true);
    games[2].winner = null;
    expect(dom.window.computeCompletedByRules(games).A).toBe(false);
    expect(dom.window.computeCompletedByRules(games.map(game => ({ ...game, groupName: 'D', round: 6, winner: 1 }))).D).toBe(true);
  } finally {
    dom.window.close();
  }
});

test('3v3-Viewer aktualisiert Tabelle und Kacheln nach Sieger und Zeitplan', async () => {
  const html = fs.readFileSync(path.join(__dirname, '..', '..', 'public', '3v3', 'viewer.html'), 'utf8');
  const script = fs.readFileSync(path.join(__dirname, '..', '..', 'public', '3v3', 'js', 'viewer.js'), 'utf8');
  const dom = new JSDOM(html, { url: 'http://localhost', runScripts: 'outside-only' });
  const handlers = {};
  let matches = [{
    id: 1, groupName: 'A', round: 1, field: 1, plannedStart: '09:00',
    teamA: 'Team A', teamB: 'Team B', teamA_id: 1, teamB_id: 2, winner: null
  }];
  dom.window.document.addEventListener = () => {};
  dom.window.io = () => ({ on: (event, handler) => { handlers[event] = handler; } });
  dom.window.fetch = async () => ({ ok: true, json: async () => matches });
  dom.window.eval(fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'viewer-logos.js'), 'utf8'));
  dom.window.eval(fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'viewer-header.js'), 'utf8'));
  dom.window.eval(script);
  try {
    await dom.window.refresh();
    const table = () => dom.window.document.querySelector('#matchesTable tbody');
    const tiles = () => dom.window.document.querySelector('#tilesContainer');
    expect(table().textContent).toContain('Team A');
    expect(tiles().textContent).toContain('Team A');

    matches = [{ ...matches[0], winner: 1 }];
    handlers['results:updated']();
    await new Promise(resolve => setTimeout(resolve, 350));
    expect(table().querySelector('.winIcon')).not.toBeNull();
    expect(tiles().querySelector('.winIcon')).not.toBeNull();

    matches = [{ ...matches[0], plannedStart: '10:15' }];
    handlers['schedule:recalculated']();
    await new Promise(resolve => setTimeout(resolve, 350));
    expect(table().textContent).toContain('10:15');
    expect(tiles().textContent).toContain('10:15');
  } finally {
    dom.window.close();
  }
});

test('3v3-Kachel zeigt Gruppendetails und Logos für nummerierte Teams', () => {
  const buttons = ['Table', 'Tiles', 'Hall', 'Teams', 'Rules', 'Statistics']
    .map(name => `<button id="btnView${name}"></button>`).join('');
  const dom = loadViewer(buttons, ['3v3', 'js', 'viewer.js']);
  try {
    const tile = dom.window.tileNodeForMatch({
      groupName: 'A', round: 2, teamA: 'TSV Königsbrunn 1',
      teamB: 'TSV Königsbrunn 2', teamA_id: 1, teamB_id: 2, winner: 1
    });
    const main = tile.querySelector('.tileMain');
    expect([...main.children].map(element => element.className))
      .toEqual(['matchTop', 'matchNames']);
    expect(main.querySelector('.matchDetails').textContent).toBe('Gruppe ARunde 2');
    expect(main.querySelector('.matchNames').children).toHaveLength(2);
    const logos = tile.querySelectorAll('.teamLogo');
    for (const logo of logos) {
      for (let i = 0; i < 10; i++) logo.dispatchEvent(new dom.window.Event('error'));
      expect(decodeURIComponent(logo.getAttribute('src'))).toBe('/logos/tsv_königsbrunn.png');
      for (let i = 0; i < 10; i++) logo.dispatchEvent(new dom.window.Event('error'));
      expect(logo.hidden).toBe(true);
    }
    expect(logos).toHaveLength(2);
    expect(tile.querySelector('.winIcon')).not.toBeNull();
    expect(main.textContent).toContain('TSV Königsbrunn 2');
  } finally {
    dom.window.close();
  }
});

test('Logos unterstützen SVG, JPEG und beide Unicode-Schreibweisen', () => {
  const dom = new JSDOM('', { url: 'http://localhost', runScripts: 'outside-only' });
  dom.window.eval(fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'viewer-logos.js'), 'utf8'));
  try {
    const st = dom.window.createTeamLogo('FC Stätzling');
    expect(decodeURIComponent(st.getAttribute('src'))).toBe('/logos/fc_stätzling.png');
    st.dispatchEvent(new dom.window.Event('error'));
    expect(decodeURIComponent(st.getAttribute('src'))).toBe('/logos/fc_stätzling.png'.normalize('NFD'));
    const gersthofen = dom.window.createTeamLogo('TSV Gersthofen');
    gersthofen.dispatchEvent(new dom.window.Event('error'));
    expect(decodeURIComponent(gersthofen.getAttribute('src'))).toBe('/logos/tsv_gersthofen.svg');
    gersthofen.dispatchEvent(new dom.window.Event('error'));
    expect(decodeURIComponent(gersthofen.getAttribute('src'))).toBe('/logos/tsv_gersthofen.jpg');
    gersthofen.dispatchEvent(new dom.window.Event('error'));
    expect(decodeURIComponent(gersthofen.getAttribute('src'))).toBe('/logos/tsv_gersthofen.jpeg');
    gersthofen.dispatchEvent(new dom.window.Event('error'));
    expect(decodeURIComponent(gersthofen.getAttribute('src'))).toBe('/logos/tsv_gersthofen.webp');
  } finally {
    dom.window.close();
  }
});

test('WebP-Logo wird auch für römisch nummerierte Teams gesucht', () => {
  const dom = new JSDOM('', { url: 'http://localhost', runScripts: 'outside-only' });
  dom.window.eval(fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'viewer-logos.js'), 'utf8'));
  try {
    const logo = dom.window.createTeamLogo('SV Beispiel II');
    for (let i = 0; i < 4; i++) logo.dispatchEvent(new dom.window.Event('error'));
    expect(logo.getAttribute('src')).toBe('/logos/sv_beispiel_ii.webp');
    for (let i = 0; i < 5; i++) logo.dispatchEvent(new dom.window.Event('error'));
    expect(logo.getAttribute('src')).toBe('/logos/sv_beispiel.webp');
    expect(logo.hidden).toBe(false);
  } finally {
    dom.window.close();
  }
});

test.each([
  'TSV Gersthofen AuxPro 1',
  'FSV Großaitingen 1',
  'FC Gerolsbach 1',
  'TSV Königsbrunn I',
  'TSV Königsbrunn II',
  'TSV Königsbrunn III',
  'TSV Königsbrunn IV',
  'TSV Königsbrunn iv'
])('Logo für %s stimmt exakt mit einem vorhandenen Dateinamen überein', team => {
  const dom = new JSDOM('', { url: 'http://localhost', runScripts: 'outside-only' });
  dom.window.eval(fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'viewer-logos.js'), 'utf8'));
  try {
    const files = new Set(fs.readdirSync(path.join(__dirname, '..', '..', 'public', 'logos')));
    const logo = dom.window.createTeamLogo(team);
    while (!logo.hidden && !files.has(decodeURIComponent(logo.getAttribute('src').slice('/logos/'.length)))) {
      logo.dispatchEvent(new dom.window.Event('error'));
    }
    expect(logo.hidden).toBe(false);
  } finally {
    dom.window.close();
  }
});

test('3v3-Admin überspringt beendete Gruppen beim Weiterschalten', () => {
  const dom = loadViewer('<button id="btnReseedGroups"></button>', ['3v3', 'js', 'admin.js'],
    '\nwindow.setTestMatches = value => { MATCHES = value; };');
  try {
    const matches = ['A', 'B'].flatMap(group => [1, 2, 3].map(field => ({
      groupName: group, round: group === 'A' ? 3 : 2,
      field, teamA_id: field, teamB_id: field + 3, winner: field
    })));
    dom.window.setTestMatches(matches);
    expect(dom.window.computeNextRoundPayloadFromTop3().groupName).toBe('B');
  } finally {
    dom.window.close();
  }
});

test('3v3-Admin übernimmt Zeitplanänderungen über Socket.IO', () => {
  const dom = loadViewer('<button id="btnReseedGroups"></button><input id="sched-time"><input id="sched-dur"><input id="sched-break">',
    ['3v3', 'js', 'admin.js']);
  const handlers = {};
  dom.window.io = () => ({ on: (event, handler) => { handlers[event] = handler; } });
  try {
    dom.window.initSocket();
    handlers['meta:updated']({ yearLabel: 'U10', schedule: { timeHHMM: '09:00', dur: 10, brk: 0 } });
    expect(dom.window.document.getElementById('sched-time').value).toBe('09:00');
    expect(dom.window.document.getElementById('sched-dur').value).toBe('10');
    expect(dom.window.document.getElementById('sched-break').value).toBe('0');
    expect(JSON.parse(dom.window.localStorage.getItem('admin.schedule.v2'))).toEqual({ timeHHMM: '09:00', dur: 10, brk: 0 });
  } finally {
    dom.window.close();
  }
});

test('5v5-Viewer behält die Reihenfolge über Mitternacht bei', () => {
  const dom = loadViewer('<div id="tilesContainer"></div>', ['5v5', 'minis5_viewer.js']);
  try {
    dom.window.renderTiles([
      { id: 1, plannedStart: '23:50', field: 1, groupName: 'A' },
      { id: 2, plannedStart: '00:00', field: 1, groupName: 'A' }
    ]);
    expect([...dom.window.document.querySelectorAll('.timeCol')].map(node => node.textContent))
      .toEqual(['23:50', '00:00']);
  } finally {
    dom.window.close();
  }
});

test('5v5-Turnier-Viewer zeigt aktive Spiele und beendet Unentschieden korrekt', async () => {
  const { normalizeTournament } = require('../../utils/minis5Tournament');
  const { tournamentFixture } = require('../helpers/tournamentFixture');
  const tournament = normalizeTournament(tournamentFixture());
  const html = fs.readFileSync(path.join(__dirname, '..', '..', 'public', '5v5', 'viewer.html'), 'utf8');
  const dom = new JSDOM(html, { url: 'http://localhost/5v5/viewer.html?mode=tournament', runScripts: 'outside-only' });
  dom.window.document.addEventListener = () => {};
  dom.window.fetch = jest.fn().mockResolvedValue({
    ok: true, json: async () => ({
      tournament, updatedAt: '2027-02-14T12:30:00Z'
    })
  });
  dom.window.eval(fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'viewer-logos.js'), 'utf8'));
  dom.window.eval(fs.readFileSync(path.join(__dirname, '..', '..', 'public', '5v5', 'minis5_viewer.js'), 'utf8'));
  try {
    await dom.window.refreshAll();
    const doc = dom.window.document;
    expect(doc.getElementById('field1-teamA').textContent).toBe('');
    expect(doc.getElementById('field2-teamA').textContent).toBe('Grün');
    expect(doc.getElementById('matchesTable').textContent).toContain('0 : 0');
    expect(doc.getElementById('standingsContainer').textContent).toContain('Gruppe B');
    const standingsTeam = doc.querySelector('#standingsContainer tbody tr td:nth-child(2)');
    expect(standingsTeam.textContent).toBe('Rot');
    expect(standingsTeam.querySelector('img').getAttribute('src')).toBe('/logos/rot.png');
    expect(standingsTeam.querySelector('img').alt).toBe('');
    expect(doc.getElementById('tournamentStatus').textContent).toContain('Testturnier');
    expect(dom.window.fetch).toHaveBeenCalledTimes(1);
    expect(dom.window.fetch.mock.calls[0][0]).toBe('http://localhost/api/minis5/tournament?viewer=1');
    const times = () => [...doc.querySelectorAll('#tilesContainer .timeCol')].map(node => node.textContent);
    expect(times()).toEqual(['13:30', '14:00']);
    dom.window.fetch.mockRejectedValueOnce(new Error('Server nicht erreichbar'));
    await dom.window.refreshAll();
    expect(times()).toEqual(['13:30', '14:00']);
    expect(doc.getElementById('tournamentStatus').textContent).toContain('letzte angezeigte Stand');
    dom.window.renderTiles([
      ...tournament.matches,
      { ...tournament.matches[0], id: '4', dateAndTime: '2027-02-15 13:30:00' }
    ]);
    expect(times()).toEqual(['13:30', '14:00', '13:30']);
  } finally {
    dom.window.close();
  }
});

test('5v5-Turnier-Admin ruft Daten erst nach manueller Bestätigung ab', async () => {
  const html = fs.readFileSync(path.join(__dirname, '..', '..', 'public', '5v5', 'admin.html'), 'utf8');
  const dom = new JSDOM(html, { url: 'http://localhost/5v5/admin.html#tournament', runScripts: 'outside-only' });
  let initialize;
  dom.window.document.addEventListener = (event, handler) => {
    if (event === 'DOMContentLoaded') initialize = handler;
  };
  dom.window.io = () => ({ on() {} });
  const response = { tournamentId: 'test123', updatedAt: '2027-02-14T12:30:00Z', tournament: { name: 'Testturnier' } };
  dom.window.fetch = jest.fn(async (url, options) => ({
    ok: true,
    json: async () => options && options.method === 'POST' ? response
      : url.endsWith('/tournament') ? { tournament: null } : []
  }));
  dom.window.eval(fs.readFileSync(path.join(__dirname, '..', '..', 'public', '5v5', 'minis5_admin.js'), 'utf8'));
  try {
    await initialize();
    expect(dom.window.document.getElementById('page-tournament').classList.contains('page-active')).toBe(true);
    expect(dom.window.fetch.mock.calls.every(([, options]) => !options || !options.method)).toBe(true);
    dom.window.document.getElementById('tournamentId').value = 'test123';
    dom.window.document.getElementById('tournamentForm')
      .dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }));
    await new Promise(resolve => setImmediate(resolve));
    const calls = dom.window.fetch.mock.calls.filter(([, options]) => options && options.method === 'POST');
    expect(calls).toHaveLength(1);
    expect(calls[0][0]).toBe('http://localhost/api/minis5/tournament/refresh');
    expect(dom.window.document.getElementById('tournamentStatus').textContent).toContain('Testturnier');
  } finally {
    dom.window.close();
  }
});

test('5v5-Kachel zeigt Runde, Feld und Vereinslogos neben den Teams', () => {
  const dom = loadViewer('<div id="tilesContainer"></div>', ['5v5', 'minis5_viewer.js']);
  try {
    dom.window.renderTiles([{
      id: 1, plannedStart: '09:00', field: 1, groupName: 'B', round: 3,
      teamA_name: 'TSV Königsbrunn', teamB_name: 'FC Beispiel 2', winner: 'B'
    }]);
    const main = dom.window.document.querySelector('.tileMain');
    expect(main.querySelector('.matchDetails').textContent).toBe('Gruppe BRunde 3Feld 1');
    expect(decodeURIComponent(main.querySelector('.teamLogoSlot:first-child img').getAttribute('src')))
      .toBe('/logos/tsv_königsbrunn.png');
    expect(main.querySelector('.teamLogoSlot:last-child img')).not.toBeNull();
    expect(main.querySelector('.matchNames .teamB').classList.contains('winner')).toBe(true);
  } finally {
    dom.window.close();
  }
});
