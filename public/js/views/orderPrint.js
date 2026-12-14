import { S, api, esc, icon, can, money, fmtDate, garmentSummary } from '../core.js';

/* Customer claim ticket: A5-friendly, prints cleanly. */
export default async function (root, params) {
  const o = (await api.get('/orders/' + params[0])).order; const shop = S.cfg.shop; const fin = o.total !== undefined;
  const mLabel = Object.fromEntries(S.cfg.measureFields.map(f => [f.key, f.label]));
  root.innerHTML = `
    <div class="no-print flex items-center justify-between mb-4 max-w-2xl mx-auto"><a href="#/orders/${o.id}" class="text-sm text-slate-500 hover:text-slate-800 inline-flex items-center gap-1">${icon('chevL', 'w-4 h-4')}Back to order</a><button class="btn-primary" id="doPrint">${icon('print', 'w-4 h-4')}Print ticket</button></div>
    <div class="bg-white border border-slate-300 max-w-2xl mx-auto p-8 text-sm text-slate-800">
      <div class="flex justify-between items-start border-b-2 border-slate-900 pb-4">
        <div><p class="text-xl font-bold text-slate-900">${esc(shop.name)}</p><p class="text-slate-600">${esc(shop.tagline)}</p><p class="text-xs text-slate-500 mt-1">${esc(shop.address)}<br>${esc(shop.phone)} · ${esc(shop.email)}<br>${esc(shop.tin)}</p></div>
        <div class="text-right"><p class="text-xs uppercase tracking-wide text-slate-500">Claim ticket</p><p class="text-2xl font-bold">${o.ref}</p><p class="text-xs text-slate-500">${fmtDate(o.orderDate)}</p></div>
      </div>
      <div class="grid grid-cols-2 gap-6 mt-4">
        <div><p class="text-xs uppercase text-slate-500">Customer</p><p class="font-semibold">${esc(o.customer.name)}</p><p>${esc(o.customer.phone)}</p></div>
        <div class="text-right"><p class="text-xs uppercase text-slate-500">Collection date</p><p class="text-lg font-bold">${fmtDate(o.dueDate)}</p>${o.priority === 'rush' ? '<p class="text-xs font-semibold">RUSH ORDER</p>' : ''}</div>
      </div>
      <table class="w-full mt-5 border-t border-slate-300"><thead><tr class="text-left text-xs uppercase text-slate-500"><th class="py-2">Item</th><th class="py-2">Fabric</th><th class="py-2 text-right">Qty</th>${fin ? '<th class="py-2 text-right">Amount</th>' : ''}</tr></thead>
        <tbody>${o.items.map(i => `<tr class="border-t border-slate-200 align-top"><td class="py-2"><p class="font-medium">${esc(i.garmentName)}</p>${i.style ? `<p class="text-xs text-slate-500">${esc(i.style)}</p>` : ''}${Object.keys(i.m || {}).length ? `<p class="text-[11px] text-slate-500 mt-1">${Object.entries(i.m).map(([k, v]) => `${mLabel[k] || k} ${v}`).join(' · ')}</p>` : ''}</td><td class="py-2">${esc(i.fabric)}</td><td class="py-2 text-right">${i.qty}</td>${fin ? `<td class="py-2 text-right">${money(i.price * i.qty)}</td>` : ''}</tr>`).join('')}</tbody></table>
      ${fin ? `<div class="mt-4 ml-auto w-64 space-y-1">
        ${o.discount ? `<div class="flex justify-between"><span>Discount</span><span>-${money(o.discount)}</span></div>` : ''}
        <div class="flex justify-between font-semibold border-t border-slate-300 pt-1"><span>Total</span><span>${money(o.total)}</span></div>
        <div class="flex justify-between"><span>Paid</span><span>${money(o.paid)}</span></div>
        <div class="flex justify-between text-base font-bold border-t-2 border-slate-900 pt-1"><span>Balance due</span><span>${money(o.balance)}</span></div></div>` : ''}
      ${o.fittings.filter(f => f.status === 'scheduled').length ? `<div class="mt-5"><p class="text-xs uppercase text-slate-500">Fittings booked</p>${o.fittings.filter(f => f.status === 'scheduled').map(f => `<p>${esc(f.type)}: ${fmtDate(f.date)} at ${f.time}</p>`).join('')}</div>` : ''}
      <div class="mt-6 pt-4 border-t border-slate-300 text-xs text-slate-500 space-y-1">
        <p>Please bring this ticket when collecting. Balance is payable in full on collection.</p>
        <p>Garments not collected within ${S.cfg.policies.storageDays} days of completion may be disposed of or sold to recover costs.</p>
        <p>Please check this ticket within 24 hours and tell us of any errors.</p>
      </div>
      <div class="mt-8 grid grid-cols-2 gap-10 text-xs text-slate-500"><div class="border-t border-slate-400 pt-1">Customer signature</div><div class="border-t border-slate-400 pt-1">Received by (${esc(o.createdBy)})</div></div>
    </div>`;
  root.querySelector('#doPrint').onclick = () => window.print();
}
