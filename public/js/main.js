import { S, api, esc, icon, can, toast, fail, avatar, roleLabel, debounce, setUnauthorizedHandler, refreshAlertCounts, SEV, spinner, stageBadge, money, readForm, $ } from './core.js';

const app = document.getElementById('app');

const ROUTES = [
  [/^\/dashboard$/, () => import('./views/dashboard.js')],
  [/^\/orders$/, () => import('./views/orders.js')],
  [/^\/orders\/new$/, () => import('./views/orderForm.js')],
  [/^\/orders\/([\w]+)\/edit$/, () => import('./views/orderForm.js')],
  [/^\/orders\/([\w]+)\/print$/, () => import('./views/orderPrint.js')],
  [/^\/orders\/([\w]+)$/, () => import('./views/orderDetail.js')],
  [/^\/customers$/, () => import('./views/customers.js')],
  [/^\/customers\/([\w]+)$/, () => import('./views/customerDetail.js')],
  [/^\/schedule$/, () => import('./views/schedule.js')],
  [/^\/alerts$/, () => import('./views/alerts.js')],
  [/^\/inventory$/, () => import('./views/inventory.js')],
  [/^\/reports$/, () => import('./views/reports.js')],
  [/^\/team$/, () => import('./views/team.js')],
  [/^\/activity$/, () => import('./views/activity.js')],
  [/^\/settings$/, () => import('./views/settings.js')],
];

const NAV = [
  { to: '/dashboard', label: 'Dashboard', ic: 'grid', show: () => true },
  { to: '/orders', label: 'Orders', ic: 'clipboard', show: () => can('orders.write') || S.me.role === 'tailor' || can('finance.read') },
  { to: '/customers', label: 'Customers', ic: 'users', show: () => true },
  { to: '/schedule', label: 'Fittings', ic: 'calendar', show: () => true },
  { to: '/alerts', label: 'Alerts', ic: 'bell', badge: true, show: () => true },
  { to: '/inventory', label: 'Fabric stock', ic: 'cube', show: () => true },
  { to: '/reports', label: 'Reports', ic: 'chart', show: () => can('reports.read') },
  { to: '/team', label: 'Team', ic: 'user', show: () => true },
  { to: '/activity', label: 'Activity log', ic: 'history', show: () => can('audit.read') },
  { to: '/settings', label: 'Settings', ic: 'cog', show: () => can('settings.manage') },
];

const QUICK = [
  { to: '/dashboard', label: 'Home', ic: 'grid', show: () => true },
  { to: '/orders', label: 'Orders', ic: 'clipboard', show: () => can('orders.write') || S.me.role === 'tailor' || can('finance.read') },
  { to: '/schedule', label: 'Fittings', ic: 'calendar', show: () => true },
  { to: '/alerts', label: 'Alerts', ic: 'bell', badge: true, show: () => true },
];

let cleanup = null;
let pollTimer = null;

setUnauthorizedHandler(() => { if (S.me) { S.me = null; clearInterval(pollTimer); renderLogin('Your session has ended. Please sign in again.'); } });

