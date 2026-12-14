'use strict';
const { STAGES, DONE, READY, todayISO, addDays, diffDays, orderTotal, orderPaid, orderBalance, can } = require('./domain');
const { orderCompact, nextFitting } = require('./present');
const alerts = require('./alerts');

const dateOf = iso => String(iso || '').slice(0, 10);
const paidInRange = (o, from, to) => (o.payments || []).filter(p => dateOf(p.at) >= from && dateOf(p.at) <= to)
  .reduce((s, p) => s + (p.kind === 'refund' ? -p.amount : p.amount), 0);

function workload(db) {
  return db.users.filter(u => u.active && ['tailor', 'manager', 'owner'].includes(u.role) && (u.role === 'tailor' || db.orders.some(o => o.assigneeId === u.id))).map(u => {
    const mine = db.orders.filter(o => o.assigneeId === u.id && !o.cancelled);
    const open = mine.filter(o => o.stage < DONE);
    const stages = STAGES.slice(0, DONE).map(s => open.filter(o => o.stage === s.id).length);
    return { id: u.id, name: u.name, title: u.title, color: u.color, open: open.length, overdue: open.filter(o => o.stage < READY && diffDays(o.dueDate, todayISO()) < 0).length, ready: open.filter(o => o.stage === READY).length, stages };
  });
}

function dashboard(db, user) {
  const today = todayISO();
  const active = db.orders.filter(o => !o.cancelled && o.stage < DONE);
  const finance = can(user, 'finance.read');
  const monthStart = today.slice(0, 8) + '01';
  const thirty = addDays(today, -30);
  const delivered30 = db.orders.filter(o => o.stage === DONE && !o.cancelled && dateOf(o.deliveredAt) >= thirty);
  const onTime = delivered30.filter(o => dateOf(o.deliveredAt) <= o.dueDate).length;
  const al = alerts.compute(db);
  const kpis = {
    active: active.length,
    overdue: active.filter(o => o.stage < READY && o.dueDate < today).length,
    dueToday: active.filter(o => o.stage < READY && o.dueDate === today).length,
    dueWeek: active.filter(o => { const d = diffDays(o.dueDate, today); return d >= 0 && d <= 7; }).length,
    ready: active.filter(o => o.stage === READY).length,
    onTimeRate: delivered30.length ? Math.round(onTime / delivered30.length * 100) : null,
    deliveredMonth: db.orders.filter(o => o.stage === DONE && dateOf(o.deliveredAt) >= monthStart).length,
  };
  if (finance) {
    kpis.outstanding = db.orders.filter(o => !o.cancelled).reduce((s, o) => s + orderBalance(o), 0);
    kpis.revenueToday = db.orders.reduce((s, o) => s + paidInRange(o, today, today), 0);
    kpis.revenueMonth = db.orders.reduce((s, o) => s + paidInRange(o, monthStart, today), 0);
  }
  const attention = active.filter(o => o.stage < READY && o.dueDate <= today).sort((a, b) => a.dueDate.localeCompare(b.dueDate)).slice(0, 8).map(o => orderCompact(db, o, user));
  const fittings = [];
  db.orders.forEach(o => { if (o.cancelled) return; (o.fittings || []).forEach(f => { if (f.status === 'scheduled' && f.date >= today && f.date <= addDays(today, 1)) fittings.push({ ...f, orderId: o.id, ref: orderCompact(db, o, user).ref, customerName: (db.customers.find(c => c.id === o.customerId) || {}).name, assigneeName: (db.users.find(u => u.id === o.assigneeId) || {}).name }); }); });
  fittings.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const mine = active.filter(o => o.assigneeId === user.id).sort((a, b) => a.dueDate.localeCompare(b.dueDate)).map(o => orderCompact(db, o, user));
  const payments = [];
  if (finance) db.orders.forEach(o => (o.payments || []).forEach(p => payments.push({ ...p, orderId: o.id, ref: orderCompact(db, o, user).ref, customerName: (db.customers.find(c => c.id === o.customerId) || {}).name })));
  payments.sort((a, b) => b.at.localeCompare(a.at));
  return {
    today, kpis,
    pipeline: STAGES.slice(0, DONE).map(s => ({ id: s.id, name: s.name, count: active.filter(o => o.stage === s.id).length })),
    attention, fittings, mine, workload: workload(db),
    recentPayments: payments.slice(0, 6),
    alerts: { counts: alerts.counts(al), top: al.slice(0, 6) },
    lowStock: (db.fabrics || []).filter(f => f.stock <= f.reorderLevel),
  };
}

