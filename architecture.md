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

## Zugriff und Vertrauensgrenzen

Öffentliche Viewer-Daten sind ohne Anmeldung lesbar. Schreibende API-Aufrufe,
Reset, Historie und Wiederherstellung benötigen eine Admin-Sitzung. Der
Server verlangt `ADMIN_PASSWORD`; Cookies sind `HttpOnly`, `SameSite=Lax`
und bei erkanntem HTTPS `Secure`. Eine Sitzung gilt maximal acht Stunden.
Sitzungen und die Begrenzung von fehlgeschlagenen Anmeldungen liegen im
Prozessspeicher. Nach einem Neustart sind Sitzungen ungültig; mehrere
Serverinstanzen teilen sie nicht.

Der Herkunftsschutz erlaubt standardmäßig dieselbe Origin. Zusätzliche
Herkünfte werden über `ALLOWED_ORIGINS` konfiguriert. `TRUST_PROXY=1` darf
nur hinter einem vertrauenswürdigen Reverse-Proxy gesetzt werden. Für den
öffentlichen Betrieb sind HTTPS, ein neues Passwort und ein geeignetes
Hosting erforderlich. Diese Beschreibung ersetzt keine umfassende
Sicherheitsprüfung.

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

Vor einem produktiven Einsatz müssen folgende Punkte geklärt werden:

* Tatsächliche Render-Konfiguration, persistenter Speicher und HTTPS
* Gesicherter Passwortwechsel und Zugriff für die Vertretung
* Externe Sicherung und geprobte Wiederherstellung inklusive Snapshot-Pfaden
* Erster erfolgreicher GitHub-Actions-Lauf und Probe-Deployment
* Verbleibende Abhängigkeitsbefunde und geeignete Aktualisierungsstrategie
* Generalprobe der Admin-Aktionen sowie systematische Prüfungen für kleine
  Bildschirme, Tastaturbedienung und Barrierefreiheit
* Festival-Viewer-QR-Codes enthalten fest hinterlegte Render-Adressen und
  müssen bei einer anderen öffentlichen Adresse angepasst werden.

Die [Betriebsanleitung](./HowTo.md) enthält konkrete Schritte und Warnungen.
