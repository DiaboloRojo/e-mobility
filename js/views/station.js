// Detailansicht eines Ladepunkts (Bottom-Sheet)
import { state, deleteCustomStation } from '../store.js';
import { quotesFor, chargeTime } from '../engine.js';
import { distanceKm } from '../stations.js';
import { esc, fmt, openSheet, closeSheet, routeUrl } from '../ui.js';
import { origin } from '../app.js';
import { openSessionForm } from './history.js';

export function kWhToCharge() {
  const { socNow, socTarget } = state.settings;
  return Math.max(1, (state.car.batteryKWh * (socTarget - socNow)) / 100);
}

export function showStation(st) {
  const quotes = quotesFor(st, state.tariffs);
  const kWh = kWhToCharge();
  const dist = distanceKm(origin(), st);
  const t = chargeTime(st, state.car, kWh);

  const html = `
    <div class="card">
      <div class="bold" style="font-size:19px">${esc(st.title)}</div>
      <div class="muted">${esc(st.operator)}</div>
      ${st.address ? `<div class="small muted" style="margin-top:4px">${esc(st.address)}</div>` : ''}
      <div class="row small bold" style="margin-top:10px;flex-wrap:wrap">
        <span>📍 ${fmt.km(dist)}</span>
        <span>⚡ ${st.maxKW ? fmt.num(st.maxKW) + ' kW' : 'Leistung k. A.'}</span>
        <span>🔌 ${st.points} Ladepunkt${st.points === 1 ? '' : 'e'}</span>
        <span>⏱ ${fmt.min(t.minutes)} für ${fmt.kWh(kWh)}</span>
      </div>
      <div class="grid2" style="margin-top:14px">
        <a class="btn" href="${routeUrl(st)}" target="_blank" rel="noopener">Route starten</a>
        <button class="btn secondary" data-log>Laden erfassen</button>
      </div>
    </div>

    <div class="section-title" style="margin-top:6px">Preise hier</div>
    <div class="section-sub">Mit deinen aktiven Tarifen, ${st.isDC ? 'Schnellladen (DC)' : 'Normalladen (AC)'}</div>
    <div class="card list">
      ${quotes.length ? quotes.map((q) => `
        <div class="list-item" style="cursor:default">
          <span class="dot" style="background:${esc(q.color)}"></span>
          <div class="grow">
            <div class="title">${esc(q.label)}</div>
            ${q.monthlyFee ? `<div class="meta">+ ${fmt.euro(q.monthlyFee)} / Monat</div>` : ''}
          </div>
          <div class="right">
            <div class="bold num">${fmt.perKWh(q.price)}</div>
            <div class="meta">${fmt.kWh(kWh)} ≈ ${fmt.euro(q.price * kWh)}</div>
          </div>
        </div>`).join('') : `<div class="empty small">Kein passender Tarif. Lege unter „Tarife“ einen Tarif für <b>${esc(st.operator)}</b> an.</div>`}
    </div>
    ${st.priceText ? `<div class="hint">Angabe in den Kartendaten: ${esc(st.priceText)}</div>` : ''}

    ${st.connectors.length ? `
    <div class="section-title" style="margin-top:6px">Anschlüsse</div>
    <div class="card list">
      ${st.connectors.map((c) => `<div class="list-item" style="cursor:default"><div class="grow">${esc(c.type)}</div>
        <div class="right muted">${c.count}× ${c.kw ? fmt.num(c.kw) + ' kW' : 'k. A.'}</div></div>`).join('')}
    </div>` : ''}
    ${st.source === 'Eigener Eintrag' ? '<button class="btn danger block" data-delown>Eigenen Ladepunkt löschen</button>' : ''}
    <div class="hint">Quelle: ${esc(st.source)}${st.source === 'OpenStreetMap' ? ' (© OpenStreetMap-Mitwirkende)' : ''}</div>`;

  const sheet = openSheet('Ladepunkt', html);
  sheet.querySelector('[data-delown]')?.addEventListener('click', () => {
    if (confirm('Diesen eigenen Ladepunkt löschen?')) { deleteCustomStation(st.id); closeSheet(); location.reload(); }
  });
  sheet.querySelector('[data-log]').onclick = () => {
    openSessionForm({
      station: st.title, operator: st.operator, dc: st.isDC, kWh: Math.round(kWh),
      tariff: quotes[0]?.label || '', price: quotes[0]?.price ?? 0.59,
    });
  };
}