function summary(db, from, to) {
  const orders = db.orders.filter(o => !o.cancelled);
  const created = orders.filter(o => o.orderDate >= from && o.orderDate <= to);
  const delivered = orders.filter(o => o.stage === DONE && dateOf(o.deliveredAt) >= from && dateOf(o.deliveredAt) <= to);
  const onTime = delivered.filter(o => dateOf(o.deliveredAt) <= o.dueDate);
  const turn = delivered.map(o => diffDays(dateOf(o.deliveredAt), o.orderDate));
  const byDay = {}, byMethod = {};
  db.orders.forEach(o => (o.payments || []).forEach(p => {
    const d = dateOf(p.at); if (d < from || d > to) return;
    const amt = p.kind === 'refund' ? -p.amount : p.amount;
    byDay[d] = (byDay[d] || 0) + amt; byMethod[p.method] = (byMethod[p.method] || 0) + amt;
  }));
  const revenue = Object.values(byDay).reduce((s, v) => s + v, 0);
  const days = []; for (let d = from; d <= to && days.length < 400; d = addDays(d, 1)) days.push({ date: d, amount: byDay[d] || 0 });
  const garment = {};
  created.forEach(o => o.items.forEach(i => { const g = garment[i.garmentName] || (garment[i.garmentName] = { name: i.garmentName, qty: 0, value: 0 }); g.qty += i.qty; g.value += i.price * i.qty; }));
  const staff = db.users.filter(u => u.role === 'tailor' || orders.some(o => o.assigneeId === u.id)).map(u => {
    const d = delivered.filter(o => o.assigneeId === u.id);
    return { id: u.id, name: u.name, assigned: created.filter(o => o.assigneeId === u.id).length, delivered: d.length, onTime: d.length ? Math.round(d.filter(o => dateOf(o.deliveredAt) <= o.dueDate).length / d.length * 100) : null, open: orders.filter(o => o.assigneeId === u.id && o.stage < DONE).length };
  });
  const today = todayISO();
  const aging = [{ label: 'Not yet due', amount: 0, count: 0 }, { label: '1 to 7 days late', amount: 0, count: 0 }, { label: '8 to 30 days late', amount: 0, count: 0 }, { label: 'Over 30 days late', amount: 0, count: 0 }];
  orders.forEach(o => {
    const b = orderBalance(o); if (b <= 0) return;
    const late = diffDays(today, o.dueDate); const k = late <= 0 ? 0 : late <= 7 ? 1 : late <= 30 ? 2 : 3;
    aging[k].amount += b; aging[k].count++;
  });
  const cust = {};
  created.forEach(o => { cust[o.customerId] = (cust[o.customerId] || 0) + orderTotal(o); });
  const topCustomers = Object.entries(cust).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id, v]) => ({ id, name: (db.customers.find(c => c.id === id) || {}).name, value: v }));
  const lateDelivered = delivered.length - onTime.length;
  return {
    from, to, revenue, ordersCreated: created.length, bookedValue: created.reduce((s, o) => s + orderTotal(o), 0),
    delivered: delivered.length, onTimeRate: delivered.length ? Math.round(onTime.length / delivered.length * 100) : null, lateDelivered,
    avgTurnaround: turn.length ? Math.round(turn.reduce((s, v) => s + v, 0) / turn.length * 10) / 10 : null,
    outstanding: orders.reduce((s, o) => s + orderBalance(o), 0),
    byDay: days, byMethod: Object.entries(byMethod).map(([method, amount]) => ({ method, amount })).sort((a, b) => b.amount - a.amount),
    byGarment: Object.values(garment).sort((a, b) => b.value - a.value), staff, aging, topCustomers,
  };
}

module.exports = { dashboard, summary, workload };
