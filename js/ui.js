// Kleine UI-Helfer: Formatierung, Icons, Bottom-Sheet, Toast.
import { PRICE_LEVELS } from './config.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const nf = (min, max) => new Intl.NumberFormat('de-DE', { minimumFractionDigits: min, maximumFractionDigits: max });
const cur = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });
export const fmt = {
  euro: (v) => cur.format(v || 0),
  perKWh: (v) => nf(2, 2).format(v) + ' €/kWh',
  km: (v) => nf(1, 1).format(v) + ' km',
  kWh: (v) => nf(0, 1).format(v) + ' kWh',
  num: (v, d = 0) => nf(0, d).format(v),
  input: (v, d = 2) => new Intl.NumberFormat('de-DE', { maximumFractionDigits: d, useGrouping: false }).format(v || 0),
  min: (m) => (m == null ? '–' : m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`),
  date: (iso) => new Date(iso).toLocaleDateString('de-DE', { day: '2-digit', month: 'short', year: 'numeric' }),
  dateTime: (iso) => new Date(iso).toLocaleString('de-DE', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }),
  day: (d) => new Date(d + 'T00:00:00').toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' }),
  month: (d) => d.toLocaleDateString('de-DE', { month: 'short', year: '2-digit' }),
};

export function priceColor(price) {
  if (price == null) return 'var(--none)';
  if (price < PRICE_LEVELS.cheap) return 'var(--cheap)';
  if (price < PRICE_LEVELS.medium) return 'var(--medium)';
  return 'var(--expensive)';
}

export const icon = {
  bolt: '<svg viewBox="0 0 24 24"><path d="M13 2 4 14h7l-1 8 9-12h-7z"/></svg>',
  plug: '<svg viewBox="0 0 24 24"><path d="M9 2v5H7v5a5 5 0 0 0 4 4.9V22h2v-5.1A5 5 0 0 0 17 12V7h-2V2h-2v5h-2V2z"/></svg>',
  gear: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  refresh: '<svg viewBox="0 0 24 24"><path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/></svg>',
  locate: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/><circle cx="12" cy="12" r="7"/></svg>',
};

export function badge(price, isDC) {
  return `<div class="badge" style="background:${priceColor(price)}">${isDC ? icon.bolt : icon.plug}</div>`;
}

export function banner(text, kind = 'info') {
  return `<div class="banner ${kind}">${text}</div>`;
}

export function setTopbar(title, actions = []) {
  document.getElementById('title').textContent = title;
  const box = document.getElementById('topbar-actions');
  box.innerHTML = actions.map((a, i) => `<button class="icon-btn" data-i="${i}" aria-label="${esc(a.label)}">${a.icon}</button>`).join('');
  box.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => actions[b.dataset.i].onClick()));
}

// ---------- Bottom-Sheet ----------
const sheetEl = () => document.getElementById('sheet');
const backdrop = () => document.getElementById('sheet-backdrop');
let onCloseCb = null;

export function openSheet(title, html, { action, onClose } = {}) {
  const s = sheetEl();
  s.innerHTML = `<div class="grabber"></div>
    <div class="sheet-head">
      <button class="link-btn" data-close>Schließen</button>
      <h3>${esc(title)}</h3>
      ${action ? `<button class="link-btn" data-action>${esc(action.label)}</button>` : '<span style="width:70px"></span>'}
    </div>
    <div class="sheet-body">${html}</div>`;
  s.hidden = false; backdrop().hidden = false;
  document.body.style.overflow = 'hidden';
  onCloseCb = onClose || null;
  s.querySelector('[data-close]').onclick = closeSheet;
  backdrop().onclick = closeSheet;
  if (action) s.querySelector('[data-action]').onclick = () => action.onClick(s);
  return s;
}

export function closeSheet() {
  sheetEl().hidden = true; backdrop().hidden = true;
  sheetEl().innerHTML = '';
  document.body.style.overflow = '';
  const cb = onCloseCb; onCloseCb = null;
  if (cb) cb();
}

let toastTimer;
export function toast(text) {
  const t = document.getElementById('toast');
  t.textContent = text; t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 2200);
}

/** Segment-Steuerung: options = [[value,label],...] */
export function segmented(name, options, current) {
  return `<div class="segmented" data-seg="${name}">${options.map(([v, l]) =>
    `<button type="button" data-v="${esc(v)}" class="${String(v) === String(current) ? 'on' : ''}">${esc(l)}</button>`).join('')}</div>`;
}
export function bindSegmented(root, name, onPick) {
  root.querySelectorAll(`[data-seg="${name}"] button`).forEach((b) => b.addEventListener('click', () => onPick(b.dataset.v)));
}

/** Route in Apple Karten (iPhone) bzw. Google Maps öffnen */
export function routeUrl(st) {
  const isApple = /iPhone|iPad|Macintosh/.test(navigator.userAgent);
  return isApple
    ? `https://maps.apple.com/?daddr=${st.lat},${st.lon}&dirflg=d`
    : `https://www.google.com/maps/dir/?api=1&destination=${st.lat},${st.lon}`;
}

/** Formularwerte lesen (Zahlen mit Komma erlaubt) */
export function readForm(root) {
  const out = {};
  root.querySelectorAll('[name]').forEach((el) => {
    if (el.type === 'checkbox') out[el.name] = el.checked;
    else if (el.dataset.num !== undefined) {
      let v = String(el.value).trim();
      if (v.includes(',')) v = v.replace(/\./g, '').replace(',', '.'); // deutsches Format "1.234,5"
      out[el.name] = parseFloat(v) || 0;
    }
    else out[el.name] = el.value;
  });
  return out;
}
