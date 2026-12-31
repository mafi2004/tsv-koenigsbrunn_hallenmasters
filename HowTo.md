---
title: Turnierbetrieb und Vertretung
description: Anleitung für Vorbereitung, Durchführung und Wiederherstellung des Hallenmasters
---

## Vor dem Turnier klären

Diese Anleitung richtet sich an die Person, die das Turnier stellvertretend
betreut. Vor dem Veranstaltungstag müssen folgende Angaben außerhalb dieses
Repositorys sicher und für die Vertretung zugänglich hinterlegt werden:

* Adresse des tatsächlich verwendeten Servers und Zugang zum Hosting
* Admin-Passwort und zuständige Kontaktperson für technische Probleme
* Speicherorte von Datenbank, Snapshots und heruntergeladenen Sicherungsdateien
* Vorgehen zum Neustart und zur Wiederherstellung beim tatsächlichen Hosting
* Turniermodus, Teams, Gruppeneinteilung, Startzeiten und Felder

Passwörter gehören nicht in dieses Dokument oder in Git.

> [!WARNING]
> Das Render-Deployment läuft im kostenlosen Tarif ohne dauerhaften Speicher.
> Datenbank und Snapshots gehen verloren, wenn der Dienst 15 Minuten keine
> Anfrage erhält, neu bereitgestellt oder neu gestartet wird. Lade deshalb
> regelmäßig eine Sicherungsdatei herunter, wie im Abschnitt zur
> Datensicherung beschrieben. Eine Vertretung sollte das Einspielen vorab
> mit Testdaten üben.

## Vorbereitungscheck

1. Öffne die vereinbarte Serveradresse und prüfe auf der Startseite die
   benötigten Admin- und Viewer-Seiten.
2. Melde dich auf einer Admin-Seite mit dem vereinbarten Passwort an.
   Nach einem Serverneustart oder spätestens nach acht Stunden ist eine neue
   Anmeldung nötig.
3. Öffne den Viewer auf einem zweiten Gerät. Gib testweise eine harmlose
   Änderung ein und prüfe, ob sie dort erscheint. Verwende dafür vor dem
   Turnier Testdaten und entferne diese nur nach Absprache.
4. Prüfe, ob Uhrzeiten, Teams, Gruppen und Felder stimmen. Kontrolliere die
   QR-Codes mit einem anderen Gerät.
5. Erstelle vor größeren Änderungen einen Snapshot und lade eine
   Sicherungsdatei herunter, wie im Abschnitt zur Datensicherung beschrieben.

Die öffentlichen Viewer benötigen kein Passwort. Die Admin-Adresse und das
Passwort sind nur für berechtigte Personen bestimmt. Für den öffentlichen
Betrieb muss HTTPS eingerichtet sein.

## Turnier bedienen

Wähle auf der Startseite den passenden Modus und dort die Admin-Seite. Die
Viewer-Seite ist für Zuschauer gedacht.

### Allgemeine Konfiguration

1. Öffne auf der Startseite **Allgemeine Konfiguration** und melde dich mit
   dem Admin-Passwort an.
2. Trage den Viewer-Titel und das Datum ein, zum Beispiel
   `20./21.02.2027`. Beide Angaben gelten für die Kopfbereiche der 3v3- und
   5v5-Viewer.
3. Trage bei Bedarf das 3v3-Jahrgangslabel ein und wähle
   **Konfiguration speichern**. Das Label wird weiterhin im 3v3-Viewer und
   in der 3v3-Verwaltung angezeigt.
4. Prüfe beide Viewer. Melde dich auf der Startseite wieder ab, wenn du
   keine Admin-Aktionen mehr ausführst.

Titel, Datum und Jahrgang werden serverseitig gespeichert. Eine
Snapshot-Wiederherstellung kann diese Angaben auf einen früheren Stand
zurücksetzen. Der Komplett-Reset löscht das Jahrgangslabel, behält aber
Titel und Datum. Eine 3v3-Turnierdatei kann beim Import das Jahrgangslabel
ebenfalls ändern.