/* ------------------------------------------------------------------ login */
function renderLogin(notice = '') {
  document.title = 'Sign in | TailorPro';
  const demo = [['neema', 'Owner', 'Full access, settings and reports'], ['joseph', 'Manager', 'Operations, finance and staff'], ['asha', 'Front desk', 'Orders, payments and customers'], ['hamisi', 'Tailor', 'Own jobs only, no prices']];
  app.innerHTML = `
  <div class="min-h-screen grid lg:grid-cols-2">
    <section class="hidden lg:flex flex-col justify-between bg-brand-900 text-white p-12">
      <div class="flex items-center gap-3"><span class="w-9 h-9 rounded bg-white/10 inline-flex items-center justify-center">${icon('scissors', 'w-5 h-5')}</span><span class="text-lg font-semibold tracking-tight">TailorPro</span></div>
      <div class="max-w-md">
        <h1 class="text-3xl font-semibold leading-tight text-white">Every order, fitting and payment in one place.</h1>
        <p class="mt-4 text-brand-200 text-base">Built around how tailoring shops really work: measure, cut, stitch, fit, finish, deliver. Nothing falls through the cracks, and late work is flagged before the customer asks.</p>
        <ul class="mt-8 space-y-3 text-brand-100 text-sm">
          ${['Overdue and at-risk alerts across the whole shop', 'Measurement profiles that follow the customer', 'Deposits, balances and mobile money in one ledger', 'Separate access for owner, front desk and tailors'].map(t => `<li class="flex gap-3"><span class="text-emerald-400">${icon('check', 'w-5 h-5')}</span>${t}</li>`).join('')}
        </ul>
      </div>
      <p class="text-xs text-brand-300">Demonstration environment. All data is sample data.</p>
    </section>
    <section class="flex items-center justify-center p-6 sm:p-12 bg-white">
      <div class="w-full max-w-sm">
        <div class="lg:hidden flex items-center gap-2 mb-8"><span class="w-8 h-8 rounded bg-brand-900 text-white inline-flex items-center justify-center">${icon('scissors', 'w-4 h-4')}</span><span class="font-semibold">TailorPro</span></div>
        <h2 class="text-2xl font-semibold">Sign in</h2>
        <p class="text-sm text-slate-500 mt-1">Use your staff account to open the shop dashboard.</p>
        ${notice ? `<div class="mt-4 text-sm bg-amber-50 text-amber-800 rounded px-3 py-2">${esc(notice)}</div>` : ''}
        <form id="loginForm" class="mt-6 space-y-4" novalidate>
          <div><label class="lbl" for="lu">Username</label><input id="lu" name="username" class="inp" autocomplete="username" autocapitalize="none" required></div>
          <div><label class="lbl" for="lp">Password</label><input id="lp" name="password" type="password" class="inp" autocomplete="current-password" required></div>
          <p id="loginErr" class="text-sm text-red-700 hidden" role="alert"></p>
          <button class="btn-primary w-full py-2.5" id="loginBtn">Sign in</button>
        </form>
        <div class="mt-8 border-t border-slate-200 pt-5">
          <p class="text-xs font-medium text-slate-500 uppercase tracking-wide">Demo accounts (password: demo1234)</p>
          <div class="mt-3 grid gap-2">
            ${demo.map(([u, r, d]) => `<button type="button" data-demo="${u}" class="text-left border border-slate-200 rounded px-3 py-2 hover:bg-slate-50 flex items-center justify-between gap-3"><span><span class="block text-sm font-medium text-slate-900">${r}</span><span class="block text-xs text-slate-500">${d}</span></span><span class="text-xs text-brand-600">${icon('chevR', 'w-4 h-4')}</span></button>`).join('')}
          </div>
        </div>
      </div>
    </section>
  </div>`;
  const form = $('#loginForm');
  const submit = async () => {
    const err = $('#loginErr'); err.classList.add('hidden'); const btn = $('#loginBtn'); btn.disabled = true; btn.textContent = 'Signing in...';
    try { await api.post('/auth/login', readForm(form)); await boot(); }
    catch (e) { err.textContent = e.message; err.classList.remove('hidden'); btn.disabled = false; btn.textContent = 'Sign in'; }
  };
  form.addEventListener('submit', e => { e.preventDefault(); submit(); });
  document.querySelectorAll('[data-demo]').forEach(b => b.onclick = () => { form.username.value = b.dataset.demo; form.password.value = 'demo1234'; submit(); });
}

