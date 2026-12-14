import { S, api, esc, icon, can, money, moneyShort, fmtDay, fmtShort, stageBadge, dueBadge, avatar, SEV, STAGE_BAR, empty, garmentSummary, pageHead, plural, refreshAlertCounts } from '../core.js';

const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };

const TONES = {
  bad: { box: 'bg-red-600/75 border-red-600/75', chip: 'bg-white/25 text-white', num: 'text-white', lbl: 'text-white/90', hint: 'text-white/80' },
  warn: { box: 'bg-amber-600/75 border-amber-600/75', chip: 'bg-white/25 text-white', num: 'text-white', lbl: 'text-white/90', hint: 'text-white/80' },
  ok: { box: 'bg-emerald-600/75 border-emerald-600/75', chip: 'bg-white/25 text-white', num: 'text-white', lbl: 'text-white/90', hint: 'text-white/80' },
  info: { box: 'bg-sky-600/75 border-sky-600/75', chip: 'bg-white/25 text-white', num: 'text-white', lbl: 'text-white/90', hint: 'text-white/80' },
  brand: { box: 'bg-brand-600/75 border-brand-600/75', chip: 'bg-white/25 text-white', num: 'text-white', lbl: 'text-white/90', hint: 'text-white/80' },
};
const kpi = (label, value, { tone = 'brand', ic = 'clipboard', href = '', hint = '' } = {}) => {
  const t = TONES[tone] || TONES.brand;
  const inner = `<div class="flex items-start justify-between gap-2"><p class="text-xs font-medium ${t.lbl}">${label}</p><span class="w-8 h-8 rounded inline-flex items-center justify-center shrink-0 ${t.chip}">${icon(ic, 'w-4 h-4')}</span></div><p class="mt-2 text-xl font-semibold tracking-tight whitespace-nowrap ${t.num}">${value}</p>${hint ? `<p class="text-xs mt-0.5 ${t.hint}">${hint}</p>` : ''}`;
  const cls = `rounded-lg border shadow-sm p-4 block ${t.box}`;
  return href ? `<a href="${href}" class="${cls} hover:shadow-md">${inner}</a>` : `<div class="${cls}">${inner}</div>`;
};

