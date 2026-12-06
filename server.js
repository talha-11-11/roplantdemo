// RO Plant Demo — RO plant demo (PokitBio)
// Express + Postgres (Neon). Tables are created and demo data is loaded automatically on first start.
const express = require('express');
const { Pool, types } = require('pg');
const crypto = require('crypto');
const path = require('path');

types.setTypeParser(20, v => Number(v));     // bigint
types.setTypeParser(1700, v => Number(v));   // numeric
types.setTypeParser(1082, v => v);           // date as 'YYYY-MM-DD'

const DB = process.env.DATABASE_URL;
if (!DB) { console.error('DATABASE_URL is not set'); process.exit(1); }
const noSsl = /localhost|127\.0\.0\.1/.test(DB) || process.env.DATABASE_SSL === 'disable';
const pool = new Pool({ connectionString: DB, ssl: noSsl ? false : { rejectUnauthorized: false }, max: 5 });
const q = (sql, p) => pool.query(sql, p).then(r => r.rows);
async function tx(fn) {
  const c = await pool.connect();
  try { await c.query('BEGIN'); const r = await fn(c); await c.query('COMMIT'); return r; }
  catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; }
  finally { c.release(); }
}

// ---------- helpers ----------
const today = () => new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 10); // Pakistan time
const addDays = (d, n) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const hash = (pw, salt = crypto.randomBytes(16).toString('hex')) => salt + ':' + crypto.scryptSync(pw, salt, 32).toString('hex');
const checkPw = (pw, stored) => { const [s, h] = String(stored).split(':'); const t = crypto.scryptSync(pw, s, 32).toString('hex'); return crypto.timingSafeEqual(Buffer.from(h, 'hex'), Buffer.from(t, 'hex')); };
const int = v => Math.round(Number(v) || 0);
const num = v => Number(v) || 0;
class Bad extends Error { constructor(m, s = 400) { super(m); this.status = s; } }

// ---------- schema ----------
const SCHEMA = `
CREATE TABLE IF NOT EXISTS settings (key text PRIMARY KEY, value text);
CREATE TABLE IF NOT EXISTS distributors (id serial PRIMARY KEY, name text NOT NULL, owner text, phone text, area text,
  credit_limit int DEFAULT 0, active boolean DEFAULT true, created_at timestamptz DEFAULT now());
CREATE TABLE IF NOT EXISTS users (id serial PRIMARY KEY, name text NOT NULL, username text UNIQUE NOT NULL, pass_hash text NOT NULL,
  role text NOT NULL, distributor_id int REFERENCES distributors(id), active boolean DEFAULT true);
CREATE TABLE IF NOT EXISTS sessions (token text PRIMARY KEY, user_id int REFERENCES users(id) ON DELETE CASCADE, created_at timestamptz DEFAULT now());
CREATE TABLE IF NOT EXISTS products (id serial PRIMARY KEY, name text NOT NULL, unit text DEFAULT 'pcs', pack_size int DEFAULT 1,
  litres numeric DEFAULT 0, line text, price int DEFAULT 0, cost int DEFAULT 0, returnable boolean DEFAULT false, low_stock int DEFAULT 0, active boolean DEFAULT true, sort int DEFAULT 0);
CREATE TABLE IF NOT EXISTS materials (id serial PRIMARY KEY, name text NOT NULL, unit text DEFAULT 'pcs', reorder int DEFAULT 0, cost numeric DEFAULT 0, active boolean DEFAULT true);
CREATE TABLE IF NOT EXISTS bom (product_id int REFERENCES products(id) ON DELETE CASCADE, material_id int REFERENCES materials(id) ON DELETE CASCADE,
  qty numeric NOT NULL, PRIMARY KEY (product_id, material_id));
CREATE TABLE IF NOT EXISTS distributor_rates (distributor_id int REFERENCES distributors(id) ON DELETE CASCADE, product_id int REFERENCES products(id) ON DELETE CASCADE,
  price int NOT NULL, PRIMARY KEY (distributor_id, product_id));
CREATE TABLE IF NOT EXISTS stock_moves (id serial PRIMARY KEY, day date NOT NULL, item_type text NOT NULL, item_id int NOT NULL, qty numeric NOT NULL,
  reason text, ref text, user_name text, created_at timestamptz DEFAULT now());
CREATE INDEX IF NOT EXISTS stock_moves_item ON stock_moves(item_type, item_id);
CREATE TABLE IF NOT EXISTS batches (id serial PRIMARY KEY, batch_no text, day date NOT NULL, product_id int REFERENCES products(id), qty int NOT NULL,
  tds int, ph numeric, operator text, notes text, created_at timestamptz DEFAULT now());
CREATE TABLE IF NOT EXISTS devices (id serial PRIMARY KEY, name text NOT NULL, kind text NOT NULL, line text, capacity_l numeric DEFAULT 0,
  api_key text UNIQUE, last_seen timestamptz, active boolean DEFAULT true);
CREATE TABLE IF NOT EXISTS readings (id serial PRIMARY KEY, device_id int REFERENCES devices(id) ON DELETE CASCADE, ts timestamptz NOT NULL DEFAULT now(),
  day date NOT NULL, litres numeric DEFAULT 0, fills int DEFAULT 0, source text DEFAULT 'device');
CREATE INDEX IF NOT EXISTS readings_day ON readings(day);
CREATE TABLE IF NOT EXISTS orders (id serial PRIMARY KEY, distributor_id int REFERENCES distributors(id), day date NOT NULL, status text NOT NULL DEFAULT 'pending',
  vehicle text, driver text, notes text, total int DEFAULT 0, created_by text, dispatched_on date, delivered_on date, created_at timestamptz DEFAULT now());
CREATE TABLE IF NOT EXISTS order_items (id serial PRIMARY KEY, order_id int REFERENCES orders(id) ON DELETE CASCADE, product_id int REFERENCES products(id), qty int NOT NULL, price int NOT NULL);
CREATE TABLE IF NOT EXISTS ledger (id serial PRIMARY KEY, distributor_id int REFERENCES distributors(id), day date NOT NULL, kind text NOT NULL,
  ref text, debit int DEFAULT 0, credit int DEFAULT 0, method text, note text, user_name text, created_at timestamptz DEFAULT now());
CREATE INDEX IF NOT EXISTS ledger_dist ON ledger(distributor_id);
CREATE TABLE IF NOT EXISTS empties (id serial PRIMARY KEY, distributor_id int REFERENCES distributors(id), day date NOT NULL, product_id int REFERENCES products(id),
  given int DEFAULT 0, returned int DEFAULT 0, ref text);
CREATE TABLE IF NOT EXISTS suppliers (id serial PRIMARY KEY, name text NOT NULL, phone text, items text);
CREATE TABLE IF NOT EXISTS purchases (id serial PRIMARY KEY, supplier_id int REFERENCES suppliers(id), day date NOT NULL, material_id int REFERENCES materials(id),
  qty numeric NOT NULL, rate numeric NOT NULL, amount int NOT NULL, note text);
CREATE TABLE IF NOT EXISTS supplier_payments (id serial PRIMARY KEY, supplier_id int REFERENCES suppliers(id), day date NOT NULL, amount int NOT NULL, method text, note text);
CREATE TABLE IF NOT EXISTS customers (id serial PRIMARY KEY, name text NOT NULL, phone text, address text, area text, rider_id int REFERENCES users(id),
  product_id int REFERENCES products(id), qty int DEFAULT 1, rate int DEFAULT 0, schedule text DEFAULT 'daily', weekday int, opening int DEFAULT 0, active boolean DEFAULT true, created_at timestamptz DEFAULT now());
CREATE TABLE IF NOT EXISTS deliveries (id serial PRIMARY KEY, customer_id int REFERENCES customers(id) ON DELETE CASCADE, day date NOT NULL, product_id int REFERENCES products(id),
  qty int NOT NULL DEFAULT 0, empties int DEFAULT 0, rate int DEFAULT 0, amount int DEFAULT 0, rider_name text, created_at timestamptz DEFAULT now());
CREATE INDEX IF NOT EXISTS deliveries_cust ON deliveries(customer_id, day);
CREATE TABLE IF NOT EXISTS cust_payments (id serial PRIMARY KEY, customer_id int REFERENCES customers(id) ON DELETE CASCADE, day date NOT NULL, amount int NOT NULL, method text, note text, user_name text, created_at timestamptz DEFAULT now());
CREATE TABLE IF NOT EXISTS expenses (id serial PRIMARY KEY, day date NOT NULL, category text NOT NULL, amount int NOT NULL, method text DEFAULT 'Cash', note text, user_name text);
`;

