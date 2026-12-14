# TailorPro

Tailoring shop management web app: Node.js (Express) API, vanilla JS modules, Tailwind CSS.
Demo data lives in a JSON file (`data/db.json`) standing in for a real database.

## Run
```
npm install
npm run build:css     # compile Tailwind (only needed after editing classes)
npm start             # http://localhost:3000   (PORT=3100 npm start to change)
npm run reseed        # reset demo data
```
Demo logins (password `demo1234`): `neema` (owner), `joseph` (manager), `asha` (front desk), `hamisi` (tailor).

## What is inside
- Orders: stages Received > Cutting > Stitching > Fitting > Finishing > Ready > Delivered, list and board views, claim ticket printing
- Customers with reusable measurement sets, fittings calendar, payments (cash, mobile money, bank), deposits, refunds
- Alerts engine (computed live): overdue, at risk, due today, ready but uncollected, unclaimed, balance unpaid, unassigned, stalled, low deposit, missed fittings, low stock, overloaded staff. Snooze supported.
- Roles enforced on the server: owner, manager, front desk, tailor (tailors see own jobs, no prices). Read-only API key for integrations.
- Business rules: no delivery while a balance is unpaid (manager override), delivered orders locked, edit conflict detection (409), fabric stock deducted at Cutting
- Redundancy: atomic writes, automatic snapshots, self-restore from newest snapshot, export/restore, audit log, offline banner with auto-reconnect
- Reports: revenue, on-time rate, turnaround, aging of unpaid balances, by garment, by person, CSV export

## API
Base `/api`. Full list in the app under Settings > API, or `server/docs.js`.
```
curl localhost:3000/api/orders?status=overdue -H "X-API-Key: <key from Settings>"
```

## Going to production
Replace `server/store.js` with a database layer (schema in `docs/SYSTEM_DESIGN.md`), connect an SMS/WhatsApp gateway at `POST /orders/:id/notify`, put behind HTTPS, set `APP_SECRET`.
