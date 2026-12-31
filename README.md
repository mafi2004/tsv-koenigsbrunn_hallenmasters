---
title: Königsbrunner Mini-Fußball Hallenmasters
description: Turnierverwaltung und Live-Viewer für das Hallenmasters
---

## Turnierverwaltung und Live-Viewer

Das System verwaltet 3v3- und 5v5-Turniere sowie die Festivalgruppen 1 und 2.
Für jedes Modul gibt es eine Admin- und eine öffentliche Viewer-Seite.
Änderungen werden über Socket.IO an die Viewer übertragen. Die Admin-Seiten
bieten Teamverwaltung und modulabhängige Spiel- oder Feldeinstellungen.

Für die Turniervertretung gibt es eine [Betriebsanleitung](./HowTo.md).
Der [Architekturentwurf](./architecture.md) beschreibt Komponenten,
Datenflüsse und offene Betriebsfragen.

## Projektstruktur

* `public/3v3/`, `public/5v5/`, `public/festival/`: Admin- und Viewer-Oberflächen
* `public/config.html`: Reset der einzelnen Module oder des Gesamtsystems
* `routes/`: Express-Routen für die Module und gemeinsame Funktionen
* `middleware/`: Anmeldung und Herkunftsprüfung
* `db.js`, `utils/`: SQLite-Datenbank, Zeitfunktionen und Wiederherstellung
* `scripts/`, `tests/`: lokaler Testserver, Beispieldaten und Tests
* `server.js`: Server, Socket.IO-Namespaces und Reset-Routen

## API und Live-Updates

Viewer-Daten sind ohne Anmeldung lesbar. Änderungen, Reset, Historie und
Recovery erfordern eine Admin-Sitzung.
Die Startseite bietet eine passwortgeschützte allgemeine Konfiguration für
den gemeinsamen Viewer-Titel, das Viewer-Datum und das 3v3-Jahrgangslabel.
Dort lässt sich außerdem eine Sicherungsdatei mit den Turnierdaten aller
Module herunterladen und wieder einspielen.

| Bereich | Routen oder Namespace |
|---|---|
| Anmeldung | `/api/auth/login`, `/api/auth/logout`, `/api/auth/me` |
| 3v3 | `/api/teams`, `/api/matches`, `/api/results`, `/api/funino`, `/api/schedule`, `/api/meta` |
| 5v5 | `/api/minis5/teams`, `/api/minis5/matches` |
| Festival | `/api/festival/g1/teams`, `/api/festival/g1/meta`, `/api/festival/g1/redistribute`; entsprechend für `g2` |
| Recovery und Historie | `/api/adminOps`, `/api/history` |
| Reset | `/admin/reset-3v3`, `/admin/reset-5v5`, `/admin/reset-festival-g1`, `/admin/reset-festival-g2`, `/admin/reset-all` |
| QR-Code | `/api/qr?text=...&size=200` |

Socket.IO verwendet die Namespaces `/minis3`, `/minis5`, `/festival_g1` und
`/festival_g2`. Beispiele für Ereignisse sind `results:updated` und
`round:advanced` für 3v3, `matches:updated` für 5v5 sowie
`festival:teams:updated` und `festival:meta:updated` für Festivalgruppen.
Reset-Ereignisse aktualisieren die betroffenen Oberflächen.

## 5v5-Turniermodus

Der Turniermodus ergänzt den bisherigen 5v5-Spielbetrieb. Die Turnierleitung
pflegt Spielplan und Ergebnisse bei MeinTurnierplan. Im 5v5-Adminbereich unter
**Turniermodus** ruft sie die Daten zunächst mit der öffentlichen Turnier-ID ab.
Der separate Turnier-Viewer zeigt Spielplan, Gruppentabellen und Hallenbelegung.
Aktive Spiele werden bevorzugt angezeigt, sonst die nächsten offenen Spiele.