### 3v3

1. Trage unter Teams jeweils sechs Teams für die Gruppen A, B und C ein.
   Prüfe die Namen und das zentral eingestellte Jahrgangslabel.
2. Stelle unter Spiele im Zeitmanagement Startzeit, Spieldauer und Pause ein
   und speichere sie. Starte die Gruppen A, B und C.
3. Trage nach jedem Spiel den Sieger ein. Prüfe die drei Spiele, die für die
   nächste Runde herangezogen werden, und wähle **Nächste Runde (oberste 3)**.
   Für alle drei Spiele muss ein Sieger gesetzt sein.
4. Sind alle drei Vorrunden in A, B und C abgeschlossen, wähle **Gruppen neu
   zusammenstellen (nach 3 Runden)**. Kontrolliere die neuen Gruppen D, E und
   F sowie deren Zeiten. Die Startzeit der Neuverteilung richtet sich nach der
   Serveruhr und standardmäßig nach der Zeitzone `Europe/Berlin`.
5. Trage die Sieger weiter ein und erzeuge die nächsten Runden bis zum Ende
   der sechsten Runde. Kontrolliere nach Änderungen den Viewer.

Im 3v3-Viewer zeigt **Statistik** die Teams alphabetisch mit ihren Siegen.
Die Anzahl umfasst aktuelle und archivierte Spiele und aktualisiert sich bei
Ergebnisänderungen.

Bei einer falschen Siegerauswahl in der zuletzt gespielten Runde kann unter
**Historie** die Gruppe geladen und korrigiert werden. Anschließend baut
**Übernehmen & Haupt-View aktualisieren** den aktuellen Spielblock neu auf.
Prüfe die Auswirkungen vor der nächsten Runde.

Die Turnierdatei für 3v3 enthält Teamnamen, Gruppen und Einstellungen, aber
keine vollständigen Spielstände oder Historie. Der Import fügt Teams hinzu und
kann Einstellungen ändern. Er ist kein vollständiges Backup.

### 5v5

1. Lege unter Teams jeweils sechs Teams in Gruppe A und B an.
2. Stelle Startzeit, Spieldauer und Pause ein und wähle **Spielplan (A+B)
   erzeugen**. Prüfe Spielplan und Viewer.
3. Trage die Sieger in der Spieleliste ein und prüfe die Anzeige auf dem
   Viewer. Ein Zurücksetzen des Spielplans entfernt die vorhandenen Spiele.

Der Teamexport enthält Teams und Zeitplaneinstellungen, aber keine Ergebnisse.
Der Teamimport löscht zunächst die vorhandenen 5v5-Teams und legt sie neu an.
Importiere daher nicht während eines laufenden Turniers ohne Sicherung und
Absprache.

#### 5v5-Turniermodus mit MeinTurnierplan

1. Öffne im 5v5-Adminbereich **Turniermodus** und rufe das freigegebene
   Turnier `1pcx1e469w` einmal mit **Turnier aktualisieren** ab.
2. Öffne den **Turnier-Viewer**. Solange mindestens ein Turnier-Viewer offen
   ist, aktualisiert der Server die Daten höchstens alle 30 Sekunden zentral.
   Manuelle Abrufe müssen denselben Mindestabstand einhalten.
3. Kontrolliere den angezeigten Stand. Bei einer Warnung bleiben die letzten
   erfolgreich geladenen Daten sichtbar; informiere die Turnierleitung.

Die Erlaubnis gilt nur für dieses Turnier. Bei anderen Turnier-IDs erfolgt
keine automatische Aktualisierung. Nach einem Serverneustart ohne dauerhaften
Speicher muss die Sicherung eingespielt oder das Turnier erneut abgerufen werden.

### Festival

