// Reiter "Historie": Ladevorgänge und Kosten
import { state, upsertSession, deleteSession } from '../store.js';
import { esc, fmt, badge, icon, setTopbar, openSheet, closeSheet, readForm, toast } from '../ui.js';

let root, chart;

export function mount(el) {
  root = el;
  setTopbar('Ladehistorie', [{ label: 'Ladevorgang hinzufügen', icon: icon.plus, onClick: () => openSessionForm() }]);
  draw();
}

export function unmount() { chart?.destroy(); chart = null; root = null; }

function monthKey(d) { return d.slice(0, 7); }

function draw() {
  if (!root) return;
  chart?.destroy();
  const sessions = [...state.sessions].sort((a, b) => b.date.localeCompare(a.date));
  const sum = (arr, f) => arr.reduce((s, x) => s + f(x), 0);
  const thisMonth = monthKey(new Date().toISOString());
  const monthSessions = sessions.filter((s) => monthKey(s.date) === thisMonth);
  const kWhAll = sum(sessions, (s) => s.kWh);
  const costAll = sum(sessions, (s) => s.cost);

  // Monatssummen (letzte 12 Monate mit Daten)
  const byMonth = {};
  sessions.forEach((s) => { byMonth[monthKey(s.date)] = (byMonth[monthKey(s.date)] || 0) + s.cost; });
  const months = Object.keys(byMonth).sort().slice(-12);

  root.innerHTML = `
    <div class="grid2">
      <div class="card"><div class="small muted">Dieser Monat</div><div class="bold num" style="font-size:22px">${fmt.euro(sum(monthSessions, (s) => s.cost))}</div></div>
      <div class="card"><div class="small muted">Ø Preis</div><div class="bold num" style="font-size:22px">${kWhAll ? fmt.perKWh(costAll / kWhAll) : '–'}</div></div>
      <div class="card"><div class="small muted">Geladen gesamt</div><div class="bold num" style="font-size:22px">${fmt.kWh(kWhAll)}</div></div>
      <div class="card"><div class="small muted">Kosten gesamt</div><div class="bold num" style="font-size:22px">${fmt.euro(costAll)}</div></div>
    </div>

    ${months.length ? `<div class="section-title">Kosten pro Monat</div><div class="section-sub">&nbsp;</div>
      <div class="card"><div class="chart-box small"><canvas id="monthChart"></canvas></div></div>` : ''}

    <div class="section-title">Ladevorgänge</div><div class="section-sub">Antippen zum Bearbeiten</div>
    <div class="card list">
      ${sessions.length ? sessions.map((s) => `
        <div class="list-item" data-id="${esc(s.id)}">
          ${badge(s.kWh ? s.cost / s.kWh : null, s.dc)}
          <div class="grow"><div class="title">${esc(s.station)}</div>
            <div class="meta">${fmt.dateTime(s.date)} · ${fmt.kWh(s.kWh)}${s.tariff ? ' · ' + esc(s.tariff) : ''}</div></div>
          <div class="right"><div class="bold num">${fmt.euro(s.cost)}</div>
            <div class="meta">${s.kWh ? fmt.perKWh(s.cost / s.kWh) : ''}</div></div>
        </div>`).join('') : `<div class="empty"><div class="big">🚗</div><div class="bold">Noch keine Ladevorgänge</div>
          <div class="small">Tippe oben auf +, um deinen ersten Ladevorgang zu erfassen.</div></div>`}
    </div>`;

  root.querySelectorAll('[data-id]').forEach((el) => el.addEventListener('click', () =>
    openSessionForm(state.sessions.find((s) => s.id === el.dataset.id))));

  if (months.length) {
    const ctx = root.querySelector('#monthChart').getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, 200);
    grad.addColorStop(0, '#2e8bff'); grad.addColorStop(1, '#00c2a8');
    chart = new Chart(ctx, {
      type: 'bar',
      data: { labels: months.map((m) => fmt.month(new Date(m + '-01T00:00:00'))),
        datasets: [{ data: months.map((m) => byMonth[m]), backgroundColor: grad, borderRadius: 8, maxBarThickness: 36 }] },
      options: { maintainAspectRatio: false, plugins: { legend: { display: false },
        tooltip: { callbacks: { label: (c) => fmt.euro(c.parsed.y) } } },
        scales: { y: { ticks: { callback: (v) => v + ' €' }, grid: { color: 'rgba(127,127,127,.15)' } }, x: { grid: { display: false } } } },
    });
  }
}