// ---------- demo data ----------
function rng(seed) { let s = seed; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }
async function seed(c) {
  const R = rng(42), ri = (a, b) => a + Math.floor(R() * (b - a + 1)), pick = a => a[Math.floor(R() * a.length)];
  const T = today(), start = addDays(T, -29);
  const set = (k, v) => c.query('INSERT INTO settings VALUES ($1,$2) ON CONFLICT (key) DO UPDATE SET value=$2', [k, v]);
  await set('company', 'RO Plant Demo');
  await set('city', 'Faisalabad');
  await set('phone', '0300-0000000');

  const P = [
    ['Dispenser Can 19 L', 'can', 1, 19, 'can19', 130, 38, true, 120, 1],
    ['Standard Can 12 L', 'can', 1, 12, 'can12', 75, 30, false, 60, 2],
    ['500 ml Bottle', 'carton (24)', 24, 12, 'bottle', 420, 255, false, 80, 3],
    ['1.5 L Bottle', 'carton (6)', 6, 9, 'bottle', 330, 195, false, 50, 4],
  ];
  for (const p of P) await c.query('INSERT INTO products (name,unit,pack_size,litres,line,price,cost,returnable,low_stock,sort) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)', p);
  const M = [
    ['PET preform 500 ml', 'pcs', 5000, 6.5], ['PET preform 1.5 L', 'pcs', 2000, 14], ['Bottle cap 28 mm', 'pcs', 6000, 1.6],
    ['Label 500 ml', 'pcs', 5000, 0.9], ['Label 1.5 L', 'pcs', 2000, 1.4], ['Shrink film', 'kg', 40, 520],
    ['19 L can cap', 'pcs', 1500, 6], ['Seal sleeve 19 L', 'pcs', 1500, 2.5], ['Empty 12 L can', 'pcs', 400, 22], ['12 L can cap', 'pcs', 400, 4],
  ];
  for (const m of M) await c.query('INSERT INTO materials (name,unit,reorder,cost) VALUES ($1,$2,$3,$4)', m);
  const B = [[1, 7, 1], [1, 8, 1], [2, 9, 1], [2, 10, 1], [3, 1, 24], [3, 3, 24], [3, 4, 24], [3, 6, 0.06], [4, 2, 6], [4, 3, 6], [4, 5, 6], [4, 6, 0.05]];
  for (const b of B) await c.query('INSERT INTO bom VALUES ($1,$2,$3)', b);

  const D = [
    ['Al-Madina Water Traders', 'Haji Aslam', '03001234567', 'Madina Town', 150000],
    ['Ghulam Rasool & Sons', 'Ghulam Rasool', '03011234568', 'Peoples Colony', 120000],
    ['Shan Distributors', 'Shan Ali', '03211234569', 'Jaranwala Road', 100000],
    ['City Aqua Supply', 'Bilal Ahmed', '03331234570', 'Samanabad', 80000],
    ['Bismillah Traders', 'Muhammad Irfan', '03451234571', 'Gulberg', 90000],
    ['Hamza Water Services', 'Hamza Tariq', '03061234572', 'D Ground', 60000],
    ['Zam Zam Distributors', 'Abdul Qadir', '03121234573', 'Satiana Road', 110000],
    ['Noor Enterprises', 'Noor Ahmad', '03441234574', 'Millat Town', 70000],
  ];
  for (const d of D) await c.query("INSERT INTO distributors (name,owner,phone,area,credit_limit,created_at) VALUES ($1,$2,$3,$4,$5, now() - interval '40 days')", d);
  // special rates for two big distributors
  await c.query('INSERT INTO distributor_rates VALUES (1,1,125),(1,3,410),(7,1,125)');

  const users = [
    ['PokitBio', 'pokitbio', process.env.SUPERADMIN_PASSWORD || 'pokitbio123', 'superadmin', null],
    ['Plant Owner', 'admin', 'admin123', 'admin', null],
    ['Production Supervisor', 'production', 'prod123', 'production', null],
    ['Store & Dispatch', 'store', 'store123', 'store', null],
    ['Sales / Order Desk', 'sales', 'sales123', 'sales', null],
    ['Accountant', 'accounts', 'acc123', 'accounts', null],
    ['Al-Madina (Distributor)', 'distributor', 'dist123', 'distributor', 1],
  ];
  for (const u of users) await c.query('INSERT INTO users (name,username,pass_hash,role,distributor_id) VALUES ($1,$2,$3,$4,$5)', [u[0], u[1], hash(u[2]), u[3], u[4]]);

  const S = [['Karachi PET Industries', '03001112233', 'Preforms, caps'], ['Faisal Printers', '03214445566', 'Labels, shrink film'], ['Lahore Can Mart', '03337778899', 'Cans, can caps']];
  for (const s of S) await c.query('INSERT INTO suppliers (name,phone,items) VALUES ($1,$2,$3)', s);

  const dev = [
    ['Treated water tank T-1 (camera fill counter)', 'camera', 'tank', 2500, 'demo-tank-cam-01'],
    ['19 L can filling line — flow meter', 'flow', 'can19', 0, 'demo-flow-can19'],
    ['12 L can filling line — flow meter', 'flow', 'can12', 0, 'demo-flow-can12'],
    ['Bottle filling line — flow meter', 'flow', 'bottle', 0, 'demo-flow-bottle'],
  ];
  for (const d of dev) await c.query('INSERT INTO devices (name,kind,line,capacity_l,api_key,last_seen) VALUES ($1,$2,$3,$4,$5,now())', d);

  const mv = (day, type, id, qty, reason, ref, user = 'system') => c.query('INSERT INTO stock_moves (day,item_type,item_id,qty,reason,ref,user_name) VALUES ($1,$2,$3,$4,$5,$6,$7)', [day, type, id, qty, reason, ref, user]);
  const o0 = addDays(start, -1);
  const stock = { 1: 450, 2: 120, 3: 140, 4: 70 }, owed = {};
  for (const [id, qty] of Object.entries(stock)) await mv(o0, 'product', +id, qty, 'Opening stock', 'OPEN');
  for (const [id, qty] of [[1, 8000], [2, 2500], [3, 10000], [4, 8000], [5, 1800], [6, 40], [7, 4000], [8, 4000], [9, 600], [10, 600]]) await mv(o0, 'material', id, qty, 'Opening stock', 'OPEN');
  for (let i = 1; i <= 8; i++) await c.query("INSERT INTO ledger (distributor_id,day,kind,ref,debit,note) VALUES ($1,$2,'opening','OPEN',$3,'Opening balance')", [i, o0, ri(5, 40) * 1000]);

  const prices = { 1: 130, 2: 75, 3: 420, 4: 330 }, rate = (d, p) => (d === 1 && p === 1) || (d === 7 && p === 1) ? 125 : d === 1 && p === 3 ? 410 : prices[p];
  const lit = { 1: 19, 2: 12, 3: 12, 4: 9 }, line = { 1: 'can19', 2: 'can12', 3: 'bottle', 4: 'bottle' };
  const bom = {}; for (const [p, m, qn] of B) (bom[p] = bom[p] || []).push([m, qn]);
  const ops = ['Asif', 'Kashif', 'Imran'], vehicles = ['LES-4521 (Shehzore)', 'FDA-7788 (Mazda)', 'FSD-1290 (Loader)'], drivers = ['Riaz', 'Nadeem', 'Sajid'];
  const cats = ['Diesel / generator', 'Maintenance', 'Lab & chemicals', 'Tea & misc'];
  const sold = {};
  let bn = 0;
  for (let k = 0; k < 30; k++) {
    const day = addDays(start, k), isToday = day === T;
    // production
    const plan = { 1: ri(290, 400), 2: ri(45, 75), 3: ri(48, 80), 4: ri(18, 34) };
    if (isToday) for (const p in plan) plan[p] = Math.round(plan[p] * 0.55);
    const loggedL = { can19: 0, can12: 0, bottle: 0 };
    for (const p of [1, 2, 3, 4]) {
      const parts = p === 1 && !isToday ? [Math.round(plan[p] * 0.55), plan[p] - Math.round(plan[p] * 0.55)] : [plan[p]];
      for (const qty of parts) {
        bn++;
        const no = 'B' + day.slice(2).replace(/-/g, '') + '-' + String(bn).padStart(3, '0');
        await c.query('INSERT INTO batches (batch_no,day,product_id,qty,tds,ph,operator) VALUES ($1,$2,$3,$4,$5,$6,$7)', [no, day, p, qty, ri(18, 45), (6.9 + R() * 0.7).toFixed(1), pick(ops)]);
        await mv(day, 'product', p, qty, 'Production', no, pick(ops)); stock[p] += qty;
        for (const [m, qn] of bom[p]) await mv(day, 'material', m, -qty * qn, 'Used in production', no);
        loggedL[line[p]] += qty * lit[p];
      }
    }
    // sensor readings (meter slightly above logged = normal spillage; a few days show leakage / unlogged production)
    const odd = k === 11 || k === 23;
    let total = 0;
    for (const [devId, ln] of [[2, 'can19'], [3, 'can12'], [4, 'bottle']]) {
      const factor = odd && ln === 'can19' ? 1.09 : 1 + R() * 0.035;
      const L = loggedL[ln] * factor; total += L;
      const n = isToday ? 4 : 8;
      for (let h = 0; h < n; h++) {
        const ts = new Date(day + 'T' + String(8 + h).padStart(2, '0') + ':' + String(ri(0, 59)).padStart(2, '0') + ':00+05:00');
        await c.query("INSERT INTO readings (device_id,ts,day,litres,source) VALUES ($1,$2,$3,$4,'device')", [devId, ts, day, (L / n).toFixed(1)]);
      }
    }
    const fills = Math.max(1, Math.round(total * 1.05 / 2500));
    for (let f = 0; f < fills; f++) {
      const ts = new Date(day + 'T' + String(7 + Math.floor(f * (isToday ? 5 : 10) / fills)).padStart(2, '0') + ':' + String(ri(0, 59)).padStart(2, '0') + ':00+05:00');
      await c.query("INSERT INTO readings (device_id,ts,day,litres,fills,source) VALUES (1,$1,$2,2500,1,'device')", [ts, day]);
    }
    // orders
    const nOrd = isToday ? 6 : ri(4, 7);
    for (let o = 0; o < nOrd; o++) {
      const d = ri(1, 8);
      const items = [[1, ri(30, 90)]];
      if (R() < 0.5) items.push([2, ri(10, 30)]);
      if (R() < 0.6) items.push([3, ri(8, 25)]);
      if (R() < 0.4) items.push([4, ri(5, 15)]);
      let sm = 0; for (const it of items) { it[1] = Math.min(it[1], Math.max(0, stock[it[0]] - 20)); sm += it[1]; }
      if (!sm) continue; for (let x = items.length - 1; x >= 0; x--) if (!items[x][1]) items.splice(x, 1);
      let status = 'delivered';
      if (isToday) status = ['pending', 'pending', 'approved', 'dispatched', 'delivered', 'delivered'][o];
      const total2 = items.reduce((s, [p, qn]) => s + qn * rate(d, p), 0);
      const v = pick(vehicles), dr = drivers[vehicles.indexOf(v)];
      const ord = (await c.query('INSERT INTO orders (distributor_id,day,status,vehicle,driver,total,created_by,dispatched_on,delivered_on) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id',
        [d, day, status, ['dispatched', 'delivered'].includes(status) ? v : null, ['dispatched', 'delivered'].includes(status) ? dr : null, total2, pick(['sales', 'phone', 'distributor app']),
          ['dispatched', 'delivered'].includes(status) ? day : null, status === 'delivered' ? day : null])).rows[0].id;
      const ref = 'SO-' + String(ord).padStart(4, '0');
      for (const [p, qn] of items) await c.query('INSERT INTO order_items (order_id,product_id,qty,price) VALUES ($1,$2,$3,$4)', [ord, p, qn, rate(d, p)]);
      if (['dispatched', 'delivered'].includes(status)) {
        for (const [p, qn] of items) { await mv(day, 'product', p, -qn, 'Dispatched', ref, 'store'); stock[p] -= qn; }
        await c.query("INSERT INTO ledger (distributor_id,day,kind,ref,debit,note,user_name) VALUES ($1,$2,'sale',$3,$4,'Goods dispatched','store')", [d, day, ref, total2]);
        sold[d] = (sold[d] || 0) + total2;
        const can = items.find(x => x[0] === 1);
        if (can) await c.query('INSERT INTO empties (distributor_id,day,product_id,given,returned,ref) VALUES ($1,$2,1,$3,$4,$5)', [d, day, can[1], status === 'delivered' ? Math.max(0, can[1] - ri(0, 6)) : 0, ref]);
      }
    }
    // payments (distributors pay most of what they owe every few days)
    for (let d = 1; d <= 8; d++) if (sold[d] && R() < 0.3) {
      const amt = Math.round(sold[d] * (0.8 + R() * 0.2) / 100) * 100; sold[d] = 0;
      await c.query("INSERT INTO ledger (distributor_id,day,kind,ref,credit,method,note,user_name) VALUES ($1,$2,'payment','RCPT',$3,$4,'Payment received','accounts')", [d, day, amt, pick(['Cash', 'Cash', 'Bank transfer', 'JazzCash', 'Cheque'])]);
    }
    // expenses
    if (R() < 0.7) await c.query("INSERT INTO expenses (day,category,amount,method,note,user_name) VALUES ($1,$2,$3,'Cash',$4,'accounts')", [day, pick(cats), ri(15, 80) * 100, 'Daily expense']);
    if (day.endsWith('-05') || k === 0) await c.query("INSERT INTO expenses (day,category,amount,method,note,user_name) VALUES ($1,'Electricity (WAPDA/FESCO)',160000,'Bank transfer','Monthly bill','accounts')", [day]);
    if (day.endsWith('-01') || (k === 0 && !day.endsWith('-01'))) await c.query("INSERT INTO expenses (day,category,amount,method,note,user_name) VALUES ($1,'Salaries',350000,'Cash','Staff salaries','accounts')", [day]);
    if (day.endsWith('-12')) await c.query("INSERT INTO expenses (day,category,amount,method,note,user_name) VALUES ($1,'RO membranes & filters',68000,'Cash','Sediment + carbon filters, 2 membranes','accounts')", [day]);
    // material purchases
    if (k % 6 === 1) {
      for (const [sup, m, qty] of [[1, 1, 12000], [1, 3, 15000], [2, 4, 12000], [2, 6, 50], [3, 7, 2400], [3, 8, 2400]]) {
        const rate2 = M[m - 1][3], amount = Math.round(qty * rate2);
        await c.query('INSERT INTO purchases (supplier_id,day,material_id,qty,rate,amount) VALUES ($1,$2,$3,$4,$5,$6)', [sup, day, m, qty, rate2, amount]);
        await mv(day, 'material', m, qty, 'Purchase', 'PUR', 'store'); owed[sup] = (owed[sup] || 0) + amount;
      }
      if (k % 12 === 1) for (const [sup, m, qty] of [[1, 2, 3000], [2, 5, 1500], [3, 9, 800], [3, 10, 800]]) {
        const rate2 = M[m - 1][3], amount = Math.round(qty * rate2);
        await c.query('INSERT INTO purchases (supplier_id,day,material_id,qty,rate,amount) VALUES ($1,$2,$3,$4,$5,$6)', [sup, day, m, qty, rate2, amount]);
        await mv(day, 'material', m, qty, 'Purchase', 'PUR', 'store'); owed[sup] = (owed[sup] || 0) + amount;
      }
    }
    if (k % 6 === 4) for (const sup of [1, 2, 3]) if (owed[sup] > 0) { const a = Math.round(owed[sup] * 0.8 / 1000) * 1000; owed[sup] -= a; await c.query("INSERT INTO supplier_payments (supplier_id,day,amount,method,note) VALUES ($1,$2,$3,'Bank transfer','Part payment')", [sup, day, a]); }
  }
}