Die Festivalgruppen 1 und 2 werden getrennt verwaltet.

1. Öffne die Admin-Seite der gewünschten Festivalgruppe und trage die Teams
   ein.
2. Speichere Feldanzahl, Spieltyp, Spielzeiten und Jahrgang.
3. Trage die Siege bei den Teams ein und wähle **Neu verteilen**. Kontrolliere
   die Feldzuordnung im Viewer.

Die Festival-Oberfläche verwaltet Feldzuordnung und Siegzahlen, aber keinen
sichtbaren Spielplan mit einzelnen Ergebnissen.

### Viewer und QR-Code

In 3v3 und 5v5 kann im Admin-Bereich eine **Viewer-Basis** eingetragen
werden, etwa die öffentlich erreichbare Serveradresse einschließlich
`https://`. Ohne Eingabe wird eine fest hinterlegte Render-Adresse verwendet.
Die Einstellung liegt im Browser und muss auf einem anderen Gerät erneut
geprüft werden. Scanne den Code und vergewissere dich, dass der richtige
Viewer erreichbar ist.

Der lokale Entwicklungsserver unter `127.0.0.1` ist nur auf demselben Rechner
erreichbar. Ein QR-Code mit dieser Adresse funktioniert auf einem anderen
Gerät nicht.

Die Spielfeldkacheln und die Gruppentabellen des 5v5-Turniers zeigen
Vereinslogos aus `public/logos` an. Lege weitere Logos dort als PNG-, SVG-,
JPG-, JPEG- oder WebP-Dateien ab: Der Dateiname entspricht dem Vereinsnamen in
Kleinbuchstaben, mit Unterstrichen statt Leerzeichen oder Satzzeichen.
Beispiel: `tsv_königsbrunn.png` für `TSV Königsbrunn`. Teams mit einer
nachgestellten Nummer, etwa `TSV Königsbrunn 1` und `TSV Königsbrunn 2`,
verwenden dasselbe Vereinslogo, sofern keine Datei für den vollständigen
Teamnamen vorhanden ist. Fehlt ein Logo, wird nur der Teamname angezeigt.
Logos mit transparenten Bereichen erhalten in den Viewern automatisch einen
weißen Kreis im Hintergrund. Die Logodateien bleiben unverändert.
Für ein Deployment müssen die Logodateien ebenfalls bereitgestellt werden.

Die QR-Codes auf den Festival-Viewern enthalten derzeit fest hinterlegte
Render-Adressen. Prüfe auch dort das Ziel; bei einer anderen Serveradresse
muss es im Code angepasst werden.

## Datensicherung und Wiederherstellung

### Sicherungsdatei herunterladen und einspielen

Die Sicherungsdatei ist der einzige Schutz vor Datenverlust, wenn der Server
keinen dauerhaften Speicher hat. Sie enthält dieselben Turnierdaten aller
Module wie ein Snapshot, liegt aber auf deinem Gerät statt auf dem Server.

1. Öffne auf der Startseite **Allgemeine Konfiguration** und melde dich an.
2. Wähle **Sicherung herunterladen**. Der Browser speichert eine Datei mit
   dem Namen `hallenmasters-sicherung-`, dem Zeitpunkt und der Endung `.json`.
3. Bewahre die Datei außerhalb des Servers auf, am besten zusätzlich auf
   einem zweiten Gerät.

Lade während des Turniers nach jeder abgeschlossenen Runde und nach jeder
größeren Änderung eine neue Sicherung herunter. Ergebnisse, die nach der
letzten Sicherung eingetragen wurden, sind bei einem Datenverlust weg.

So spielst du eine Sicherung ein:

1. Öffne **Allgemeine Konfiguration**, wähle unter **Sicherungsdatei
   einspielen** die neueste Datei aus und wähle **Sicherung einspielen**.
2. Prüfe im Bestätigungsdialog den Zeitpunkt der Sicherung und bestätige.
3. Kontrolliere Titel, Teams, Spiele und Viewer aller betroffenen Module.

