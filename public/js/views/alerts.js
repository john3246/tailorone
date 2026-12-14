import { S, api, esc, icon, can, fmtShort, fmtDate, SEV, sevBadge, empty, pageHead, delegate, toast, fail, refreshAlertCounts, plural } from '../core.js';
import { notifyModal, paymentModal } from './shared.js';

const TYPES = { overdue: 'Overdue', at_risk: 'At risk', due_today: 'Due today', uncollected: 'Awaiting collection', unclaimed: 'Unclaimed', balance_due: 'Balance unpaid', unassigned: 'Unassigned', stalled: 'Stalled', low_deposit: 'Low deposit', fitting_missed: 'Missed fitting', fitting_today: 'Fitting today', fitting_tomorrow: 'Fitting tomorrow', low_stock: 'Low stock', overload: 'Workload' };
const TEMPLATE_FOR = { overdue: 'delay', at_risk: 'delay', uncollected: 'ready', unclaimed: 'unclaimed', balance_due: 'balance', fitting_tomorrow: 'fitting', fitting_today: 'fitting', fitting_missed: 'fitting' };

export default async function (root) {
  const st = { sev: '', type: '', snoozed: false };
  let data;
  const staff = S.cfg.users.filter(u => u.active && ['tailor', 'manager', 'owner'].includes(u.role));

  async function load() { data = await api.get('/alerts?all=1'); S.alertCounts = data.counts; refreshAlertCounts(); paint(); }

  function paint() {
    const all = data.alerts;
    const live = all.filter(a => !a.snoozedUntil), snoozed = all.filter(a => a.snoozedUntil);
    const list = (st.snoozed ? snoozed : live).filter(a => (!st.sev || a.severity === st.sev) && (!st.type || a.type === st.type));
    const types = [...new Set(live.map(a => a.type))];
    const c = data.counts;
    root.innerHTML = `
      ${pageHead('Alerts', 'Generated live from orders, payments, fittings and stock. Nothing here is manual.', can('settings.manage') ? '<a class="btn-ghost" href="#/settings">Alert rules</a>' : '')}
      <div class="grid grid-cols-3 gap-3 mb-5">
        ${['critical', 'warning', 'info'].map(s => `<button data-a="sev" data-s="${s}" class="rounded-lg border shadow-sm p-4 text-left hover:shadow ${{ critical: 'bg-red-600/75 border-red-600/75', warning: 'bg-amber-600/75 border-amber-600/75', info: 'bg-sky-600/75 border-sky-600/75' }[s]} ${st.sev === s ? 'ring-2 ring-brand-500' : ''}"><div class="flex items-center gap-2"><span class="w-2.5 h-2.5 rounded-full bg-white"></span><span class="text-xs font-medium text-white/90">${SEV[s].label}</span></div><p class="text-2xl font-semibold mt-1 text-white">${c[s]}</p></button>`).join('')}
      </div>
      <div class="flex flex-wrap items-center gap-3 mb-4">
        <select id="atype" class="inp w-auto" aria-label="Alert type"><option value="">All types</option>${types.map(t => `<option value="${t}" ${st.type === t ? 'selected' : ''}>${TYPES[t] || t}</option>`).join('')}</select>
        <div class="inline-flex rounded border border-slate-300 overflow-hidden text-sm"><button data-a="tab" data-v="0" class="px-3 py-2 ${!st.snoozed ? 'bg-brand-700 text-white' : 'bg-white text-slate-600'}">Active (${live.length})</button><button data-a="tab" data-v="1" class="px-3 py-2 border-l border-slate-300 ${st.snoozed ? 'bg-brand-700 text-white' : 'bg-white text-slate-600'}">Snoozed (${snoozed.length})</button></div>
        ${st.sev ? `<button class="text-sm text-brand-700 hover:underline" data-a="sev" data-s="">Clear filter</button>` : ''}
      </div>
      ${list.length ? `<div class="space-y-2">${list.map(a => card(a)).join('')}</div>` : `<div class="card">${empty(st.snoozed ? 'No snoozed alerts' : 'All clear', st.snoozed ? '' : 'Nothing needs attention right now.')}</div>`}`;
    const t = root.querySelector('#atype'); if (t) t.onchange = () => { st.type = t.value; paint(); };
    root.querySelectorAll('select[data-assign]').forEach(s => s.onchange = async () => { try { await api.patch('/orders/' + s.dataset.assign, { assigneeId: s.value || null }); toast('Assigned'); load(); } catch (e) { fail(e); } });
  }

  const card = a => {
    const tpl = TEMPLATE_FOR[a.type];
    return `<div class="card px-4 py-3.5 flex flex-wrap items-start gap-3">
      <div class="min-w-0 flex-1"><div class="flex flex-wrap items-center gap-2">${sevBadge(a.severity)}<span class="badge bg-slate-100 text-slate-600">${TYPES[a.type] || a.type}</span></div>
        <p class="text-sm font-medium text-slate-900 mt-1.5">${esc(a.title)}</p><p class="text-sm text-slate-600">${esc(a.detail)}</p>
        ${a.snoozedUntil ? `<p class="text-xs text-slate-500 mt-1">Snoozed until ${fmtDate(a.snoozedUntil)}</p>` : ''}</div>
      <div class="flex flex-wrap items-center gap-2 no-print">
        ${a.type === 'unassigned' && can('orders.write') ? `<select class="inp py-1.5 text-xs w-40" data-assign="${a.orderId}" aria-label="Assign tailor"><option value="">Assign to...</option>${staff.map(u => `<option value="${u.id}">${esc(u.name)}</option>`).join('')}</select>` : ''}
        ${tpl && can('notify.send') && a.orderId ? `<button class="btn-ghost btn-sm" data-a="msg" data-o="${a.orderId}" data-t="${tpl}">${icon('chat', 'w-3.5 h-3.5')}Message customer</button>` : ''}
        ${a.type === 'balance_due' && can('payments.write') ? `<button class="btn-ghost btn-sm" data-a="pay" data-o="${a.orderId}">${icon('cash', 'w-3.5 h-3.5')}Record payment</button>` : ''}
        ${a.orderId ? `<a href="#/orders/${a.orderId}" class="btn-primary btn-sm">Open</a>` : a.fabricId ? '<a href="#/inventory" class="btn-primary btn-sm">Stock</a>' : ''}
        ${can('alerts.manage') ? (a.snoozedUntil ? `<button class="btn-ghost btn-sm" data-a="unsnooze" data-k="${esc(a.key)}">Restore</button>` : `<select class="inp py-1.5 text-xs w-28" data-snooze="${esc(a.key)}" aria-label="Snooze"><option value="">Snooze...</option><option value="1">1 day</option><option value="3">3 days</option><option value="7">7 days</option></select>`) : ''}
      </div></div>`;
  };

  delegate(root, 'click', {
    sev: el => { st.sev = st.sev === el.dataset.s ? '' : el.dataset.s; paint(); },
    tab: el => { st.snoozed = el.dataset.v === '1'; paint(); },
    msg: el => notifyModal(el.dataset.o, el.dataset.t, load),
    pay: async el => { const o = (await api.get('/orders/' + el.dataset.o)).order; paymentModal(o, load); },
    unsnooze: async el => { try { await api.del('/alerts/snooze/' + encodeURIComponent(el.dataset.k)); load(); } catch (e) { fail(e); } },
  });
  root.addEventListener('change', async e => {
    if (e.target.dataset.snooze && e.target.value) { try { await api.post('/alerts/snooze', { key: e.target.dataset.snooze, days: e.target.value }); toast('Alert snoozed'); load(); } catch (err) { fail(err); } }
  });
  await load();
}
