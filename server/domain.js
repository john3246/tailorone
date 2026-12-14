'use strict';
/** Shared business constants, helpers and the permission matrix. */
const crypto = require('crypto');

const STAGES = [
  { id: 0, name: 'Received',  hint: 'Order booked, measurements taken' },
  { id: 1, name: 'Cutting',   hint: 'Cloth cut to pattern' },
  { id: 2, name: 'Stitching', hint: 'Garment being assembled' },
  { id: 3, name: 'Fitting',   hint: 'Customer fitting and adjustments' },
  { id: 4, name: 'Finishing', hint: 'Buttons, hems, pressing, QC' },
  { id: 5, name: 'Ready',     hint: 'Ready for collection' },
  { id: 6, name: 'Delivered', hint: 'Collected by customer' },
];
const DONE = STAGES.length - 1;
const READY = 5;

const MEASURE_FIELDS = [
  { key: 'neck', label: 'Neck' }, { key: 'shoulder', label: 'Shoulder' }, { key: 'chest', label: 'Chest' },
  { key: 'bust', label: 'Bust' }, { key: 'underbust', label: 'Under bust' }, { key: 'waist', label: 'Waist' },
  { key: 'hip', label: 'Hip' }, { key: 'sleeve', label: 'Sleeve' }, { key: 'bicep', label: 'Bicep' },
  { key: 'wrist', label: 'Wrist' }, { key: 'length', label: 'Length' }, { key: 'rise', label: 'Rise' },
  { key: 'thigh', label: 'Thigh' }, { key: 'knee', label: 'Knee' }, { key: 'inseam', label: 'Inseam' },
  { key: 'ankle', label: 'Ankle / hem' },
];

const PAYMENT_METHODS = ['Cash', 'M-Pesa', 'Tigo Pesa', 'Airtel Money', 'Bank transfer', 'Card'];
const FITTING_TYPES = ['First fitting', 'Forward fitting', 'Final fitting', 'Alteration check'];
const ORDER_TYPES = [
  { id: 'bespoke', name: 'Made to measure' },
  { id: 'alteration', name: 'Alteration / repair' },
  { id: 'uniform', name: 'Uniform / bulk' },
];

const ROLES = {
  owner:     { label: 'Owner',       perms: ['*'] },
  manager:   { label: 'Manager',     perms: ['orders.read', 'orders.write', 'orders.stage', 'orders.delete', 'payments.write', 'finance.read', 'customers.read', 'customers.write', 'reports.read', 'inventory.read', 'inventory.write', 'staff.read', 'alerts.manage', 'audit.read', 'fittings.write', 'notify.send', 'delivery.override'] },
  frontdesk: { label: 'Front desk',  perms: ['orders.read', 'orders.write', 'orders.stage', 'payments.write', 'finance.read', 'customers.read', 'customers.write', 'inventory.read', 'staff.read', 'alerts.manage', 'fittings.write', 'notify.send'] },
  tailor:    { label: 'Tailor / Cutter', perms: ['orders.read', 'orders.stage.own', 'customers.read', 'inventory.read', 'staff.read', 'fittings.read'] },
  integration: { label: 'API integration', perms: ['orders.read', 'customers.read', 'reports.read', 'finance.read'] },
};

function can(user, perm) {
  if (!user) return false;
  const p = (ROLES[user.role] || {}).perms || [];
  return p.includes('*') || p.includes(perm);
}

const pad = n => String(n).padStart(2, '0');
const isoDate = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const todayISO = () => isoDate(new Date());
const addDays = (iso, n) => { const [y, m, d] = iso.split('-').map(Number); return isoDate(new Date(y, m - 1, d + n)); };
const diffDays = (a, b) => { // a - b in days
  const [y1, m1, d1] = a.split('-').map(Number); const [y2, m2, d2] = b.split('-').map(Number);
  return Math.round((new Date(y1, m1 - 1, d1) - new Date(y2, m2 - 1, d2)) / 86400000);
};

const orderTotal = o => Math.max(0, (o.items || []).reduce((s, i) => s + (Number(i.price) || 0) * (Number(i.qty) || 1), 0) - (Number(o.discount) || 0));
const orderPaid = o => (o.payments || []).reduce((s, p) => s + (p.kind === 'refund' ? -p.amount : p.amount), 0);
const orderBalance = o => Math.max(0, orderTotal(o) - orderPaid(o));

const uid = (p = '') => p + crypto.randomBytes(5).toString('hex');
const fmtNo = n => 'ORD-' + String(n).padStart(4, '0');

module.exports = { STAGES, DONE, READY, MEASURE_FIELDS, PAYMENT_METHODS, FITTING_TYPES, ORDER_TYPES, ROLES, can, todayISO, addDays, diffDays, isoDate, orderTotal, orderPaid, orderBalance, uid, fmtNo };