Der Server speichert die letzte erfolgreiche Momentaufnahme. Solange mindestens
ein Turnier-Viewer geöffnet ist, löst er für das freigegebene Turnier
`1pcx1e469w` zentrale automatische Abrufe aus. Zwischen allen Abrufversuchen,
einschließlich manueller, liegen mindestens 30 Sekunden. Für andere IDs ist
weiterhin nur ein manueller Abruf möglich. Bei Fehlern bleibt der letzte Stand
erhalten und der Viewer zeigt eine Warnung. Der Zeitstempel zeigt dessen Alter.

Der Turniermodus unterstützt derzeit zwei Spielfelder mit den Nummern 1 und 2.
Die Momentaufnahme ist Teil der allgemeinen Sicherung. Der Komplett-Reset
löscht sie, der 5v5-Reset des bisherigen Modus dagegen nicht. Wie die übrige
Datenbank geht sie ohne dauerhaften Datenträger beim Neustart verloren.
MeinTurnierplan hat diese Nutzung für das Turnier `1pcx1e469w` mit einem
Abrufintervall von 30 Sekunden erlaubt; die interne Schnittstelle kann sich
ohne Garantie ändern oder abgeschaltet werden.
Falls der Abruf wegen eines nicht vertrauenswürdigen TLS-Zertifikats fehlschlägt,
muss die zuständige Administration die Zertifikatskette prüfen. Node.js kann
zusätzliche vertrauenswürdige Zertifikate über `NODE_EXTRA_CA_CERTS` laden.
Die Zertifikatsprüfung darf nicht deaktiviert werden.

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

Die Oberflächen enthalten Regeln für unterschiedliche Bildschirmgrößen.
Eine vollständige Prüfung auf Smartphones, Tastaturbedienbarkeit und
Barrierefreiheit steht noch aus.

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
die Datenbank `tournament.db` im Projektverzeichnis sein.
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
Falls der Chromium-Download scheitert, kannst du unter Windows beispielsweise
das installierte Edge verwenden:

```powershell
$env:E2E_BROWSER_PATH = 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
npm run test:e2e
```

> [!WARNING]
> Die Tests löschen vor jedem Szenario die Daten des Testservers. Verwende
> niemals einen Server mit Turnierdaten oder eine öffentliche Instanz.

Für einen separat gestarteten lokalen Entwicklungsserver kannst du
`E2E_BASE_URL` auf dessen Origin setzen. Setze außerdem
`E2E_ALLOW_DESTRUCTIVE=1` und `E2E_ADMIN_PASSWORD` auf das Passwort dieses
Testservers. Nur lokale HTTP-Adressen sind erlaubt. Ohne diese ausdrückliche
Freigabe laufen keine Tests gegen einen bereits gestarteten Server.
Der HTML-Bericht liegt nach dem Testlauf unter `playwright-report/`.
Mit `Start-Process .\playwright-report\index.html` öffnest du ihn unter
PowerShell. Ein neuer Lauf kann einen vorhandenen Bericht überschreiben.

Für einen separaten Jest-Coverage-Bericht:

```powershell
node .\node_modules\jest\bin\jest.js --coverage --runInBand
Start-Process .\coverage\lcov-report\index.html
```

Der Bericht erfasst die von Jest instrumentierten Dateien, nicht die
Playwright-Abdeckung oder automatisch alle Projektdateien. Ein neuer Lauf
kann den vorhandenen Bericht unter `coverage/` überschreiben.

### GitHub Actions

Der Workflow `Tests` führt die Jest- und Browser-Tests bei Pushes und Pull
Requests sowie manuell über `Actions` aus. Die Zusammenfassung jedes Laufs
zeigt Testzahlen und Jest-Coverage für instrumentierte Dateien. Die
HTML-Berichte stehen dort 14 Tage lang als Artefakte zum Herunterladen bereit.

Falls der Workflow deaktiviert ist, aktiviere ihn auf GitHub unter `Actions` >
`Tests` > `Enable workflow`. Anschließend kannst du ihn über `Run workflow`
manuell starten, sobald die aktualisierte Workflow-Datei auf dem Standardbranch
liegt. Für automatische Läufe müssen die Änderungen gepusht werden.

