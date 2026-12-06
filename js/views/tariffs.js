// Reiter "Tarife": Anbieter und Ladekarten pflegen
import { state, upsertTariff, deleteTariff, save } from '../store.js';
import { esc, fmt, icon, setTopbar, openSheet, closeSheet, readForm, toast, banner } from '../ui.js';

let root;

export function mount(el) {
  root = el;
  setTopbar('Tarife', [{ label: 'Tarif hinzufügen', icon: icon.plus, onClick: () => openTariffForm() }]);
  draw();
}
export function unmount() { root = null; }

function group(title, list) {
  if (!list.length) return '';
  return `<div class="section-title">${title}</div><div class="section-sub">&nbsp;</div>
  <div class="card list">${list.map((t) => `
    <div class="list-item" data-id="${esc(t.id)}">
      <span class="stripe" style="background:${esc(t.color)}"></span>
      <div class="grow">
        <div class="title">${esc(t.name)}</div>
        <div class="meta num">AC ${fmt.perKWh(t.ac)} · DC ${fmt.perKWh(t.dc)}${t.monthlyFee ? ` · ${fmt.euro(t.monthlyFee)}/Monat` : ''}</div>
        <div class="meta">${t.operators?.length ? 'gilt bei: ' + esc(t.operators.join(', ')) : 'gilt überall'} · Stand ${fmt.date(t.updatedAt)}</div>
      </div>
      <label class="switch" data-noopen><input type="checkbox" data-toggle="${esc(t.id)}" ${t.active ? 'checked' : ''}><span></span></label>
    </div>`).join('')}</div>`;
}

function draw() {
  if (!root) return;
  root.innerHTML = `
    ${banner('💡 Aktualisiere hier die Preise deiner Anbieter, z. B. aus deren App. Jede Änderung fließt in die Empfehlung und den Preisverlauf ein. Der Schalter legt fest, ob ein Tarif bei der Empfehlung berücksichtigt wird.', 'info')}
    ${group('Meine Ladekarten & Apps', state.tariffs.filter((t) => t.kind === 'contract'))}
    ${group('Ad-hoc (ohne Vertrag)', state.tariffs.filter((t) => t.kind !== 'contract'))}`;
  root.querySelectorAll('[data-toggle]').forEach((cb) => cb.addEventListener('change', () => {
    const t = state.tariffs.find((x) => x.id === cb.dataset.toggle);
    t.active = cb.checked; save();
  }));
  root.querySelectorAll('.list-item').forEach((el) => el.addEventListener('click', (e) => {
    if (e.target.closest('[data-noopen]')) return;
    openTariffForm(state.tariffs.find((t) => t.id === el.dataset.id));
  }));
}

export function openTariffForm(t = null) {
  const v = t || { name: '', provider: '', kind: 'contract', operators: [], ac: 0.59, dc: 0.69, monthlyFee: 0, active: true, color: '#00c2a8', note: '' };
  const html = `
    <form class="card" id="tform" onsubmit="return false">
      <div class="field"><label>Name</label><input name="name" value="${esc(v.name)}" placeholder="z. B. Electra App"></div>
      <div class="field"><label>Anbieter</label><input name="provider" value="${esc(v.provider)}"></div>
      <div class="field"><label>Art</label><select name="kind">
        <option value="contract" ${v.kind === 'contract' ? 'selected' : ''}>Ladekarte / App</option>
        <option value="adhoc" ${v.kind !== 'contract' ? 'selected' : ''}>Ad-hoc (ohne Vertrag)</option></select></div>
      <div class="field"><label>Berücksichtigen</label><label class="switch"><input type="checkbox" name="active" ${v.active ? 'checked' : ''}><span></span></label></div>
      <div class="field"><label>Farbe im Diagramm</label><input type="color" name="color" value="${esc(v.color)}"></div>
    </form>
    <div class="hint">Preise</div>
    <form class="card" id="pform" onsubmit="return false">
      <div class="field"><label>AC-Preis (€/kWh)</label><input name="ac" data-num inputmode="decimal" value="${fmt.input(v.ac, 3)}"></div>
      <div class="field"><label>DC-Preis (€/kWh)</label><input name="dc" data-num inputmode="decimal" value="${fmt.input(v.dc, 3)}"></div>
      <div class="field"><label>Grundgebühr (€/Monat)</label><input name="monthlyFee" data-num inputmode="decimal" value="${fmt.input(v.monthlyFee, 2)}"></div>
    </form>
    <div class="hint">Gilt bei Betreibern: kommagetrennte Namen, z. B. „EnBW, Electra“. Leer lassen, wenn der Tarif an allen Säulen gilt.</div>
    <form class="card" id="oform" onsubmit="return false">
      <div class="field stack"><input name="operators" value="${esc((v.operators || []).join(', '))}" placeholder="leer = überall"></div>
      <div class="field stack"><label class="small muted">Notiz</label><input name="note" value="${esc(v.note || '')}"></div>
    </form>
    ${t ? '<button class="btn danger block" data-del>Tarif löschen</button>' : ''}`;

  const sheet = openSheet(t ? 'Tarif bearbeiten' : 'Neuer Tarif', html, {
    action: { label: 'Sichern', onClick: () => {
      const f = { ...readForm(sheet.querySelector('#tform')), ...readForm(sheet.querySelector('#pform')), ...readForm(sheet.querySelector('#oform')) };
      if (!f.name.trim()) return toast('Bitte einen Namen angeben');
      const priceChanged = !t || t.ac !== f.ac || t.dc !== f.dc;
      upsertTariff({
        ...(t || {}), name: f.name.trim(), provider: f.provider.trim(), kind: f.kind, active: f.active, color: f.color,
        ac: f.ac, dc: f.dc, monthlyFee: f.monthlyFee,
        operators: f.operators.split(',').map((x) => x.trim()).filter(Boolean),
        note: priceChanged && /^Beispielwert/.test(f.note) ? '' : f.note,
      });
      closeSheet(); toast('Gespeichert'); draw();
    } },
  });
  sheet.querySelector('[data-del]')?.addEventListener('click', () => {
    if (confirm(`Tarif „${t.name}“ löschen?`)) { deleteTariff(t.id); closeSheet(); draw(); }
  });
}
