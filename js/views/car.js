// Reiter "Auto": Foto, Fahrzeugdaten, Termine, Dokumente, Kosten
import { state, save, upsertItem, removeItem, newId } from '../store.js';
import { putFile, getFile, deleteFile, shrinkImage, shareOrDownload } from '../db.js';
import { esc, fmt, icon, setTopbar, openSheet, closeSheet, readForm, toast } from '../ui.js';

export const DOC_CATEGORIES = ['Kaufvertrag', 'Rechnung', 'Wartung & Reparatur', 'Versicherung', 'Steuer & Zulassung', 'Garantie', 'Sonstiges'];
export const APPT_TYPES = ['Inspektion', 'HU/TÜV', 'Reifenwechsel', 'Versicherung', 'Garantie-Ende', 'Sonstiges'];

let root;
let photoUrl = null;

export function mount(el) {
  root = el;
  setTopbar('Mein Auto', [{ label: 'Hinzufügen', icon: icon.plus, onClick: openAddMenu }]);
  draw();
}
export function unmount() { root = null; }

/** Blob-URL des Auto-Fotos (auch für die Startseite) */
export async function carPhotoUrl() {
  if (!state.hasCarPhoto) return null;
  if (photoUrl) return photoUrl;
  const blob = await getFile('carPhoto');
  photoUrl = blob ? URL.createObjectURL(blob) : null;
  return photoUrl;
}

/** Tage bis zum Termin (negativ = überfällig) */
export function daysUntil(date) {
  const d = new Date(date + 'T00:00:00');
  const t = new Date(); t.setHours(0, 0, 0, 0);
  return Math.round((d - t) / 864e5);
}

export function dueLabel(days) {
  if (days < 0) return { text: `${-days} Tag${days === -1 ? '' : 'e'} überfällig`, color: 'var(--expensive)' };
  if (days === 0) return { text: 'heute', color: 'var(--expensive)' };
  if (days <= 30) return { text: `in ${days} Tag${days === 1 ? '' : 'en'}`, color: 'var(--medium)' };
  if (days <= 90) return { text: `in ${Math.round(days / 7)} Wochen`, color: 'var(--accent-2)' };
  return { text: `in ${Math.round(days / 30)} Monaten`, color: 'var(--muted)' };
}

export function openAppointments() {
  return state.appointments.filter((a) => !a.done && a.due).sort((a, b) => a.due.localeCompare(b.due));
}