/* ------------------------------------------------------------------ shell */
function renderShell() {
  const items = NAV.filter(n => n.show());
  app.innerHTML = `
  <div id="offline-bar" class="hidden fixed top-0 inset-x-0 z-[60] bg-amber-600 text-white text-sm text-center py-1.5 no-print">Connection lost. Retrying automatically. Your unsaved work stays on this screen.</div>
  <aside id="sidebar" class="no-print fixed inset-y-0 left-0 z-40 w-60 bg-brand-900 flex flex-col -translate-x-full lg:translate-x-0 transition-transform duration-200">
    <div class="h-14 px-5 flex items-center gap-3 border-b border-white/10 shrink-0">
      <span class="w-8 h-8 rounded bg-white/10 text-white inline-flex items-center justify-center">${icon('scissors', 'w-4 h-4')}</span>
      <div class="leading-tight"><div class="text-white font-semibold text-sm">TailorPro</div><div class="text-[11px] text-brand-300 truncate max-w-[140px]">${esc(S.cfg.shop.name)}</div></div>
    </div>
    <nav class="flex-1 overflow-y-auto p-3 space-y-0.5" aria-label="Main">
      ${items.map(n => `<a href="#${n.to}" data-nav="${n.to}" class="nav-link">${icon(n.ic)}<span class="flex-1">${n.label}</span>${n.badge ? `<span data-alert-count class="${S.alertCounts.total ? '' : 'hidden'} bg-red-600 text-white text-[11px] font-semibold rounded-full min-w-[20px] text-center px-1.5 py-0.5">${S.alertCounts.total}</span>` : ''}</a>`).join('')}
    </nav>
    <div class="p-3 border-t border-white/10 shrink-0">
      <div class="flex items-center gap-3 px-2 py-1.5">${avatar(S.me.name, S.me.color)}<div class="min-w-0 leading-tight"><div class="text-sm text-white truncate">${esc(S.me.name)}</div><div class="text-[11px] text-brand-300">${roleLabel(S.me.role)}</div></div></div>
      <button id="logoutBtn" class="nav-link w-full mt-1">${icon('logout')}Sign out</button>
    </div>
  </aside>
  <div id="scrim" class="hidden fixed inset-0 bg-slate-900/50 z-30 lg:hidden no-print"></div>
  <div class="lg:pl-60 min-h-screen flex flex-col">
    <header class="no-print sticky top-0 z-30 bg-white border-b border-slate-200 h-14 flex items-center gap-2 sm:gap-3 px-3 sm:px-6">
      <button id="menuBtn" class="lg:hidden p-2 -ml-2 text-slate-600" aria-label="Open menu">${icon('menu')}</button>
      <div class="relative flex-1 max-w-md">
        <span class="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">${icon('search', 'w-4 h-4')}</span>
        <input id="gsearch" class="inp pl-9" placeholder="Search orders, customers, phone" autocomplete="off" aria-label="Search">
        <div id="gresults" class="hidden absolute left-0 right-0 top-full mt-1 bg-white border border-slate-200 rounded-lg max-h-96 overflow-y-auto z-50"></div>
      </div>
      <div class="flex-1 hidden md:block"></div>
      ${can('orders.write') ? `<a href="#/orders/new" class="btn-primary hidden lg:inline-flex">${icon('plus', 'w-4 h-4')}New order</a>` : ''}
      <div class="relative">
        <button id="bellBtn" class="relative p-2 text-slate-600 hover:text-slate-900" aria-label="Alerts">${icon('bell')}<span data-alert-count class="${S.alertCounts.total ? '' : 'hidden'} absolute -top-0.5 -right-0.5 bg-red-600 text-white text-[10px] font-semibold rounded-full min-w-[18px] text-center px-1 py-px">${S.alertCounts.total}</span></button>
        <div id="bellPop" class="hidden absolute right-0 top-full mt-2 w-[22rem] max-w-[92vw] bg-white border border-slate-200 rounded-lg z-50"></div>
      </div>
    </header>
    <main id="view" class="flex-1 p-4 sm:p-6 pb-28 lg:pb-6 w-full max-w-[1400px] mx-auto" tabindex="-1"></main>
  </div>
  <nav class="no-print lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 grid grid-cols-5 pb-[env(safe-area-inset-bottom)]" aria-label="Quick navigation">
    ${QUICK.filter(q => q.show()).map(q => `<a href="#${q.to}" data-nav="${q.to}" class="bn-link">${icon(q.ic, 'w-5 h-5')}${q.badge ? `<span data-alert-count class="${S.alertCounts.total ? '' : 'hidden'} absolute top-1 left-1/2 ml-1.5 bg-red-600 text-white text-[10px] font-semibold rounded-full min-w-[16px] text-center px-1 leading-4">${S.alertCounts.total}</span>` : ''}<span>${q.label}</span></a>`).join('')}
    <button id="moreBtn" class="bn-link">${icon('menu', 'w-5 h-5')}<span>More</span></button>
  </nav>
  ${can('orders.write') ? `<a id="fab" href="#/orders/new" class="no-print lg:hidden fixed right-4 bottom-20 z-30 w-14 h-14 rounded-full bg-brand-700 text-white shadow-lg flex items-center justify-center active:bg-brand-800 mb-[env(safe-area-inset-bottom)]" aria-label="New order">${icon('plus', 'w-6 h-6')}</a>` : ''}`;

  const sb = $('#sidebar'), scrim = $('#scrim');
  const closeNav = () => { sb.classList.add('-translate-x-full'); scrim.classList.add('hidden'); };
  const openNav = () => { sb.classList.remove('-translate-x-full'); scrim.classList.remove('hidden'); };
  $('#menuBtn').onclick = openNav; $('#moreBtn').onclick = openNav;
  scrim.onclick = closeNav; sb.addEventListener('click', e => { if (e.target.closest('a')) closeNav(); });
  $('#logoutBtn').onclick = async () => { try { await api.post('/auth/logout'); } catch (_) {} S.me = null; clearInterval(pollTimer); location.hash = ''; renderLogin(); };
  setupSearch(); setupBell();
}

