'use strict';
const express = require('express');
const fs = require('fs');
const crypto = require('crypto');
const store = require('./store');
const auth = require('./auth');
const alerts = require('./alerts');
const reports = require('./reports');
const present = require('./present');
const D = require('./domain');
const { STAGES, DONE, READY, can, todayISO, addDays, diffDays, orderTotal, orderPaid, orderBalance, uid, fmtNo } = D;

const r = express.Router();
const db = () => store.get();
const wrap = fn => (req, res, next) => { try { fn(req, res, next); } catch (e) { next(e); } };
const bad = (res, msg, code = 400) => res.status(code).json({ error: msg });
const str = (v, max = 200) => String(v == null ? '' : v).trim().slice(0, max);
const num = v => { const n = Number(v); return Number.isFinite(n) ? n : NaN; };
const isDate = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ''));
const need = perm => auth.requirePerm(perm);

function audit(req, action, entity, entityId, summary) {
  const d = db();
  d.audit.unshift({ id: uid('a_'), at: new Date().toISOString(), userId: req.user.id, userName: req.user.name, action, entity, entityId, summary });
  if (d.audit.length > 2000) d.audit.length = 2000;
}
const findOrder = (req, res) => {
  const o = db().orders.find(x => x.id === req.params.id);
  if (!o) { bad(res, 'Order not found', 404); return null; }
  return o;
};
const touch = o => { o.rev = (o.rev || 1) + 1; o.updatedAt = new Date().toISOString(); };

/* ------------------------------------------------------------------ health + auth */
r.get('/health', (req, res) => res.json({ ok: true, time: new Date().toISOString(), uptime: Math.round(process.uptime()), orders: db().orders.length, lastBackup: (store.listBackups()[0] || {}).at || null }));
r.post('/auth/login', auth.login);
r.post('/auth/logout', auth.logout);

r.use(auth.attachUser);
r.get('/session', (req, res) => res.json({ authenticated: !!req.user }));
r.get('/auth/me', auth.requireAuth, (req, res) => res.json({ user: req.user.id === 'api' ? req.user : auth.publicUser(req.user), perms: (D.ROLES[req.user.role] || {}).perms }));
r.use(auth.requireAuth);

const userCan = u => Object.fromEntries(['orders.write', 'orders.stage', 'orders.delete', 'payments.write', 'finance.read', 'customers.write', 'reports.read', 'inventory.write', 'staff.manage', 'settings.manage', 'audit.read', 'backup.manage', 'fittings.write', 'notify.send', 'delivery.override', 'alerts.manage'].map(p => [p, can(u, p) || (p === 'staff.manage' && u.role === 'manager')]));

r.get('/bootstrap', (req, res) => {
  const d = db(); const s = d.settings;
  res.json({
    me: auth.publicUser(req.user), can: userCan(req.user),
    shop: s.shop, policies: s.policies, garments: s.garments, templates: can(req.user, 'notify.send') ? s.templates : {},
    stages: STAGES, measureFields: D.MEASURE_FIELDS, paymentMethods: D.PAYMENT_METHODS, fittingTypes: D.FITTING_TYPES, orderTypes: D.ORDER_TYPES,
    roles: Object.entries(D.ROLES).filter(([k]) => k !== 'integration').map(([id, v]) => ({ id, label: v.label })),
    users: d.users.map(u => ({ id: u.id, name: u.name, role: u.role, title: u.title, color: u.color, active: u.active })),
    alertCounts: alerts.counts(alerts.compute(d)), today: todayISO(),
  });
});

r.get('/dashboard', wrap((req, res) => res.json(reports.dashboard(db(), req.user))));

r.get('/search', wrap((req, res) => {
  const q = str(req.query.q, 60).toLowerCase(); if (q.length < 2) return res.json({ orders: [], customers: [] });
  const d = db();
  const digits = q.replace(/\D/g, '');
  const customers = d.customers.filter(c => c.name.toLowerCase().includes(q) || (digits.length >= 3 && c.phone.replace(/\D/g, '').includes(digits))).slice(0, 5).map(c => present.customerCompact(d, c, req.user));
  const orders = d.orders.filter(o => fmtNo(o.no).toLowerCase().includes(q) || String(o.no) === q || customers.some(c => c.id === o.customerId)).slice(0, 6).map(o => present.orderCompact(d, o, req.user));
  res.json({ orders, customers });
}));

/* ------------------------------------------------------------------ orders */
function matchStatus(o, status, today) {
  const left = diffDays(o.dueDate, today);
  switch (status) {
    case 'active': return !o.cancelled && o.stage < DONE;
    case 'overdue': return !o.cancelled && o.stage < READY && left < 0;
    case 'today': return !o.cancelled && o.stage < READY && left === 0;
    case 'week': return !o.cancelled && o.stage < DONE && left >= 0 && left <= 7;
    case 'ready': return !o.cancelled && o.stage === READY;
    case 'unpaid': return !o.cancelled && orderBalance(o) > 0;
    case 'delivered': return !o.cancelled && o.stage === DONE;
    case 'cancelled': return !!o.cancelled;
    default: return true;
  }
}