Das Einspielen ersetzt die Turnierdaten aller Module durch den Stand der
Datei. Geöffnete Admin- und Viewer-Seiten laden danach automatisch neu.
Dateien aus dem 3v3-Turnierexport oder dem 5v5-Teamexport sind keine
Sicherungen und werden abgelehnt.

### Betrieb auf Render im kostenlosen Tarif

Der kostenlose Tarif legt den Dienst nach 15 Minuten ohne Anfrage schlafen.
Der nächste Aufruf weckt ihn wieder; das dauert etwa eine Minute. Nach dem
Einschlafen, nach jedem Deployment und nach jedem Neustart startet der
Server mit einer leeren Datenbank. Render kann den Dienst jederzeit neu
starten.

Für den Turniertag gilt deshalb:

1. Öffne die Startseite rechtzeitig vor Turnierbeginn und warte, bis sie
   geladen ist.
2. Spiele die vorbereitete Sicherungsdatei ein, oder trage Titel, Datum und
   Teams neu ein. Vorab eingegebene Daten sind nach einer Pause von mehr als
   15 Minuten nicht mehr vorhanden.
3. Lass auf einem Gerät, das nicht in den Ruhezustand geht, einen 3v3-Viewer
   geöffnet. Er fragt alle 30 Sekunden Daten ab. Solange Anfragen eingehen,
   legt Render den Dienst nach eigenen Angaben nicht schlafen.
4. Lade nach jeder Runde eine Sicherung herunter.
5. Fehlen plötzlich alle Teams oder verlangt die Admin-Seite eine neue
   Anmeldung, wurde der Dienst vermutlich neu gestartet. Melde dich an,
   spiele die neueste Sicherung ein und trage fehlende Ergebnisse nach.

Im Render-Dashboard stehen die Umgebungsvariablen unter **Environment**.
`ADMIN_PASSWORD` enthält das Admin-Passwort. `TRUST_PROXY` muss den Wert `1`
haben, sonst lehnt der Server Anmeldungen mit `Herkunft nicht erlaubt` ab.
Wird eine Änderung dort mit Deployment gespeichert, startet der Dienst neu
und die Daten sind leer.

Ein bezahlter Render-Tarif mit Persistent Disk vermeidet den Datenverlust.
`DB_PATH` und `DATA_DIR` müssen dann auf den Mount-Pfad der Disk zeigen.

### Snapshot erstellen

1. Öffne in der 3v3-Admin-Seite **Recovery & Snapshots**.
2. Wähle **Snapshot jetzt erstellen** und kontrolliere die Erfolgsmeldung.
3. Lade zusätzlich eine Sicherungsdatei herunter. Snapshots liegen auf dem
   Server und gehen ohne dauerhaften Speicher mit ihm verloren.

Ein Snapshot enthält Turnierdaten aus allen Modulen einschließlich Spielen,
Historie und Einstellungen. Eine Wiederherstellung überschreibt diese Daten
in allen Modulen mit dem Stand des Snapshots. Die Protokolle der
Admin-Operationen und die Liste der Snapshot-Einträge sind nicht Teil dieses
Turnierdaten-Snapshots.

### Externe Sicherung

Dieser Weg setzt Dateizugriff auf den Server voraus. Auf Render im
kostenlosen Tarif gibt es diesen Zugriff nicht; verwende dort die
Sicherungsdatei.

Der Standard für `npm start` ist die Datei `tournament.db` im
Arbeitsverzeichnis und das Verzeichnis `logs/snapshots`. Abweichende
Speicherorte sind durch `DB_PATH` und `DATA_DIR` möglich. Der lokale
Entwicklungsserver verwendet standardmäßig `.local`.