function setupSearch() {
  const inp = $('#gsearch'), box = $('#gresults');
  const run = debounce(async () => {
    const q = inp.value.trim(); if (q.length < 2) { box.classList.add('hidden'); return; }
    try {
      const r = await api.get('/search?q=' + encodeURIComponent(q));
      const rows = [
        ...r.orders.map(o => `<a href="#/orders/${o.id}" class="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-slate-50"><span class="min-w-0"><span class="block text-sm font-medium">${o.ref} <span class="font-normal text-slate-500">${esc(o.customerName)}</span></span><span class="block text-xs text-slate-500 truncate">${esc(o.items.map(i => i.garmentName).join(', '))}</span></span>${stageBadge(o.stage)}</a>`),
        ...r.customers.map(c => `<a href="#/customers/${c.id}" class="flex items-center gap-3 px-4 py-2.5 hover:bg-slate-50">${avatar(c.name, '#64748b', 'w-7 h-7 text-[11px]')}<span class="min-w-0"><span class="block text-sm font-medium">${esc(c.name)}</span><span class="block text-xs text-slate-500">${esc(c.phone)}</span></span></a>`),
      ];
      box.innerHTML = rows.length ? `<div class="divide-y divide-slate-100">${rows.join('')}</div>` : '<p class="px-4 py-4 text-sm text-slate-500">No matches.</p>';
      box.classList.remove('hidden');
    } catch (_) {}
  }, 220);
  inp.addEventListener('input', run);
  inp.addEventListener('keydown', e => { if (e.key === 'Escape') { box.classList.add('hidden'); inp.blur(); } });
  box.addEventListener('click', e => { if (e.target.closest('a')) { box.classList.add('hidden'); inp.value = ''; } });
  document.addEventListener('click', e => { if (!e.target.closest('#gsearch') && !e.target.closest('#gresults')) box.classList.add('hidden'); });
}

