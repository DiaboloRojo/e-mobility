// Ladepunkte laden: standardmäßig OpenStreetMap (Overpass, ohne Schlüssel),
// optional Open Charge Map (mit kostenlosem Schlüssel).
import { OVERPASS_URLS, OCM_URL, DC_THRESHOLD_KW, STATION_REFRESH_MS } from './config.js';
import { state, save } from './store.js';

/**
 * Einheitliches Format eines Ladepunkts:
 * { id, title, operator, address, lat, lon, maxKW, isDC, points, connectors:[{type,kw,count}], priceText, source }
 */

/** Ladepunkte aus Kartendaten + eigene Ladepunkte */
export async function getStations(origin, radiusKm, opts = {}) {
  let res;
  try { res = await getRemoteStations(origin, radiusKm, opts); }
  catch (err) { res = { stations: [], fromCache: false, source: '', error: err.message }; }
  const own = (state.customStations || []).filter((c) => distanceKm(origin, c) <= radiusKm
    // nicht doppelt zeigen, falls die Kartendaten den Ladepunkt inzwischen kennen
    && !res.stations.some((s) => distanceKm(s, c) < 0.08 && s.operator.toLowerCase().includes(c.operator.toLowerCase())));
  if (!res.stations.length && !own.length && res.error) throw new Error(res.error);
  return { ...res, stations: [...res.stations, ...own] };
}

let inflight = null;   // laufende Anfrage teilen statt doppelt zu fragen
let lastGood = null;   // letztes erfolgreiches Ergebnis im Speicher

async function getRemoteStations(origin, radiusKm, { force = false } = {}) {
  const c = state.stationCache || lastGood;
  const sameArea = c && c.radiusKm === radiusKm && distanceKm(c.origin, origin) < 1;
  if (!force && sameArea && Date.now() - c.fetchedAt < STATION_REFRESH_MS) {
    return { stations: c.stations, fromCache: true, source: c.source };
  }
  try {
    if (!inflight) {
      inflight = (async () => {
        const key = state.settings.ocmKey?.trim();
        const stations = key ? await fetchOcm(origin, radiusKm, key) : await fetchOverpass(origin, radiusKm);
        const source = key ? 'Open Charge Map' : 'OpenStreetMap';
        lastGood = { fetchedAt: Date.now(), origin, radiusKm, stations, source };
        state.stationCache = lastGood;
        save();
        return { stations, fromCache: false, source };
      })().finally(() => { inflight = null; });
    }
    return await inflight;
  } catch (err) {
    if (c) return { stations: c.stations, fromCache: true, source: c.source, error: err.message };
    throw err;
  }
}

