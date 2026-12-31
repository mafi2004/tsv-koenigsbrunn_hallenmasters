const { test, expect } = require('@playwright/test');
const path = require('path');

const password = process.env.E2E_BASE_URL ? process.env.E2E_ADMIN_PASSWORD : 'e2e-only-test-password';
const schedule = { timeHHMM: '09:00', dur: 10, brk: 0 };

async function post(request, url, data) {
  const response = await request.post(url, { data });
  expect(response.ok(), `${url}: ${response.status()} ${await response.text()}`).toBeTruthy();
  return response;
}

async function login(page, path) {
  await page.goto(path);
  await page.locator('#pwInput').fill(password);
  await page.locator('#pwBtn').click();
  await expect(page.locator('#pwOverlay')).toBeHidden();
}

async function openViewer(browser, baseURL, path) {
  const viewer = await browser.newPage({ baseURL });
  await viewer.route('**/*', route =>
    new URL(route.request().url()).origin === baseURL ? route.continue() : route.abort());
  expect((await viewer.request.get('/api/auth/me')).status()).toBe(401);
  await viewer.goto(path);
  return viewer;
}

test.beforeEach(async ({ request, context, baseURL }) => {
  await context.route('**/*', route =>
    new URL(route.request().url()).origin === baseURL ? route.continue() : route.abort());
  const status = await request.get('/__local/status');
  expect(status.ok()).toBeTruthy();
  expect((await status.json()).service).toBe('hallenmasters-local');
  await post(request, '/api/auth/login', { password });
  await post(request, '/admin/reset-all');
});

test('Admin-Seite verlangt eine Anmeldung', async ({ page }) => {
  await page.goto('/3v3/admin');
  await expect(page.locator('#pwOverlay')).toBeVisible();
  const response = await page.request.post('/api/teams', { data: { name: 'Nicht angemeldet', groupName: 'A' } });
  expect(response.status()).toBe(401);
});

test('Startseite konfiguriert beide Viewer und stellt die Einstellungen per Snapshot wieder her', async ({ browser, baseURL, request }) => {
  const initial = { viewerTitle: 'Vorher', viewerDate: '2026', yearLabel: 'U8' };
  expect((await request.patch('/api/meta/settings', { data: initial })).ok()).toBeTruthy();
  const snapshot = await post(request, '/api/adminOps/snapshot');
  const snapshotPath = (await snapshot.json()).path;
  const snapshots = await (await request.get('/api/adminOps/snapshots')).json();
  const snapshotId = snapshots.find(item => item.path === snapshotPath).id;
  const viewer3 = await openViewer(browser, baseURL, '/3v3/viewer');
  const viewer5 = await openViewer(browser, baseURL, '/5v5/viewer.html');
  const context = await browser.newContext({ baseURL });
  const index = await context.newPage();
  try {
    await expect(viewer3).toHaveTitle(initial.viewerTitle);
    await expect(viewer5).toHaveTitle(initial.viewerTitle);
    await index.goto('/');
    await expect(index.locator('a[href="/3v3/viewer"]')).toBeVisible();
    await index.locator('#settingsPanel summary').click();
    await expect(index.locator('#settingsLogin')).toBeVisible();
    await index.locator('#settingsPassword').fill(password);
    await index.locator('#settingsLogin button').click();
    await expect(index.locator('#settingsForm')).toBeVisible();
    await expect(index.locator('#settingsYear')).toHaveValue('U8');
    await index.locator('#settingsTitle').fill('Hallenmasters <b>2027</b>');
    await index.locator('#settingsDate').fill('20./21.02.2027');
    await index.locator('#settingsYear').fill('U10');
    await index.locator('#settingsForm button[type=submit]').click();
    await expect(index.locator('#settingsMessage')).toContainText('gespeichert');
    for (const viewer of [viewer3, viewer5]) {
      await expect(viewer.locator('#viewerTitle')).toHaveText('Hallenmasters <b>2027</b>');
      await expect(viewer).toHaveTitle('Hallenmasters <b>2027</b>');
      await expect(viewer.locator('#viewerTitle b')).toHaveCount(0);
      await expect(viewer.locator('#viewerDate')).toHaveText('20./21.02.2027');
    }
    await expect(viewer3.locator('#viewerYearLabel')).toHaveText('Jahrgang: U10');
    await viewer5.reload();
    await expect(viewer5.locator('#viewerTitle')).toHaveText('Hallenmasters <b>2027</b>');
    await expect(viewer5).toHaveTitle('Hallenmasters <b>2027</b>');
    await post(request, `/api/adminOps/recover/${snapshotId}`);
    for (const viewer of [viewer3, viewer5]) {
      await expect(viewer.locator('#viewerTitle')).toHaveText(initial.viewerTitle);
      await expect(viewer).toHaveTitle(initial.viewerTitle);
      await expect(viewer.locator('#viewerDate')).toHaveText(initial.viewerDate);
    }
    await expect(viewer3.locator('#viewerYearLabel')).toHaveText('Jahrgang: U8');
  } finally {
    await context.close();
    await viewer3.close();
    await viewer5.close();
  }
});

