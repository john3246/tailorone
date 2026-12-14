# TailorPro system design

## How a tailoring shop works (research summary)
- Bespoke and made-to-measure garments follow: consultation and measuring, cloth choice, pattern and cutting, baste (first) fitting, forward/second fitting, finishing, final fitting, delivery. First-time customers often need 2-3 fittings; timelines run 2-10+ weeks. Alterations are short tickets with a quote.
- Commercial tailor software (Orderry, GarmentDesk, Odoo tailor modules, TailorFlow) converges on: customer CRM with reusable measurements per garment type, order numbers and status workflow, assignment to tailors, deposits and balance tracking, SMS/email status notifications, printable claim tickets, reports, multi-user roles, fabric inventory.
- Business policies that cause real losses: unclaimed garments (storage period printed on ticket), no deposit before cutting, delivery without payment, missed fittings, late jobs. TailorPro turns each into an alert or a rule.

## Architecture
Browser SPA (hash router, ES modules, Tailwind) <-> Express REST API `/api` <-> store (JSON file now, SQL later). Alerts and reports are computed from data on request.

## Entities
users, customers, measurement_sets, orders, order_items, stage_log, payments, fittings, notes, messages, fabrics, snoozes, audit, settings.

## SQL sketch
```sql
create table users(id text primary key, name text, username text unique, role text, password_hash text, active bool);
create table customers(id text primary key, name text, phone text unique, email text, address text, notes text);
create table measurement_sets(id text primary key, customer_id text references customers, label text, taken_at date, values jsonb);
create table orders(id text primary key, no serial unique, customer_id text references customers, type text, priority text,
  assignee_id text references users, order_date date, due_date date, stage int, discount int, cancelled bool, rev int, delivered_at timestamptz);
create table order_items(id text primary key, order_id text references orders, garment text, qty int, price int, fabric_id text, fabric_used numeric, style text, measurements jsonb);
create table stage_log(order_id text, stage int, at timestamptz, by text);
create table payments(id text primary key, order_id text references orders, amount int, method text, ref text, kind text, at timestamptz, by text);
create table fittings(id text primary key, order_id text references orders, date date, time time, type text, status text);
create table fabrics(id text primary key, name text, kind text, unit text, stock numeric, reorder_level numeric, cost_per_unit int);
create table audit(id text primary key, at timestamptz, user_id text, action text, entity text, entity_id text, summary text);
create index on orders(due_date) where stage < 6;
```

## Roles
Owner: everything. Manager: everything except settings and backups. Front desk: orders, payments, customers, fittings, messages. Tailor: view orders, move own jobs, no money fields.