async function draw() {
  if (!root) return;
  const v = state.vehicle;
  const appts = openAppointments();
  const done = state.appointments.filter((a) => a.done).sort((a, b) => b.due.localeCompare(a.due));
  const docs = [...state.documents].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const chargeCost = state.sessions.reduce((s, x) => s + x.cost, 0);
  const byCat = {};
  docs.forEach((d) => { if (d.amount) byCat[d.category] = (byCat[d.category] || 0) + d.amount; });
  const total = chargeCost + Object.values(byCat).reduce((a, b) => a + b, 0);
  const url = await carPhotoUrl();
  if (!root) return;

  // HU-Vorschlag: Neuwagen 3 Jahre nach Erstzulassung, danach alle 2 Jahre
  let huHint = '';
  if (v.firstRegistration && !state.appointments.some((a) => a.type === 'HU/TÜV')) {
    const d = new Date(v.firstRegistration + 'T00:00:00');
    let next = new Date(d); next.setFullYear(d.getFullYear() + 3);
    while (next < new Date()) next.setFullYear(next.getFullYear() + 2);
    huHint = next.toLocaleDateString('sv-SE');
  }

  root.innerHTML = `
    <div class="car-banner" ${url ? `style="background-image:url('${url}')"` : ''}>
      ${url ? '' : `<div class="car-placeholder">${carSvg}</div>`}
      <div class="car-banner-text">
        <div class="car-name">${esc(state.car.name)}</div>
        <div class="car-sub">${[v.plate, v.mileage ? fmt.num(v.mileage) + ' km' : ''].filter(Boolean).map(esc).join(' · ') || 'Tippe auf „Foto“, um dein Auto zu zeigen'}</div>
      </div>
      <label class="photo-btn">📷 Foto<input type="file" accept="image/*" data-photo hidden></label>
    </div>

    <div class="section-title">Nächste Termine</div><div class="section-sub">Inspektion, HU, Reifenwechsel …</div>
    <div class="card list">
      ${appts.length ? appts.map(apptRow).join('') : '<div class="empty small">Noch keine Termine. Tippe oben auf +.</div>'}
      ${huHint ? `<div class="list-item" data-hu="${huHint}"><div class="badge line" style="background:var(--accent-2)">${icon.plus}</div>
        <div class="grow"><div class="title">HU/TÜV-Termin anlegen</div><div class="meta">Vorschlag aus der Erstzulassung: ${fmt.date(huHint)}</div></div></div>` : ''}
    </div>

    <div class="section-title">Fahrzeugdaten</div><div class="section-sub">&nbsp;</div>
    <div class="card list" data-vehicle>
      <div class="list-item"><div class="grow">Modell</div><div class="right bold">${esc(state.car.name)}</div></div>
      <div class="list-item"><div class="grow">Kennzeichen</div><div class="right bold">${esc(v.plate) || '–'}</div></div>
      <div class="list-item"><div class="grow">Erstzulassung</div><div class="right bold">${v.firstRegistration ? fmt.date(v.firstRegistration) : '–'}</div></div>
      <div class="list-item"><div class="grow">Kilometerstand</div><div class="right bold">${v.mileage ? fmt.num(v.mileage) + ' km' : '–'}
        ${v.mileageDate ? `<div class="meta">Stand ${fmt.date(v.mileageDate)}</div>` : ''}</div></div>
    </div>

    <div class="section-title">Kosten rund ums Auto</div><div class="section-sub">Laden laut Historie, Rest aus Dokumenten mit Betrag</div>
    <div class="card list">
      <div class="list-item" style="cursor:default"><div class="grow">Laden</div><div class="right num">${fmt.euro(chargeCost)}</div></div>
      ${Object.entries(byCat).map(([c, a]) => `<div class="list-item" style="cursor:default"><div class="grow">${esc(c)}</div><div class="right num">${fmt.euro(a)}</div></div>`).join('')}
      <div class="list-item" style="cursor:default"><div class="grow bold">Gesamt</div><div class="right bold num">${fmt.euro(total)}</div></div>
    </div>

    <div class="section-title">Dokumente</div><div class="section-sub">Kaufvertrag, Rechnungen, Versicherung … (nur auf diesem Gerät gespeichert)</div>
    <div class="card list">
      ${docs.length ? docs.map(docRow).join('') : '<div class="empty small">Noch keine Dokumente. Tippe oben auf +.</div>'}
    </div>

    ${done.length ? `<div class="section-title">Erledigte Termine</div><div class="section-sub">&nbsp;</div>
      <div class="card list">${done.map(apptRow).join('')}</div>` : ''}

    <div class="hint">💾 Dokumente und Foto liegen nur auf diesem Gerät. Denk an die Sicherung (Laden → Zahnrad → Sichern).</div>`;

  root.querySelector('[data-photo]').addEventListener('change', onPhoto);
  root.querySelector('[data-vehicle]').addEventListener('click', openVehicleForm);
  root.querySelectorAll('[data-appt]').forEach((el) => el.addEventListener('click', () =>
    openApptForm(state.appointments.find((a) => a.id === el.dataset.appt))));
  root.querySelectorAll('[data-doc]').forEach((el) => el.addEventListener('click', () =>
    openDocViewer(state.documents.find((d) => d.id === el.dataset.doc))));
  root.querySelector('[data-hu]')?.addEventListener('click', (e) =>
    openApptForm({ title: 'Hauptuntersuchung (HU/TÜV)', type: 'HU/TÜV', due: e.currentTarget.dataset.hu }));
}

const carSvg = '<svg viewBox="0 0 24 24"><path d="M5 17h14M3 13l2-5a2 2 0 0 1 2-1h10a2 2 0 0 1 2 1l2 5v4H3z"/><circle cx="7.5" cy="17" r="1.5"/><circle cx="16.5" cy="17" r="1.5"/></svg>';
const docIcon = '<svg viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/></svg>';
const calIcon = '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>';

function apptRow(a) {
  const d = daysUntil(a.due);
  const l = a.done ? { text: 'erledigt', color: 'var(--cheap)' } : dueLabel(d);
  return `<div class="list-item" data-appt="${esc(a.id)}">
    <div class="badge line" style="background:${l.color}">${calIcon}</div>
    <div class="grow"><div class="title">${esc(a.title)}</div><div class="meta">${esc(a.type)} · ${fmt.date(a.due)}</div></div>
    <div class="right small bold" style="color:${l.color}">${l.text}</div></div>`;
}

function docRow(d) {
  return `<div class="list-item" data-doc="${esc(d.id)}">
    <div class="badge line" style="background:var(--accent-2)">${docIcon}</div>
    <div class="grow"><div class="title">${esc(d.title)}</div>
      <div class="meta">${esc(d.category)}${d.date ? ' · ' + fmt.date(d.date) : ''} · ${(d.size / 1024 / 1024).toFixed(1).replace('.', ',')} MB</div></div>
    <div class="right">${d.amount ? `<div class="bold num">${fmt.euro(d.amount)}</div>` : ''}</div></div>`;
}

