---
description: "Umsetzungsplan: Hallenmasters lokal lauffähig und testbar machen, verifizierte Fehler beheben, Admin-Zugriff absichern"
applyTo: '.copilot-tracking/changes/2026-12-05/hallenmasters-stabilisierung-changes.md'
---
<!-- markdownlint-disable-file -->
# Implementation Plan: Hallenmasters Stabilisierung und Testbarkeit

## Overview

Das Turniersystem wird zuerst lokal lauffähig und automatisiert testbar gemacht; danach wird jeder gefundene Fehler mit einem vorher fehlschlagenden Regressionstest behoben und der Admin-Zugriff serverseitig abgesichert.

## Objectives

### User Requirements

* Plan, wie die gefundenen Probleme abgearbeitet und getestet werden. Quelle: Anfrage vom 2026-12-05
* Tests müssen auch gegen einen lokal laufenden Server möglich sein. Quelle: Anfrage vom 2026-12-05

### Derived Objectives

* `npm ci` läuft auf einem Windows-Entwicklungsrechner ohne Compiler-Schritt durch. Abgeleitet aus: F-01
* Jede Fehlerbehebung beginnt mit einem Test, der vor der Korrektur rot ist. Abgeleitet aus: F-02, es gibt derzeit kein Sicherheitsnetz
* Tests und lokaler Betrieb schreiben nie in die versionierte `tournament.db` oder nach `logs/`. Abgeleitet aus: fester Datenbankpfad in `db.js` (Zeile 19) und `process.cwd()` in `utils/recovery.js` und `routes/history.js`
* Viewer-Seiten und lesende Schnittstellen bleiben ohne Anmeldung erreichbar. Abgeleitet aus: Zuschauer nutzen den QR-Code ohne Konto

## Context Summary

### Befunde und Beleglage

Durch Ausführung am 2026-12-05 belegt (Server aus temporärem Verzeichnis auf Port 3099, Wegwerf-Datenbank):

* F-01: `npm ci` scheitert im `postinstall` (`npm rebuild sqlite3 --build-from-source`). node-gyp 8.4.1 läuft nicht mit Python 3.13 (`No module named 'distutils'`). Mit dem vorgefertigten Binary (`npm rebuild sqlite3`) lädt SQLite und der Server startet.
* F-02: Jest meldet 4 von 4 Suiten und 5 von 5 Tests rot. Ursachen: Import einer nicht existierenden Funktion, falsche Routen (404), Browser-Skript ohne Export, fehlender Testserver.
* F-03a: `POST /admin/reset-all` liefert ohne Anmeldung 200 und löscht alles.
* F-05: Nach dem Speichern von Festival-Einstellungen liefert `GET /api/meta` das Festival-JSON als Jahrgangs-Label. Nach dem Speichern des 3v3-Labels sind die Festival-Einstellungen leer.
* F-06: Mit 5v5-Teams in Gruppe A startet der 3v3-Gruppenstart die Paarungen mit den 5v5-Teams.
* F-07a: Nach Snapshot und Wiederherstellung stehen `wins` und `field` eines Festival-Teams wieder auf 0.
* F-08: Alle 30 erzeugten 5v5-Spiele haben Runde 1. Pause 0 wird mit 400 abgelehnt. Der Zeithelfer liefert `24:10` statt `00:10`.
* F-12a: 252 von `.gitignore` erfasste Dateien sind versioniert (`logs/snapshots/*`, `tournament.db`). `/assets/favicon.ico` liefert 404.

Nur aus dem Code gelesen, noch nicht ausgeführt:

* F-02b: Der CI-Workflow liegt in `.github/workflow/` statt `.github/workflows/`. Eine Playwright-Konfiguration fehlt.
* F-03b: Das Admin-Passwort steht im Klartext in `public/admin_password.js`, `public/3v3/admin.html` und `public/config.html`. Die Festival-Adminseiten haben keine Abfrage.
* F-04: Teamnamen werden per `innerHTML` eingesetzt in `public/5v5/minis5_admin.js`, `public/5v5/minis5_viewer.js`, `public/festival/admin.js` und `public/festival/viewer.js`.
* F-07b: Snapshots enthalten keine `match_history`. Ein Fehler in `restoreFromSnapshot` wird in `routes/adminOps.js` nicht abgefangen.
* F-09: Die Reset-Routen in `server.js` rufen `db.exec` ohne Callback auf. Eine sichtbare Verzögerung ließ sich nicht reproduzieren. `public/config.html` meldet immer Erfolg.
* F-10: `routes/schedule.js` sendet nach der Neuberechnung kein Ereignis, weil `req.app.get('io3')` nie gesetzt wird. Die Reihenfolge von UPDATE und COMMIT ist nicht garantiert.
* F-11: `routes/reseedGroups.js` setzt bei Pause 0 alle Blöcke auf dieselbe Zeit und nimmt die Startzeit aus der Serveruhr ohne Zeitzone.
* F-12b: Toter Code in `routes/minis5/index.js` und `routes/minis5/schedule.js`. `public/qr_script.js` wirft im 5v5-Viewer beim Laden einen Fehler. `azure-functions-webpubsub-js/` wird nirgends referenziert.
* F-13: `README.md` beschreibt den Stand vor dem Festival-Modul.

### Project Files

* `server.js` - App-Aufbau, Socket-Namespaces, Reset-Routen; exportiert bisher nur `app`
* `db.js` - Schema und Migration, fester Pfad `./tournament.db`
* `utils/recovery.js` - Snapshots und Wiederherstellung
* `routes/` - 3v3 (`teams`, `matches`, `results`, `funino`, `schedule`, `reseedGroups`, `history`, `adminOps`, `meta`), `minis5/`, `festival/`
* `public/` - Frontends für 3v3, 5v5, Festival, Startseite, `config.html`
* `tests/` - 5 Testdateien, alle rot
* `package.json` - Skripte, `postinstall`

### Standards References

* Commit-Nachrichten nach den Conventional-Commit-Vorgaben der Sitzung, ein Commit je Schritt
* Arbeit auf einem eigenen Branch ab `v4`

## Teststrategie

| Ebene              | Werkzeug               | Server                                         | Befehl                     | Deckt ab                                              |
|--------------------|------------------------|------------------------------------------------|----------------------------|-------------------------------------------------------|
| Unit               | Jest                   | keiner                                         | `npm run test:unit`        | Generator, Zeithelfer, Paarungslogik, Feldverteilung  |
| API-Integration    | Jest, Supertest        | App im Testprozess, temporäre Datenbank        | `npm run test:integration` | Routen, Fehlerfälle, Regressionstests je Befund       |
| Socket-Integration | Jest, socket.io-client | `server.listen(0)` im Testprozess              | `npm run test:integration` | Live-Ereignisse je Namespace                          |
| End-to-End         | Playwright             | automatisch gestartet oder bereits laufend     | `npm run test:e2e`         | Admin und Viewer im Browser, Anmeldung, HTML-Filter   |
| Manuell            | Browser                | `npm run dev:local`, Daten per `npm run seed`  | siehe Phase 1              | Generalprobe je Modul                                 |

Der lokale Server ist auf drei Wegen nutzbar: im Testprozess (Integration), von Playwright gestartet (E2E), oder von Hand gestartet. Mit gesetzter Variable `E2E_BASE_URL` laufen die E2E-Tests gegen den von Hand gestarteten Server.

## Implementation Checklist

### [x] Implementation Phase 1: Lokale Lauffähigkeit und Testfundament

<!-- parallelizable: false -->

Keine Änderung am fachlichen Verhalten. Diese Phase ist Voraussetzung für alle weiteren.

* [x] Step 1.1: Installation reparieren (F-01)
  * `package.json`: `postinstall` baut SQLite nur noch auf ausdrücklichen Wunsch aus dem Quelltext, zum Beispiel über `scripts/postinstall.js` mit Schalter `SQLITE_FROM_SOURCE=1`
  * Abnahme: `npm ci` endet auf Windows mit Exit-Code 0 und `node -e "require('sqlite3')"` läuft
  * Abhängig von PD-02 für das Deployment
