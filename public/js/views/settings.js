import { S, api, esc, icon, money, fmtDateTime, pageHead, delegate, toast, fail, confirmBox, readForm } from '../core.js';
import { TEMPLATE_LABELS } from './shared.js';

const TABS = [['shop', 'Shop'], ['rules', 'Alerts and policies'], ['prices', 'Price list'], ['messages', 'Messages'], ['data', 'Data and backups'], ['api', 'API']];
const RULES = [
  ['atRiskDays', 'At-risk window (days)', 'Warn when an order is due within this many days but has not reached Fitting.'],
  ['unclaimedWarnDays', 'Collection reminder after (days)', 'Ready orders waiting longer than this raise a warning.'],
  ['unclaimedCriticalDays', 'Unclaimed garment after (days)', 'Ready orders waiting longer than this become critical.'],
  ['stalledDays', 'Stalled job after (days)', 'No stage change for this long raises a notice.'],
  ['overloadOpen', 'Workload limit (open jobs per person)', 'Notice when someone holds this many open jobs.'],
];

export default async function (root) {
  let tab = 'shop'; let s = await api.get('/settings'); let docs = null; let backups = [];

  async function paint() {
    root.innerHTML = `${pageHead('Settings', 'Configure the shop, alert rules, prices and data safety.')}
      <div class="border-b border-slate-200 mb-5 flex flex-wrap gap-x-1" role="tablist">${TABS.map(([k, l]) => `<button class="tab whitespace-nowrap ${tab === k ? 'active' : ''}" data-a="tab" data-k="${k}" role="tab" aria-selected="${tab === k}">${l}</button>`).join('')}</div>
      <div id="pane" class="max-w-4xl"></div>`;
    const pane = root.querySelector('#pane');
    if (tab === 'shop') pane.innerHTML = shop();
    if (tab === 'rules') pane.innerHTML = rules();
    if (tab === 'prices') pane.innerHTML = prices();
    if (tab === 'messages') pane.innerHTML = messages();
    if (tab === 'data') { pane.innerHTML = '<p class="text-sm text-slate-500">Loading...</p>'; backups = (await api.get('/backups')).backups; pane.innerHTML = data(); }
    if (tab === 'api') { if (!docs) docs = await api.get('/docs'); pane.innerHTML = apiPane(); }
  }

  const saveBar = () => `<div class="mt-5"><button class="btn-primary" data-a="save">Save changes</button></div>`;
  const field = (l, n, v, extra = '') => `<div><label class="lbl" for="s-${n}">${l}</label><input id="s-${n}" name="${n}" class="inp" value="${esc(v)}" ${extra}></div>`;

  const shop = () => `<form id="sf" class="card card-pad"><h2 class="card-title mb-4">Shop details</h2><p class="text-xs text-slate-500 -mt-2 mb-4">Shown on claim tickets and customer messages.</p><div class="grid sm:grid-cols-2 gap-4">
    ${field('Shop name', 'name', s.shop.name)}${field('Tagline', 'tagline', s.shop.tagline)}${field('Phone', 'phone', s.shop.phone)}${field('Email', 'email', s.shop.email)}${field('Address', 'address', s.shop.address)}${field('Tax ID (TIN)', 'tin', s.shop.tin)}</div>${saveBar()}</form>`;

  const rules = () => `<form id="sf" class="space-y-5">
    <div class="card card-pad"><h2 class="card-title mb-1">Alert rules</h2><p class="text-xs text-slate-500 mb-4">Overdue, due-today and missed-fitting alerts are always on. These thresholds control the rest.</p><div class="space-y-4">${RULES.map(([k, l, h]) => `<div class="grid sm:grid-cols-[1fr_120px] gap-2 items-center"><div><label class="text-sm font-medium text-slate-800" for="r-${k}">${l}</label><p class="text-xs text-slate-500">${h}</p></div><input id="r-${k}" name="rule_${k}" type="number" min="0" max="365" class="inp" value="${s.alertRules[k]}"></div>`).join('')}</div></div>
    <div class="card card-pad"><h2 class="card-title mb-1">Business policies</h2><p class="text-xs text-slate-500 mb-4">Applied to new orders, delivery and claim tickets.</p><div class="space-y-4">
      <div class="grid sm:grid-cols-[1fr_120px] gap-2 items-center"><div><label class="text-sm font-medium text-slate-800" for="p-dep">Minimum deposit (% of total)</label><p class="text-xs text-slate-500">Orders below this raise a notice once work starts.</p></div><input id="p-dep" name="pol_minDepositPct" type="number" min="0" max="100" class="inp" value="${s.policies.minDepositPct}"></div>
      <div class="grid sm:grid-cols-[1fr_120px] gap-2 items-center"><div><label class="text-sm font-medium text-slate-800" for="p-sto">Storage period (days)</label><p class="text-xs text-slate-500">Printed on the claim ticket as the unclaimed-garment policy.</p></div><input id="p-sto" name="pol_storageDays" type="number" min="1" class="inp" value="${s.policies.storageDays}"></div>
      <label class="flex items-start gap-3 text-sm"><input type="checkbox" name="pol_full" class="mt-0.5 rounded border-slate-300" ${s.policies.requireFullPaymentOnDelivery ? 'checked' : ''}><span><span class="font-medium text-slate-800">Require full payment before delivery</span><span class="block text-xs text-slate-500">Only a manager can override this when handing over a garment.</span></span></label></div></div>${saveBar()}</form>`;

  const prices = () => `<form id="sf" class="card overflow-hidden"><div class="card-head"><h2 class="card-title">Price list and lead times</h2><p class="text-xs text-slate-500">Default price when adding a garment to an order, and the standard days to complete it (used to suggest due dates).</p></div>
    <div><table class="w-full text-sm"><thead><tr><th class="th">Garment</th><th class="th w-28 sm:w-40">Price (TSh)</th><th class="th w-20 sm:w-32">Lead (days)</th></tr></thead><tbody>${s.garments.map(g => `<tr><td class="td font-medium">${esc(g.name)}</td><td class="td"><input name="gp_${g.id}" type="number" min="0" step="500" class="inp py-1.5" value="${g.price}" aria-label="Price for ${esc(g.name)}"></td><td class="td"><input name="gd_${g.id}" type="number" min="0" class="inp py-1.5" value="${g.days}" aria-label="Lead time for ${esc(g.name)}"></td></tr>`).join('')}</tbody></table></div><div class="p-5 pt-0">${saveBar()}</div></form>`;

  const messages = () => `<form id="sf" class="card card-pad"><h2 class="card-title mb-1">Customer message templates</h2><p class="text-xs text-slate-500 mb-4">Variables: <code class="bg-slate-100 px-1 rounded">{name}</code> <code class="bg-slate-100 px-1 rounded">{order}</code> <code class="bg-slate-100 px-1 rounded">{items}</code> <code class="bg-slate-100 px-1 rounded">{due}</code> <code class="bg-slate-100 px-1 rounded">{balance}</code> <code class="bg-slate-100 px-1 rounded">{date}</code> <code class="bg-slate-100 px-1 rounded">{time}</code> <code class="bg-slate-100 px-1 rounded">{days}</code> <code class="bg-slate-100 px-1 rounded">{shop}</code> <code class="bg-slate-100 px-1 rounded">{phone}</code></p><div class="space-y-4">${Object.entries(s.templates).map(([k, v]) => `<div><label class="lbl" for="t-${k}">${TEMPLATE_LABELS[k] || k}</label><textarea id="t-${k}" name="tpl_${k}" rows="2" maxlength="480" class="inp">${esc(v)}</textarea></div>`).join('')}</div>${saveBar()}</form>`;

  const data = () => `<div class="space-y-5">
    <div class="card card-pad"><h2 class="card-title">Data safety</h2>
      <ul class="text-sm text-slate-600 mt-2 space-y-1.5 list-disc pl-5"><li>Every save is written atomically, so a crash cannot corrupt the data file.</li><li>A snapshot is taken at start-up, every 6 hours and every 40 changes. The latest 14 are kept.</li><li>If the main data file is ever unreadable, the system restores the newest snapshot by itself.</li><li>The production version replaces this with a replicated database and off-site backups.</li></ul>
      <div class="flex flex-wrap gap-2 mt-4"><button class="btn-primary" data-a="snap">Create backup now</button><a class="btn-ghost" href="/api/backups/export" download>${icon('download', 'w-4 h-4')}Download full export</a><label class="btn-ghost cursor-pointer">${icon('refresh', 'w-4 h-4')}Restore from file<input type="file" accept="application/json" class="sr-only" id="restoreFile"></label></div></div>
    <div class="card overflow-hidden"><div class="card-head"><h2 class="card-title">Snapshots</h2></div>
      ${backups.length ? `<ul class="divide-y divide-slate-100">${backups.map(b => `<li class="px-5 py-3 flex flex-wrap items-center justify-between gap-2"><div><p class="text-sm font-medium">${fmtDateTime(b.at)}</p><p class="text-xs text-slate-500">${esc(b.file.replace(/^backup-|\.json$/g, ''))} · ${(b.size / 1024).toFixed(0)} KB</p></div><div class="flex gap-2"><a class="btn-ghost btn-sm" href="/api/backups/${encodeURIComponent(b.file)}">Download</a><button class="btn-danger btn-sm" data-a="restore" data-f="${esc(b.file)}">Restore</button></div></li>`).join('')}</ul>` : '<p class="p-5 text-sm text-slate-500">No snapshots yet.</p>'}</div></div>`;

  const apiPane = () => `<div class="space-y-5">
    <div class="card card-pad"><h2 class="card-title">API access</h2><p class="text-sm text-slate-600 mt-1">Connect accounting, a website order-status page, or an SMS gateway. The key grants read-only access to orders, customers and reports.</p>
      <label class="lbl mt-4" for="akey">API key</label><div class="flex gap-2"><input id="akey" class="inp font-mono text-xs" readonly value="${esc(s.apiKey)}"><button class="btn-ghost" data-a="copykey">Copy</button><button class="btn-danger" data-a="newkey">Regenerate</button></div>
      <pre class="mt-4 bg-slate-900 text-slate-100 rounded p-4 text-xs whitespace-pre-wrap break-all">curl ${location.origin}/api/orders?status=overdue \\\n  -H "X-API-Key: ${esc(s.apiKey)}"</pre></div>
    ${docs.groups.map(g => `<div class="card overflow-hidden"><div class="card-head"><h3 class="card-title">${g.name}</h3></div><ul class="divide-y divide-slate-100">${g.items.map(([m, p, d]) => `<li class="px-5 py-2.5 flex flex-wrap gap-x-4 gap-y-1 text-sm"><span class="flex items-center gap-2 shrink-0 w-56"><span class="badge font-mono ${m === 'GET' ? 'bg-sky-50 text-sky-700' : m === 'POST' ? 'bg-emerald-50 text-emerald-700' : m === 'PATCH' ? 'bg-amber-50 text-amber-800' : 'bg-red-50 text-red-700'}">${m}</span><code class="text-xs">${esc(p)}</code></span><span class="text-slate-600 flex-1 min-w-[220px]">${esc(d)}</span></li>`).join('')}</ul></div>`).join('')}</div>`;

  async function save() {
    const f = readForm(root.querySelector('#sf')); let body = {};
    if (tab === 'shop') body = { shop: f };
    if (tab === 'rules') { body = { alertRules: {}, policies: { minDepositPct: f.pol_minDepositPct, storageDays: f.pol_storageDays, requireFullPaymentOnDelivery: f.pol_full === 'on' } }; RULES.forEach(([k]) => { body.alertRules[k] = f['rule_' + k]; }); }
    if (tab === 'prices') body = { garments: s.garments.map(g => ({ id: g.id, price: f['gp_' + g.id], days: f['gd_' + g.id] })) };
    if (tab === 'messages') { body = { templates: {} }; Object.keys(s.templates).forEach(k => { body.templates[k] = f['tpl_' + k]; }); }
    try { await api.patch('/settings', body); toast('Settings saved'); s = await api.get('/settings'); const b = await api.get('/bootstrap'); Object.assign(S.cfg, { shop: b.shop, policies: b.policies, garments: b.garments, templates: b.templates }); } catch (e) { fail(e); }
  }

  delegate(root, 'click', {
    tab: el => { tab = el.dataset.k; paint(); },
    save,
    snap: async () => { try { await api.post('/backups'); toast('Backup created'); paint(); } catch (e) { fail(e); } },
    restore: async el => { if (!(await confirmBox({ title: 'Restore this snapshot?', message: 'All current data will be replaced by this snapshot. A safety copy of the current data is taken first.', confirmText: 'Restore', danger: true }))) return; try { const r = await api.post('/backups/restore', { file: el.dataset.f }); toast(`Restored ${r.orders} orders`); setTimeout(() => location.reload(), 600); } catch (e) { fail(e); } },
    copykey: async () => { try { await navigator.clipboard.writeText(s.apiKey); toast('API key copied'); } catch (_) { root.querySelector('#akey').select(); toast('Press Ctrl+C to copy'); } },
    newkey: async () => { if (!(await confirmBox({ title: 'Regenerate API key?', message: 'Any system using the current key will stop working until updated.', confirmText: 'Regenerate', danger: true }))) return; try { const r = await api.post('/settings/api-key'); s.apiKey = r.apiKey; paint(); toast('New key created'); } catch (e) { fail(e); } },
  });
  root.addEventListener('change', async e => {
    if (e.target.id !== 'restoreFile' || !e.target.files[0]) return;
    try {
      const data = JSON.parse(await e.target.files[0].text());
      if (!(await confirmBox({ title: 'Restore from this file?', message: `The file contains ${data.orders ? data.orders.length : 0} orders. Current data will be replaced after a safety snapshot.`, confirmText: 'Restore', danger: true }))) return;
      const r = await api.post('/backups/restore', { data }); toast(`Restored ${r.orders} orders`); setTimeout(() => location.reload(), 600);
    } catch (err) { toast(err.message || 'That file could not be read', 'err'); }
  });
  await paint();
}
