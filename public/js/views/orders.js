import { S, api, esc, icon, can, money, fmtShort, fmtDate, stageBadge, dueBadge, avatar, userColor, STAGE_BAR, empty, garmentSummary, pageHead, debounce, delegate, toast, fail } from '../core.js';
import { moveStage, canMove } from './shared.js';

const CHIPS = [['all', 'All'], ['active', 'Active'], ['overdue', 'Overdue'], ['today', 'Due today'], ['week', 'Next 7 days'], ['ready', 'Ready'], ['unpaid', 'Unpaid'], ['delivered', 'Delivered']];

export default async function (root, _p, ctx) {
  const q0 = ctx.query;
  const st = { status: q0.get('status') || (q0.get('stage') ? 'all' : 'active'), stage: q0.get('stage') || '', assignee: q0.get('assignee') || '', q: '', view: q0.get('view') === 'board' ? 'board' : (localStorage.getItem('tp_orders_view') || 'list') };
  let rows = [];
  const chips = CHIPS.filter(([k]) => k !== 'unpaid' || can('finance.read'));

  root.innerHTML = `
    ${pageHead('Orders', 'Track every garment from booking to delivery.', `${can('reports.read') ? `<a class="btn-ghost" href="/api/reports/orders.csv" download>${icon('download', 'w-4 h-4')}Export CSV</a>` : ''}${can('orders.write') ? `<a href="#/orders/new" class="btn-primary">${icon('plus', 'w-4 h-4')}New order</a>` : ''}`)}
    <div class="flex flex-wrap gap-2 mb-4" id="chips">${chips.map(([k, l]) => `<button class="chip" data-a="chip" data-k="${k}">${l}</button>`).join('')}</div>
    <div class="card card-pad mb-4">
      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_180px_200px_auto]">
        <div class="relative"><span class="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">${icon('search', 'w-4 h-4')}</span><input id="oq" class="inp pl-9" placeholder="Search order no., customer, phone, garment" aria-label="Search orders"></div>
        <select id="ostage" class="inp" aria-label="Stage"><option value="">All stages</option>${S.cfg.stages.map(s => `<option value="${s.id}">${s.name}</option>`).join('')}</select>
        <select id="oassn" class="inp" aria-label="Assigned to"><option value="">Everyone</option><option value="none">Unassigned</option>${S.cfg.users.filter(u => u.active && u.role !== 'frontdesk').map(u => `<option value="${u.id}">${esc(u.name)}</option>`).join('')}</select>
        <div class="inline-flex rounded border border-slate-300 overflow-hidden self-start" role="group" aria-label="View">
          <button data-a="view" data-v="list" class="px-3 py-2 text-sm flex items-center gap-1.5" id="vList">${icon('list', 'w-4 h-4')}List</button>
          <button data-a="view" data-v="board" class="px-3 py-2 text-sm flex items-center gap-1.5 border-l border-slate-300" id="vBoard">${icon('board', 'w-4 h-4')}Board</button>
        </div>
      </div>
    </div>
    <div id="results"></div>`;

  const $r = s => root.querySelector(s);
  $r('#ostage').value = st.stage; $r('#oassn').value = st.assignee;

  const paintControls = () => {
    root.querySelectorAll('#chips .chip').forEach(c => c.classList.toggle('active', c.dataset.k === st.status));
    $r('#vList').className = `px-3 py-2 text-sm flex items-center gap-1.5 ${st.view === 'list' ? 'bg-brand-700 text-white' : 'bg-white text-slate-600 hover:bg-slate-50'}`;
    $r('#vBoard').className = `px-3 py-2 text-sm flex items-center gap-1.5 border-l border-slate-300 ${st.view === 'board' ? 'bg-brand-700 text-white' : 'bg-white text-slate-600 hover:bg-slate-50'}`;
  };

  async function load() {
    paintControls();
    const p = new URLSearchParams({ status: st.status, q: st.q }); if (st.stage !== '') p.set('stage', st.stage); if (st.assignee) p.set('assignee', st.assignee);
    try { const r = await api.get('/orders?' + p); rows = r.orders; paint(); } catch (e) { $r('#results').innerHTML = `<div class="card">${empty('Could not load orders', e.message)}</div>`; }
  }

  const fin = can('finance.read');
  const stageSelect = o => canMove(o) && !o.cancelled
    ? `<select class="inp py-1.5 text-xs w-32" data-a="stage" data-id="${o.id}" aria-label="Stage for ${o.ref}">${S.cfg.stages.map(s => `<option value="${s.id}" ${s.id === o.stage ? 'selected' : ''}>${s.name}</option>`).join('')}</select>`
    : stageBadge(o.stage);

  function paint() {
    const el = $r('#results');
    if (!rows.length) { el.innerHTML = `<div class="card">${empty('No orders match', 'Try a different filter or search.', can('orders.write') ? '<a href="#/orders/new" class="btn-primary">Create an order</a>' : '')}</div>`; return; }
    if (st.view === 'board') return paintBoard(el);
    el.innerHTML = `
    <p class="text-xs text-slate-500 mb-2">${rows.length} order${rows.length === 1 ? '' : 's'}</p>
    <div class="card overflow-hidden hidden md:block"><table class="w-full text-sm">
      <thead><tr><th class="th">Order</th><th class="th">Customer</th><th class="th">Garments</th><th class="th">Due</th><th class="th">Stage</th><th class="th">Assigned</th>${fin ? '<th class="th text-right">Balance</th>' : ''}</tr></thead>
      <tbody>${rows.map(o => `<tr class="hover:bg-slate-50 ${o.overdue ? 'bg-red-50/30' : ''}">
        <td class="td whitespace-nowrap"><a href="#/orders/${o.id}" class="font-medium text-brand-700 hover:underline">${o.ref}</a>${o.priority === 'rush' ? ' <span class="badge bg-red-50 text-red-700">Rush</span>' : ''}<p class="text-xs text-slate-500">${fmtShort(o.orderDate)}</p></td>
        <td class="td"><a href="#/customers/${o.customerId}" class="font-medium text-slate-900 hover:underline">${esc(o.customerName)}</a><p class="text-xs text-slate-500">${esc(o.customerPhone)}</p></td>
        <td class="td max-w-[220px]"><p class="truncate">${esc(garmentSummary(o.items))}</p><p class="text-xs text-slate-500 truncate">${esc(o.items[0].fabric || '')}</p></td>
        <td class="td whitespace-nowrap">${fmtShort(o.dueDate)}<div class="mt-0.5">${dueBadge(o)}</div></td>
        <td class="td">${stageSelect(o)}</td>
        <td class="td">${o.assigneeName ? `<span class="inline-flex items-center gap-2">${avatar(o.assigneeName, userColor(o.assigneeId), 'w-6 h-6 text-[10px]')}<span class="text-sm">${esc(o.assigneeName.split(' ')[0])}</span></span>` : '<span class="badge bg-amber-50 text-amber-800">Unassigned</span>'}</td>
        ${fin ? `<td class="td text-right whitespace-nowrap">${o.balance > 0 ? `<span class="font-medium text-red-700">${money(o.balance)}</span>` : '<span class="badge bg-emerald-50 text-emerald-700">Paid</span>'}<p class="text-xs text-slate-500">of ${money(o.total)}</p></td>` : ''}
      </tr>`).join('')}</tbody></table></div>
    <div class="md:hidden space-y-3">${rows.map(o => `
      <a href="#/orders/${o.id}" class="card card-pad block ${o.overdue ? 'border-red-300 bg-red-50/30' : ''}">
        <div class="flex items-start justify-between gap-2"><div><p class="font-semibold text-slate-900">${o.ref} ${o.priority === 'rush' ? '<span class="badge bg-red-50 text-red-700 ml-1">Rush</span>' : ''}</p><p class="text-sm text-slate-700">${esc(o.customerName)}</p></div>${stageBadge(o.stage)}</div>
        <p class="text-sm text-slate-600 mt-2">${esc(garmentSummary(o.items))}</p>
        <div class="flex items-center justify-between mt-3 text-xs text-slate-500"><span>Due ${fmtShort(o.dueDate)} ${dueBadge(o)}</span>${fin && o.balance > 0 ? `<span class="font-medium text-red-700">${money(o.balance)} due</span>` : ''}</div>
        <p class="text-xs text-slate-500 mt-1.5">${o.assigneeName ? 'Assigned: ' + esc(o.assigneeName) : '<span class="text-amber-700">Unassigned</span>'}</p>
      </a>`).join('')}</div>`;
  }

  function paintBoard(el) {
    const cols = S.cfg.stages.filter(s => s.id < 6 || st.status === 'delivered' || st.status === 'all');
    el.innerHTML = `<div class="flex flex-col sm:flex-row gap-4 sm:gap-3 sm:overflow-x-auto sm:pb-3 snap-x">
      ${cols.map(s => {
        const list = rows.filter(o => o.stage === s.id);
        return `<div class="w-full sm:w-64 sm:shrink-0 snap-start"><div class="flex items-center justify-between mb-2 px-1"><div class="flex items-center gap-2"><span class="w-2 h-2 rounded-full ${STAGE_BAR[s.id]}"></span><h3 class="text-sm font-semibold">${s.name}</h3></div><span class="text-xs text-slate-500">${list.length}</span></div>
        <div class="space-y-2 bg-slate-100 rounded-lg p-2 min-h-[120px]">${list.map(o => `
          <div class="bg-white border ${o.overdue ? 'border-red-300' : 'border-slate-200'} rounded p-3">
            <a href="#/orders/${o.id}" class="block"><div class="flex items-center justify-between"><span class="text-sm font-semibold text-slate-900">${o.ref}</span>${o.priority === 'rush' ? '<span class="badge bg-red-50 text-red-700">Rush</span>' : ''}</div>
            <p class="text-sm text-slate-700 truncate">${esc(o.customerName)}</p><p class="text-xs text-slate-500 truncate">${esc(garmentSummary(o.items))}</p></a>
            <div class="flex items-center justify-between mt-2.5"><span>${dueBadge(o)}</span>${o.assigneeName ? avatar(o.assigneeName, userColor(o.assigneeId), 'w-6 h-6 text-[10px]') : '<span class="text-[11px] text-amber-700">Unassigned</span>'}</div>
            ${canMove(o) && s.id < 6 ? `<button class="btn-ghost btn-sm w-full mt-2.5" data-a="next" data-id="${o.id}">Move to ${S.cfg.stages[s.id + 1].name} ${icon('chevR', 'w-3.5 h-3.5')}</button>` : ''}
          </div>`).join('') || '<p class="text-xs text-slate-400 text-center py-6">Empty</p>'}</div></div>`;
      }).join('')}</div>`;
  }

  delegate(root, 'click', {
    chip: el => { st.status = el.dataset.k; st.stage = ''; $r('#ostage').value = ''; load(); },
    view: el => { st.view = el.dataset.v; localStorage.setItem('tp_orders_view', st.view); paintControls(); paint(); },
    next: async el => { const o = rows.find(x => x.id === el.dataset.id); el.disabled = true; const r = await moveStage(o, o.stage + 1); if (r) load(); else el.disabled = false; },
  });
  root.addEventListener('change', async e => {
    if (e.target.id === 'ostage') { st.stage = e.target.value; if (st.stage !== '') st.status = 'all'; load(); }
    else if (e.target.id === 'oassn') { st.assignee = e.target.value; load(); }
    else if (e.target.matches('[data-a=stage]')) { const o = rows.find(x => x.id === e.target.dataset.id); const r = await moveStage(o, Number(e.target.value)); load(); }
  });
  $r('#oq').addEventListener('input', debounce(e => { st.q = e.target.value.trim(); load(); }, 250));
  await load();
}
