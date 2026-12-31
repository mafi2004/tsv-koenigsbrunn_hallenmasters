// public/5v5/minis5_viewer.js

// Basis‑URL für alle API‑Requests des 5v5‑Viewers
const API_BASE = window.location.origin + '/api/minis5';
const TOURNAMENT_MODE = new URLSearchParams(window.location.search).get('mode') === 'tournament';

// Verbindungstatus‑Element (oben rechts)
const connState = document.getElementById("connState");

// Pokal‑Icon für Siegerdarstellung
function addTrophy(element) {
  const trophy = document.createElement('span');
  trophy.style.cssText = 'color:#facc15; margin-left:6px;';
  trophy.textContent = '🏆';
  element.appendChild(trophy);
}

// Ob die Ansicht gespiegelt werden soll (für Hallenlayout & Tiles)
let MIRROR_MODE = false; 


/* ============================================================================
   STATUS‑ANZEIGE
   - Setzt Text + Farbe im Header
============================================================================ */
function setStatus(text, color) {
    connState.textContent = text;
    connState.style.color = color;
}


/* ============================================================================
   ANSICHT SPIEGELN
   - Wird durch Checkbox im Header ausgelöst
   - Aktualisiert alle Views (Tiles, Tabelle, Halle)
============================================================================ */
function toggleMirror() {
  MIRROR_MODE = document.getElementById("mirrorView").checked;
  refreshAll(); // wird später definiert
}


/* ============================================================================
   HELPER
============================================================================ */

/**
 * safeFetch(path)
 * - Holt JSON vom Server
 * - Wirft Fehler bei HTTP‑Fehlern
 */
async function safeFetch(path) {
  const res = await fetch(API_BASE + path);
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return res.json();
}

/**
 * groupClass(g)
 * - Liefert CSS‑Klasse für Gruppenfarben (A/B)
 */
function groupClass(g) {
  const x = String(g || '').trim().toUpperCase();
  if (x === 'A') return 'grpA';
  if (x === 'B') return 'grpB';
  if (TOURNAMENT_MODE && x === 'C') return 'grpC';
  if (TOURNAMENT_MODE && x === 'D') return 'grpD';
  return '';
}

function currentMatches(matches) {
  if (!TOURNAMENT_MODE) return matches.filter(m => !m.winner).slice(0, 2);
  const active = matches.filter(m => m.active);
  if (active.length) return active;
  const next = matches.find(m => !m.complete);
  return next ? matches.filter(m => !m.complete && m.dateAndTime === next.dateAndTime) : [];
}

/* ============================================================================
   NAVIGATION (Tabs)
   - Buttons mit data-page="tiles" → zeigt #page-tiles
   - Buttons mit data-page="list"  → zeigt #page-list
   - usw.
============================================================================ */
function initNav() {
  const buttons = document.querySelectorAll('.navBtn');
  const pages   = document.querySelectorAll('.page');

  buttons.forEach(btn => {
    btn.addEventListener('click', () => {
      const page = btn.dataset.page;

      // Aktiven Button markieren
      buttons.forEach(b =>
        b.classList.toggle('navBtn-active', b === btn)
      );

      // Passende Seite anzeigen
      pages.forEach(p =>
        p.classList.toggle('page-active', p.id === 'page-' + page)
      );
    });
  });
}


