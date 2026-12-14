import { S, api, esc, icon, can, avatar, roleLabel, fmtDateTime, pageHead, delegate, openModal, closeModal, toast, fail, readForm, timeAgo } from '../core.js';

const MATRIX = [
  ['View dashboard, orders, customers, fittings', 1, 1, 1, 1],
  ['Create and edit orders', 1, 1, 1, 0],
  ['Move orders between stages', 1, 1, 1, 'Own jobs'],
  ['See prices, payments and balances', 1, 1, 1, 0],
  ['Record payments', 1, 1, 1, 0],
  ['Refund, override unpaid delivery, cancel orders', 1, 1, 0, 0],
  ['Send customer messages', 1, 1, 1, 0],
  ['Reports and exports', 1, 1, 0, 0],
  ['Manage staff accounts', 1, 'Staff only', 0, 0],
  ['Settings, price list, backups, API key', 1, 0, 0, 0],
  ['Activity log', 1, 1, 0, 0],
];

export default async function (root) {
  let staff = [];
  const manage = S.me.role === 'owner' || S.me.role === 'manager';
  async function load() { staff = (await api.get('/staff')).staff; paint(); }

  function paint() {
    root.innerHTML = `
      ${pageHead('Team', 'Who works in the shop and what they can do.', manage ? `<button class="btn-primary" data-a="add">${icon('plus', 'w-4 h-4')}Add person</button>` : '')}
      <div class="card overflow-hidden mb-6"><div><table class="w-full text-sm"><thead><tr><th class="th">Person</th><th class="th">Role</th><th class="th text-right hidden sm:table-cell">Open jobs</th><th class="th text-right hidden sm:table-cell">Late</th><th class="th hidden md:table-cell">Last sign-in</th><th class="th"></th></tr></thead>
        <tbody>${staff.map(u => `<tr class="${u.active ? '' : 'opacity-50'}"><td class="td"><span class="flex items-center gap-3">${avatar(u.name, u.color)}<span><span class="font-medium text-slate-900 block">${esc(u.name)} ${u.id === S.me.id ? '<span class="text-xs text-slate-500">(you)</span>' : ''}</span><span class="text-xs text-slate-500">${esc(u.title)} · ${esc(u.phone)}</span></span></span></td>
          <td class="td"><span class="badge bg-brand-50 text-brand-700">${roleLabel(u.role)}</span>${u.active ? '' : ' <span class="badge bg-slate-100 text-slate-500">Inactive</span>'}</td>
          <td class="td text-right hidden sm:table-cell">${u.open}</td><td class="td text-right hidden sm:table-cell ${u.overdue ? 'text-red-700 font-medium' : ''}">${u.overdue || '-'}</td>
          <td class="td text-slate-500 whitespace-nowrap hidden md:table-cell">${u.lastLogin ? timeAgo(u.lastLogin) : 'Never'}</td>
          <td class="td text-right">${manage ? `<button class="btn-ghost btn-sm" data-a="edit" data-id="${u.id}">Edit</button>` : ''}</td></tr>`).join('')}</tbody></table></div></div>

      <div class="card overflow-hidden"><div class="card-head"><h2 class="card-title">Role permissions</h2><p class="text-xs text-slate-500">Enforced on the server, not just hidden in the interface.</p></div>
        <div><table class="w-full text-sm"><thead><tr><th class="th">Capability</th><th class="th text-center">Owner</th><th class="th text-center">Manager</th><th class="th text-center">Front desk</th><th class="th text-center">Tailor</th></tr></thead>
        <tbody>${MATRIX.map(r => `<tr><td class="td">${r[0]}</td>${r.slice(1).map(v => `<td class="td text-center">${v === 1 ? '<span class="text-emerald-600 inline-block">' + icon('check', 'w-4 h-4') + '</span>' : v === 0 ? '<span class="text-slate-300">-</span>' : `<span class="text-xs text-slate-600">${v}</span>`}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div>`;
  }

  function modal(u) {
    const roles = S.cfg.roles.filter(r => r.id !== 'owner' || S.me.role === 'owner');
    const el = openModal({ title: u ? `Edit ${u.name}` : 'Add team member', body: `<form id="uf" class="space-y-4">
      <div class="grid sm:grid-cols-2 gap-4">
        <div><label class="lbl" for="un">Full name</label><input id="un" name="name" class="inp" value="${esc(u && u.name)}" maxlength="60" required></div>
        <div><label class="lbl" for="ut">Job title</label><input id="ut" name="title" class="inp" value="${esc(u && u.title)}" maxlength="60"></div>
        <div><label class="lbl" for="up">Phone</label><input id="up" name="phone" class="inp" value="${esc(u && u.phone)}" maxlength="30"></div>
        <div><label class="lbl" for="ur">Role</label><select id="ur" name="role" class="inp" ${u && u.id === S.me.id ? 'disabled' : ''}>${roles.map(r => `<option value="${r.id}" ${u && u.role === r.id ? 'selected' : ''}>${r.label}</option>`).join('')}</select></div>
        ${u ? '' : '<div><label class="lbl" for="uu">Username</label><input id="uu" name="username" class="inp" autocapitalize="none" maxlength="30" required></div>'}
        <div><label class="lbl" for="upw">${u ? 'Reset password (optional)' : 'Password'}</label><input id="upw" name="password" type="password" class="inp" autocomplete="new-password" placeholder="At least 8 characters" ${u ? '' : 'required'}></div>
      </div>
      ${u && u.id !== S.me.id ? `<label class="flex items-center gap-2 text-sm"><input type="checkbox" name="active" ${u.active ? 'checked' : ''} class="rounded border-slate-300"> Account active (can sign in)</label>` : ''}
    </form>`, footer: `<button class="btn-ghost" data-close>Cancel</button><button class="btn-primary" id="usave">${u ? 'Save changes' : 'Add person'}</button>` });
    el.querySelector('#usave').onclick = async e => {
      const f = readForm(el.querySelector('#uf')); const body = { ...f }; if (u) { body.active = f.active === 'on'; if (!f.password) delete body.password; if (u.id === S.me.id) { delete body.role; delete body.active; } }
      e.target.disabled = true;
      try { u ? await api.patch('/staff/' + u.id, body) : await api.post('/staff', body); closeModal(); toast('Saved'); load(); } catch (err) { fail(err); e.target.disabled = false; }
    };
  }
  delegate(root, 'click', { add: () => modal(null), edit: el => modal(staff.find(s => s.id === el.dataset.id)) });
  await load();
}
