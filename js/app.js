// Einstieg: Navigation zwischen den Reitern, Standort, Service Worker.
import { state, recordSnapshots } from './store.js';
import { closeSheet } from './ui.js';
import * as dashboard from './views/dashboard.js';
import * as map from './views/map.js';
import * as history from './views/history.js';
import * as prices from './views/prices.js';
import * as tariffs from './views/tariffs.js';
import * as car from './views/car.js';

const routes = { laden: dashboard, karte: map, historie: history, preise: prices, tarife: tariffs, auto: car };
let current = null;

// ---------- Standort ----------
export const geo = { gps: null, error: null };

export function origin() {
  if (state.settings.useGps && geo.gps) return { ...geo.gps, name: 'Aktueller Standort' };
  return { lat: state.home.lat, lon: state.home.lon, name: state.home.name };
}

export function requestGps() {
  return new Promise((resolve) => {
    if (!navigator.geolocation) { geo.error = 'Standort wird nicht unterstützt.'; return resolve(null); }
    navigator.geolocation.getCurrentPosition(
      (p) => { geo.gps = { lat: p.coords.latitude, lon: p.coords.longitude }; geo.error = null; resolve(geo.gps); },
      (e) => { geo.error = e.message; resolve(null); },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 5 * 60 * 1000 });
  });
}

// ---------- Router ----------
export function render() {
  const name = (location.hash || '#/laden').replace('#/', '').split('?')[0];
  const route = routes[name] ? name : 'laden';
  document.querySelectorAll('#tabbar a').forEach((a) => a.classList.toggle('active', a.dataset.tab === route));
  if (current?.unmount) current.unmount();
  current = routes[route];
  const view = document.getElementById('view');
  view.className = 'view' + (current.fullscreen ? ' full' : '');
  view.innerHTML = '';
  window.scrollTo(0, 0);
  current.mount(view);
}

window.addEventListener('hashchange', () => { closeSheet(); render(); });

async function init() {
  recordSnapshots();
  if (state.settings.useGps) await requestGps();
  render();
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}
init();