* [x] Step 1.2: Speicherorte konfigurierbar machen
  * `db.js`: `DB_PATH`, Standard `./tournament.db`
  * `utils/recovery.js`, `routes/history.js`: `DATA_DIR`, Standard wie bisher `process.cwd()`
  * Abnahme: Ohne gesetzte Variablen ist das Verhalten unverändert
* [x] Step 1.3: Datenbank-Bereitschaft und testbarer Server
  * `db.js` stellt ein Promise bereit, das nach Schema-Anlage und Migration erfüllt ist
  * `server.js` exportiert `app`, `server` und `io` und wartet vor `listen` auf die Datenbank
  * `tests/unit/api/teams.test.js` ist der einzige Importeur von `server.js` und wird in Step 1.5 ersetzt
* [x] Step 1.4: Lokaler Start und Beispieldaten
  * `scripts/dev-local.js`: startet den Server mit `DATA_DIR=.local`, Port 3001; `.local/` in `.gitignore`
  * `scripts/seed.js`: legt über die API Beispieldaten an (3v3 aus `teams_sample.json`, 5v5 mit 12 Teams, Festival)
  * `package.json`: Skripte `dev:local` und `seed`
* [x] Step 1.5: Testgerüst und Ersatz der defekten Tests (F-02)
  * `tests/helpers/testServer.js`: temporäres Verzeichnis, Umgebungsvariablen setzen, Server auf Port 0 starten, sauber schließen
  * Die fünf vorhandenen Testdateien löschen oder neu schreiben
  * `tests/integration/smoke.test.js`: alle Seiten und lesenden Routen liefern 200, Socket-Handshake je Namespace
  * `tests/unit/`: 5v5-Generator (15 Paarungen je Gruppe, 30 Spiele, keine direkten Folgespiele)
* [x] Step 1.6: Phase validieren
  * `npm ci`, `npm test` grün, `npm run dev:local` und `npm run seed` von Hand geprüft, `git status` zeigt keine Änderung an `tournament.db`

### [x] Implementation Phase 2: Datenintegrität

<!-- parallelizable: true -->

Jeder Schritt: zuerst der Regressionstest (rot), dann die Korrektur (grün).

* [x] Step 2.1: Modus-Filter im 3v3-Ablauf (F-06)
  * `routes/matches.js` (Team- und Gruppenabfrage), `routes/funino.js` (Gruppenliste), `routes/schedule.js` (Gruppen und aktive Gruppen), `routes/history.js`
  * Test: 5v5-Teams in Gruppe A, danach 3v3-Gruppenstart; erwartet werden nur 3v3-Teams
* [x] Step 2.2: Eigener Speicher für Festival-Einstellungen (F-05)
  * Neue Tabelle `festival_meta` je Gruppe; `routes/festival/meta.js` liest und schreibt dort
  * `db.js`: einmalige Übernahme eines vorhandenen JSON aus `tournament_meta.yearLabel`
  * `server.js`: `reset-all` leert auch `festival_meta`
  * Test: Festival speichern, 3v3-Label speichern, beide Werte bleiben erhalten
* [x] Step 2.3: Vollständige und fehlertolerante Wiederherstellung (F-07)
  * `utils/recovery.js`: Snapshot enthält alle Team-Spalten, `match_history`, `tournament_meta`, `festival_meta`; alte Snapshots ohne diese Teile bleiben einspielbar
  * `routes/adminOps.js`: Fehler beim Einspielen führen zu 500 statt zu einer unbehandelten Ablehnung
  * Tests: `wins` und `field` überleben die Wiederherstellung; defekte Snapshot-Datei liefert 500 und der Server antwortet danach weiter
* [x] Step 2.4: 5v5-Spielplan (F-08)
  * `routes/minis5/generator.js` liefert die Runde mit; `routes/minis5/matches.js` übernimmt sie und akzeptiert Pause 0
  * Gemeinsamer Zeithelfer in `utils/time.js` mit Überlauf über Mitternacht, genutzt von 3v3 und 5v5
  * Tests: Runden 1 bis 5 je Gruppe; Pause 0 liefert 200; `23:50 + 20` ergibt `00:10`