r.get('/orders', need('orders.read'), wrap((req, res) => {
  const d = db(); const today = todayISO(); const q = str(req.query.q, 60).toLowerCase();
  let list = d.orders.filter(o => matchStatus(o, req.query.status || 'all', today));
  if (req.query.stage !== undefined && req.query.stage !== '') list = list.filter(o => o.stage === Number(req.query.stage));
  if (req.query.assignee) list = list.filter(o => req.query.assignee === 'none' ? !o.assigneeId : o.assigneeId === req.query.assignee);
  if (req.query.customerId) list = list.filter(o => o.customerId === req.query.customerId);
  if (q) list = list.filter(o => {
    const c = d.customers.find(x => x.id === o.customerId) || {};
    return [fmtNo(o.no), c.name, c.phone, ...o.items.map(i => i.garmentName)].join(' ').toLowerCase().includes(q);
  });
  const rows = list.map(o => present.orderCompact(d, o, req.user));
  rows.sort((a, b) => (a.stage === DONE) - (b.stage === DONE) || a.dueDate.localeCompare(b.dueDate) || b.no - a.no);
  const limit = Math.min(Number(req.query.limit) || 500, 1000);
  res.json({ total: rows.length, orders: rows.slice(0, limit) });
}));

r.get('/orders/:id', need('orders.read'), wrap((req, res) => {
  const o = findOrder(req, res); if (!o) return;
  res.json({ order: present.orderFull(db(), o, req.user) });
}));

function cleanItems(items, settings) {
  if (!Array.isArray(items) || !items.length) return { error: 'Add at least one garment.' };
  if (items.length > 30) return { error: 'Too many items on one order.' };
  const out = [];
  for (const it of items) {
    const g = settings.garments.find(x => x.id === it.garment);
    if (!g) return { error: 'Unknown garment type.' };
    const qty = Math.round(num(it.qty || 1)); const price = num(it.price === '' || it.price == null ? g.price : it.price);
    if (!(qty >= 1 && qty <= 500)) return { error: 'Quantity must be between 1 and 500.' };
    if (!(price >= 0 && price <= 50000000)) return { error: 'Price is not valid.' };
    const m = {};
    Object.entries(it.m || {}).forEach(([k, v]) => { const n = num(v); if (D.MEASURE_FIELDS.some(f => f.key === k) && n > 0 && n < 300) m[k] = n; });
    out.push({ id: it.id || uid('i_'), garment: g.id, garmentName: g.name, qty, price, fabric: str(it.fabric, 80), fabricId: it.fabricId || null, fabricUsed: Math.max(0, num(it.fabricUsed) || 0), style: str(it.style, 400), m, fabricDeducted: !!it.fabricDeducted });
  }
  return { items: out };
}

function resolveCustomer(d, body, req) {
  if (body.customerId) return d.customers.find(c => c.id === body.customerId) || null;
  const nc = body.customer || {}; const name = str(nc.name, 80);
  if (!name) return null;
  const digits = String(nc.phone || '').replace(/\D/g, '');
  const dupe = digits.length >= 7 && d.customers.find(c => c.phone.replace(/\D/g, '') === digits);
  if (dupe) return dupe;
  const c = { id: uid('c_'), name, phone: str(nc.phone, 30), email: str(nc.email, 80), address: str(nc.address, 120), notes: '', tags: [], createdAt: new Date().toISOString(), measurements: [] };
  d.customers.push(c); audit(req, 'customer.create', 'customer', c.id, `Added customer ${c.name}`);
  return c;
}

