// Reiter "Preise": Preisentwicklung der Tarife und bezahlte Preise
import { state } from '../store.js';
import { esc, fmt, setTopbar, segmented, bindSegmented } from '../ui.js';

let root, charts = [], dc = false, range = 90, onlyActive = true;

export function mount(el) { root = el; setTopbar('Preise'); draw(); }
export function unmount() { charts.forEach((c) => c.destroy()); charts = []; root = null; }

function dayStr(d) { return d.toLocaleDateString('sv-SE'); }

function draw() {
  charts.forEach((c) => c.destroy()); charts = [];
  const from = range ? dayStr(new Date(Date.now() - range * 864e5)) : '0000';
  const activeIds = new Set(state.tariffs.filter((t) => t.active).map((t) => t.id));
  const snaps = state.snapshots.filter((s) => s.day >= from && (!onlyActive || activeIds.has(s.tariffId)));
  const days = [...new Set(snaps.map((s) => s.day))].sort();
  const series = [...new Set(snaps.map((s) => s.tariffId))];
  const sessions = state.sessions.filter((s) => s.date.slice(0, 10) >= from && !!s.dc === dc && s.kWh > 0);

  const active = state.tariffs.filter((t) => t.active);
  const best = active.sort((a, b) => (dc ? a.dc - b.dc : a.ac - b.ac))[0];

  root.innerHTML = `
    ${segmented('type', [['ac', 'Normal (AC)'], ['dc', 'Schnell (DC)']], dc ? 'dc' : 'ac')}
    <div style="height:14px"></div>
    ${best ? `<div class="card">
      <div class="small bold" style="color:var(--accent)">👑 Heute günstigster aktiver Tarif</div>
      <div class="row" style="margin-top:6px"><div class="bold" style="font-size:17px">${esc(best.name)}</div><div class="spacer"></div>
        <div class="bold num" style="font-size:20px;white-space:nowrap">${fmt.perKWh(dc ? best.dc : best.ac)}</div></div>
      <div class="tiny muted">Stand ${fmt.date(best.updatedAt)}${best.monthlyFee ? ` · + ${fmt.euro(best.monthlyFee)}/Monat` : ''}</div>
    </div>` : ''}

    <div class="section-title">Tarifpreise im Verlauf</div>
    <div class="section-sub">Jeden Tag, an dem du die App öffnest oder Preise änderst, wird der Stand gespeichert.</div>
    <div class="card">
      ${segmented('range', [[30, '30 Tage'], [90, '90 Tage'], [365, '1 Jahr'], [0, 'Alles']], range)}
      <div class="field"><label class="small">Nur aktive Tarife</label><label class="switch"><input type="checkbox" data-active ${onlyActive ? 'checked' : ''}><span></span></label></div>
      ${days.length ? '<div class="chart-box"><canvas id="trend"></canvas></div>' : '<div class="empty small">Noch keine Daten im Zeitraum.</div>'}
    </div>

    <div class="section-title">Deine bezahlten Preise</div>
    <div class="section-sub">${dc ? 'Schnellladen' : 'Normalladen'} laut Ladehistorie</div>
    <div class="card">
      ${sessions.length ? '<div class="chart-box small"><canvas id="paid"></canvas></div>' : '<div class="empty small">Keine Ladevorgänge im Zeitraum.</div>'}
    </div>`;

  bindSegmented(root, 'type', (v) => { dc = v === 'dc'; draw(); });
  bindSegmented(root, 'range', (v) => { range = +v; draw(); });
  root.querySelector('[data-active]').addEventListener('change', (e) => { onlyActive = e.target.checked; draw(); });

  const axis = { grace: '20%', grid: { color: 'rgba(127,127,127,.15)' }, ticks: { maxTicksLimit: 6, callback: (v) => fmt.num(v, 2) + ' €' } };
  if (days.length) {
    charts.push(new Chart(root.querySelector('#trend'), {
      type: 'line',
      data: {
        labels: days.map(fmt.day),
        datasets: series.map((id) => {
          const mine = snaps.filter((s) => s.tariffId === id);
          const last = mine[mine.length - 1];
          return {
            label: last.name, borderColor: last.color, backgroundColor: last.color,
            data: days.map((d) => { const s = mine.find((x) => x.day === d); return s ? (dc ? s.dc : s.ac) : null; }),
            spanGaps: true, stepped: true, pointRadius: days.length > 40 ? 0 : 3, borderWidth: 2.5,
          };
        }),
      },
      options: {
        maintainAspectRatio: false, interaction: { mode: 'index', intersect: false },
        plugins: { legend: { position: 'bottom', labels: { boxWidth: 8, boxHeight: 8, usePointStyle: true, padding: 8, font: { size: 10 } } },
          tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${fmt.perKWh(c.parsed.y)}` } } },
        scales: { y: axis, x: { grid: { display: false } } },
      },
    }));
  }
  if (sessions.length) {
    charts.push(new Chart(root.querySelector('#paid'), {
      type: 'line',
      data: {
        labels: sessions.map((s) => fmt.day(s.date.slice(0, 10))),
        datasets: [{ label: '€/kWh', data: sessions.map((s) => s.cost / s.kWh), borderColor: '#2e8bff',
          backgroundColor: 'rgba(46,139,255,.15)', fill: true, tension: 0.3, pointRadius: 4,
          pointBackgroundColor: sessions.map((s) => { const p = s.cost / s.kWh; return p < 0.5 ? '#21c46b' : p < 0.63 ? '#ffa726' : '#ef5350'; }) }],
      },
      options: { maintainAspectRatio: false, plugins: { legend: { display: false },
        tooltip: { callbacks: { label: (c) => fmt.perKWh(c.parsed.y) } } }, scales: { y: axis, x: { grid: { display: false } } } },
    }));
  }
}