async function onPhoto(e) {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const small = await shrinkImage(file);
    await putFile('carPhoto', small);
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    photoUrl = null;
    state.hasCarPhoto = true; save();
    toast('Foto gespeichert'); draw();
  } catch { toast('Foto konnte nicht gelesen werden'); }
}

function openAddMenu() {
  const sheet = openSheet('Hinzufügen', `
    <div class="card list">
      <div class="list-item" data-a="doc"><div class="badge line" style="background:var(--accent-2)">${docIcon}</div><div class="grow"><div class="title">Dokument</div><div class="meta">PDF oder Foto, z. B. Rechnung oder Kaufvertrag</div></div></div>
      <div class="list-item" data-a="appt"><div class="badge line" style="background:var(--medium)">${calIcon}</div><div class="grow"><div class="title">Termin</div><div class="meta">Inspektion, HU/TÜV, Reifenwechsel …</div></div></div>
    </div>`);
  sheet.querySelector('[data-a="doc"]').onclick = () => openDocForm();
  sheet.querySelector('[data-a="appt"]').onclick = () => openApptForm();
}

// ---------- Fahrzeugdaten ----------
function openVehicleForm() {
  const v = state.vehicle;
  const sheet = openSheet('Fahrzeugdaten', `
    <form class="card" id="vform" onsubmit="return false">
      <div class="field"><label>Modell</label><input name="name" value="${esc(state.car.name)}"></div>
      <div class="field"><label>Kennzeichen</label><input name="plate" value="${esc(v.plate)}" placeholder="MZ-AB 123E" autocapitalize="characters"></div>
      <div class="field"><label>Erstzulassung</label><input type="date" name="firstRegistration" value="${esc(v.firstRegistration)}"></div>
      <div class="field"><label>Kilometerstand</label><input name="mileage" data-num inputmode="numeric" value="${v.mileage || ''}" placeholder="km"></div>
    </form>
    <div class="hint">Akku, Ladeleistung und Verbrauch änderst du unter Laden → Zahnrad.</div>`, {
    action: { label: 'Sichern', onClick: () => {
      const f = readForm(sheet.querySelector('#vform'));
      if (f.mileage !== v.mileage) v.mileageDate = new Date().toISOString().slice(0, 10);
      Object.assign(v, { plate: f.plate.trim().toUpperCase(), firstRegistration: f.firstRegistration, mileage: f.mileage });
      state.car.name = f.name.trim() || state.car.name;
      save(); closeSheet(); draw();
    } },
  });
}

// ---------- Termine ----------
function openApptForm(a = {}) {
  const editing = !!a.id;
  const sheet = openSheet(editing ? 'Termin' : 'Neuer Termin', `
    <form class="card" id="aform" onsubmit="return false">
      <div class="field"><label>Art</label><select name="type">${APPT_TYPES.map((t) => `<option ${t === a.type ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
      <div class="field"><label>Titel</label><input name="title" value="${esc(a.title || '')}" placeholder="z. B. Inspektion beim Autohaus"></div>
      <div class="field"><label>Fällig am</label><input type="date" name="due" value="${esc(a.due || '')}"></div>
      <div class="field"><label>Erledigt</label><label class="switch"><input type="checkbox" name="done" ${a.done ? 'checked' : ''}><span></span></label></div>
      <div class="field stack"><label>Notiz</label><input name="note" value="${esc(a.note || '')}" placeholder="optional, z. B. Werkstatt, km-Stand"></div>
    </form>
    <button class="btn secondary block" data-ics>📅 In den iPhone-Kalender eintragen</button>
    <div class="hint">Der Kalender erinnert dich dann zusätzlich eine Woche und einen Tag vorher.</div>
    ${editing ? '<button class="btn danger block" data-del>Termin löschen</button>' : ''}`, {
    action: { label: 'Sichern', onClick: () => {
      const f = readForm(sheet.querySelector('#aform'));
      if (!f.due) return toast('Bitte ein Datum angeben');
      upsertItem('appointments', { ...a, ...f, title: f.title.trim() || f.type });
      closeSheet(); toast('Gespeichert'); draw();
    } },
  });
  const form = sheet.querySelector('#aform');
  form.type.addEventListener('change', () => { if (!form.title.value.trim()) form.title.placeholder = form.type.value; });
  sheet.querySelector('[data-ics]').addEventListener('click', () => {
    const f = readForm(form);
    if (!f.due) return toast('Bitte zuerst ein Datum angeben');
    const day = f.due.replace(/-/g, '');
    const ics = [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//e-Mobility//DE', 'BEGIN:VEVENT',
      `UID:${a.id || newId()}@e-mobility`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`,
      `DTSTART;VALUE=DATE:${day}`, `SUMMARY:${(f.title.trim() || f.type).replace(/[,;]/g, ' ')} (${state.car.name})`,
      `DESCRIPTION:${(f.note || '').replace(/[,;\n]/g, ' ')}`,
      'BEGIN:VALARM', 'TRIGGER:-P7D', 'ACTION:DISPLAY', 'DESCRIPTION:Erinnerung', 'END:VALARM',
      'BEGIN:VALARM', 'TRIGGER:-P1D', 'ACTION:DISPLAY', 'DESCRIPTION:Erinnerung', 'END:VALARM',
      'END:VEVENT', 'END:VCALENDAR',
    ].join('\r\n');
    shareOrDownload(new Blob([ics], { type: 'text/calendar' }), 'termin.ics');
  });
  sheet.querySelector('[data-del]')?.addEventListener('click', () => {
    if (confirm('Termin löschen?')) { removeItem('appointments', a.id); closeSheet(); draw(); }
  });
}

