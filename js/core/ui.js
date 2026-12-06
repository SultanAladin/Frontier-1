// Reusable widget factories (toolkit). Each maps to a widget class in the C++ UI layer.
import { h, el, esc, clamp } from './util.js';
import { icon } from './icons.js';
import { Sound } from './sound.js';

export function Switch(on, onChange) {
  const s = h('div.switch', { role: 'switch' });
  const set = (v, fire) => { on = !!v; s.classList.toggle('on', on); if (fire) onChange && onChange(on); };
  s.addEventListener('click', (e) => { e.stopPropagation(); Sound.tick(); set(!on, true); });
  set(on);
  s.set = (v) => set(v, false);
  return s;
}

export function Slider({ min = 0, max = 100, step = 1, value = 50, onInput, onChange }) {
  const s = h('input.slider', { type: 'range', min, max, step, value });
  const paint = () => s.style.setProperty('--p', ((s.value - min) / (max - min)) * 100 + '%');
  s.addEventListener('input', () => { paint(); onInput && onInput(+s.value); });
  s.addEventListener('change', () => onChange && onChange(+s.value));
  s.addEventListener('pointerdown', (e) => e.stopPropagation());
  s.set = (v) => { s.value = v; paint(); };
  paint();
  return s;
}

/** Labelled slider row with live value readout. fmt(v) formats the value. */
export function SliderRow(label, opts, fmt = (v) => v) {
  const val = h('span.val', fmt(opts.value));
  const sl = Slider({ ...opts, onInput: (v) => { val.textContent = fmt(v); opts.onInput && opts.onInput(v); } });
  const row = h('div.slider-row', h('span.label', label), val, sl);
  row.set = (v) => { sl.set(v); val.textContent = fmt(v); };
  row.slider = sl;
  return row;
}

/** Segmented control. items: [{id,label,icon?}] */
export function Seg(items, value, onChange, cls = '') {
  const s = h('div.seg' + (cls ? '.' + cls : ''));
  const btns = items.map((it) => {
    const b = h('button', { html: (it.icon ? icon(it.icon) : '') + `<span>${esc(it.label)}</span>` });
    b.onclick = () => { Sound.tick(); set(it.id, true); };
    b.dataset.id = it.id; s.append(b); return b;
  });
  const set = (v, fire) => { value = v; btns.forEach((b) => b.classList.toggle('on', b.dataset.id === String(v))); if (fire) onChange && onChange(v); };
  set(value);
  s.set = (v) => set(v, false);
  return s;
}

export function Tabs(items, value, onChange) {
  const t = h('div.tabs');
  const btns = items.map((it) => { const b = h('button', it.label); b.dataset.id = it.id; b.onclick = () => { Sound.tick(); set(it.id, true); }; t.append(b); return b; });
  const set = (v, fire) => { btns.forEach((b) => b.classList.toggle('on', b.dataset.id === v)); if (fire) onChange && onChange(v); };
  set(value);
  t.set = (v) => set(v, false);
  return t;
}

export function Chips(items, value, onChange) {
  const c = h('div.chips');
  const btns = items.map((it) => { const b = h('button.chip', { html: (it.icon ? icon(it.icon) : '') + esc(it.label) }); b.dataset.id = it.id; b.onclick = () => { Sound.tick(); set(it.id, true); }; c.append(b); return b; });
  const set = (v, fire) => { btns.forEach((b) => b.classList.toggle('on', b.dataset.id === v)); if (fire) onChange && onChange(v); };
  set(value);
  c.set = (v) => set(v, false);
  return c;
}

export function ListItem({ icon: ic, title, sub, right, onClick, chevron = !!onClick, iconColor }) {
  const li = h('div.list-item');
  if (ic) { const i = h('div.li-icon', { html: ic.startsWith('<') ? ic : icon(ic) }); if (iconColor) i.style.color = iconColor; li.append(i); }
  const tx = h('div.li-text', h('div.li-title', title));
  if (sub != null) tx.append(h('div.li-sub', sub));
  li.append(tx);
  if (right) li.append(right instanceof Node ? right : h('div.dim', right));
  if (chevron) li.append(el(icon('right', 'chev')));
  if (onClick) li.addEventListener('click', () => { Sound.tick(); onClick(li); });
  else if (right && right.classList?.contains('switch')) li.addEventListener('click', () => right.click());
  return li;
}

/* ---------------- overlays: toast, dialog, sheet, context menu ---------------- */
const layer = () => document.getElementById('overlay-layer');

export function toast(text, ms = 2400) {
  const t = h('div.toast', text);
  const L = document.getElementById('toast-layer');
  L.append(t);
  requestAnimationFrame(() => t.classList.add('in'));
  setTimeout(() => { t.classList.remove('in'); setTimeout(() => t.remove(), 400); }, ms);
}