r.post('/orders', need('orders.write'), wrap((req, res) => {
  const d = db(); const b = req.body || {};
  const cust = resolveCustomer(d, b, req); if (!cust) return bad(res, 'Choose a customer or enter a new customer name.');
  if (!isDate(b.dueDate)) return bad(res, 'Due date is required.');
  const orderDate = isDate(b.orderDate) ? b.orderDate : todayISO();
  if (b.dueDate < orderDate) return bad(res, 'Due date cannot be before the order date.');
  const ci = cleanItems(b.items, d.settings); if (ci.error) return bad(res, ci.error);
  const assignee = b.assigneeId ? d.users.find(u => u.id === b.assigneeId && u.active) : null;
  if (b.assigneeId && !assignee) return bad(res, 'Assigned person not found.');
  d.seq.order++;
  const now = new Date().toISOString();
  const o = { id: uid('o_'), no: d.seq.order, customerId: cust.id, type: D.ORDER_TYPES.some(t => t.id === b.type) ? b.type : 'bespoke', priority: b.priority === 'rush' ? 'rush' : 'normal',
    items: ci.items, discount: Math.max(0, num(b.discount) || 0), assigneeId: assignee ? assignee.id : null, orderDate, dueDate: b.dueDate, stage: 0, cancelled: false,
    createdBy: req.user.id, createdAt: now, rev: 1, stageLog: [{ stage: 0, at: now, by: req.user.id }], payments: [], fittings: [], notes: [], messages: [] };
  const total = orderTotal(o);
  if (o.discount > total + o.discount) return bad(res, 'Discount is larger than the order value.');
  const dep = b.deposit || {}; const depAmt = Math.max(0, num(dep.amount) || 0);
  if (depAmt > total) return bad(res, 'Deposit is more than the order total.');
  if (depAmt > 0) o.payments.push({ id: uid('p_'), amount: depAmt, method: D.PAYMENT_METHODS.includes(dep.method) ? dep.method : 'Cash', ref: str(dep.ref, 40), kind: 'deposit', at: now, by: req.user.id });
  if (str(b.notes, 600)) o.notes.push({ id: uid('n_'), text: str(b.notes, 600), at: now, by: req.user.id });
  if (b.saveMeasurements) {
    o.items.forEach(i => { if (Object.keys(i.m).length) cust.measurements.unshift({ id: uid('m_'), label: `${i.garmentName} (${fmtNo(o.no)})`, takenAt: orderDate, takenBy: req.user.id, values: i.m, notes: '' }); });
  }
  d.orders.push(o);
  audit(req, 'order.create', 'order', o.id, `Created ${fmtNo(o.no)} for ${cust.name} (TSh ${total.toLocaleString('en-US')})`);
  store.save();
  res.status(201).json({ order: present.orderFull(d, o, req.user), minDepositMet: total ? depAmt / total * 100 >= d.settings.policies.minDepositPct : true });
}));

r.patch('/orders/:id', need('orders.write'), wrap((req, res) => {
  const o = findOrder(req, res); if (!o) return; const d = db(); const b = req.body || {};
  if (b.rev !== undefined && Number(b.rev) !== (o.rev || 1)) return bad(res, 'This order was changed by someone else. Reload it and try again.', 409);
  if (o.stage === DONE) return bad(res, 'Delivered orders are locked.', 409);
  if (b.dueDate !== undefined) { if (!isDate(b.dueDate)) return bad(res, 'Due date is not valid.'); o.dueDate = b.dueDate; }
  if (b.priority) o.priority = b.priority === 'rush' ? 'rush' : 'normal';
  if (b.type && D.ORDER_TYPES.some(t => t.id === b.type)) o.type = b.type;
  if (b.discount !== undefined) o.discount = Math.max(0, num(b.discount) || 0);
  if (b.assigneeId !== undefined) { const u = b.assigneeId ? d.users.find(x => x.id === b.assigneeId && x.active) : null; if (b.assigneeId && !u) return bad(res, 'Assigned person not found.'); o.assigneeId = u ? u.id : null; }
  if (b.items) { const ci = cleanItems(b.items, d.settings); if (ci.error) return bad(res, ci.error); ci.items.forEach(ni => { const old = o.items.find(x => x.id === ni.id); if (old && old.fabricDeducted) { ni.fabricDeducted = true; } }); o.items = ci.items; }
  if (orderTotal(o) < orderPaid(o)) return bad(res, 'New total is lower than what the customer has already paid. Record a refund first.');
  touch(o); audit(req, 'order.update', 'order', o.id, `Updated ${fmtNo(o.no)}`); store.save();
  res.json({ order: present.orderFull(d, o, req.user) });
}));

r.post('/orders/:id/cancel', need('orders.delete'), wrap((req, res) => {
  const o = findOrder(req, res); if (!o) return;
  if (o.stage === DONE) return bad(res, 'Delivered orders cannot be cancelled.', 409);
  o.cancelled = true; o.cancelReason = str(req.body.reason, 200); touch(o);
  audit(req, 'order.cancel', 'order', o.id, `Cancelled ${fmtNo(o.no)}${o.cancelReason ? ': ' + o.cancelReason : ''}`); store.save();
  res.json({ order: present.orderFull(db(), o, req.user) });
}));
r.post('/orders/:id/restore', need('orders.delete'), wrap((req, res) => {
  const o = findOrder(req, res); if (!o) return; o.cancelled = false; touch(o);
  audit(req, 'order.restore', 'order', o.id, `Restored ${fmtNo(o.no)}`); store.save();
  res.json({ order: present.orderFull(db(), o, req.user) });
}));

