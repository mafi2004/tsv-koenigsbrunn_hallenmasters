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
      for (let i = 0; i < 8; i++) logo.dispatchEvent(new dom.window.Event('error'));
      expect(decodeURIComponent(logo.getAttribute('src'))).toBe('/logos/tsv_königsbrunn.png');
      for (let i = 0; i < 8; i++) logo.dispatchEvent(new dom.window.Event('error'));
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
  } finally {
    dom.window.close();
  }
});

test.each([
  'TSV Gersthofen AuxPro 1',
  'FSV Großaitingen 1',
  'FC Gerolsbach 1'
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
