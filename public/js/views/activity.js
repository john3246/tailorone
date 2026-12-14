import { api, esc, icon, fmtDateTime, empty, pageHead, debounce, avatar, S, userColor } from '../core.js';

export default async function (root) {
  root.innerHTML = `${pageHead('Activity log', 'Every change in the system, who made it and when.')}
    <div class="card card-pad mb-4"><div class="relative max-w-md"><span class="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">${icon('search', 'w-4 h-4')}</span><input id="aq" class="inp pl-9" placeholder="Filter by person or action" aria-label="Filter activity"></div></div>
    <div class="card" id="alist"></div>`;
  async function load(q = '') {
    const r = await api.get('/audit?limit=200&q=' + encodeURIComponent(q));
    root.querySelector('#alist').innerHTML = r.audit.length ? `<ul class="divide-y divide-slate-100">${r.audit.map(a => `<li class="px-5 py-3 flex items-start gap-3">${avatar(a.userName || 'System', userColor(a.userId), 'w-7 h-7 text-[10px]')}<div class="min-w-0 flex-1"><p class="text-sm text-slate-900">${esc(a.summary)}</p><p class="text-xs text-slate-500">${esc(a.userName || 'System')} · ${fmtDateTime(a.at)} · <span class="font-mono">${esc(a.action)}</span></p></div>${a.entity === 'order' ? `<a href="#/orders/${a.entityId}" class="text-sm text-brand-700 hover:underline shrink-0">Open</a>` : ''}</li>`).join('')}</ul>` : empty('No activity found');
  }
  root.querySelector('#aq').addEventListener('input', debounce(e => load(e.target.value.trim()), 250));
  await load();
}
