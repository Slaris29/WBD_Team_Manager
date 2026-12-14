// 공용 UI 조각
import { html, useState } from '../vendor/htm-preact.mjs';
import { POSITIONS, POS_KR } from './store.js';

export const POS_COLOR = { P: '#ef4444', C: '#f59e0b', '1B': '#84cc16', '2B': '#22c55e', '3B': '#14b8a6', SS: '#06b6d4', LF: '#3b82f6', CF: '#6366f1', RF: '#8b5cf6', DH: '#ec4899', IF: '#10b981', OF: '#6366f1', ALL: '#94a3b8' };
const PHOTO = 'https://images.vrcbaseball.com/pfp/{index}.png';

export function Photo({ p, size = 36 }) {
  const [bad, setBad] = useState(false);
  const st = `width:${size}px;height:${size}px`;
  if (!p?.index || bad) return html`<div class="photo ph" style=${st}>${(p?.name || '?').slice(0, 1)}</div>`;
  return html`<img class="photo" style=${st} src=${PHOTO.replace('{index}', p.index)} onError=${() => setBad(true)} loading="lazy" alt="" />`;
}

export function Pos({ p, dim }) {
  const c = POS_COLOR[p] || '#64748b';
  return html`<span class=${'chip' + (dim ? ' dim' : '')} style=${`background:${c}22;color:${c};border-color:${c}55`}>${p}</span>`;
}

export function Grade({ v, label }) {
  if (v == null) return null;
  const cls = v >= 70 ? 'g-hi' : v >= 55 ? 'g-up' : v >= 45 ? 'g-mid' : 'g-lo';
  return html`<span class=${'grade ' + cls} title=${label || ''}>${label ? label + ' ' : ''}${v}</span>`;
}

export function Stars({ value, onChange }) {
  return html`<span class="stars">${[1, 2, 3, 4, 5].map(i => html`<button class=${i <= value ? 'on' : ''} onClick=${(e) => { e.stopPropagation(); onChange && onChange(i === value ? 0 : i); }}>★</button>`)}</span>`;
}

export function Modal({ title, onClose, children, wide }) {
  return html`<div class="modal-bg" onClick=${onClose}>
    <div class=${'modal' + (wide ? ' wide' : '')} onClick=${e => e.stopPropagation()}>
      <div class="modal-h"><b>${title}</b><button class="x" onClick=${onClose}>✕</button></div>
      <div class="modal-b">${children}</div>
    </div></div>`;
}

export function Empty({ children }) { return html`<div class="empty">${children}</div>`; }

export function Card({ title, right, children, cls }) {
  return html`<section class=${'card ' + (cls || '')}>
    ${(title || right) && html`<div class="card-h"><div class="card-t">${title}</div><div>${right}</div></div>`}
    ${children}
  </section>`;
}

// 선수 고르기 (터치 친화: 드롭다운 대신 목록을 눌러 고름)
export function PlayerSelect({ players, value, onChange, placeholder = '— 선택 —', filterPos }) {
  const sorted = [...players].sort((a, b) => {
    const fa = filterPos && a.pos?.includes(filterPos) ? 0 : 1, fb = filterPos && b.pos?.includes(filterPos) ? 0 : 1;
    return fa - fb || a.name.localeCompare(b.name);
  });
  return html`<select class="input" value=${value || ''} onChange=${e => onChange(e.target.value)}>
    <option value="">${placeholder}</option>
    ${sorted.map(p => html`<option value=${p.id}>${p.name}${p.pos?.length ? ' · ' + p.pos.join('/') : ''}</option>`)}
  </select>`;
}

export function PosToggle({ value, onChange }) {
  const toggle = (x) => onChange(value.includes(x) ? value.filter(v => v !== x) : [...value, x]);
  return html`<div class="row wrap gap4">${[...POSITIONS, 'IF', 'OF'].map(x => html`
    <button class=${'chip btn-chip' + (value.includes(x) ? '' : ' dim')} style=${`color:${POS_COLOR[x]};border-color:${POS_COLOR[x]}55;background:${POS_COLOR[x]}18`} onClick=${() => toggle(x)} title=${POS_KR[x] || x}>${x}</button>`)}
    </div>`;
}

export function Tabs({ tabs, value, onChange }) {
  return html`<div class="subtabs">${tabs.map(([k, label]) => html`<button class=${value === k ? 'on' : ''} onClick=${() => onChange(k)}>${label}</button>`)}</div>`;
}

export function FileButton({ label, accept = '.json,application/json', onFile, cls = 'btn' }) {
  return html`<label class=${cls}>${label}<input type="file" accept=${accept} style="display:none" onChange=${e => { const f = e.target.files[0]; e.target.value = ''; if (f) onFile(f); }} /></label>`;
}

export const fmt3 = (v) => (v == null || Number.isNaN(v) ? '-' : (v >= 1 ? v.toFixed(3) : v.toFixed(3).replace(/^0/, '')));
export const fmt1 = (v) => (v == null || Number.isNaN(v) ? '-' : Number(v).toFixed(1));

export const go = (page, arg) => { location.hash = '#/' + page + (arg ? '/' + encodeURIComponent(arg) : ''); };