// ---------- Dokumente ----------
function openDocForm(d = null) {
  const v = d || { title: '', category: 'Rechnung', date: new Date().toISOString().slice(0, 10), amount: 0 };
  let picked = null;
  const sheet = openSheet(d ? 'Dokument bearbeiten' : 'Neues Dokument', `
    ${d ? '' : `<label class="btn secondary block" style="margin-bottom:12px">📎 Datei oder Foto wählen
      <input type="file" accept="application/pdf,image/*" data-file hidden></label>
      <div class="hint" id="picked">Noch keine Datei gewählt.</div>`}
    <form class="card" id="dform" onsubmit="return false">
      <div class="field"><label>Titel</label><input name="title" value="${esc(v.title)}" placeholder="z. B. Kaufvertrag Cupra Born"></div>
      <div class="field"><label>Kategorie</label><select name="category">${DOC_CATEGORIES.map((c) => `<option ${c === v.category ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
      <div class="field"><label>Datum</label><input type="date" name="date" value="${esc(v.date || '')}"></div>
      <div class="field"><label>Betrag (€)</label><input name="amount" data-num inputmode="decimal" value="${v.amount ? fmt.input(v.amount, 2) : ''}" placeholder="optional"></div>
    </form>`, {
    action: { label: 'Sichern', onClick: async () => {
      const f = readForm(sheet.querySelector('#dform'));
      if (!d && !picked) return toast('Bitte eine Datei wählen');
      if (d) {
        upsertItem('documents', { ...d, title: f.title.trim() || d.title, category: f.category, date: f.date, amount: f.amount });
      } else {
        const id = newId();
        try { await putFile(id, picked); } catch { return toast('Speichern fehlgeschlagen (Speicher voll?)'); }
        state.documents.push({ id, title: f.title.trim() || picked.name, category: f.category, date: f.date, amount: f.amount,
          fileName: picked.name, mime: picked.type, size: picked.size });
        save();
      }
      closeSheet(); toast('Gespeichert'); draw();
    } },
  });
  sheet.querySelector('[data-file]')?.addEventListener('change', (e) => {
    picked = e.target.files[0] || null;
    if (!picked) return;
    sheet.querySelector('#picked').textContent = `✓ ${picked.name} (${(picked.size / 1024 / 1024).toFixed(1).replace('.', ',')} MB)`;
    const t = sheet.querySelector('[name="title"]');
    if (!t.value) t.value = picked.name.replace(/\.[^.]+$/, '');
  });
}

async function openDocViewer(d) {
  const blob = await getFile(d.id);
  const url = blob ? URL.createObjectURL(blob) : null;
  const isImg = (d.mime || '').startsWith('image/');
  const sheet = openSheet(d.title, `
    <div class="card">
      <div class="small muted">${esc(d.category)}${d.date ? ' · ' + fmt.date(d.date) : ''}${d.amount ? ' · ' + fmt.euro(d.amount) : ''}</div>
      ${!url ? '<div class="empty small">Datei nicht gefunden.</div>'
        : isImg ? `<img src="${url}" alt="" style="width:100%;border-radius:12px;margin-top:10px">`
        : `<iframe src="${url}" title="${esc(d.title)}" style="width:100%;height:55vh;border:0;border-radius:12px;margin-top:10px;background:#fff"></iframe>`}
    </div>
    <div class="grid2">
      <button class="btn" data-share>Öffnen / Teilen</button>
      <button class="btn secondary" data-edit>Bearbeiten</button>
    </div>
    <div style="height:10px"></div>
    <button class="btn danger block" data-del>Dokument löschen</button>`, {
    onClose: () => url && URL.revokeObjectURL(url),
  });
  sheet.querySelector('[data-share]').onclick = () => blob && shareOrDownload(blob, d.fileName || d.title);
  sheet.querySelector('[data-edit]').onclick = () => openDocForm(d);
  sheet.querySelector('[data-del]').onclick = async () => {
    if (!confirm(`„${d.title}“ löschen?`)) return;
    await deleteFile(d.id); removeItem('documents', d.id); closeSheet(); draw();
  };
}