* [x] Step 2.5: Reset-Routen und Zeitplan-Neuberechnung (F-09, F-10)
  * `server.js`: Antwort und Ereignis erst nach abgeschlossenem Löschen, Fehler führen zu 500
  * `public/config.html`: zeigt das tatsächliche Ergebnis
  * `routes/schedule.js`: Ereignis über das übergebene `io3`, Updates nacheinander vor dem COMMIT
  * Tests: Zustand direkt nach der Reset-Antwort leer; Socket-Client empfängt das Ereignis nach der Neuberechnung
* [x] Step 2.6: Neuverteilung 3v3 (F-11)
  * `routes/reseedGroups.js`: Pause 0 zulassen; Startzeit über eine Funktion mit fester Zeitzone `Europe/Berlin`, überschreibbar per Umgebungsvariable
  * Tests: Zeitfunktion als Unit-Test; vollständiger 3v3-Turnierlauf als Integrationstest (18 Teams, drei Runden, Neuverteilung, drei weitere Runden, jedes Team 6 Spiele, Gruppen D bis F mit je 6 Teams)
* [x] Step 2.7: Phase validieren
  * `npm test` grün; Generalprobe 3v3 und 5v5 mit `npm run dev:local`

### [ ] Implementation Phase 3: Zugriffsschutz und HTML-Filter

<!-- parallelizable: true -->

Unabhängig von Phase 2, setzt Phase 1 voraus. Abhängig von PD-01.

* [x] Step 3.1: Serverseitige Anmeldung (F-03)
  * `middleware/auth.js`: Passwort aus `ADMIN_PASSWORD`, Vergleich mit `crypto.timingSafeEqual`, signiertes Sitzungs-Cookie (`HttpOnly`, `SameSite=Lax`), einfache Begrenzung der Fehlversuche
  * Routen `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`
  * Geschützt: alle nicht lesenden Routen unter `/api`, alle `/admin/reset-*`, dazu lesend `/api/adminOps` und `/api/history`
  * Ohne `ADMIN_PASSWORD` startet der Server nicht; `scripts/dev-local.js` setzt ein Entwicklungs-Passwort
  * Tests: Für jede registrierte nicht lesende Route liefert ein Aufruf ohne Sitzung 401 (Routen automatisch aus der App ermitteln); falsches Passwort 401; richtiges Passwort öffnet die Routen
* [x] Step 3.2: Admin-Oberflächen auf die Anmeldung umstellen
  * `public/3v3/js/admin.js`, `public/5v5/minis5_admin.js`, `public/config.html`: Overlay ruft die Anmeldung auf, 401 blendet es wieder ein
  * `public/festival/g1/admin.html`, `public/festival/g2/admin.html`, `public/festival/admin.js`: Overlay ergänzen
  * `public/admin_password.js` löschen, Passwort aus `public/3v3/admin.html` und `public/config.html` entfernen
  * Test: Kein Passwort-Literal mehr unter `public/`; `/admin_password.js` liefert 404
* [ ] Step 3.3: Passwort wechseln
  * Das bisherige Passwort steht in der Git-Historie und wurde öffentlich ausgeliefert; neues Passwort nur als Umgebungsvariable im Deployment setzen
  * Aufgabe für den Betreiber, kein Code
* [x] Step 3.4: HTML-Filter (F-04)
  * In den vier unter F-04 genannten Skripten Teamnamen über `textContent` oder DOM-Knoten setzen; Inline-`onclick` in `public/festival/admin.js` durch Listener ersetzen
  * Serverseitig Teamnamen kürzen und auf eine Höchstlänge begrenzen
  * Test (E2E): Ein Teamname mit HTML-Tags erscheint als Text, es entsteht kein zusätzliches Element
* [x] Step 3.5: Herkunft einschränken
  * `server.js`: CORS und Socket-Herkunft auf die eigene Herkunft begrenzen, weitere Herkünfte per Umgebungsvariable