// ---------- OpenStreetMap / Overpass ----------
async function fetchOverpass({ lat, lon }, radiusKm) {
  const q = `[out:json][timeout:25];nwr["amenity"="charging_station"](around:${Math.round(radiusKm * 1000)},${lat},${lon});out center tags;`;
  let lastErr;
  for (const url of [...OVERPASS_URLS, OVERPASS_URLS[0]]) {
    try {
      const res = await fetch(url, { method: 'POST', body: 'data=' + encodeURIComponent(q),
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
      if (!res.ok) throw new Error('OpenStreetMap antwortet mit Fehler ' + res.status);
      const json = await res.json();
      return json.elements.map(fromOsm).filter(Boolean);
    } catch (e) { lastErr = e; await new Promise((r) => setTimeout(r, 1500)); }
  }
  throw lastErr || new Error('Ladepunkte konnten nicht geladen werden.');
}

const SOCKETS = {
  type2: 'Typ 2', type2_combo: 'CCS', chademo: 'CHAdeMO', type2_cable: 'Typ 2 (Kabel)',
  schuko: 'Schuko', tesla_supercharger: 'Tesla', type1_combo: 'CCS1',
};
const DC_SOCKETS = ['type2_combo', 'chademo', 'tesla_supercharger', 'type1_combo'];

function parseKW(v) {
  if (!v) return null;
  const m = String(v).replace(',', '.').match(/([\d.]+)\s*(kw|w)?/i);
  if (!m) return null;
  let n = parseFloat(m[1]);
  if (m[2] && m[2].toLowerCase() === 'w') n /= 1000;
  return isFinite(n) ? n : null;
}

function fromOsm(el) {
  const t = el.tags || {};
  const lat = el.lat ?? el.center?.lat;
  const lon = el.lon ?? el.center?.lon;
  if (lat == null || lon == null) return null;
  if (t.access && ['private', 'customers', 'no'].includes(t.access)) return null;

  const connectors = [];
  let isDC = false;
  for (const [key, label] of Object.entries(SOCKETS)) {
    if (t[`socket:${key}`] && t[`socket:${key}`] !== 'no') {
      const count = parseInt(t[`socket:${key}`], 10) || 1;
      const kw = parseKW(t[`socket:${key}:output`]);
      connectors.push({ type: label, kw, count });
      if (DC_SOCKETS.includes(key)) isDC = true;
    }
  }
  const maxKW = Math.max(0, ...connectors.map((c) => c.kw || 0), parseKW(t['charging_station:output']) || 0);
  if (maxKW >= DC_THRESHOLD_KW) isDC = true;

  const operator = t.operator || t.brand || t.network || 'Unbekannter Betreiber';
  const street = [t['addr:street'], t['addr:housenumber']].filter(Boolean).join(' ');
  const city = [t['addr:postcode'], t['addr:city']].filter(Boolean).join(' ');
  return {
    id: `osm-${el.type}-${el.id}`,
    title: t.name || (t.brand || t.operator ? `${t.brand || t.operator} Ladestation` : 'Ladestation'),
    operator,
    address: [street, city].filter(Boolean).join(', '),
    lat, lon, maxKW, isDC,
    points: parseInt(t.capacity, 10) || connectors.reduce((s, c) => s + c.count, 0) || 1,
    connectors,
    priceText: t.charge || t['charge:conditional'] || '',
    source: 'OpenStreetMap',
  };
}

// ---------- Open Charge Map ----------
async function fetchOcm({ lat, lon }, radiusKm, key) {
  const p = new URLSearchParams({
    output: 'json', countrycode: 'DE', latitude: lat, longitude: lon,
    distance: Math.round(radiusKm), distanceunit: 'km', maxresults: 500, compact: 'false', verbose: 'false', key,
  });
  const res = await fetch(`${OCM_URL}?${p}`);
  if (!res.ok) throw new Error('Open Charge Map antwortet mit Fehler ' + res.status);
  const pois = await res.json();
  return pois.map((p) => {
    const a = p.AddressInfo || {};
    const connectors = (p.Connections || []).map((c) => ({
      type: c.ConnectionType?.Title || 'Unbekannt', kw: c.PowerKW || null, count: c.Quantity || 1,
      dc: /dc/i.test(c.CurrentType?.Title || ''),
    }));
    const maxKW = Math.max(0, ...connectors.map((c) => c.kw || 0));
    let operator = p.OperatorInfo?.Title || 'Unbekannter Betreiber';
    if (/unknown/i.test(operator)) operator = 'Unbekannter Betreiber';
    return {
      id: `ocm-${p.ID}`,
      title: a.Title || 'Ladestation',
      operator,
      address: [a.AddressLine1, [a.Postcode, a.Town].filter(Boolean).join(' ')].filter(Boolean).join(', '),
      lat: a.Latitude, lon: a.Longitude, maxKW,
      isDC: connectors.some((c) => c.dc) || maxKW >= DC_THRESHOLD_KW,
      points: p.NumberOfPoints || connectors.reduce((s, c) => s + c.count, 0) || 1,
      connectors, priceText: p.UsageCost || '', source: 'Open Charge Map',
    };
  });
}

// ---------- Hilfen ----------
export function distanceKm(a, b) {
  const R = 6371, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

/** Liest "0,59 €/kWh", "0.49 EUR/kWh" oder "39 ct/kWh" aus einem Freitext. */
export function parsePricePerKWh(text) {
  if (!text) return null;
  const m = String(text).match(/(\d+(?:[.,]\d+)?)\s*(€|eur|euro|ct|cent)?\s*(?:\/|pro|per)\s*kwh/i);
  if (!m) return null;
  let v = parseFloat(m[1].replace(',', '.'));
  if ((m[2] && /ct|cent/i.test(m[2])) || v > 5) v /= 100;
  return v >= 0.05 && v <= 2 ? v : null;
}