async function migrate() {
  await pool.query(SCHEMA);
  await pool.query('ALTER TABLE customers ADD COLUMN IF NOT EXISTS next_date date');
  await pool.query('ALTER TABLE products ADD COLUMN IF NOT EXISTS home_price int');
  await pool.query("UPDATE products SET home_price = CASE WHEN litres >= 19 THEN 150 WHEN litres >= 12 THEN 80 END WHERE home_price IS NULL AND unit = 'can'");
  const n = (await q('SELECT count(*)::int n FROM users'))[0].n;
  if (!n) { await tx(seed); console.log('Demo data loaded'); }
  const hc = (await q('SELECT count(*)::int n FROM customers'))[0].n;
  if (!hc && !(await q("SELECT 1 FROM settings WHERE key='home_seeded'")).length) { await tx(async c => { await seedHome(c); await c.query("INSERT INTO settings VALUES ('home_seeded','1') ON CONFLICT DO NOTHING"); }); console.log('Home delivery demo data loaded'); }
  else if (process.env.SUPERADMIN_PASSWORD) await q("UPDATE users SET pass_hash=$1 WHERE username='pokitbio'", [hash(process.env.SUPERADMIN_PASSWORD)]);
  console.log('Database ready');
}

// ---------- app ----------
const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public'), { maxAge: '5m' }));
app.get('/healthz', (req, res) => res.send('ok'));

const wrap = fn => (req, res) => Promise.resolve(fn(req, res)).then(r => { if (!res.headersSent) res.json(r ?? { ok: true }); })
  .catch(e => { if (!e.status) console.error(e); res.status(e.status || 500).json({ error: e.status ? e.message : 'Server error: ' + e.message }); });

function cookies(req) { const o = {}; (req.headers.cookie || '').split(';').forEach(p => { const i = p.indexOf('='); if (i > 0) o[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim()); }); return o; }
async function auth(req, res, next) {
  const t = cookies(req).sid;
  if (t) {
    const u = (await q('SELECT u.id,u.name,u.username,u.role,u.distributor_id FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=$1 AND u.active', [t]).catch(() => []))[0];
    if (u) { req.user = u; return next(); }
  }
  res.status(401).json({ error: 'Please log in' });
}
const ROLES = {
  production: ['production', 'inventory.view', 'sensors'],
  store: ['inventory', 'inventory.view', 'dispatch', 'orders.view', 'production.view', 'sensors'],
  sales: ['orders', 'orders.view', 'distributors', 'inventory.view', 'home'],
  accounts: ['accounts', 'distributors', 'orders.view', 'reports', 'inventory.view', 'production.view', 'home'],
  distributor: ['portal'],
  rider: ['route'],
};
const can = (u, perm) => u.role === 'superadmin' || u.role === 'admin' || (ROLES[u.role] || []).includes(perm);
const need = (...perms) => (req, res, next) => perms.some(p => can(req.user, p)) ? next() : res.status(403).json({ error: 'Your role cannot do this' });

app.post('/api/login', wrap(async (req, res) => {
  const u = (await q('SELECT * FROM users WHERE lower(username)=lower($1) AND active', [String(req.body.username || '').trim()]))[0];
  if (!u || !checkPw(String(req.body.password || ''), u.pass_hash)) throw new Bad('Wrong username or password', 401);
  const t = crypto.randomBytes(24).toString('hex');
  await q('INSERT INTO sessions (token,user_id) VALUES ($1,$2)', [t, u.id]);
  res.setHeader('Set-Cookie', `sid=${t}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24 * 30}${req.secure ? '; Secure' : ''}`);
  return { ok: true };
}));
app.post('/api/logout', wrap(async (req, res) => { const t = cookies(req).sid; if (t) await q('DELETE FROM sessions WHERE token=$1', [t]); res.setHeader('Set-Cookie', 'sid=; Path=/; Max-Age=0'); return { ok: true }; }));

// IoT endpoint for real meters / camera counters (no login; device key in URL)
// POST /api/iot/<api_key>   body: {"litres": 18.9}  or  {"fills": 1}
app.post('/api/iot/:key', wrap(async req => {
  const d = (await q('SELECT * FROM devices WHERE api_key=$1 AND active', [req.params.key]))[0];
  if (!d) throw new Bad('Unknown device key', 404);
  let litres = num(req.body.litres), fills = int(req.body.fills);
  if (d.kind === 'camera' && fills && !litres) litres = fills * num(d.capacity_l);
  if (litres < 0 || fills < 0) throw new Bad('Invalid reading');
  await q("INSERT INTO readings (device_id,day,litres,fills,source) VALUES ($1,$2,$3,$4,'device')", [d.id, today(), litres, fills]);
  await q('UPDATE devices SET last_seen=now() WHERE id=$1', [d.id]);
  return { ok: true, device: d.name, litres, fills };
}));

app.use('/api', auth);

app.get('/api/me', wrap(async req => {
  const settings = Object.fromEntries((await q('SELECT key,value FROM settings')).map(r => [r.key, r.value]));
  const u = req.user;
  const perms = ['production', 'production.view', 'sensors', 'inventory', 'inventory.view', 'dispatch', 'orders', 'orders.view', 'distributors', 'home', 'accounts', 'reports', 'portal', 'route', 'admin'].filter(p => p === 'admin' ? ['admin', 'superadmin'].includes(u.role) : can(u, p) && !(p === 'portal' && u.role !== 'distributor') && !(p === 'route' && u.role !== 'rider'));
  const products = await q('SELECT * FROM products WHERE active ORDER BY sort,id');
  if (u.role === 'rider') products.forEach(p => delete p.cost);
  if (u.role === 'distributor') {
    const rates = await q('SELECT product_id,price FROM distributor_rates WHERE distributor_id=$1', [u.distributor_id]);
    products.forEach(p => { const r = rates.find(x => x.product_id === p.id); if (r) p.price = r.price; delete p.cost; });
  }
  return { user: u, perms, settings, today: today(), products,
    materials: ['distributor', 'rider'].includes(u.role) ? [] : await q('SELECT * FROM materials WHERE active ORDER BY id'),
    riders: ['distributor', 'rider'].includes(u.role) ? [] : await q("SELECT id,name FROM users WHERE role='rider' AND active ORDER BY name"),
    distributors: ['distributor', 'rider'].includes(u.role) ? [] : await q('SELECT id,name,area,phone,credit_limit FROM distributors WHERE active ORDER BY name') };
}));

// ---------- stock helpers ----------
async function productStock(c = pool) { return Object.fromEntries((await c.query("SELECT item_id, sum(qty) s FROM stock_moves WHERE item_type='product' GROUP BY item_id")).rows.map(r => [r.item_id, num(r.s)])); }
async function materialStock(c = pool) { return Object.fromEntries((await c.query("SELECT item_id, sum(qty) s FROM stock_moves WHERE item_type='material' GROUP BY item_id")).rows.map(r => [r.item_id, num(r.s)])); }
const balances = async (c = pool) => Object.fromEntries((await c.query('SELECT distributor_id, sum(debit-credit) b FROM ledger GROUP BY distributor_id')).rows.map(r => [r.distributor_id, num(r.b)]));
const emptiesHeld = async () => Object.fromEntries((await q('SELECT distributor_id, sum(given-returned) e FROM empties GROUP BY distributor_id')).map(r => [r.distributor_id, num(r.e)]));

// sensor vs logged by line for a date range
async function sensorSummary(from, to) {
  const devs = await q('SELECT * FROM devices WHERE active ORDER BY id');
  const rd = await q('SELECT device_id, sum(litres) l, sum(fills) f, count(*) n, max(ts) last FROM readings WHERE day BETWEEN $1 AND $2 GROUP BY device_id', [from, to]);
  const logged = await q('SELECT p.line, p.id, p.name, p.litres, sum(b.qty) qty FROM batches b JOIN products p ON p.id=b.product_id WHERE b.day BETWEEN $1 AND $2 GROUP BY p.line,p.id,p.name,p.litres', [from, to]);
  const prods = await q('SELECT id,name,litres,line FROM products WHERE active ORDER BY sort');
  return devs.map(d => {
    const r = rd.find(x => x.device_id === d.id) || { l: 0, f: 0, n: 0 };
    const lg = logged.filter(x => x.line === d.line);
    const loggedL = d.line === 'tank' ? logged.reduce((s, x) => s + x.qty * x.litres, 0) : lg.reduce((s, x) => s + x.qty * x.litres, 0);
    const lineProds = prods.filter(p => p.line === d.line);
    // estimated units from meter: split metered litres by today's logged mix (or equally if nothing logged)
    const est = lineProds.map(p => {
      const share = loggedL ? (lg.find(x => x.id === p.id)?.qty || 0) * p.litres / loggedL : 1 / lineProds.length;
      return { product: p.name, units: Math.floor(num(r.l) * 0.985 * share / p.litres), logged: lg.find(x => x.id === p.id)?.qty || 0 };
    });
    const variance = loggedL && d.kind === 'flow' ? (num(r.l) - loggedL) / loggedL * 100 : null;
    return { ...d, api_key: undefined, key_hint: d.api_key ? d.api_key.slice(0, 6) + '…' : '', litres: num(r.l), fills: num(r.f), readings: num(r.n), last: r.last || d.last_seen, logged_litres: loggedL, variance, estimate: est };
  });
}

