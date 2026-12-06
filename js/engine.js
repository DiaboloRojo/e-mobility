// Empfehlungslogik: "nächstgelegen, aber günstig".
// Gesamtkosten = Ladekosten + Energie für Hin- und Rückweg.
import { ROAD_FACTOR } from './config.js';
import { distanceKm, parsePricePerKWh } from './stations.js';

export function tariffApplies(tariff, station) {
  if (!tariff.active) return false;
  const ops = (tariff.operators || []).map((o) => o.trim().toLowerCase()).filter(Boolean);
  if (!ops.length) return true;
  const hay = `${station.operator} ${station.title}`.toLowerCase();
  return ops.some((o) => hay.includes(o));
}

/** Alle Preise für einen Ladepunkt, günstigster zuerst */
export function quotesFor(station, tariffs) {
  const list = tariffs.filter((t) => tariffApplies(t, station)).map((t) => ({
    label: t.name, provider: t.provider, price: station.isDC ? t.dc : t.ac,
    monthlyFee: t.monthlyFee || 0, color: t.color, source: 'tariff',
  }));
  const parsed = parsePricePerKWh(station.priceText);
  if (parsed) list.push({ label: 'Angabe des Betreibers', provider: station.operator, price: parsed, monthlyFee: 0, color: '#9aa3ae', source: 'operator' });
  return list.sort((a, b) => a.price - b.price);
}

/** Effektive Ladeleistung und geschätzte Ladedauer in Minuten */
export function chargeTime(station, car, kWh) {
  const stationKW = station.maxKW || (station.isDC ? 50 : 11);
  const kw = Math.min(stationKW, station.isDC ? car.maxDcKW : car.maxAcKW);
  const avg = kw * (station.isDC ? 0.75 : 0.95); // DC-Ladekurve flacht ab
  return { kw, minutes: avg > 0 ? Math.round((kWh / avg) * 60) : null };
}

export function buildOffers({ stations, tariffs, origin, radiusKm, kWh, car }) {
  const fallback = Math.min(...tariffs.filter((t) => t.active).map((t) => t.ac), 0.6);
  return stations
    .map((st) => {
      const distance = distanceKm(origin, st);
      if (distance > radiusKm) return null;
      const quote = quotesFor(st, tariffs)[0] || null;
      const travelKWh = distance * 2 * ROAD_FACTOR * car.consumption / 100;
      const travelCost = travelKWh * (quote ? quote.price : fallback);
      const energyCost = quote ? quote.price * kWh : null;
      return {
        station: st, distance, quote, energyCost, travelCost,
        total: energyCost == null ? null : energyCost + travelCost,
        time: chargeTime(st, car, kWh),
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.distance - b.distance);
}

export function bestOffer(offers) {
  return offers.filter((o) => o.total != null).reduce((best, o) => {
    if (!best) return o;
    if (Math.abs(o.total - best.total) < 0.01) return o.distance < best.distance ? o : best;
    return o.total < best.total ? o : best;
  }, null);
}

export const cheapest = (offers, n) => offers.filter((o) => o.total != null).sort((a, b) => a.total - b.total).slice(0, n);
export const nearest = (offers, n) => [...offers].sort((a, b) => a.distance - b.distance).slice(0, n);