r.post('/orders/:id/stage', wrap((req, res) => {
  const o = findOrder(req, res); if (!o) return; const d = db();
  const allowed = can(req.user, 'orders.stage') || (can(req.user, 'orders.stage.own') && o.assigneeId === req.user.id);
  if (!allowed) return bad(res, can(req.user, 'orders.stage.own') ? 'You can only move jobs assigned to you.' : 'Your role does not allow this action.', 403);
  const to = Number(req.body.stage);
  if (!Number.isInteger(to) || to < 0 || to > DONE) return bad(res, 'Unknown stage.');
  if (o.cancelled) return bad(res, 'This order is cancelled.', 409);
  if (to === o.stage) return res.json({ order: present.orderFull(d, o, req.user) });
  if (to === DONE) {
    if (o.stage < READY) return bad(res, 'Mark the order Ready before delivering it.', 409);
    if (d.settings.policies.requireFullPaymentOnDelivery && orderBalance(o) > 0) {
      if (!(req.body.force && can(req.user, 'delivery.override'))) return bad(res, `Balance of TSh ${orderBalance(o).toLocaleString('en-US')} is unpaid. Collect payment before delivery.`, 409);
    }
  }
  if (to < o.stage && o.stage === DONE && !can(req.user, 'delivery.override')) return bad(res, 'Only a manager can reopen a delivered order.', 403);
  // deduct fabric stock the first time work reaches Cutting
  if (to >= 1) o.items.forEach(i => { if (i.fabricId && !i.fabricDeducted && i.fabricUsed > 0) { const f = d.fabrics.find(x => x.id === i.fabricId); if (f) { f.stock = Math.max(0, Math.round((f.stock - i.fabricUsed) * 10) / 10); } i.fabricDeducted = true; } });
  const from = o.stage; o.stage = to;
  o.stageLog.push({ stage: to, at: new Date().toISOString(), by: req.user.id });
  if (to === DONE) o.deliveredAt = new Date().toISOString(); else if (from === DONE) o.deliveredAt = null;
  touch(o);
  audit(req, 'order.stage', 'order', o.id, `${fmtNo(o.no)} moved ${STAGES[from].name} to ${STAGES[to].name}`); store.save();
  res.json({ order: present.orderFull(d, o, req.user), suggestNotify: to === READY ? 'ready' : null });
}));

r.post('/orders/:id/payments', need('payments.write'), wrap((req, res) => {
  const o = findOrder(req, res); if (!o) return; const b = req.body || {};
  const amount = Math.round(num(b.amount)); const kind = b.kind === 'refund' ? 'refund' : (orderPaid(o) === 0 ? 'deposit' : 'payment');
  if (!(amount > 0)) return bad(res, 'Enter an amount greater than zero.');
  if (kind === 'refund') { if (!can(req.user, 'delivery.override')) return bad(res, 'Only a manager can issue refunds.', 403); if (amount > orderPaid(o)) return bad(res, 'Refund is more than the customer has paid.'); }
  else if (amount > orderBalance(o)) return bad(res, `Amount is more than the balance (TSh ${orderBalance(o).toLocaleString('en-US')}).`);
  const method = D.PAYMENT_METHODS.includes(b.method) ? b.method : 'Cash';
  if (method !== 'Cash' && !str(b.ref, 40)) return bad(res, 'Enter the transaction reference for this payment method.');
  o.payments.push({ id: uid('p_'), amount, method, ref: str(b.ref, 40), kind, at: new Date().toISOString(), by: req.user.id });
  touch(o); audit(req, 'payment.add', 'order', o.id, `${kind === 'refund' ? 'Refunded' : 'Received'} TSh ${amount.toLocaleString('en-US')} (${method}) on ${fmtNo(o.no)}`); store.save();
  res.status(201).json({ order: present.orderFull(db(), o, req.user) });
}));

r.post('/orders/:id/fittings', need('fittings.write'), wrap((req, res) => {
  const o = findOrder(req, res); if (!o) return; const b = req.body || {};
  if (!isDate(b.date) || !/^\d{2}:\d{2}$/.test(b.time || '')) return bad(res, 'Choose a fitting date and time.');
  o.fittings.push({ id: uid('t_'), date: b.date, time: b.time, type: D.FITTING_TYPES.includes(b.type) ? b.type : 'First fitting', status: 'scheduled', notes: str(b.notes, 300) });
  touch(o); audit(req, 'fitting.add', 'order', o.id, `Scheduled fitting for ${fmtNo(o.no)} on ${b.date} ${b.time}`); store.save();
  res.status(201).json({ order: present.orderFull(db(), o, req.user) });
}));
r.patch('/orders/:id/fittings/:fid', need('fittings.write'), wrap((req, res) => {
  const o = findOrder(req, res); if (!o) return; const f = o.fittings.find(x => x.id === req.params.fid); if (!f) return bad(res, 'Fitting not found', 404);
  const b = req.body || {};
  if (b.status && ['scheduled', 'done', 'missed', 'cancelled'].includes(b.status)) f.status = b.status;
  if (b.date && isDate(b.date)) f.date = b.date; if (b.time && /^\d{2}:\d{2}$/.test(b.time)) f.time = b.time;
  if (b.notes !== undefined) f.notes = str(b.notes, 300);
  touch(o); audit(req, 'fitting.update', 'order', o.id, `Fitting on ${fmtNo(o.no)} set to ${f.status}`); store.save();
  res.json({ order: present.orderFull(db(), o, req.user) });
}));

