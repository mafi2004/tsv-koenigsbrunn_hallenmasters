---
title: Architektur des Hallenmasters
description: Entwurf der Komponenten, Datenflüsse und Betriebsgrenzen
---

## Status und Ziel

Dieser Architekturentwurf beschreibt den aktuellen Codebestand. Hosting,
dauerhafte Speicherung und Betriebsverfahren müssen in der tatsächlichen
Umgebung noch bestätigt werden.

Die Anwendung verwaltet 3v3- und 5v5-Hallenturniere sowie zwei getrennte
Festivalgruppen. Admins ändern Daten im Browser; öffentliche Viewer zeigen
den aktuellen Stand und empfangen Live-Aktualisierungen.

## Systemübersicht

```text
Admin-Browser -- Anmeldung / HTTP-API --+
                                      |
Viewer-Browser ------- HTTP-API ------+--> Node.js / Express
       |                              |      |       |
       +----------- Socket.IO --------+      |       +--> SQLite
                                             +----------> Logs und Snapshots
```

Der Server liefert die statischen Oberflächen aus `public` aus. Die
Modulseiten verwenden browserseitiges JavaScript, CSS und HTML. Express
behandelt HTTP-Anfragen, Socket.IO überträgt Änderungsereignisse und SQLite
speichert den Turnierzustand.

## Komponenten

* `server.js` initialisiert Express, Socket.IO, Routen und Reset-Aktionen.
* `routes` enthält gemeinsame sowie modusbezogene Endpunkte.
* `middleware/auth.js` verwaltet Passwortprüfung und Admin-Sitzungen;
  `middleware/origin.js` prüft erlaubte Herkünfte.
* `db.js` öffnet die SQLite-Datenbank und führt die Initialisierung und
  Migrationen beim Start aus.
* `utils/recovery.js` erstellt und liest Snapshots; weitere Hilfsfunktionen
  behandeln beispielsweise Zeit und Teamnamen.
* `public` enthält 3v3, 5v5, Festival, die Startseite und die Reset-Seite.
* `tests` und `scripts` enthalten Testwerkzeuge, den isolierten
  Entwicklungsserver und Beispieldaten.

## Daten und Live-Aktualisierung

Die Modi `3v3`, `5v5`, `g1` und `g2` teilen Tabellen wie `teams` und
`matches`; die Spalte `mode` trennt die Daten. Daneben existieren
`group_state`, `match_history`, `admin_ops`, `admin_snapshots`,
`tournament_meta` und `festival_meta`. Festival-Einstellungen werden getrennt
nach Modus gespeichert.
Der gemeinsame Titel und das Datum für die Hallen-Viewer sowie das
3v3-Jahrgangslabel liegen in `tournament_meta`. Sie werden über die
passwortgeschützte Konfiguration auf der Startseite geändert.

Eine Admin-Aktion sendet eine HTTP-Anfrage. Der Server validiert und speichert
die Änderung und sendet je nach Aktion ein Socket.IO-Ereignis. Viewer laden
daraufhin betroffene Daten erneut. Die Namespaces sind `/minis3`, `/minis5`,
`/festival_g1` und `/festival_g2`. Bei Verbindungsproblemen kann die
Live-Anzeige veraltet sein; ein Neuladen und die Prüfung der Verbindung sind
Teil des Betriebsverfahrens.

Snapshots liegen unter `DATA_DIR/logs/snapshots`; ihre Pfade sind in der
Datenbank registriert. Sie enthalten Teams, Spiele, Gruppenstatus,
Spielhistorie und Metadaten aller Modi. Die transaktionale Wiederherstellung
ersetzt diese Daten für alle Modi, nicht nur für die 3v3-Oberfläche, über die
sie ausgelöst wird. Admin-Operationsprotokoll und Snapshot-Index sind nicht
Bestandteil des Snapshot-Inhalts.

Snapshots liegen auf dem Server und gehen ohne dauerhaften Speicher mit ihm
verloren. Deshalb liefert `GET /api/adminOps/backup` dieselben Daten im
Snapshot-Format als Sicherung, die der Browser als Datei speichert.
`POST /api/adminOps/restore` spielt eine solche Datei transaktional wieder
ein und sendet anschließend `reset-all` an alle Namespaces, damit geöffnete
Seiten neu laden. Beide Routen erfordern eine Admin-Sitzung; die Oberfläche
dafür liegt in der allgemeinen Konfiguration der Startseite.

## Security: Zugriff und Vertrauensgrenzen

### Berechtigungen

Die öffentlichen Viewer und ihre Daten sind ohne Anmeldung lesbar. Für
schreibende API-Aufrufe, Reset, Historie und Wiederherstellung prüft der
Server eine Admin-Sitzung. Die Admin-Seiten und die allgemeine Konfiguration
auf der Startseite bieten dafür eine Anmeldung an. Die Admin-Oberfläche selbst
ist öffentlich abrufbar; der Schutz der Aktionen erfolgt serverseitig.

Alle berechtigten Personen verwenden dasselbe Passwort. Es gibt keine
persönlichen Benutzerkonten oder Rollen; Änderungen lassen sich damit nicht
einer bestimmten Person zuordnen.