Koordiniere eine kurze Betriebspause, beende den betreffenden Server und
kopiere die Datenbankdatei sowie `logs` vollständig an einen sicheren,
externen Ort. Sichere auch eventuell vorhandene SQLite-Journaldateien.
Prüfe, dass die Kopien lesbar sind, und starte den Dienst wieder nach der
Anleitung des Hostings. Kopiere eine Datenbank nicht während laufender
Schreibvorgänge als vermeintlich konsistente Sicherung.

Teste die Rücksicherung vor dem Turnier in einer getrennten Testumgebung.
Snapshot-Einträge in der Datenbank verweisen auf Dateipfade. Bei einem
Umzug muss auch die Erreichbarkeit dieser Pfade überprüft werden. Ein
Snapshot auf demselben nicht dauerhaften Datenträger schützt nicht vor
Verlust dieses Datenträgers.

### Snapshot zurückspielen

Wähle in **Recovery & Snapshots** den neuesten oder einen bestimmten Snapshot
und bestätige die Wiederherstellung. Prüfe danach Teams, Spiele, Einstellungen
und Viewer aller betroffenen Module. Beim Komplett-Reset werden die
Snapshot-Einträge in der Datenbank gelöscht; vorhandene Snapshot-Dateien
allein erscheinen danach nicht automatisch wieder in der Auswahl. Eine
Sicherungsdatei oder eine externe Sicherung von Datenbank und Dateien ist
deshalb erforderlich.

## Reset und Fehlerbehebung

> [!WARNING]
> Reset und Wiederherstellung verändern oder löschen Turnierdaten. Nur nach
> Absprache und nach einer geprüften Sicherung ausführen.

Unter `/config.html` gibt es separate Resets für 3v3, 5v5 und beide
Festivalgruppen sowie einen Komplett-Reset. Die Bestätigung verlangt die
Eingabe `RESET`. Der Komplett-Reset betrifft alle Module und entfernt auch
die gespeicherten Snapshot-Einträge. Die Spielplan-Reset-Schaltflächen in
den Admin-Seiten löschen ebenfalls bestehende Spieldaten.

* Anmeldung fehlgeschlagen: Prüfe die gewählte Serveradresse und verwende das
  für diesen Server gesetzte Passwort. Nach fünf Fehlversuchen kann die
  Anmeldung für bis zu 15 Minuten gesperrt sein. Meldet die Seite
  `Herkunft nicht erlaubt`, fehlt beim Hosting die Umgebungsvariable
  `TRUST_PROXY=1`.
* Viewer aktualisiert sich nicht: Prüfe die Netzwerkverbindung und die
  Serveradresse, lade die Seite neu und kontrolliere die Änderung in der
  Admin-Seite. Bei anhaltendem Fehler technische Betreuung kontaktieren.
* Server nicht erreichbar: Prüfe Netzwerk und Hosting-Status. Starte den
  richtigen Dienst nur nach dem vereinbarten Betriebsverfahren neu. Danach
  Anmeldung und Datenbestand kontrollieren.
* Daten fehlen: Keine neuen Testdaten anlegen und keinen Reset ausführen.
  Auf Render deutet das auf einen Neustart des Dienstes hin; spiele dann die
  neueste Sicherungsdatei ein. Informiere sonst die technische Betreuung und
  prüfe die externe Sicherung.

## Lokaler Testbetrieb

Mit Node.js 18 oder neuer können die Abhängigkeiten installiert und ein
getrennter Entwicklungsserver gestartet werden:

```powershell
npm ci
npm run dev:local
```

Öffne <http://127.0.0.1:3001/>. Das lokale Standardpasswort lautet
`lokal-nur-entwicklung` und darf nicht öffentlich verwendet werden. Die Daten
liegen standardmäßig unter `.local` und sind getrennt von `npm start`.
Mit `Ctrl+C` wird dieser im Terminal gestartete Server beendet. Prüfe vor
`npm ci`, dass keine laufende Instanz auf die zu ersetzenden Abhängigkeiten
angewiesen ist.