`npm start` benötigt `ADMIN_PASSWORD` und verwendet weiterhin standardmäßig
`./tournament.db` und `logs/`.
Mit `DB_PATH` und `DATA_DIR` lassen sich diese Speicherorte überschreiben.
SQLite verwendet bei der Installation standardmäßig ein vorgefertigtes Binary.
Für einen Quelltext-Build kann `SQLITE_FROM_SOURCE=1` gesetzt werden; dazu sind
die erforderlichen Compiler und Python-Werkzeuge nötig.

## Deployment und Datenhaltung

| Variable | Funktion |
|---|---|
| `ADMIN_PASSWORD` | Erforderliches Admin-Passwort für `npm start` |
| `PORT` | Server-Port, standardmäßig `3001` |
| `DB_PATH` | Pfad zur SQLite-Datei, standardmäßig `./tournament.db` |
| `DATA_DIR` | Basis für `logs/` und Snapshots, standardmäßig das Arbeitsverzeichnis |
| `TOURNAMENT_TIME_ZONE` | Zeitzone für die 3v3-Neuverteilung, standardmäßig `Europe/Berlin` |
| `TRUST_PROXY` | Bei `1` wird ein vertrauenswürdiger Reverse-Proxy berücksichtigt |
| `ALLOWED_ORIGINS` | Kommagetrennte zusätzlich erlaubte vollständige Origins |
| `SQLITE_FROM_SOURCE` | Bei `1` SQLite bei der Installation aus dem Quelltext bauen |

Die Datenbank und Snapshots sind nicht mehr Teil der aktuellen Git-Version.
Ein neuer Checkout ohne vorhandene Datenbank startet mit leerem Datenbestand.
Bereits lokal vorhandene Dateien bleiben beim Entfernen aus Git erhalten.
Ältere Git-Commits können weiterhin Kopien enthalten.

> [!WARNING]
> Das Render-Deployment läuft im kostenlosen Tarif ohne dauerhaften
> Datenträger. Datenbank und Snapshots gehen verloren, wenn der Dienst nach
> 15 Minuten ohne Anfrage schlafen gelegt, neu bereitgestellt oder neu
> gestartet wird. Die Sicherungsdatei aus der allgemeinen Konfiguration der
> Startseite ist dort der einzige Schutz. Der Ablauf steht in der
> [Betriebsanleitung](./HowTo.md).

Ein Git-Update kann bisher versionierte Datenbank- und Snapshot-Dateien in
einem bestehenden Checkout entfernen. Sichere sie vor dem Update außerhalb
des Checkouts.

Für das Deployment auf Render:

1. Unter **Environment** `ADMIN_PASSWORD` und `TRUST_PROXY=1` setzen. Ohne
   `TRUST_PROXY=1` lehnt der Server Anmeldungen hinter dem HTTPS-Proxy von
   Render mit `Herkunft nicht erlaubt` ab.
2. Vor jedem Deployment eine Sicherungsdatei herunterladen und danach wieder
   einspielen. Ein Deployment startet mit leerer Datenbank.
3. Für dauerhafte Daten einen bezahlten Tarif mit Persistent Disk verwenden.
   `DB_PATH` und `DATA_DIR` müssen dann auf den Mount-Pfad der Disk zeigen.
4. Zeitzone und SQLite-Installation in der tatsächlichen Umgebung prüfen.
   Ein Quelltext-Build ist nur bei Bedarf zu aktivieren.
5. Nach einem Neustart kontrollieren, dass die Anmeldung funktioniert und die
   erwarteten Daten vorhanden sind.

Die öffentlichen Viewer benötigen keine Anmeldung. Admin-Sitzungen werden bei
einem Serverneustart ungültig.

---

## 👤 Autor

**Markus Finke**  
TSV Königsbrunn – Jugendfußball  
Kontakt: turnier@tsv-koenigsbrunn-fussball.de

---

## ❤️ Hinweise

Dieses System wurde speziell für das  
**3. Königsbrunner Mini‑Fußball Hallenmasters** entwickelt und ist modular aufgebaut, damit es für zukünftige Turniere leicht erweitert werden kann.