r.get('/fittings', need('orders.read'), wrap((req, res) => {
  const d = db(); const from = isDate(req.query.from) ? req.query.from : todayISO(); const to = isDate(req.query.to) ? req.query.to : addDays(from, 6);
  const list = [];
  d.orders.forEach(o => { if (o.cancelled) return; const c = present.orderCompact(d, o, req.user); (o.fittings || []).forEach(f => { if (f.date >= from && f.date <= to) list.push({ ...f, orderId: o.id, ref: c.ref, customerName: c.customerName, customerPhone: c.customerPhone, assigneeName: c.assigneeName, garments: c.items.map(i => i.garmentName).join(', ') }); }); });
  list.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  res.json({ from, to, fittings: list });
}));

r.post('/orders/:id/notes', need('orders.read'), wrap((req, res) => {
  const o = findOrder(req, res); if (!o) return; const text = str(req.body.text, 600); if (!text) return bad(res, 'Write a note first.');
  o.notes.push({ id: uid('n_'), text, at: new Date().toISOString(), by: req.user.id }); touch(o); store.save();
  res.status(201).json({ order: present.orderFull(db(), o, req.user) });
}));

function fillTemplate(d, o, tpl, extra = {}) {
  const c = d.customers.find(x => x.id === o.customerId) || {}; const s = d.settings.shop;
  const f = o.fittings.filter(x => x.status === 'scheduled').sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))[0] || {};
  const v = { name: (c.name || '').split(' ')[0], order: fmtNo(o.no), items: o.items.map(i => i.garmentName).join(', '), due: o.dueDate, balance: orderBalance(o).toLocaleString('en-US'), shop: s.name, phone: s.phone, date: f.date || '', time: f.time || '', days: o.stage === READY ? diffDays(todayISO(), alerts.stageSince(o)) : '', ...extra };
  return tpl.replace(/\{(\w+)\}/g, (m, k) => (v[k] !== undefined ? v[k] : m));
}
r.post('/orders/:id/notify', need('notify.send'), wrap((req, res) => {
  const o = findOrder(req, res); if (!o) return; const d = db();
  const key = str(req.body.template, 20); const tpl = d.settings.templates[key]; if (!tpl && !req.body.text) return bad(res, 'Choose a message template.');
  const text = str(req.body.text, 480) || fillTemplate(d, o, tpl);
  const c = d.customers.find(x => x.id === o.customerId);
  if (!c || !c.phone) return bad(res, 'This customer has no phone number.');
  // MOCK: a real build would call an SMS/WhatsApp gateway here (e.g. Africa's Talking, Twilio)
  const msg = { id: uid('s_'), channel: 'SMS (mock)', template: key || 'custom', text, to: c.phone, at: new Date().toISOString(), by: req.user.id };
  o.messages.push(msg); audit(req, 'notify.send', 'order', o.id, `Sent "${key || 'custom'}" message to ${c.name} for ${fmtNo(o.no)}`); store.save();
  res.status(201).json({ message: msg, order: present.orderFull(d, o, req.user) });
}));
r.post('/orders/:id/notify/preview', need('notify.send'), wrap((req, res) => {
  const o = findOrder(req, res); const d = db(); const tpl = d.settings.templates[str(req.body.template, 20)];
  if (!o) return; if (!tpl) return bad(res, 'Unknown template.');
  res.json({ text: fillTemplate(d, o, tpl) });
}));