/* ============================================================================
   TILES‑RENDERING (5v5 → 2 Felder)
   - Gruppiert Spiele nach Uhrzeit
   - Sortiert Felder 1/2
   - Markiert die nächsten 2 Spiele als "currentMatch"
   - Unterstützt Spiegelmodus (Feld 1 ↔ 2)
============================================================================ */
function renderTiles(matches) {
  const cont = document.getElementById('tilesContainer');
  cont.innerHTML = '';

  // Keine Spiele vorhanden
  if (!Array.isArray(matches) || !matches.length) {
    cont.textContent = 'Noch keine Spiele geplant.';
    return;
  }

  // Spiele nach Startzeit gruppieren
  const rowsByTime = new Map();
  matches.forEach(m => {
    const t = TOURNAMENT_MODE ? m.dateAndTime.slice(0, 16) : (m.plannedStart || '–');
    if (!rowsByTime.has(t)) rowsByTime.set(t, []);
    rowsByTime.get(t).push(m);
  });

  const times = Array.from(rowsByTime.keys());

  // Die nächsten 2 Spiele hervorheben
  const upcoming = currentMatches(matches);
  const upcomingIds = upcoming.map(m => m.id);

  // Für jede Zeitreihe eine Zeile rendern
  times.forEach(time => {
    const rowEl = document.createElement('div');
    rowEl.className = 'tilesRow';

    // Zeitspalte
    const timeCol = document.createElement('div');
    timeCol.className = 'timeCol';
    timeCol.textContent = TOURNAMENT_MODE ? time.slice(11, 16) : time;
    rowEl.appendChild(timeCol);

    // Grid für 2 Felder
    const grid = document.createElement('div');
    grid.className = 'grid2';

    // Spiele dieser Zeit nach Feld sortieren
    const ms = rowsByTime.get(time)
      .sort((a, b) => Number(a.field) - Number(b.field));
    
    // Felder 1 und 2 rendern
    for (let f = 1; f <= 2; f++) {

      // Spiegelmodus: Feld 1 ↔ 2
      let fieldNo = f;
      if (MIRROR_MODE) {
        if (fieldNo === 1) fieldNo = 2;
        else if (fieldNo === 2) fieldNo = 1;
      }

      const m = ms.find(x => Number(x.field) === fieldNo) || null;

      const tile = document.createElement('div');
      tile.className = 'tile';

      // Markierung für "nächstes Spiel"
      if (m && upcomingIds.includes(m.id)) {
        tile.classList.add("currentMatch");
      }

      if (m) {
        const cls = groupClass(m.groupName);

        const details = document.createElement('div');
        details.className = 'matchDetails';
        const group = document.createElement('span');
        group.className = 'pill ' + cls;
        group.textContent = TOURNAMENT_MODE ? m.phase : 'Gruppe ' + m.groupName;
        const round = document.createElement('span');
        round.textContent = TOURNAMENT_MODE && m.round == null ? '' : 'Runde ' + (m.round != null ? m.round : '–');
        const field = document.createElement('span');
        field.textContent = 'Feld ' + m.field;
        details.append(group, round, field);

        // Hauptbereich (Team A / Team B)
        const main = document.createElement('div');
        main.className = 'tileMain';

        const teamAName = document.createElement('span');
        const teamBName = document.createElement('span');
        teamAName.className = 'teamName teamA';
        teamBName.className = 'teamName teamB';
        teamAName.textContent = m.teamA_name || m.teamA || '';
        teamBName.textContent = m.teamB_name || m.teamB || '';
        const logoA = createTeamLogo(m.teamA_name || (typeof m.teamA === 'string' ? m.teamA : ''));
        const logoB = createTeamLogo(m.teamB_name || (typeof m.teamB === 'string' ? m.teamB : ''));
        const top = document.createElement('div');
        top.className = 'matchTop';
        const logoSlotA = document.createElement('span');
        const logoSlotB = document.createElement('span');
        logoSlotA.className = logoSlotB.className = 'teamLogoSlot';
        if (logoA) logoSlotA.appendChild(logoA);
        if (logoB) logoSlotB.appendChild(logoB);
        top.append(logoSlotA, details, logoSlotB);
        if (m.winner === 'A') addTrophy(teamAName);
        if (m.winner === 'B') addTrophy(teamBName);
        const names = document.createElement('div');
        names.className = 'matchNames';
        names.append(teamAName, teamBName);
        main.append(top, names);
        if (TOURNAMENT_MODE && m.scoreA != null && m.scoreB != null) {
          const result = document.createElement('div');
          result.textContent = `${m.scoreA} : ${m.scoreB}`;
          main.appendChild(result);
        }

        if (m.winner === "A") {
          teamAName.classList.add("winner");
          teamBName.classList.add("loser");
        }
        if (m.winner === "B") {
          teamBName.classList.add("winner");
          teamAName.classList.add("loser");
        }

        tile.append(main);
      } else {
        // Kein Spiel auf diesem Feld
        tile.textContent = '–';
      }

      grid.appendChild(tile);
    }

    rowEl.appendChild(grid);
    cont.appendChild(rowEl);
  });
}


