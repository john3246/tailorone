/* Core helpers: state, API client, formatting, icons, modal, toast */

export const S = { me: null, can: {}, cfg: null, alertCounts: { critical: 0, warning: 0, info: 0, total: 0 }, offline: false };

/* ---------- escaping + formatting ---------- */
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const money = n => 'TSh ' + Math.round(Number(n) || 0).toLocaleString('en-US');
export const moneyShort = n => { n = Number(n) || 0; const a = Math.abs(n); return 'TSh ' + (a >= 1e6 ? (n / 1e6).toFixed(a >= 1e7 ? 1 : 2).replace(/\.?0+$/, '') + 'M' : a >= 1e3 ? Math.round(n / 1e3) + 'K' : n); };
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const parse = iso => { const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
export const fmtDate = iso => iso ? (d => `${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}`)(parse(iso)) : '-';
export const fmtShort = iso => iso ? (d => `${d.getDate()} ${MON[d.getMonth()]}`)(parse(iso)) : '-';
export const fmtDay = iso => iso ? parse(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) : '-';
export const todayISO = () => { const t = new Date(); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; };
export const addDays = (iso, n) => { const d = parse(iso); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const timeAgo = iso => {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'just now'; if (s < 3600) return Math.floor(s / 60) + ' min ago'; if (s < 86400) return Math.floor(s / 3600) + ' h ago';
  const d = Math.floor(s / 86400); return d === 1 ? 'yesterday' : d + ' days ago';
};
export const fmtDateTime = iso => iso ? `${fmtShort(iso)}, ${new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` : '';
export const initials = n => String(n || '?').split(/\s+/).filter(w => !/^(dr\.?|st\.?)$/i.test(w)).slice(0, 2).map(w => w[0]).join('').toUpperCase();
export const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
export const debounce = (fn, ms = 250) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];

/* ---------- icons (24px outline) ---------- */
const P = {
  grid: 'M4 5a1 1 0 011-1h5a1 1 0 011 1v5a1 1 0 01-1 1H5a1 1 0 01-1-1V5zm9 0a1 1 0 011-1h5a1 1 0 011 1v5a1 1 0 01-1 1h-5a1 1 0 01-1-1V5zM4 14a1 1 0 011-1h5a1 1 0 011 1v5a1 1 0 01-1 1H5a1 1 0 01-1-1v-5zm9 0a1 1 0 011-1h5a1 1 0 011 1v5a1 1 0 01-1 1h-5a1 1 0 01-1-1v-5z',
  clipboard: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4',
  users: 'M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z',
  calendar: 'M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z',
  bell: 'M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9',
  cube: 'M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4',
  chart: 'M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z',
  cog: 'M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065zM15 12a3 3 0 11-6 0 3 3 0 016 0z',
  shield: 'M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z',
  plus: 'M12 4v16m8-8H4', search: 'M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z', check: 'M5 13l4 4L19 7', x: 'M6 18L18 6M6 6l12 12',
  clock: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z',
  warn: 'M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z',
  phone: 'M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z',
  chevR: 'M9 5l7 7-7 7', chevL: 'M15 19l-7-7 7-7', chevD: 'M19 9l-7 7-7-7', menu: 'M4 6h16M4 12h16M4 18h16',
  logout: 'M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1',
  print: 'M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z',
  download: 'M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4',
  chat: 'M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z',
  cash: 'M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z',
  user: 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z', code: 'M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4',
  refresh: 'M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15',
  scissors: 'M14.121 14.121L19 19m-7-7l7-7m-7 7l-2.879 2.879M12 12L9.121 9.121m0 5.758a3 3 0 10-4.243 4.243 3 3 0 004.243-4.243zm0-5.758a3 3 0 10-4.243-4.243 3 3 0 004.243 4.243z',
  board: 'M9 17V7m0 10a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2h2a2 2 0 012 2m0 10a2 2 0 002 2h2a2 2 0 002-2M9 7a2 2 0 012-2h2a2 2 0 012 2m0 10V7m0 10a2 2 0 002 2h2a2 2 0 002-2V7a2 2 0 00-2-2h-2a2 2 0 00-2 2',
  list: 'M4 6h16M4 10h16M4 14h16M4 18h16', pencil: 'M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z',
  info: 'M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z', history: 'M3 12a9 9 0 109-9 9 9 0 00-6.36 2.64L3 8m0-5v5h5m4-1v5l3 2',
};
export const icon = (n, cls = 'w-5 h-5') => `<svg class="${cls} shrink-0" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24" aria-hidden="true"><path d="${P[n] || ''}"/></svg>`;

/* ---------- permission check ---------- */
export const can = p => !!S.can[p];

/* ---------- API client ---------- */
let onUnauthorized = () => {};
export const setUnauthorizedHandler = fn => { onUnauthorized = fn; };
async function request(method, url, body) {
  let res;
  try {
    res = await fetch('/api' + url, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined, credentials: 'same-origin' });
  } catch (e) {
    setOffline(true); const err = new Error('Cannot reach the server. Check the connection; your screen will reconnect automatically.'); err.offline = true; throw err;
  }
  setOffline(false);
  const ct = res.headers.get('content-type') || '';
  const data = ct.includes('json') ? await res.json() : null;
  if (!res.ok) {
    if (res.status === 401 && url !== '/auth/login') onUnauthorized();
    const err = new Error((data && data.error) || `Request failed (${res.status})`); err.status = res.status; throw err;
  }
  return data;
}
export const api = { get: u => request('GET', u), post: (u, b) => request('POST', u, b || {}), patch: (u, b) => request('PATCH', u, b || {}), del: u => request('DELETE', u) };

