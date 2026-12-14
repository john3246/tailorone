import { S, api, esc, icon, can, money, fmtDate, fmtShort, stageBadge, dueBadge, avatar, empty, garmentSummary, delegate, openModal, closeModal, toast, fail } from '../core.js';
import { customerModal } from './customers.js';

export default async function (root, params) {
  const id = params[0]; let data;
  const mLabel = Object.fromEntries(S.cfg.measureFields.map(f => [f.key, f.label]));
  const fin = can('finance.read');

  async function load() { data = await api.get('/customers/' + id); paint(); }

  function paint() {
    const c = data.customer, orders = data.orders;
    document.title = `${c.name} | TailorPro`;
    root.innerHTML = `
      <a href="#/customers" class="text-sm text-slate-500 hover:text-slate-800 inline-flex items-center gap-1 mb-3">${icon('chevL', 'w-4 h-4')}Customers</a>
      <div class="flex flex-wrap items-start justify-between gap-4 mb-5">
        <div class="flex items-center gap-4">${avatar(c.name, '#475569', 'w-12 h-12 text-base')}<div><h1 class="text-xl font-semibold">${esc(c.name)}</h1><p class="text-sm text-slate-500">${c.tags.map(t => `<span class="badge bg-brand-50 text-brand-700 mr-1">${esc(t)}</span>`).join('')}Customer since ${fmtDate(orders.length ? orders[orders.length - 1].orderDate : S.cfg.today)}</p></div></div>
        <div class="flex flex-wrap gap-2">
          ${can('customers.write') ? `<button class="btn-ghost" data-a="edit">${icon('pencil', 'w-4 h-4')}Edit</button>` : ''}
          ${can('orders.write') ? `<a class="btn-primary" href="#/orders/new?customer=${c.id}">${icon('plus', 'w-4 h-4')}New order</a>` : ''}
        </div>
      </div>
      <div class="grid lg:grid-cols-3 gap-5 items-start">
        <div class="space-y-5">
          <div class="card card-pad">
            <h2 class="card-title mb-3">Contact</h2>
            <dl class="text-sm space-y-2">
              <div class="flex items-center gap-2">${icon('phone', 'w-4 h-4 text-slate-400')}${c.phone ? `<a href="tel:${esc(c.phone.replace(/\s/g, ''))}" class="hover:underline">${esc(c.phone)}</a>` : '<span class="text-slate-400">No phone</span>'}</div>
              <div class="text-slate-600">${esc(c.email) || '<span class="text-slate-400">No email</span>'}</div>
              <div class="text-slate-600">${esc(c.address) || '<span class="text-slate-400">No address</span>'}</div>
            </dl>
            ${c.notes ? `<p class="mt-3 text-sm bg-amber-50 border border-amber-200 text-amber-900 rounded px-3 py-2">${esc(c.notes)}</p>` : ''}
          </div>
          <div class="card card-pad grid grid-cols-2 gap-4">
            <div><p class="text-xs text-slate-500">Orders</p><p class="text-lg font-semibold">${c.orderCount}</p></div>
            <div><p class="text-xs text-slate-500">In progress</p><p class="text-lg font-semibold">${c.activeCount}</p></div>
            ${fin ? `<div><p class="text-xs text-slate-500">Lifetime value</p><p class="text-lg font-semibold">${money(c.totalValue)}</p></div><div><p class="text-xs text-slate-500">Owes</p><p class="text-lg font-semibold ${c.balance ? 'text-red-700' : 'text-emerald-700'}">${money(c.balance)}</p></div>` : ''}
          </div>
        </div>

        <div class="lg:col-span-2 space-y-5">
          <div class="card">
            <div class="card-head flex items-center justify-between"><div><h2 class="card-title">Measurements</h2><p class="text-xs text-slate-500">Saved sets are offered automatically on new orders.</p></div>${can('customers.write') ? `<button class="btn-ghost btn-sm" data-a="addM">${icon('plus', 'w-3.5 h-3.5')}Add set</button>` : ''}</div>
            ${c.measurements.length ? c.measurements.map((m, i) => `
              <div class="px-5 py-4 ${i ? 'border-t border-slate-100' : ''}">
                <div class="flex items-center justify-between gap-2 mb-2"><p class="text-sm font-medium">${esc(m.label)}${i === 0 ? ' <span class="badge bg-emerald-50 text-emerald-700 ml-1">Latest</span>' : ''}</p><p class="text-xs text-slate-500">${fmtDate(m.takenAt)}${m.byName ? ' · ' + esc(m.byName) : ''}</p></div>
                <div class="grid grid-cols-3 sm:grid-cols-6 gap-2">${Object.entries(m.values).map(([k, v]) => `<div class="border border-slate-200 rounded px-2.5 py-1.5"><p class="text-[11px] text-slate-500">${mLabel[k] || k}</p><p class="text-sm font-semibold">${v}</p></div>`).join('')}</div>
                ${m.notes ? `<p class="text-xs text-slate-500 mt-2">${esc(m.notes)}</p>` : ''}
              </div>`).join('') : empty('No measurements saved yet', 'They are saved automatically when you create an order.')}
          </div>

          <div class="card">
            <div class="card-head"><h2 class="card-title">Order history</h2></div>
            ${orders.length ? `<div class="divide-y divide-slate-100">${orders.map(o => `
              <a href="#/orders/${o.id}" class="flex items-center gap-3 px-5 py-3.5 hover:bg-slate-50">
                <div class="min-w-0 flex-1"><p class="text-sm font-medium">${o.ref} <span class="font-normal text-slate-600">${esc(garmentSummary(o.items))}</span></p><p class="text-xs text-slate-500">Ordered ${fmtShort(o.orderDate)} · due ${fmtShort(o.dueDate)}</p></div>
                <div class="hidden sm:block">${dueBadge(o)}</div>${stageBadge(o.stage)}${fin ? `<div class="w-24 text-right text-sm"><p class="font-medium">${money(o.total)}</p>${o.balance > 0 ? `<p class="text-xs text-red-700">${money(o.balance)} due</p>` : ''}</div>` : ''}</a>`).join('')}</div>` : empty('No orders yet')}
          </div>
        </div>
      </div>`;
  }

  delegate(root, 'click', {
    edit: () => customerModal(data.customer, () => load()),
    addM: () => {
      const el = openModal({ title: 'Add measurement set', size: 'max-w-2xl', body: `
        <form id="mf" class="space-y-4">
          <div><label class="lbl" for="m-l">Label</label><input id="m-l" name="label" class="inp" maxlength="60" placeholder="e.g. Wedding suit, March" value="Full set"></div>
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">${S.cfg.measureFields.map(f => `<div><label class="lbl" for="m-${f.key}">${f.label} (cm)</label><input id="m-${f.key}" name="${f.key}" inputmode="decimal" class="inp"></div>`).join('')}</div>
          <div><label class="lbl" for="m-n">Notes</label><input id="m-n" name="notes" class="inp" maxlength="300" placeholder="Posture, preferences"></div>
        </form>`, footer: `<button class="btn-ghost" data-close>Cancel</button><button class="btn-primary" id="msave">Save measurements</button>` });
      el.querySelector('#msave').onclick = async e => {
        const fd = new FormData(el.querySelector('#mf')); const values = {}; S.cfg.measureFields.forEach(f => { if (fd.get(f.key)) values[f.key] = fd.get(f.key); });
        e.target.disabled = true;
        try { await api.post(`/customers/${id}/measurements`, { label: fd.get('label'), notes: fd.get('notes'), values }); closeModal(); toast('Measurements saved'); load(); }
        catch (err) { fail(err); e.target.disabled = false; }
      };
    },
  });
  await load();
}