/* ============================================================================
   TABELLEN‑RENDERING
   - Zeigt alle Spiele in Tabellenform
   - Markiert die nächsten 2 Spiele
============================================================================ */
function renderTable(matches) {
  const tbody = document.querySelector('#matchesTable tbody');
  tbody.innerHTML = '';

  const upcoming = currentMatches(matches);
  const upcomingIds = upcoming.map(m => m.id);

  matches.forEach(m => {
    const tr = document.createElement('tr');

    const cls = groupClass(m.groupName);
    if (cls) tr.classList.add(cls);

    const cell = value => {
      const td = document.createElement('td');
      td.textContent = value ?? '';
      return td;
    };
    const group = document.createElement('td');
    const badge = document.createElement('span');
    badge.className = 'pill ' + cls;
    badge.textContent = TOURNAMENT_MODE ? m.phase : m.groupName;
    group.appendChild(badge);
    const teamA = cell(m.teamA_name || m.teamA || '');
    const teamB = cell(m.teamB_name || m.teamB || '');
    if (m.winner === 'A') addTrophy(teamA);
    if (m.winner === 'B') addTrophy(teamB);
    tr.append(cell(TOURNAMENT_MODE ? m.number : m.id), group, cell(m.plannedStart || '–'), cell(m.field), teamA, teamB);
    if (TOURNAMENT_MODE) tr.appendChild(cell(m.scoreA != null && m.scoreB != null ? `${m.scoreA} : ${m.scoreB}` : '–'));
    
    if (upcomingIds.includes(m.id)) {
      tr.classList.add("currentMatch");
    }

    tbody.appendChild(tr);
  });
}


/* ============================================================================
   TEAMS‑RENDERING
   - Baut die Teamübersicht für Gruppe A und B
   - Zeigt Teamanzahl + Teamliste je Gruppe
============================================================================ */
function renderTeams(teams) {
  const grid = document.getElementById('teamsGrid');
  grid.innerHTML = '';

  // Feste Gruppenreihenfolge
  const groups = TOURNAMENT_MODE
    ? [...new Set(teams.map(team => team.groupName))]
    : ['A', 'B'];

  groups.forEach(g => {
    // Karte für Gruppe A/B
    const card = document.createElement('div');
    card.className = 'teamCard ' + groupClass(g);

    // Kopfbereich der Karte
    const head = document.createElement('div');
    head.className = 'teamCardHeader';

    // Badge "Gruppe A/B"
    const badge = document.createElement('span');
    badge.className = 'teamBadge ' + groupClass(g);
    badge.textContent = 'Gruppe ' + g;

    // Anzahl Teams in dieser Gruppe
    const count = document.createElement('span');
    count.className = 'teamCount';
    const c = teams.filter(t => String(t.groupName).toUpperCase() === g).length;
    count.textContent = `${c} Team(s)`;

    head.append(badge, count);
    card.appendChild(head);

    // UL-Liste für Teams
    const ul = document.createElement('ul');
    ul.className = 'teamList';

    // Teams der Gruppe einfügen
    teams
      .filter(t => String(t.groupName).toUpperCase() === g)
      .forEach(t => {
        const li = document.createElement('li');
        li.className = 'teamItem';

        const dot = document.createElement('span');
        dot.className = 'teamDot ' + groupClass(g);

        const name = document.createElement('span');
        name.textContent = t.name;

        li.append(dot, name);
        ul.appendChild(li);
      });

    card.appendChild(ul);
    grid.appendChild(card);
  });
}


/* ============================================================================
   HALLENLAYOUT‑RENDERING
   - Zeigt Hallenbild (normal oder gespiegelt)
   - Zeigt Team‑Overlays für die nächsten 2 Spiele
   - Unterstützt Spiegelmodus (Feld 1 ↔ 2)
============================================================================ */
function updateHallenlayout(matches) {
  const img = document.getElementById("hallImage");

  // Hintergrundbild je nach Spiegelmodus
  if (MIRROR_MODE) {
    img.src = "/assets/bg_hallenmasters_Gym2_mirrored.jpg";
  } else {
    img.src = "/assets/bg_hallenmasters_Gym2.jpg"; 
  } 
    
  // Alle Overlays zurücksetzen
  document.querySelectorAll('.team-overlay').forEach(el => {
    el.textContent = '';
    el.className = 'team-overlay';
  });
  
  // Keine Spiele → nichts anzeigen
  if (!matches || matches.length === 0) return;

  // Die nächsten 2 Spiele ohne Sieger
  const current = currentMatches(matches);

  current.forEach(m => {
    let fieldNo = m.field;

    // Spiegelmodus: Feld 1 ↔ 2
    if (MIRROR_MODE) {
      if (fieldNo === 1) fieldNo = 2;
      else if (fieldNo === 2) fieldNo = 1;
    }

    // Elemente für Team A/B
    let elA = document.getElementById(`field${fieldNo}-teamA`);
    let elB = document.getElementById(`field${fieldNo}-teamB`);

    // Bei Spiegelmodus A/B tauschen
    if (MIRROR_MODE) {
      elB = document.getElementById(`field${fieldNo}-teamA`);
      elA = document.getElementById(`field${fieldNo}-teamB`);
    }

    // Team A anzeigen
    if (elA) {
      elA.textContent = m.teamA_name || '';
      if (m.groupName && /^[a-z0-9_-]+$/i.test(m.groupName)) elA.classList.add(`group-${m.groupName.toUpperCase()}`);
    }

    // Team B anzeigen
    if (elB) {
      elB.textContent = m.teamB_name || '';
      if (m.groupName && /^[a-z0-9_-]+$/i.test(m.groupName)) elB.classList.add(`group-${m.groupName.toUpperCase()}`);
    }
  });
}


