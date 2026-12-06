// Reiter "Laden": Wo lade ich jetzt am besten?
import { state, save } from '../store.js';
import { getStations } from '../stations.js';
import { buildOffers, bestOffer, cheapest, nearest } from '../engine.js';
import { esc, fmt, badge, banner, icon, setTopbar, segmented, bindSegmented, routeUrl } from '../ui.js';
import { origin, geo, requestGps } from '../app.js';
import { showStation, kWhToCharge } from './station.js';
import { openSettings } from './settings.js';
import { carPhotoUrl, openAppointments, daysUntil, dueLabel } from './car.js';

let filter = 'all';
let root;
let data = { stations: [], loading: true, error: null, source: '' };

export function mount(el) {
  root = el;
  setTopbar('e-Mobility', [
    { label: 'Neu laden', icon: icon.refresh, onClick: () => load(true) },
    { label: 'Einstellungen', icon: icon.gear, onClick: () => openSettings(() => load(true)) },
  ]);
  draw();
  load(false);
}

export function unmount() { root = null; }

async function load(force) {
  data.loading = true; if (root) draw();
  if (state.settings.useGps) await requestGps();
  try {
    const o = origin();
    const res = await getStations({ lat: o.lat, lon: o.lon }, state.settings.radiusKm, { force });
    data = { stations: res.stations, loading: false, error: res.error || null, source: res.source };
  } catch (e) {
    data = { stations: [], loading: false, error: e.message, source: '' };
  }
  if (root?.isConnected) draw();
}

const matches = (st) => filter === 'all' || (filter === 'dc' ? st.isDC : !st.isDC);

function offerRow(o) {
  return `<div class="list-item" data-id="${esc(o.station.id)}">
    ${badge(o.quote?.price, o.station.isDC)}
    <div class="grow">
      <div class="title">${esc(o.station.title)}</div>
      <div class="meta">${esc(o.station.operator)} · ${fmt.km(o.distance)} · ${o.station.maxKW ? fmt.num(o.station.maxKW) + ' kW' : 'k. A.'}</div>
    </div>
    <div class="right">
      ${o.quote ? `<div class="bold num">${fmt.perKWh(o.quote.price)}</div><div class="meta">≈ ${fmt.euro(o.total)}</div>` : '<div class="meta">kein Tarif</div>'}
    </div>
  </div>`;
}