let offlineTimer = null;
function setOffline(v) {
  if (S.offline === v) return; S.offline = v;
  const bar = document.getElementById('offline-bar'); if (bar) bar.classList.toggle('hidden', !v);
  clearInterval(offlineTimer);
  if (v) offlineTimer = setInterval(async () => { try { await fetch('/api/health'); setOffline(false); window.dispatchEvent(new Event('tp:reconnected')); } catch (_) {} }, 5000);
}

/* ---------- toast ---------- */
export function toast(msg, kind = 'ok') {
  const root = document.getElementById('toast-root'); const el = document.createElement('div');
  const tone = kind === 'err' ? 'bg-red-700' : kind === 'warn' ? 'bg-amber-700' : 'bg-slate-900';
  el.className = `pointer-events-auto ${tone} text-white text-sm rounded px-4 py-2.5 max-w-sm`; el.setAttribute('role', 'status'); el.textContent = msg;
  root.appendChild(el); setTimeout(() => el.remove(), kind === 'err' ? 6000 : 3200);
}
export const fail = e => { if (!e.offline) toast(e.message || 'Something went wrong', 'err'); else toast(e.message, 'err'); };

/* ---------- modal ---------- */
export function openModal({ title, body, size = 'max-w-lg', footer = '' }) {
  closeModal();
  const root = document.getElementById('modal-root');
  root.innerHTML = `<div class="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 no-print" data-modal>
    <div class="absolute inset-0 bg-slate-900/50" data-close></div>
    <div class="relative bg-white w-full ${size} sm:rounded-lg border border-slate-200 max-h-[92vh] flex flex-col" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <div class="flex items-center justify-between px-5 py-3.5 border-b border-slate-200">
        <h2 class="text-base font-semibold">${esc(title)}</h2>
        <button class="p-1 text-slate-500 hover:text-slate-900" data-close aria-label="Close">${icon('x')}</button>
      </div>
      <div class="p-5 overflow-y-auto" data-body>${body}</div>
      ${footer ? `<div class="px-5 py-3.5 border-t border-slate-200 bg-slate-50 sm:rounded-b-lg flex flex-wrap justify-end gap-2" data-footer>${footer}</div>` : ''}
    </div></div>`;
  const el = root.firstElementChild;
  el.addEventListener('click', e => { if (e.target.closest('[data-close]')) closeModal(); });
  document.addEventListener('keydown', escHandler);
  setTimeout(() => { const f = el.querySelector('input:not([type=hidden]),select,textarea'); if (f) f.focus(); }, 30);
  return el;
}
const escHandler = e => { if (e.key === 'Escape') closeModal(); };
export function closeModal() { document.getElementById('modal-root').innerHTML = ''; document.removeEventListener('keydown', escHandler); }

export function confirmBox({ title, message, confirmText = 'Confirm', danger = false }) {
  return new Promise(resolve => {
    const el = openModal({ title, size: 'max-w-md', body: `<p class="text-sm text-slate-600">${message}</p>`,
      footer: `<button class="btn-ghost" data-close>Cancel</button><button class="${danger ? 'btn-danger' : 'btn-primary'}" data-ok>${esc(confirmText)}</button>` });
    let done = false;
    el.querySelector('[data-ok]').onclick = () => { done = true; closeModal(); resolve(true); };
    const obs = new MutationObserver(() => { if (!document.body.contains(el)) { obs.disconnect(); if (!done) resolve(false); } });
    obs.observe(document.getElementById('modal-root'), { childList: true });
  });
}

