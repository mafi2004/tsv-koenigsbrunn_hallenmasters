---
title: 3. Königsbrunner Mini-Fußball Hallenmasters
description: Turnierverwaltung und Live-Viewer für das Hallenmasters
---

## 3. Königsbrunner Mini‑Fußball Hallenmasters
**Turnierverwaltung & Live‑Viewer für 3v3 und 5v5**

Dieses Repository enthält das komplette Web‑System für das  
**3. Königsbrunner Mini‑Fußball Hallenmasters** – bestehend aus:

- einem **Admin‑Panel** (Teams, Spielplan, Zeitmanagement)
- einem **Live‑Viewer** (Tiles, Spielplan, Teams, Hallenlayout, Regeln)
- einer **REST‑API** für Teams & Matches
- einem **Socket.IO‑System** für Live‑Updates
- getrennten Modulen für **3v3** und **5v5**
- Export/Import‑Funktionen
- QR‑Code‑Integration für Zuschauer

Das System ist vollständig mobiloptimiert und für Live‑Betrieb in der Halle ausgelegt.

---

## 🚀 Features

### **Admin‑Panel**
- Serverseitige Admin-Anmeldung mit Sitzungs-Cookie
- Teams verwalten (Hinzufügen, Löschen, Import/Export)
- Spielplan generieren (Startzeit, Spieldauer, Pausen)
- Ergebnisse setzen (Sieger A/B oder Reset)
- Live‑Statistiken (Zuschauer online, Gesamtbesucher)
- QR‑Code‑Generator für Viewer‑Link
- Sofortige Live‑Synchronisation über Socket.IO

### **Viewer**
- **Tiles‑Ansicht** (Spielfeldbelegung, 2 Felder)
- **Spielplan‑Tabelle**
- **Teams‑Übersicht**
- **Hallenlayout** mit Team‑Overlays
- **Regelübersicht**
- **Mirror‑Mode** (Ansicht spiegeln)
- Live‑Updates ohne Reload
- Mobile‑optimiert

---

## 📁 Projektstruktur

public/\
├── 3v3/\
│    ├── admin.html\
│    ├── viewer.html\
│    ├── minis3_admin.js\
│    ├── minis3_viewer.js\
│    └── minis3_styles.css\
├── 5v5/\
│    ├── admin.html\
│    ├── viewer.html\
│    ├── minis5_admin.js\
│    ├── minis5_viewer.js\
│    └── minis5_styles.css\
├── assets/\
│    ├── Fussballwappen_logo.png\
│    ├── bg_hallenmasters_Gym2.jpg\
│    ├── bg_hallenmasters_Gym2_mirrored.jpg\
│    ├── regeln.jpg\
│    └── save_the_date.jpg\
├── api/\
│    └── minis5 (Express‑API)\
└── socket.io/\


---

## 🔌 Backend‑API (Kurzüberblick)

### **Teams**

GET    /api/minis5/teams\
POST   /api/minis5/teams\
DELETE /api/minis5/teams\
DELETE /api/minis5/teams/:id\

### **Matches**

GET    /api/minis5/matches\
DELETE /api/minis5/matches\
POST   /api/minis5/matches/generate\
POST   /api/minis5/matches/updateResult\

### **QR‑Code**

GET /api/qr?text=...&size=128


---

## 🔄 Live‑Updates (Socket.IO)

Der Viewer und das Admin‑Panel reagieren auf folgende Events:

| Event              | Bedeutung |
|-------------------|-----------|
| `matches:updated` | Spielplan geändert |
| `winner:updated`  | Ergebnis geändert |
| `teams:updated`   | Teams geändert |
| `viewerCount5`    | Zuschauerzahl aktualisiert |
| `reset-5v5`       | Viewer/Admin neu laden |
| `reset-all`       | Gesamtsystem neu laden |

---

## 📦 Export / Import

### **Export**
Erzeugt eine Datei:

teams_export.json


mit:

- Teams
- Gruppen
- Zeitplan‑Einstellungen
- Export‑Zeitstempel

### **Import**
- Löscht alle Teams
- Übernimmt Zeitplan‑Einstellungen
- Fügt Teams neu ein

---

## 🔐 Passwortschutz

Der Server verlangt `ADMIN_PASSWORD` als Umgebungsvariable. Admin-Seiten
melden sich beim Server an; schreibende API-Aufrufe, Historie und Recovery
erfordern eine Sitzung. Das Cookie ist `HttpOnly`, `SameSite=Lax` und bei
HTTPS `Secure`. Eine Sitzung gilt maximal acht Stunden und endet auch bei
einem Serverneustart.

Für den öffentlichen Betrieb muss HTTPS eingerichtet sein. Hinter einem
vertrauenswürdigen Reverse-Proxy setzt `TRUST_PROXY=1` die Proxy-Erkennung.
Standardmäßig sind Anfragen und Socket-Verbindungen nur von derselben
Herkunft zugelassen. Zusätzliche vertrauenswürdige Herkünfte können als
kommagetrennte vollständige URLs in `ALLOWED_ORIGINS` angegeben werden.
Sitzungen werden im Serverprozess gehalten und sind nicht zwischen mehreren
Instanzen geteilt.

