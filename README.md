# e-Mobility – Web-App fürs iPhone

Läuft im Browser und lässt sich wie eine App auf den Home-Bildschirm legen. Kein Mac, kein App Store nötig.

## Funktionen
- **Laden:** beste Ladeoption = geringste Gesamtkosten (Ladekosten + Strom für Hin- und Rückweg), mit Ladedauer für dein Auto, Ersparnis und Route.
- **Karte:** Ladepunkte im Umkreis mit Preisampel.
- **Historie:** Ladevorgänge, Monatskosten, Ø-Preis.
- **Preise:** Preisverlauf je Tarif (AC/DC) und deine bezahlten Preise.
- **Tarife:** Ladekarten/Apps und Ad-hoc-Preise pflegen.
- **Einstellungen (Zahnrad):** eigenes Auto, Heimatort, Umkreis, Datensicherung.

## Auf dem iPhone installieren
1. Link der Web-App in **Safari** öffnen.
2. Teilen-Symbol (Quadrat mit Pfeil) → **„Zum Home-Bildschirm“** → Hinzufügen.
3. App über das neue Symbol starten. Beim ersten Mal „Standort erlauben“, falls du den aktuellen Standort nutzen willst.

## Daten
- Ladepunkte: OpenStreetMap (Overpass-API, ohne Anmeldung) oder optional Open Charge Map (mit kostenlosem Schlüssel).
- Karten: © OpenStreetMap-Mitwirkende, © CARTO.
- Preise: Es gibt keine freie Schnittstelle für tagesaktuelle Preise aller Anbieter. Preise werden in der App gepflegt; jede Änderung wird mit Datum gespeichert (Preisverlauf). Mitgelieferte Preise außer Electra sind Beispielwerte.
- Alle eigenen Daten bleiben im Browser des Geräts (Sicherung über Einstellungen → Sichern).

## Aufbau (zum Anpassen)
```
index.html            Grundgerüst + Tab-Leiste
css/app.css           Design (Farben oben als Variablen)
js/config.js          Heimatort, Standard-Auto, Starttarife, Grenzwerte
js/store.js           Datenspeicher (localStorage), Preisverlauf, Sicherung
js/stations.js        Ladepunkte laden (OpenStreetMap / Open Charge Map)
js/engine.js          Empfehlungslogik
js/views/*.js         Die einzelnen Bildschirme
sw.js                 Offline-Cache (bei Änderungen VERSION erhöhen)
```
Kein Build-Schritt: Dateien ändern, hochladen, fertig. Bibliotheken: Leaflet (BSD-2), Chart.js (MIT) im Ordner `vendor/`.
