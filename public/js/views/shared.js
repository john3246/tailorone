/* Modals and actions shared by several screens */
import { S, api, esc, can, money, toast, fail, openModal, closeModal, confirmBox, readForm, addDays, todayISO, fmtDate, refreshAlertCounts } from '../core.js';

export const TEMPLATE_LABELS = { received: 'Order received', fitting: 'Fitting reminder', ready: 'Ready for collection', delay: 'Delay notice', balance: 'Balance reminder', unclaimed: 'Collection reminder' };

export async function moveStage(order, to) {
  let force = false;
  if (to === 6 && order.balance > 0) {
    if (!can('delivery.override')) { toast(`Balance of ${money(order.balance)} is unpaid. Record payment before delivery.`, 'err'); return null; }
    const ok = await confirmBox({ title: 'Deliver with unpaid balance?', message: `${order.ref} still has <strong>${money(order.balance)}</strong> outstanding. As a manager you can override, but the balance stays on the customer's account.`, confirmText: 'Deliver anyway', danger: true });
    if (!ok) return null; force = true;
  }
  try {
    const r = await api.post(`/orders/${order.id}/stage`, { stage: to, force });
    toast(`${order.ref} moved to ${S.cfg.stages[to].name}`);
    refreshAlertCounts();
    if (r.suggestNotify && can('notify.send')) {
      const yes = await confirmBox({ title: 'Tell the customer?', message: `${esc(r.order.customer.name)}'s order is ready. Send a collection message now?`, confirmText: 'Write message' });
      if (yes) await notifyModal(r.order.id, 'ready');
    }
    return r.order;
  } catch (e) { fail(e); return null; }
}

export async function notifyModal(orderId, template = 'ready', done) {
  const keys = Object.keys(S.cfg.templates || {});
  if (!keys.length) { toast('You cannot send messages', 'err'); return; }
  const el = openModal({ title: 'Message customer', size: 'max-w-lg', body: `
    <div class="space-y-4">
      <div><label class="lbl">Template</label><select class="inp" id="nTpl">${keys.map(k => `<option value="${k}" ${k === template ? 'selected' : ''}>${esc(S.cfg.templates && TEMPLATE_LABELS[k] || k)}</option>`).join('')}</select></div>
      <div><label class="lbl">Message (you can edit before sending)</label><textarea class="inp" id="nText" rows="5" maxlength="480"></textarea><p class="text-xs text-slate-500 mt-1"><span id="nCount">0</span>/480 characters</p></div>
      <p class="text-xs bg-slate-50 border border-slate-200 rounded px-3 py-2 text-slate-600">Demo mode: messages are logged on the order but no real SMS is sent. A live version connects to an SMS or WhatsApp gateway here.</p>
    </div>`, footer: `<button class="btn-ghost" data-close>Cancel</button><button class="btn-primary" id="nSend">Send message</button>` });
  const tpl = el.querySelector('#nTpl'), txt = el.querySelector('#nText'), cnt = el.querySelector('#nCount');
  const load = async () => { try { const r = await api.post(`/orders/${orderId}/notify/preview`, { template: tpl.value }); txt.value = r.text; cnt.textContent = txt.value.length; } catch (e) { fail(e); } };
  tpl.onchange = load; txt.oninput = () => { cnt.textContent = txt.value.length; }; load();
  el.querySelector('#nSend').onclick = async e => {
    e.target.disabled = true;
    try { await api.post(`/orders/${orderId}/notify`, { template: tpl.value, text: txt.value }); closeModal(); toast('Message logged for sending'); if (done) done(); }
    catch (err) { fail(err); e.target.disabled = false; }
  };
}

export function paymentModal(order, done) {
  const canRefund = can('delivery.override') && order.paid > 0;
  const el = openModal({ title: `Record payment: ${order.ref}`, body: `
    <form id="payForm" class="space-y-4">
      <div class="grid grid-cols-3 gap-3 text-center bg-slate-50 border border-slate-200 rounded p-3">
        <div><p class="text-xs text-slate-500">Total</p><p class="text-sm font-semibold">${money(order.total)}</p></div>
        <div><p class="text-xs text-slate-500">Paid</p><p class="text-sm font-semibold text-emerald-700">${money(order.paid)}</p></div>
        <div><p class="text-xs text-slate-500">Balance</p><p class="text-sm font-semibold ${order.balance ? 'text-red-700' : ''}">${money(order.balance)}</p></div>
      </div>
      <div class="grid sm:grid-cols-2 gap-4">
        <div><label class="lbl" for="pAmt">Amount (TSh)</label><input id="pAmt" name="amount" type="number" min="1" step="500" class="inp" value="${order.balance || ''}" required></div>
        <div><label class="lbl" for="pMeth">Method</label><select id="pMeth" name="method" class="inp">${S.cfg.paymentMethods.map(m => `<option>${m}</option>`).join('')}</select></div>
      </div>
      <div id="refWrap" class="hidden"><label class="lbl" for="pRef">Transaction reference</label><input id="pRef" name="ref" class="inp" placeholder="e.g. mobile money code" maxlength="40"></div>
      ${canRefund ? `<label class="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" name="refund" class="rounded border-slate-300"> This is a refund to the customer</label>` : ''}
    </form>`, footer: `<button class="btn-ghost" data-close>Cancel</button><button class="btn-primary" id="paySave">Save payment</button>` });
  const form = el.querySelector('#payForm'), meth = form.method, wrap = el.querySelector('#refWrap');
  meth.onchange = () => wrap.classList.toggle('hidden', meth.value === 'Cash');
  el.querySelector('#paySave').onclick = async e => {
    const f = readForm(form); e.target.disabled = true;
    try {
      await api.post(`/orders/${order.id}/payments`, { amount: f.amount, method: f.method, ref: f.ref, kind: f.refund ? 'refund' : undefined });
      closeModal(); toast('Payment recorded'); refreshAlertCounts(); if (done) done();
    } catch (err) { fail(err); e.target.disabled = false; }
  };
}

export function fittingModal(orderId, done) {
  const el = openModal({ title: 'Schedule fitting', body: `
    <form id="fitForm" class="space-y-4">
      <div class="grid sm:grid-cols-2 gap-4">
        <div><label class="lbl" for="fDate">Date</label><input id="fDate" name="date" type="date" class="inp" min="${todayISO()}" value="${addDays(todayISO(), 1)}" required></div>
        <div><label class="lbl" for="fTime">Time</label><input id="fTime" name="time" type="time" class="inp" value="10:00" step="900" required></div>
      </div>
      <div><label class="lbl" for="fType">Fitting type</label><select id="fType" name="type" class="inp">${S.cfg.fittingTypes.map(t => `<option>${t}</option>`).join('')}</select></div>
      <div><label class="lbl" for="fNotes">Notes (optional)</label><input id="fNotes" name="notes" class="inp" maxlength="300" placeholder="e.g. bring dress shoes"></div>
    </form>`, footer: `<button class="btn-ghost" data-close>Cancel</button><button class="btn-primary" id="fitSave">Schedule</button>` });
  el.querySelector('#fitSave').onclick = async e => {
    e.target.disabled = true;
    try { await api.post(`/orders/${orderId}/fittings`, readForm(el.querySelector('#fitForm'))); closeModal(); toast('Fitting scheduled'); if (done) done(); }
    catch (err) { fail(err); e.target.disabled = false; }
  };
}

export const canMove = o => can('orders.stage') || (S.me.role === 'tailor' && o.assigneeId === S.me.id);
