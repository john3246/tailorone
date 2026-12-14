import { S, api, esc, icon, can, fmtDay, fmtShort, todayISO, addDays, empty, pageHead, delegate, openModal, closeModal, toast, fail, plural, refreshAlertCounts } from '../core.js';
import { fittingModal, notifyModal } from './shared.js';

const weekStart = iso => { const [y, m, d] = iso.split('-').map(Number); const dt = new Date(y, m - 1, d); const off = (dt.getDay() + 6) % 7; return addDays(iso, -off); };

export default async function (root) {
  let start = weekStart(todayISO());
  const today = todayISO();

  root.innerHTML = `
    ${pageHead('Fittings', 'Appointments where customers try garments on.', can('fittings.write') ? `<button class="btn-primary" data-a="new">${icon('plus', 'w-4 h-4')}Schedule fitting</button>` : '')}
    <div class="card card-pad mb-4 flex flex-wrap items-center justify-between gap-3">
      <div class="flex items-center gap-2"><button class="btn-ghost btn-sm" data-a="prev" aria-label="Previous week">${icon('chevL', 'w-4 h-4')}</button><button class="btn-ghost btn-sm" data-a="now">This week</button><button class="btn-ghost btn-sm" data-a="next" aria-label="Next week">${icon('chevR', 'w-4 h-4')}</button></div>
      <p class="text-sm font-medium" id="range"></p>
    </div>
    <div id="missed"></div><div id="week" class="space-y-3"></div>`;
  const $r = s => root.querySelector(s);

  const entry = f => `<div class="flex flex-wrap items-center gap-3 px-5 py-3 border-t border-slate-100 first:border-0">
      <div class="w-14 shrink-0 text-sm font-semibold">${f.time}</div>
      <div class="min-w-0 flex-1"><a href="#/orders/${f.orderId}" class="text-sm font-medium text-slate-900 hover:underline">${esc(f.customerName)}</a> <span class="text-sm text-slate-500">${f.ref}</span><p class="text-xs text-slate-500 truncate">${esc(f.type)} · ${esc(f.garments)}${f.assigneeName ? ' · ' + esc(f.assigneeName) : ''}</p>${f.notes ? `<p class="text-xs text-slate-500">${esc(f.notes)}</p>` : ''}</div>
      ${f.status === 'scheduled' ? `<div class="flex gap-2 no-print">${can('notify.send') && f.date >= today ? `<button class="btn-ghost btn-sm" data-a="remind" data-o="${f.orderId}">${icon('chat', 'w-3.5 h-3.5')}Remind</button>` : ''}${can('fittings.write') ? `<button class="btn-ghost btn-sm" data-a="stat" data-o="${f.orderId}" data-f="${f.id}" data-v="done">Attended</button><button class="btn-ghost btn-sm" data-a="stat" data-o="${f.orderId}" data-f="${f.id}" data-v="missed">Missed</button>` : ''}</div>`
        : `<span class="badge ${f.status === 'done' ? 'bg-emerald-50 text-emerald-700' : f.status === 'missed' ? 'bg-red-50 text-red-700' : 'bg-slate-100 text-slate-500'} capitalize">${f.status === 'done' ? 'attended' : f.status}</span>`}
    </div>`;

  async function load() {
    const end = addDays(start, 6);
    $r('#range').textContent = `${fmtShort(start)} to ${fmtShort(end)}`;
    const [wk, past] = await Promise.all([api.get(`/fittings?from=${start}&to=${end}`), api.get(`/fittings?from=${addDays(today, -30)}&to=${addDays(today, -1)}`)]);
    const missed = past.fittings.filter(f => f.status === 'scheduled');
    $r('#missed').innerHTML = missed.length ? `<div class="mb-4 card"><div class="px-5 py-3 border-b border-amber-100"><h2 class="text-sm font-semibold text-amber-900">${plural(missed.length, 'past fitting')} not marked as attended</h2><p class="text-xs text-slate-500">Record what happened so the order history is accurate.</p></div>${missed.map(f => `<div class="px-5 py-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 first:border-0"><p class="text-sm"><strong>${fmtDay(f.date)}</strong> ${f.time} · ${esc(f.customerName)} <a href="#/orders/${f.orderId}" class="text-brand-700 hover:underline">${f.ref}</a></p><div class="flex gap-2"><button class="btn-ghost btn-sm" data-a="stat" data-o="${f.orderId}" data-f="${f.id}" data-v="done">Attended</button><button class="btn-ghost btn-sm" data-a="stat" data-o="${f.orderId}" data-f="${f.id}" data-v="missed">Missed</button></div></div>`).join('')}</div>` : '';
    const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
    $r('#week').innerHTML = days.map(d => {
      const list = wk.fittings.filter(f => f.date === d);
      return `<section class="card ${d === today ? 'border-brand-400' : ''}"><div class="px-5 py-3 flex items-center justify-between ${list.length ? 'border-b border-slate-200' : ''}"><h2 class="text-sm font-semibold">${fmtDay(d)} ${d === today ? '<span class="badge bg-brand-700 text-white ml-2">Today</span>' : ''}</h2><span class="text-xs text-slate-500">${list.length ? plural(list.length, 'fitting') : 'No fittings'}</span></div>${list.map(entry).join('')}</section>`;
    }).join('');
  }

  delegate(root, 'click', {
    prev: () => { start = addDays(start, -7); load(); }, next: () => { start = addDays(start, 7); load(); }, now: () => { start = weekStart(today); load(); },
    stat: async el => { try { await api.patch(`/orders/${el.dataset.o}/fittings/${el.dataset.f}`, { status: el.dataset.v }); toast('Fitting updated'); refreshAlertCounts(); load(); } catch (e) { fail(e); } },
    remind: el => notifyModal(el.dataset.o, 'fitting'),
    new: async () => {
      const r = await api.get('/orders?status=active&limit=200');
      const el = openModal({ title: 'Which order is this fitting for?', body: `<label class="lbl" for="po">Active order</label><select id="po" class="inp">${r.orders.filter(o => o.stage < 6).map(o => `<option value="${o.id}">${o.ref} · ${esc(o.customerName)} · ${esc(o.items.map(i => i.garmentName).join(', '))}</option>`).join('')}</select>`, footer: '<button class="btn-ghost" data-close>Cancel</button><button class="btn-primary" id="pgo">Continue</button>' });
      el.querySelector('#pgo').onclick = () => { const id = el.querySelector('#po').value; closeModal(); fittingModal(id, load); };
    },
  });
  await load();
}
