// Zentrale Einstellungen von e-Mobility. Hier lassen sich Standardwerte anpassen.

export const APP_NAME = 'e-Mobility';

/** Standard-Heimatort (in der App unter Einstellungen änderbar) */
export const DEFAULT_HOME = { name: 'Bodenheim', lat: 49.9256, lon: 8.3197 };

/** Standard-Fahrzeug (in der App unter Einstellungen änderbar) */
export const DEFAULT_CAR = {
  name: 'Cupra Born',
  batteryKWh: 58,      // nutzbare Akkukapazität
  maxDcKW: 103,        // max. Schnellladeleistung
  maxAcKW: 11,         // max. Ladeleistung an AC-Säulen
  consumption: 17,     // kWh pro 100 km
};

export const DEFAULT_SETTINGS = {
  radiusKm: 20,
  useGps: false,
  socNow: 20,          // Akkustand vor dem Laden in %
  socTarget: 80,       // Ziel-Akkustand in %
  ocmKey: '',          // optional: Open-Charge-Map-Schlüssel
};

/** Ab dieser Leistung gilt ein Ladepunkt als Schnelllader (DC-Preis) */
export const DC_THRESHOLD_KW = 50;
/** Luftlinie -> Straßenkilometer */
export const ROAD_FACTOR = 1.3;
/** Ladepunkte höchstens alle 30 Minuten neu laden */
export const STATION_REFRESH_MS = 30 * 60 * 1000;

/** Preisampel in €/kWh */
export const PRICE_LEVELS = { cheap: 0.50, medium: 0.63 };

export const OVERPASS_URLS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
];
export const OCM_URL = 'https://api.openchargemap.io/v3/poi';
export const GEOCODE_URL = 'https://nominatim.openstreetmap.org/search';

const EX = 'Beispielwert – bitte mit dem aktuellen Preis in der Anbieter-App abgleichen.';

/**
 * Starttarife. operators: Teilnamen der Betreiber, bei denen der Tarif gilt; leer = überall (Roaming).
 * Electra-Preise: Stand Mai 2026 laut Electra/electrive.
 */
export const SEED_TARIFFS = [
  { name: 'Electra App (ohne Abo)', provider: 'Electra', kind: 'contract', operators: ['Electra'], ac: 0.54, dc: 0.54, monthlyFee: 0, active: true, color: '#7c4dff', note: 'Stand Mai 2026. Ad-hoc mit Kreditkarte an der Säule: 0,69 €/kWh.' },
  { name: 'Electra+ Smart (Abo)', provider: 'Electra', kind: 'contract', operators: ['Electra'], ac: 0.34, dc: 0.34, monthlyFee: 4.99, active: false, color: '#b388ff', note: 'Stand Mai 2026, „ab“-Preis. Aktivieren, wenn du das Abo abschließt.' },
  { name: 'Electra App bei Ionity/Fastned', provider: 'Electra', kind: 'contract', operators: ['Ionity', 'Fastned'], ac: 0.75, dc: 0.75, monthlyFee: 0, active: true, color: '#9575cd', note: 'Stand Mai 2026, ohne Abo.' },
  { name: 'JET ad-hoc', provider: 'JET', kind: 'adhoc', operators: ['JET'], ac: 0.49, dc: 0.49, monthlyFee: 0, active: true, color: '#ffd600', note: 'Schnellladen an JET-Tankstellen, ohne App oder Ladekarte.' },
  { name: 'EnBW mobility+ (EnBW-Säulen)', provider: 'EnBW', kind: 'contract', operators: ['EnBW'], ac: 0.59, dc: 0.59, monthlyFee: 0, active: true, color: '#1e88e5', note: EX },
  { name: 'EnBW mobility+ (Fremdsäulen)', provider: 'EnBW', kind: 'contract', operators: [], ac: 0.69, dc: 0.69, monthlyFee: 0, active: true, color: '#64b5f6', note: 'Laut EnBW je nach Säule 0,56–0,89 €/kWh. ' + EX },
  { name: 'Mainzer Stadtwerke ad-hoc', provider: 'Mainzer Stadtwerke', kind: 'adhoc', operators: ['Mainzer', 'Mainova', 'Stadtwerke Mainz'], ac: 0.55, dc: 0.65, monthlyFee: 0, active: true, color: '#e53935', note: EX },
  { name: 'EWR ad-hoc', provider: 'EWR', kind: 'adhoc', operators: ['EWR'], ac: 0.55, dc: 0.65, monthlyFee: 0, active: true, color: '#43a047', note: EX },
  { name: 'Ionity ad-hoc', provider: 'Ionity', kind: 'adhoc', operators: ['Ionity'], ac: 0.69, dc: 0.69, monthlyFee: 0, active: true, color: '#5e35b1', note: EX },
  { name: 'Tesla Supercharger (ohne Abo)', provider: 'Tesla', kind: 'adhoc', operators: ['Tesla'], ac: 0.58, dc: 0.58, monthlyFee: 0, active: true, color: '#d81b60', note: EX },
  { name: 'Aral pulse ad-hoc', provider: 'Aral', kind: 'adhoc', operators: ['Aral'], ac: 0.69, dc: 0.69, monthlyFee: 0, active: true, color: '#0d47a1', note: EX },
  { name: 'Shell Recharge', provider: 'Shell', kind: 'contract', operators: [], ac: 0.59, dc: 0.69, monthlyFee: 0, active: false, color: '#fbc02d', note: EX },
  { name: 'ADAC e-Charge', provider: 'ADAC', kind: 'contract', operators: [], ac: 0.59, dc: 0.69, monthlyFee: 0, active: false, color: '#ffc400', note: EX },
];

/** Eigene Ladepunkte, die in den Kartendaten fehlen (in der App über Karte → + ergänzbar) */
export const SEED_STATIONS = [
  { id: 'own-jet-mainz-weisenau', title: 'JET Tankstelle Mainz-Weisenau', operator: 'JET', address: 'Wormser Str. 135, 55130 Mainz',
    lat: 49.982, lon: 8.30591, maxKW: 0, isDC: true, points: 1, connectors: [{ type: 'CCS', kw: null, count: 1 }], priceText: '', source: 'Eigener Eintrag' },
];

/** Bei neuen Starttarifen/-Ladepunkten erhöhen, damit bestehende Installationen sie bekommen */
export const SEED_VERSION = 2;
