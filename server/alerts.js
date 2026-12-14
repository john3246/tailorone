'use strict';
/**
 * Alert engine. Alerts are computed on demand from live data, so they can never go stale.
 * Each alert has a deterministic key so it can be snoozed per user decision.
 */
const { STAGES, DONE, READY, todayISO, addDays, diffDays, orderBalance, orderTotal, orderPaid, fmtNo } = require('./domain');

const SEV_RANK = { critical: 0, warning: 1, info: 2 };

function stageSince(o) {
  const last = [...(o.stageLog || [])].reverse().find(l => l.stage === o.stage);
  return (last ? last.at : o.createdAt || '').slice(0, 10);
}

function compute(db, opts = {}) {
  const today = opts.today || todayISO();
  const R = db.settings.alertRules;
  const out = [];
  const custName = id => (db.customers.find(c => c.id === id) || {}).name || 'Customer';
  const push = a => out.push(a);

  for (const o of db.orders) {
    if (o.cancelled || o.stage >= DONE) continue;
    const no = fmtNo(o.no), cust = custName(o.customerId);
    const base = { orderId: o.id, customerId: o.customerId, assigneeId: o.assigneeId || null };
    const left = diffDays(o.dueDate, today);
    const stageName = STAGES[o.stage].name;

    if (o.stage >= READY) { /* production finished: handled by collection alerts below */ }
    else if (left < 0) {
      push({ ...base, key: `overdue:${o.id}`, type: 'overdue', severity: 'critical', date: o.dueDate,
        title: `${no} is ${-left} day${-left === 1 ? '' : 's'} overdue`,
        detail: `${cust} · ${o.items.map(i => i.garmentName).join(', ')} · currently ${stageName}` });
    } else if (left === 0) {
      push({ ...base, key: `due_today:${o.id}`, type: 'due_today', severity: o.stage >= READY ? 'info' : 'warning', date: o.dueDate,
        title: `${no} is due today`, detail: `${cust} · currently ${stageName}` });
    } else if (left <= R.atRiskDays && o.stage <= 2) {
      push({ ...base, key: `at_risk:${o.id}`, type: 'at_risk', severity: 'warning', date: o.dueDate,
        title: `${no} at risk: due in ${left} day${left === 1 ? '' : 's'}`,
        detail: `${cust} · still in ${stageName}, needs to reach Fitting soon` });
    }

    if (o.stage === READY) {
      const since = stageSince(o); const waiting = diffDays(today, since);
      if (waiting >= R.unclaimedCriticalDays) {
        push({ ...base, key: `unclaimed:${o.id}`, type: 'unclaimed', severity: 'critical', date: since,
          title: `${no} unclaimed for ${waiting} days`, detail: `${cust} · storage policy exceeded. Contact customer or follow the unclaimed-garment policy.` });
      } else if (waiting >= R.unclaimedWarnDays) {
        push({ ...base, key: `uncollected:${o.id}`, type: 'uncollected', severity: 'warning', date: since,
          title: `${no} waiting for collection (${waiting} days)`, detail: `${cust} · send a pickup reminder` });
      }
      const bal = orderBalance(o);
      if (bal > 0) {
        push({ ...base, key: `balance_ready:${o.id}`, type: 'balance_due', severity: 'warning', date: since,
          title: `${no} ready with balance outstanding`, detail: `${cust} owes TSh ${bal.toLocaleString('en-US')}. Collect before delivery.`, amount: bal });
      }
    }

    if (!o.assigneeId) {
      push({ ...base, key: `unassigned:${o.id}`, type: 'unassigned', severity: 'warning', date: o.orderDate,
        title: `${no} has no tailor assigned`, detail: `${cust} · ${o.items.map(i => i.garmentName).join(', ')} · due ${o.dueDate}` });
    }

    if (o.stage >= 1 && o.stage < READY) {
      const days = diffDays(today, stageSince(o));
      if (days >= R.stalledDays) {
        push({ ...base, key: `stalled:${o.id}:${o.stage}`, type: 'stalled', severity: 'info', date: stageSince(o),
          title: `${no} stuck in ${stageName} for ${days} days`, detail: `${cust} · check progress with the assigned tailor` });
      }
    }

    const total = orderTotal(o);
    if (o.stage >= 1 && total > 0 && orderPaid(o) / total * 100 < R.minDepositPct) {
      push({ ...base, key: `low_deposit:${o.id}`, type: 'low_deposit', severity: 'info', date: o.orderDate,
        title: `${no} below minimum deposit`, detail: `${cust} has paid ${Math.round(orderPaid(o) / total * 100)}% (policy ${R.minDepositPct}%). Work has started.` });
    }

    for (const f of o.fittings || []) {
      if (f.status !== 'scheduled') continue;
      const fl = diffDays(f.date, today);
      const fb = { ...base, fittingId: f.id };
      if (fl < 0) push({ ...fb, key: `fit_missed:${f.id}`, type: 'fitting_missed', severity: 'warning', date: f.date,
        title: `Fitting missed: ${cust}`, detail: `${no} ${f.type} was scheduled for ${f.date} ${f.time}. Reschedule or mark attended.` });
      else if (fl === 0) push({ ...fb, key: `fit_today:${f.id}`, type: 'fitting_today', severity: 'info', date: f.date,
        title: `Fitting today at ${f.time}: ${cust}`, detail: `${no} · ${f.type}` });
      else if (fl === 1) push({ ...fb, key: `fit_tomorrow:${f.id}`, type: 'fitting_tomorrow', severity: 'info', date: f.date,
        title: `Fitting tomorrow at ${f.time}: ${cust}`, detail: `${no} · ${f.type}. Send a reminder.` });
    }
  }

  for (const f of db.fabrics || []) {
    if (f.stock <= f.reorderLevel) {
      push({ key: `stock:${f.id}`, type: 'low_stock', severity: f.stock <= f.reorderLevel / 2 ? 'warning' : 'info', date: today,
        title: `Low stock: ${f.name}`, detail: `${f.stock} ${f.unit} left (reorder at ${f.reorderLevel} ${f.unit})`, fabricId: f.id });
    }
  }

  const load = {};
  db.orders.forEach(o => { if (!o.cancelled && o.stage < READY && o.assigneeId) load[o.assigneeId] = (load[o.assigneeId] || 0) + 1; });
  Object.entries(load).forEach(([uid, n]) => {
    const u = db.users.find(x => x.id === uid);
    if (u && n >= R.overloadOpen) push({ key: `overload:${uid}`, type: 'overload', severity: 'info', date: today, assigneeId: uid,
      title: `${u.name} has ${n} open jobs`, detail: `Above the workload limit of ${R.overloadOpen}. Consider rebalancing.` });
  });

  const snoozed = new Map((db.snoozes || []).filter(s => s.until > today).map(s => [s.key, s]));
  let list = out.map(a => ({ ...a, snoozedUntil: snoozed.has(a.key) ? snoozed.get(a.key).until : null }));
  if (!opts.includeSnoozed) list = list.filter(a => !a.snoozedUntil);
  list.sort((a, b) => SEV_RANK[a.severity] - SEV_RANK[b.severity] || String(a.date).localeCompare(String(b.date)));
  return list;
}

function counts(list) {
  return list.reduce((c, a) => { c[a.severity]++; c.total++; return c; }, { critical: 0, warning: 0, info: 0, total: 0 });
}

module.exports = { compute, counts, stageSince };