// ---------- dashboard ----------
app.get('/api/dashboard', wrap(async req => {
  if (['distributor', 'rider'].includes(req.user.role)) throw new Bad('Not available', 403);
  const T = today(), M0 = T.slice(0, 8) + '01', from14 = addDays(T, -13);
  const [prodToday, dispToday, ordCounts, salesT, salesM, recvT, recvM, expT, expM, recv, ps, ms, prods, mats, sensors, chartP, chartS, top, empt] = await Promise.all([
    q('SELECT product_id, sum(qty) q FROM batches WHERE day=$1 GROUP BY product_id', [T]),
    q("SELECT oi.product_id, sum(oi.qty) q FROM order_items oi JOIN orders o ON o.id=oi.order_id WHERE o.dispatched_on=$1 GROUP BY oi.product_id", [T]),
    q("SELECT status, count(*)::int n FROM orders WHERE status IN ('pending','approved','dispatched') GROUP BY status"),
    q("SELECT coalesce(sum(debit),0) v FROM ledger WHERE kind='sale' AND day=$1", [T]),
    q("SELECT coalesce(sum(debit),0) v FROM ledger WHERE kind='sale' AND day>=$1", [M0]),
    q("SELECT coalesce(sum(credit),0) v FROM ledger WHERE kind='payment' AND day=$1", [T]),
    q("SELECT coalesce(sum(credit),0) v FROM ledger WHERE kind='payment' AND day>=$1", [M0]),
    q('SELECT coalesce(sum(amount),0) v FROM expenses WHERE day=$1', [T]),
    q('SELECT coalesce(sum(amount),0) v FROM expenses WHERE day>=$1', [M0]),
    q('SELECT coalesce(sum(debit-credit),0) v FROM ledger'),
    productStock(), materialStock(),
    q('SELECT * FROM products WHERE active ORDER BY sort'), q('SELECT * FROM materials WHERE active ORDER BY id'),
    sensorSummary(T, T),
    q('SELECT b.day, sum(b.qty*p.litres) l FROM batches b JOIN products p ON p.id=b.product_id WHERE b.day>=$1 GROUP BY b.day ORDER BY b.day', [from14]),
    q("SELECT day, sum(debit) v FROM ledger WHERE kind='sale' AND day>=$1 GROUP BY day ORDER BY day", [from14]),
    q('SELECT d.id,d.name,d.area,d.credit_limit, sum(l.debit-l.credit) bal FROM ledger l JOIN distributors d ON d.id=l.distributor_id GROUP BY d.id ORDER BY bal DESC LIMIT 5'),
    q('SELECT coalesce(sum(given-returned),0) v FROM empties'),
  ]);
  const [homeT, homeM, homeRecvT, homeRecvM, homeDisp, homeChart, homeCount, homeEmp] = await Promise.all([
    q('SELECT coalesce(sum(amount),0) v, coalesce(sum(qty),0) n, count(DISTINCT customer_id)::int c FROM deliveries WHERE day=$1', [T]),
    q('SELECT coalesce(sum(amount),0) v FROM deliveries WHERE day>=$1', [M0]),
    q('SELECT coalesce(sum(amount),0) v FROM cust_payments WHERE day=$1', [T]),
    q('SELECT coalesce(sum(amount),0) v FROM cust_payments WHERE day>=$1', [M0]),
    q('SELECT product_id, sum(qty) q FROM deliveries WHERE day=$1 GROUP BY product_id', [T]),
    q('SELECT day, sum(amount) v FROM deliveries WHERE day>=$1 GROUP BY day', [from14]),
    q('SELECT count(*)::int n FROM customers WHERE active'),
    q('SELECT coalesce(sum(d.qty)-sum(d.empties),0) v FROM deliveries d JOIN products p ON p.id=d.product_id WHERE p.returnable'),
  ]);
  const cb = await custBalances(), homeDue = Object.values(cb).reduce((s, v) => s + Math.max(0, v), 0);
  const metered = await q("SELECT r.day, sum(r.litres) l FROM readings r JOIN devices d ON d.id=r.device_id WHERE d.kind='flow' AND r.day>=$1 GROUP BY r.day ORDER BY r.day", [from14]);
  const days = []; for (let i = 0; i < 14; i++) days.push(addDays(from14, i));
  return {
    today: T,
    products: prods.map(p => ({ id: p.id, name: p.name, unit: p.unit, stock: ps[p.id] || 0, low: p.low_stock, produced: prodToday.find(x => x.product_id === p.id)?.q || 0, dispatched: dispToday.find(x => x.product_id === p.id)?.q || 0, home: homeDisp.find(x => x.product_id === p.id)?.q || 0 })),
    lowMaterials: mats.map(m => ({ ...m, stock: ms[m.id] || 0 })).filter(m => m.stock <= m.reorder),
    orders: Object.fromEntries(ordCounts.map(r => [r.status, r.n])),
    money: { salesToday: salesT[0].v + homeT[0].v, salesMonth: salesM[0].v + homeM[0].v, distToday: salesT[0].v, homeToday: homeT[0].v, recvToday: recvT[0].v + homeRecvT[0].v, recvMonth: recvM[0].v + homeRecvM[0].v, expToday: expT[0].v, expMonth: expM[0].v, receivable: recv[0].v, homeDue },
    home: { customers: homeCount[0].n, servedToday: homeT[0].c, qtyToday: homeT[0].n, empties: homeEmp[0].v },
    sensors, top, empties: empt[0].v,
    chart: days.map(d => ({ day: d, logged: num(chartP.find(x => x.day === d)?.l), metered: num(metered.find(x => x.day === d)?.l), sales: num(chartS.find(x => x.day === d)?.v), home: num(homeChart.find(x => x.day === d)?.v) })),
  };
}));

// ---------- sensors / IoT ----------
app.get('/api/sensors', need('sensors', 'production', 'production.view'), wrap(async req => {
  const day = req.query.day || today();
  const summary = await sensorSummary(day, day);
  const recent = await q("SELECT r.id, r.ts, r.litres, r.fills, r.source, d.name FROM readings r JOIN devices d ON d.id=r.device_id WHERE r.day=$1 ORDER BY r.ts DESC LIMIT 40", [day]);
  const from = addDays(day, -13);
  const daily = await q("SELECT r.day, d.line, d.kind, sum(r.litres) l FROM readings r JOIN devices d ON d.id=r.device_id WHERE r.day BETWEEN $1 AND $2 GROUP BY r.day,d.line,d.kind ORDER BY r.day", [from, day]);
  const logged = await q('SELECT b.day, p.line, sum(b.qty*p.litres) l FROM batches b JOIN products p ON p.id=b.product_id WHERE b.day BETWEEN $1 AND $2 GROUP BY b.day,p.line', [from, day]);
  const hist = []; for (let i = 0; i < 14; i++) {
    const d = addDays(from, i);
    const met = daily.filter(x => x.day === d && x.kind === 'flow').reduce((s, x) => s + num(x.l), 0);
    const tank = daily.filter(x => x.day === d && x.line === 'tank').reduce((s, x) => s + num(x.l), 0);
    const lg = logged.filter(x => x.day === d).reduce((s, x) => s + num(x.l), 0);
    hist.push({ day: d, metered: met, tank, logged: lg, variance: lg ? (met - lg) / lg * 100 : null });
  }
  const keys = can(req.user, 'production') ? await q('SELECT id, api_key FROM devices') : [];
  return { day, summary, recent, hist, keys };
}));
app.post('/api/sensors/simulate', need('sensors', 'production'), wrap(async () => {
  const devs = await q('SELECT * FROM devices WHERE active');
  const out = [];
  for (const d of devs) {
    let litres, fills = 0;
    if (d.kind === 'camera') { if (Math.random() < 0.5) continue; fills = 1; litres = num(d.capacity_l); }
    else litres = +(d.line === 'can19' ? 150 + Math.random() * 450 : 60 + Math.random() * 220).toFixed(1);
    await q("INSERT INTO readings (device_id,day,litres,fills,source) VALUES ($1,$2,$3,$4,'simulated')", [d.id, today(), litres, fills]);
    await q('UPDATE devices SET last_seen=now() WHERE id=$1', [d.id]);
    out.push({ device: d.name, litres, fills });
  }
  return { ok: true, out };
}));
app.post('/api/devices', need('admin'), wrap(async req => {
  const b = req.body; if (!b.name || !['flow', 'camera', 'level'].includes(b.kind)) throw new Bad('Name and type are required');
  const key = 'dev-' + crypto.randomBytes(8).toString('hex');
  await q('INSERT INTO devices (name,kind,line,capacity_l,api_key) VALUES ($1,$2,$3,$4,$5)', [b.name, b.kind, b.line || 'tank', num(b.capacity_l), key]);
  return { ok: true, api_key: key };
}));

// ---------- production ----------
app.get('/api/production', need('production', 'production.view'), wrap(async req => {
  const to = req.query.to || today(), from = req.query.from || addDays(to, -6);
  const rows = await q('SELECT b.*, p.name product, p.unit FROM batches b JOIN products p ON p.id=b.product_id WHERE b.day BETWEEN $1 AND $2 ORDER BY b.day DESC, b.id DESC', [from, to]);
  const totals = await q('SELECT p.id, p.name, p.unit, coalesce(sum(b.qty),0) qty, coalesce(sum(b.qty*p.litres),0) litres FROM products p LEFT JOIN batches b ON b.product_id=p.id AND b.day BETWEEN $1 AND $2 WHERE p.active GROUP BY p.id ORDER BY p.sort', [from, to]);
  return { from, to, rows, totals };
}));
app.post('/api/production', need('production'), wrap(async req => {
  const b = req.body, qty = int(b.qty), day = b.day || today();
  if (!b.product_id || qty <= 0) throw new Bad('Choose a product and quantity');
  return tx(async c => {
    const p = (await c.query('SELECT * FROM products WHERE id=$1', [b.product_id])).rows[0]; if (!p) throw new Bad('Unknown product');
    const bom = (await c.query('SELECT b.*, m.name FROM bom b JOIN materials m ON m.id=b.material_id WHERE product_id=$1', [p.id])).rows;
    const ms = await materialStock(c);
    const short = bom.filter(x => (ms[x.material_id] || 0) < qty * num(x.qty));
    if (short.length && !b.force) throw new Bad('Not enough raw material: ' + short.map(x => `${x.name} (need ${+(qty * x.qty).toFixed(2)}, have ${+(ms[x.material_id] || 0).toFixed(2)})`).join(', ') + '. Record a purchase first.');
    const cnt = (await c.query('SELECT count(*)::int n FROM batches WHERE day=$1', [day])).rows[0].n + 1;
    const no = 'B' + day.slice(2).replace(/-/g, '') + '-' + String(cnt).padStart(3, '0') + 'N';
    await c.query('INSERT INTO batches (batch_no,day,product_id,qty,tds,ph,operator,notes) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)', [no, day, p.id, qty, b.tds ? int(b.tds) : null, b.ph ? num(b.ph) : null, b.operator || req.user.name, b.notes || null]);
    await c.query("INSERT INTO stock_moves (day,item_type,item_id,qty,reason,ref,user_name) VALUES ($1,'product',$2,$3,'Production',$4,$5)", [day, p.id, qty, no, req.user.name]);
    for (const x of bom) await c.query("INSERT INTO stock_moves (day,item_type,item_id,qty,reason,ref,user_name) VALUES ($1,'material',$2,$3,'Used in production',$4,$5)", [day, x.material_id, -qty * num(x.qty), no, req.user.name]);
    return { ok: true, batch_no: no };
  });
}));

