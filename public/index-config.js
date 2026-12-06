const panel = document.getElementById('settingsPanel');
const loginForm = document.getElementById('settingsLogin');
const settingsForm = document.getElementById('settingsForm');
const message = document.getElementById('settingsMessage');
const password = document.getElementById('settingsPassword');
const title = document.getElementById('settingsTitle');
const date = document.getElementById('settingsDate');
const year = document.getElementById('settingsYear');
const backupSection = document.getElementById('backupSection');
const backupFile = document.getElementById('backupFile');

async function responseData(response) {
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'HTTP ' + response.status);
  return data;
}

function showAdminArea(visible) {
  settingsForm.hidden = !visible;
  backupSection.hidden = !visible;
}

function requireSession(response) {
  if (response.status === 401) {
    showAdminArea(false);
    loginForm.hidden = false;
    throw new Error('Sitzung abgelaufen. Bitte erneut anmelden.');
  }
  return response;
}

async function openSettings() {
  loginForm.hidden = true;
  showAdminArea(false);
  message.textContent = '';
  try {
    const auth = await fetch('/api/auth/me');
    if (auth.status === 401) {
      loginForm.hidden = false;
      return;
    }
    if (!auth.ok) throw new Error('Anmeldestatus: HTTP ' + auth.status);
    const settings = await responseData(await fetch('/api/meta'));
    title.value = settings.viewerTitle;
    date.value = settings.viewerDate;
    year.value = settings.yearLabel || '';
    showAdminArea(true);
  } catch (error) {
    message.textContent = 'Konfiguration konnte nicht geladen werden: ' + error.message;
  }
}

panel.addEventListener('toggle', () => {
  if (panel.open) openSettings();
});

loginForm.addEventListener('submit', async event => {
  event.preventDefault();
  message.textContent = '';
  try {
    await responseData(await fetch('/api/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: password.value })
    }));
    password.value = '';
    await openSettings();
  } catch (error) {
    password.value = '';
    message.textContent = 'Anmeldung fehlgeschlagen: ' + error.message;
  }
});

settingsForm.addEventListener('submit', async event => {
  event.preventDefault();
  message.textContent = '';
  try {
    const response = await fetch('/api/meta/settings', {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ viewerTitle: title.value, viewerDate: date.value, yearLabel: year.value })
    });
    const saved = await responseData(requireSession(response));
    title.value = saved.viewerTitle;
    date.value = saved.viewerDate;
    year.value = saved.yearLabel || '';
    message.textContent = 'Konfiguration gespeichert.';
  } catch (error) {
    message.textContent = 'Speichern fehlgeschlagen: ' + error.message;
  }
});

document.getElementById('backupDownload').addEventListener('click', async () => {
  message.textContent = '';
  try {
    const backup = await responseData(requireSession(await fetch('/api/adminOps/backup')));
    const name = 'hallenmasters-sicherung-' + String(backup.ts).replace(/[:.]/g, '-') + '.json';
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }));
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    message.textContent = 'Sicherung heruntergeladen: ' + name;
  } catch (error) {
    message.textContent = 'Sicherung fehlgeschlagen: ' + error.message;
  }
});

document.getElementById('backupRestore').addEventListener('click', async () => {
  message.textContent = '';
  const file = backupFile.files[0];
  if (!file) {
    message.textContent = 'Bitte zuerst eine Sicherungsdatei auswählen.';
    return;
  }
  let backup;
  try {
    backup = JSON.parse(await file.text());
  } catch {
    message.textContent = 'Die Datei ist keine gültige Sicherung.';
    return;
  }
  const created = new Date(backup?.ts);
  const label = Number.isNaN(created.getTime()) ? 'mit unbekanntem Zeitpunkt' : 'vom ' + created.toLocaleString('de-DE');
  if (!confirm('Sicherung ' + label + ' einspielen? Die aktuellen Daten aller Module werden ersetzt.')) return;
  try {
    const response = requireSession(await fetch('/api/adminOps/restore', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(backup)
    }));
    if (response.status === 413) throw new Error('Die Datei ist zu groß.');
    await responseData(response);
    backupFile.value = '';
    await openSettings();
    message.textContent = 'Sicherung eingespielt. Bitte Teams, Spiele und Viewer prüfen.';
  } catch (error) {
    message.textContent = 'Einspielen fehlgeschlagen: ' + error.message;
  }
});

document.getElementById('settingsLogout').addEventListener('click', async () => {
  try {
    await responseData(await fetch('/api/auth/logout', { method: 'POST' }));
    showAdminArea(false);
    loginForm.hidden = false;
    message.textContent = 'Abgemeldet.';
  } catch (error) {
    message.textContent = 'Abmeldung fehlgeschlagen: ' + error.message;
  }
});
