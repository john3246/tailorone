import { S, api, esc, icon, can, money, empty, pageHead, delegate, openModal, closeModal, toast, fail, readForm, refreshAlertCounts } from '../core.js';

export default async function (root) {
  let fabrics = [];
  const fin = can('finance.read'); const w = can('inventory.write');
  async function load() { fabrics = (await api.get('/inventory')).fabrics; paint(); }

  function paint() {
    const low = fabrics.filter(f => f.stock <= f.reorderLevel);
    const value = fabrics.reduce((s, f) => s + f.stock * f.costPerUnit, 0);
    root.innerHTML = `
      ${pageHead('Fabric stock', 'Cloth and materials. Stock is deducted automatically when an order reaches Cutting.', w ? `<button class="btn-primary" data-a="add">${icon('plus', 'w-4 h-4')}Add material</button>` : '')}
      <div class="grid grid-cols-2 lg:grid-cols-3 gap-3 mb-5">
        <div class="card card-pad"><p class="text-xs text-slate-500">Materials</p><p class="text-2xl font-semibold mt-1">${fabrics.length}</p></div>
        <div class="card card-pad"><p class="text-xs text-slate-500">Low or out of stock</p><p class="text-2xl font-semibold mt-1 ${low.length ? 'text-amber-700' : 'text-emerald-700'}">${low.length}</p></div>
        ${fin ? `<div class="card card-pad col-span-2 lg:col-span-1"><p class="text-xs text-slate-500">Stock value (at cost)</p><p class="text-2xl font-semibold mt-1">${money(value)}</p></div>` : ''}
      </div>
      <div class="card overflow-hidden"><div><table class="w-full text-sm"><thead><tr><th class="th">Material</th><th class="th hidden md:table-cell">Type</th><th class="th md:w-56">Stock</th><th class="th hidden sm:table-cell">Status</th>${fin ? '<th class="th text-right hidden md:table-cell">Cost / m</th>' : ''}<th class="th"></th></tr></thead>
        <tbody>${fabrics.map(f => {
          const isLow = f.stock <= f.reorderLevel; const crit = f.stock <= f.reorderLevel / 2; const pct = Math.min(100, f.stock / Math.max(1, f.reorderLevel * 2.5) * 100);
          return `<tr><td class="td font-medium text-slate-900">${esc(f.name)}<span class="block sm:hidden mt-1"><span class="badge ${crit ? 'bg-red-50 text-red-700' : isLow ? 'bg-amber-50 text-amber-800' : 'bg-emerald-50 text-emerald-700'}">${crit ? 'Reorder' : isLow ? 'Low' : 'OK'}</span></span></td><td class="td text-slate-600 hidden md:table-cell">${esc(f.kind)}</td>
            <td class="td"><div class="flex items-center gap-3"><div class="flex-1 min-w-[28px] h-2 bg-slate-100 rounded-full overflow-hidden"><div class="h-full ${crit ? 'bg-red-600' : isLow ? 'bg-amber-500' : 'bg-emerald-600'}" style="width:${pct}%"></div></div><span class="text-sm font-medium sm:w-20 text-right whitespace-nowrap">${f.stock} ${f.unit}</span></div><p class="text-[11px] text-slate-500 mt-0.5">Reorder at ${f.reorderLevel} ${f.unit}</p></td>
            <td class="td hidden sm:table-cell"><span class="badge ${crit ? 'bg-red-50 text-red-700' : isLow ? 'bg-amber-50 text-amber-800' : 'bg-emerald-50 text-emerald-700'}">${crit ? 'Reorder now' : isLow ? 'Low' : 'In stock'}</span></td>
            ${fin ? `<td class="td text-right hidden md:table-cell">${money(f.costPerUnit)}</td>` : ''}
            <td class="td text-right"><span class="inline-flex flex-col sm:flex-row gap-1 items-end">${w ? `<button class="btn-ghost btn-sm" data-a="restock" data-id="${f.id}">Restock</button> <button class="btn-ghost btn-sm" data-a="edit" data-id="${f.id}" aria-label="Edit ${esc(f.name)}">${icon('pencil', 'w-3.5 h-3.5')}</button>` : ''}</span></td></tr>`;
        }).join('')}</tbody></table></div></div>`;
  }

  const matModal = f => {
    const el = openModal({ title: f ? 'Edit material' : 'Add material', body: `<form id="mf" class="space-y-4">
      <div><label class="lbl" for="mn">Name</label><input id="mn" name="name" class="inp" value="${esc(f && f.name)}" maxlength="80" required ${f ? '' : ''}></div>
      <div class="grid grid-cols-2 gap-4"><div><label class="lbl" for="mk">Type</label><input id="mk" name="kind" class="inp" value="${esc(f ? f.kind : '')}" placeholder="Suiting, Lining..."></div>
      <div><label class="lbl" for="mc">Cost per metre (TSh)</label><input id="mc" name="costPerUnit" type="number" min="0" class="inp" value="${f ? f.costPerUnit : ''}"></div>
      ${f ? '' : '<div><label class="lbl" for="ms">Opening stock (m)</label><input id="ms" name="stock" type="number" min="0" step="0.1" class="inp" value="0"></div>'}
      <div><label class="lbl" for="mr">Reorder level (m)</label><input id="mr" name="reorderLevel" type="number" min="0" class="inp" value="${f ? f.reorderLevel : 10}"></div></div></form>`,
      footer: '<button class="btn-ghost" data-close>Cancel</button><button class="btn-primary" id="ms-save">Save</button>' });
    el.querySelector('#ms-save').onclick = async e => { e.target.disabled = true; try { const b = readForm(el.querySelector('#mf')); f ? await api.patch('/inventory/' + f.id, b) : await api.post('/inventory', b); closeModal(); toast('Saved'); refreshAlertCounts(); load(); } catch (err) { fail(err); e.target.disabled = false; } };
  };
  delegate(root, 'click', {
    add: () => matModal(null),
    edit: el => matModal(fabrics.find(f => f.id === el.dataset.id)),
    restock: el => {
      const f = fabrics.find(x => x.id === el.dataset.id);
      const m = openModal({ title: `Restock ${f.name}`, size: 'max-w-sm', body: `<p class="text-sm text-slate-500 mb-3">Currently ${f.stock} ${f.unit} in stock.</p><label class="lbl" for="rq">Metres received</label><input id="rq" type="number" min="0.1" step="0.1" class="inp" placeholder="e.g. 25">`, footer: '<button class="btn-ghost" data-close>Cancel</button><button class="btn-primary" id="rs">Add to stock</button>' });
      m.querySelector('#rs').onclick = async e => { e.target.disabled = true; try { await api.patch('/inventory/' + f.id, { restock: m.querySelector('#rq').value }); closeModal(); toast('Stock updated'); refreshAlertCounts(); load(); } catch (err) { fail(err); e.target.disabled = false; } };
    },
  });
  await load();
}