test('Startseite sichert alle Daten und spielt sie nach einem Datenverlust wieder ein', async ({ browser, baseURL, request }) => {
  const settings = { viewerTitle: 'Gesichert 2027', viewerDate: '20.02.2027', yearLabel: 'U9' };
  expect((await request.patch('/api/meta/settings', { data: settings })).ok()).toBeTruthy();
  await post(request, '/api/teams', { name: 'Sicherungsteam', groupName: 'A' });
  const context = await browser.newContext({ baseURL });
  const index = await context.newPage();
  let viewer;
  try {
    await index.goto('/');
    await index.locator('#settingsPanel summary').click();
    await expect(index.locator('#backupSection')).toBeHidden();
    await index.locator('#settingsPassword').fill(password);
    await index.locator('#settingsLogin button').click();
    await expect(index.locator('#backupSection')).toBeVisible();
    const downloading = index.waitForEvent('download');
    await index.locator('#backupDownload').click();
    const download = await downloading;
    expect(download.suggestedFilename()).toMatch(/^hallenmasters-sicherung-.+\.json$/);
    const file = await download.path();

    await post(request, '/admin/reset-all');
    expect((await request.patch('/api/meta/settings', {
      data: { viewerTitle: 'Leer', viewerDate: 'Leer', yearLabel: '' }
    })).ok()).toBeTruthy();
    viewer = await openViewer(browser, baseURL, '/3v3/viewer');
    await expect(viewer).toHaveTitle('Leer');
    await expect(viewer.locator('#connStatus')).toHaveText('Status: verbunden');

    await index.locator('#backupFile').setInputFiles({
      name: 'falsch.json', mimeType: 'application/json', buffer: Buffer.from('keine Sicherung')
    });
    await index.locator('#backupRestore').click();
    await expect(index.locator('#settingsMessage')).toContainText('keine gültige Sicherung');

    let question;
    index.once('dialog', dialog => {
      question = dialog.message();
      dialog.accept();
    });
    await index.locator('#backupFile').setInputFiles(file);
    await index.locator('#backupRestore').click();
    await expect(index.locator('#settingsMessage')).toContainText('Sicherung eingespielt');
    expect(question).toContain('Die aktuellen Daten aller Module werden ersetzt');
    await expect(index.locator('#settingsTitle')).toHaveValue(settings.viewerTitle);
    await expect(viewer).toHaveTitle(settings.viewerTitle);
    await expect(viewer.locator('#viewerYearLabel')).toHaveText('Jahrgang: U9');
    await viewer.locator('#btnViewStatistics').click();
    await expect(viewer.locator('.statisticsName')).toHaveText(['Sicherungsteam']);
  } finally {
    await context.close();
    if (viewer) await viewer.close();
  }
});