// ---------- inventory ----------
app.get('/api/inventory', need('inventory.view', 'inventory'), wrap(async () => {
  const [ps, ms, prods, mats, moves, bom] = await Promise.all([productStock(), materialStock(), q('SELECT * FROM products WHERE active ORDER BY sort'), q('SELECT * FROM materials WHERE active ORDER BY id'),
    q("SELECT s.*, CASE WHEN s.item_type='product' THEN p.name ELSE m.name END item FROM stock_moves s LEFT JOIN products p ON s.item_type='product' AND p.id=s.item_id LEFT JOIN materials m ON s.item_type='material' AND m.id=s.item_id ORDER BY s.id DESC LIMIT 80"),
    q('SELECT b.product_id, b.qty, m.name, m.unit FROM bom b JOIN materials m ON m.id=b.material_id')]);
  const T = today(), from = addDays(T, -6);
  const use = Object.fromEntries((await q("SELECT item_id, -sum(qty)/7 u FROM stock_moves WHERE item_type='material' AND reason='Used in production' AND day>=$1 GROUP BY item_id", [from])).map(r => [r.item_id, num(r.u)]));
  return {
    products: prods.map(p => ({ ...p, stock: ps[p.id] || 0, bom: bom.filter(b => b.product_id === p.id) })),
    materials: mats.map(m => ({ ...m, stock: ms[m.id] || 0, per_day: use[m.id] || 0, days_left: use[m.id] ? (ms[m.id] || 0) / use[m.id] : null })),
    moves,
  };
}));
app.post('/api/stock/adjust', need('inventory'), wrap(async req => {
  const b = req.body; const qty = num(b.qty);
  if (!['product', 'material'].includes(b.item_type) || !b.item_id || !qty) throw new Bad('Choose item and quantity (+ or −)');
  await q('INSERT INTO stock_moves (day,item_type,item_id,qty,reason,ref,user_name) VALUES ($1,$2,$3,$4,$5,$6,$7)', [today(), b.item_type, b.item_id, qty, b.reason || 'Adjustment', 'ADJ', req.user.name]);
}));
app.get('/api/suppliers', need('inventory', 'accounts'), wrap(async () => {
  const s = await q(`SELECT s.*, coalesce((SELECT sum(amount) FROM purchases WHERE supplier_id=s.id),0) purchased, coalesce((SELECT sum(amount) FROM supplier_payments WHERE supplier_id=s.id),0) paid FROM suppliers s ORDER BY name`);
  const purchases = await q('SELECT p.*, s.name supplier, m.name material, m.unit FROM purchases p JOIN suppliers s ON s.id=p.supplier_id JOIN materials m ON m.id=p.material_id ORDER BY p.day DESC, p.id DESC LIMIT 60');
  const payments = await q('SELECT p.*, s.name supplier FROM supplier_payments p JOIN suppliers s ON s.id=p.supplier_id ORDER BY p.day DESC, p.id DESC LIMIT 40');
  return { suppliers: s.map(x => ({ ...x, payable: x.purchased - x.paid })), purchases, payments };
}));
app.post('/api/suppliers', need('inventory', 'accounts'), wrap(async req => { if (!req.body.name) throw new Bad('Name required'); await q('INSERT INTO suppliers (name,phone,items) VALUES ($1,$2,$3)', [req.body.name, req.body.phone, req.body.items]); }));
app.post('/api/purchases', need('inventory', 'accounts'), wrap(async req => {
  const b = req.body, qty = num(b.qty), rate = num(b.rate);
  if (!b.supplier_id || !b.material_id || qty <= 0) throw new Bad('Supplier, material and quantity are required');
  await tx(async c => {
    const day = b.day || today();
    await c.query('INSERT INTO purchases (supplier_id,day,material_id,qty,rate,amount,note) VALUES ($1,$2,$3,$4,$5,$6,$7)', [b.supplier_id, day, b.material_id, qty, rate, Math.round(qty * rate), b.note || null]);
    await c.query("INSERT INTO stock_moves (day,item_type,item_id,qty,reason,ref,user_name) VALUES ($1,'material',$2,$3,'Purchase','PUR',$4)", [day, b.material_id, qty, req.user.name]);
    if (rate) await c.query('UPDATE materials SET cost=$1 WHERE id=$2', [rate, b.material_id]);
  });
}));
app.post('/api/supplier-payments', need('accounts'), wrap(async req => {
  const b = req.body; if (!b.supplier_id || int(b.amount) <= 0) throw new Bad('Supplier and amount required');
  await q('INSERT INTO supplier_payments (supplier_id,day,amount,method,note) VALUES ($1,$2,$3,$4,$5)', [b.supplier_id, b.day || today(), int(b.amount), b.method || 'Cash', b.note || null]);
}));

// ---------- distributors ----------
app.get('/api/distributors', need('distributors', 'orders', 'accounts'), wrap(async () => {
  const [ds, bal, emp, last] = await Promise.all([q('SELECT * FROM distributors ORDER BY active DESC, name'), balances(), emptiesHeld(),
    q('SELECT distributor_id, max(day) d, count(*)::int n FROM orders WHERE day >= current_date - 30 GROUP BY distributor_id')]);
  return ds.map(d => ({ ...d, balance: bal[d.id] || 0, empties: emp[d.id] || 0, last_order: last.find(x => x.distributor_id === d.id)?.d, orders30: last.find(x => x.distributor_id === d.id)?.n || 0 }));
}));
async function distributorDetail(id) {
  const d = (await q('SELECT * FROM distributors WHERE id=$1', [id]))[0]; if (!d) throw new Bad('Not found', 404);
  const ledger = await q('SELECT * FROM ledger WHERE distributor_id=$1 ORDER BY day, id', [id]);
  let run = 0; ledger.forEach(l => { run += l.debit - l.credit; l.balance = run; });
  const rates = await q('SELECT p.id product_id, p.name, p.unit, p.price default_price, r.price FROM products p LEFT JOIN distributor_rates r ON r.product_id=p.id AND r.distributor_id=$1 WHERE p.active ORDER BY p.sort', [id]);
  const orders = await q('SELECT * FROM orders WHERE distributor_id=$1 ORDER BY id DESC LIMIT 12', [id]);
  const empties = await q('SELECT e.*, p.name product FROM empties e JOIN products p ON p.id=e.product_id WHERE distributor_id=$1 ORDER BY day DESC, id DESC LIMIT 15', [id]);
  const held = (await q('SELECT coalesce(sum(given-returned),0) v FROM empties WHERE distributor_id=$1', [id]))[0].v;
  return { ...d, balance: run, ledger: ledger.slice(-60).reverse(), rates, orders, empties, empties_held: held };
}
app.get('/api/distributors/:id', need('distributors', 'orders', 'accounts'), wrap(req => distributorDetail(+req.params.id)));
app.post('/api/distributors', need('distributors'), wrap(async req => {
  const b = req.body; if (!b.name) throw new Bad('Name is required');
  const d = (await q('INSERT INTO distributors (name,owner,phone,area,credit_limit) VALUES ($1,$2,$3,$4,$5) RETURNING id', [b.name, b.owner, b.phone, b.area, int(b.credit_limit)]))[0];
  if (int(b.opening)) await q("INSERT INTO ledger (distributor_id,day,kind,ref,debit,note,user_name) VALUES ($1,$2,'opening','OPEN',$3,'Opening balance',$4)", [d.id, today(), int(b.opening), req.user.name]);
  return d;
}));
app.put('/api/distributors/:id', need('distributors'), wrap(async req => {
  const b = req.body;
  await q('UPDATE distributors SET name=$1,owner=$2,phone=$3,area=$4,credit_limit=$5,active=$6 WHERE id=$7', [b.name, b.owner, b.phone, b.area, int(b.credit_limit), b.active !== false, req.params.id]);
  if (Array.isArray(b.rates)) for (const r of b.rates) {
    if (r.price === '' || r.price == null) await q('DELETE FROM distributor_rates WHERE distributor_id=$1 AND product_id=$2', [req.params.id, r.product_id]);
    else await q('INSERT INTO distributor_rates VALUES ($1,$2,$3) ON CONFLICT (distributor_id,product_id) DO UPDATE SET price=$3', [req.params.id, r.product_id, int(r.price)]);
  }
}));
app.post('/api/empties', need('dispatch', 'distributors'), wrap(async req => {
  const b = req.body; if (!b.distributor_id || !int(b.returned)) throw new Bad('Distributor and quantity required');
  await q("INSERT INTO empties (distributor_id,day,product_id,given,returned,ref) VALUES ($1,$2,$3,0,$4,'RETURN')", [b.distributor_id, today(), b.product_id || 1, int(b.returned)]);
}));