/* ============================================================================
   SOCKET.IO – LIVE‑UPDATES
   - Aktualisiert Viewer bei Änderungen (Sieger, Matches, Teams)
   - Zeigt Verbindungstatus
   - Aktualisiert Zuschauerzahl
============================================================================ */
function initSocket() {
  if (typeof io !== 'function') return;

  const s = io("/minis5", {
    path: '/socket.io',
    transports: ['websocket', 'polling'],
    reconnectionAttempts: 10,
    timeout: 10000
  });

  // Bei jedem Update → alles neu laden
  const reload = () => refreshAll();

  s.on('connect', reload);
  s.on('resultUpdate', reload);
  s.on('results:updated', reload);
  s.on('matches:updated', reload);
  s.on('winner:updated', reload);
  s.on('teams:updated', reload);
  s.on('tournament:updated', reload);
  s.on('event-settings:updated', applyViewerHeader);
  s.on('recovery:done', () => {
    loadViewerHeader();
    if (TOURNAMENT_MODE) refreshAll();
  });

  // Reset-Befehle
  s.on("reset-5v5", () => { location.reload(); });
  s.on("reset-all", () => { location.reload(); });

  // Verbindung hergestellt
  s.on("connect", () => {
    setStatus("verbunden", "#22c55e");
    loadViewerHeader();
  });

  // Live-Zuschauerzahl
  s.on("viewerCount5", count => {
    const el = document.getElementById("viewerCount");
    if (el) el.textContent = "Zuschauer online: " + count;
  });

  // Verbindung verloren
  s.on("disconnect", () => {
    setStatus("getrennt", "#ef4444");
  });

  // Matches aktualisiert → kurze Statusmeldung
  s.on("matches:updated", () => {
    setStatus("Update empfangen", "#22c55e");
    setTimeout(() => setStatus("verbunden", "#22c55e"), 1500);
  });

  // Falls winner:updated genutzt wird
  s.on("winner:updated", () => {
    setStatus("Update empfangen", "#22c55e");
    setTimeout(() => setStatus("verbunden", "#22c55e"), 1500);
  });
}


/* ============================================================================
   WERBE‑KACHEL (Sommerfestival)
   - Ein-/Ausklappbar
============================================================================ */
function initAdTile() {
  const tile   = document.getElementById("adTile");
  const header = document.getElementById("adHeader");
  const body   = document.getElementById("adBody");
  const icon   = tile.querySelector(".adToggleIcon");

  header.addEventListener("click", () => {
    const expanded = tile.getAttribute("aria-expanded") === "true";
    tile.setAttribute("aria-expanded", !expanded);

    // Body ein-/ausblenden
    body.style.display = expanded ? "none" : "block";

    // Pfeil drehen
    icon.textContent = expanded ? "›" : "‹";
  });
}

document.addEventListener("DOMContentLoaded", initAdTile);