* [ ] Step 3.6: Phase validieren
  * `npm test` grün; Anmeldung, Abmeldung und alle Admin-Aktionen je Modul von Hand geprüft
  * Anmeldung, Abmeldung und ausgewählte Admin-Aktionen je Modul im lokalen Browser geprüft; vollständige Generalprobe bleibt offen.

### [ ] Implementation Phase 4: End-to-End-Tests und CI

<!-- parallelizable: false -->

Setzt Phase 3 voraus, weil die Tests die Anmeldung nutzen.

* [x] Step 4.1: Playwright-Konfiguration
  * `playwright.config.js`: `webServer` startet `scripts/dev-local.js` mit eigenem Port, temporärem `DATA_DIR` und Test-Passwort; `E2E_BASE_URL` schaltet auf einen laufenden Server um; nur Chromium
* [x] Step 4.2: E2E-Szenarien
  * 5v5: anmelden, Teams anlegen, Spielplan erzeugen, Sieger setzen, Viewer zeigt den Pokal ohne Neuladen
  * 3v3: Daten per API anlegen, Gruppe starten, drei Sieger, nächste Runde, Viewer zeigt Runde 2
  * Festival: Teams, Siege, Neuverteilung, Viewer zeigt die Felder
  * Zugriff: Admin-Seite ohne Anmeldung zeigt das Overlay
* [x] Step 4.3: CI in Betrieb nehmen (F-02b)
  * Workflow nach `.github/workflows/tests.yml` verschieben, `npm ci` verwenden, Bericht bei Fehlschlag hochladen
  * `.github/workflow/` und `tests/.github/` entfernen
* [ ] Step 4.4: Phase validieren
  * `npm run test:e2e` lokal grün; erster Lauf auf GitHub grün
  * Der erste GitHub-Actions-Lauf bleibt bis zur Veröffentlichung des Branches offen.

### [ ] Implementation Phase 5: Aufräumen und Dokumentation

<!-- parallelizable: true -->

* [x] Step 5.1: Versionierte Laufzeitdaten entfernen (F-12a)
  * `git rm -r --cached logs/snapshots tournament.db`; die Dateien bleiben lokal erhalten
  * Folge: Ein frisches Deployment startet mit leerer Datenbank; die Tabellen legt `db.js` beim Start an
* [x] Step 5.2: Toter Code und kleine Defekte (F-12b)
  * `routes/minis5/index.js` und `routes/minis5/schedule.js` entfernen, Einbindung in `server.js` anpassen
  * `public/qr_script.js` aus `public/5v5/viewer.html` nehmen und löschen
  * `public/festival/viewer.js`: QR-Code über die eigene Route `/api/qr` statt über den externen Dienst
  * Favicon-Verweise auf `favicon.svg`, Platzhalter-Adresse in den Fußzeilen korrigieren
  * `public/config.html`: Karten für die Festival-Resets ergänzen und von den Admin-Seiten verlinken
  * `azure-functions-webpubsub-js/` nach PD-03
* [x] Step 5.3: README aktualisieren (F-13)
  * Module einschließlich Festival, tatsächliche Struktur, Schnittstellen, Ereignisse, Umgebungsvariablen
  * Abschnitt "Lokal starten und testen" mit den Befehlen aus der Teststrategie
* [ ] Step 5.4: Deployment dokumentieren
  * Ergebnis von PD-02 festhalten: Speicherort der Daten, Zeitzone, Umgebungsvariablen
  * Hinweise und Prüfungen sind dokumentiert; die tatsächliche Render-Konfiguration ist unbekannt.

### [ ] Implementation Phase 6: Validation

<!-- parallelizable: false -->

* [x] Step 6.1: Vollständige Prüfung
  * Frisches `npm ci`, `npm test`, `npm run test:e2e`
  * `npm audit` auswerten
  * Generalprobe mit lokalem Server: komplettes 3v3-Turnier, 5v5-Turnier, Festival mit zwei Gruppen, Snapshot und Wiederherstellung, Reset
  * In isolierter Testkopie: 76 Unit-/Integrationstests und 7 Browser-Tests bestanden. Generalprobe und Neustart mit isolierter Datenbank bestanden.
  * Audit nach kompatiblen Aktualisierungen: 30 Befunde insgesamt, darunter 1 kritisch; davon 10 Produktionsabhängigkeiten, darunter 1 kritisch. Die kritische Meldung betrifft `tar` in der SQLite-Installations-/Baukette.
