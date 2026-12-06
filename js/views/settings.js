// Einstellungen: Fahrzeug, Heimatort, Suche, Datenquellen, Sicherung
import { state, save, exportJson, importJson, resetTariffs, resetAll } from '../store.js';
import { GEOCODE_URL } from '../config.js';
import { esc, fmt, openSheet, closeSheet, readForm, toast } from '../ui.js';
import { requestGps } from '../app.js';
import { shareOrDownload } from '../db.js';

export function openSettings(onSaved) {
  const { car, home, settings: s } = state;
  const html = `
    <div class="hint">🚗 Mein Auto</div>
    <form class="card" id="car" onsubmit="return false">
      <div class="field"><label>Modell</label><input name="name" value="${esc(car.name)}"></div>
      <div class="field"><label>Akku nutzbar (kWh)</label><input name="batteryKWh" data-num inputmode="decimal" value="${fmt.input(car.batteryKWh, 1)}"></div>
      <div class="field"><label>Max. Schnellladen (kW)</label><input name="maxDcKW" data-num inputmode="decimal" value="${fmt.input(car.maxDcKW, 0)}"></div>
      <div class="field"><label>Max. AC-Laden (kW)</label><input name="maxAcKW" data-num inputmode="decimal" value="${fmt.input(car.maxAcKW, 1)}"></div>
      <div class="field"><label>Verbrauch (kWh/100 km)</label><input name="consumption" data-num inputmode="decimal" value="${fmt.input(car.consumption, 1)}"></div>
      <div class="field"><label>Laden bis (%)</label><input name="socTarget" data-num inputmode="numeric" value="${s.socTarget}"></div>
    </form>

    <div class="hint">📍 Standort & Suche</div>
    <form class="card" id="loc" onsubmit="return false">
      <div class="field"><label>Aktuellen Standort nutzen</label><label class="switch"><input type="checkbox" name="useGps" ${s.useGps ? 'checked' : ''}><span></span></label></div>
      <div class="field stack"><label>Heimatort</label>
        <div class="row"><input name="homeName" value="${esc(home.name)}" style="flex:1"><button class="btn secondary" type="button" data-geo>Suchen</button></div>
        <div class="tiny muted" id="geo-res">${fmt.num(home.lat, 4)}, ${fmt.num(home.lon, 4)}</div></div>
      <div class="field"><label>Umkreis</label><span class="bold" id="rv">${s.radiusKm} km</span></div>
      <input type="range" name="radiusKm" data-num min="5" max="50" step="5" value="${s.radiusKm}">
    </form>

    <div class="hint">🗂 Ladepunkt-Daten</div>
    <form class="card" id="src" onsubmit="return false">
      <div class="field stack"><label class="small">Open-Charge-Map-Schlüssel (optional)</label>
        <input name="ocmKey" value="${esc(s.ocmKey)}" placeholder="leer = OpenStreetMap" autocapitalize="off" autocomplete="off"></div>
      <div class="small muted" style="padding:6px 0">Standard ist OpenStreetMap, ganz ohne Anmeldung. Mit einem kostenlosen Schlüssel von <a href="https://openchargemap.org/site/develop/api" target="_blank" rel="noopener">openchargemap.org</a> kommen die Daten stattdessen von Open Charge Map.</div>
    </form>

    <div class="hint">💾 Daten sichern</div>
    <div class="card">
      <div class="small muted" style="margin-bottom:10px">Alle Daten, auch Dokumente und Foto, liegen nur auf diesem Gerät. Sichere sie regelmäßig, z. B. in iCloud Drive über „In Dateien sichern“. Damit kannst du sie auch auf ein neues Handy übertragen.${state.settings.lastBackup ? `<br><b>Letzte Sicherung: ${fmt.date(state.settings.lastBackup)}</b>` : '<br><b>Noch keine Sicherung erstellt.</b>'}</div>
      <div class="grid2">
        <button class="btn secondary" data-export>Sichern</button>
        <label class="btn secondary">Wiederherstellen<input type="file" accept="application/json,.json" data-import hidden></label>
      </div>
      <div style="height:10px"></div>
      <button class="btn danger block" data-reset-tariffs>Beispieltarife wiederherstellen</button>
      <div style="height:8px"></div>
      <button class="btn danger block" data-reset-all>Alles zurücksetzen</button>
    </div>
    <div class="hint" style="text-align:center">e-Mobility · Karten © OpenStreetMap-Mitwirkende</div>`;

  let geoHit = null;
  const sheet = openSheet('Einstellungen', html, {
    action: { label: 'Fertig', onClick: () => {
      const c = readForm(sheet.querySelector('#car'));
      const l = readForm(sheet.querySelector('#loc'));
      const d = readForm(sheet.querySelector('#src'));
      Object.assign(state.car, {
        name: c.name.trim() || 'Mein Auto', batteryKWh: c.batteryKWh || 50, maxDcKW: c.maxDcKW || 50,
        maxAcKW: c.maxAcKW || 11, consumption: c.consumption || 18,
      });
      state.settings.socTarget = Math.min(100, Math.max(10, c.socTarget || 80));
      state.settings.socNow = Math.min(state.settings.socNow, state.settings.socTarget - 5);
      state.settings.useGps = l.useGps;
      state.settings.radiusKm = l.radiusKm;
      state.settings.ocmKey = d.ocmKey.trim();
      if (geoHit) state.home = geoHit; else state.home.name = l.homeName.trim() || state.home.name;
      state.stationCache = null;
      save();
      if (l.useGps) requestGps();
      closeSheet(); toast('Gespeichert');
      onSaved?.();
    } },
  });

  const radius = sheet.querySelector('[name="radiusKm"]');
  radius.addEventListener('input', () => { sheet.querySelector('#rv').textContent = radius.value + ' km'; });

  sheet.querySelector('[data-geo]').addEventListener('click', async () => {
    const q = sheet.querySelector('[name="homeName"]').value.trim();
    const out = sheet.querySelector('#geo-res');
    if (!q) return;
    out.textContent = 'Suche …';
    try {
      const res = await fetch(`${GEOCODE_URL}?format=json&limit=1&countrycodes=de&q=${encodeURIComponent(q)}`, { headers: { 'Accept-Language': 'de' } });
      const [hit] = await res.json();
      if (!hit) { out.textContent = 'Ort nicht gefunden'; return; }
      geoHit = { name: q, lat: +hit.lat, lon: +hit.lon };
      out.textContent = `✓ ${hit.display_name}`;
    } catch { out.textContent = 'Suche nicht möglich (offline?)'; }
  });

  sheet.querySelector('[data-export]').addEventListener('click', async () => {
    toast('Sicherung wird erstellt …');
    const blob = new Blob([await exportJson()], { type: 'application/json' });
    await shareOrDownload(blob, `e-mobility-sicherung-${new Date().toLocaleDateString('sv-SE')}.json`);
    state.settings.lastBackup = new Date().toISOString(); save();
  });
  sheet.querySelector('[data-import]').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try { await importJson(await file.text()); closeSheet(); toast('Daten wiederhergestellt'); onSaved?.(); }
    catch (err) { toast(err.message); }
  });
  sheet.querySelector('[data-reset-tariffs]').addEventListener('click', () => {
    if (confirm('Alle Tarife durch die Beispieltarife ersetzen? Die Ladehistorie bleibt erhalten.')) { resetTariffs(); toast('Tarife zurückgesetzt'); }
  });
  sheet.querySelector('[data-reset-all]').addEventListener('click', async () => {
    if (confirm('Wirklich ALLE Daten löschen (Tarife, Historie, Auto, Dokumente)?')) { await resetAll(); closeSheet(); toast('Zurückgesetzt'); onSaved?.(); }
  });
}
