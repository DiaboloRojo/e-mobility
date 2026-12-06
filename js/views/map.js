// Reiter "Karte": alle Ladepunkte mit Preisampel
import { state, addCustomStation } from '../store.js';
import { GEOCODE_URL } from '../config.js';
import { getStations } from '../stations.js';
import { quotesFor } from '../engine.js';
import { esc, priceColor, icon, setTopbar, segmented, bindSegmented, toast, openSheet, closeSheet, readForm } from '../ui.js';
import { origin, requestGps } from '../app.js';
import { showStation } from './station.js';

export const fullscreen = true;
let map, layer, filter = 'all', stations = [];

export function mount(el) {
  setTopbar('Karte', [
    { label: 'Ladepunkt hinzufügen', icon: icon.plus, onClick: openAddStation },
    { label: 'Mein Standort', icon: icon.locate, onClick: locate },
  ]);
  el.innerHTML = `<div class="map-wrap">
    <div id="map"></div>
    <div class="map-overlay">
      ${segmented('mfilter', [['all', 'Alle'], ['ac', 'Normal (AC)'], ['dc', 'Schnell (DC)']], filter)}
      <div class="legend">
        <span><i class="dot" style="background:var(--cheap)"></i>&lt; 0,50 €</span>
        <span><i class="dot" style="background:var(--medium)"></i>&lt; 0,63 €</span>
        <span><i class="dot" style="background:var(--expensive)"></i>teurer</span>
        <span><i class="dot" style="background:var(--none)"></i>kein Tarif</span>
      </div>
    </div>
  </div>`;

  const o = origin();
  const dark = matchMedia('(prefers-color-scheme: dark)').matches;
  map = L.map('map', { zoomControl: false, attributionControl: true }).setView([o.lat, o.lon], 11);
  // OpenStreetMap-Standardkarte (frei, ohne Schlüssel). Im Dunkelmodus per Filter abgedunkelt.
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19, className: dark ? 'tiles-dark' : 'tiles-light',
    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>-Mitwirkende',
  }).addTo(map);
  map.attributionControl.setPrefix(false);
  L.circle([o.lat, o.lon], { radius: state.settings.radiusKm * 1000, color: '#00c2a8', weight: 1.5, fillOpacity: 0.05 }).addTo(map);
  L.marker([o.lat, o.lon], { icon: L.divIcon({ className: '', html: '<div class="home-marker"></div>', iconSize: [18, 18] }) })
    .addTo(map).bindTooltip(esc(o.name));
  layer = L.layerGroup().addTo(map);

  bindSegmented(el, 'mfilter', (v) => {
    filter = v;
    el.querySelectorAll('[data-seg="mfilter"] button').forEach((b) => b.classList.toggle('on', b.dataset.v === v));
    drawMarkers();
  });

  loadStations();
  setTimeout(() => map && map.invalidateSize(), 100);
}

function loadStations() {
  const o = origin();
  getStations({ lat: o.lat, lon: o.lon }, state.settings.radiusKm)
    .then((res) => {
      stations = res.stations; drawMarkers();
      if (res.error) toast('Kartendaten gerade nicht erreichbar – bitte später neu öffnen');
    })
    .catch((e) => toast(e.message));
}

/** Fehlenden Ladepunkt selbst eintragen: Adresse suchen oder Kartenmitte nehmen */
function openAddStation() {
  const c = map.getCenter();
  let pos = { lat: c.lat, lon: c.lng, label: 'Kartenmitte' };
  const html = `
    <div class="hint">Fehlt ein Ladepunkt in den Kartendaten? Trag ihn hier ein. Er erscheint dann in Karte und Empfehlung.</div>
    <form class="card" id="nform" onsubmit="return false">
      <div class="field"><label>Name</label><input name="title" placeholder="z. B. JET Tankstelle Weisenau"></div>
      <div class="field"><label>Betreiber</label><input name="operator" placeholder="z. B. JET"></div>
      <div class="field"><label>Schnellladen (DC)</label><label class="switch"><input type="checkbox" name="isDC" checked><span></span></label></div>
      <div class="field"><label>Leistung (kW)</label><input name="maxKW" data-num inputmode="decimal" placeholder="optional"></div>
      <div class="field stack"><label>Adresse</label>
        <div class="row"><input name="address" placeholder="Straße Nr, Ort" style="flex:1"><button class="btn secondary" type="button" data-find>Suchen</button></div>
        <div class="tiny muted" id="pos">Ohne Suche wird die aktuelle Kartenmitte verwendet.</div></div>
    </form>
    <div class="hint">Für den Preis lege unter „Tarife“ einen Tarif an, der bei diesem Betreiber gilt.</div>`;
  const sheet = openSheet('Ladepunkt hinzufügen', html, {
    action: { label: 'Sichern', onClick: () => {
      const f = readForm(sheet.querySelector('#nform'));
      if (!f.title.trim() || !f.operator.trim()) return toast('Bitte Name und Betreiber angeben');
      addCustomStation({
        title: f.title.trim(), operator: f.operator.trim(), address: f.address.trim(),
        lat: pos.lat, lon: pos.lon, maxKW: f.maxKW || 0, isDC: f.isDC, points: 1,
        connectors: [{ type: f.isDC ? 'CCS' : 'Typ 2', kw: f.maxKW || null, count: 1 }], priceText: '',
      });
      closeSheet(); toast('Ladepunkt gespeichert'); loadStations();
    } },
  });
  sheet.querySelector('[data-find]').addEventListener('click', async () => {
    const q = sheet.querySelector('[name="address"]').value.trim();
    const out = sheet.querySelector('#pos');
    if (!q) return;
    out.textContent = 'Suche …';
    try {
      const res = await fetch(`${GEOCODE_URL}?format=json&limit=1&countrycodes=de&q=${encodeURIComponent(q)}`, { headers: { 'Accept-Language': 'de' } });
      const [hit] = await res.json();
      if (!hit) { out.textContent = 'Adresse nicht gefunden – es wird die Kartenmitte verwendet.'; return; }
      pos = { lat: +hit.lat, lon: +hit.lon };
      out.textContent = `✓ ${hit.display_name}`;
    } catch { out.textContent = 'Suche nicht möglich – es wird die Kartenmitte verwendet.'; }
  });
}

function drawMarkers() {
  if (!layer) return;
  layer.clearLayers();
  for (const st of stations) {
    if (filter === 'dc' && !st.isDC) continue;
    if (filter === 'ac' && st.isDC) continue;
    const price = quotesFor(st, state.tariffs)[0]?.price;
    const m = L.marker([st.lat, st.lon], {
      icon: L.divIcon({
        className: '', iconSize: [30, 30], iconAnchor: [15, 15],
        html: `<div class="marker" style="background:${priceColor(price)}">${st.isDC ? icon.bolt : icon.plug}</div>`,
      }),
    });
    m.on('click', () => showStation(st));
    layer.addLayer(m);
  }
}

async function locate() {
  const p = await requestGps();
  if (p && map) map.setView([p.lat, p.lon], 13);
  else toast('Standort nicht verfügbar');
}

export function unmount() {
  if (map) { map.remove(); map = null; layer = null; }
}