/** Formular zum Erfassen/Bearbeiten. prefill: vorhandener Eintrag oder Vorschlagswerte. */
export function openSessionForm(prefill = {}) {
  const editing = !!prefill.id;
  const s = {
    date: new Date().toISOString(), station: '', operator: '', tariff: '', kWh: 30, dc: false, note: '', fees: 0,
    ...prefill,
  };
  const price = s.price ?? (s.kWh ? (s.cost - (s.fees || 0)) / s.kWh : 0.59);
  const local = new Date(new Date(s.date).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  const tariffOpts = state.tariffs.map((t) => `<option value="${esc(t.name)}" ${t.name === s.tariff ? 'selected' : ''}>${esc(t.name)}</option>`).join('');
  const unknownTariff = s.tariff && !state.tariffs.some((t) => t.name === s.tariff);

  const html = `
    <form class="card" id="sform" onsubmit="return false">
      <div class="field"><label>Datum</label><input type="datetime-local" name="date" value="${local}"></div>
      <div class="field"><label>Ladepunkt</label><input name="station" value="${esc(s.station)}" placeholder="z. B. EnBW Bodenheim"></div>
      <div class="field"><label>Betreiber</label><input name="operator" value="${esc(s.operator)}" placeholder="optional"></div>
      <div class="field"><label>Schnellladen (DC)</label><label class="switch"><input type="checkbox" name="dc" ${s.dc ? 'checked' : ''}><span></span></label></div>
      <div class="field"><label>Tarif</label><select name="tariff"><option value="">Sonstiger</option>${tariffOpts}
        ${unknownTariff ? `<option selected>${esc(s.tariff)}</option>` : ''}</select></div>
      <div class="field"><label>Geladen (kWh)</label><input name="kWh" data-num inputmode="decimal" value="${fmt.input(s.kWh, 2)}"></div>
      <div class="field"><label>Preis (€/kWh)</label><input name="price" data-num inputmode="decimal" value="${fmt.input(price, 3)}"></div>
      <div class="field"><label>Zusatzgebühren (€)</label><input name="fees" data-num inputmode="decimal" value="${fmt.input(s.fees || 0, 2)}"></div>
      <div class="field"><label class="bold">Gesamt</label><span class="bold num" id="total"></span></div>
      <div class="field stack"><label>Notiz</label><input name="note" value="${esc(s.note)}" placeholder="optional"></div>
    </form>
    ${editing ? '<button class="btn danger block" data-del>Ladevorgang löschen</button>' : ''}`;

  const sheet = openSheet(editing ? 'Bearbeiten' : 'Ladevorgang', html, {
    action: { label: 'Sichern', onClick: () => {
      const f = readForm(sheet.querySelector('#sform'));
      if (!f.station.trim() || f.kWh <= 0) return toast('Bitte Ladepunkt und kWh angeben');
      upsertSession({
        id: prefill.id, date: new Date(f.date).toISOString(), station: f.station.trim(), operator: f.operator.trim(),
        tariff: f.tariff, kWh: f.kWh, cost: Math.round((f.kWh * f.price + f.fees) * 100) / 100,
        fees: f.fees, dc: f.dc, note: f.note,
      });
      closeSheet(); toast('Gespeichert'); draw();
    } },
  });

  const form = sheet.querySelector('#sform');
  const update = () => {
    const f = readForm(form);
    sheet.querySelector('#total').textContent = fmt.euro(f.kWh * f.price + f.fees);
  };
  form.addEventListener('input', update);
  form.tariff.addEventListener('change', () => {
    const t = state.tariffs.find((x) => x.name === form.tariff.value);
    if (t) { form.price.value = fmt.input(form.dc.checked ? t.dc : t.ac, 3); update(); }
  });
  sheet.querySelector('[data-del]')?.addEventListener('click', () => {
    if (confirm('Diesen Ladevorgang löschen?')) { deleteSession(prefill.id); closeSheet(); draw(); }
  });
  update();
}