// ---------- orders ----------
async function priceFor(c, distId, productId) {
  const r = (await c.query('SELECT price FROM distributor_rates WHERE distributor_id=$1 AND product_id=$2', [distId, productId])).rows[0];
  if (r) return r.price;
  return (await c.query('SELECT price FROM products WHERE id=$1', [productId])).rows[0]?.price || 0;
}
app.get('/api/orders', need('orders.view', 'orders', 'dispatch', 'portal'), wrap(async req => {
  const p = [], w = [];
  if (req.user.role === 'distributor') { p.push(req.user.distributor_id); w.push('o.distributor_id=$' + p.length); }
  if (req.query.status && req.query.status !== 'all') { p.push(req.query.status); w.push('o.status=$' + p.length); }
  if (req.query.distributor_id) { p.push(+req.query.distributor_id); w.push('o.distributor_id=$' + p.length); }
  const rows = await q(`SELECT o.*, d.name distributor, d.area, d.phone FROM orders o JOIN distributors d ON d.id=o.distributor_id ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY o.id DESC LIMIT 150`, p);
  const ids = rows.map(r => r.id);
  const items = ids.length ? await q('SELECT oi.*, p.name, p.unit FROM order_items oi JOIN products p ON p.id=oi.product_id WHERE order_id = ANY($1)', [ids]) : [];
  rows.forEach(r => { r.no = 'SO-' + String(r.id).padStart(4, '0'); r.items = items.filter(i => i.order_id === r.id); });
  return rows;
}));
app.post('/api/orders', need('orders', 'portal'), wrap(async req => {
  const b = req.body, distId = req.user.role === 'distributor' ? req.user.distributor_id : +b.distributor_id;
  const items = (b.items || []).map(i => ({ product_id: +i.product_id, qty: int(i.qty) })).filter(i => i.product_id && i.qty > 0);
  if (!distId || !items.length) throw new Bad('Choose a distributor and at least one product');
  return tx(async c => {
    let total = 0; for (const i of items) { i.price = await priceFor(c, distId, i.product_id); total += i.price * i.qty; }
    const o = (await c.query('INSERT INTO orders (distributor_id,day,status,notes,total,created_by) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id',
      [distId, b.day || today(), 'pending', b.notes || null, total, req.user.role === 'distributor' ? 'distributor app' : req.user.name])).rows[0];
    for (const i of items) await c.query('INSERT INTO order_items (order_id,product_id,qty,price) VALUES ($1,$2,$3,$4)', [o.id, i.product_id, i.qty, i.price]);
    const bal = (await balances(c))[distId] || 0, lim = (await c.query('SELECT credit_limit FROM distributors WHERE id=$1', [distId])).rows[0].credit_limit;
    return { ok: true, id: o.id, no: 'SO-' + String(o.id).padStart(4, '0'), total, warning: lim && bal + total > lim ? `Credit limit crossed: balance after this order Rs ${(bal + total).toLocaleString()} vs limit Rs ${lim.toLocaleString()}` : null };
  });
}));
app.post('/api/orders/:id/status', need('orders', 'dispatch', 'portal'), wrap(async req => {
  const id = +req.params.id, to = req.body.status;
  return tx(async c => {
    const o = (await c.query('SELECT * FROM orders WHERE id=$1 FOR UPDATE', [id])).rows[0]; if (!o) throw new Bad('Order not found', 404);
    const u = req.user, ref = 'SO-' + String(id).padStart(4, '0'), T = today();
    if (u.role === 'distributor') { if (o.distributor_id !== u.distributor_id || to !== 'cancelled' || o.status !== 'pending') throw new Bad('You can only cancel your own pending orders', 403); }
    const allowed = { pending: ['approved', 'cancelled'], approved: ['dispatched', 'cancelled', 'pending'], dispatched: ['delivered'], delivered: [], cancelled: [] };
    if (!allowed[o.status].includes(to)) throw new Bad(`Cannot change ${o.status} → ${to}`);
    if (to === 'approved' && !can(u, 'orders')) throw new Bad('Only the order desk can approve', 403);
    if (['dispatched', 'delivered'].includes(to) && !can(u, 'dispatch')) throw new Bad('Only store / dispatch can do this', 403);
    const items = (await c.query('SELECT oi.*, p.name, p.returnable FROM order_items oi JOIN products p ON p.id=oi.product_id WHERE order_id=$1', [id])).rows;
    if (to === 'dispatched') {
      const ps = await productStock(c);
      const short = items.filter(i => (ps[i.product_id] || 0) < i.qty);
      if (short.length) throw new Bad('Not enough stock: ' + short.map(i => `${i.name} (need ${i.qty}, in stock ${ps[i.product_id] || 0})`).join(', '));
      for (const i of items) await c.query("INSERT INTO stock_moves (day,item_type,item_id,qty,reason,ref,user_name) VALUES ($1,'product',$2,$3,'Dispatched',$4,$5)", [T, i.product_id, -i.qty, ref, u.name]);
      await c.query("INSERT INTO ledger (distributor_id,day,kind,ref,debit,note,user_name) VALUES ($1,$2,'sale',$3,$4,'Goods dispatched',$5)", [o.distributor_id, T, ref, o.total, u.name]);
      for (const i of items.filter(i => i.returnable)) await c.query('INSERT INTO empties (distributor_id,day,product_id,given,returned,ref) VALUES ($1,$2,$3,$4,0,$5)', [o.distributor_id, T, i.product_id, i.qty, ref]);
      await c.query('UPDATE orders SET status=$1, vehicle=$2, driver=$3, dispatched_on=$4 WHERE id=$5', [to, req.body.vehicle || null, req.body.driver || null, T, id]);
    } else if (to === 'delivered') {
      const ret = req.body.returned || {};
      for (const [pid, qn] of Object.entries(ret)) if (int(qn) > 0) await c.query('INSERT INTO empties (distributor_id,day,product_id,given,returned,ref) VALUES ($1,$2,$3,0,$4,$5)', [o.distributor_id, T, +pid, int(qn), ref]);
      if (int(req.body.cash) > 0) await c.query("INSERT INTO ledger (distributor_id,day,kind,ref,credit,method,note,user_name) VALUES ($1,$2,'payment',$3,$4,'Cash','Cash collected by driver',$5)", [o.distributor_id, T, ref, int(req.body.cash), u.name]);
      await c.query('UPDATE orders SET status=$1, delivered_on=$2 WHERE id=$3', [to, T, id]);
    } else await c.query('UPDATE orders SET status=$1 WHERE id=$2', [to, id]);
    return { ok: true };
  });
}));

// ---------- payments / accounts ----------
app.post('/api/payments', need('accounts'), wrap(async req => {
  const b = req.body; if (!b.distributor_id || int(b.amount) <= 0) throw new Bad('Distributor and amount required');
  await q("INSERT INTO ledger (distributor_id,day,kind,ref,credit,method,note,user_name) VALUES ($1,$2,'payment','RCPT',$3,$4,$5,$6)", [b.distributor_id, b.day || today(), int(b.amount), b.method || 'Cash', b.note || 'Payment received', req.user.name]);
}));
app.post('/api/ledger/adjust', need('accounts'), wrap(async req => {
  const b = req.body, amt = int(b.amount); if (!b.distributor_id || !amt) throw new Bad('Distributor and amount required');
  await q("INSERT INTO ledger (distributor_id,day,kind,ref,debit,credit,note,user_name) VALUES ($1,$2,'adjust','ADJ',$3,$4,$5,$6)", [b.distributor_id, today(), amt > 0 ? amt : 0, amt < 0 ? -amt : 0, b.note || 'Adjustment', req.user.name]);
}));
app.get('/api/accounts', need('accounts'), wrap(async req => {
  const month = req.query.month || today().slice(0, 7), from = month + '-01', to = addDays(addDays(from, 32).slice(0, 8) + '01', -1);
  const [recv, exp, supPay, cats, payments] = await Promise.all([
    q("SELECT l.day, l.credit amount, l.method, d.name who, 'Received from distributor' what FROM ledger l JOIN distributors d ON d.id=l.distributor_id WHERE kind='payment' AND day BETWEEN $1 AND $2", [from, to]),
    q('SELECT day, amount, method, category who, note what, id FROM expenses WHERE day BETWEEN $1 AND $2', [from, to]),
    q("SELECT p.day, p.amount, p.method, s.name who, 'Paid to supplier' what FROM supplier_payments p JOIN suppliers s ON s.id=p.supplier_id WHERE day BETWEEN $1 AND $2", [from, to]),
    q('SELECT category, sum(amount) v FROM expenses WHERE day BETWEEN $1 AND $2 GROUP BY category ORDER BY v DESC', [from, to]),
    q("SELECT l.*, d.name distributor FROM ledger l JOIN distributors d ON d.id=l.distributor_id WHERE kind='payment' ORDER BY l.day DESC, l.id DESC LIMIT 40"),
  ]);
  const homeRecv = await q("SELECT p.day, p.amount, p.method, c.name who, 'Home customer · ' || coalesce(p.user_name,'') what FROM cust_payments p JOIN customers c ON c.id=p.customer_id WHERE p.day BETWEEN $1 AND $2", [from, to]);
  const book = [...recv.map(r => ({ ...r, in: r.amount, out: 0 })), ...homeRecv.map(r => ({ ...r, in: r.amount, out: 0 })), ...exp.map(r => ({ ...r, in: 0, out: r.amount, what: r.what || 'Expense' })), ...supPay.map(r => ({ ...r, in: 0, out: r.amount }))]
    .sort((a, b) => a.day < b.day ? -1 : a.day > b.day ? 1 : 0);
  let run = 0; book.forEach(r => { run += r.in - r.out; r.balance = run; });
  const byMethod = {}; book.forEach(r => { const m = r.method || 'Cash'; byMethod[m] = (byMethod[m] || 0) + r.in - r.out; });
  return { month, book: book.reverse(), cats, byMethod, totalIn: book.reduce((s, r) => s + r.in, 0), totalOut: book.reduce((s, r) => s + r.out, 0), payments, expenses: exp.sort((a, b) => b.id - a.id) };
}));
app.post('/api/expenses', need('accounts'), wrap(async req => {
  const b = req.body; if (!b.category || int(b.amount) <= 0) throw new Bad('Category and amount required');
  await q('INSERT INTO expenses (day,category,amount,method,note,user_name) VALUES ($1,$2,$3,$4,$5,$6)', [b.day || today(), b.category, int(b.amount), b.method || 'Cash', b.note || null, req.user.name]);
}));

// ---------- reports ----------
app.get('/api/reports', need('reports'), wrap(async req => {
  const month = req.query.month || today().slice(0, 7), from = month + '-01', to = addDays(addDays(from, 32).slice(0, 8) + '01', -1);
  const [byProduct, byDist, prod, exp, purch, sens, recv] = await Promise.all([
    q("SELECT p.name, p.unit, p.cost, sum(oi.qty) qty, sum(oi.qty*oi.price) amount FROM order_items oi JOIN orders o ON o.id=oi.order_id JOIN products p ON p.id=oi.product_id WHERE o.dispatched_on BETWEEN $1 AND $2 GROUP BY p.id ORDER BY p.sort", [from, to]),
    q("SELECT d.name, d.area, count(DISTINCT o.id)::int orders, sum(o.total) amount FROM orders o JOIN distributors d ON d.id=o.distributor_id WHERE o.dispatched_on BETWEEN $1 AND $2 GROUP BY d.id ORDER BY amount DESC", [from, to]),
    q('SELECT p.name, p.unit, sum(b.qty) qty, sum(b.qty*p.litres) litres, count(*)::int batches FROM batches b JOIN products p ON p.id=b.product_id WHERE b.day BETWEEN $1 AND $2 GROUP BY p.id ORDER BY p.sort', [from, to]),
    q('SELECT category, sum(amount) v FROM expenses WHERE day BETWEEN $1 AND $2 GROUP BY category ORDER BY v DESC', [from, to]),
    q('SELECT coalesce(sum(amount),0) v FROM purchases WHERE day BETWEEN $1 AND $2', [from, to]),
    sensorSummary(from, to),
    q("SELECT coalesce(sum(credit),0) v FROM ledger WHERE kind='payment' AND day BETWEEN $1 AND $2", [from, to]),
  ]);
  const homeP = await q('SELECT p.name, p.unit, p.cost, sum(d.qty) qty, sum(d.amount) amount FROM deliveries d JOIN products p ON p.id=d.product_id WHERE d.day BETWEEN $1 AND $2 GROUP BY p.id ORDER BY p.sort', [from, to]);
  const homeR = await q('SELECT u.name rider, count(DISTINCT d.customer_id)::int customers, sum(d.qty) qty, sum(d.amount) amount FROM deliveries d JOIN customers c ON c.id=d.customer_id LEFT JOIN users u ON u.id=c.rider_id WHERE d.day BETWEEN $1 AND $2 GROUP BY u.name ORDER BY amount DESC', [from, to]);
  const homeRecv = (await q('SELECT coalesce(sum(amount),0) v FROM cust_payments WHERE day BETWEEN $1 AND $2', [from, to]))[0].v;
  const distSales = byProduct.reduce((s, r) => s + r.amount, 0), homeSales = homeP.reduce((s, r) => s + r.amount, 0);
  for (const h of homeP) { const x = byProduct.find(b => b.name === h.name); if (x) { x.qty += h.qty; x.amount += h.amount; x.home_qty = h.qty; } else byProduct.push({ ...h, home_qty: h.qty }); }
  const sales = byProduct.reduce((s, r) => s + r.amount, 0), cogs = byProduct.reduce((s, r) => s + r.qty * r.cost, 0), expenses = exp.reduce((s, r) => s + r.v, 0);
  return { month, from, to, byProduct, byDist, homeR, channels: { distributors: distSales, home: homeSales }, prod, exp, purchases: purch[0].v, sensors: sens, received: recv[0].v + homeRecv, pl: { sales, cogs, gross: sales - cogs, expenses, net: sales - cogs - expenses } };
}));