/* ------------------------------------------------------------------ customers */
r.get('/customers', need('customers.read'), wrap((req, res) => {
  const d = db(); const q = str(req.query.q, 60).toLowerCase(); const digits = q.replace(/\D/g, '');
  let list = d.customers; if (q) list = list.filter(c => c.name.toLowerCase().includes(q) || (digits.length >= 3 && c.phone.replace(/\D/g, '').includes(digits)));
  res.json({ customers: list.map(c => present.customerCompact(d, c, req.user)).sort((a, b) => a.name.localeCompare(b.name)) });
}));
r.get('/customers/:id', need('customers.read'), wrap((req, res) => {
  const d = db(); const c = d.customers.find(x => x.id === req.params.id); if (!c) return bad(res, 'Customer not found', 404);
  res.json({ customer: { ...present.customerCompact(d, c, req.user), measurements: c.measurements.map(m => ({ ...m, byName: present.userName(d, m.takenBy) })) }, orders: d.orders.filter(o => o.customerId === c.id).map(o => present.orderCompact(d, o, req.user)).sort((a, b) => b.no - a.no) });
}));
r.post('/customers', need('customers.write'), wrap((req, res) => {
  const d = db(); const b = req.body || {}; const name = str(b.name, 80); if (!name) return bad(res, 'Customer name is required.');
  const digits = String(b.phone || '').replace(/\D/g, '');
  if (digits.length >= 7 && d.customers.some(c => c.phone.replace(/\D/g, '') === digits)) return bad(res, 'A customer with this phone number already exists.', 409);
  const c = { id: uid('c_'), name, phone: str(b.phone, 30), email: str(b.email, 80), address: str(b.address, 120), notes: str(b.notes, 500), tags: [], createdAt: new Date().toISOString(), measurements: [] };
  d.customers.push(c); audit(req, 'customer.create', 'customer', c.id, `Added customer ${c.name}`); store.save();
  res.status(201).json({ customer: present.customerCompact(d, c, req.user) });
}));
r.patch('/customers/:id', need('customers.write'), wrap((req, res) => {
  const d = db(); const c = d.customers.find(x => x.id === req.params.id); if (!c) return bad(res, 'Customer not found', 404); const b = req.body || {};
  if (b.name !== undefined) { if (!str(b.name)) return bad(res, 'Customer name is required.'); c.name = str(b.name, 80); }
  ['phone', 'email', 'address'].forEach(k => { if (b[k] !== undefined) c[k] = str(b[k], 120); });
  if (b.notes !== undefined) c.notes = str(b.notes, 500);
  if (Array.isArray(b.tags)) c.tags = b.tags.map(t => str(t, 20)).filter(Boolean).slice(0, 5);
  audit(req, 'customer.update', 'customer', c.id, `Updated customer ${c.name}`); store.save();
  res.json({ customer: present.customerCompact(d, c, req.user) });
}));
r.post('/customers/:id/measurements', need('customers.write'), wrap((req, res) => {
  const d = db(); const c = d.customers.find(x => x.id === req.params.id); if (!c) return bad(res, 'Customer not found', 404); const b = req.body || {};
  const values = {}; Object.entries(b.values || {}).forEach(([k, v]) => { const n = num(v); if (D.MEASURE_FIELDS.some(f => f.key === k) && n > 0 && n < 300) values[k] = n; });
  if (!Object.keys(values).length) return bad(res, 'Enter at least one measurement.');
  c.measurements.unshift({ id: uid('m_'), label: str(b.label, 60) || 'Measurements', takenAt: todayISO(), takenBy: req.user.id, values, notes: str(b.notes, 300) });
  audit(req, 'measurement.add', 'customer', c.id, `Saved measurements for ${c.name}`); store.save();
  res.status(201).json({ measurements: c.measurements });
}));

/* ------------------------------------------------------------------ alerts */
r.get('/alerts', need('orders.read'), wrap((req, res) => {
  const list = alerts.compute(db(), { includeSnoozed: req.query.all === '1' });
  res.json({ counts: alerts.counts(list.filter(a => !a.snoozedUntil)), alerts: list, rules: db().settings.alertRules });
}));
r.post('/alerts/snooze', need('alerts.manage'), wrap((req, res) => {
  const d = db(); const key = str(req.body.key, 80); const days = Math.min(Math.max(Math.round(num(req.body.days) || 1), 1), 30);
  if (!key) return bad(res, 'Missing alert key.');
  d.snoozes = (d.snoozes || []).filter(s => s.key !== key && s.until > todayISO());
  d.snoozes.push({ key, until: addDays(todayISO(), days), by: req.user.id, at: new Date().toISOString() });
  audit(req, 'alert.snooze', 'alert', key, `Snoozed alert ${key} for ${days} day(s)`); store.save(); res.json({ ok: true });
}));
r.delete('/alerts/snooze/:key', need('alerts.manage'), wrap((req, res) => {
  const d = db(); d.snoozes = (d.snoozes || []).filter(s => s.key !== req.params.key); store.save(); res.json({ ok: true });
}));

/* ------------------------------------------------------------------ reports */
r.get('/reports/summary', need('reports.read'), wrap((req, res) => {
  const to = isDate(req.query.to) ? req.query.to : todayISO(); const from = isDate(req.query.from) ? req.query.from : addDays(to, -29);
  if (from > to) return bad(res, 'The start date is after the end date.');
  res.json(reports.summary(db(), from, to));
}));
r.get('/reports/orders.csv', need('reports.read'), wrap((req, res) => {
  const d = db(); const esc = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  const rows = [['Order', 'Customer', 'Phone', 'Items', 'Type', 'Order date', 'Due date', 'Stage', 'Assigned to', 'Total', 'Paid', 'Balance'].join(',')];
  d.orders.forEach(o => { const c = present.orderCompact(d, o, req.user); rows.push([c.ref, c.customerName, c.customerPhone, c.items.map(i => `${i.qty}x ${i.garmentName}`).join('; '), c.type, c.orderDate, c.dueDate, c.cancelled ? 'Cancelled' : c.stageName, c.assigneeName, c.total, c.paid, c.balance].map(esc).join(',')); });
  res.setHeader('Content-Type', 'text/csv'); res.setHeader('Content-Disposition', `attachment; filename="orders-${todayISO()}.csv"`); res.send(rows.join('\n'));
}));

