// Reiter "Karte": alle Ladepunkte mit Preisampel
import { state } from '../store.js';
import { getStations } from '../stations.js';
import { quotesFor } from '../engine.js';
import { esc, priceColor, icon, setTopbar, segmented, bindSegmented, toast } from '../ui.js';
import { origin, requestGps } from '../app.js';
import { showStation } from './station.js';

export const fullscreen = true;
let map, layer, filter = 'all', stations = [];

export function mount(el) {
  setTopbar('Karte', [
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
  L.tileLayer(`https://{s}.basemaps.cartocdn.com/${dark ? 'dark_all' : 'rastertiles/voyager'}/{z}/{x}/{y}{r}.png`, {
    maxZoom: 19, subdomains: 'abcd',
    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · © <a href="https://carto.com/attributions">CARTO</a>',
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

  getStations({ lat: o.lat, lon: o.lon }, state.settings.radiusKm)
    .then((res) => { stations = res.stations; drawMarkers(); })
    .catch((e) => toast(e.message));
  setTimeout(() => map && map.invalidateSize(), 100);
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