* [x] Step 6.2: Kleine Nacharbeiten direkt beheben
  * Kompatible Abhängigkeiten aktualisiert und erneute Neuinstallation sowie Tests geprüft. Verbleibende Major-Upgrades sind separat zu prüfen.
* [ ] Step 6.3: Blockierende Punkte berichten
  * Probe-Deployment prüfen: Installation, Start, Anmeldung, Datenhaltung nach Neustart
  * Tatsächliches Render-Deployment und dauerhafter Datenträger nicht geprüft. Erster GitHub-Actions-Lauf auf `v5` steht ebenfalls aus.

## Offene Punkte und Entscheidungen

Stand 2026-12-05. Bereits erledigte Schritte bleiben in der Checkliste oben
markiert; die folgenden Punkte sind noch nicht als erledigt nachgewiesen.

### Vor öffentlichem Betrieb oder Deployment

* [ ] Produktionspasswort wechseln und sicher an die Vertretung übergeben
  (Step 3.3). Das frühere Passwort wurde öffentlich ausgeliefert.
* [ ] Render-Konfiguration prüfen und dokumentieren (PD-02 und Step 5.4):
  HTTPS, `DB_PATH`, `DATA_DIR`, dauerhaften Speicher für Datenbank und
  Snapshots, Zeitzone und gegebenenfalls SQLite-Build aus Quelltext.
* [ ] Vor Git-Update oder Deployment Datenbank und Snapshots außerhalb des
  Checkouts sichern. Rücksicherung auf einer getrennten Testinstanz einschließlich
  der in der Datenbank gespeicherten Snapshot-Dateipfade erproben. Ein
  Komplett-Reset entfernt die Snapshot-Einträge aus der Datenbank.
* [ ] Probe-Deployment durchführen und Installation, Start, Anmeldung sowie
  Datenbestand nach einem Neustart kontrollieren (Step 6.3).
* [ ] Alle Admin-Aktionen je Modul manuell durchgehen und mit Viewer auf einem
  zweiten Gerät prüfen (Step 3.6). Bisher wurden ausgewählte Aktionen und
  isolierte Turnierabläufe geprüft, nicht alle Aktionen in der Zielumgebung.
* [ ] Nach Veröffentlichung den ersten GitHub-Actions-Lauf prüfen und
  gegebenenfalls Fehler beheben (Step 4.4).
* [ ] Verbleibende Abhängigkeitsbefunde prüfen und eine sichere Update-Strategie
  festlegen. Letzter dokumentierter Audit nach kompatiblen Updates: 30
  Befunde insgesamt, davon 10 bei Produktionsabhängigkeiten und ein
  kritischer Befund in der SQLite-Installations-/Baukette. Aktualisierungen
  und erneuten Audit in einer getrennten Testumgebung prüfen.
* [ ] QR-Ziele auf allen Turniergeräten prüfen. Die Festival-Viewer enthalten
  fest hinterlegte Render-Adressen; bei anderer öffentlicher Adresse ist eine
  Anpassung erforderlich.

### Weitere Prüfung und Entscheidungen

* [ ] Darstellung und Bedienung systematisch auf kleinen Bildschirmen, mit
  Tastatur und hinsichtlich Barrierefreiheit prüfen. CSS-Dateien und
  Inline-CSS wurden syntaktisch geprüft, aber keine vollständige visuelle
  oder Accessibility-Prüfung durchgeführt. Reset-Karten für 3v3, 5v5 und
  Komplett-Reset in `public/config.html` sind klickbare `div`-Elemente.
* [ ] Umfang und Schwerpunkte weiterer Tests festlegen. Der Jest-Bericht
  erfasst nur instrumentierte Dateien und keine Playwright-Abdeckung; er
  ist kein Nachweis für alle Oberflächen oder Bedienabläufe.