/* ------------------------------------------------------------------ staff */
r.get('/staff', need('staff.read'), wrap((req, res) => {
  const d = db(); const wl = Object.fromEntries(reports.workload(d).map(w => [w.id, w]));
  res.json({ staff: d.users.map(u => ({ ...auth.publicUser(u), open: (wl[u.id] || {}).open || 0, overdue: (wl[u.id] || {}).overdue || 0 })) });
}));
const canManageStaff = req => req.user.role === 'owner' || req.user.role === 'manager';
r.post('/staff', wrap((req, res) => {
  if (!canManageStaff(req)) return bad(res, 'Your role does not allow this action.', 403);
  const d = db(); const b = req.body || {}; const username = str(b.username, 30).toLowerCase().replace(/[^a-z0-9._-]/g, '');
  if (!str(b.name) || !username) return bad(res, 'Name and username are required.');
  if (d.users.some(u => u.username === username)) return bad(res, 'That username is taken.', 409);
  if (String(b.password || '').length < 8) return bad(res, 'Password must be at least 8 characters.');
  if (!D.ROLES[b.role] || b.role === 'integration') return bad(res, 'Choose a role.');
  if (b.role === 'owner' && req.user.role !== 'owner') return bad(res, 'Only the owner can create another owner.', 403);
  const colors = ['#1d4ed8', '#0f766e', '#9333ea', '#b45309', '#be185d', '#475569', '#15803d'];
  const u = { id: uid('u_'), name: str(b.name, 60), username, role: b.role, title: str(b.title, 60), phone: str(b.phone, 30), color: colors[d.users.length % colors.length], active: true, password: auth.hashPassword(String(b.password)), lastLogin: null };
  d.users.push(u); audit(req, 'staff.create', 'user', u.id, `Added ${u.name} as ${u.role}`); store.save();
  res.status(201).json({ user: auth.publicUser(u) });
}));
r.patch('/staff/:id', wrap((req, res) => {
  if (!canManageStaff(req)) return bad(res, 'Your role does not allow this action.', 403);
  const d = db(); const u = d.users.find(x => x.id === req.params.id); if (!u) return bad(res, 'User not found', 404); const b = req.body || {};
  if (u.role === 'owner' && req.user.role !== 'owner') return bad(res, 'Only the owner can edit the owner account.', 403);
  if (b.name !== undefined && str(b.name)) u.name = str(b.name, 60);
  if (b.title !== undefined) u.title = str(b.title, 60); if (b.phone !== undefined) u.phone = str(b.phone, 30);
  if (b.role && D.ROLES[b.role] && b.role !== 'integration') { if (b.role === 'owner' && req.user.role !== 'owner') return bad(res, 'Only the owner can grant the owner role.', 403); if (u.role === 'owner' && b.role !== 'owner' && d.users.filter(x => x.role === 'owner' && x.active).length < 2) return bad(res, 'There must be at least one active owner.'); u.role = b.role; }
  if (b.active !== undefined) { if (u.id === req.user.id && !b.active) return bad(res, 'You cannot deactivate your own account.'); u.active = !!b.active; }
  if (b.password) { if (String(b.password).length < 8) return bad(res, 'Password must be at least 8 characters.'); u.password = auth.hashPassword(String(b.password)); }
  audit(req, 'staff.update', 'user', u.id, `Updated ${u.name}`); store.save();
  res.json({ user: auth.publicUser(u) });
}));

/* ------------------------------------------------------------------ inventory */
r.get('/inventory', need('inventory.read'), (req, res) => res.json({ fabrics: db().fabrics }));
r.post('/inventory', need('inventory.write'), wrap((req, res) => {
  const d = db(); const b = req.body || {}; if (!str(b.name)) return bad(res, 'Material name is required.');
  const f = { id: uid('f_'), name: str(b.name, 80), kind: str(b.kind, 40) || 'General', unit: str(b.unit, 8) || 'm', stock: Math.max(0, num(b.stock) || 0), reorderLevel: Math.max(0, num(b.reorderLevel) || 0), costPerUnit: Math.max(0, num(b.costPerUnit) || 0) };
  d.fabrics.push(f); audit(req, 'inventory.create', 'fabric', f.id, `Added material ${f.name}`); store.save(); res.status(201).json({ fabric: f });
}));
r.patch('/inventory/:id', need('inventory.write'), wrap((req, res) => {
  const d = db(); const f = d.fabrics.find(x => x.id === req.params.id); if (!f) return bad(res, 'Material not found', 404); const b = req.body || {};
  if (b.name !== undefined && str(b.name)) f.name = str(b.name, 80); if (b.kind !== undefined) f.kind = str(b.kind, 40);
  if (b.reorderLevel !== undefined) f.reorderLevel = Math.max(0, num(b.reorderLevel) || 0); if (b.costPerUnit !== undefined) f.costPerUnit = Math.max(0, num(b.costPerUnit) || 0);
  if (b.restock !== undefined) { const n = num(b.restock); if (!(n > 0)) return bad(res, 'Enter a quantity greater than zero.'); f.stock = Math.round((f.stock + n) * 10) / 10; audit(req, 'inventory.restock', 'fabric', f.id, `Restocked ${f.name} by ${n} ${f.unit}`); }
  store.save(); res.json({ fabric: f });
}));