function draw() {
  const kWh = kWhToCharge();
  const o = origin();
  const offers = buildOffers({
    stations: data.stations.filter(matches), tariffs: state.tariffs,
    origin: o, radiusKm: state.settings.radiusKm, kWh, car: state.car,
  });
  const best = bestOffer(offers);
  const nearestPriced = offers.find((x) => x.total != null);
  const savings = best && nearestPriced && nearestPriced !== best ? nearestPriced.total - best.total : 0;
  const { socNow, socTarget } = state.settings;

  const dueSoon = openAppointments().filter((a) => daysUntil(a.due) <= 30);
  root.innerHTML = `
    ${state.hasCarPhoto ? '<a href="#/auto" class="car-banner small" id="dash-car" style="display:block"><div class="car-banner-text"><div class="car-name">' + esc(state.car.name) + '</div></div></a>' : ''}
    ${dueSoon.map((a) => `<a href="#/auto" style="text-decoration:none">${banner(`🔧 <span><b>${esc(a.title)}</b> ${dueLabel(daysUntil(a.due)).text} (${fmt.date(a.due)})</span>`, 'warn')}</a>`).join('')}
    ${data.error ? banner(`⚠️ ${esc(data.error)}${data.stations.length ? ' Es werden gespeicherte Daten angezeigt.' : ''}`, 'warn') : ''}
    ${state.settings.useGps && geo.error ? banner(`📍 Standort nicht verfügbar (${esc(geo.error)}). Es wird ${esc(state.home.name)} verwendet.`, 'warn') : ''}

    <div class="card">
      <div class="row">
        <div class="bold">📍 ${esc(o.name)}</div>
        <div class="spacer"></div>
        <div class="small muted">${data.loading ? '<span class="spinner" style="display:inline-block;vertical-align:middle"></span>' : `${offers.length} Ladepunkt${offers.length === 1 ? "" : "e"} · ${state.settings.radiusKm} km`}</div>
      </div>
      <div style="margin-top:12px">${segmented('filter', [['all', 'Alle'], ['ac', 'Normal (AC)'], ['dc', 'Schnell (DC)']], filter)}</div>
      <div style="margin-top:14px">
        <div class="row small"><span>🚗 ${esc(state.car.name)}: <b>${socNow} %</b> → <b>${socTarget} %</b></span><div class="spacer"></div><b>${fmt.kWh(kWh)}</b></div>
        <input type="range" min="0" max="${Math.max(0, socTarget - 5)}" step="5" value="${socNow}" data-soc aria-label="Akkustand jetzt">
        <div class="tiny muted">Akkustand jetzt einstellen · Ziel ${socTarget} % (änderbar in den Einstellungen)</div>
      </div>
    </div>

    ${best ? `
    <div class="hero" data-id="${esc(best.station.id)}">
      <div class="row"><span class="pill">✨ Beste Wahl jetzt</span><div class="spacer"></div><span class="small bold">${best.station.isDC ? 'Schnellladen' : 'Normalladen'}</span></div>
      <h2>${esc(best.station.title)}</h2>
      <div class="sub">${esc(best.station.operator)} · ${fmt.km(best.distance)} entfernt</div>
      <div class="row" style="margin-top:12px;align-items:flex-end">
        <div><div class="price num">${fmt.num(best.quote.price, 2)} <small>€/kWh</small></div><div class="small" style="opacity:.9">mit ${esc(best.quote.label)}</div></div>
        <div class="spacer"></div>
        <div style="text-align:right"><div class="bold" style="font-size:20px">${fmt.euro(best.total)}</div><div class="tiny" style="opacity:.9">für ${fmt.kWh(kWh)} + Anfahrt</div></div>
      </div>
      <div class="facts">
        <span class="fact">⏱ ca. ${fmt.min(best.time.minutes)}</span>
        <span class="fact">⚡ ${fmt.num(best.time.kw)} kW für deinen ${esc(state.car.name)}</span>
        <span class="fact">🔌 ${best.station.points} Ladepunkt${best.station.points === 1 ? '' : 'e'}</span>
      </div>
      ${savings > 0.05 ? `<div class="save">↓ Spart ${fmt.euro(savings)} gegenüber dem nächstgelegenen Ladepunkt</div>` : ''}
      <a class="btn btn-white" href="${routeUrl(best.station)}" target="_blank" rel="noopener" data-noopen>🚗 Route starten</a>
    </div>

    <div class="section-title">Günstigste Alternativen</div>
    <div class="section-sub">Gesamtkosten inkl. Strom für Hin- und Rückweg</div>
    <div class="card list">${cheapest(offers, 7).filter((x) => x !== best).slice(0, 6).map(offerRow).join('')}</div>

    <div class="section-title">In deiner Nähe</div>
    <div class="section-sub">&nbsp;</div>
    <div class="card list">${nearest(offers, 5).map(offerRow).join('')}</div>
    ` : data.loading ? '' : `
    <div class="card empty"><div class="big">🔌</div>
      <div class="bold">Keine Empfehlung möglich</div>
      <div class="small">Keine Ladepunkte mit passendem Tarif gefunden. Prüfe deine Tarife oder vergrößere den Umkreis in den Einstellungen.</div>
    </div>`}
    ${data.source ? `<div class="hint">Ladepunkte: ${esc(data.source)}${data.source === 'OpenStreetMap' ? ' © OpenStreetMap-Mitwirkende' : ''}</div>` : ''}
  `;

  if (state.hasCarPhoto) carPhotoUrl().then((url) => {
    const el = root?.querySelector('#dash-car');
    if (el && url) el.style.backgroundImage = `url('${url}')`;
  });
  bindSegmented(root, 'filter', (v) => { filter = v; draw(); });
  const slider = root.querySelector('[data-soc]');
  slider.addEventListener('change', () => { state.settings.socNow = +slider.value; save(); draw(); });
  slider.addEventListener('input', () => {
    const k = (state.car.batteryKWh * (state.settings.socTarget - +slider.value)) / 100;
    slider.previousElementSibling.innerHTML = `<span>🚗 ${esc(state.car.name)}: <b>${slider.value} %</b> → <b>${state.settings.socTarget} %</b></span><div class="spacer"></div><b>${fmt.kWh(k)}</b>`;
  });
  const byId = new Map(data.stations.map((s) => [s.id, s]));
  root.querySelectorAll('[data-id]').forEach((el) => el.addEventListener('click', (e) => {
    if (e.target.closest('[data-noopen]')) return;
    showStation(byId.get(el.dataset.id));
  }));
}