### Anmeldung und Sitzung

Der Server erhält das Passwort beim Start über `ADMIN_PASSWORD`. Nach einer
erfolgreichen Anmeldung über `/api/auth/login` legt er eine Sitzung im
Prozessspeicher an. Der Browser erhält ein signiertes Cookie mit einer
zufälligen Sitzungskennung, nicht mit dem Passwort. Der Server prüft das
Cookie bei geschützten Anfragen. Es ist `HttpOnly`, `SameSite=Lax` und bei
erkanntem HTTPS `Secure`.

Die Sitzung kann für die Admin-Seiten derselben Serveradresse verwendet
werden. Sie gilt höchstens acht Stunden und wird durch Logout oder einen
Serverneustart ungültig. Mehrere Serverinstanzen teilen ihre Sitzungen nicht.
Nach fünf fehlgeschlagenen Anmeldungen wird die betreffende IP-Adresse bis
zum Ende des 15-Minuten-Zeitraums ab dem ersten Fehlversuch gesperrt. Auch
dieser Zähler liegt im Prozessspeicher.

### Betrieb und Herkunftsschutz

Der Herkunftsschutz erlaubt standardmäßig dieselbe Origin. Zusätzliche
Herkünfte werden über `ALLOWED_ORIGINS` konfiguriert. `TRUST_PROXY=1` darf
nur hinter einem vertrauenswürdigen Reverse-Proxy gesetzt werden. Für den
öffentlichen Betrieb sind HTTPS, ein neues Passwort und ein geeignetes
Hosting erforderlich. Ob HTTPS beim tatsächlichen Hosting eingerichtet ist,
muss dort geprüft werden.

Der lokale Entwicklungsserver verwendet standardmäßig das Passwort
`lokal-nur-entwicklung` und ist nur auf demselben Rechner erreichbar. Dieses
Passwort ist nicht für den Turnierbetrieb geeignet. Das produktive Passwort
gehört nicht in Git und muss für die Vertretung sicher hinterlegt werden.
Diese Beschreibung ersetzt keine umfassende Sicherheitsprüfung.

## Schnittstellen

Die HTTP-API ist REST-artig, aber nicht durchgehend ressourcenorientiert.
Beispiele sind `GET` und `POST /api/teams` sowie
`PATCH /api/history/:id/winner`; daneben stehen Aktionsendpunkte wie
`POST /api/funino/nextRound`, `POST /api/minis5/matches/generate` und
`POST /admin/reset-all`. Antworten verwenden unter anderem `ok`, `success`
oder `error`; Statuscodes umfassen beispielsweise 400, 401, 404 und 500.
Ressourcenerstellung antwortet teilweise mit 200 statt 201.

Eine Vereinheitlichung von Ressourcen, Fehlerformaten und Statuscodes wäre
ein eigener, potenziell inkompatibler API-Schritt. Bestehende Browser-Clients
und Integrationen müssten dabei mit angepasst werden. Socket.IO ist ein
separater ereignisbasierter Kanal und keine REST-Schnittstelle.

## Betrieb und offene Entscheidungen

`npm start` verwendet standardmäßig `tournament.db` und `logs` im
Arbeitsverzeichnis. `DB_PATH` und `DATA_DIR` ändern die Speicherorte. Der
Entwicklungsserver `npm run dev:local` bindet an `127.0.0.1` und nutzt
standardmäßig `.local`. Der Seed und die Browser-Tests sind für isolierte
Testdaten bestimmt, nicht für das laufende Turnier.

Das Render-Deployment läuft im kostenlosen Tarif. HTTPS wird dort vom Proxy
bereitgestellt; der Server benötigt deshalb `TRUST_PROXY=1`. Der Tarif bietet
keinen dauerhaften Speicher: Datenbank und Snapshots gehen verloren, wenn der
Dienst nach 15 Minuten ohne Anfrage schlafen gelegt, neu bereitgestellt oder
neu gestartet wird. Die Sicherungsdatei gleicht das aus, schützt aber nur den
Stand des letzten Downloads.

Vor einem produktiven Einsatz müssen folgende Punkte geklärt werden:

* Bezahlter Tarif mit dauerhaftem Speicher oder anderes Hosting, falls der
  Datenverlust im kostenlosen Tarif nicht tragbar ist
* Gesicherter Passwortwechsel und Zugriff für die Vertretung
* Geprobtes Einspielen einer Sicherungsdatei in der tatsächlichen Umgebung
* Erster erfolgreicher GitHub-Actions-Lauf und Probe-Deployment
* Verbleibende Abhängigkeitsbefunde und geeignete Aktualisierungsstrategie
* Generalprobe der Admin-Aktionen sowie systematische Prüfungen für kleine
  Bildschirme, Tastaturbedienung und Barrierefreiheit
* Festival-Viewer-QR-Codes enthalten fest hinterlegte Render-Adressen und
  müssen bei einer anderen öffentlichen Adresse angepasst werden.

Die [Betriebsanleitung](./HowTo.md) enthält konkrete Schritte und Warnungen.