export default async function (root) {
  const d = await api.get('/dashboard');
  const k = d.kpis; const fin = can('finance.read');
  const isTailor = S.me.role === 'tailor';
  S.alertCounts = d.alerts.counts; refreshAlertCounts();

  const attentionRows = d.attention.map(o => `
    <a href="#/orders/${o.id}" class="flex items-center gap-3 px-4 py-3 hover:bg-slate-50 border-b border-slate-100 last:border-0">
      <div class="min-w-0 flex-1"><p class="text-sm font-medium text-slate-900">${o.ref} <span class="font-normal text-slate-600">${esc(o.customerName)}</span></p>
      <p class="text-xs text-slate-500 truncate">${esc(garmentSummary(o.items))} · ${o.assigneeName ? esc(o.assigneeName) : '<span class="text-amber-700">Unassigned</span>'}</p></div>
      <div class="hidden sm:block">${stageBadge(o.stage)}</div><div class="text-right shrink-0">${dueBadge(o)}</div></a>`).join('');

  const mineRows = d.mine.slice(0, 8).map(o => `
    <a href="#/orders/${o.id}" class="flex items-center gap-3 px-4 py-3 hover:bg-slate-50 border-b border-slate-100 last:border-0">
      <div class="min-w-0 flex-1"><p class="text-sm font-medium text-slate-900">${o.ref} <span class="font-normal text-slate-600">${esc(o.customerName)}</span></p><p class="text-xs text-slate-500 truncate">${esc(garmentSummary(o.items))} · due ${fmtShort(o.dueDate)}</p></div>
      ${stageBadge(o.stage)}<div class="shrink-0 w-24 text-right">${dueBadge(o)}</div></a>`).join('');

  const card = (title, right, inner, cls = '') => `<div class="card flex flex-col min-w-0 ${cls}"><div class="card-head flex items-center justify-between gap-3"><h2 class="card-title">${title}</h2>${right || ''}</div><div class="flex-1">${inner}</div></div>`;
  const link = (href, t) => `<a href="${href}" class="text-sm text-brand-700 hover:underline whitespace-nowrap">${t}</a>`;

  const workload = d.workload.map(w => {
    const max = Math.max(1, ...d.workload.map(x => x.open));
    return `<div class="px-5 py-3.5 flex items-center gap-4 border-b border-slate-100 last:border-0">${avatar(w.name, w.color)}<div class="min-w-0 w-32 sm:w-40 shrink-0"><p class="text-sm font-medium truncate">${esc(w.name)}</p><p class="text-xs text-slate-500 truncate">${esc(w.title)}</p></div>
      <div class="flex-1 min-w-0 hidden sm:block"><div class="flex h-2.5 rounded-full bg-slate-100 overflow-hidden" style="width:${Math.max(8, w.open / max * 100)}%">${w.stages.map((n, i) => n ? `<span class="${STAGE_BAR[i]}" style="width:${n / w.open * 100}%" title="${S.cfg.stages[i].name}: ${n}"></span>` : '').join('')}</div></div>
      <div class="text-right text-sm shrink-0 ml-auto"><span class="font-semibold">${w.open}</span> <span class="text-slate-500">open</span>${w.overdue ? `<span class="badge bg-red-50 text-red-700 ml-2">${w.overdue} late</span>` : ''}</div></div>`;
  }).join('') || empty('No staff yet');

  const alertsList = d.alerts.top.length ? d.alerts.top.map(a => `<a href="#${a.orderId ? '/orders/' + a.orderId : '/inventory'}" class="flex gap-3 px-5 py-3 hover:bg-slate-50 border-b border-slate-100 last:border-0"><span class="mt-1.5 w-2 h-2 rounded-full shrink-0 ${SEV[a.severity].dot}"></span><div class="min-w-0"><p class="text-sm text-slate-900">${esc(a.title)}</p><p class="text-xs text-slate-500 truncate">${esc(a.detail)}</p></div></a>`).join('') : empty('All clear');
  const c = d.alerts.counts;
  const alertSummary = `<div class="px-5 py-3 border-b border-slate-100 flex flex-wrap gap-2 text-xs"><span class="badge ${SEV.critical.badge}">${c.critical} critical</span><span class="badge ${SEV.warning.badge}">${c.warning} warnings</span><span class="badge ${SEV.info.badge}">${c.info} notices</span></div>`;

  const fittings = d.fittings.length ? d.fittings.map(f => `<a href="#/orders/${f.orderId}" class="flex gap-3 px-5 py-3 hover:bg-slate-50 border-b border-slate-100 last:border-0"><div class="w-14 shrink-0"><p class="text-sm font-semibold">${f.time}</p><p class="text-[11px] text-slate-500">${f.date === d.today ? 'Today' : 'Tomorrow'}</p></div><div class="min-w-0"><p class="text-sm font-medium truncate">${esc(f.customerName)}</p><p class="text-xs text-slate-500 truncate">${f.ref} · ${esc(f.type)}</p></div></a>`).join('') : empty('No fittings booked');

  const payments = d.recentPayments.length ? d.recentPayments.slice(0, 4).map(p => `<a href="#/orders/${p.orderId}" class="flex items-center justify-between gap-3 px-5 py-3 hover:bg-slate-50 border-b border-slate-100 last:border-0"><div class="min-w-0"><p class="text-sm font-medium truncate">${esc(p.customerName)}</p><p class="text-xs text-slate-500">${p.ref} · ${esc(p.method)} · ${fmtShort(p.at)}</p></div><span class="text-sm font-semibold ${p.kind === 'refund' ? 'text-red-700' : 'text-emerald-700'}">${p.kind === 'refund' ? '-' : '+'}${money(p.amount)}</span></a>`).join('') : empty('No payments yet');

  const stock = d.lowStock.length ? d.lowStock.map(f => `<div class="flex items-center justify-between px-5 py-3 border-b border-slate-100 last:border-0 text-sm"><span class="truncate pr-3">${esc(f.name)}</span><span class="font-medium ${f.stock <= f.reorderLevel / 2 ? 'text-red-700' : 'text-amber-700'} shrink-0">${f.stock} of ${f.reorderLevel} ${f.unit}</span></div>`).join('') : empty('Stock levels are healthy');

  root.innerHTML = `
    ${pageHead(`${greeting()}, ${esc(S.me.name.split(' ')[0])}`, `${fmtDay(d.today)} · ${esc(S.cfg.shop.name)}`, can('orders.write') ? `<a href="#/orders/new" class="btn-primary">${icon('plus', 'w-4 h-4')}New order</a>` : '')}

    <div class="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-3">
      ${kpi('Active orders', k.active, { tone: 'info', ic: 'clipboard', href: '#/orders?status=active' })}
      ${kpi('Overdue', k.overdue, { tone: k.overdue ? 'bad' : 'ok', ic: 'warn', href: '#/orders?status=overdue', hint: k.overdue ? 'Needs action' : 'On schedule' })}
      ${kpi('Due today', k.dueToday, { tone: k.dueToday ? 'warn' : 'brand', ic: 'clock', href: '#/orders?status=today' })}
      ${kpi('Ready to collect', k.ready, { tone: 'ok', ic: 'check', href: '#/orders?status=ready' })}
      ${fin ? kpi('Outstanding', moneyShort(k.outstanding), { tone: k.outstanding ? 'bad' : 'ok', ic: 'cash', href: '#/orders?status=unpaid', hint: 'Unpaid balances' }) : kpi('Due this week', k.dueWeek, { tone: 'warn', ic: 'calendar', href: '#/orders?status=week' })}
      ${fin ? kpi('Revenue (month)', moneyShort(k.revenueMonth), { tone: 'brand', ic: 'chart', hint: `Today ${moneyShort(k.revenueToday)}` }) : kpi('Delivered (month)', k.deliveredMonth, { tone: 'brand', ic: 'check' })}
      ${kpi('On-time rate', k.onTimeRate == null ? '-' : k.onTimeRate + '%', { tone: k.onTimeRate == null ? 'brand' : k.onTimeRate >= 85 ? 'ok' : k.onTimeRate >= 65 ? 'warn' : 'bad', ic: 'history', hint: 'Last 30 days' })}
    </div>

    <div class="card mt-4">
      <div class="grid grid-cols-3 md:grid-cols-6 gap-px bg-slate-200 rounded-lg overflow-hidden">
        ${d.pipeline.map(s => `<a href="#/orders?stage=${s.id}" class="bg-white px-4 py-3 hover:bg-slate-50 flex items-center justify-between"><span class="flex items-center gap-2"><span class="w-2 h-2 rounded-full ${STAGE_BAR[s.id]}"></span><span class="text-xs font-medium text-slate-500">${s.name}</span></span><span class="text-lg font-semibold">${s.count}</span></a>`).join('')}
      </div>
    </div>

    ${isTailor ? `<div class="mt-4">${card('My jobs', `<span class="text-xs text-slate-500">${d.mine.length} open</span>`, mineRows || empty('No jobs assigned to you', 'New work will appear here.'))}</div>` : ''}

    <div class="grid grid-cols-1 lg:grid-cols-3 gap-4 mt-4">
      ${card('Needs attention today', link('#/orders?status=overdue', 'All overdue'), attentionRows || empty('Nothing overdue or due today', 'The shop is on schedule.'), 'lg:col-span-2')}
      ${card('Alerts', link('#/alerts', `View all (${c.total})`), alertSummary + alertsList)}
      ${card('Team workload', `<span class="text-xs text-slate-500">Open jobs by stage</span>`, workload, 'lg:col-span-2')}
      ${card('Fittings: today and tomorrow', link('#/schedule', 'Calendar'), fittings)}
      ${fin ? card('Recent payments', '', payments, 'lg:col-span-2') : ''}
      ${card('Low fabric stock', link('#/inventory', 'Stock'), stock, fin ? '' : 'lg:col-span-3')}
    </div>`;
}