/* ============================================================================
   REFRESH ALL
   - Lädt alle relevanten Daten (Matches + Teams)
   - Rendert:
       • Tiles (Spielfeldbelegung)
       • Tabelle (Spielplan)
       • Teams (Teamübersicht)
       • Hallenlayout (Team-Overlays)
   - Wird bei:
       • Initialem Laden
       • Socket-Updates
       • Mirror-Mode-Wechsel
       • Intervall (Turnier: 30 Sekunden, sonst 20 Sekunden)
============================================================================ */
async function refreshAll() {
  try {
    // Daten vom Server holen
    let matches;
    let teams;
    if (TOURNAMENT_MODE) {
      const data = await safeFetch('/tournament?viewer=1');
      const status = document.getElementById('tournamentStatus');
      if (!data.tournament) {
        delete status.dataset.lastSuccess;
        status.textContent = 'Noch kein Turnier abgerufen. Bitte die Turnierleitung informieren.';
        renderTiles([]);
        renderTable([]);
        renderTeams([]);
        updateHallenlayout([]);
        renderStandings([]);
        return;
      }
      status.dataset.lastSuccess = `Turnier: ${data.tournament.name} · Stand: ${new Date(data.updatedAt).toLocaleString('de-DE')}`;
      status.textContent = status.dataset.lastSuccess +
        (data.refreshError ? ` · ${data.refreshError}` :
          data.tournamentId !== '1pcx1e469w' ? ' · Nur manuelle Aktualisierung' : '');
      matches = data.tournament.matches;
      teams = data.tournament.teams;
      renderStandings(data.tournament.standings);
    } else {
      matches = await safeFetch('/matches');
      teams = await safeFetch('/teams');
    }

    // Alle Views aktualisieren
    renderTiles(matches);
    renderTable(matches);
    renderTeams(teams);
    updateHallenlayout(matches);

  } catch (e) {
    if (TOURNAMENT_MODE) {
      const status = document.getElementById('tournamentStatus');
      status.textContent = (status.dataset.lastSuccess ? status.dataset.lastSuccess + ' · ' : '') +
        'Turnierdaten konnten nicht aktualisiert werden. ' +
        (status.dataset.lastSuccess ? 'Der letzte angezeigte Stand bleibt erhalten: ' : '') + e.message;
    } else {
      document.getElementById('tilesContainer').textContent = 'Fehler beim Laden: ' + e.message;
    }
  }
}

function renderStandings(standings) {
  const container = document.getElementById('standingsContainer');
  container.replaceChildren();
  standings.forEach(group => {
    const heading = document.createElement('h3');
    heading.textContent = `Gruppe ${group.groupName}`;
    const table = document.createElement('table');
    const header = document.createElement('tr');
    ['Platz', 'Team', 'Spiele', 'Tore', 'Differenz', 'Punkte'].forEach(label => {
      const th = document.createElement('th');
      th.textContent = label;
      header.appendChild(th);
    });
    const thead = document.createElement('thead');
    thead.appendChild(header);
    table.appendChild(thead);
    const body = document.createElement('tbody');
    group.rows.forEach(row => {
      const tr = document.createElement('tr');
      [row.rank, row.name, row.played, row.goals, row.difference, row.points].forEach((value, index) => {
        const td = document.createElement('td');
        if (index === 1) {
          const team = document.createElement('span');
          team.className = 'standingsTeam';
          const logo = createTeamLogo(row.name);
          if (logo) {
            const slot = document.createElement('span');
            slot.className = 'teamLogoSlot';
            slot.appendChild(logo);
            team.appendChild(slot);
          }
          const name = document.createElement('span');
          name.textContent = value == null ? '–' : value;
          team.appendChild(name);
          td.appendChild(team);
        } else {
          td.textContent = value == null ? '–' : value;
        }
        tr.appendChild(td);
      });
      body.appendChild(tr);
    });
    table.appendChild(body);
    const wrap = document.createElement('div');
    wrap.className = 'tableWrap';
    wrap.appendChild(table);
    container.append(heading, wrap);
  });
}


/* ============================================================================
   INIT – Hauptstartpunkt des Viewers
   - Initialisiert:
       • Socket.IO Live-Updates
       • Navigation
       • Erstes Laden aller Daten
       • Automatisches Refresh-Intervall
============================================================================ */
document.addEventListener('DOMContentLoaded', () => {

  if (TOURNAMENT_MODE) {
    document.getElementById('viewerMode').textContent = 'Modus: 5v5 Turnier';
    document.getElementById('tournamentStatus').hidden = false;
    document.getElementById('standingsNav').hidden = false;
    document.getElementById('scoreHeading').hidden = false;
    document.querySelector('[data-page="rules"]').hidden = true;
  }
  loadViewerHeader();
  initSocket();   // Live-Updates aktivieren
  initNav();      // Navigation (Tabs)
  refreshAll();   // Erstes Laden

  setInterval(refreshAll, TOURNAMENT_MODE ? 30000 : 20000);
});
