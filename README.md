# RO Plant Demo (PokitBio)

Complete demo app for an RO water manufacturing plant that sells through distributors:

- **Production Monitor** — flow meter on each filling line + camera/level sensor on the treated-water tank. Litres are turned into an estimated number of cans/cartons and compared with logged batches; gaps over 6% are flagged.
- **Production** — batch register with TDS/pH QC; each batch adds finished stock and deducts raw material by recipe.
- **Inventory** — finished goods, raw material (days of stock left), suppliers, purchases, full stock ledger.
- **Orders & Dispatch** — order desk / distributor app → approve → loading sheet → dispatch (vehicle, driver) → delivered (empty 19 L cans returned, cash collected). WhatsApp confirmation link.
- **Distributors** — special rates, credit limits, ledger, empty-can balance, WhatsApp statement.
- **Home Delivery (door-to-door)** — home customers with schedule (daily / alternate days / weekly / on call), rate, rider and area. Riders log in on their phone and do everything on the customer card (no pop-ups): bottles +/−, add another product, empties back, cash (No cash / This delivery / Full balance / other amount + method), next delivery (Tomorrow / 2 days / 3 days / 1 week / pick date / auto), live bill line, then one tap **Deliver & WhatsApp** saves it and opens WhatsApp with the message ready. Filter chips: Due today, Delivered, each area, All. Monthly bill per customer (WhatsApp / print), rider cash report. Home deliveries reduce plant stock and count in sales, cash book and reports.
- **Dashboard — 24 live stats with mini charts**: sales & cash (today, month, cash, pending credit, online payments, avg bill), deliveries (bottles today, pending, overdue, avg per customer, active, new), stock & cans (19 L filled, empties back, cans with customers, cartons, caps & seals left, damaged), team & profit (cash with riders, top customer, expenses, today's profit, rider stops, 30-day profit). Tap a stat to open a pop-up with a large chart (dates / hours), breakdowns and name lists (who owes, who is overdue, top customers, damaged cans…), with ✕ close, Prev/Next and "Open full report".
- **Reports centre (17 reports)**: Operation Summary, Sale, Recovery, Sale Return, Sale Order, Purchase, Party Ledger / Invoice, Customer Performance, Item Ledger, Parties List, Stock, Receivable Ageing, Payables, Expense, Rider Performance, Production, Monthly P&L. Filters: date range + quick ranges, user, Type (Detail / User / Customer / Item / Zone / Category wise), Sort (date / bill no). Save PDF prints a letterhead report: plant logo, name, address, phone, coloured title band, summary boxes, zebra table with totals, signature lines, page numbers and a PokitBio footer (landscape automatically for wide reports). Save Excel downloads CSV. Upload the plant logo and address in Settings → Company.
- **Sale returns** from distributors and home customers (credited to their account; damaged cans tracked).
- **Accounts** — cash book, receipts, expenses, supplier payables. **Reports** — monthly P&L, sales, production, meters vs logged (print to PDF).
- **Roles** — Owner/Admin, Production, Store & Dispatch, Order Desk, Accountant, Rider (home delivery), Distributor portal, PokitBio super admin.

Stack: Node 20 + Express + Postgres (`pg`). No build step. Tables and 30 days of sample data are created automatically on first start.

## Deploy (Render + Neon)
1. Neon → new project (region Singapore) → copy the **connection string**.
2. Upload this folder's contents to a new GitHub repo (paths at the root: `server.js`, `package.json`, `public/…`).
3. Render → **New → Web Service** → pick the repo. Build `npm install`, Start `npm start`.
4. Environment: `DATABASE_URL` = Neon string, `SUPERADMIN_PASSWORD` = your PokitBio password.
5. Logs show `Database ready` → open the URL.

Demo logins: admin/admin123 · production/prod123 · store/store123 · sales/sales123 · accounts/acc123 · distributor/dist123 · rider/rider123 · rider2/rider123 · pokitbio/(SUPERADMIN_PASSWORD).
Settings → Company → **Reset demo data** reloads fresh sample data.

## Connecting real devices
`POST https://YOUR-APP.onrender.com/api/iot/<device key>` with `{"litres": 18.9}` (flow meter) or `{"fills": 1}` (tank camera / level sensor). Keys are in Settings → Meters & cameras. Works with an ESP32 + pulse flow meter, an ultrasonic level sensor, or an IP camera running a fill counter.

## Updating an existing deployment
Upload the new files to the same GitHub repo. On restart the app adds the home-delivery tables and sample home customers + rider logins automatically; existing data is kept.