/* ---------- event delegation helper ---------- */
export function delegate(root, type, map) {
  root.addEventListener(type, e => {
    const el = e.target.closest('[data-a]');
    if (el && root.contains(el) && map[el.dataset.a]) map[el.dataset.a](el, e);
  });
}

/* ---------- shared UI fragments ---------- */
const STAGE_TONE = ['bg-slate-100 text-slate-700', 'bg-sky-50 text-sky-700', 'bg-indigo-50 text-indigo-700', 'bg-violet-50 text-violet-700', 'bg-amber-50 text-amber-800', 'bg-emerald-50 text-emerald-700', 'bg-slate-800 text-white'];
export const stageBadge = (i, name) => `<span class="badge ${STAGE_TONE[i] || STAGE_TONE[0]}">${esc(name || S.cfg.stages[i].name)}</span>`;
export const STAGE_BAR = ['bg-slate-400', 'bg-sky-500', 'bg-indigo-500', 'bg-violet-500', 'bg-amber-500', 'bg-emerald-500', 'bg-slate-800'];
export const SEV = {
  critical: { badge: 'bg-red-50 text-red-700', dot: 'bg-red-600', label: 'Critical' },
  warning: { badge: 'bg-amber-50 text-amber-800', dot: 'bg-amber-500', label: 'Warning' },
  info: { badge: 'bg-sky-50 text-sky-700', dot: 'bg-sky-500', label: 'Notice' },
};
export const sevBadge = s => `<span class="badge ${SEV[s].badge}"><span class="w-1.5 h-1.5 rounded-full ${SEV[s].dot}"></span>${SEV[s].label}</span>`;
export const dueBadge = o => {
  if (o.cancelled) return '<span class="badge bg-slate-100 text-slate-600">Cancelled</span>';
  if (o.stage === 6) return '<span class="badge bg-slate-100 text-slate-600">Delivered</span>';
  if (o.stage === 5) return '<span class="badge bg-emerald-50 text-emerald-700">Ready</span>';
  if (o.daysLeft < 0) return `<span class="badge bg-red-50 text-red-700">${plural(-o.daysLeft, 'day')} late</span>`;
  if (o.daysLeft === 0) return '<span class="badge bg-amber-50 text-amber-800">Due today</span>';
  if (o.daysLeft <= 3) return `<span class="badge bg-amber-50 text-amber-800">${o.daysLeft}d left</span>`;
  return `<span class="text-xs text-slate-500">${o.daysLeft}d left</span>`;
};
export const avatar = (name, color = '#475569', size = 'w-8 h-8 text-xs') => `<span class="${size} rounded-full inline-flex items-center justify-center font-semibold text-white shrink-0" style="background:${esc(color)}" aria-hidden="true">${esc(initials(name))}</span>`;
export const userColor = id => ((S.cfg.users.find(u => u.id === id)) || {}).color || '#475569';
export const empty = (title, text = '', action = '') => `<div class="text-center py-10 px-4"><p class="font-medium text-slate-700">${esc(title)}</p>${text ? `<p class="text-sm text-slate-500 mt-1">${esc(text)}</p>` : ''}${action ? `<div class="mt-4">${action}</div>` : ''}</div>`;
export const spinner = () => '<div class="py-16 text-center text-sm text-slate-500">Loading...</div>';
export const pageHead = (title, sub = '', actions = '') => `<div class="flex flex-wrap items-start justify-between gap-3 mb-5"><div><h1 class="text-xl font-semibold">${esc(title)}</h1>${sub ? `<p class="text-sm text-slate-500 mt-0.5">${sub}</p>` : ''}</div><div class="flex flex-wrap gap-2">${actions}</div></div>`;
export const garmentSummary = items => items.map(i => (i.qty > 1 ? i.qty + 'x ' : '') + i.garmentName).join(', ');
export const roleLabel = r => ({ owner: 'Owner', manager: 'Manager', frontdesk: 'Front desk', tailor: 'Tailor / Cutter' }[r] || r);
export const readForm = form => Object.fromEntries(new FormData(form).entries());

export async function refreshAlertCounts() {
  try { const r = await api.get('/alerts'); S.alertCounts = r.counts; document.querySelectorAll('[data-alert-count]').forEach(el => { el.textContent = r.counts.total; el.classList.toggle('hidden', !r.counts.total); }); return r; } catch (_) { return null; }
}