test('5v5-Turniertabellen zeigen Vereinslogos vor den Teamnamen', async ({ page }) => {
  await page.route('**/api/minis5/tournament?viewer=1', route => route.fulfill({
    json: {
      updatedAt: '2027-02-14T12:30:00Z',
      tournament: {
        name: 'Testturnier', matches: [], teams: [],
        standings: [{
          groupName: 'A',
          rows: [
            { rank: 1, name: 'Verein II', played: 1, goals: '2:0', difference: 2, points: 3 },
            { rank: 2, name: 'Ohne Logo', played: 1, goals: '0:2', difference: -2, points: 0 }
          ]
        }]
      }
    }
  }));
  await page.route('**/logos/**', route => {
    if (new URL(route.request().url()).pathname !== '/logos/verein.png') {
      return route.fulfill({ status: 404 });
    }
    return route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><circle cx="10" cy="10" r="5" fill="red"/></svg>'
    });
  });
  await page.goto('/5v5/viewer.html?mode=tournament');
  await page.locator('#standingsNav').click();
  const teams = page.locator('#standingsContainer tbody tr td:nth-child(2)');
  await expect(teams).toHaveCount(2);
  await expect(teams.nth(0)).toHaveText('Verein II');
  const logo = teams.nth(0).locator('img');
  await expect(logo).toBeVisible();
  await expect(logo).toHaveAttribute('src', '/logos/verein.png');
  await expect(logo).toHaveClass(/hasTransparency/);
  await expect(teams.nth(1)).toHaveText('Ohne Logo');
  await expect(teams.nth(1).locator('img')).toBeHidden();
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 900 });
    const dimensions = await logo.evaluate(image => ({
      width: image.getBoundingClientRect().width,
      height: image.getBoundingClientRect().height,
      background: getComputedStyle(image).backgroundImage
    }));
    expect(dimensions.width).toBe(28);
    expect(dimensions.height).toBe(28);
    expect(dimensions.background).toContain('radial-gradient(circle');
    expect(await teams.nth(1).locator('.teamLogoSlot').evaluate(slot => slot.getBoundingClientRect().width)).toBe(0);
  }
});