/** Modal dialog. Resolves with the id of the pressed button (or null when dismissed). */
export function dialog({ title, body, buttons = [{ id: 'ok', label: 'OK', primary: true }], dismissable = true, wide = false, icon: ic }) {
  return new Promise((resolve) => {
    const scrim = h('div.scrim');
    const box = h('div.dialog' + (wide ? '.wide' : ''));
    if (ic) box.append(h('div.dialog-icon', { html: icon(ic) }));
    if (title) box.append(h('div.h2', title));
    if (body) box.append(typeof body === 'string' ? h('div.dialog-body', { html: body }) : h('div.dialog-body', body));
    const row = h('div.dialog-actions');
    const close = (id) => { scrim.classList.remove('in'); setTimeout(() => scrim.remove(), 250); resolve(id); };
    for (const b of buttons) {
      const btn = h('button.btn' + (b.primary ? '.primary' : '') + (b.danger ? '.danger' : ''), b.label);
      btn.onclick = () => { Sound.tick(); close(b.id); };
      row.append(btn);
    }
    box.append(row);
    scrim.append(box);
    scrim.addEventListener('pointerdown', (e) => { if (e.target === scrim && dismissable) close(null); });
    scrim._close = close;
    layer().append(scrim);
    requestAnimationFrame(() => scrim.classList.add('in'));
  });
}

export function prompt({ title, placeholder = '', value = '', ok = 'Save', multiline = false }) {
  const input = multiline ? h('textarea.area', { placeholder }) : h('input', { placeholder, value });
  if (multiline) input.value = value;
  const body = multiline ? input : h('div.field', input);
  setTimeout(() => input.focus(), 80);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !multiline) { e.preventDefault(); input.closest('.dialog').querySelector('.btn.primary').click(); } e.stopPropagation(); });
  return dialog({ title, body, buttons: [{ id: 'cancel', label: 'Cancel' }, { id: 'ok', label: ok, primary: true }] }).then((r) => (r === 'ok' ? input.value : null));
}

/** Context menu anchored at a device-space point. items: [{label, icon, danger, action}] */
export function contextMenu(x, y, items) {
  const scrim = h('div.scrim.clear');
  const m = h('div.ctxmenu');
  for (const it of items) {
    if (it === '-') { m.append(h('div.divider')); continue; }
    const b = h('button.ctx-item' + (it.danger ? '.danger' : ''), { html: (it.icon ? icon(it.icon) : '') + `<span>${esc(it.label)}</span>` });
    b.onclick = () => { Sound.tick(); scrim.remove(); it.action && it.action(); };
    m.append(b);
  }
  scrim.append(m);
  scrim.addEventListener('pointerdown', (e) => { if (e.target === scrim) scrim.remove(); });
  layer().append(scrim);
  const W = 1920, H = 1080, mw = 340, mh = items.length * 70 + 20;
  m.style.left = clamp(x, 20, W - mw - 20) + 'px';
  m.style.top = clamp(y, 70, H - mh - 110) + 'px';
  return scrim;
}

/** Bottom sheet with arbitrary content. Returns {close}. */
export function sheet(content, { title, onClose } = {}) {
  const scrim = h('div.scrim');
  const s = h('div.sheet');
  s.append(h('div.sheet-grab'));
  if (title) s.append(h('div.h2.sheet-title', title));
  s.append(content);
  scrim.append(s);
  const close = () => { scrim.classList.remove('in'); setTimeout(() => scrim.remove(), 300); onClose && onClose(); };
  scrim.addEventListener('pointerdown', (e) => { if (e.target === scrim) close(); });
  layer().append(scrim);
  requestAnimationFrame(() => scrim.classList.add('in'));
  return { close, el: s };
}

/** True if a modal overlay is open (used by the Back key to close it first). */
export function closeTopOverlay() {
  const L = layer();
  const top = L.lastElementChild;
  if (!top) return false;
  if (top._close) top._close(null); else { top.classList.remove('in'); setTimeout(() => top.remove(), 250); }
  return true;
}

export function avatarColor(name) {
  const cols = ['#ff6a1a', '#2ec4ff', '#8b5cf6', '#35d07f', '#ff3d6e', '#ffb020', '#14b8a6', '#6366f1'];
  let n = 0; for (const c of name) n += c.charCodeAt(0);
  return cols[n % cols.length];
}
export function avatar(name, size = 56) {
  const a = h('div.avatar', name.split(/\s|_/).map((w) => w[0]).join('').slice(0, 2).toUpperCase());
  a.style.background = `linear-gradient(135deg, ${avatarColor(name)}, #1a1d24 140%)`;
  a.style.width = a.style.height = size + 'px';
  a.style.fontSize = size * 0.36 + 'px';
  return a;
}