Das frühere Passwort war öffentlich. Setze im Deployment ein neues,
eindeutiges `ADMIN_PASSWORD` und starte den Dienst neu. Bewahre das Passwort
außerhalb des Repositorys auf.

---

## 🧩 Mirror‑Mode

Der Viewer kann per Checkbox die Ansicht spiegeln:

- Tiles: Feld 1 ↔ Feld 2  
- Hallenlayout: Team‑Overlays werden gespiegelt  
- Perfekt für Anzeige auf der gegenüberliegenden Hallenseite

---

## 📱 Responsive Design

- Mobile‑optimierte Schriftgrößen
- Tiles und Tabellen passen sich dynamisch an
- Hallenlayout skaliert sauber auf Smartphones

---

## 🛠 Lokale Entwicklung und Tests

Node.js 18 oder neuer ist erforderlich. Installiere die Abhängigkeiten und
starte den lokalen Server:

```powershell
npm ci
npm run dev:local
```

Der Server ist nur unter `127.0.0.1:3001` erreichbar und speichert Datenbank
und Snapshots unter `.local/`. `PORT` und `DATA_DIR` können über
Umgebungsvariablen geändert werden. `DB_PATH` überschreibt den Datenbankpfad;
beim lokalen Server muss dieser innerhalb von `DATA_DIR` liegen und darf nicht
die versionierte `tournament.db` sein.
Beende den Server mit `Ctrl+C`.

Für die lokale Anmeldung gilt standardmäßig `lokal-nur-entwicklung`. Dieser
Wert ist kein Produktionspasswort. Ein eigenes `ADMIN_PASSWORD` kann vor dem
Start als Umgebungsvariable gesetzt werden; dieselbe Variable muss dann auch
beim Seed-Befehl gesetzt sein.

In einem zweiten Terminal können Beispieldaten angelegt werden:

```powershell
npm run seed
```

Der Befehl funktioniert nur mit dem lokalen Entwicklungsserver und nur, wenn
alle Teamlisten leer sind. Bei einem Fehler können bereits angelegte Teams
erhalten bleiben. Ist `PORT` gesetzt, muss er in beiden Terminals gleich sein.

Öffne <http://127.0.0.1:3001/> und wähle 3v3, 5v5 oder eine Festivalgruppe.

Im 3v3-Modus spielt jedes Team drei Runden in A, B oder C. Nach der
Neuverteilung spielt es drei weitere Runden in D, E oder F. Die Startzeit der
Neuverteilung verwendet standardmäßig `Europe/Berlin`; mit
`TOURNAMENT_TIME_ZONE` kann eine andere IANA-Zeitzone gesetzt werden.

```powershell
npm test
npm run test:unit
npm run test:integration
```

Die Tests verwenden temporäre Datenbanken und starten ihren eigenen Server.
Für die Browser-Tests installierst du Chromium und startest die Tests:

```powershell
npx playwright install chromium
npm run test:e2e
```

Die End-to-End-Tests starten einen eigenen Server auf Port 34853 mit einer
temporären Datenbank. Ist der Port belegt, schlägt der Start fehl; mit
`E2E_PORT` kannst du einen anderen Port wählen. Ein bereits installierter
Chromium-Browser kann über `E2E_BROWSER_PATH` verwendet werden.

> [!WARNING]
> Die Tests löschen vor jedem Szenario die Daten des Testservers. Verwende
> niemals einen Server mit Turnierdaten oder eine öffentliche Instanz.

Für einen separat gestarteten lokalen Entwicklungsserver kannst du
`E2E_BASE_URL` auf dessen Origin setzen. Setze außerdem
`E2E_ALLOW_DESTRUCTIVE=1` und `E2E_ADMIN_PASSWORD` auf das Passwort dieses
Testservers. Nur lokale HTTP-Adressen sind erlaubt. Ohne diese ausdrückliche
Freigabe laufen keine Tests gegen einen bereits gestarteten Server.
Der HTML-Bericht liegt nach dem Testlauf unter `playwright-report/`.

`npm start` benötigt `ADMIN_PASSWORD` und verwendet weiterhin standardmäßig
`./tournament.db` und `logs/`.
Mit `DB_PATH` und `DATA_DIR` lassen sich diese Speicherorte überschreiben.
SQLite verwendet bei der Installation standardmäßig ein vorgefertigtes Binary.
Für einen Quelltext-Build kann `SQLITE_FROM_SOURCE=1` gesetzt werden; dazu sind
die erforderlichen Compiler und Python-Werkzeuge nötig.

> [!WARNING]
> Die öffentlichen Viewer benötigen keine Anmeldung. Richte vor einer
> Veröffentlichung HTTPS und ein neues Admin-Passwort im Deployment ein.

---

## 👤 Autor

**Markus Finke**  
TSV Königsbrunn – Jugendfußball  
Kontakt: finke.markus@gmx.de

---

## ❤️ Hinweise

Dieses System wurde speziell für das  
**3. Königsbrunner Mini‑Fußball Hallenmasters** entwickelt und ist modular aufgebaut, damit es für zukünftige Turniere leicht erweitert werden kann.