for (const mode of ['3v3', '5v5']) {
  test(`${mode}: nur transparente Logos erhalten einen weißen Kreis`, async ({ page }) => {
    const game = {
      id: 1, groupName: 'A', round: 1, field: 1, plannedStart: '09:00',
      teamA: mode === '3v3' ? 'Transparent' : 1,
      teamB: mode === '3v3' ? 'Deckend' : 2,
      teamA_id: 1, teamB_id: 2, teamA_name: 'Transparent',
      teamB_name: 'Deckend', winner: null
    };
    const api = mode === '3v3' ? '/api/matches' : '/api/minis5/matches';
    await page.route(`**${api}`, route => route.fulfill({ json: [game] }));
    await page.route('**/logos/**', route => {
      const pathname = new URL(route.request().url()).pathname;
      if (pathname.startsWith('/logos/fehlt.')) return route.fulfill({ status: 404 });
      const transparent = pathname === '/logos/transparent.png';
      const svg = transparent
        ? '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><circle cx="10" cy="10" r="5" fill="red"/></svg>'
        : '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><rect width="20" height="20" fill="red"/></svg>';
      return route.fulfill({ contentType: 'image/svg+xml', body: svg });
    });
    await page.goto(mode === '3v3' ? '/3v3/viewer' : '/5v5/viewer.html');
    const logos = page.locator('.tileMain .teamLogo');
    await expect(logos).toHaveCount(2);
    await expect(logos.nth(0)).toHaveClass(/hasTransparency/);
    await expect.poll(() => logos.nth(1).evaluate(image => image.naturalWidth)).toBeGreaterThan(0);
    await expect(logos.nth(1)).toHaveJSProperty('complete', true);
    await expect(logos.nth(1)).not.toHaveClass(/hasTransparency/);
    const background = await logos.nth(0).evaluate(image => getComputedStyle(image).backgroundImage);
    expect(background).toContain('radial-gradient(circle');
    expect(background).toContain('rgb(255, 255, 255)');
    expect(await logos.nth(1).evaluate(image => getComputedStyle(image).backgroundImage)).toBe('none');

    await page.evaluate(() => {
      const slot = document.createElement('div');
      slot.className = 'teamLogoSlot';
      slot.appendChild(createTeamLogo('Fehlt'));
      document.body.appendChild(slot);
    });
    const missing = page.locator('.teamLogoSlot > .teamLogo[hidden]');
    await expect(missing).toHaveCount(1);
    await expect(missing).toBeHidden();
  });

  test(`${mode}: vorhandene Stätzlinger und Gersthofer Logos werden geladen`, async ({ page }) => {
    const game = {
      id: 1, groupName: 'A', round: 1, field: 1, plannedStart: '09:00',
      teamA: mode === '3v3' ? 'FC Stätzling' : 1,
      teamB: mode === '3v3' ? 'TSV Gersthofen' : 2,
      teamA_id: 1, teamB_id: 2, teamA_name: 'FC Stätzling',
      teamB_name: 'TSV Gersthofen', winner: null
    };
    const api = mode === '3v3' ? '/api/matches' : '/api/minis5/matches';
    await page.route(`**${api}`, route => route.fulfill({ json: [game] }));
    await page.goto(mode === '3v3' ? '/3v3/viewer' : '/5v5/viewer.html');
    const logos = page.locator('.tileMain .teamLogo');
    await expect(logos).toHaveCount(2);
    for (const logo of await logos.all()) {
      await expect(logo).toBeVisible();
      await expect.poll(() => logo.evaluate(image => image.naturalWidth)).toBeGreaterThan(0);
    }
    expect(decodeURIComponent(await logos.nth(0).getAttribute('src')).normalize('NFC'))
      .toBe('/logos/fc_stätzling.png');
    expect(await logos.nth(1).getAttribute('src')).toMatch(/^\/logos\/tsv_gersthofen\.(png|svg)$/);
    const st = await logos.nth(0).evaluate(image => ({
      width: image.naturalWidth, height: image.naturalHeight
    }));
    expect(st.width / st.height).toBeGreaterThan(0.8);
    expect(st.width / st.height).toBeLessThan(1.2);
  });

  test(`${mode}: JPG-Logo und breites Wehringer Logo werden angezeigt`, async ({ page }) => {
    const game = {
      id: 1, groupName: 'A', round: 1, field: 1, plannedStart: '09:00',
      teamA: mode === '3v3' ? 'FSV Großaitingen 1' : 1,
      teamB: mode === '3v3' ? 'FSV Wehringen' : 2,
      teamA_id: 1, teamB_id: 2, teamA_name: 'FSV Großaitingen 1',
      teamB_name: 'FSV Wehringen', winner: null
    };
    const api = mode === '3v3' ? '/api/matches' : '/api/minis5/matches';
    await page.route(`**${api}`, route => route.fulfill({ json: [game] }));
    await page.route('**/logos/**', route => {
      const pathname = decodeURIComponent(new URL(route.request().url()).pathname).normalize('NFC');
      if (pathname.startsWith('/logos/fsv_großaitingen')) {
        return pathname === '/logos/fsv_großaitingen.jpg'
          ? route.fulfill({ path: path.join(__dirname, '..', '..', 'public', 'assets', 'regeln.jpg'), contentType: 'image/jpeg' })
          : route.fulfill({ status: 404 });
      }
      return route.continue();
    });
    await page.goto(mode === '3v3' ? '/3v3/viewer' : '/5v5/viewer.html');
    const logos = page.locator('.tileMain .teamLogo');
    await expect(logos).toHaveCount(2);
    for (const logo of await logos.all()) {
      await expect(logo).toBeVisible();
      await expect.poll(() => logo.evaluate(image => image.naturalWidth)).toBeGreaterThan(0);
    }
    expect(decodeURIComponent(await logos.nth(0).getAttribute('src')))
      .toBe('/logos/fsv_großaitingen.jpg');
    for (const width of [1280, 390]) {
      await page.setViewportSize({ width, height: 900 });
      const size = await logos.nth(1).evaluate(image => {
        const box = image.getBoundingClientRect();
        return { width: box.width, height: box.height, aspect: image.naturalWidth / image.naturalHeight };
      });
      expect(Math.min(size.height, size.width / size.aspect)).toBeGreaterThan(size.height * 0.6);
    }
  });

  test(`${mode}: Spielfeldkachel zeigt Logos und Namen in getrennten Zeilen`, async ({ page }) => {
    const game = {
      id: 1, groupName: 'A', round: 2, field: 1, plannedStart: '09:00',
      teamA: mode === '3v3' ? 'TSV Königsbrunn 1' : 1,
      teamB: mode === '3v3' ? 'TSV Königsbrunn 2' : 2,
      teamA_id: 1, teamB_id: 2, teamA_name: 'TSV Königsbrunn 1',
      teamB_name: 'TSV Königsbrunn 2', winner: null
    };
    const api = mode === '3v3' ? '/api/matches' : '/api/minis5/matches';
    await page.route(`**${api}`, route => route.fulfill({ json: [game] }));
    await page.goto(mode === '3v3' ? '/3v3/viewer' : '/5v5/viewer.html');
    const tile = page.locator('.tileMain').first();
    await expect(tile.locator('.matchDetails')).toContainText('Gruppe A');
    await expect(tile.locator('.matchDetails')).toContainText('Runde 2');
    const logos = tile.locator('.teamLogo');
    await expect(logos).toHaveCount(2);
    for (let i = 0; i < 2; i++) {
      await expect(logos.nth(i)).toBeVisible();
      await expect.poll(() => logos.nth(i).evaluate(image => image.naturalWidth)).toBeGreaterThan(0);
    }
    for (const width of [1280, 390]) {
      await page.setViewportSize({ width, height: 900 });
      const positions = await tile.evaluate(element => {
        const box = selector => element.querySelector(selector).getBoundingClientRect();
        return {
          top: box('.matchTop').toJSON(),
          leftLogo: box('.teamLogoSlot:first-child .teamLogo').toJSON(),
          leftName: box('.matchNames .teamName:first-child').toJSON(),
          details: box('.matchDetails').toJSON(),
          rightLogo: box('.teamLogoSlot:last-child .teamLogo').toJSON(),
          rightName: box('.matchNames .teamName:last-child').toJSON(),
          leftAlign: getComputedStyle(element.querySelector('.matchNames .teamName:first-child')).textAlign,
          rightAlign: getComputedStyle(element.querySelector('.matchNames .teamName:last-child')).textAlign
        };
      });
      expect(positions.top.bottom).toBeLessThanOrEqual(positions.leftName.top);
      const expectedLogoSize = Math.min(64, Math.max(32, width * 0.05)) * 0.7;
      expect(Math.abs(positions.leftLogo.height - expectedLogoSize)).toBeLessThan(0.1);
      expect(Math.abs(positions.rightLogo.height - expectedLogoSize)).toBeLessThan(0.1);
      expect(positions.leftName.top).toBe(positions.rightName.top);
      expect(positions.leftAlign).toBe('left');
      expect(positions.rightAlign).toBe('right');
      expect(Math.abs(positions.leftName.width - positions.rightName.width)).toBeLessThan(1);
      expect(Math.abs((positions.details.left + positions.details.right) / 2 -
        (positions.top.left + positions.top.right) / 2)).toBeLessThan(1);
      expect(positions.leftLogo.right).toBeLessThan(positions.details.left);
      expect(positions.details.right).toBeLessThan(positions.rightLogo.left);
    }
  });
}