Die folgenden Tests benötigen kein Produktionspasswort und verwenden eigene
Testdaten:

```powershell
npm test
npm run test:unit
npm run test:integration
```

### Jest-Ergebnisse ansehen

Die Ergebnisse erscheinen direkt im PowerShell-Fenster. `PASS` kennzeichnet
eine erfolgreiche Testdatei, `FAIL` eine fehlgeschlagene. Am Ende zeigen
`Test Suites` und `Tests` die Anzahl erfolgreicher und fehlgeschlagener
Prüfungen. Bei Fehlern stehen die betroffenen Tests und Fehlermeldungen
darüber. `npm test` führt Unit- und Integrationstests aus; die beiden
anderen Befehle führen jeweils nur den benannten Teil aus.

Jest erzeugt bei diesen Befehlen keinen HTML-Testbericht. Für eine
gespeicherte Ergebnisdatei kannst du stattdessen aus dem Projektverzeichnis
ausführen:

```powershell
node .\node_modules\jest\bin\jest.js --runInBand --json --outputFile=jest-results.json
$results = Get-Content .\jest-results.json -Raw | ConvertFrom-Json
$results | Select-Object success, numTotalTests, numPassedTests, numFailedTests
$results.testResults | Select-Object name, status
```

Die JSON-Datei enthält auch Einzelheiten zu den Tests und Fehlern. Ein
erneuter Aufruf mit demselben Namen überschreibt sie.

### Browser-Testergebnisse ansehen

Für Browser-Tests kann Chromium mit `npx playwright install chromium`
installiert und anschließend `npm run test:e2e` gestartet werden. Falls der
Download fehlschlägt, funktioniert ein vorhandener Edge-Browser:

```powershell
Remove-Item Env:\E2E_BASE_URL -ErrorAction SilentlyContinue
$env:E2E_BROWSER_PATH = 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
npm run test:e2e
Start-Process .\playwright-report\index.html
```

Passe den Edge-Pfad an, falls er auf deinem Rechner anders lautet. Die
erste Zeile entfernt eine eventuell vorhandene Zielserver-Einstellung für
das aktuelle PowerShell-Fenster. Die Tests starten dann einen eigenen Server
auf Port 34853. Ist er belegt, setze beispielsweise
`$env:E2E_PORT = '34854'`.

Die Ergebnisse stehen im Terminal und im HTML-Bericht
`playwright-report\index.html`. Der letzte Befehl öffnet den Bericht im
Browser. Dort kannst du einzelne Tests und bei Fehlern weitere Details
auswählen. Ein neuer Testlauf kann einen früheren Bericht überschreiben.
Der Bericht enthält keine Jest-Coverage.

> [!WARNING]
> Die Browser-Tests löschen Daten auf ihrem Testserver. `E2E_BASE_URL` darf
> niemals auf einen Server mit Turnierdaten zeigen. Verwende den automatisch
> gestarteten Testserver.

### Coverage erzeugen und ansehen

Führe aus dem Projektverzeichnis Folgendes aus:

```powershell
node .\node_modules\jest\bin\jest.js --coverage --runInBand
Start-Process .\coverage\lcov-report\index.html
```

Der erste Befehl führt Jest erneut aus und zeigt Testergebnisse sowie eine
Coverage-Tabelle im Terminal. Der zweite öffnet
`coverage\lcov-report\index.html` im Browser. Wähle dort eine Datei, um die
Abdeckung ihrer Zeilen und Zweige anzusehen. Die Prozentwerte beziehen sich
auf die von Jest instrumentierten Dateien. Nicht geladene Dateien, die
Playwright-Abdeckung und nicht getestete Bedienabläufe sind dadurch nicht
automatisch erfasst. Ein neuer Lauf kann einen früheren Bericht unter
`coverage` überschreiben. Weitere technische Angaben stehen in der
[README](./README.md).
