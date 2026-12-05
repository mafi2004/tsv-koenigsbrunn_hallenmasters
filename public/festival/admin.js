// /public/festival/admin.js
// -----------------------------------------------------------------------------
// Festival Admin – Teams, Felder, Spieltyp (3v3 / 5v5)
// -----------------------------------------------------------------------------

// Modus automatisch aus URL bestimmen (g1 oder g2)
const mode = window.location.pathname.split("/")[2];

// Socket.io Namespace für dieses Festival
const socket = io(`/festival_${mode}`);

socket.on("festival:teams:updated", loadTeams);
socket.on(`reset-festival-${mode}`, () => location.reload());
socket.on("reset-all", () => location.reload());
socket.on("festival:meta:updated", () => {
  loadFieldCount();
  loadGameType();
});

async function changeFestival(url, options) {
  try {
    const response = await fetch(url, options);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return true;
  } catch (error) {
    alert(`Aktion fehlgeschlagen: ${error.message}`);
    return false;
  }
}

// -------------------------------------------------------------
// TEAMS
// -------------------------------------------------------------
async function loadTeams() {
  const res = await fetch(`/api/festival/${mode}/teams`);
  const teams = await res.json();

  const tbody = document.querySelector("#teamTable tbody");
  tbody.innerHTML = "";

  teams.forEach(t => {
    const tr = document.createElement("tr");
    const id = document.createElement("td");
    id.textContent = t.id;
    const name = document.createElement("td");
    name.textContent = t.name;
    const wins = document.createElement("td");
    const input = document.createElement("input");
    input.type = "number";
    input.min = "0";
    input.value = t.wins || 0;
    input.addEventListener("change", () => updateWins(t.id, input.value));
    wins.appendChild(input);
    const field = document.createElement("td");
    field.textContent = t.field ?? "-";
    const actions = document.createElement("td");
    const remove = document.createElement("button");
    remove.className = "danger";
    remove.textContent = "X";
    remove.addEventListener("click", () => deleteTeam(t.id));
    actions.appendChild(remove);
    tr.append(id, name, wins, field, actions);
    tbody.appendChild(tr);
  });
}

async function updateWins(id, wins) {
  const saved = await changeFestival(`/api/festival/${mode}/teams/${id}/wins`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ wins: Number(wins) })
  });
  if (!saved) loadTeams();
}

async function addTeam() {
  const name = document.getElementById("teamName").value.trim();
  if (!name) return;

  const saved = await changeFestival(`/api/festival/${mode}/teams`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name })
  });
  if (!saved) return;

  document.getElementById("teamName").value = "";
  loadTeams();
}

async function deleteTeam(id) {
  if (await changeFestival(`/api/festival/${mode}/teams/${id}`, { method: "DELETE" })) loadTeams();
}

async function deleteAllTeams() {
  if (await changeFestival(`/api/festival/${mode}/teams`, { method: "DELETE" })) loadTeams();
}

// -------------------------------------------------------------
// FELDER
// -------------------------------------------------------------
async function loadFieldCount() {
  const res = await fetch(`/api/festival/${mode}/meta`);
  const data = await res.json();

  const fc = data?.festival?.fieldCount;
  document.getElementById("fieldInfo").textContent =
    fc ? `Aktuelle Feldanzahl: ${fc}` : "Noch keine Feldanzahl gesetzt.";
}

async function saveFieldCount() {
  const fieldCount = Number(document.getElementById("fieldCount").value);
  if (!fieldCount) return;

  const saved = await changeFestival(`/api/festival/${mode}/meta`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ fieldCount })
  });
  if (saved) loadFieldCount();
}

// -------------------------------------------------------------
// SPIELTYP (3v3 / 5v5)
// -------------------------------------------------------------
async function loadGameType() {
  const res = await fetch(`/api/festival/${mode}/meta`);
  const data = await res.json();

  const gt = data?.festival?.gameType || "3v3";
  document.getElementById("gameType").value = gt;
}

async function saveGameType() {
  const gameType = document.getElementById("gameType").value;

  const saved = await changeFestival(`/api/festival/${mode}/meta`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ gameType })
  });
  if (saved) loadGameType();
}

// -------------------------------------------------------------
// NEUVERTEILUNG
// -------------------------------------------------------------
async function redistribute() {
  const res = await fetch(`/api/festival/${mode}/meta`);
  const meta = await res.json();
  const fieldCount = meta?.festival?.fieldCount;

  if (!fieldCount) {
    alert("Bitte zuerst die Feldanzahl setzen!");
    return;
  }

  const saved = await changeFestival(`/api/festival/${mode}/redistribute`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ fieldCount })
  });
  if (saved) loadTeams();
}

// -------------------------------------------------------------
// Festival Settings
// -------------------------------------------------------------
async function loadGameSettings() {
  const res = await fetch(`/api/festival/${mode}/meta`);
  const data = await res.json();
  const m = data?.festival || {};

  document.getElementById("startTime").value    = m.startTime    || "";
  document.getElementById("gameDuration").value = m.gameDuration || "";
  document.getElementById("gameCount").value    = m.gameCount    || "";
}

async function saveGameSettings() {
  const startTime    = document.getElementById("startTime").value;
  const gameDuration = Number(document.getElementById("gameDuration").value);
  const gameCount    = Number(document.getElementById("gameCount").value);

  const saved = await changeFestival(`/api/festival/${mode}/meta`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ startTime, gameDuration, gameCount })
  });
  if (saved) loadGameSettings();
}

async function loadAgeGroup() {
  const res = await fetch(`/api/festival/${mode}/meta`);
  const data = await res.json();
  const m = data?.festival || {};

  document.getElementById("ageGroup").value = m.ageGroup || "";
}

async function saveAgeGroup() {
  const ageGroup = document.getElementById("ageGroup").value;

  const saved = await changeFestival(`/api/festival/${mode}/meta`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ageGroup })
  });
  if (saved) loadAgeGroup();
}



// -------------------------------------------------------------
// INITIAL LOAD
// -------------------------------------------------------------
loadTeams();
loadFieldCount();
loadGameType();
loadGameSettings();
loadAgeGroup();
