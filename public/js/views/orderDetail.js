import { S, api, esc, icon, can, money, fmtDate, fmtShort, fmtDateTime, timeAgo, stageBadge, dueBadge, avatar, userColor, STAGE_BAR, empty, delegate, toast, fail, openModal, closeModal, confirmBox, plural, refreshAlertCounts } from '../core.js';
import { moveStage, canMove, paymentModal, fittingModal, notifyModal } from './shared.js';

export default async function (root, params) {
  const id = params[0];
  let o;
  const mLabel = Object.fromEntries(S.cfg.measureFields.map(f => [f.key, f.label]));

  async function load() { o = (await api.get('/orders/' + id)).order; paint(); }

  function timeline() {
    const ev = [];
    o.stageLog.forEach((l, i) => ev.push({ at: l.at, ic: 'check', tone: 'text-brand-600', title: i === 0 ? 'Order received' : `Moved to ${l.name}`, by: l.byName }));
    (o.payments || []).forEach(p => ev.push({ at: p.at, ic: 'cash', tone: p.kind === 'refund' ? 'text-red-600' : 'text-emerald-600', title: `${p.kind === 'refund' ? 'Refund' : p.kind === 'deposit' ? 'Deposit' : 'Payment'} ${money(p.amount)} via ${p.method}${p.ref ? ' (' + esc(p.ref) + ')' : ''}`, by: p.byName }));
    o.notes.forEach(n => ev.push({ at: n.at, ic: 'pencil', tone: 'text-slate-500', title: esc(n.text), by: n.byName, note: true }));
    o.messages.forEach(m => ev.push({ at: m.at, ic: 'chat', tone: 'text-sky-600', title: `${esc(m.channel)} sent`, detail: esc(m.text), by: m.byName }));
    return ev.sort((a, b) => b.at.localeCompare(a.at));
  }

  function paint() {
    document.title = `${o.ref} | TailorPro`;
    const fin = o.total !== undefined;
    const pct = fin && o.total ? Math.min(100, Math.round(o.paid / o.total * 100)) : 0;
    const next = o.stage < 6 ? S.cfg.stages[o.stage + 1] : null;
    const movable = canMove(o) && !o.cancelled;
    root.innerHTML = `
      <a href="#/orders" class="text-sm text-slate-500 hover:text-slate-800 inline-flex items-center gap-1 mb-3">${icon('chevL', 'w-4 h-4')}Orders</a>
      ${o.cancelled ? `<div class="mb-4 bg-slate-100 border border-slate-300 rounded px-4 py-3 text-sm flex flex-wrap items-center justify-between gap-2"><span><strong>This order is cancelled.</strong> ${esc(o.cancelReason || '')}</span>${can('orders.delete') ? '<button class="btn-ghost btn-sm" data-a="restore">Restore order</button>' : ''}</div>` : ''}
      <div class="flex flex-wrap items-start justify-between gap-4 mb-5">
        <div>
          <div class="flex flex-wrap items-center gap-2"><h1 class="text-xl font-semibold">${o.ref}</h1>${stageBadge(o.stage)}${dueBadge(o)}${o.priority === 'rush' ? '<span class="badge bg-red-50 text-red-700">Rush</span>' : ''}</div>
          <p class="text-sm text-slate-500 mt-1"><a href="#/customers/${o.customerId}" class="text-slate-800 font-medium hover:underline">${esc(o.customer.name)}</a> · ordered ${fmtDate(o.orderDate)} · due ${fmtDate(o.dueDate)}</p>
        </div>
        <div class="flex flex-wrap gap-2 no-print">
          ${can('orders.write') && o.stage < 6 && !o.cancelled ? `<a href="#/orders/${o.id}/edit" class="btn-ghost">${icon('pencil', 'w-4 h-4')}Edit</a>` : ''}
          <a href="#/orders/${o.id}/print" class="btn-ghost">${icon('print', 'w-4 h-4')}Claim ticket</a>
          ${can('notify.send') ? `<button class="btn-ghost" data-a="notify">${icon('chat', 'w-4 h-4')}Message</button>` : ''}
          ${movable && next ? `<button class="btn-primary" data-a="advance">Move to ${next.name} ${icon('chevR', 'w-4 h-4')}</button>` : ''}
        </div>
      </div>

      <div class="card card-pad mb-5 no-print"><ol class="flex">${S.cfg.stages.map((s, i) => {
        const done = i < o.stage, cur = i === o.stage;
        return `<li class="flex-1 relative"><button ${movable ? `data-a="goto" data-s="${i}"` : 'disabled'} class="w-full flex flex-col items-center gap-1.5 group ${movable ? 'cursor-pointer' : 'cursor-default'}" aria-label="${s.name}" ${cur ? 'aria-current="step"' : ''}>
          <span class="w-7 h-7 rounded-full inline-flex items-center justify-center text-xs font-semibold border-2 z-10 ${done ? 'bg-brand-700 border-brand-700 text-white' : cur ? 'bg-white border-brand-700 text-brand-700' : 'bg-white border-slate-300 text-slate-400'}">${done ? icon('check', 'w-3.5 h-3.5') : i + 1}</span>
          <span class="text-[11px] sm:text-xs whitespace-nowrap ${cur ? 'font-semibold text-slate-900' : 'text-slate-500 hidden sm:block'}">${s.name}</span></button>
          ${i < 6 ? `<span class="absolute top-3.5 left-1/2 w-full h-0.5 ${done ? 'bg-brand-700' : 'bg-slate-200'}"></span>` : ''}</li>`; }).join('')}</ol></div>

      <div class="grid lg:grid-cols-3 gap-5 items-start">
        <div class="lg:col-span-2 space-y-5">
          <div class="card">
            <div class="card-head flex items-center justify-between"><h2 class="card-title">Garments</h2>${fin ? `<span class="text-sm text-slate-500">Total <strong class="text-slate-900">${money(o.total)}</strong></span>` : ''}</div>
            <div class="divide-y divide-slate-100">${o.items.map(i => `
              <div class="p-5">
                <div class="flex items-start justify-between gap-3"><div><p class="font-medium">${i.qty > 1 ? i.qty + ' × ' : ''}${esc(i.garmentName)}</p><p class="text-sm text-slate-500">${esc(i.fabric) || 'Fabric not recorded'}${i.fabricUsed ? ` · ${i.fabricUsed} m` : ''}</p></div>${fin && i.price !== undefined ? `<p class="text-sm font-medium whitespace-nowrap">${money(i.price * i.qty)}</p>` : ''}</div>
                ${i.style ? `<p class="text-sm text-slate-700 mt-2 bg-slate-50 border border-slate-200 rounded px-3 py-2"><span class="text-xs font-medium text-slate-500 block">Style notes</span>${esc(i.style)}</p>` : ''}
                ${Object.keys(i.m || {}).length ? `<div class="mt-3"><p class="text-xs font-medium text-slate-500 mb-1.5">Measurements (cm)</p><div class="grid grid-cols-3 sm:grid-cols-5 gap-2">${Object.entries(i.m).map(([k, v]) => `<div class="border border-slate-200 rounded px-2.5 py-1.5"><p class="text-[11px] text-slate-500">${mLabel[k] || k}</p><p class="text-sm font-semibold">${v}</p></div>`).join('')}</div></div>` : '<p class="text-xs text-amber-700 mt-3">No measurements recorded for this garment.</p>'}
              </div>`).join('')}</div>
          </div>

          <div class="card">
            <div class="card-head"><h2 class="card-title">Activity</h2></div>
            <form id="noteForm" class="px-5 py-4 border-b border-slate-100 flex gap-2 no-print"><input name="text" class="inp" placeholder="Add a note for the team" maxlength="600" aria-label="Add note" required><button class="btn-primary">Add</button></form>
            <ul class="px-5 py-3">${timeline().map((e, idx, arr) => `<li class="flex gap-3 py-2.5 ${idx < arr.length - 1 ? 'border-b border-slate-100' : ''}"><span class="mt-0.5 ${e.tone}">${icon(e.ic, 'w-4 h-4')}</span><div class="min-w-0 flex-1"><p class="text-sm ${e.note ? 'text-slate-800' : 'text-slate-900'}">${e.title}</p>${e.detail ? `<p class="text-xs text-slate-500 mt-0.5 bg-slate-50 rounded px-2 py-1.5">${e.detail}</p>` : ''}<p class="text-xs text-slate-500 mt-0.5">${esc(e.by || 'System')} · ${fmtDateTime(e.at)}</p></div></li>`).join('')}</ul>
          </div>
        </div>

        <div class="space-y-5">
          <div class="card card-pad">
            <h2 class="card-title mb-3">Customer</h2>
            <div class="flex items-center gap-3">${avatar(o.customer.name, '#64748b')}<div class="min-w-0"><a href="#/customers/${o.customerId}" class="font-medium hover:underline block truncate">${esc(o.customer.name)}</a>${o.customer.tags.map(t => `<span class="badge bg-brand-50 text-brand-700 mr-1">${esc(t)}</span>`).join('')}</div></div>
            <dl class="mt-3 text-sm space-y-1.5">
              ${o.customer.phone ? `<div class="flex items-center gap-2 text-slate-700">${icon('phone', 'w-4 h-4 text-slate-400')}<a href="tel:${esc(o.customer.phone.replace(/\s/g, ''))}" class="hover:underline">${esc(o.customer.phone)}</a></div>` : ''}
              ${o.customer.email ? `<p class="text-slate-600 truncate">${esc(o.customer.email)}</p>` : ''}${o.customer.address ? `<p class="text-slate-500">${esc(o.customer.address)}</p>` : ''}
            </dl>
          </div>

          <div class="card card-pad">
            <h2 class="card-title mb-3">Production</h2>
            <label class="lbl" for="assn">Assigned to</label>
            ${can('orders.write') && o.stage < 6 && !o.cancelled ? `<select id="assn" class="inp"><option value="">Unassigned</option>${S.cfg.users.filter(u => u.active && ['tailor', 'manager', 'owner'].includes(u.role)).map(u => `<option value="${u.id}" ${u.id === o.assigneeId ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}</select>`
              : `<p class="text-sm">${o.assigneeName ? `<span class="inline-flex items-center gap-2">${avatar(o.assigneeName, userColor(o.assigneeId), 'w-6 h-6 text-[10px]')}${esc(o.assigneeName)}</span>` : 'Unassigned'}</p>`}
            ${!o.assigneeId && o.stage < 6 ? '<p class="text-xs text-amber-700 mt-1.5">No one is responsible for this job yet.</p>' : ''}
          </div>

          ${fin ? `<div class="card card-pad">
            <div class="flex items-center justify-between mb-3"><h2 class="card-title">Payments</h2>${can('payments.write') && !o.cancelled && (o.balance > 0 || o.paid > 0) ? `<button class="btn-primary btn-sm" data-a="pay">${icon('plus', 'w-3.5 h-3.5')}Record</button>` : ''}</div>
            <div class="flex justify-between text-sm"><span class="text-slate-500">Paid</span><span class="font-medium">${money(o.paid)} of ${money(o.total)}</span></div>
            <div class="h-2 bg-slate-100 rounded-full mt-2 overflow-hidden"><div class="h-full ${o.balance ? 'bg-brand-600' : 'bg-emerald-600'}" style="width:${pct}%"></div></div>
            <p class="mt-2 text-sm font-semibold ${o.balance ? 'text-red-700' : 'text-emerald-700'}">${o.balance ? `Balance due ${money(o.balance)}` : 'Fully paid'}</p>
            ${o.balance > 0 && o.paid / (o.total || 1) * 100 < S.cfg.policies.minDepositPct ? `<p class="text-xs text-amber-700 mt-1">Below the ${S.cfg.policies.minDepositPct}% minimum deposit.</p>` : ''}
            ${o.payments.length ? `<ul class="mt-3 divide-y divide-slate-100 text-sm border-t border-slate-100">${o.payments.map(p => `<li class="py-2 flex justify-between gap-2"><span><span class="text-slate-800">${p.kind === 'refund' ? 'Refund' : p.kind === 'deposit' ? 'Deposit' : 'Payment'}</span><span class="block text-xs text-slate-500">${fmtShort(p.at)} · ${esc(p.method)}${p.ref ? ' · ' + esc(p.ref) : ''}</span></span><span class="font-medium ${p.kind === 'refund' ? 'text-red-700' : ''}">${p.kind === 'refund' ? '-' : ''}${money(p.amount)}</span></li>`).join('')}</ul>` : ''}
          </div>` : ''}

          <div class="card card-pad">
            <div class="flex items-center justify-between mb-3"><h2 class="card-title">Fittings</h2>${can('fittings.write') && o.stage < 6 && !o.cancelled ? `<button class="btn-ghost btn-sm" data-a="fit">${icon('plus', 'w-3.5 h-3.5')}Schedule</button>` : ''}</div>
            ${o.fittings.length ? `<ul class="space-y-2">${[...o.fittings].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)).map(f => {
              const tone = f.status === 'done' ? 'bg-emerald-50 text-emerald-700' : f.status === 'missed' ? 'bg-red-50 text-red-700' : f.status === 'cancelled' ? 'bg-slate-100 text-slate-500' : (f.date < S.cfg.today ? 'bg-red-50 text-red-700' : 'bg-sky-50 text-sky-700');
              const label = f.status === 'scheduled' && f.date < S.cfg.today ? 'overdue' : f.status;
              return `<li class="border border-slate-200 rounded px-3 py-2.5"><div class="flex items-center justify-between gap-2"><div><p class="text-sm font-medium">${esc(f.type)}</p><p class="text-xs text-slate-500">${fmtDate(f.date)} at ${f.time}</p></div><span class="badge ${tone} capitalize">${label}</span></div>
              ${f.status === 'scheduled' && can('fittings.write') ? `<div class="flex gap-2 mt-2"><button class="btn-ghost btn-sm" data-a="fstat" data-f="${f.id}" data-v="done">Attended</button><button class="btn-ghost btn-sm" data-a="fstat" data-f="${f.id}" data-v="missed">Missed</button><button class="btn-ghost btn-sm" data-a="fstat" data-f="${f.id}" data-v="cancelled">Cancel</button></div>` : ''}</li>`; }).join('')}</ul>` : '<p class="text-sm text-slate-500">No fittings scheduled.</p>'}
          </div>

          ${can('orders.delete') && !o.cancelled && o.stage < 6 ? `<button class="btn-danger w-full no-print" data-a="cancel">Cancel this order</button>` : ''}
        </div>
      </div>`;

    const form = root.querySelector('#noteForm');
    form.addEventListener('submit', async e => { e.preventDefault(); const t = form.text.value.trim(); if (!t) return; try { o = (await api.post(`/orders/${id}/notes`, { text: t })).order; paint(); } catch (err) { fail(err); } });
    const sel = root.querySelector('#assn');
    if (sel) sel.onchange = async () => { try { o = (await api.patch('/orders/' + id, { assigneeId: sel.value || null, rev: o.rev })).order; toast('Assignment updated'); refreshAlertCounts(); paint(); } catch (err) { fail(err); if (err.status === 409) load(); } };
  }

  delegate(root, 'click', {
    advance: async () => { const r = await moveStage(o, o.stage + 1); if (r) load(); },
    goto: async el => { const s = Number(el.dataset.s); if (s === o.stage) return; const r = await moveStage(o, s); if (r) load(); },
    pay: () => paymentModal(o, load),
    fit: () => fittingModal(id, load),
    notify: () => notifyModal(id, o.stage === 5 ? 'ready' : o.balance > 0 ? 'balance' : 'received', load),
    fstat: async el => { try { await api.patch(`/orders/${id}/fittings/${el.dataset.f}`, { status: el.dataset.v }); refreshAlertCounts(); load(); } catch (e) { fail(e); } },
    restore: async () => { try { await api.post(`/orders/${id}/restore`); toast('Order restored'); load(); } catch (e) { fail(e); } },
    cancel: () => {
      const el = openModal({ title: `Cancel ${o.ref}?`, size: 'max-w-md', body: `<p class="text-sm text-slate-600 mb-3">The order stays in the system for reporting but is removed from active work and alerts. Any payments must be refunded separately.</p><label class="lbl" for="cr">Reason</label><input id="cr" class="inp" maxlength="200" placeholder="e.g. customer changed their mind">`, footer: '<button class="btn-ghost" data-close>Keep order</button><button class="btn-danger" id="cok">Cancel order</button>' });
      el.querySelector('#cok').onclick = async () => { try { await api.post(`/orders/${id}/cancel`, { reason: el.querySelector('#cr').value }); closeModal(); toast('Order cancelled'); refreshAlertCounts(); load(); } catch (e) { fail(e); } };
    },
  });

  await load();
}