test('5v5: Spielplan und Sieger erscheinen live im Viewer', async ({ page, browser, baseURL }) => {
  await login(page, '/5v5/admin.html');
  for (const group of ['A', 'B']) {
    await page.locator('#teamGroup').selectOption(group);
    for (let i = 1; i <= 6; i++) {
      await page.locator('#teamName').fill(`5v5 ${group}${i}`);
      const response = page.waitForResponse(r => r.url().endsWith('/api/minis5/teams') && r.request().method() === 'POST');
      await page.locator('#btnAddTeam').click();
      expect((await response).ok()).toBeTruthy();
      await expect(page.locator('#teamName')).toHaveValue('');
    }
  }
  await page.locator('[data-page="matches"]').click();
  await page.locator('#sched-time').fill('09:00');
  await page.locator('#sched-dur').fill('10');
  await page.locator('#sched-break').fill('0');
  const generated = page.waitForResponse(r => r.url().endsWith('/api/minis5/matches/generate') && r.request().method() === 'POST');
  await page.locator('#sched-generate').click();
  expect((await generated).ok()).toBeTruthy();
  await expect(page.locator('.btnWinnerA')).toHaveCount(30);

  const viewer = await openViewer(browser, baseURL, '/5v5/viewer.html');
  await expect(viewer.locator('#matchesTable tbody tr')).toHaveCount(30);
  await viewer.evaluate(() => { window.e2ePageMarker = true; });
  const winner = page.waitForResponse(r => r.url().endsWith('/api/minis5/matches/updateResult') && r.request().method() === 'POST');
  await page.locator('.btnWinnerA').first().click();
  expect((await winner).ok()).toBeTruthy();
  await expect(viewer.locator('#matchesTable tbody')).toContainText('🏆');
  expect(await viewer.evaluate(() => window.e2ePageMarker)).toBe(true);
  await viewer.close();
});

