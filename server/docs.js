'use strict';
/** API reference shown in the app (Settings > API) and used by the README. */
module.exports = {
  base: '/api',
  auth: 'Send the session cookie (from POST /api/auth/login) or an X-API-Key header. API keys have read-only integration access.',
  groups: [
    { name: 'Authentication', items: [
      ['POST', '/auth/login', 'Sign in with {username, password}. Sets a session cookie.'],
      ['POST', '/auth/logout', 'End the session.'],
      ['GET', '/auth/me', 'Current user and permissions.'],
      ['GET', '/health', 'Service health, order count, last backup time. Public.'],
    ] },
    { name: 'Orders', items: [
      ['GET', '/orders', 'List orders. Query: q, status (active|overdue|today|week|ready|unpaid|delivered|cancelled), stage, assignee, customerId.'],
      ['POST', '/orders', 'Create an order with items, measurements and an optional deposit.'],
      ['GET', '/orders/:id', 'Full order: items, payments, fittings, notes, stage history.'],
      ['PATCH', '/orders/:id', 'Edit due date, priority, assignee or items. Send rev to detect concurrent edits (409 on conflict).'],
      ['POST', '/orders/:id/stage', 'Move to a production stage. Delivery is blocked while a balance is unpaid.'],
      ['POST', '/orders/:id/payments', 'Record a deposit, payment or refund.'],
      ['POST', '/orders/:id/fittings', 'Schedule a fitting. PATCH /orders/:id/fittings/:fid updates status or time.'],
      ['POST', '/orders/:id/notes', 'Add an internal note.'],
      ['POST', '/orders/:id/notify', 'Send a customer message from a template (SMS is mocked).'],
      ['POST', '/orders/:id/cancel', 'Cancel an order (manager). POST /orders/:id/restore reverses it.'],
    ] },
    { name: 'Customers', items: [
      ['GET', '/customers', 'List or search customers (q = name or phone).'],
      ['POST', '/customers', 'Create a customer.'],
      ['GET', '/customers/:id', 'Customer profile, measurement history and orders.'],
      ['PATCH', '/customers/:id', 'Update contact details, notes, tags.'],
      ['POST', '/customers/:id/measurements', 'Save a new measurement profile.'],
    ] },
    { name: 'Alerts and schedule', items: [
      ['GET', '/alerts', 'Live alerts (overdue, at risk, uncollected, unpaid, fittings, low stock). Add ?all=1 to include snoozed.'],
      ['POST', '/alerts/snooze', 'Snooze an alert: {key, days}.'],
      ['GET', '/fittings', 'Fittings between from and to (YYYY-MM-DD).'],
      ['GET', '/dashboard', 'KPIs, pipeline, attention list and workload for the signed-in user.'],
    ] },
    { name: 'Reports', items: [
      ['GET', '/reports/summary', 'Revenue, on-time rate, turnaround, aging, by garment and staff. Query: from, to.'],
      ['GET', '/reports/orders.csv', 'Download all orders as CSV.'],
    ] },
    { name: 'Admin', items: [
      ['GET', '/staff', 'List users with workload. POST /staff and PATCH /staff/:id manage accounts.'],
      ['GET', '/inventory', 'Fabric and material stock. POST /inventory, PATCH /inventory/:id (restock).'],
      ['GET', '/settings', 'Shop details, alert rules, price list, templates, API key (owner).'],
      ['GET', '/audit', 'Audit trail of every change.'],
      ['GET', '/backups', 'List snapshots. POST creates one, GET /backups/export downloads everything, POST /backups/restore restores.'],
    ] },
  ],
};
