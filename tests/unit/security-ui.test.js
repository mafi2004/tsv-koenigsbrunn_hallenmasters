const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const publicDir = path.join(__dirname, '..', '..', 'public');
const name = '<img src=x onerror=alert(1)>';

function open(htmlPath, scriptPath, extra = '') {
  const html = fs.readFileSync(path.join(publicDir, ...htmlPath), 'utf8');
  const script = fs.readFileSync(path.join(publicDir, ...scriptPath), 'utf8');
  const dom = new JSDOM(html, { url: 'http://localhost/festival/g1/admin', runScripts: 'outside-only' });
  dom.window.document.addEventListener = () => {};
  dom.window.io = () => ({ on() {} });
  dom.window.fetch = async url => ({
    ok: true,
    json: async () => String(url).endsWith('/teams')
      ? [{ id: 1, name, wins: 0, field: 1 }]
      : { festival: {} }
  });
  if (scriptPath.join('/') === '5v5/minis5_viewer.js') {
    dom.window.eval(fs.readFileSync(path.join(publicDir, 'viewer-logos.js'), 'utf8'));
    dom.window.eval(fs.readFileSync(path.join(publicDir, 'viewer-header.js'), 'utf8'));
  }
  dom.window.eval(script + extra);
  return dom;
}

function expectTextOnly(element) {
  expect(element.textContent).toContain(name);
  expect(element.querySelector('img')).toBeNull();
}

test('Festival-Admin und Viewer zeigen Teamnamen als Text', async () => {
  const admin = open(['festival', 'g1', 'admin.html'], ['festival', 'admin.js']);
  const viewer = open(['festival', 'g1', 'viewer.html'], ['festival', 'viewer.js']);
  try {
    await admin.window.loadTeams();
    await viewer.window.load();
    expectTextOnly(admin.window.document.querySelector('#teamTable tbody'));
    expectTextOnly(viewer.window.document.querySelector('#fieldsContainer'));
  } finally {
    admin.window.close();
    viewer.window.close();
  }
});

test('Festival-Viewer erzeugt den QR-Code über die eigene API', async () => {
  const viewer = open(['festival', 'g1', 'viewer.html'], ['festival', 'viewer.js']);
  try {
    await new Promise(resolve => setImmediate(resolve));
    viewer.window.generateQrCode();
    const qr = new URL(viewer.window.document.getElementById('qrCode').src);
    expect(qr.origin).toBe('http://localhost');
    expect(qr.pathname).toBe('/api/qr');
    expect(qr.searchParams.get('text')).toBe(viewer.window.document.body.dataset.qrUrl);
    expect(qr.searchParams.get('size')).toBe('200');
  } finally {
    viewer.window.close();
  }
});

test('Festival-Admin behält einen abgelehnten Teamnamen und meldet den Fehler', async () => {
  const admin = open(['festival', 'g1', 'admin.html'], ['festival', 'admin.js']);
  const input = admin.window.document.getElementById('teamName');
  admin.window.alert = jest.fn();
  admin.window.fetch = async () => ({ ok: false, status: 400 });
  input.value = 'A'.repeat(81);
  try {
    await admin.window.addTeam();
    expect(input.value).toBe('A'.repeat(81));
    expect(admin.window.alert).toHaveBeenCalledWith(expect.stringContaining('HTTP 400'));
  } finally {
    admin.window.close();
  }
});

test('5v5-Admin und Viewer zeigen Teamnamen als Text', () => {
  const admin = open(['5v5', 'admin.html'], ['5v5', 'minis5_admin.js'],
    '\nwindow.setTestMatches = value => { MATCHES = value; };');
  const viewer = open(['5v5', 'viewer.html'], ['5v5', 'minis5_viewer.js']);
  try {
    const matches = [{ id: 1, groupName: 'A', field: 1, plannedStart: '09:00',
      teamA_name: name, teamB_name: 'Team B', winner: 'A' }];
    admin.window.setTestMatches(matches);
    admin.window.renderMatches();
    viewer.window.renderTiles(matches);
    viewer.window.renderTable(matches);
    expectTextOnly(admin.window.document.querySelector('#matchesTable tbody'));
    expectTextOnly(viewer.window.document.querySelector('#matchesTable tbody'));
    const tiles = viewer.window.document.querySelector('#tilesContainer');
    expect(tiles.textContent).toContain(name);
    expect(tiles.querySelector('img[onerror]')).toBeNull();
    expect([...tiles.querySelectorAll('img')].every(image => image.className === 'teamLogo')).toBe(true);
  } finally {
    admin.window.close();
    viewer.window.close();
  }
});

test('Admin-Anmeldung zeigt nach Sitzungsablauf und falschem Passwort das Overlay', async () => {
  const script = fs.readFileSync(path.join(publicDir, 'admin-auth.js'), 'utf8');
  const dom = new JSDOM('<body></body>', { url: 'http://localhost', runScripts: 'outside-only' });
  dom.window.fetch = async url => {
    if (url === '/api/auth/me') return { ok: true, status: 200 };
    if (url === '/api/auth/login') {
      return { ok: false, status: 401, json: async () => ({ error: 'Anmeldung fehlgeschlagen.' }) };
    }
    return { ok: false, status: 401 };
  };
  try {
    dom.window.eval(script);
    await new Promise(resolve => setImmediate(resolve));
    const overlay = dom.window.document.getElementById('pwOverlay');
    expect(overlay.style.display).toBe('none');
    await expect(dom.window.fetch('/api/teams', { method: 'POST' })).rejects.toThrow('Anmeldung erforderlich');
    expect(overlay.style.display).toBe('flex');
    dom.window.document.getElementById('pwBtn').click();
    await new Promise(resolve => setImmediate(resolve));
    expect(dom.window.document.getElementById('pwError').textContent).toContain('Anmeldung fehlgeschlagen');
  } finally {
    dom.window.close();
  }
});
