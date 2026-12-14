'use strict';
/** Demo data. All dates are relative to "today" so alerts always have something to show. */
const crypto = require('crypto');
const { STAGES, DONE, READY, todayISO, addDays, orderTotal, uid } = require('./domain');
const { hashPassword } = require('./auth');

let seedN = 7;
const rnd = () => { seedN = (seedN * 16807) % 2147483647; return seedN / 2147483647; };
const between = (a, b) => Math.round(a + rnd() * (b - a));

function build() {
  seedN = 7;
  const today = todayISO();
  const D = n => addDays(today, n);
  const at = (dateIso, h = 10) => `${dateIso}T${String(h).padStart(2, '0')}:${String(between(0, 59)).padStart(2, '0')}:00.000Z`;

  /* ---------- settings ---------- */
  const garments = [
    { id: 'suit',    name: 'Suit (2-piece)',      group: 'full',  price: 480000, days: 14, fields: ['neck', 'shoulder', 'chest', 'waist', 'hip', 'sleeve', 'length', 'thigh', 'inseam'] },
    { id: 'kaunda',  name: 'Kaunda suit',         group: 'full',  price: 260000, days: 10, fields: ['neck', 'shoulder', 'chest', 'waist', 'sleeve', 'length', 'thigh', 'inseam'] },
    { id: 'jacket',  name: 'Jacket / Blazer',     group: 'upper', price: 280000, days: 12, fields: ['neck', 'shoulder', 'chest', 'waist', 'sleeve', 'length'] },
    { id: 'shirt',   name: 'Shirt',               group: 'upper', price: 45000,  days: 5,  fields: ['neck', 'shoulder', 'chest', 'waist', 'sleeve', 'wrist', 'length'] },
    { id: 'trousers',name: 'Trousers',            group: 'lower', price: 70000,  days: 6,  fields: ['waist', 'hip', 'rise', 'thigh', 'knee', 'inseam', 'ankle', 'length'] },
    { id: 'kanzu',   name: 'Kanzu / Kaftan',      group: 'full',  price: 90000,  days: 7,  fields: ['neck', 'shoulder', 'chest', 'waist', 'sleeve', 'length'] },
    { id: 'dress',   name: 'Dress',               group: 'full',  price: 120000, days: 8,  fields: ['shoulder', 'bust', 'underbust', 'waist', 'hip', 'sleeve', 'length'] },
    { id: 'gown',    name: 'Gown / Bridal',       group: 'full',  price: 350000, days: 21, fields: ['shoulder', 'bust', 'underbust', 'waist', 'hip', 'sleeve', 'length'] },
    { id: 'blouse',  name: 'Blouse',              group: 'upper', price: 50000,  days: 5,  fields: ['shoulder', 'bust', 'underbust', 'waist', 'sleeve', 'length'] },
    { id: 'skirt',   name: 'Skirt',               group: 'lower', price: 45000,  days: 4,  fields: ['waist', 'hip', 'length'] },
    { id: 'uniform', name: 'Uniform set',         group: 'full',  price: 38000,  days: 10, fields: ['chest', 'waist', 'hip', 'sleeve', 'length', 'inseam'] },
    { id: 'alter',   name: 'Alteration / repair', group: 'full',  price: 15000,  days: 2,  fields: ['waist', 'hip', 'length', 'sleeve', 'inseam'] },
  ];
  const settings = {
    shop: { name: 'Mwanga Tailors', tagline: 'Bespoke tailoring and alterations', phone: '+255 712 345 678', email: 'orders@mwangatailors.co.tz', address: 'Samora Avenue, Kariakoo, Dar es Salaam', tin: 'TIN 123-456-789' },
    alertRules: { atRiskDays: 3, unclaimedWarnDays: 7, unclaimedCriticalDays: 21, stalledDays: 5, minDepositPct: 30, overloadOpen: 6 },
    policies: { minDepositPct: 30, storageDays: 30, requireFullPaymentOnDelivery: true },
    garments,
    templates: {
      received: 'Hello {name}, we have received your order {order} ({items}). Due date: {due}. Balance: TSh {balance}. Thank you, {shop}.',
      fitting: 'Hello {name}, reminder of your fitting for {order} on {date} at {time}. See you at {shop}.',
      ready: 'Hello {name}, your order {order} is ready for collection. Balance due: TSh {balance}. {shop}, {phone}.',
      delay: 'Hello {name}, sorry, your order {order} is running late. We will contact you with a new date. {shop}.',
      balance: 'Hello {name}, a balance of TSh {balance} is due on order {order}. Please pay via M-Pesa or at the shop. {shop}.',
      unclaimed: 'Hello {name}, order {order} has been ready for {days} days. Please collect it soon. {shop}, {phone}.',
    },
    apiKey: 'tp_live_' + crypto.randomBytes(12).toString('hex'),
  };

  /* ---------- users ---------- */
  const pw = hashPassword('demo1234');
  const mk = (name, username, role, title, phone, color) => ({ id: uid('u_'), name, username, role, title, phone, color, active: true, password: pw, lastLogin: null });
  const users = [
    mk('Neema Mwakyusa', 'neema', 'owner', 'Owner and master cutter', '0712 100 001', '#1d4ed8'),
    mk('Joseph Kileo', 'joseph', 'manager', 'Shop manager', '0713 100 002', '#0f766e'),
    mk('Asha Salim', 'asha', 'frontdesk', 'Front desk and cashier', '0714 100 003', '#9333ea'),
    mk('Hamisi Juma', 'hamisi', 'tailor', 'Cutter (suits)', '0715 100 004', '#b45309'),
    mk('Rehema Msuya', 'rehema', 'tailor', 'Tailor (womenswear)', '0716 100 005', '#be185d'),
    mk('Baraka Mushi', 'baraka', 'tailor', 'Tailor (finishing)', '0717 100 006', '#475569'),
  ];
  const U = Object.fromEntries(users.map(u => [u.username, u]));
  const tailors = [U.hamisi, U.rehema, U.baraka];

  /* ---------- fabrics ---------- */
  const fab = (name, kind, stock, reorder, cost) => ({ id: uid('f_'), name, kind, unit: 'm', stock, reorderLevel: reorder, costPerUnit: cost });
  const fabrics = [
    fab('Wool blend, navy', 'Suiting', 3, 10, 38000), fab('Wool blend, charcoal', 'Suiting', 24, 10, 38000),
    fab('Cotton poplin, white', 'Shirting', 6, 15, 9000), fab('Cotton poplin, light blue', 'Shirting', 32, 15, 9500),
    fab('Linen, sand', 'Summer', 18, 8, 16000), fab('Ankara print assorted', 'Wax print', 60, 20, 12000),
    fab('Kitenge assorted', 'Wax print', 44, 20, 11000), fab('Satin, ivory', 'Bridal', 14, 8, 22000),
    fab('Khaki drill', 'Uniform', 80, 30, 6500), fab('Lining, black', 'Lining', 9, 12, 3500),
  ];
  const F = n => fabrics.find(f => f.name.startsWith(n));

  /* ---------- customers ---------- */
  const names = [
    ['Amina Hassan', '0712 411 220'], ['Juma Mwakalinga', '0754 330 118'], ['Grace Kimaro', '0688 207 913'], ['Baraka Nyerere', '0765 842 007'],
    ['Dr. Salma Abdallah', '0713 905 441'], ['Peter Lyimo', '0767 120 555'], ['Fatuma Said', '0655 718 302'], ['Emmanuel Shayo', '0786 443 090'],
    ['Zainab Omar', '0719 266 874'], ['Michael Tarimo', '0742 609 331'], ['Rose Mtui', '0621 118 450'], ['Ali Bakari', '0777 530 912'],
    ['Joyce Massawe', '0689 004 276'], ['Kassim Mrisho', '0713 782 664'], ['St. Anne Primary School', '0222 118 540'], ['Neema Chuwa', '0754 901 833'],
  ];
  const base = () => ({ neck: between(37, 44), shoulder: between(42, 50), chest: between(88, 112), bust: between(86, 104), underbust: between(72, 86), waist: between(70, 100), hip: between(92, 112), sleeve: between(58, 65), bicep: between(28, 36), wrist: between(16, 20), length: between(70, 110), rise: between(24, 30), thigh: between(54, 64), knee: between(38, 44), inseam: between(76, 84), ankle: between(20, 24) });
  const customers = names.map(([name, phone], i) => {
    const vals = base();
    return {
      id: uid('c_'), name, phone, email: i % 3 === 0 ? name.toLowerCase().replace(/[^a-z]+/g, '.').replace(/^\.|\.$/g, '') + '@mail.co.tz' : '',
      address: ['Kariakoo', 'Mikocheni', 'Sinza', 'Masaki', 'Kinondoni', 'Mbezi Beach', 'Ubungo', 'Oysterbay'][i % 8] + ', Dar es Salaam',
      notes: i === 4 ? 'Prefers slim cut. Always fits on Saturdays.' : i === 1 ? 'VIP, repeat customer. Wedding season orders.' : '',
      tags: i === 1 ? ['VIP'] : i === 14 ? ['Corporate'] : [], createdAt: at(D(-120 + i * 3)),
      measurements: [{ id: uid('m_'), label: 'Full set', takenAt: D(-90 + i * 2), takenBy: U.hamisi.id, values: vals, notes: '' }],
    };
  });
  const C = i => customers[i];

  /* ---------- orders ---------- */
  const orders = [];
  const notes = ['Customer prefers a slightly longer sleeve.', 'Two-button, peak lapel.', 'Match lining to cloth.', 'Add monogram on left cuff.', 'Customer will bring own buttons.', 'Slim taper from knee.', 'Rush: needed for ceremony.', 'Keep original hem if possible.'];
  let no = 1000;
  function addOrder(s) {
    no++;
    const cust = C(s.c);
    const items = s.items.map(([gid, qty, fabricName, priceOverride]) => {
      const g = garments.find(x => x.id === gid);
      const m = {}; g.fields.forEach(k => { m[k] = cust.measurements[0].values[k]; });
      const fb = fabricName ? F(fabricName) : null;
      return { id: uid('i_'), garment: gid, garmentName: g.name, qty: qty || 1, price: priceOverride || g.price, fabric: fb ? fb.name : (fabricName || ''), fabricId: fb ? fb.id : null, fabricUsed: fb ? (g.group === 'full' ? 3.2 : 1.8) * (qty || 1) : 0, style: s.style || notes[between(0, notes.length - 1)], m };
    });
    const orderDate = D(s.od), dueDate = D(s.due);
    const o = {
      id: uid('o_'), rev: 1, no, customerId: cust.id, type: s.type || 'bespoke', priority: s.rush ? 'rush' : 'normal', items, discount: s.discount || 0,
      assigneeId: s.a === undefined ? tailors[no % 3].id : (s.a === null ? null : U[s.a].id),
      orderDate, dueDate, stage: s.st, cancelled: false, createdBy: U.asha.id, createdAt: at(orderDate, 9),
      stageLog: [], payments: [], fittings: [], notes: [], messages: [],
    };
    // stage history spread across the order lifetime
    const span = Math.max(1, Math.min(-s.od, 30));
    const lastEnter = Math.min(0, s.stageSince !== undefined ? s.stageSince : s.od + Math.ceil(-s.od * s.st / (s.st + 1.5)));
    for (let st = 0; st <= s.st; st++) {
      const dayOff = st === s.st ? lastEnter : s.od + Math.round((lastEnter - s.od) * st / s.st);
      o.stageLog.push({ stage: st, at: at(D(dayOff), 8 + st), by: st === 0 ? U.asha.id : (o.assigneeId || U.joseph.id) });
    }
    if (s.st === DONE) o.deliveredAt = o.stageLog[o.stageLog.length - 1].at;
    // payments
    const total = orderTotal(o);
    const target = Math.round(total * (s.pay === undefined ? 0.5 : s.pay) / 1000) * 1000;
    if (target > 0) {
      const dep = s.pay > 0.5 ? Math.round(total * 0.5 / 1000) * 1000 : target;
      const m1 = ['Cash', 'M-Pesa', 'Tigo Pesa'][no % 3];
      o.payments.push({ id: uid('p_'), amount: dep, method: m1, ref: m1 === 'Cash' ? '' : 'TX' + between(100000, 999999), kind: 'deposit', at: at(orderDate, 9), by: U.asha.id });
      if (target > dep) o.payments.push({ id: uid('p_'), amount: target - dep, method: 'M-Pesa', ref: 'TX' + between(100000, 999999), kind: 'payment', at: at(D(Math.min(0, s.od + Math.floor(span / 2))), 14), by: U.asha.id });
    }
    // fittings
    (s.fit || []).forEach(([offset, type, status, time]) => {
      o.fittings.push({ id: uid('t_'), date: D(offset), time: time || '10:00', type, status: status || 'scheduled', notes: '' });
    });
    o.notes.push({ id: uid('n_'), text: 'Order created and measurements confirmed with customer.', at: o.createdAt, by: U.asha.id });
    if (s.note) o.notes.push({ id: uid('n_'), text: s.note, at: at(D(-1), 15), by: U.joseph.id });
    orders.push(o);
    return o;
  }

  const O = [
    // Overdue / urgent
    { c: 1, items: [['suit', 1, 'Wool blend, navy']], od: -16, due: -3, st: 3, pay: 0.6, fit: [[-3, 'First fitting', 'done'], [1, 'Final fitting']], note: 'Customer travelling Friday. Prioritise.', rush: true, a: 'hamisi' },
    { c: 6, items: [['dress', 2, 'Ankara print']], od: -12, due: -1, st: 2, pay: 0.5, a: 'rehema', fit: [[-2, 'First fitting', 'scheduled']] },
    { c: 3, items: [['trousers', 2, 'Khaki drill']], od: -9, due: -5, st: 2, pay: 0.4, a: null },
    // Due today / tomorrow
    { c: 0, items: [['dress', 1, 'Ankara print']], od: -10, due: 0, st: 4, pay: 0.7, a: 'rehema' },
    { c: 9, items: [['shirt', 3, 'Cotton poplin, light blue']], od: -7, due: 0, st: 2, pay: 0.5, a: 'baraka' },
    { c: 7, items: [['jacket', 1, 'Wool blend, charcoal']], od: -8, due: 1, st: 1, pay: 0.2, a: 'hamisi' },
    { c: 10, items: [['blouse', 1, 'Kitenge'], ['skirt', 1, 'Kitenge']], od: -6, due: 2, st: 3, pay: 0.5, a: 'rehema', fit: [[0, 'First fitting', 'scheduled', '11:30']] },
    // In progress, healthy
    { c: 4, items: [['suit', 1, 'Wool blend, charcoal']], od: -5, due: 8, st: 1, pay: 0.5, a: 'hamisi', fit: [[3, 'First fitting', 'scheduled', '15:00']] },
    { c: 12, items: [['gown', 1, 'Satin, ivory']], od: -14, due: 12, st: 2, pay: 0.5, a: 'rehema', fit: [[1, 'First fitting', 'scheduled', '16:00']], note: 'Wedding on the 28th. Beading by hand.' },
    { c: 11, items: [['kanzu', 2, 'Linen, sand']], od: -2, due: 6, st: 0, pay: 0.5, a: 'baraka' },
    { c: 2, items: [['shirt', 1, 'Cotton poplin, white']], od: -3, due: 4, st: 1, pay: 0.0, a: 'baraka' },
    { c: 5, items: [['kaunda', 1, 'Wool blend, charcoal']], od: -1, due: 9, st: 0, pay: 0.4, a: 'hamisi' },
    { c: 14, type: 'uniform', items: [['uniform', 24, 'Khaki drill']], od: -10, due: 11, st: 2, pay: 0.5, a: 'baraka', discount: 60000, style: 'School uniform, 24 sets. Sizes on attached list.' },
    { c: 8, type: 'alteration', items: [['alter', 2, null, 20000]], od: 0, due: 2, st: 0, pay: 0, a: 'baraka', style: 'Hem two skirts, take in waist.' },
    { c: 15, items: [['dress', 1, 'Kitenge']], od: 0, due: 7, st: 0, pay: 0.5, a: null },
    // Ready
    { c: 13, items: [['trousers', 1, 'Khaki drill']], od: -12, due: -1, st: READY, pay: 0.5, a: 'hamisi', stageSince: -3 },
    { c: 4, items: [['blouse', 2, 'Satin, ivory']], od: -22, due: -9, st: READY, pay: 1.0, a: 'rehema', stageSince: -10 },
    { c: 9, items: [['jacket', 1, 'Wool blend, charcoal']], od: -40, due: -26, st: READY, pay: 0.5, a: 'hamisi', stageSince: -25 },
    { c: 0, items: [['skirt', 1, 'Ankara print']], od: -5, due: 1, st: READY, pay: 1.0, a: 'rehema', stageSince: -1 },
    // Delivered (history)
    { c: 1, items: [['suit', 1, 'Wool blend, charcoal'], ['shirt', 2, 'Cotton poplin, white']], od: -48, due: -34, st: DONE, pay: 1.0, a: 'hamisi', stageSince: -33 },
    { c: 6, items: [['gown', 1, 'Satin, ivory']], od: -52, due: -30, st: DONE, pay: 1.0, a: 'rehema', stageSince: -29 },
    { c: 3, items: [['kanzu', 1, 'Linen, sand']], od: -36, due: -26, st: DONE, pay: 1.0, a: 'baraka', stageSince: -26 },
    { c: 7, items: [['shirt', 4, 'Cotton poplin, light blue']], od: -30, due: -22, st: DONE, pay: 1.0, a: 'baraka', stageSince: -20 },
    { c: 10, items: [['dress', 1, 'Kitenge']], od: -28, due: -18, st: DONE, pay: 1.0, a: 'rehema', stageSince: -18 },
    { c: 12, type: 'alteration', items: [['alter', 3, null, 12000]], od: -20, due: -17, st: DONE, pay: 1.0, a: 'baraka', stageSince: -17 },
    { c: 2, items: [['blouse', 1, 'Kitenge']], od: -19, due: -12, st: DONE, pay: 1.0, a: 'rehema', stageSince: -13 },
    { c: 5, items: [['jacket', 1, 'Wool blend, charcoal'], ['trousers', 1, 'Wool blend, charcoal']], od: -24, due: -10, st: DONE, pay: 1.0, a: 'hamisi', stageSince: -8 },
    { c: 11, items: [['kaunda', 1, 'Wool blend, charcoal']], od: -14, due: -6, st: DONE, pay: 1.0, a: 'hamisi', stageSince: -6 },
    { c: 13, items: [['shirt', 2, 'Cotton poplin, light blue']], od: -9, due: -3, st: DONE, pay: 1.0, a: 'baraka', stageSince: -3 },
  ];
  O.forEach(addOrder);

  // A few activity messages (mock SMS log)
  const o1 = orders[0];
  o1.messages.push({ id: uid('s_'), channel: 'SMS (mock)', template: 'delay', text: 'Hello Juma Mwakalinga, sorry, your order ORD-1001 is running late. We will contact you with a new date. Mwanga Tailors.', at: at(D(-1), 11), by: U.asha.id });

  const audit = [{ id: uid('a_'), at: new Date().toISOString(), userId: U.neema.id, action: 'system.seed', entity: 'system', entityId: '', summary: 'Demo data created' }];

  return { version: 1, settings, users, customers, orders, fabrics, snoozes: [], audit, seq: { order: no } };
}

module.exports = { build };

if (require.main === module) {
  const store = require('./store');
  if (store.exists() && !process.argv.includes('--force')) { console.log('Database exists. Use --force to overwrite.'); process.exit(0); }
  store.replace(build());
  console.log('Seeded demo data into', store.DB_FILE);
}
