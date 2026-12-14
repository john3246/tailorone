import { S, api, esc, icon, money, moneyShort, fmtShort, fmtDate, todayISO, addDays, empty, pageHead, delegate, avatar, userColor } from '../core.js';

const PRESETS = [['7', 'Last 7 days'], ['30', 'Last 30 days'], ['month', 'This month'], ['last', 'Last month'], ['custom', 'Custom']];

function range(p) {
  const t = todayISO();
  if (p === '7') return [addDays(t, -6), t];
  if (p === 'month') return [t.slice(0, 8) + '01', t];
  if (p === 'last') { const first = t.slice(0, 8) + '01'; const end = addDays(first, -1); return [end.slice(0, 8) + '01', end]; }
  return [addDays(t, -29), t];
}

export default async function (root) {
  const st = { p: '30', from: range('30')[0], to: range('30')[1] };

  root.innerHTML = `
    ${pageHead('Reports', 'Revenue, delivery performance and what customers owe.', `<a class="btn-ghost" href="/api/reports/orders.csv" download>${icon('download', 'w-4 h-4')}Export orders (CSV)</a><button class="btn-ghost" data-a="print">${icon('print', 'w-4 h-4')}Print</button>`)}
    <div class="card card-pad mb-5 flex flex-wrap items-end gap-3 no-print">
      <div class="flex flex-wrap gap-2" id="presets">${PRESETS.map(([k, l]) => `<button class="chip" data-a="preset" data-p="${k}">${l}</button>`).join('')}</div>
      <div class="flex items-end gap-2 ml-auto"><div><label class="lbl" for="rf">From</label><input id="rf" type="date" class="inp" value="${st.from}"></div><div><label class="lbl" for="rt">To</label><input id="rt" type="date" class="inp" value="${st.to}"></div></div>
    </div>
    <div id="rep"></div>`;
  const $r = s => root.querySelector(s);

  async function load() {
    root.querySelectorAll('#presets .chip').forEach(c => c.classList.toggle('active', c.dataset.p === st.p));
    $r('#rf').value = st.from; $r('#rt').value = st.to;
    const d = await api.get(`/reports/summary?from=${st.from}&to=${st.to}`);
    paint(d);
  }

  function chart(days) {
    let pts = days;
    if (days.length > 45) { pts = []; for (let i = 0; i < days.length; i += 7) { const ch = days.slice(i, i + 7); pts.push({ date: ch[0].date, amount: ch.reduce((s, x) => s + x.amount, 0), wk: true }); } }
    const max = Math.max(1, ...pts.map(p => p.amount));
    const lbl = pts.length > 14 ? Math.ceil(pts.length / 7) : 1;
    return `<div class="flex items-end gap-1 h-44" role="img" aria-label="Revenue per ${days.length > 45 ? 'week' : 'day'}">${pts.map(p => `<div class="flex-1 flex flex-col justify-end h-full group relative" title="${fmtShort(p.date)}${p.wk ? ' (week)' : ''}: ${money(p.amount)}"><div class="bg-brand-600 rounded-t hover:bg-brand-800 ${p.amount ? 'min-h-[2px]' : ''}" style="height:${p.amount / max * 100}%"></div></div>`).join('')}</div>
      <div class="flex gap-1 mt-1.5 text-[10px] text-slate-500">${pts.map((p, i) => `<div class="flex-1 text-center overflow-visible whitespace-nowrap">${i % lbl === 0 ? fmtShort(p.date) : ''}</div>`).join('')}</div>`;
  }

  function paint(d) {
    const tile = (l, v, sub = '', tone = '') => `<div class="card card-pad"><p class="text-xs font-medium text-slate-500">${l}</p><p class="text-2xl font-semibold mt-1.5 ${tone}">${v}</p>${sub ? `<p class="text-xs text-slate-500 mt-0.5">${sub}</p>` : ''}</div>`;
    const methodMax = Math.max(1, ...d.byMethod.map(m => m.amount));
    const agingMax = Math.max(1, ...d.aging.map(a => a.amount));
    $r('#rep').innerHTML = `
      <p class="text-sm text-slate-500 mb-3">${fmtDate(d.from)} to ${fmtDate(d.to)}</p>
      <div class="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        ${tile('Revenue collected', moneyShort(d.revenue), money(d.revenue))}
        ${tile('Orders booked', d.ordersCreated, moneyShort(d.bookedValue) + ' value')}
        ${tile('Delivered', d.delivered, d.lateDelivered ? `${d.lateDelivered} late` : 'None late')}
        ${tile('On-time delivery', d.onTimeRate == null ? '-' : d.onTimeRate + '%', 'Delivered by due date', d.onTimeRate == null ? '' : d.onTimeRate >= 85 ? 'text-emerald-700' : d.onTimeRate >= 65 ? 'text-amber-700' : 'text-red-700')}
        ${tile('Avg. turnaround', d.avgTurnaround == null ? '-' : d.avgTurnaround + ' d', 'Order to delivery')}
        ${tile('Outstanding now', moneyShort(d.outstanding), 'All unpaid balances', d.outstanding ? 'text-red-700' : '')}
      </div>
      <div class="grid lg:grid-cols-3 gap-5 mt-5">
        <div class="card card-pad lg:col-span-2"><h2 class="card-title mb-4">Revenue collected</h2>${d.revenue ? chart(d.byDay) : empty('No payments in this period')}</div>
        <div class="card card-pad"><h2 class="card-title mb-4">Payment methods</h2>${d.byMethod.length ? d.byMethod.map(m => `<div class="mb-3"><div class="flex justify-between text-sm mb-1"><span>${esc(m.method)}</span><span class="font-medium">${money(m.amount)}</span></div><div class="h-2 bg-slate-100 rounded-full overflow-hidden"><div class="h-full bg-brand-600" style="width:${m.amount / methodMax * 100}%"></div></div></div>`).join('') : empty('No payments')}</div>
      </div>
      <div class="grid lg:grid-cols-2 gap-5 mt-5">
        <div class="card"><div class="card-head"><h2 class="card-title">Unpaid balances by lateness</h2><p class="text-xs text-slate-500">Money owed on open and delivered orders</p></div>
          <div class="p-5 space-y-3">${d.aging.map((a, i) => `<div><div class="flex justify-between text-sm mb-1"><span>${a.label} <span class="text-slate-400">(${a.count})</span></span><span class="font-medium ${i > 1 && a.amount ? 'text-red-700' : ''}">${money(a.amount)}</span></div><div class="h-2 bg-slate-100 rounded-full overflow-hidden"><div class="h-full ${i === 0 ? 'bg-brand-600' : i === 1 ? 'bg-amber-500' : 'bg-red-600'}" style="width:${a.amount / agingMax * 100}%"></div></div></div>`).join('')}</div></div>
        <div class="card"><div class="card-head"><h2 class="card-title">Best customers</h2><p class="text-xs text-slate-500">By value of orders booked in this period</p></div>
          ${d.topCustomers.length ? d.topCustomers.map((c, i) => `<a href="#/customers/${c.id}" class="flex items-center justify-between px-5 py-3 hover:bg-slate-50 border-b border-slate-100 last:border-0"><span class="flex items-center gap-3"><span class="text-xs text-slate-400 w-4">${i + 1}</span><span class="text-sm font-medium">${esc(c.name)}</span></span><span class="text-sm">${money(c.value)}</span></a>`).join('') : empty('No orders in this period')}</div>
      </div>
      <div class="grid lg:grid-cols-2 gap-5 mt-5">
        <div class="card overflow-hidden"><div class="card-head"><h2 class="card-title">By garment</h2></div>
          ${d.byGarment.length ? `<table class="w-full text-sm"><thead><tr><th class="th">Garment</th><th class="th text-right">Qty</th><th class="th text-right">Value</th></tr></thead><tbody>${d.byGarment.map(g => `<tr><td class="td">${esc(g.name)}</td><td class="td text-right">${g.qty}</td><td class="td text-right">${money(g.value)}</td></tr>`).join('')}</tbody></table>` : empty('No orders in this period')}</div>
        <div class="card overflow-hidden"><div class="card-head"><h2 class="card-title">Team performance</h2></div>
          <div><table class="w-full text-sm"><thead><tr><th class="th">Person</th><th class="th text-right hidden sm:table-cell">Assigned</th><th class="th text-right">Delivered</th><th class="th text-right">On time</th><th class="th text-right">Open</th></tr></thead><tbody>${d.staff.map(s => `<tr><td class="td"><span class="flex items-center gap-2">${avatar(s.name, userColor(s.id), 'w-6 h-6 text-[10px]')}${esc(s.name)}</span></td><td class="td text-right hidden sm:table-cell">${s.assigned}</td><td class="td text-right">${s.delivered}</td><td class="td text-right ${s.onTime != null && s.onTime < 70 ? 'text-red-700 font-medium' : ''}">${s.onTime == null ? '-' : s.onTime + '%'}</td><td class="td text-right">${s.open}</td></tr>`).join('')}</tbody></table></div></div>
      </div>`;
  }

  delegate(root, 'click', { print: () => window.print(), preset: el => { st.p = el.dataset.p; if (st.p !== 'custom') [st.from, st.to] = range(st.p); load(); } });
  root.addEventListener('change', e => { if (e.target.id === 'rf' || e.target.id === 'rt') { st.from = $r('#rf').value; st.to = $r('#rt').value; st.p = 'custom'; if (st.from && st.to) load(); } });
  await load();
}