function setupBell() {
  const btn = $('#bellBtn'), pop = $('#bellPop');
  btn.onclick = async e => {
    e.stopPropagation();
    if (!pop.classList.contains('hidden')) { pop.classList.add('hidden'); return; }
    pop.innerHTML = '<p class="p-4 text-sm text-slate-500">Loading...</p>'; pop.classList.remove('hidden');
    const r = await refreshAlertCounts(); if (!r) { pop.innerHTML = '<p class="p-4 text-sm text-slate-500">Could not load alerts.</p>'; return; }
    const top = r.alerts.slice(0, 6);
    pop.innerHTML = `<div class="px-4 py-3 border-b border-slate-200 flex items-center justify-between"><span class="text-sm font-semibold">Alerts</span><span class="text-xs text-slate-500">${r.counts.critical} critical · ${r.counts.warning} warnings</span></div>
      ${top.length ? `<div class="divide-y divide-slate-100 max-h-80 overflow-y-auto">${top.map(a => `<a href="#${a.orderId ? '/orders/' + a.orderId : '/alerts'}" class="flex gap-3 px-4 py-2.5 hover:bg-slate-50"><span class="mt-1.5 w-2 h-2 rounded-full shrink-0 ${SEV[a.severity].dot}"></span><span class="min-w-0"><span class="block text-sm text-slate-900">${esc(a.title)}</span><span class="block text-xs text-slate-500 truncate">${esc(a.detail)}</span></span></a>`).join('')}</div>` : '<p class="p-6 text-center text-sm text-slate-500">All clear. Nothing needs attention.</p>'}
      <a href="#/alerts" class="block text-center text-sm text-brand-700 font-medium py-2.5 border-t border-slate-200 hover:bg-slate-50">View all alerts</a>`;
  };
  document.addEventListener('click', e => { if (!e.target.closest('#bellPop') && !e.target.closest('#bellBtn')) pop.classList.add('hidden'); });
  pop.addEventListener('click', e => { if (e.target.closest('a')) pop.classList.add('hidden'); });
}

/* ------------------------------------------------------------------ router */
async function route() {
  if (!S.me) return;
  if (cleanup) { try { cleanup(); } catch (_) {} cleanup = null; }
  const path = (location.hash.replace(/^#/, '') || '/dashboard').split('?')[0];
  const view = $('#view');
  let hit = null;
  for (const [re, loader] of ROUTES) { const m = path.match(re); if (m) { hit = { loader, params: m.slice(1), path }; break; } }
  document.querySelectorAll('[data-nav]').forEach(a => a.classList.toggle('active', path === a.dataset.nav || path.startsWith(a.dataset.nav + '/')));
  const fab = $('#fab'); if (fab) fab.classList.toggle('hidden', /^\/orders\/(new|[^/]+\/edit)$/.test(path));
  if (!hit) { view.innerHTML = `<div class="card card-pad text-center py-16"><p class="font-medium">Page not found</p><a href="#/dashboard" class="btn-primary mt-4">Go to dashboard</a></div>`; return; }
  view.innerHTML = spinner();
  try {
    const mod = await hit.loader();
    const token = ++route.n;
    const result = await mod.default(view, hit.params, { path: hit.path, query: new URLSearchParams((location.hash.split('?')[1]) || '') });
    if (token === route.n && typeof result === 'function') cleanup = result;
    window.scrollTo(0, 0);
  } catch (e) {
    if (e.status === 401) return;
    view.innerHTML = `<div class="card card-pad text-center py-16"><p class="font-medium text-slate-800">${e.status === 403 ? 'You do not have access to this page' : e.status === 404 ? 'Not found' : 'This page could not be loaded'}</p><p class="text-sm text-slate-500 mt-1">${esc(e.message)}</p><a href="#/dashboard" class="btn-ghost mt-4">Back to dashboard</a></div>`;
  }
}
route.n = 0;

/* ------------------------------------------------------------------ boot */
async function boot() {
  try { const sess = await api.get('/session'); if (!sess.authenticated) return renderLogin(); S.cfg = await api.get('/bootstrap'); }
  catch (e) { if (e.status === 401) return renderLogin(); app.innerHTML = `<div class="min-h-screen flex items-center justify-center p-6"><div class="text-center"><p class="font-medium">Cannot reach the server</p><p class="text-sm text-slate-500 mt-1">${esc(e.message)}</p><button class="btn-primary mt-4" id="retryBtn">Try again</button></div></div>`; $('#retryBtn').onclick = () => location.reload(); return; }
  S.me = S.cfg.me; S.can = S.cfg.can; S.alertCounts = S.cfg.alertCounts;
  document.title = `${S.cfg.shop.name} | TailorPro`;
  renderShell();
  if (!location.hash) location.hash = '#/dashboard';
  route();
  clearInterval(pollTimer);
  pollTimer = setInterval(refreshAlertCounts, 60000);
}

window.addEventListener('hashchange', route);
window.addEventListener('tp:reconnected', () => { toast('Back online'); route(); refreshAlertCounts(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.me) refreshAlertCounts(); });
boot();
