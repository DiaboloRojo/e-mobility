// Datenhaltung im Browser (localStorage). Alles bleibt auf dem Gerät.
import { DEFAULT_CAR, DEFAULT_HOME, DEFAULT_SETTINGS, SEED_TARIFFS, SEED_STATIONS, SEED_VERSION } from './config.js';

const KEY = 'emobility.v1';
const listeners = new Set();

const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
export const today = () => new Date().toLocaleDateString('sv-SE'); // YYYY-MM-DD lokal

function seedTariffs() {
  return SEED_TARIFFS.map((t) => ({ id: uid(), updatedAt: new Date().toISOString(), ...t }));
}

function fresh() {
  return {
    version: 1,
    settings: { ...DEFAULT_SETTINGS },
    home: { ...DEFAULT_HOME },
    car: { ...DEFAULT_CAR },
    tariffs: seedTariffs(),
    snapshots: [],
    sessions: [],
    customStations: SEED_STATIONS.map((x) => ({ ...x })),
    seedVersion: SEED_VERSION,
    stationCache: null,
  };
}

/** Bringt ältere Installationen auf den aktuellen Stand, ohne eigene Daten zu überschreiben */
function migrate(s) {
  const v = s.seedVersion || 1;
  if (v < 2) {
    s.customStations = s.customStations || [];
    if (!s.tariffs.some((t) => /jet/i.test(t.name))) {
      const jet = SEED_TARIFFS.find((t) => t.provider === 'JET');
      s.tariffs.push({ id: uid(), updatedAt: new Date().toISOString(), ...jet });
    }
    for (const st of SEED_STATIONS) {
      if (!s.customStations.some((x) => x.id === st.id)) s.customStations.push({ ...st });
    }
  }
  s.seedVersion = SEED_VERSION;
  return s;
}

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return fresh();
    const s = JSON.parse(raw);
    const base = fresh();
    return migrate({
      ...base, ...s,
      customStations: s.customStations || [],
      seedVersion: s.seedVersion || 1,
      settings: { ...base.settings, ...s.settings },
      home: { ...base.home, ...s.home },
      car: { ...base.car, ...s.car },
    });
  } catch {
    return fresh();
  }
}

export const state = load();

export function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch (e) {
    // Speicher voll: Stationscache opfern
    state.stationCache = null;
    localStorage.setItem(KEY, JSON.stringify(state));
  }
  listeners.forEach((fn) => fn());
}
export const onChange = (fn) => listeners.add(fn);

// ---------- Preisverlauf ----------
/** Speichert pro Tag und Tarif den aktuellen Preis. Mehrfach am Tag = Update. */
export function recordSnapshots() {
  const day = today();
  for (const t of state.tariffs) {
    const s = state.snapshots.find((x) => x.day === day && x.tariffId === t.id);
    const data = { day, tariffId: t.id, name: t.name, ac: t.ac, dc: t.dc, color: t.color };
    if (s) Object.assign(s, data); else state.snapshots.push(data);
  }
  save();
}

// ---------- Tarife ----------
export function upsertTariff(t) {
  t.updatedAt = new Date().toISOString();
  if (!t.id) { t.id = uid(); state.tariffs.push(t); }
  else {
    const i = state.tariffs.findIndex((x) => x.id === t.id);
    state.tariffs[i] = t;
  }
  recordSnapshots();
}
export function deleteTariff(id) {
  state.tariffs = state.tariffs.filter((t) => t.id !== id);
  save();
}
export function resetTariffs() {
  state.tariffs = seedTariffs();
  recordSnapshots();
}

// ---------- Ladevorgänge ----------
export function upsertSession(s) {
  if (!s.id) { s.id = uid(); state.sessions.push(s); }
  else {
    const i = state.sessions.findIndex((x) => x.id === s.id);
    state.sessions[i] = s;
  }
  state.sessions.sort((a, b) => a.date.localeCompare(b.date));
  save();
}
export function deleteSession(id) {
  state.sessions = state.sessions.filter((s) => s.id !== id);
  save();
}

// ---------- Eigene Ladepunkte ----------
export function addCustomStation(st) {
  st.id = 'own-' + uid();
  st.source = 'Eigener Eintrag';
  state.customStations.push(st);
  save();
}
export function deleteCustomStation(id) {
  state.customStations = state.customStations.filter((s) => s.id !== id);
  save();
}

// ---------- Sicherung ----------
export function exportJson() {
  const { stationCache, ...rest } = state;
  return JSON.stringify(rest, null, 2);
}
export function importJson(text) {
  const data = JSON.parse(text);
  if (!data || !Array.isArray(data.tariffs) || !Array.isArray(data.sessions)) {
    throw new Error('Keine gültige e-Mobility-Sicherung.');
  }
  Object.assign(state, migrate({ ...fresh(), ...data, customStations: data.customStations || [], seedVersion: data.seedVersion || 1, stationCache: null }));
  save();
}
export function resetAll() {
  Object.assign(state, fresh());
  recordSnapshots();
}