/* ------------------------------------------------------------------ settings, audit, backups */
r.get('/settings', need('settings.manage'), (req, res) => { const s = db().settings; res.json({ shop: s.shop, alertRules: s.alertRules, policies: s.policies, garments: s.garments, templates: s.templates, apiKey: s.apiKey }); });
r.patch('/settings', need('settings.manage'), wrap((req, res) => {
  const s = db().settings; const b = req.body || {};
  if (b.shop) Object.keys(s.shop).forEach(k => { if (b.shop[k] !== undefined) s.shop[k] = str(b.shop[k], 120); });
  if (b.alertRules) Object.keys(s.alertRules).forEach(k => { const n = num(b.alertRules[k]); if (b.alertRules[k] !== undefined && n >= 0 && n <= 365) s.alertRules[k] = Math.round(n); });
  if (b.policies) { const p = b.policies; if (p.minDepositPct !== undefined) s.policies.minDepositPct = Math.min(100, Math.max(0, Math.round(num(p.minDepositPct) || 0))); if (p.storageDays !== undefined) s.policies.storageDays = Math.max(1, Math.round(num(p.storageDays) || 30)); if (p.requireFullPaymentOnDelivery !== undefined) s.policies.requireFullPaymentOnDelivery = !!p.requireFullPaymentOnDelivery; s.alertRules.minDepositPct = s.policies.minDepositPct; }
  if (Array.isArray(b.garments)) b.garments.forEach(g => { const t = s.garments.find(x => x.id === g.id); if (t) { if (num(g.price) >= 0) t.price = Math.round(num(g.price)); if (num(g.days) >= 0) t.days = Math.round(num(g.days)); } });
  if (b.templates) Object.keys(s.templates).forEach(k => { if (b.templates[k] !== undefined) s.templates[k] = str(b.templates[k], 480); });
  audit(req, 'settings.update', 'settings', '', 'Updated shop settings'); store.save(); res.json({ ok: true });
}));
r.post('/settings/api-key', need('settings.manage'), wrap((req, res) => {
  db().settings.apiKey = 'tp_live_' + crypto.randomBytes(12).toString('hex'); audit(req, 'settings.apikey', 'settings', '', 'Regenerated API key'); store.save(); res.json({ apiKey: db().settings.apiKey });
}));
r.get('/audit', need('audit.read'), (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 100, 500); const q = str(req.query.q, 40).toLowerCase();
  let list = db().audit; if (q) list = list.filter(a => (a.summary + a.action + (a.userName || '')).toLowerCase().includes(q));
  res.json({ audit: list.slice(0, limit) });
});

r.get('/backups', need('backup.manage'), (req, res) => res.json({ backups: store.listBackups() }));
r.post('/backups', need('backup.manage'), wrap((req, res) => { const f = store.snapshot('manual'); audit(req, 'backup.create', 'system', f, 'Created manual backup'); store.save(); res.status(201).json({ file: f, backups: store.listBackups() }); }));
r.get('/backups/export', need('backup.manage'), (req, res) => { store.flushNow(); res.setHeader('Content-Disposition', `attachment; filename="tailorpro-export-${todayISO()}.json"`); res.type('json').send(JSON.stringify(db())); });
r.get('/backups/:file', need('backup.manage'), (req, res) => { const p = store.backupPath(req.params.file); if (!p) return bad(res, 'Backup not found', 404); res.download(p); });
r.post('/backups/restore', need('backup.manage'), wrap((req, res) => {
  let data;
  if (req.body.file) { const p = store.backupPath(req.body.file); if (!p) return bad(res, 'Backup not found', 404); data = JSON.parse(fs.readFileSync(p, 'utf8')); }
  else data = req.body.data;
  if (!data || !Array.isArray(data.orders) || !Array.isArray(data.users) || !Array.isArray(data.customers) || !data.settings) return bad(res, 'That file is not a valid TailorPro backup.');
  store.snapshot('before-restore'); store.replace(data);
  audit(req, 'backup.restore', 'system', '', `Restored data (${data.orders.length} orders)`); store.save(); res.json({ ok: true, orders: data.orders.length });
}));

r.get('/docs', (req, res) => res.json(require('./docs')));

r.use((req, res) => bad(res, 'Endpoint not found', 404));
module.exports = r;
