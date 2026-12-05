(function () {
  const nativeFetch = window.fetch.bind(window);
  let overlay = document.getElementById('pwOverlay');
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.id = 'pwOverlay';
    const box = document.createElement('div');
    box.className = 'pwBox';
    const title = document.createElement('h2');
    title.textContent = 'Admin Login';
    const input = document.createElement('input');
    input.id = 'pwInput';
    input.type = 'password';
    input.placeholder = 'Passwort';
    const button = document.createElement('button');
    button.id = 'pwBtn';
    button.textContent = 'Login';
    const error = document.createElement('div');
    error.id = 'pwError';
    box.append(title, input, button, error);
    overlay.appendChild(box);
    document.body.appendChild(overlay);
  }
  const input = document.getElementById('pwInput');
  const button = document.getElementById('pwBtn');
  const error = document.getElementById('pwError');

  function showLogin(message) {
    overlay.style.display = 'flex';
    error.textContent = message || '';
    error.style.display = message ? 'block' : 'none';
    input.focus();
  }

  window.fetch = async function (resource, options) {
    const response = await nativeFetch(resource, options);
    const url = new URL(typeof resource === 'string' ? resource : resource.url, window.location.href);
    if (url.origin === window.location.origin && response.status === 401 &&
        !url.pathname.startsWith('/api/auth/')) {
      showLogin('Sitzung abgelaufen. Bitte erneut anmelden.');
      throw new Error('Anmeldung erforderlich.');
    }
    return response;
  };

  async function login() {
    button.disabled = true;
    try {
      const response = await nativeFetch('/api/auth/login', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: input.value })
      });
      input.value = '';
      if (!response.ok) {
        const result = await response.json();
        showLogin(result.error || 'Anmeldung fehlgeschlagen.');
        return;
      }
      window.location.reload();
    } catch (err) {
      showLogin('Anmeldung fehlgeschlagen: ' + err.message);
    } finally {
      button.disabled = false;
    }
  }
  button.addEventListener('click', login);
  input.addEventListener('keydown', event => { if (event.key === 'Enter') login(); });

  let logout = document.getElementById('adminLogout');
  if (!logout) {
    logout = document.createElement('button');
    logout.id = 'adminLogout';
    logout.textContent = 'Logout';
    document.body.appendChild(logout);
  }
  logout.addEventListener('click', async () => {
    try {
      const response = await nativeFetch('/api/auth/logout', { method: 'POST' });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      showLogin('Abgemeldet.');
    } catch (err) {
      alert('Abmeldung fehlgeschlagen: ' + err.message);
    }
  });

  nativeFetch('/api/auth/me').then(response => {
    if (response.ok) overlay.style.display = 'none';
    else if (response.status === 401) showLogin();
    else showLogin('Sitzung konnte nicht geprüft werden: HTTP ' + response.status);
  }).catch(err => showLogin('Sitzung konnte nicht geprüft werden: ' + err.message));
})();