// ---------- home delivery (door-to-door customers + riders) ----------
const DAY0 = Date.UTC(2026, 0, 1);
const dayNo = d => Math.round((Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) - DAY0) / 864e5);
function isDue(c, day) {
  if (c.next_date) return c.next_date <= day;
  if (c.schedule === 'daily') return true;
  if (c.schedule === 'alt') return (dayNo(day) + c.id) % 2 === 0;
  if (c.schedule === 'weekly') return new Date(day + 'T00:00:00Z').getUTCDay() === +c.weekday;
  return false; // on call
}
const monthRange = m => { const from = m + '-01'; return [from, addDays(addDays(from, 32).slice(0, 8) + '01', -1)]; };
async function custBalances(c = pool) {
  return Object.fromEntries((await c.query(`SELECT c.id, c.opening + coalesce((SELECT sum(amount) FROM deliveries WHERE customer_id=c.id),0) - coalesce((SELECT sum(amount) FROM cust_payments WHERE customer_id=c.id),0) b FROM customers c`)).rows.map(r => [r.id, num(r.b)]));
}
async function custOf(req, id) {
  const c = (await q('SELECT * FROM customers WHERE id=$1', [id]))[0]; if (!c) throw new Bad('Customer not found', 404);
  if (req.user.role === 'rider' && c.rider_id !== req.user.id) throw new Bad('This customer is not on your route', 403);
  return c;
}
app.get('/api/home', need('home', 'route'), wrap(async req => {
  const day = req.query.day || today(), M0 = day.slice(0, 8) + '01', rider = req.user.role === 'rider';
  const p = [day, M0]; let w = '';
  if (rider) { p.push(req.user.id); w = 'WHERE c.rider_id=$3'; }
  const custs = await q(`SELECT c.*, u.name rider, pr.name product, pr.returnable,
      coalesce((SELECT sum(qty) FROM deliveries WHERE customer_id=c.id AND day=$1),0) today_qty,
      (SELECT max(id) FROM deliveries WHERE customer_id=c.id AND day=$1) today_id,
      coalesce((SELECT sum(qty) FROM deliveries WHERE customer_id=c.id AND day>=$2 AND day<=$1),0) month_qty,
      coalesce((SELECT sum(d.qty) - sum(d.empties) FROM deliveries d JOIN products x ON x.id=d.product_id WHERE customer_id=c.id AND x.returnable),0) empties_held,
      (SELECT max(day) FROM deliveries WHERE customer_id=c.id) last_day
    FROM customers c LEFT JOIN users u ON u.id=c.rider_id LEFT JOIN products pr ON pr.id=c.product_id ${w} ORDER BY c.area, c.name`, p);
  const bal = await custBalances();
  custs.forEach(c => { c.balance = bal[c.id] || 0; c.due = c.active && isDue(c, day); });
  const riders = rider ? [] : await q("SELECT id, name FROM users WHERE role='rider' AND active ORDER BY name");
  const cash = await q(`SELECT user_name, method, sum(amount) v FROM cust_payments WHERE day=$1 ${rider ? 'AND user_name=$2' : ''} GROUP BY user_name, method`, rider ? [day, req.user.name] : [day]);
  const dl = await q(`SELECT d.*, c.name customer, c.area, p.name product FROM deliveries d JOIN customers c ON c.id=d.customer_id JOIN products p ON p.id=d.product_id WHERE d.day=$1 ${rider ? 'AND c.rider_id=$2' : ''} ORDER BY d.id DESC`, rider ? [day, req.user.id] : [day]);
  return { day, customers: custs, riders, cash, deliveries: dl };
}));
app.post('/api/customers', need('home', 'route'), wrap(async req => {
  const b = req.body; if (!b.name) throw new Bad('Customer name is required');
  const rider = req.user.role === 'rider' ? req.user.id : (b.rider_id ? +b.rider_id : null);
  const vals = [b.name, b.phone || null, b.address || null, b.area || null, rider, +b.product_id || 1, Math.max(1, int(b.qty) || 1), int(b.rate), b.schedule || 'daily', b.weekday === '' || b.weekday == null ? null : int(b.weekday)];
  if (b.id) {
    if (req.user.role === 'rider') await custOf(req, b.id);
    await q('UPDATE customers SET name=$1,phone=$2,address=$3,area=$4,rider_id=$5,product_id=$6,qty=$7,rate=$8,schedule=$9,weekday=$10,active=$11 WHERE id=$12', [...vals, b.active !== false && b.active !== '0', b.id]);
    return { ok: true, id: b.id };
  }
  const r = (await q('INSERT INTO customers (name,phone,address,area,rider_id,product_id,qty,rate,schedule,weekday,opening) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id', [...vals, int(b.opening)]))[0];
  return { ok: true, id: r.id };
}));
app.get('/api/customers/:id', need('home', 'route'), wrap(async req => {
  const c = await custOf(req, +req.params.id);
  const month = req.query.month || today().slice(0, 7), [from, to] = monthRange(month);
  const prev = (await q(`SELECT $2::int + coalesce((SELECT sum(amount) FROM deliveries WHERE customer_id=$1 AND day<$3),0) - coalesce((SELECT sum(amount) FROM cust_payments WHERE customer_id=$1 AND day<$3),0) v`, [c.id, c.opening, from]))[0].v;
  const dels = await q('SELECT d.*, p.name product, p.returnable FROM deliveries d JOIN products p ON p.id=d.product_id WHERE customer_id=$1 AND day BETWEEN $2 AND $3 ORDER BY day, id', [c.id, from, to]);
  const pays = await q('SELECT * FROM cust_payments WHERE customer_id=$1 AND day BETWEEN $2 AND $3 ORDER BY day, id', [c.id, from, to]);
  const rider = c.rider_id ? (await q('SELECT name FROM users WHERE id=$1', [c.rider_id]))[0]?.name : null;
  const product = (await q('SELECT name, returnable FROM products WHERE id=$1', [c.product_id]))[0];
  const bill = dels.reduce((s, d) => s + d.amount, 0), paid = pays.reduce((s, x) => s + x.amount, 0);
  const balance = (await custBalances())[c.id] || 0;
  const held = (await q('SELECT coalesce(sum(d.qty)-sum(d.empties),0) v FROM deliveries d JOIN products x ON x.id=d.product_id WHERE customer_id=$1 AND x.returnable', [c.id]))[0].v;
  return { ...c, rider, product: product?.name, returnable: product?.returnable, month, from, to, previous: prev, deliveries: dels, payments: pays, bill, paid, closing: prev + bill - paid, balance, empties_held: held, month_qty: dels.reduce((s, d) => s + d.qty, 0), usual_qty: c.qty };
}));
app.post('/api/deliveries', need('home', 'route'), wrap(async req => {
  const b = req.body, c = await custOf(req, +b.customer_id), day = b.day || today();
  let items = Array.isArray(b.items) ? b.items : [{ product_id: b.product_id || c.product_id, qty: b.qty }];
  items = items.map(i => ({ pid: +i.product_id || c.product_id, qty: int(i.qty) })).filter(i => i.qty > 0);
  let empties = int(b.empties);
  if (!items.length && !empties && !int(b.cash)) throw new Bad('Enter bottles, empties or cash');
  return tx(async cx => {
    let id = null;
    const ps = await productStock(cx);
    const prods = Object.fromEntries((await cx.query('SELECT id, name, price, home_price, returnable FROM products')).rows.map(p => [p.id, p]));
    for (const i of items) {
      if ((ps[i.pid] || 0) < i.qty) throw new Bad(`Not enough ${prods[i.pid]?.name || 'stock'} at the plant (${ps[i.pid] || 0} left)`);
      const p = prods[i.pid], rate = i.pid === c.product_id && c.rate ? c.rate : (p.home_price || p.price);
      const e = p.returnable ? empties : 0; if (e) empties = 0;
      id = (await cx.query('INSERT INTO deliveries (customer_id,day,product_id,qty,empties,rate,amount,rider_name) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id', [c.id, day, i.pid, i.qty, e, rate, rate * i.qty, req.user.name])).rows[0].id;
      await cx.query("INSERT INTO stock_moves (day,item_type,item_id,qty,reason,ref,user_name) VALUES ($1,'product',$2,$3,'Home delivery',$4,$5)", [day, i.pid, -i.qty, 'HD-' + id, req.user.name]);
    }
    if (empties) id = (await cx.query('INSERT INTO deliveries (customer_id,day,product_id,qty,empties,rate,amount,rider_name) VALUES ($1,$2,$3,0,$4,0,0,$5) RETURNING id', [c.id, day, c.product_id, empties, req.user.name])).rows[0].id;
    if (b.next_date !== undefined) await cx.query('UPDATE customers SET next_date=$1 WHERE id=$2', [/^\d{4}-\d{2}-\d{2}$/.test(b.next_date || '') ? b.next_date : null, c.id]);
    const pid = items[0]?.pid || c.product_id;
    if (int(b.cash) > 0) await cx.query('INSERT INTO cust_payments (customer_id,day,amount,method,note,user_name) VALUES ($1,$2,$3,$4,$5,$6)', [c.id, day, int(b.cash), b.method || 'Cash', 'Collected on delivery', req.user.name]);
    const bal = (await custBalances(cx))[c.id] || 0;
    const mq = (await cx.query('SELECT coalesce(sum(qty),0)::int v FROM deliveries WHERE customer_id=$1 AND day>=$2', [c.id, day.slice(0, 8) + '01'])).rows[0].v;
    const held = (await cx.query('SELECT coalesce(sum(d.qty)-sum(d.empties),0)::int v FROM deliveries d JOIN products x ON x.id=d.product_id WHERE customer_id=$1 AND x.returnable', [c.id])).rows[0].v;
    const pname = prods[pid].name;
    return { ok: true, id, balance: bal, month_qty: mq, empties_held: held, product: pname, customer: { name: c.name, phone: c.phone } };
  });
}));
app.delete('/api/deliveries/:id', need('home', 'route'), wrap(async req => {
  const d = (await q('SELECT * FROM deliveries WHERE id=$1', [req.params.id]))[0]; if (!d) throw new Bad('Not found', 404);
  await custOf(req, d.customer_id);
  if (req.user.role === 'rider' && d.day !== today()) throw new Bad('Riders can only undo today’s entries');
  await tx(async cx => {
    await cx.query("DELETE FROM stock_moves WHERE ref=$1", ['HD-' + d.id]);
    await cx.query('DELETE FROM deliveries WHERE id=$1', [d.id]);
  });
}));
app.post('/api/cust-payments', need('home', 'route', 'accounts'), wrap(async req => {
  const b = req.body, c = await custOf(req, +b.customer_id);
  if (int(b.amount) <= 0) throw new Bad('Enter amount');
  await q('INSERT INTO cust_payments (customer_id,day,amount,method,note,user_name) VALUES ($1,$2,$3,$4,$5,$6)', [c.id, b.day || today(), int(b.amount), b.method || 'Cash', b.note || null, req.user.name]);
}));