test('3v3: nach drei Siegern erscheint Runde 2 live', async ({ page, browser, baseURL, request }) => {
  for (let i = 1; i <= 6; i++) {
    await post(request, '/api/teams', { name: `3v3 A${i}`, groupName: 'A' });
  }
  await login(page, '/3v3/admin');
  await page.locator('#tab-games').click();
  await page.locator('#sched-time').fill(schedule.timeHHMM);
  await page.locator('#sched-dur').fill(String(schedule.dur));
  await page.locator('#sched-break').fill(String(schedule.brk));
  const saved = page.waitForResponse(r => r.url().endsWith('/api/schedule/recalculate') && r.request().method() === 'POST');
  await page.locator('#sched-save').click();
  expect((await saved).ok()).toBeTruthy();
  const started = page.waitForResponse(r => r.url().endsWith('/api/matches/start/A') && r.request().method() === 'POST');
  await page.locator('#btnStartA').click();
  expect((await started).ok()).toBeTruthy();
  const viewer = await openViewer(browser, baseURL, '/3v3/viewer');
  await expect(viewer.locator('.roundBadge').first()).toHaveText('Runde 1');
  await viewer.evaluate(() => { window.e2ePageMarker = true; });
  for (let i = 0; i < 3; i++) {
    const response = page.waitForResponse(r => r.url().endsWith('/api/results/winner') && r.request().method() === 'POST');
    await page.locator('#matchesTable tbody button[data-action="winA"]').nth(i).click();
    expect((await response).ok()).toBeTruthy();
    await expect(page.locator('#matchesTable tbody .winIcon')).toHaveCount(i + 1);
  }
  const advanced = page.waitForResponse(r => r.url().endsWith('/api/funino/nextRound') && r.request().method() === 'POST');
  await page.locator('#btnNextRound').click();
  expect((await advanced).ok()).toBeTruthy();
  await expect(viewer.locator('.roundBadge').first()).toHaveText('Runde 2');
  expect(await viewer.evaluate(() => window.e2ePageMarker)).toBe(true);
  await viewer.close();
});