* [ ] REST-Bewertung und gegebenenfalls Umfang einer API-Überarbeitung
  entscheiden. Die Schnittstellen sind REST-artig, aber nicht einheitlich
  ressourcenorientiert: Neben Ressourcenrouten wie `GET /api/teams` gibt es
  Aktionsrouten wie `POST /api/funino/nextRound`,
  `POST /api/minis5/matches/generate` und `POST /admin/reset-all`.
  Antworten verwenden unter anderem `ok`, `success` und `error`; eine
  Ressourcenerstellung liefert teils 200 statt 201. Socket.IO ist ein
  separater ereignisbasierter Kanal. Einheitliche Ressourcen, Statuscodes
  und Fehlerformate wären ein gesonderter, potenziell inkompatibler Umbau;
  Clients und Tests müssten mit angepasst werden. Eine API-Änderung ist noch
  nicht beschlossen. Siehe `architecture.md`, Abschnitt Schnittstellen.
* [ ] Optional zurückgestellte Arbeiten WI-01 bis WI-05 im Planning Log
  priorisieren oder ausdrücklich verwerfen.

### Bereits getroffene Entscheidungen

* PD-01: Admin-Passwort über Umgebungsvariable mit Sitzungs-Cookie umgesetzt.
* PD-03: `azure-functions-webpubsub-js/` wurde auf Nutzerwunsch entfernt.
* PD-04: Phase 2 wurde vor Phase 3 umgesetzt.

## Planning Log

Eine separate Details- und Log-Datei wurde nicht angelegt; die Schrittdetails stehen in der Checkliste.

### Gewählter Weg

* Zuerst Testbarkeit herstellen, dann Fehler testgetrieben beheben. Begründung: Alle vorhandenen Tests sind rot, und mehrere Befunde betreffen gemeinsam genutzte Tabellen.

### Verworfene Wege

* IP-01: Sicherheitslücken sofort ohne Tests schließen. Verworfen, weil die Umstellung alle Admin-Oberflächen berührt und ohne Testgerüst nicht absicherbar ist.
* IP-02: Eigene Datenbankdatei je Modul. Verworfen als zu großer Umbau; der Modus-Filter und eine eigene Festival-Tabelle beheben die belegten Konflikte.

### Zurückgestellt

* WI-01: Wiederherstellung je Modul statt für alle gemeinsam (mittel). Abhängig von Step 2.3
* WI-02: Gemeinsame Vorlage für die doppelten Festival-Seiten `g1` und `g2` (niedrig)
* WI-03: Linter einrichten; `npm run lint` ist derzeit ein Platzhalter (niedrig)
* WI-04: Zuschauerzähler für Festival und dauerhafte Besucherzahlen (niedrig)
* WI-05: Tabelle oder Rangliste für 5v5 (nicht angefragt, vermutlich bewusst nicht vorhanden)

## Dependencies

* Node.js 18 oder neuer (lokal geprüft mit 22.13.1), npm
* Zugriff auf `registry.npmjs.org` für `npm ci` und auf den Playwright-Download für die Browser; auf diesem Rechner hängt das vom Firmen-Proxy oder einer direkten Verbindung ab
* Zugang zum Render-Dashboard für PD-02 und Step 3.3
* Keine neuen Laufzeit-Abhängigkeiten vorgesehen

## Success Criteria

* `npm ci` läuft auf Windows ohne Compiler durch. Bezug: F-01
* `npm test` und `npm run test:e2e` sind lokal und in GitHub Actions grün. Bezug: F-02
* Zu jedem der Befunde F-03 bis F-11 gibt es mindestens einen Test, der vor der Korrektur rot war. Bezug: abgeleitetes Ziel
* Keine schreibende Route ist ohne Anmeldung erreichbar, und unter `public/` steht kein Passwort. Bezug: F-03
* Tests und `npm run dev:local` verändern weder `tournament.db` noch `logs/`. Bezug: abgeleitetes Ziel
* `README.md` beschreibt alle drei Module und den lokalen Testablauf. Bezug: F-13
