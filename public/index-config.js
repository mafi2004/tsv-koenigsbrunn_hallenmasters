const panel = document.getElementById('settingsPanel');
const loginForm = document.getElementById('settingsLogin');
const settingsForm = document.getElementById('settingsForm');
const message = document.getElementById('settingsMessage');
const password = document.getElementById('settingsPassword');
const title = document.getElementById('settingsTitle');
const date = document.getElementById('settingsDate');
const year = document.getElementById('settingsYear');

async function responseData(response) {
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'HTTP ' + response.status);
  return data;
}

async function openSettings() {
  loginForm.hidden = true;
  settingsForm.hidden = true;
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
    settingsForm.hidden = false;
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
    if (response.status === 401) {
      settingsForm.hidden = true;
      loginForm.hidden = false;
      throw new Error('Sitzung abgelaufen. Bitte erneut anmelden.');
    }
    const saved = await responseData(response);
    title.value = saved.viewerTitle;
    date.value = saved.viewerDate;
    year.value = saved.yearLabel || '';
    message.textContent = 'Konfiguration gespeichert.';
  } catch (error) {
    message.textContent = 'Speichern fehlgeschlagen: ' + error.message;
  }
});

document.getElementById('settingsLogout').addEventListener('click', async () => {
  try {
    await responseData(await fetch('/api/auth/logout', { method: 'POST' }));
    settingsForm.hidden = true;
    loginForm.hidden = false;
    message.textContent = 'Abgemeldet.';
  } catch (error) {
    message.textContent = 'Abmeldung fehlgeschlagen: ' + error.message;
  }
});