test('3v3: Statistik zeigt Teams und aktualisiert Siege über Runden und Wiederherstellung', async ({ browser, baseURL, request }) => {
  const viewer = await openViewer(browser, baseURL, '/3v3/viewer');
  try {
    await viewer.locator('#btnViewStatistics').click();
    await expect(viewer.locator('#statisticsMessage')).toContainText('noch keine Teams');
    for (const name of ['TSV Königsbrunn 1', 'Zebra', 'Ähre', 'Berta', 'Alpha', 'Test']) {
      await post(request, '/api/teams', { name, groupName: 'A' });
    }
    const tiles = viewer.locator('.statisticsTile');
    await expect(tiles).toHaveCount(6);
    await expect(viewer.locator('.statisticsName')).toHaveText([
      'Ähre', 'Alpha', 'Berta', 'Test', 'TSV Königsbrunn 1', 'Zebra'
    ]);
    const firstTeam = tiles.filter({ hasText: 'TSV Königsbrunn 1' });
    const secondTeam = tiles.filter({ hasText: 'Zebra' });
    await expect(firstTeam.locator('.teamLogo')).toBeVisible();
    await expect.poll(() => firstTeam.locator('.teamLogo').evaluate(image => image.naturalWidth)).toBeGreaterThan(0);
    await expect(firstTeam.locator('.statisticsWins')).toHaveText('0 Siege');
    for (const width of [1280, 390]) {
      await viewer.setViewportSize({ width, height: 900 });
      const positions = await firstTeam.evaluate(tile => {
        const box = selector => tile.querySelector(selector).getBoundingClientRect();
        return { logo: box('.teamLogoSlot').toJSON(), name: box('.statisticsName').toJSON(),
          wins: box('.statisticsWins').toJSON(), tile: tile.getBoundingClientRect().toJSON(),
          list: tile.parentElement.getBoundingClientRect().toJSON(),
          align: getComputedStyle(tile.querySelector('.statisticsWins')).textAlign };
      });
      expect(positions.logo.right).toBeLessThanOrEqual(positions.name.left);
      expect(positions.name.right).toBeLessThanOrEqual(positions.wins.left);
      expect(positions.wins.right).toBeLessThanOrEqual(positions.tile.right);
      expect(positions.align).toBe('right');
      expect(Math.abs(positions.tile.width - positions.list.width * (width > 680 ? 0.5 : 1))).toBeLessThan(1);
    }
    await post(request, '/api/matches/start/A', { schedule });
    const games = await (await request.get('/api/matches')).json();
    await post(request, '/api/results/winner', { matchId: games[0].id, winner: games[0].teamA_id });
    await expect(firstTeam.locator('.statisticsWins')).toHaveText('1 Sieg');
    const snapshot = await (await post(request, '/api/adminOps/snapshot')).json();
    const snapshots = await (await request.get('/api/adminOps/snapshots')).json();
    const snapshotId = snapshots.find(item => item.path === snapshot.path).id;
    await post(request, '/api/results/winner', { matchId: games[0].id, winner: games[0].teamB_id });
    await expect(secondTeam.locator('.statisticsWins')).toHaveText('1 Sieg');
    await post(request, `/api/adminOps/recover/${snapshotId}`);
    await expect(firstTeam.locator('.statisticsWins')).toHaveText('1 Sieg');
    await expect(secondTeam.locator('.statisticsWins')).toHaveText('0 Siege');
    for (const game of games.slice(1)) {
      await post(request, '/api/results/winner', { matchId: game.id, winner: game.teamA_id });
    }
    await post(request, '/api/funino/nextRound', {
      groupName: 'A', schedule,
      results: games.map(game => ({ field: game.field, winnerId: game.teamA_id, loserId: game.teamB_id }))
    });
    await expect(firstTeam.locator('.statisticsWins')).toHaveText('1 Sieg');
    const archived = (await (await request.get('/api/history/latest/A')).json()).items[0];
    expect((await request.patch(`/api/history/${archived.id}/winner`, { data: { winner: archived.teamB } })).ok()).toBeTruthy();
    await expect(firstTeam.locator('.statisticsWins')).toHaveText('0 Siege');
    await expect(secondTeam.locator('.statisticsWins')).toHaveText('1 Sieg');
  } finally {
    await viewer.close();
  }
});