async function seedHome(c) {
  const R = rng(7), ri = (a, b) => a + Math.floor(R() * (b - a + 1)), pick = a => a[Math.floor(R() * a.length)];
  const T = today(), start = addDays(T, -29);
  for (const u of [['Kashif (Rider)', 'rider', 'rider123'], ['Usman (Rider)', 'rider2', 'rider123']])
    await c.query("INSERT INTO users (name,username,pass_hash,role) VALUES ($1,$2,$3,'rider') ON CONFLICT (username) DO NOTHING", [u[0], u[1], hash(u[2])]);
  const r1 = (await c.query("SELECT id FROM users WHERE username='rider'")).rows[0].id, r2 = (await c.query("SELECT id FROM users WHERE username='rider2'")).rows[0].id;
  const names = ['Dr. Saleem', 'Khan Sahab', 'Al-Noor Clinic', 'Bismillah Bakers', 'Mrs. Farah Naz', 'Ahmad Marbles (office)', 'Haji Rafique', 'Rana Imtiaz', 'City School (staff room)', 'Sheikh Waseem', 'Malik Arshad', 'Chaudhry Tariq',
    'Madina Pharmacy', 'Prof. Nadeem', 'Mrs. Ayesha', 'Fresh Mart', 'Qureshi House', 'Hafiz Junaid', 'Javed Electronics', 'Butt Karahi', 'Mian Shahid', 'Kiran Beauty Salon', 'Abdul Ghafoor', 'Zahid Textile (office)'];
  const areas = [['Canal Road', r1], ['Kohinoor City', r1], ['Madina Town', r2], ['Susan Road', r2]];
  for (let i = 0; i < names.length; i++) {
    const [area, rid] = areas[i % 4], disp = R() < 0.72, sch = R() < 0.6 ? 'daily' : R() < 0.6 ? 'alt' : 'weekly';
    await c.query('INSERT INTO customers (name,phone,address,area,rider_id,product_id,qty,rate,schedule,weekday,opening,created_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11, now() - interval \'45 days\')',
      [names[i], '03' + ri(0, 4) + ri(0, 9) + String(ri(1000000, 9999999)), `House ${ri(2, 280)}, Street ${ri(1, 30)}, ${area}`, area, rid, disp ? 1 : 2, R() < 0.3 ? 2 : 1, disp ? pick([150, 160, 160]) : 80, sch, sch === 'weekly' ? ri(1, 6) : null, ri(0, 4) * 1000]);
  }
  const custs = (await c.query('SELECT * FROM customers ORDER BY id')).rows;
  const style = Object.fromEntries(custs.map(x => [x.id, R() < 0.55 ? 'monthly' : 'cash']));
  const owe = {};
  for (let k = 0; k < 30; k++) {
    const day = addDays(start, k), isToday = day === T, perProd = {};
    for (const cu of custs) {
      if (!isDue(cu, day) || (isToday && R() < 0.55) || R() < 0.05) continue;
      const qty = Math.max(1, cu.qty + (R() < 0.12 ? 1 : 0)), empties = cu.product_id === 1 ? Math.max(0, qty - (R() < 0.08 ? 1 : 0)) : 0;
      const who = cu.rider_id === r1 ? 'Kashif (Rider)' : 'Usman (Rider)';
      await c.query('INSERT INTO deliveries (customer_id,day,product_id,qty,empties,rate,amount,rider_name,created_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)',
        [cu.id, day, cu.product_id, qty, empties, cu.rate, cu.rate * qty, who, new Date(day + 'T' + String(ri(8, 13)).padStart(2, '0') + ':' + String(ri(0, 59)).padStart(2, '0') + ':00+05:00')]);
      perProd[cu.product_id] = (perProd[cu.product_id] || 0) + qty;
      owe[cu.id] = (owe[cu.id] || 0) + cu.rate * qty;
      if (style[cu.id] === 'cash' && R() < 0.8) { await c.query("INSERT INTO cust_payments (customer_id,day,amount,method,note,user_name) VALUES ($1,$2,$3,'Cash','Collected on delivery',$4)", [cu.id, day, cu.rate * qty, who]); owe[cu.id] -= cu.rate * qty; }
    }
    for (const [pid, qn] of Object.entries(perProd)) await c.query("INSERT INTO stock_moves (day,item_type,item_id,qty,reason,ref,user_name) VALUES ($1,'product',$2,$3,'Home delivery',$4,'riders')", [day, +pid, -qn, 'HD-' + day]);
    const dom = +day.slice(8);
    if (dom >= 2 && dom <= 6) for (const cu of custs) if (style[cu.id] === 'monthly' && (cu.id % 5) + 2 === dom && owe[cu.id] > 0) {
      const amt = Math.round((owe[cu.id] + cu.opening) * (R() < 0.8 ? 1 : 0.5) / 10) * 10;
      await c.query('INSERT INTO cust_payments (customer_id,day,amount,method,note,user_name) VALUES ($1,$2,$3,$4,$5,$6)', [cu.id, day, amt, pick(['Cash', 'JazzCash', 'Easypaisa', 'Bank transfer']), 'Monthly bill', 'accounts']);
      owe[cu.id] = 0; cu.opening = 0;
    }
  }
  // keep demo stock healthy: top up opening stock where home + distributor sales used it up
  const ps = await productStock(c);
  for (const p of (await c.query('SELECT id, low_stock FROM products')).rows) {
    const need = p.low_stock * 3 - (ps[p.id] || 0);
    if (need > 0) await c.query("UPDATE stock_moves SET qty = qty + $1 WHERE id = (SELECT min(id) FROM stock_moves WHERE item_type='product' AND item_id=$2 AND ref='OPEN')", [need, p.id]);
  }
}

// ---------- distributor portal ----------
app.get('/api/portal', need('portal'), wrap(async req => {
  if (req.user.role !== 'distributor') throw new Bad('Distributor login only', 403);
  return distributorDetail(req.user.distributor_id);
}));

// ---------- admin ----------
app.get('/api/admin', need('admin'), wrap(async () => ({
  users: await q('SELECT u.id,u.name,u.username,u.role,u.active,u.distributor_id,d.name distributor FROM users u LEFT JOIN distributors d ON d.id=u.distributor_id ORDER BY u.id'),
  products: await q('SELECT * FROM products ORDER BY sort,id'),
  materials: await q('SELECT * FROM materials ORDER BY id'),
  devices: await q('SELECT * FROM devices ORDER BY id'),
  bom: await q('SELECT * FROM bom'),
})));
app.post('/api/users', need('admin'), wrap(async req => {
  const b = req.body; if (!b.name || !b.username || !b.password || !b.role) throw new Bad('Name, username, password and role are required');
  if (b.role === 'superadmin') throw new Bad('Not allowed', 403);
  if (b.role === 'distributor' && !b.distributor_id) throw new Bad('Choose the distributor for this login');
  await q('INSERT INTO users (name,username,pass_hash,role,distributor_id) VALUES ($1,$2,$3,$4,$5)', [b.name, b.username.trim(), hash(b.password), b.role, b.role === 'distributor' ? +b.distributor_id : null])
    .catch(e => { if (e.code === '23505') throw new Bad('That username is taken'); throw e; });
}));
app.put('/api/users/:id', need('admin'), wrap(async req => {
  const u = (await q('SELECT * FROM users WHERE id=$1', [req.params.id]))[0]; if (!u) throw new Bad('Not found', 404);
  if (u.role === 'superadmin' && req.user.role !== 'superadmin') throw new Bad('Not allowed', 403);
  if (req.body.password) await q('UPDATE users SET pass_hash=$1 WHERE id=$2', [hash(req.body.password), u.id]);
  if (req.body.active !== undefined && u.role !== 'superadmin') { await q('UPDATE users SET active=$1 WHERE id=$2', [!!req.body.active, u.id]); if (!req.body.active) await q('DELETE FROM sessions WHERE user_id=$1', [u.id]); }
}));
app.post('/api/products', need('admin'), wrap(async req => {
  const b = req.body; if (!b.name) throw new Bad('Name required');
  const vals = [b.name, b.unit || 'pcs', int(b.pack_size) || 1, num(b.litres), b.line || null, int(b.price), int(b.cost), !!b.returnable, int(b.low_stock)];
  let id = b.id;
  if (id) await q('UPDATE products SET name=$1,unit=$2,pack_size=$3,litres=$4,line=$5,price=$6,cost=$7,returnable=$8,low_stock=$9 WHERE id=$10', [...vals, id]);
  else id = (await q('INSERT INTO products (name,unit,pack_size,litres,line,price,cost,returnable,low_stock,sort) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,99) RETURNING id', vals))[0].id;
  if (Array.isArray(b.bom)) { await q('DELETE FROM bom WHERE product_id=$1', [id]); for (const x of b.bom) if (x.material_id && num(x.qty) > 0) await q('INSERT INTO bom VALUES ($1,$2,$3)', [id, x.material_id, num(x.qty)]); }
}));
app.post('/api/materials', need('admin', 'inventory'), wrap(async req => {
  const b = req.body; if (!b.name) throw new Bad('Name required');
  if (b.id) await q('UPDATE materials SET name=$1,unit=$2,reorder=$3,cost=$4 WHERE id=$5', [b.name, b.unit, int(b.reorder), num(b.cost), b.id]);
  else await q('INSERT INTO materials (name,unit,reorder,cost) VALUES ($1,$2,$3,$4)', [b.name, b.unit || 'pcs', int(b.reorder), num(b.cost)]);
}));
app.put('/api/settings', need('admin'), wrap(async req => {
  for (const k of ['company', 'city', 'phone']) if (req.body[k] !== undefined) await q('INSERT INTO settings VALUES ($1,$2) ON CONFLICT (key) DO UPDATE SET value=$2', [k, String(req.body[k])]);
}));
app.post('/api/demo/reset', need('admin'), wrap(async () => {
  await pool.query('DROP TABLE IF EXISTS cust_payments, deliveries, customers, sessions, users, ledger, empties, order_items, orders, readings, devices, batches, stock_moves, distributor_rates, bom, purchases, supplier_payments, suppliers, expenses, materials, products, distributors, settings CASCADE');
  await migrate();
}));

app.get('*', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

const PORT = process.env.PORT || 3000;
migrate().then(() => app.listen(PORT, () => console.log('RO Plant Demo running on port ' + PORT)))
  .catch(e => { console.error('Startup failed:', e); process.exit(1); });
