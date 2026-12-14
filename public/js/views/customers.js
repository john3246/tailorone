import { S, api, esc, icon, can, money, fmtDate, avatar, empty, pageHead, debounce, openModal, closeModal, toast, fail, readForm } from '../core.js';

export function customerModal(existing, done) {
  const c = existing || {};
  const el = openModal({ title: existing ? 'Edit customer' : 'New customer', body: `
    <form id="cf" class="space-y-4">
      <div><label class="lbl" for="c-name">Full name *</label><input id="c-name" name="name" class="inp" value="${esc(c.name)}" maxlength="80" required></div>
      <div class="grid sm:grid-cols-2 gap-4">
        <div><label class="lbl" for="c-ph">Phone</label><input id="c-ph" name="phone" type="tel" class="inp" value="${esc(c.phone)}" placeholder="0712 345 678" maxlength="30"></div>
        <div><label class="lbl" for="c-em">Email</label><input id="c-em" name="email" type="email" class="inp" value="${esc(c.email)}" maxlength="80"></div>
      </div>
      <div><label class="lbl" for="c-ad">Area / address</label><input id="c-ad" name="address" class="inp" value="${esc(c.address)}" maxlength="120"></div>
      <div><label class="lbl" for="c-no">Preferences and notes</label><textarea id="c-no" name="notes" class="inp" rows="2" maxlength="500" placeholder="Fit preferences, availability for fittings">${esc(c.notes)}</textarea></div>
    </form>`, footer: `<button class="btn-ghost" data-close>Cancel</button><button class="btn-primary" id="csave">${existing ? 'Save changes' : 'Add customer'}</button>` });
  el.querySelector('#csave').onclick = async e => {
    const f = readForm(el.querySelector('#cf')); if (!f.name.trim()) return toast('Enter the customer name', 'err');
    e.target.disabled = true;
    try { const r = existing ? await api.patch('/customers/' + c.id, f) : await api.post('/customers', f); closeModal(); toast(existing ? 'Customer updated' : 'Customer added'); done(r.customer); }
    catch (err) { fail(err); e.target.disabled = false; }
  };
}

export default async function (root) {
  const fin = can('finance.read');
  root.innerHTML = `
    ${pageHead('Customers', 'Contact details, measurements and order history.', can('customers.write') ? `<button class="btn-primary" data-new>${icon('plus', 'w-4 h-4')}New customer</button>` : '')}
    <div class="card card-pad mb-4"><div class="relative max-w-md"><span class="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">${icon('search', 'w-4 h-4')}</span><input id="cs" class="inp pl-9" placeholder="Search by name or phone" aria-label="Search customers"></div></div>
    <div id="clist"></div>`;
  let list = [];
  async function load(q = '') {
    const r = await api.get('/customers?q=' + encodeURIComponent(q)); list = r.customers;
    const el = root.querySelector('#clist');
    if (!list.length) { el.innerHTML = `<div class="card">${empty('No customers found', q ? 'Try a different name or number.' : 'Add your first customer to get started.')}</div>`; return; }
    el.innerHTML = `
      <div class="card overflow-hidden hidden md:block"><table class="w-full text-sm"><thead><tr><th class="th">Customer</th><th class="th">Phone</th><th class="th text-right">Orders</th><th class="th text-right">Active</th>${fin ? '<th class="th text-right">Lifetime value</th><th class="th text-right">Owes</th>' : ''}<th class="th">Last order</th></tr></thead>
      <tbody>${list.map(c => `<tr class="hover:bg-slate-50"><td class="td"><a href="#/customers/${c.id}" class="flex items-center gap-3">${avatar(c.name, '#64748b', 'w-8 h-8 text-xs')}<span><span class="font-medium text-slate-900 block">${esc(c.name)}</span>${c.tags.map(t => `<span class="badge bg-brand-50 text-brand-700 mr-1">${esc(t)}</span>`).join('')}</span></a></td>
        <td class="td whitespace-nowrap">${esc(c.phone) || '-'}</td><td class="td text-right">${c.orderCount}</td><td class="td text-right">${c.activeCount || '-'}</td>
        ${fin ? `<td class="td text-right whitespace-nowrap">${money(c.totalValue)}</td><td class="td text-right whitespace-nowrap ${c.balance ? 'text-red-700 font-medium' : 'text-slate-400'}">${c.balance ? money(c.balance) : '-'}</td>` : ''}
        <td class="td whitespace-nowrap text-slate-500">${c.lastOrder ? fmtDate(c.lastOrder) : '-'}</td></tr>`).join('')}</tbody></table></div>
      <div class="md:hidden space-y-3">${list.map(c => `<a href="#/customers/${c.id}" class="card card-pad flex items-center gap-3">${avatar(c.name, '#64748b')}<div class="min-w-0 flex-1"><p class="font-medium truncate">${esc(c.name)}</p><p class="text-xs text-slate-500">${esc(c.phone) || 'No phone'} · ${c.orderCount} order${c.orderCount === 1 ? '' : 's'}</p></div>${fin && c.balance ? `<span class="text-xs font-medium text-red-700">${money(c.balance)}</span>` : icon('chevR', 'w-4 h-4 text-slate-400')}</a>`).join('')}</div>`;
  }
  root.querySelector('#cs').addEventListener('input', debounce(e => load(e.target.value.trim()), 250));
  const nb = root.querySelector('[data-new]'); if (nb) nb.onclick = () => customerModal(null, c => { location.hash = '#/customers/' + c.id; });
  await load();
}