test('Festival: Siege und Neuverteilung aktualisieren den Viewer', async ({ page, browser, baseURL }) => {
  await login(page, '/festival/g1/admin');
  const names = ['<img src=x onerror=alert(1)>', 'Festival 2', 'Festival 3', 'Festival 4'];
  for (const name of names) {
    await page.locator('#teamName').fill(name);
    const response = page.waitForResponse(r => r.url().endsWith('/api/festival/g1/teams') && r.request().method() === 'POST');
    await page.locator('button[onclick="addTeam()"]').click();
    expect((await response).ok()).toBeTruthy();
    await expect(page.locator('#teamName')).toHaveValue('');
  }
  await expect(page.locator('#teamTable tbody tr')).toHaveCount(4);
  const viewer = await openViewer(browser, baseURL, '/festival/g1/viewer');
  await expect(viewer.locator('#fieldsContainer')).toContainText(names[0]);
  await expect(viewer.locator('#fieldsContainer img')).toHaveCount(0);
  await expect(viewer.locator('#qrCode')).toHaveJSProperty('naturalWidth', 200);
  await viewer.evaluate(() => { window.e2ePageMarker = true; });
  const row = page.locator('#teamTable tbody tr').filter({ hasText: 'Festival 3' });
  const wins = page.waitForResponse(r => /\/api\/festival\/g1\/teams\/\d+\/wins$/.test(r.url()) && r.request().method() === 'POST');
  await row.locator('input').fill('3');
  await row.locator('input').press('Tab');
  expect((await wins).ok()).toBeTruthy();
  await page.locator('#fieldCount').fill('2');
  const meta = page.waitForResponse(r => r.url().endsWith('/api/festival/g1/meta') && r.request().method() === 'POST');
  await page.locator('button[onclick="saveFieldCount()"]').click();
  expect((await meta).ok()).toBeTruthy();
  const redistributed = page.waitForResponse(r => r.url().endsWith('/api/festival/g1/redistribute') && r.request().method() === 'POST');
  await page.locator('button[onclick="redistribute()"]').click();
  expect((await redistributed).ok()).toBeTruthy();
  const field1 = viewer.locator('.fieldCard').filter({ hasText: 'Feld 1' });
  await expect(field1).toContainText('Festival 3');
  await expect(field1.locator('.teamRow')).toHaveCount(2);
  await expect(viewer.locator('.fieldCard')).toHaveCount(2);
  expect(await viewer.evaluate(() => window.e2ePageMarker)).toBe(true);
  await viewer.close();
});

for (const mode of ['g1', 'g2']) {
  test(`Festival ${mode}: Reset entfernt nur Daten dieser Gruppe und aktualisiert den Viewer`, async ({ page, browser, baseURL, request }) => {
    await post(request, '/api/festival/g1/teams', { name: 'Festival G1' });
    await post(request, '/api/festival/g2/teams', { name: 'Festival G2' });
    await login(page, `/festival/${mode}/admin`);
    const viewer = await openViewer(browser, baseURL, `/festival/${mode}/viewer`);
    await expect(viewer.locator('#fieldsContainer')).toContainText(`Festival ${mode.toUpperCase()}`);
    await page.locator('a[href="/config.html"]').click();
    await expect(page).toHaveURL(/\/config\.html$/);
    page.on('dialog', dialog => dialog.accept(dialog.type() === 'prompt' ? 'RESET' : undefined));
    const reset = page.waitForResponse(r => r.url().endsWith(`/admin/reset-festival-${mode}`) && r.request().method() === 'POST');
    await page.locator(`#reset-festival-${mode}`).click();
    expect((await reset).ok()).toBeTruthy();
    await expect(viewer.locator('#fieldsContainer .teamRow')).toHaveCount(0);
    const other = mode === 'g1' ? 'g2' : 'g1';
    const remaining = await request.get(`/api/festival/${other}/teams`);
    expect((await remaining.json()).map(team => team.name)).toContain(`Festival ${other.toUpperCase()}`);
    await viewer.close();
  });
}

test('5v5-Viewer lädt ohne JavaScript-Fehler', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/5v5/viewer.html');
  await expect(page.locator('#matchesTable tbody')).toBeAttached();
  expect(errors).toEqual([]);
});
