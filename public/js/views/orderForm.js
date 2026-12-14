import { S, api, esc, icon, can, money, todayISO, addDays, fmtDate, toast, fail, debounce, delegate, pageHead, avatar, spinner } from '../core.js';

export default async function (root, params, ctx) {
  const editId = params[0] || null;
  const cfg = S.cfg;
  const [inv, existing] = await Promise.all([
    api.get('/inventory').catch(() => ({ fabrics: [] })),
    editId ? api.get('/orders/' + editId) : null,
  ]);
  const fabrics = inv.fabrics;
  const catalog = Object.fromEntries(cfg.garments.map(g => [g.id, g]));
  const mLabel = Object.fromEntries(cfg.measureFields.map(f => [f.key, f.label]));

  const blankItem = (gid = cfg.garments[0].id) => ({ key: Math.random().toString(36).slice(2), garment: gid, qty: 1, price: catalog[gid].price, fabricId: '', fabric: '', fabricUsed: '', style: '', m: {}, open: false, priceTouched: false });
  const st = {
    mode: 'existing', customer: null, profiles: [], newC: { name: '', phone: '', email: '', address: '' },
    type: 'bespoke', priority: 'normal', orderDate: todayISO(), dueDate: '', dueTouched: false, assigneeId: '', discount: 0,
    dep: { amount: '', method: 'Cash', ref: '' }, notes: '', saveM: true, items: [blankItem()], rev: null, saving: false,
  };
  if (existing) {
    const o = existing.order;
    if (o.stage === 6) throw Object.assign(new Error('Delivered orders are locked and cannot be edited.'), { status: 409 });
    Object.assign(st, { mode: 'existing', customer: o.customer, type: o.type, priority: o.priority, orderDate: o.orderDate, dueDate: o.dueDate, dueTouched: true, assigneeId: o.assigneeId || '', discount: o.discount || 0, rev: o.rev });
    st.items = o.items.map(i => ({ key: i.id, id: i.id, garment: i.garment, qty: i.qty, price: i.price, fabricId: i.fabricId || '', fabric: i.fabric || '', fabricUsed: i.fabricUsed || '', style: i.style || '', m: { ...i.m }, open: false, priceTouched: true, fabricDeducted: i.fabricDeducted }));
    st.paid = o.paid; st.ref = o.ref;
  }

  const lead = () => Math.max(...st.items.map(i => catalog[i.garment].days));
  const suggestedDue = () => { const base = Math.max(1, st.priority === 'rush' ? Math.ceil(lead() * 0.6) : lead()); return addDays(st.orderDate, base); };
  if (!st.dueDate) st.dueDate = suggestedDue();

  const subtotal = () => st.items.reduce((s, i) => s + (Number(i.price) || 0) * (Number(i.qty) || 0), 0);
  const total = () => Math.max(0, subtotal() - (Number(st.discount) || 0));

  async function loadProfiles(id) { try { const r = await api.get('/customers/' + id); st.profiles = r.customer.measurements || []; } catch (_) { st.profiles = []; } }
  const fillFromProfiles = (it, only) => {
    const keys = catalog[it.garment].fields;
    const list = only ? st.profiles.filter(p => p.id === only) : st.profiles;
    keys.forEach(k => { if (only || !it.m[k]) { const p = list.find(pr => pr.values[k]); if (p) it.m[k] = p.values[k]; } });
  };
  const preC = !existing && ctx && ctx.query.get('customer');
  if (preC) { try { const r = await api.get('/customers/' + preC); st.customer = r.customer; } catch (_) {} }
  if (st.customer && !existing) { await loadProfiles(st.customer.id); st.items.forEach(it => fillFromProfiles(it)); }
  if (existing) await loadProfiles(st.customer.id);

  root.innerHTML = `
    ${pageHead(existing ? `Edit ${st.ref}` : 'New order', existing ? 'Changes are saved to the order and logged.' : 'Capture the customer, garments, measurements and deposit in one pass.', `<a class="btn-ghost" href="#/orders${existing ? '/' + editId : ''}">Cancel</a>`)}
    <form id="of" class="grid lg:grid-cols-3 gap-5 items-start" novalidate>
      <div class="lg:col-span-2 space-y-5">
        <section class="card card-pad" id="secCustomer"></section>
        <section class="card card-pad">
          <h2 class="card-title mb-4">Order details</h2>
          <div class="grid sm:grid-cols-2 gap-4">
            <div><label class="lbl" for="f-type">Order type</label><select id="f-type" class="inp" data-s="type">${cfg.orderTypes.map(t => `<option value="${t.id}" ${t.id === st.type ? 'selected' : ''}>${t.name}</option>`).join('')}</select></div>
            <div><label class="lbl" for="f-prio">Priority</label><select id="f-prio" class="inp" data-s="priority"><option value="normal" ${st.priority === 'normal' ? 'selected' : ''}>Normal</option><option value="rush" ${st.priority === 'rush' ? 'selected' : ''}>Rush (shorter lead time)</option></select></div>
            <div><label class="lbl" for="f-od">Order date</label><input id="f-od" type="date" class="inp" data-s="orderDate" value="${st.orderDate}" ${existing ? 'disabled' : ''}></div>
            <div><label class="lbl" for="f-due">Due date *</label><input id="f-due" type="date" class="inp" data-s="dueDate" value="${st.dueDate}" min="${st.orderDate}" required><p class="text-xs text-slate-500 mt-1" id="dueHint"></p></div>
            <div class="sm:col-span-2"><label class="lbl" for="f-as">Assigned to</label><select id="f-as" class="inp" data-s="assigneeId"><option value="">Unassigned (will raise an alert)</option>${cfg.users.filter(u => u.active && ['tailor', 'manager', 'owner'].includes(u.role)).map(u => `<option value="${u.id}" ${u.id === st.assigneeId ? 'selected' : ''}>${esc(u.name)} · ${esc(u.title || u.role)}</option>`).join('')}</select></div>
          </div>
        </section>
        <section id="items" class="space-y-4"></section>
        <button type="button" class="btn-ghost" data-a="addItem">${icon('plus', 'w-4 h-4')}Add another garment</button>
        <section class="card card-pad">
          <label class="lbl" for="f-notes">${existing ? 'Add a note (optional)' : 'Order notes (optional)'}</label>
          <textarea id="f-notes" class="inp" rows="2" maxlength="600" data-s="notes" placeholder="Anything the team should know about this order"></textarea>
        </section>
      </div>

      <aside class="lg:sticky lg:top-20 space-y-5">
        <section class="card card-pad">
          <h2 class="card-title mb-3">Summary</h2>
          <dl class="text-sm space-y-2" id="sumBox"></dl>
          <div class="mt-4"><label class="lbl" for="f-disc">Discount (TSh)</label><input id="f-disc" class="inp" type="number" min="0" step="500" data-s="discount" value="${st.discount || ''}" placeholder="0" ${can('delivery.override') ? '' : 'title="Discounts are applied by the front desk or manager"'}></div>
        </section>
        ${existing ? `<section class="card card-pad text-sm text-slate-600"><p>Already paid: <strong>${money(st.paid)}</strong></p><p class="text-xs text-slate-500 mt-1">Record extra payments from the order page.</p></section>` : `
        <section class="card card-pad">
          <h2 class="card-title mb-3">Deposit</h2>
          <div class="space-y-3">
            <div><label class="lbl" for="d-amt">Amount received (TSh)</label><input id="d-amt" class="inp" type="number" min="0" step="500" data-d="amount" placeholder="0"><p class="text-xs mt-1" id="depHint"></p></div>
            <div><label class="lbl" for="d-meth">Method</label><select id="d-meth" class="inp" data-d="method">${cfg.paymentMethods.map(m => `<option>${m}</option>`).join('')}</select></div>
            <div id="refWrap" class="hidden"><label class="lbl" for="d-ref">Transaction reference</label><input id="d-ref" class="inp" data-d="ref" maxlength="40"></div>
          </div>
        </section>`}
        <div class="flex flex-col gap-2">
          <button type="submit" class="btn-primary py-2.5" id="saveBtn">${existing ? 'Save changes' : 'Create order'}</button>
          <p class="text-xs text-slate-500 text-center">${existing ? '' : 'A claim ticket can be printed after saving.'}</p>
        </div>
      </aside>
    </form>`;

  const $r = s => root.querySelector(s);

  /* ---------- customer section ---------- */
  function paintCustomer() {
    const box = $r('#secCustomer');
    if (existing) { box.innerHTML = `<h2 class="card-title mb-3">Customer</h2><div class="flex items-center gap-3">${avatar(st.customer.name, '#64748b')}<div><p class="font-medium">${esc(st.customer.name)}</p><p class="text-sm text-slate-500">${esc(st.customer.phone)}</p></div></div>`; return; }
    box.innerHTML = `
      <div class="flex items-center justify-between mb-4"><h2 class="card-title">Customer</h2>
        <div class="inline-flex rounded border border-slate-300 overflow-hidden text-sm" role="group">
          <button type="button" data-a="cmode" data-v="existing" class="px-3 py-1.5 ${st.mode === 'existing' ? 'bg-brand-700 text-white' : 'bg-white text-slate-600'}">Existing</button>
          <button type="button" data-a="cmode" data-v="new" class="px-3 py-1.5 border-l border-slate-300 ${st.mode === 'new' ? 'bg-brand-700 text-white' : 'bg-white text-slate-600'}">New</button></div></div>
      ${st.mode === 'existing' ? (st.customer ? `
        <div class="flex items-center justify-between gap-3 border border-slate-200 rounded p-3"><div class="flex items-center gap-3 min-w-0">${avatar(st.customer.name, '#64748b')}<div class="min-w-0"><p class="font-medium truncate">${esc(st.customer.name)}</p><p class="text-sm text-slate-500">${esc(st.customer.phone || 'No phone')}${st.profiles.length ? ` · ${st.profiles.length} saved measurement set${st.profiles.length === 1 ? '' : 's'}` : ' · no saved measurements'}</p></div></div><button type="button" class="btn-ghost btn-sm" data-a="cchange">Change</button></div>
        ${Number(st.customer.balance) > 0 ? `<p class="text-xs text-amber-800 bg-amber-50 rounded px-3 py-2 mt-3">This customer already owes ${money(st.customer.balance)} on other orders.</p>` : ''}` : `
        <div class="relative"><span class="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">${icon('search', 'w-4 h-4')}</span><input id="cq" class="inp pl-9" placeholder="Search by name or phone" autocomplete="off" aria-label="Search customers"><div id="cres" class="hidden absolute left-0 right-0 top-full mt-1 bg-white border border-slate-200 rounded-lg z-20 max-h-64 overflow-y-auto"></div></div>
        <p class="text-xs text-slate-500 mt-2">Not found? Switch to <button type="button" class="text-brand-700 underline" data-a="cmode" data-v="new">New</button> to add them with this order.</p>`)
      : `<div class="grid sm:grid-cols-2 gap-4">
          <div><label class="lbl" for="n-name">Full name *</label><input id="n-name" class="inp" data-n="name" value="${esc(st.newC.name)}" maxlength="80" required></div>
          <div><label class="lbl" for="n-phone">Phone *</label><input id="n-phone" class="inp" type="tel" data-n="phone" value="${esc(st.newC.phone)}" placeholder="0712 345 678" maxlength="30"></div>
          <div><label class="lbl" for="n-email">Email</label><input id="n-email" class="inp" type="email" data-n="email" value="${esc(st.newC.email)}" maxlength="80"></div>
          <div><label class="lbl" for="n-addr">Area / address</label><input id="n-addr" class="inp" data-n="address" value="${esc(st.newC.address)}" maxlength="120"></div></div>
        <p class="text-xs text-slate-500 mt-2">If this phone number is already on file, the existing customer is used.</p>`}`;
    const cq = $r('#cq');
    if (cq) cq.addEventListener('input', debounce(async () => {
      const res = $r('#cres'); const q = cq.value.trim(); if (!q) { res.classList.add('hidden'); return; }
      try { const r = await api.get('/customers?q=' + encodeURIComponent(q)); res.innerHTML = r.customers.length ? r.customers.slice(0, 8).map(c => `<button type="button" class="w-full text-left px-4 py-2.5 hover:bg-slate-50 flex items-center gap-3 border-b border-slate-100 last:border-0" data-a="cpick" data-id="${c.id}">${avatar(c.name, '#64748b', 'w-7 h-7 text-[11px]')}<span><span class="block text-sm font-medium">${esc(c.name)}</span><span class="block text-xs text-slate-500">${esc(c.phone)}</span></span></button>`).join('') : '<p class="px-4 py-3 text-sm text-slate-500">No customer found.</p>'; res.classList.remove('hidden'); r.customers.forEach(c => { res._c = res._c || {}; res._c[c.id] = c; }); } catch (_) {}
    }, 200));
  }

  /* ---------- items section ---------- */
  const itemHTML = (it, i) => {
    const g = catalog[it.garment]; const filled = g.fields.filter(k => it.m[k]).length;
    return `<section class="card" data-item="${i}">
      <div class="card-head flex items-center justify-between"><h2 class="card-title">Garment ${i + 1}</h2>${st.items.length > 1 ? `<button type="button" class="text-sm text-red-700 hover:underline" data-a="rmItem" data-i="${i}">Remove</button>` : ''}</div>
      <div class="p-5 space-y-4">
        <div class="grid sm:grid-cols-6 gap-4">
          <div class="sm:col-span-3"><label class="lbl">Garment</label><select class="inp" data-i="${i}" data-f="garment">${cfg.garments.map(x => `<option value="${x.id}" ${x.id === it.garment ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div>
          <div><label class="lbl">Qty</label><input class="inp" type="number" min="1" max="500" data-i="${i}" data-f="qty" value="${it.qty}"></div>
          <div class="sm:col-span-2"><label class="lbl">Unit price (TSh)</label><input class="inp" type="number" min="0" step="500" data-i="${i}" data-f="price" value="${it.price}"></div>
        </div>
        <div class="grid sm:grid-cols-6 gap-4">
          <div class="sm:col-span-4"><label class="lbl">Fabric</label><select class="inp" data-i="${i}" data-f="fabricId"><option value="">Customer's own / other (type below)</option>${fabrics.map(f => `<option value="${f.id}" ${f.id === it.fabricId ? 'selected' : ''}>${esc(f.name)} (${f.stock} ${f.unit} in stock)</option>`).join('')}</select>
            ${it.fabricId ? '' : `<input class="inp mt-2" data-i="${i}" data-f="fabric" value="${esc(it.fabric)}" placeholder="Describe the fabric" maxlength="80">`}</div>
          <div class="sm:col-span-2"><label class="lbl">Fabric used (m)</label><input class="inp" type="number" min="0" step="0.1" data-i="${i}" data-f="fabricUsed" value="${it.fabricUsed}" ${it.fabricId ? '' : 'disabled'} placeholder="0"></div>
        </div>
        <div><label class="lbl">Style notes</label><textarea class="inp" rows="2" maxlength="400" data-i="${i}" data-f="style" placeholder="Cut, collar, buttons, lining, special instructions">${esc(it.style)}</textarea></div>
        <div class="border border-slate-200 rounded">
          <button type="button" class="w-full flex items-center justify-between px-4 py-3 text-sm font-medium text-slate-800" data-a="toggleM" data-i="${i}" aria-expanded="${it.open}">
            <span>Measurements (cm) <span class="font-normal text-slate-500">· ${filled} of ${g.fields.length} entered</span></span><span class="${it.open ? 'rotate-180' : ''} transition-transform">${icon('chevD', 'w-4 h-4')}</span></button>
          <div class="${it.open ? '' : 'hidden'} px-4 pb-4 border-t border-slate-200">
            ${st.profiles.length ? `<div class="flex flex-wrap items-center gap-2 mt-3"><span class="text-xs text-slate-500">Fill from saved set:</span><select class="inp w-auto py-1 text-xs" data-i="${i}" data-f="profile"><option value="">Choose...</option>${st.profiles.map(p => `<option value="${p.id}">${esc(p.label)} (${fmtDate(p.takenAt)})</option>`).join('')}</select></div>` : ''}
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-3">${g.fields.map(k => `<div><label class="lbl">${mLabel[k]}</label><input class="inp" inputmode="decimal" data-i="${i}" data-m="${k}" value="${it.m[k] ?? ''}" placeholder="cm"></div>`).join('')}</div>
          </div>
        </div>
      </div></section>`;
  };
  const paintItems = () => { $r('#items').innerHTML = st.items.map(itemHTML).join(''); };

  /* ---------- summary ---------- */
  function paintSummary() {
    const t = total(), sub = subtotal(), dep = Number(st.dep.amount) || 0, minPct = cfg.policies.minDepositPct;
    $r('#sumBox').innerHTML = `
      <div class="flex justify-between"><dt class="text-slate-500">Garments</dt><dd>${st.items.reduce((s, i) => s + (Number(i.qty) || 0), 0)}</dd></div>
      <div class="flex justify-between"><dt class="text-slate-500">Subtotal</dt><dd>${money(sub)}</dd></div>
      ${st.discount > 0 ? `<div class="flex justify-between"><dt class="text-slate-500">Discount</dt><dd>-${money(st.discount)}</dd></div>` : ''}
      <div class="flex justify-between border-t border-slate-200 pt-2 text-base font-semibold"><dt>Total</dt><dd>${money(t)}</dd></div>
      ${existing ? `<div class="flex justify-between text-slate-600"><dt>Paid</dt><dd>${money(st.paid)}</dd></div><div class="flex justify-between font-medium ${t - st.paid > 0 ? 'text-red-700' : 'text-emerald-700'}"><dt>Balance</dt><dd>${money(Math.max(0, t - st.paid))}</dd></div>` : `<div class="flex justify-between text-slate-600"><dt>Deposit</dt><dd>${money(dep)}</dd></div><div class="flex justify-between font-medium ${t - dep > 0 ? 'text-slate-900' : 'text-emerald-700'}"><dt>Balance due</dt><dd>${money(Math.max(0, t - dep))}</dd></div>`}`;
    const hint = $r('#depHint');
    if (hint) { const need = Math.ceil(t * minPct / 100 / 1000) * 1000; hint.className = 'text-xs mt-1 ' + (dep >= need ? 'text-emerald-700' : 'text-amber-700'); hint.textContent = t ? (dep >= need ? `Meets the ${minPct}% minimum deposit.` : `Policy asks for at least ${money(need)} (${minPct}%).`) : ''; }
    const dh = $r('#dueHint'); if (dh) { const sug = suggestedDue(); dh.innerHTML = st.dueDate === sug ? `Matches the usual lead time (${lead()} days${st.priority === 'rush' ? ', rush' : ''}).` : `Suggested ${fmtDate(sug)}. <button type="button" class="text-brand-700 underline" data-a="useDue">Use it</button>`; }
  }

  /* ---------- events ---------- */
  const repaintDue = () => { if (!st.dueTouched) { st.dueDate = suggestedDue(); $r('#f-due').value = st.dueDate; } paintSummary(); };

  delegate(root, 'click', {
    cmode: el => { st.mode = el.dataset.v; paintCustomer(); },
    cchange: () => { st.customer = null; st.profiles = []; paintCustomer(); paintItems(); },
    cpick: async el => { const c = $r('#cres')._c[el.dataset.id]; st.customer = c; await loadProfiles(c.id); st.items.forEach(it => fillFromProfiles(it)); paintCustomer(); paintItems(); },
    addItem: () => { st.items.push(blankItem()); st.items[st.items.length - 1].open = true; fillFromProfiles(st.items[st.items.length - 1]); paintItems(); repaintDue(); },
    rmItem: el => { st.items.splice(Number(el.dataset.i), 1); paintItems(); repaintDue(); },
    toggleM: el => { const it = st.items[Number(el.dataset.i)]; it.open = !it.open; paintItems(); },
    useDue: () => { st.dueDate = suggestedDue(); st.dueTouched = false; $r('#f-due').value = st.dueDate; paintSummary(); },
  });

  root.addEventListener('input', e => {
    const t = e.target;
    if (t.dataset.s) { // order-level field
      const k = t.dataset.s; st[k] = (k === 'discount') ? (Number(t.value) || 0) : t.value;
      if (k === 'dueDate') st.dueTouched = true;
      paintSummary();
    } else if (t.dataset.d) { st.dep[t.dataset.d] = t.value; if (t.dataset.d === 'amount') paintSummary(); }
    else if (t.dataset.n) st.newC[t.dataset.n] = t.value;
    else if (t.dataset.i !== undefined && t.dataset.m) { const it = st.items[Number(t.dataset.i)]; if (t.value === '') delete it.m[t.dataset.m]; else it.m[t.dataset.m] = t.value; const g = catalog[it.garment]; const sp = t.closest('[data-item]').querySelector('button[data-a=toggleM] span span'); if (sp) sp.textContent = `· ${g.fields.filter(k => it.m[k]).length} of ${g.fields.length} entered`; }
    else if (t.dataset.i !== undefined && t.dataset.f && ['qty', 'price', 'fabricUsed', 'style', 'fabric'].includes(t.dataset.f)) { const it = st.items[Number(t.dataset.i)]; it[t.dataset.f] = t.value; if (t.dataset.f === 'price') it.priceTouched = true; paintSummary(); }
  });
  root.addEventListener('change', e => {
    const t = e.target;
    if (t.dataset.s === 'type' || t.dataset.s === 'priority') { if (t.dataset.s === 'priority') repaintDue(); }
    if (t.dataset.d === 'method') $r('#refWrap').classList.toggle('hidden', t.value === 'Cash');
    if (t.dataset.i !== undefined && t.dataset.f) {
      const it = st.items[Number(t.dataset.i)];
      if (t.dataset.f === 'garment') { const old = catalog[it.garment]; it.garment = t.value; if (!it.priceTouched || Number(it.price) === old.price) { it.price = catalog[it.garment].price; it.priceTouched = false; } it.m = {}; fillFromProfiles(it); paintItems(); repaintDue(); }
      if (t.dataset.f === 'fabricId') { it.fabricId = t.value; if (t.value) { it.fabric = (fabrics.find(f => f.id === t.value) || {}).name || ''; if (!it.fabricUsed) it.fabricUsed = catalog[it.garment].group === 'full' ? 3.2 : 1.8; } else it.fabricUsed = ''; paintItems(); }
      if (t.dataset.f === 'profile' && t.value) { fillFromProfiles(it, t.value); it.open = true; paintItems(); toast('Measurements filled from saved set'); }
    }
  });

  $r('#of').addEventListener('submit', async e => {
    e.preventDefault(); if (st.saving) return;
    const body = { type: st.type, priority: st.priority, dueDate: st.dueDate, assigneeId: st.assigneeId || null, discount: st.discount || 0,
      items: st.items.map(i => ({ id: i.id, garment: i.garment, qty: Number(i.qty) || 1, price: i.price === '' ? undefined : Number(i.price), fabricId: i.fabricId || null, fabric: i.fabric, fabricUsed: Number(i.fabricUsed) || 0, style: i.style, m: i.m, fabricDeducted: i.fabricDeducted })) };
    if (!existing) {
      if (st.mode === 'existing') { if (!st.customer) return toast('Choose a customer or switch to New', 'err'); body.customerId = st.customer.id; }
      else { if (!st.newC.name.trim()) return toast('Enter the customer name', 'err'); body.customer = st.newC; }
      body.orderDate = st.orderDate; body.notes = st.notes; body.saveMeasurements = true;
      if (Number(st.dep.amount) > 0) { if (st.dep.method !== 'Cash' && !st.dep.ref.trim()) return toast('Enter the transaction reference for the deposit', 'err'); body.deposit = st.dep; }
    } else body.rev = st.rev;
    if (!st.dueDate) return toast('Choose a due date', 'err');
    st.saving = true; const btn = $r('#saveBtn'); btn.disabled = true; btn.textContent = 'Saving...';
    try {
      const r = existing ? await api.patch('/orders/' + editId, body) : await api.post('/orders', body);
      if (existing && st.notes.trim()) await api.post(`/orders/${editId}/notes`, { text: st.notes });
      toast(existing ? 'Order updated' : `${r.order.ref} created`);
      if (!existing && !r.minDepositMet) toast(`Deposit is below the ${cfg.policies.minDepositPct}% policy. An alert will track it.`, 'warn');
      location.hash = '#/orders/' + r.order.id;
    } catch (err) { fail(err); st.saving = false; btn.disabled = false; btn.textContent = existing ? 'Save changes' : 'Create order'; }
  });

  paintCustomer(); paintItems(); paintSummary();
  if (existing) $r('#f-notes').placeholder = 'Add a note to the order history';
}
