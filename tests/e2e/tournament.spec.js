const { test, expect } = require('@playwright/test');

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
