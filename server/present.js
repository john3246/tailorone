'use strict';
/** Turns raw records into API responses, applying role-based field filtering. */
const { STAGES, DONE, READY, can, todayISO, diffDays, orderTotal, orderPaid, orderBalance, fmtNo } = require('./domain');

const userName = (db, id) => (db.users.find(u => u.id === id) || {}).name || '';

function nextFitting(o) {
  return (o.fittings || []).filter(f => f.status === 'scheduled').sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))[0] || null;
}

function orderCompact(db, o, user) {
  const c = db.customers.find(x => x.id === o.customerId) || {};
  const left = diffDays(o.dueDate, todayISO());
  const finance = can(user, 'finance.read');
  const r = {
    id: o.id, no: o.no, ref: fmtNo(o.no), type: o.type, priority: o.priority,
    customerId: o.customerId, customerName: c.name || 'Unknown', customerPhone: c.phone || '',
    items: o.items.map(i => ({ garment: i.garment, garmentName: i.garmentName, qty: i.qty, fabric: i.fabric })),
    stage: o.stage, stageName: STAGES[o.stage].name, cancelled: !!o.cancelled,
    orderDate: o.orderDate, dueDate: o.dueDate, daysLeft: left,
    overdue: !o.cancelled && o.stage < READY && left < 0,
    assigneeId: o.assigneeId || null, assigneeName: userName(db, o.assigneeId),
    nextFitting: nextFitting(o), rev: o.rev || 1,
  };
  if (finance) { r.total = orderTotal(o); r.paid = orderPaid(o); r.balance = orderBalance(o); }
  return r;
}

function orderFull(db, o, user) {
  const r = orderCompact(db, o, user);
  const finance = can(user, 'finance.read');
  const c = db.customers.find(x => x.id === o.customerId) || {};
  return {
    ...r,
    customer: { id: c.id, name: c.name, phone: c.phone, email: c.email, address: c.address, tags: c.tags || [] },
    items: o.items.map(i => ({ ...i, price: finance ? i.price : undefined })),
    discount: finance ? o.discount : undefined,
    payments: finance ? (o.payments || []).map(p => ({ ...p, byName: userName(db, p.by) })) : [],
    fittings: o.fittings || [],
    notes: (o.notes || []).map(n => ({ ...n, byName: userName(db, n.by) })),
    messages: (o.messages || []).map(m => ({ ...m, byName: userName(db, m.by) })),
    stageLog: (o.stageLog || []).map(l => ({ ...l, name: STAGES[l.stage].name, byName: userName(db, l.by) })),
    createdBy: userName(db, o.createdBy), createdAt: o.createdAt, deliveredAt: o.deliveredAt || null,
  };
}

const customerCompact = (db, c, user) => {
  const mine = db.orders.filter(o => o.customerId === c.id && !o.cancelled);
  const finance = can(user, 'finance.read');
  const r = {
    id: c.id, name: c.name, phone: c.phone, email: c.email, address: c.address, tags: c.tags || [], notes: c.notes,
    orderCount: mine.length, activeCount: mine.filter(o => o.stage < DONE).length,
    lastOrder: mine.map(o => o.orderDate).sort().pop() || null,
  };
  if (finance) { r.totalValue = mine.reduce((s, o) => s + orderTotal(o), 0); r.balance = mine.reduce((s, o) => s + orderBalance(o), 0); }
  return r;
};

module.exports = { orderCompact, orderFull, customerCompact, userName, nextFitting };
