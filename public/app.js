// RO Plant Demo — frontend (vanilla JS, no build step)
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rs = n => 'Rs ' + Math.round(Number(n) || 0).toLocaleString('en-PK');
const nf = (n, d = 0) => (Number(n) || 0).toLocaleString('en-PK', { maximumFractionDigits: d });
const dt = d => d ? new Date(String(d).length === 10 ? d + 'T00:00:00' : d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) : '';
const tm = d => d ? new Date(d).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '';
const ago = d => { if (!d) return 'never'; const s = (Date.now() - new Date(d)) / 1000; return s < 90 ? 'just now' : s < 3600 ? Math.round(s / 60) + ' min ago' : s < 86400 ? Math.round(s / 3600) + ' h ago' : Math.round(s / 86400) + ' d ago'; };
const waNum = p => { let d = String(p || '').replace(/\D/g, ''); if (d.startsWith('0')) d = '92' + d.slice(1); return d; };
const wa = (phone, text) => `https://wa.me/${waNum(phone)}?text=${encodeURIComponent(text)}`;
const PB_WA = '923396886174';

let ME = null, timer = null;
async function api(path, opts = {}) {
  const r = await fetch('/api' + path, { method: opts.method || (opts.body ? 'POST' : 'GET'), headers: { 'Content-Type': 'application/json' }, body: opts.body ? JSON.stringify(opts.body) : undefined, credentials: 'same-origin' });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && path !== '/login') { ME = null; renderLogin(); throw new Error('Please log in'); }
  if (!r.ok) throw new Error(j.error || 'Something went wrong');
  return j;
}
function toast(msg, err) { const t = $('#toast'); t.textContent = msg; t.className = 'toast' + (err ? ' err' : ''); clearTimeout(t._h); t._h = setTimeout(() => t.className = 'toast hidden', err ? 5000 : 2600); }
function modal(html) { $('#modal').classList.remove('wide'); $('#modal-body').innerHTML = html; $('#modal').classList.remove('hidden'); const f = $('#modal-body input,#modal-body select'); if (f) setTimeout(() => f.focus(), 50); }
function closeModal() { $('#modal').classList.add('hidden'); }
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });
const formData = f => Object.fromEntries(new FormData(f).entries());
// submit helper: form with data-action -> handler
function bindForm(sel, fn) {
  const f = $(sel); if (!f) return;
  f.addEventListener('submit', async e => {
    e.preventDefault(); const btn = f.querySelector('button[type=submit]'); if (btn) btn.disabled = true;
    try { await fn(formData(f), f); } catch (err) { toast(err.message, true); } finally { if (btn) btn.disabled = false; }
  });
}
const has = p => ME && ME.perms.includes(p);
const prodName = id => ME.products.find(p => p.id === +id)?.name || '';
const opt = (list, sel, label = x => x.name) => list.map(x => `<option value="${x.id}" ${+sel === x.id ? 'selected' : ''}>${esc(label(x))}</option>`).join('');

// ---------- login ----------
function renderLogin() {
  clearInterval(timer);
  const demo = [['admin', 'admin123', 'Owner / Admin'], ['production', 'prod123', 'Production'], ['store', 'store123', 'Store & Dispatch'], ['sales', 'sales123', 'Order Desk'], ['accounts', 'acc123', 'Accountant'], ['distributor', 'dist123', 'Distributor app'], ['rider', 'rider123', 'Rider (home delivery)']];
  $('#app').innerHTML = `<div class="login"><div class="card">
    <div class="brand" style="color:var(--ink);padding:0 0 14px"><div class="drop">💧</div><div><b>RO Plant Demo</b><small style="color:var(--mut)">RO plant • production → stock → distributors → accounts</small></div></div>
    <form id="lf"><label class="f"><span>Username</span><input name="username" autocomplete="username" required></label>
    <label class="f"><span>Password</span><input name="password" type="password" autocomplete="current-password" required></label>
    <button class="btn p" type="submit" style="width:100%;justify-content:center">Log in</button></form>
    <div class="small mut" style="margin-top:16px">Demo logins (tap to try each role):</div>
    <div class="demo-logins">${demo.map(d => `<button class="btn" data-u="${d[0]}" data-p="${d[1]}"><b>${d[2]}</b><br><span class="mut">${d[0]} / ${d[1]}</span></button>`).join('')}</div>
    <div style="margin-top:18px;padding-top:14px;border-top:1px solid var(--line);text-align:center" class="small mut">Powered by <b style="color:#004AAD">Pokit</b><b style="color:#FF7878">Bio</b> · WhatsApp <a href="https://wa.me/${PB_WA}" target="_blank">+92 339 6886174</a></div>
  </div></div>`;
  const go = async (username, password) => { try { await api('/login', { body: { username, password } }); await boot(); } catch (e) { toast(e.message, true); } };
  bindForm('#lf', d => go(d.username, d.password));
  document.querySelectorAll('.demo-logins button').forEach(b => b.onclick = () => go(b.dataset.u, b.dataset.p));
}

// ---------- shell ----------
const NAV = [
  ['dashboard', '📊', 'Dashboard', () => !has('portal') && !has('route')],
  ['route', '🛵', 'My Route', () => has('route')],
  ['monitor', '📡', 'Production Monitor', () => has('sensors') || has('production') || has('production.view')],
  ['production', '🏭', 'Production', () => has('production') || has('production.view')],
  ['inventory', '📦', 'Inventory', () => has('inventory.view') || has('inventory')],
  ['orders', '🧾', 'Orders & Dispatch', () => (has('orders.view') || has('orders') || has('dispatch')) && !has('portal')],
  ['distributors', '🚚', 'Distributors', () => has('distributors')],
  ['home', '🏠', 'Home Delivery', () => has('home')],
  ['accounts', '💰', 'Accounts', () => has('accounts')],
  ['reports', '📈', 'Reports', () => has('reports')],
  ['settings', '⚙️', 'Settings', () => has('admin')],
  ['portal', '👤', 'My Account', () => has('portal')],
  ['neworder', '➕', 'Place Order', () => has('portal')],
  ['myorders', '🧾', 'My Orders', () => has('portal')],
];
const ROLE_NAME = { superadmin: 'Super admin (PokitBio)', admin: 'Owner / Admin', production: 'Production', store: 'Store & Dispatch', sales: 'Order Desk', accounts: 'Accountant', distributor: 'Distributor', rider: 'Rider (home delivery)' };
function shell() {
  const navs = NAV.filter(n => n[3]());
  $('#app').innerHTML = `<div class="shell"><aside class="side" id="side">
    <div class="brand">${ME.settings.logo ? `<img class="blogo" src="${ME.settings.logo}" alt="">` : '<div class="drop">💧</div>'}<div><b>${esc(ME.settings.company || 'RO Plant Demo')}</b><small>Production · Stock · Distributors</small></div></div>
    <nav class="nav">${navs.map(n => `<a href="#/${n[0]}" data-r="${n[0]}"><span class="ic">${n[1]}</span>${n[2]}</a>`).join('')}
      ${canAI() ? aiMenu() : ''}</nav>
    <div class="who"><b>${esc(ME.user.name)}</b>${ROLE_NAME[ME.user.role] || ME.user.role}<div style="margin-top:8px"><a href="#" id="lo" style="color:#93c5fd">Log out</a></div>
    <div class="pb">Powered by <b style="color:#fff">PokitBio</b><br>WhatsApp +92 339 6886174</div></div></aside>
    <main class="main" id="main"></main></div><div class="backdrop hidden" id="bd" onclick="toggleMenu(false)"></div>`;
  $('#lo').onclick = async e => { e.preventDefault(); await api('/logout', { body: {} }).catch(() => {}); ME = null; renderLogin(); };
}
window.toggleMenu = on => { $('#side')?.classList.toggle('open', on); $('#bd')?.classList.toggle('hidden', !on); };
function page(title, sub, actions = '') {
  return `<div class="top"><div class="row"><button class="btn burger" onclick="toggleMenu(true)">☰</button><div><h1>${title}</h1>${sub ? `<div class="sub">${sub}</div>` : ''}</div></div><div class="row">${actions}</div></div>`;
}
async function route() {
  if (!ME) return;
  clearInterval(timer); window._paint = null;
  const [r, arg] = (location.hash.replace(/^#\//, '') || '').split('/');
  const allowed = NAV.filter(n => n[3]()).map(n => n[0]);
  if (canAI()) allowed.push('ai', 'aisummary', 'aisuggest');
  if (['aisummary', 'aisuggest'].includes(r) && !aiOpen) { aiOpen = true; const sm = $('#aisub'); if (sm) sm.classList.add('open'); const c = $('#aichev'); if (c) c.textContent = '▾'; }
  const name = allowed.includes(r) || (r === 'distributor' && has('distributors')) || (r === 'customer' && (has('home') || has('route'))) ? r : allowed[0];
  document.querySelectorAll('.nav a').forEach(a => a.classList.toggle('on', a.dataset.r === name || (name === 'distributor' && a.dataset.r === 'distributors') || (name === 'customer' && ['home', 'route'].includes(a.dataset.r))));
  toggleMenu(false);
  const main = $('#main'); main.innerHTML = '<div class="mut">Loading…</div>';
  try { await PAGES[name](main, arg); } catch (e) { if (e.message !== 'Please log in') main.innerHTML = `<div class="alert bad">${esc(e.message)}</div>`; }
}
window.addEventListener('hashchange', route);

// ---------- charts ----------
function barChart(data, series, h = 170) {
  const W = 640, pad = 34, max = Math.max(1, ...data.flatMap(d => series.map(s => d[s.k] || 0)));
  const bw = (W - pad) / data.length, n = series.length, w = Math.max(3, bw / n - 3);
  let g = '';
  for (let i = 0; i <= 4; i++) { const y = 10 + (h - 30) * i / 4; g += `<line x1="${pad}" x2="${W}" y1="${y}" y2="${y}" stroke="#eef2f7"/><text x="${pad - 4}" y="${y + 4}" font-size="10" text-anchor="end" fill="#94a3b8">${nf(max * (1 - i / 4) / (max > 9999 ? 1000 : 1))}${max > 9999 ? 'k' : ''}</text>`; }
  data.forEach((d, i) => {
    series.forEach((s, j) => { const v = d[s.k] || 0, bh = (h - 30) * v / max; g += `<rect x="${pad + i * bw + j * (w + 2) + 2}" y="${h - 20 - bh}" width="${w}" height="${bh}" rx="2" fill="${s.c}"><title>${dt(d.day)} ${s.n}: ${nf(v)}</title></rect>`; });
    if (data.length <= 16 && (i % 2 === 0 || data.length < 9)) g += `<text x="${pad + i * bw + bw / 2}" y="${h - 6}" font-size="10" text-anchor="middle" fill="#94a3b8">${dt(d.day)}</text>`;
  });
  return `<svg class="chart" viewBox="0 0 ${W} ${h}">${g}</svg><div class="legend">${series.map(s => `<span><i style="background:${s.c}"></i>${s.n}</span>`).join('')}</div>`;
}

// ---------- pages ----------
const PAGES = {};

PAGES.dashboard = async m => {
  const d = await api('/dashboard');
  const alerts = [];
  d.products.filter(p => p.stock <= p.low).forEach(p => alerts.push(`<b>${esc(p.name)}</b> stock is low: ${nf(p.stock)} ${esc(p.unit)} left`));
  d.lowMaterials.forEach(x => alerts.push(`Raw material <b>${esc(x.name)}</b> below reorder level (${nf(x.stock, 1)} ${esc(x.unit)})`));
  d.sensors.filter(s => s.kind === 'flow' && s.variance !== null && Math.abs(s.variance) > 6).forEach(s => alerts.push(s.variance > 0
    ? `<b>${esc(s.name)}</b> metered ${nf(s.variance, 1)}% more water than logged batches — unlogged production or leakage?`
    : `<b>${esc(s.name)}</b> metered ${nf(-s.variance, 1)}% less water than logged batches — check batch entries or the meter`));
  const ord = d.orders;
  m.innerHTML = page('Dashboard', 'Today · ' + dt(d.today) + ' — from the filling line to the distributor’s shop',
    `<a class="btn" href="#/monitor">📡 Live meters</a>${has('orders') ? '<a class="btn p" href="#/orders/new">+ New order</a>' : ''}`) +
    (alerts.length ? `<div class="alert">${alerts.map(a => '⚠️ ' + a).join('<br>')}</div>` : '') +
    `<div id="stats24"><div class="card mut">Loading 24 live stats…</div></div>
    <div class="dash-h">Plant & analytics</div>
    <div class="grid g2" style="margin-top:14px">
      <div class="card"><h3>Stock & today’s movement <a class="small" href="#/inventory">Inventory →</a></h3><div class="tw"><table>
        <tr><th>Product</th><th class="n">Produced</th><th class="n">To distributors</th><th class="n">Home delivery</th><th class="n">In stock</th></tr>
        ${d.products.map(p => `<tr><td>${esc(p.name)}<div class="small mut">${esc(p.unit)}</div></td><td class="n">${nf(p.produced)}</td><td class="n">${nf(p.dispatched)}</td><td class="n">${nf(p.home)}</td><td class="n b ${p.stock <= p.low ? 'red' : ''}">${nf(p.stock)}</td></tr>`).join('')}
      </table></div></div>
      <div class="card"><h3>Meters vs logged production (today) <a class="small" href="#/monitor">Details →</a></h3>
        ${d.sensors.map(s => `<div style="margin-bottom:10px"><div class="row" style="justify-content:space-between"><span>${esc(s.name)}</span><span class="small ${s.variance !== null && Math.abs(s.variance) > 6 ? 'red b' : 'mut'}">${s.line === 'tank' ? nf(s.fills) + ' tank fills' : nf(s.litres) + ' L metered'}${s.variance !== null && s.kind === 'flow' ? ' · ' + (s.variance >= 0 ? '+' : '') + nf(s.variance, 1) + '%' : ''}</span></div>
        <div class="bar"><i style="width:${s.line === 'tank' ? Math.min(100, s.fills * 12) : Math.min(100, s.logged_litres ? s.litres / s.logged_litres * 80 : 0)}%;background:${s.variance !== null && Math.abs(s.variance) > 6 ? '#dc2626' : s.line === 'tank' ? '#38bdf8' : '#0b5cab'}"></i></div></div>`).join('')}
        <div class="small mut">Bar = metered water vs litres in logged batches. Over 6% gap is flagged.</div></div>
    </div>
    <div class="grid g2" style="margin-top:14px">
      <div class="card"><h3>Production (litres) — last 14 days</h3>${barChart(d.chart, [{ k: 'logged', n: 'Logged batches', c: '#0b5cab' }, { k: 'metered', n: 'Flow meters', c: '#7dd3fc' }])}</div>
      <div class="card"><h3>Sales (Rs) — last 14 days</h3>${barChart(d.chart, [{ k: 'sales', n: 'Distributors', c: '#16a34a' }, { k: 'home', n: 'Home delivery', c: '#86efac' }])}</div>
    </div>
    <div class="grid g2" style="margin-top:14px">
      <div class="card"><h3>Highest balances <a class="small" href="#/distributors">All distributors →</a></h3><table>
        ${d.top.map(t => `<tr class="click" onclick="location.hash='#/distributor/${t.id}'"><td>${esc(t.name)}<div class="small mut">${esc(t.area)}</div></td><td class="n b">${rs(t.bal)}${t.credit_limit && t.bal > t.credit_limit ? '<div class="pill bad">over limit</div>' : ''}</td></tr>`).join('')}</table></div>
      <div class="card"><h3>Home delivery today <a class="small" href="#/home">Routes →</a></h3>
        <div class="grid g3 small"><div><div class="mut">Customers served</div><b style="font-size:18px">${d.home.servedToday} / ${d.home.customers}</b></div><div><div class="mut">Bottles delivered</div><b style="font-size:18px">${nf(d.home.qtyToday)}</b></div><div><div class="mut">Home customers due</div><b style="font-size:18px" class="red">${rs(d.money.homeDue)}</b></div></div>
        <h3 style="margin-top:16px">How the plant flows</h3>
        <div class="flow"><b>RO treatment</b>→<b>Tank (level sensor counts fills)</b>→<b>Filling lines (flow meters)</b>→<b>Batch logged + QC</b>→<b>Finished stock</b>→<b>Distributor order → Dispatch</b><b>Home route → Rider delivers</b>→<b>Ledger, bills & payment</b></div>
        <p class="small mut" style="margin-top:12px">Raw material (preforms, caps, labels, shrink) is deducted automatically for every batch using each product’s recipe. Dispatch reduces finished stock, adds the bill to the distributor’s ledger, and tracks returnable 19 L cans.</p>
        <div class="grid g3 small" style="margin-top:8px"><div><div class="mut">Expenses today</div><b>${rs(d.money.expToday)}</b></div><div><div class="mut">Expenses month</div><b>${rs(d.money.expMonth)}</b></div><div><div class="mut">On the road</div><b>${ord.dispatched || 0} orders</b></div></div></div>
    </div>`;
  if (!['reports', 'accounts', 'orders.view', 'home'].some(has)) { $('#stats24').remove(); return; }
  try { $('#stats24').innerHTML = await statsSection(); } catch (e) { $('#stats24').innerHTML = `<div class="alert bad">${esc(e.message)}</div>`; }
};

PAGES.monitor = async (m, arg) => {
  const day = arg || ME.today;
  const load = async () => {
    const d = await api('/sensors?day=' + day);
    const tank = d.summary.find(s => s.line === 'tank');
    const flows = d.summary.filter(s => s.kind === 'flow');
    const metered = flows.reduce((s, x) => s + x.litres, 0), logged = flows.reduce((s, x) => s + x.logged_litres, 0);
    const lastFill = d.recent.find(r => r.fills > 0);
    const level = tank ? Math.max(8, Math.min(95, 100 - ((Date.now() - new Date(lastFill?.ts || 0)) / 60000) * 2)) : 0;
    m.innerHTML = page('Production Monitor', `Automatic production estimate from tank level sensor + line flow meters · ${dt(day)}`,
      `<input type="date" value="${day}" style="width:auto" onchange="location.hash='#/monitor/'+this.value">${has('production') || has('sensors') ? '<button class="btn p" id="sim">▶ Simulate meter pulse</button>' : ''}`) +
      `<div class="alert info">📡 Each filling line has a <b>flow meter</b> and the treated-water tank has a <b>level sensor</b> that counts every fill. Devices send readings to the app over Wi-Fi. The app turns litres into an <b>estimated number of cans/cartons</b> and compares it with what staff logged — so unrecorded production or leakage shows up the same day.</div>
      <div class="grid g4">
        <div class="card kpi"><div class="l">Water treated (tank fills)</div><div class="v">${nf(tank?.litres || 0)} L</div><div class="s">${nf(tank?.fills || 0)} fills × ${nf(tank?.capacity_l || 0)} L</div></div>
        <div class="card kpi"><div class="l">Water packed (flow meters)</div><div class="v">${nf(metered)} L</div><div class="s">Logged in batches: ${nf(logged)} L</div></div>
        <div class="card kpi"><div class="l">Meter vs logged</div><div class="v ${logged && Math.abs((metered - logged) / logged * 100) > 6 ? 'red' : 'green'}">${logged ? ((metered - logged) / logged * 100 >= 0 ? '+' : '') + nf((metered - logged) / logged * 100, 1) + '%' : '—'}</div><div class="s">Normal spillage: up to 3–4%</div></div>
        <div class="card kpi"><div class="l">RO / process loss</div><div class="v">${tank?.litres ? nf(Math.max(0, (tank.litres - metered) / tank.litres * 100), 1) + '%' : '—'}</div><div class="s">Treated but not packed</div></div>
      </div>
      <div class="grid g2" style="margin-top:14px">
        ${tank ? `<div class="sensor"><div class="hd"><div><b>${esc(tank.name)}</b><div class="small mut">Level sensor · ${nf(tank.capacity_l)} L tank</div></div><span class="live ${Date.now() - new Date(tank.last) > 3 * 3600e3 ? 'off' : ''}">${Date.now() - new Date(tank.last) > 3 * 3600e3 ? 'idle' : 'LIVE'}</span></div>
          <div class="row" style="margin-top:12px;gap:18px"><div class="tank"><i style="height:${level}%"></i></div><div><div class="big">${nf(tank.fills)}</div><div class="mut small">fills today · last ${lastFill ? tm(lastFill.ts) : '—'}</div><div class="small" style="margin-top:6px">${nf(tank.litres)} L treated water</div></div></div></div>` : ''}
        ${flows.map(s => `<div class="sensor"><div class="hd"><div><b>${esc(s.name)}</b><div class="small mut">Flow meter · last reading ${ago(s.last)}</div></div><span class="live ${Date.now() - new Date(s.last) > 3 * 3600e3 ? 'off' : ''}">${Date.now() - new Date(s.last) > 3 * 3600e3 ? 'idle' : 'LIVE'}</span></div>
          <div class="row" style="margin-top:10px;justify-content:space-between"><div><div class="big">${nf(s.litres)} L</div><div class="small mut">metered · ${nf(s.readings)} readings</div></div>
          <div style="text-align:right"><div class="small mut">vs logged</div><div class="b ${s.variance !== null && Math.abs(s.variance) > 6 ? 'red' : 'green'}">${s.variance === null ? 'no batch logged' : (s.variance >= 0 ? '+' : '') + nf(s.variance, 1) + '%'}</div></div></div>
          <table style="margin-top:8px"><tr><th>Product</th><th class="n">Estimated (meter)</th><th class="n">Logged</th></tr>
          ${s.estimate.map(e => `<tr><td>${esc(e.product)}</td><td class="n b">${nf(e.units)}</td><td class="n">${nf(e.logged)}</td></tr>`).join('')}</table></div>`).join('')}
      </div>
      <div class="grid g2" style="margin-top:14px">
        <div class="card"><h3>Last 14 days — metered vs logged (litres)</h3>${barChart(d.hist, [{ k: 'tank', n: 'Treated (tank)', c: '#cbd5e1' }, { k: 'metered', n: 'Packed (meters)', c: '#7dd3fc' }, { k: 'logged', n: 'Logged batches', c: '#0b5cab' }])}
          <div class="small" style="margin-top:8px">${d.hist.filter(h => h.variance !== null && Math.abs(h.variance) > 6).map(h => `<span class="pill bad">${dt(h.day)}: +${nf(h.variance, 1)}%</span>`).join(' ') || '<span class="mut">No unusual days.</span>'}</div></div>
        <div class="card"><h3>Live readings feed</h3><div class="tw" style="max-height:330px;overflow:auto"><table><tr><th>Time</th><th>Device</th><th class="n">Reading</th></tr>
          ${d.recent.map(r => `<tr><td>${tm(r.ts)}</td><td>${esc(r.name)}${r.source === 'simulated' ? ' <span class="pill">sim</span>' : ''}</td><td class="n">${r.fills ? r.fills + ' fill' : nf(r.litres, 1) + ' L'}</td></tr>`).join('') || '<tr><td colspan=3 class="mut">No readings yet</td></tr>'}</table></div></div>
      </div>
      ${d.keys.length ? `<div class="card" style="margin-top:14px"><h3>Connect a real meter or level sensor</h3>
        <p class="small mut">Any Wi-Fi device (ESP32 + YF-S201 / industrial pulse flow meter, ultrasonic level sensor, or a float switch on the tank) sends one small message per reading:</p>
        <pre>POST ${location.origin}/api/iot/&lt;device key&gt;
{"litres": 18.9}      ← flow meter
{"fills": 1}          ← tank level sensor</pre>
        <div class="small">Device keys: ${d.keys.map(k => `<code>${esc(k.api_key)}</code>`).join(' ')}</div></div>` : ''}`;
    const sim = $('#sim'); if (sim) sim.onclick = async () => { sim.disabled = true; try { const r = await api('/sensors/simulate', { body: {} }); toast('Received ' + r.out.length + ' readings'); await load(); } catch (e) { toast(e.message, true); } };
  };
  await load();
  if (day === ME.today) timer = setInterval(() => { if (location.hash.startsWith('#/monitor') && $('#modal').classList.contains('hidden')) load().catch(() => {}); }, 15000);
};

PAGES.production = async m => {
  const d = await api('/production');
  m.innerHTML = page('Production', `Batches logged ${dt(d.from)} – ${dt(d.to)}`, has('production') ? '<button class="btn p" id="nb">+ Log batch</button>' : '') +
    `<div class="grid g4">${d.totals.map(t => `<div class="card kpi"><div class="l">${esc(t.name)}</div><div class="v">${nf(t.qty)}</div><div class="s">${esc(t.unit)} · ${nf(t.litres)} L (7 days)</div></div>`).join('')}</div>
    <div class="card" style="margin-top:14px"><h3>Batch register</h3><div class="tw"><table>
    <tr><th>Date</th><th>Batch</th><th>Product</th><th class="n">Qty</th><th class="n">TDS</th><th class="n">pH</th><th>Operator</th></tr>
    ${d.rows.map(r => `<tr><td>${dt(r.day)}</td><td><code>${esc(r.batch_no)}</code></td><td>${esc(r.product)}</td><td class="n b">${nf(r.qty)}</td><td class="n ${r.tds > 60 ? 'red' : ''}">${r.tds ?? ''}</td><td class="n">${r.ph ?? ''}</td><td>${esc(r.operator)}</td></tr>`).join('')}
    </table></div></div>`;
  const nb = $('#nb'); if (nb) nb.onclick = () => {
    modal(`<h2>Log production batch</h2><form id="f">
      <label class="f"><span>Product</span><select name="product_id" required>${opt(ME.products, null, p => p.name + ' — ' + p.unit)}</select></label>
      <div class="fr"><label class="f"><span>Quantity (cans / cartons)</span><input name="qty" type="number" min="1" required></label><label class="f"><span>Date</span><input name="day" type="date" value="${ME.today}"></label></div>
      <div class="fr"><label class="f"><span>TDS (ppm)</span><input name="tds" type="number" placeholder="e.g. 30"></label><label class="f"><span>pH</span><input name="ph" type="number" step="0.1" placeholder="e.g. 7.2"></label></div>
      <label class="f"><span>Operator</span><input name="operator" value="${esc(ME.user.name)}"></label>
      <div class="small mut" id="bomv" style="margin-bottom:10px"></div>
      <div class="row" style="justify-content:flex-end"><button type="button" class="btn" onclick="closeModal()">Cancel</button><button class="btn p" type="submit">Save batch</button></div></form>`);
    bindForm('#f', async x => { const r = await api('/production', { body: x }); closeModal(); toast('Batch ' + r.batch_no + ' saved — stock updated'); route(); });
  };
};

PAGES.inventory = async (m, arg) => {
  const d = await api('/inventory');
  const tab = arg || 'finished';
  const canEdit = has('inventory');
  let body = '';
  if (tab === 'finished') body = `<div class="card"><div class="tw"><table><tr><th>Product</th><th>Unit</th><th class="n">In stock</th><th class="n">Min level</th><th>Recipe (per unit)</th></tr>
    ${d.products.map(p => `<tr><td class="b">${esc(p.name)}${p.returnable ? ' <span class="pill">returnable</span>' : ''}</td><td>${esc(p.unit)}</td><td class="n b ${p.stock <= p.low_stock ? 'red' : ''}">${nf(p.stock)}</td><td class="n">${nf(p.low_stock)}</td><td class="small mut">${p.bom.map(b => `${+b.qty} ${esc(b.unit)} ${esc(b.name)}`).join(', ')}</td></tr>`).join('')}</table></div></div>`;
  if (tab === 'raw') body = `<div class="card"><div class="tw"><table><tr><th>Raw material</th><th class="n">In stock</th><th class="n">Reorder at</th><th class="n">Use / day</th><th class="n">Days left</th><th class="n">Rate</th></tr>
    ${d.materials.map(x => `<tr><td class="b">${esc(x.name)}</td><td class="n b ${x.stock <= x.reorder ? 'red' : ''}">${nf(x.stock, 1)} ${esc(x.unit)}</td><td class="n">${nf(x.reorder)}</td><td class="n">${nf(x.per_day, 1)}</td><td class="n">${x.days_left === null ? '—' : `<span class="pill ${x.days_left < 5 ? 'bad' : x.days_left < 10 ? 'warn' : 'ok'}">${nf(x.days_left, 0)} days</span>`}</td><td class="n">Rs ${nf(x.cost, 2)}</td></tr>`).join('')}</table></div></div>`;
  if (tab === 'moves') body = `<div class="card"><div class="tw"><table><tr><th>Date</th><th>Item</th><th>Reason</th><th>Ref</th><th class="n">Qty</th><th>By</th></tr>
    ${d.moves.map(x => `<tr><td>${dt(x.day)}</td><td>${esc(x.item)}<div class="small mut">${x.item_type}</div></td><td>${esc(x.reason)}</td><td><code>${esc(x.ref)}</code></td><td class="n b ${x.qty < 0 ? 'red' : 'green'}">${x.qty > 0 ? '+' : ''}${nf(x.qty, 2)}</td><td class="small">${esc(x.user_name)}</td></tr>`).join('')}</table></div></div>`;
  if (tab === 'suppliers') {
    const s = await api('/suppliers');
    body = `<div class="grid g3">${s.suppliers.map(x => `<div class="card kpi"><div class="l">${esc(x.name)}</div><div class="v ${x.payable > 0 ? 'red' : ''}">${rs(x.payable)}</div><div class="s">payable · ${esc(x.items || '')}</div></div>`).join('')}</div>
      <div class="card" style="margin-top:14px"><h3>Purchases</h3><div class="tw"><table><tr><th>Date</th><th>Supplier</th><th>Material</th><th class="n">Qty</th><th class="n">Rate</th><th class="n">Amount</th></tr>
      ${s.purchases.map(p => `<tr><td>${dt(p.day)}</td><td>${esc(p.supplier)}</td><td>${esc(p.material)}</td><td class="n">${nf(p.qty)} ${esc(p.unit)}</td><td class="n">${nf(p.rate, 2)}</td><td class="n b">${rs(p.amount)}</td></tr>`).join('')}</table></div></div>`;
    PAGES._suppliers = s.suppliers;
  }
  m.innerHTML = page('Inventory', 'Finished goods, raw material, suppliers and every stock movement',
    canEdit ? '<button class="btn" id="adj">± Adjust stock</button><button class="btn p" id="pur">+ Purchase raw material</button>' : '') +
    `<div class="tabs">${[['finished', 'Finished goods'], ['raw', 'Raw material'], ['suppliers', 'Suppliers & purchases'], ['moves', 'Stock ledger']].map(t => `<a href="#/inventory/${t[0]}" class="${tab === t[0] ? 'on' : ''}">${t[1]}</a>`).join('')}</div>` + body;
  if (!canEdit) return;
  $('#adj').onclick = () => {
    modal(`<h2>Adjust stock</h2><form id="f"><label class="f"><span>Item</span><select name="item">${d.products.map(p => `<option value="product:${p.id}">📦 ${esc(p.name)}</option>`).join('')}${d.materials.map(x => `<option value="material:${x.id}">🧴 ${esc(x.name)}</option>`).join('')}</select></label>
      <div class="fr"><label class="f"><span>Quantity (+ add / − remove)</span><input name="qty" type="number" step="any" required placeholder="-5"></label><label class="f"><span>Reason</span><select name="reason"><option>Damaged / leaking</option><option>Physical count correction</option><option>Sample / free</option><option>Returned by distributor</option></select></label></div>
      <div class="row" style="justify-content:flex-end"><button type="button" class="btn" onclick="closeModal()">Cancel</button><button class="btn p" type="submit">Save</button></div></form>`);
    bindForm('#f', async x => { const [t, id] = x.item.split(':'); await api('/stock/adjust', { body: { item_type: t, item_id: +id, qty: x.qty, reason: x.reason } }); closeModal(); toast('Stock adjusted'); route(); });
  };
  $('#pur').onclick = async () => {
    const s = PAGES._suppliers || (await api('/suppliers')).suppliers;
    modal(`<h2>Purchase raw material</h2><form id="f"><label class="f"><span>Supplier</span><select name="supplier_id" required>${opt(s)}</select></label>
      <label class="f"><span>Material</span><select name="material_id" id="mat" required>${opt(d.materials, null, x => x.name + ' (' + x.unit + ')')}</select></label>
      <div class="fr"><label class="f"><span>Quantity</span><input name="qty" type="number" step="any" required></label><label class="f"><span>Rate (Rs per unit)</span><input name="rate" id="rate" type="number" step="any" value="${d.materials[0]?.cost || ''}"></label></div>
      <label class="f"><span>Date</span><input name="day" type="date" value="${ME.today}"></label>
      <div class="row" style="justify-content:flex-end"><button type="button" class="btn" onclick="closeModal()">Cancel</button><button class="btn p" type="submit">Save purchase</button></div></form>`);
    $('#mat').onchange = e => $('#rate').value = d.materials.find(x => x.id === +e.target.value)?.cost || '';
    bindForm('#f', async x => { await api('/purchases', { body: x }); closeModal(); toast('Purchase saved — stock added'); route(); });
  };
};

const STATUS_FLOW = { pending: 'approved', approved: 'dispatched', dispatched: 'delivered' };
const STATUS_BTN = { approved: 'Approve', dispatched: 'Dispatch', delivered: 'Mark delivered' };
PAGES.orders = async (m, arg) => {
  if (arg === 'new') return newOrder(m);
  const st = arg || 'open';
  const rows = await api('/orders?status=' + (st === 'open' ? 'all' : st));
  const list = st === 'open' ? rows.filter(r => ['pending', 'approved', 'dispatched'].includes(r.status)) : rows;
  const cnt = s => rows.filter(r => r.status === s).length;
  m.innerHTML = page('Orders & Dispatch', 'Order taking → approval → loading & dispatch → delivery with empty-can return', has('orders') ? '<a class="btn p" href="#/orders/new">+ New order</a>' : '') +
    `<div class="tabs">${[['open', 'Open'], ['pending', `Pending (${cnt('pending')})`], ['approved', 'Ready to dispatch'], ['dispatched', 'On the road'], ['delivered', 'Delivered'], ['cancelled', 'Cancelled']].map(t => `<a href="#/orders/${t[0]}" class="${st === t[0] ? 'on' : ''}">${t[1]}</a>`).join('')}</div>
    ${st === 'approved' && list.length ? `<div class="card" style="margin-bottom:14px"><h3>Loading sheet — all orders ready to dispatch</h3>${loadingSheet(list)}</div>` : ''}
    <div class="mlist">${list.map(o => `<div class="mcard"><div class="row" style="justify-content:space-between"><b>${o.no}</b><span class="pill ${o.status}">${o.status}</span></div>
      <div class="b" style="margin-top:4px">${esc(o.distributor)}</div><div class="small mut">${esc(o.area)} · ${dt(o.day)} · ${esc(o.created_by || '')}</div>
      <div class="small" style="margin:6px 0">${o.items.map(i => `${nf(i.qty)} × ${esc(i.name)}`).join('<br>')}${o.vehicle ? `<div class="mut">🚚 ${esc(o.vehicle)} · ${esc(o.driver || '')}</div>` : ''}</div>
      <div class="row" style="justify-content:space-between"><span class="big" style="font-size:18px">${rs(o.total)}</span><div class="row">${actionBtns(o)}</div></div></div>`).join('') || '<div class="card mut">No orders here</div>'}</div>
    <div class="card dtable"><div class="tw"><table><tr><th>Order</th><th>Distributor</th><th>Items</th><th class="n">Amount</th><th>Status</th><th></th></tr>
    ${list.map(o => `<tr><td><b>${o.no}</b><div class="small mut">${dt(o.day)} · ${esc(o.created_by || '')}</div></td><td>${esc(o.distributor)}<div class="small mut">${esc(o.area)}</div></td>
      <td class="small">${o.items.map(i => `${nf(i.qty)} × ${esc(i.name)}`).join('<br>')}${o.vehicle ? `<div class="mut">🚚 ${esc(o.vehicle)} · ${esc(o.driver || '')}</div>` : ''}</td><td class="n b">${rs(o.total)}</td>
      <td><span class="pill ${o.status}">${o.status}</span></td>
      <td class="n"><div class="row" style="justify-content:flex-end">${actionBtns(o)}</div></td></tr>`).join('') || '<tr><td colspan=6 class="mut">No orders here</td></tr>'}
    </table></div></div>`;
  window._orders = rows;
};
function loadingSheet(list) {
  const tot = {}; list.forEach(o => o.items.forEach(i => tot[i.name] = (tot[i.name] || 0) + i.qty));
  return `<div class="row">${Object.entries(tot).map(([k, v]) => `<div class="card kpi" style="padding:10px 14px"><div class="l">${esc(k)}</div><div class="v">${nf(v)}</div></div>`).join('')}</div>`;
}
function actionBtns(o) {
  const nx = STATUS_FLOW[o.status]; let h = '';
  const ok = nx === 'approved' ? has('orders') : (nx === 'dispatched' || nx === 'delivered') ? has('dispatch') : false;
  if (nx && ok) h += `<button class="btn sm ${nx === 'dispatched' ? 'p' : nx === 'delivered' ? 'g' : ''}" onclick="orderStep(${o.id},'${nx}')">${STATUS_BTN[nx]}</button>`;
  if (['pending', 'approved'].includes(o.status) && has('orders')) h += `<button class="btn sm r" onclick="orderStep(${o.id},'cancelled')">Cancel</button>`;
  if (['dispatched', 'delivered'].includes(o.status) && o.phone) h += `<a class="btn sm" target="_blank" href="${wa(o.phone, `Assalam o Alaikum ${o.distributor},\n${ME.settings.company}: order ${o.no} ${o.status === 'delivered' ? 'delivered' : 'dispatched'}.\n${o.items.map(i => `${i.qty} × ${i.name}`).join('\n')}\nAmount: ${rs(o.total)}${o.vehicle ? `\nVehicle: ${o.vehicle} (${o.driver || ''})` : ''}\nShukriya!`)}">WhatsApp</a>`;
  return h;
}
window.orderStep = async (id, to) => {
  const o = window._orders.find(x => x.id === id);
  if (to === 'dispatched') {
    modal(`<h2>Dispatch ${o.no}</h2><p class="mut">${esc(o.distributor)} — ${o.items.map(i => `${i.qty} × ${esc(i.name)}`).join(', ')}</p><form id="f">
      <div class="fr"><label class="f"><span>Vehicle</span><input name="vehicle" list="veh" placeholder="LES-4521 (Shehzore)"><datalist id="veh"><option>LES-4521 (Shehzore)</option><option>FDA-7788 (Mazda)</option><option>FSD-1290 (Loader)</option></datalist></label>
      <label class="f"><span>Driver</span><input name="driver" placeholder="Riaz"></label></div>
      <div class="alert info">Dispatch will reduce finished stock, add ${rs(o.total)} to the distributor’s ledger and record the 19 L cans given.</div>
      <div class="row" style="justify-content:flex-end"><button type="button" class="btn" onclick="closeModal()">Cancel</button><button class="btn p" type="submit">Confirm dispatch</button></div></form>`);
    return bindForm('#f', async x => { await api(`/orders/${id}/status`, { body: { status: to, ...x } }); closeModal(); toast(o.no + ' dispatched'); route(); });
  }
  if (to === 'delivered') {
    const ret = o.items.filter(i => ME.products.find(p => p.id === i.product_id)?.returnable);
    modal(`<h2>Delivered ${o.no}</h2><form id="f">
      ${ret.map(i => `<label class="f"><span>Empty ${esc(i.name)} returned (given ${i.qty})</span><input name="ret_${i.product_id}" type="number" min="0" value="${i.qty}"></label>`).join('')}
      <label class="f"><span>Cash collected by driver (optional)</span><input name="cash" type="number" min="0" placeholder="0"></label>
      <div class="row" style="justify-content:flex-end"><button type="button" class="btn" onclick="closeModal()">Cancel</button><button class="btn g" type="submit">Mark delivered</button></div></form>`);
    return bindForm('#f', async x => {
      const returned = {}; Object.keys(x).filter(k => k.startsWith('ret_')).forEach(k => returned[k.slice(4)] = x[k]);
      await api(`/orders/${id}/status`, { body: { status: to, returned, cash: x.cash } }); closeModal(); toast(o.no + ' delivered'); route();
    });
  }
  if (to === 'cancelled' && !confirm('Cancel ' + o.no + '?')) return;
  try { await api(`/orders/${id}/status`, { body: { status: to } }); toast(o.no + ' → ' + to); route(); } catch (e) { toast(e.message, true); }
};
async function newOrder(m, portal) {
  const dists = portal ? [] : ME.distributors;
  let rates = {};
  m.innerHTML = page(portal ? 'Place Order' : 'New order', portal ? 'Your order goes straight to the plant’s order desk' : 'Phone / WhatsApp / walk-in order from a distributor') +
    `<div class="card" style="max-width:640px"><form id="f">
    ${portal ? '' : `<label class="f"><span>Distributor</span><select name="distributor_id" id="dist" required><option value="">Choose…</option>${opt(dists, null, d => d.name + ' — ' + (d.area || ''))}</select></label><div id="dinfo" class="small mut" style="margin:-4px 0 10px"></div>`}
    <div class="items" id="items"></div><button type="button" class="btn sm" id="add">+ Add product</button>
    <label class="f" style="margin-top:12px"><span>Notes</span><input name="notes" placeholder="e.g. deliver before 11 am"></label>
    <div class="row" style="justify-content:space-between;margin-top:8px"><div class="big" id="tot">Rs 0</div><button class="btn p" type="submit">${portal ? 'Send order' : 'Save order'}</button></div></form></div>`;
  const price = pid => rates[pid] ?? ME.products.find(p => p.id === +pid)?.price ?? 0;
  const addRow = (pid = '', qty = '') => {
    const div = document.createElement('div'); div.className = 'it';
    div.innerHTML = `<select class="pid">${ME.products.map(p => `<option value="${p.id}" ${+pid === p.id ? 'selected' : ''}>${esc(p.name)} (${esc(p.unit)})</option>`).join('')}</select><input class="qty" type="number" min="1" placeholder="Qty" value="${qty}"><button type="button" class="btn sm r">✕</button>`;
    div.querySelector('button').onclick = () => { div.remove(); calc(); };
    div.querySelectorAll('select,input').forEach(e => e.oninput = calc);
    $('#items').appendChild(div);
  };
  const calc = () => { let t = 0; document.querySelectorAll('#items .it').forEach(r => t += price(r.querySelector('.pid').value) * (+r.querySelector('.qty').value || 0)); $('#tot').textContent = rs(t); };
  addRow(ME.products[0]?.id); $('#add').onclick = () => addRow(ME.products[ME.products.length > 1 ? 1 : 0]?.id);
  if (!portal) $('#dist').onchange = async e => {
    rates = {}; if (!e.target.value) return;
    const d = await api('/distributors/' + e.target.value); d.rates.forEach(r => { if (r.price) rates[r.product_id] = r.price; });
    $('#dinfo').innerHTML = `Balance <b class="${d.credit_limit && d.balance > d.credit_limit ? 'red' : ''}">${rs(d.balance)}</b> · limit ${rs(d.credit_limit)} · ${nf(d.empties_held)} empty cans held${Object.keys(rates).length ? ' · <span class="pill">special rates</span>' : ''}`; calc();
  };
  bindForm('#f', async x => {
    const items = [...document.querySelectorAll('#items .it')].map(r => ({ product_id: r.querySelector('.pid').value, qty: r.querySelector('.qty').value }));
    const r = await api('/orders', { body: { ...x, items } });
    if (r.warning) toast('⚠️ ' + r.warning, true); else toast('Order ' + r.no + ' saved');
    location.hash = portal ? '#/myorders' : '#/orders/pending';
  });
}

PAGES.distributors = async m => {
  const ds = await api('/distributors');
  m.innerHTML = page('Distributors', `${ds.filter(d => d.active).length} active distributors · total due ${rs(ds.reduce((s, d) => s + d.balance, 0))}`, has('distributors') ? '<button class="btn p" id="nd">+ Add distributor</button>' : '') +
    `<div class="mlist">${ds.map(d => `<div class="mcard" onclick="location.hash='#/distributor/${d.id}'"><div class="row" style="justify-content:space-between;align-items:flex-start"><div><b>${esc(d.name)}</b><div class="small mut">${esc(d.area || '')} · ${esc(d.owner || '')}</div></div>
      <div style="text-align:right"><b class="${d.credit_limit && d.balance > d.credit_limit ? 'red' : ''}">${rs(d.balance)}</b>${d.credit_limit && d.balance > d.credit_limit ? '<div><span class="pill bad">over limit</span></div>' : ''}</div></div>
      <div class="small mut" style="margin-top:6px">${d.orders30} orders (30 d) · ${nf(d.empties)} empty cans · limit ${rs(d.credit_limit)}</div></div>`).join('')}</div>
    <div class="card dtable"><div class="tw"><table><tr><th>Distributor</th><th>Area</th><th class="n">Orders (30 d)</th><th class="n">Empty cans held</th><th class="n">Credit limit</th><th class="n">Balance due</th></tr>
    ${ds.map(d => `<tr class="click" onclick="location.hash='#/distributor/${d.id}'"><td class="b">${esc(d.name)}${d.active ? '' : ' <span class="pill">inactive</span>'}<div class="small mut">${esc(d.owner || '')} · ${esc(d.phone || '')}</div></td><td>${esc(d.area || '')}</td>
      <td class="n">${d.orders30}<div class="small mut">last ${dt(d.last_order)}</div></td><td class="n">${nf(d.empties)}</td><td class="n">${rs(d.credit_limit)}</td>
      <td class="n b ${d.credit_limit && d.balance > d.credit_limit ? 'red' : ''}">${rs(d.balance)}${d.credit_limit && d.balance > d.credit_limit ? '<div><span class="pill bad">over limit</span></div>' : ''}</td></tr>`).join('')}
    </table></div></div>`;
  const nd = $('#nd'); if (nd) nd.onclick = () => distForm();
};
function distForm(d = {}) {
  modal(`<h2>${d.id ? 'Edit' : 'Add'} distributor</h2><form id="f">
    <label class="f"><span>Business name</span><input name="name" value="${esc(d.name || '')}" required></label>
    <div class="fr"><label class="f"><span>Owner</span><input name="owner" value="${esc(d.owner || '')}"></label><label class="f"><span>Phone / WhatsApp</span><input name="phone" value="${esc(d.phone || '')}" placeholder="03xx…"></label></div>
    <div class="fr"><label class="f"><span>Area / route</span><input name="area" value="${esc(d.area || '')}"></label><label class="f"><span>Credit limit (Rs)</span><input name="credit_limit" type="number" value="${d.credit_limit || ''}"></label></div>
    ${d.id ? `<div class="small mut" style="margin-bottom:6px">Special rates (blank = standard rate)</div><div class="fr">${d.rates.map(r => `<label class="f"><span>${esc(r.name)} (std ${r.default_price})</span><input name="rate_${r.product_id}" type="number" value="${r.price ?? ''}"></label>`).join('')}</div>
      <label class="f"><span>Status</span><select name="active"><option value="1">Active</option><option value="0" ${d.active ? '' : 'selected'}>Inactive</option></select></label>`
    : `<label class="f"><span>Opening balance (Rs, optional)</span><input name="opening" type="number"></label>`}
    <div class="row" style="justify-content:flex-end"><button type="button" class="btn" onclick="closeModal()">Cancel</button><button class="btn p" type="submit">Save</button></div></form>`);
  bindForm('#f', async x => {
    if (d.id) { x.rates = d.rates.map(r => ({ product_id: r.product_id, price: x['rate_' + r.product_id] })); x.active = x.active === '1'; await api('/distributors/' + d.id, { method: 'PUT', body: x }); }
    else await api('/distributors', { body: x });
    closeModal(); toast('Saved'); ME.distributors = (await api('/me')).distributors; route();
  });
}
function statementText(d) {
  const last = d.ledger.slice(0, 8).reverse();
  return `Assalam o Alaikum ${d.name},\n${ME.settings.company} — account statement\n\n${last.map(l => `${dt(l.day)} ${l.kind === 'sale' ? 'Bill ' + l.ref : l.kind === 'payment' ? 'Received (' + (l.method || '') + ')' : l.note}: ${l.debit ? rs(l.debit) : '-' + rs(l.credit)}`).join('\n')}\n\nBalance due: ${rs(d.balance)}\nEmpty 19 L cans with you: ${nf(d.empties_held)}\n\nShukriya`;
}
function ledgerTable(d) {
  return `<div class="tw"><table><tr><th>Date</th><th>Detail</th><th class="n">Bill (Dr)</th><th class="n">Paid (Cr)</th><th class="n">Balance</th></tr>
    ${d.ledger.map(l => `<tr><td style="white-space:nowrap">${dt(l.day)}</td><td>${l.kind === 'sale' ? 'Goods — <code>' + esc(l.ref) + '</code>' : l.kind === 'payment' ? 'Payment · ' + esc(l.method || '') : esc(l.note || l.kind)}</td><td class="n">${l.debit ? rs(l.debit) : ''}</td><td class="n green">${l.credit ? rs(l.credit) : ''}</td><td class="n b">${rs(l.balance)}</td></tr>`).join('')}</table></div>`;
}
PAGES.distributor = async (m, id) => {
  const d = await api('/distributors/' + id);
  window._orders = d.orders.map(o => ({ ...o, no: 'SO-' + String(o.id).padStart(4, '0'), items: [], distributor: d.name, phone: d.phone }));
  m.innerHTML = page(esc(d.name), `${esc(d.owner || '')} · ${esc(d.phone || '')} · ${esc(d.area || '')}`,
    `<a class="btn" href="#/distributors">← Back</a>${has('distributors') ? '<button class="btn" id="ed">Edit / rates</button>' : ''}${d.phone ? `<a class="btn" target="_blank" href="${wa(d.phone, statementText(d))}">📲 WhatsApp statement</a>` : ''}${has('orders') || has('accounts') || has('dispatch') ? `<button class="btn" onclick="returnForm('dist',${d.id},'${esc(d.name).replace(/'/g, '')}')">↩ Return</button>` : ''}${has('accounts') ? '<button class="btn p" id="pay">+ Receive payment</button>' : ''}`) +
    `<div class="grid g4"><div class="card kpi"><div class="l">Balance due</div><div class="v ${d.credit_limit && d.balance > d.credit_limit ? 'red' : ''}">${rs(d.balance)}</div><div class="s">Limit ${rs(d.credit_limit)}</div></div>
    <div class="card kpi"><div class="l">Empty 19 L cans held</div><div class="v">${nf(d.empties_held)}</div><div class="s">${has('dispatch') || has('distributors') ? '<a href="#" id="ret">Record return</a>' : ''}</div></div>
    <div class="card kpi"><div class="l">Recent orders</div><div class="v">${d.orders.length}</div><div class="s">${rs(d.orders.filter(o => ['dispatched', 'delivered'].includes(o.status)).reduce((s, o) => s + o.total, 0))} dispatched</div></div>
    <div class="card kpi"><div class="l">Rates</div><div class="v small" style="font-size:13px;font-weight:500">${d.rates.map(r => `${esc(r.name)}: <b>${r.price ?? r.default_price}</b>${r.price ? ' ★' : ''}`).join('<br>')}</div></div></div>
    <div class="grid g2" style="margin-top:14px"><div class="card"><h3>Ledger</h3>${ledgerTable(d)}</div>
    <div class="card"><h3>Recent orders</h3><table>${d.orders.map(o => `<tr><td><b>SO-${String(o.id).padStart(4, '0')}</b><div class="small mut">${dt(o.day)}</div></td><td><span class="pill ${o.status}">${o.status}</span></td><td class="n">${rs(o.total)}</td></tr>`).join('')}</table>
    <h3 style="margin-top:16px">Empty can movement</h3><table>${d.empties.map(e => `<tr><td>${dt(e.day)}</td><td>${esc(e.ref)}</td><td class="n">${e.given ? '+' + e.given + ' given' : ''}</td><td class="n green">${e.returned ? e.returned + ' back' : ''}</td></tr>`).join('')}</table></div></div>`;
  const ed = $('#ed'); if (ed) ed.onclick = () => distForm(d);
  const pay = $('#pay'); if (pay) pay.onclick = () => payForm(d.id);
  const ret = $('#ret'); if (ret) ret.onclick = e => { e.preventDefault();
    modal(`<h2>Empty cans returned</h2><form id="f"><label class="f"><span>Number of empty 19 L cans returned</span><input name="returned" type="number" min="1" required></label><div class="row" style="justify-content:flex-end"><button type="button" class="btn" onclick="closeModal()">Cancel</button><button class="btn p" type="submit">Save</button></div></form>`);
    bindForm('#f', async x => { await api('/empties', { body: { distributor_id: d.id, product_id: ME.products.find(p => p.returnable)?.id, returned: x.returned } }); closeModal(); toast('Saved'); route(); }); };
};
function payForm(distId) {
  modal(`<h2>Receive payment</h2><form id="f">
    <label class="f"><span>Distributor</span><select name="distributor_id" required>${opt(ME.distributors, distId)}</select></label>
    <div class="fr"><label class="f"><span>Amount (Rs)</span><input name="amount" type="number" min="1" required></label><label class="f"><span>Method</span><select name="method"><option>Cash</option><option>Bank transfer</option><option>JazzCash</option><option>Easypaisa</option><option>Cheque</option></select></label></div>
    <div class="fr"><label class="f"><span>Date</span><input name="day" type="date" value="${ME.today}"></label><label class="f"><span>Note</span><input name="note" placeholder="Receipt no. / cheque no."></label></div>
    <div class="row" style="justify-content:flex-end"><button type="button" class="btn" onclick="closeModal()">Cancel</button><button class="btn p" type="submit">Save payment</button></div></form>`);
  bindForm('#f', async x => { await api('/payments', { body: x }); closeModal(); toast('Payment saved'); route(); });
}

PAGES.accounts = async (m, arg) => {
  const [tab, mon] = (arg || 'cash').split(':'); const month = mon || ME.today.slice(0, 7);
  const d = await api('/accounts?month=' + month);
  let body = '';
  if (tab === 'cash') body = `<div class="grid g4"><div class="card kpi"><div class="l">Money in</div><div class="v green">${rs(d.totalIn)}</div></div><div class="card kpi"><div class="l">Money out</div><div class="v red">${rs(d.totalOut)}</div></div>
    <div class="card kpi"><div class="l">Net for month</div><div class="v">${rs(d.totalIn - d.totalOut)}</div></div><div class="card kpi"><div class="l">By method</div><div class="small">${Object.entries(d.byMethod).map(([k, v]) => `${esc(k)}: <b>${rs(v)}</b>`).join('<br>')}</div></div></div>
    <div class="card" style="margin-top:14px"><h3>Cash book</h3><div class="tw"><table><tr><th>Date</th><th>Party / head</th><th>Detail</th><th>Method</th><th class="n">In</th><th class="n">Out</th><th class="n">Running</th></tr>
    ${d.book.map(r => `<tr><td>${dt(r.day)}</td><td>${esc(r.who)}</td><td class="small">${esc(r.what)}</td><td class="small">${esc(r.method || '')}</td><td class="n green">${r.in ? rs(r.in) : ''}</td><td class="n red">${r.out ? rs(r.out) : ''}</td><td class="n b">${rs(r.balance)}</td></tr>`).join('')}</table></div></div>`;
  if (tab === 'expenses') body = `<div class="grid g2"><div class="card"><h3>By category</h3><table>${d.cats.map(c => `<tr><td>${esc(c.category)}</td><td class="n b">${rs(c.v)}</td></tr>`).join('')}</table></div>
    <div class="card"><h3>Expense entries</h3><div class="tw" style="max-height:420px;overflow:auto"><table>${d.expenses.map(e => `<tr><td>${dt(e.day)}</td><td>${esc(e.who)}<div class="small mut">${esc(e.what || '')}</div></td><td class="n b">${rs(e.amount)}</td></tr>`).join('')}</table></div></div></div>`;
  if (tab === 'payments') body = `<div class="card"><h3>Recent payments from distributors</h3><div class="tw"><table><tr><th>Date</th><th>Distributor</th><th>Method</th><th>Note</th><th class="n">Amount</th></tr>
    ${d.payments.map(p => `<tr><td>${dt(p.day)}</td><td>${esc(p.distributor)}</td><td>${esc(p.method || '')}</td><td class="small">${esc(p.note || '')}</td><td class="n b green">${rs(p.credit)}</td></tr>`).join('')}</table></div></div>`;
  if (tab === 'suppliers') {
    const s = await api('/suppliers');
    body = `<div class="card"><h3>Supplier payables</h3><table><tr><th>Supplier</th><th class="n">Purchased</th><th class="n">Paid</th><th class="n">Payable</th><th></th></tr>
      ${s.suppliers.map(x => `<tr><td class="b">${esc(x.name)}<div class="small mut">${esc(x.items || '')}</div></td><td class="n">${rs(x.purchased)}</td><td class="n">${rs(x.paid)}</td><td class="n b red">${rs(x.payable)}</td><td class="n"><button class="btn sm" onclick="supPay(${x.id})">Pay</button></td></tr>`).join('')}</table></div>
      <div class="card" style="margin-top:14px"><h3>Payments to suppliers</h3><table>${s.payments.map(p => `<tr><td>${dt(p.day)}</td><td>${esc(p.supplier)}</td><td>${esc(p.method || '')}</td><td class="n b">${rs(p.amount)}</td></tr>`).join('')}</table></div>`;
    window._sup = s.suppliers;
  }
  m.innerHTML = page('Accounts', 'Cash book, distributor payments, expenses and supplier payables',
    `<input type="month" value="${month}" style="width:auto" onchange="location.hash='#/accounts/${tab}:'+this.value"><button class="btn" id="exp">+ Expense</button><button class="btn p" id="pay">+ Receive payment</button>`) +
    `<div class="tabs">${[['cash', 'Cash book'], ['payments', 'Receipts'], ['expenses', 'Expenses'], ['suppliers', 'Supplier payables']].map(t => `<a href="#/accounts/${t[0]}:${month}" class="${tab === t[0] ? 'on' : ''}">${t[1]}</a>`).join('')}</div>` + body;
  $('#pay').onclick = () => payForm();
  $('#exp').onclick = () => {
    modal(`<h2>Add expense</h2><form id="f"><label class="f"><span>Category</span><input name="category" list="cats" required placeholder="Diesel / generator"><datalist id="cats">${['Electricity (WAPDA/FESCO)', 'Salaries', 'Diesel / generator', 'RO membranes & filters', 'Lab & chemicals', 'Maintenance', 'Vehicle fuel', 'Rent', 'Tea & misc'].map(c => `<option>${c}</option>`).join('')}</datalist></label>
      <div class="fr"><label class="f"><span>Amount (Rs)</span><input name="amount" type="number" min="1" required></label><label class="f"><span>Paid by</span><select name="method"><option>Cash</option><option>Bank transfer</option><option>JazzCash</option><option>Easypaisa</option></select></label></div>
      <div class="fr"><label class="f"><span>Date</span><input name="day" type="date" value="${ME.today}"></label><label class="f"><span>Note</span><input name="note"></label></div>
      <div class="row" style="justify-content:flex-end"><button type="button" class="btn" onclick="closeModal()">Cancel</button><button class="btn p" type="submit">Save</button></div></form>`);
    bindForm('#f', async x => { await api('/expenses', { body: x }); closeModal(); toast('Expense saved'); route(); });
  };
};
window.supPay = id => {
  const s = window._sup.find(x => x.id === id);
  modal(`<h2>Pay ${esc(s.name)}</h2><p class="mut">Payable: ${rs(s.payable)}</p><form id="f"><div class="fr"><label class="f"><span>Amount</span><input name="amount" type="number" min="1" required value="${Math.max(0, s.payable)}"></label><label class="f"><span>Method</span><select name="method"><option>Bank transfer</option><option>Cash</option><option>Cheque</option></select></label></div>
    <div class="row" style="justify-content:flex-end"><button type="button" class="btn" onclick="closeModal()">Cancel</button><button class="btn p" type="submit">Save</button></div></form>`);
  bindForm('#f', async x => { await api('/supplier-payments', { body: { ...x, supplier_id: id } }); closeModal(); toast('Saved'); route(); });
};

PAGES._pl = async (m, arg) => {
  const prevMonth = () => { const d = new Date(ME.today.slice(0, 8) + '01T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() - 1); return d.toISOString().slice(0, 7); };
  const month = arg || (+ME.today.slice(8) <= 10 ? prevMonth() : ME.today.slice(0, 7));
  const d = await api('/reports?month=' + month);
  const mName = new Date(month + '-01T00:00:00').toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
  const flows = d.sensors.filter(s => s.kind === 'flow');
  m.innerHTML = page('Monthly report — ' + mName, esc(ME.settings.company) + ' · ' + esc(ME.settings.city || ''), `<input type="month" value="${month}" style="width:auto" onchange="location.hash='#/reports/pl:'+this.value"><a class="btn" href="#/reports">← All reports</a><button class="btn p" onclick="print()">🖨 Print / PDF</button>`) +
    `<div class="grid g4"><div class="card kpi"><div class="l">Sales</div><div class="v">${rs(d.pl.sales)}</div><div class="s">Received ${rs(d.received)}</div></div>
    <div class="card kpi"><div class="l">Cost of goods (est.)</div><div class="v">${rs(d.pl.cogs)}</div><div class="s">Material purchases ${rs(d.purchases)}</div></div>
    <div class="card kpi"><div class="l">Expenses</div><div class="v">${rs(d.pl.expenses)}</div></div>
    <div class="card kpi"><div class="l">Net profit (est.)</div><div class="v ${d.pl.net < 0 ? 'red' : 'green'}">${rs(d.pl.net)}</div><div class="s">Gross ${rs(d.pl.gross)}</div></div></div>
    <div class="grid g2" style="margin-top:14px">
      <div class="card"><h3>Sales by product (all channels)</h3><table><tr><th>Product</th><th class="n">Qty</th><th class="n">Amount</th></tr>${d.byProduct.map(r => `<tr><td>${esc(r.name)}${r.home_qty ? `<div class="small mut">incl. ${nf(r.home_qty)} home</div>` : ''}</td><td class="n">${nf(r.qty)}</td><td class="n b">${rs(r.amount)}</td></tr>`).join('')}</table></div>
      <div class="card"><h3>Production</h3><table><tr><th>Product</th><th class="n">Batches</th><th class="n">Qty</th><th class="n">Litres</th></tr>${d.prod.map(r => `<tr><td>${esc(r.name)}</td><td class="n">${r.batches}</td><td class="n b">${nf(r.qty)}</td><td class="n">${nf(r.litres)}</td></tr>`).join('')}</table></div>
      <div class="card"><h3>Sales channels</h3><table><tr><td>Distributors</td><td class="n b">${rs(d.channels.distributors)}</td></tr><tr><td>Home delivery</td><td class="n b">${rs(d.channels.home)}</td></tr></table>
        <h3 style="margin-top:16px">Home delivery by rider</h3><table><tr><th>Rider</th><th class="n">Customers</th><th class="n">Bottles</th><th class="n">Amount</th></tr>${d.homeR.map(r => `<tr><td>${esc(r.rider || '—')}</td><td class="n">${r.customers}</td><td class="n">${nf(r.qty)}</td><td class="n b">${rs(r.amount)}</td></tr>`).join('')}</table></div>
      <div class="card"><h3>Sales by distributor</h3><table><tr><th>Distributor</th><th class="n">Orders</th><th class="n">Amount</th></tr>${d.byDist.map(r => `<tr><td>${esc(r.name)}<div class="small mut">${esc(r.area || '')}</div></td><td class="n">${r.orders}</td><td class="n b">${rs(r.amount)}</td></tr>`).join('')}</table></div>
      <div class="card"><h3>Expenses</h3><table>${d.exp.map(r => `<tr><td>${esc(r.category)}</td><td class="n b">${rs(r.v)}</td></tr>`).join('')}</table>
      <h3 style="margin-top:16px">Meters vs logged production</h3><table><tr><th>Line</th><th class="n">Metered L</th><th class="n">Logged L</th><th class="n">Gap</th></tr>${flows.map(s => `<tr><td class="small">${esc(s.name)}</td><td class="n">${nf(s.litres)}</td><td class="n">${nf(s.logged_litres)}</td><td class="n ${s.variance > 6 ? 'red b' : ''}">${s.variance === null ? '—' : nf(s.variance, 1) + '%'}</td></tr>`).join('')}</table></div>
    </div>`;
};

PAGES.settings = async (m, arg) => {
  const tab = arg || 'company';
  const d = await api('/admin');
  let body = '';
  if (tab === 'company') body = `<div class="card" style="max-width:560px"><form id="f"><label class="f"><span>Plant / company name</span><input name="company" value="${esc(ME.settings.company)}"></label>
    <label class="f"><span>Address (shown on reports & bills)</span><input name="address" value="${esc(ME.settings.address || '')}" placeholder="Plot 12, Industrial Estate, Sargodha Road"></label>
    <div class="fr"><label class="f"><span>City</span><input name="city" value="${esc(ME.settings.city || '')}"></label><label class="f"><span>Phone</span><input name="phone" value="${esc(ME.settings.phone || '')}"></label></div>
    <label class="f"><span>Plant logo (printed on every PDF report)</span></label>
    <div class="row" style="margin:-4px 0 14px"><img id="lgprev" src="${ME.settings.logo || '/icon.svg'}" style="width:64px;height:64px;object-fit:contain;border:1px solid var(--line);border-radius:10px;padding:4px;background:#fff">
      <label class="btn">📷 Upload logo<input type="file" accept="image/*" id="lgfile" style="display:none"></label>${ME.settings.logo ? '<button type="button" class="btn r" id="lgdel">Remove</button>' : ''}</div>
    <button class="btn p" type="submit">Save</button></form>
    <hr style="border:none;border-top:1px solid var(--line);margin:18px 0"><div class="small mut">Demo tools</div><button class="btn r" id="reset" style="margin-top:8px">Reset demo data</button><div class="small mut" style="margin-top:6px">Clears everything and reloads fresh sample data for 30 days.</div></div>`;
  if (tab === 'users') body = `<div class="card"><h3>Logins & roles <button class="btn sm p" id="nu">+ Add login</button></h3><table><tr><th>Name</th><th>Username</th><th>Role</th><th>Status</th><th></th></tr>
    ${d.users.map(u => `<tr><td>${esc(u.name)}${u.distributor ? `<div class="small mut">${esc(u.distributor)}</div>` : ''}</td><td><code>${esc(u.username)}</code></td><td>${ROLE_NAME[u.role] || u.role}</td><td>${u.active ? '<span class="pill ok">active</span>' : '<span class="pill">off</span>'}</td>
    <td class="n">${u.role === 'superadmin' ? '' : `<button class="btn sm" onclick="userPw(${u.id})">Password</button> <button class="btn sm" onclick="userToggle(${u.id},${!u.active})">${u.active ? 'Disable' : 'Enable'}</button>`}</td></tr>`).join('')}</table>
    <div class="small mut" style="margin-top:10px"><b>Roles:</b> Production — log batches, meters · Store & Dispatch — stock, purchases, loading, dispatch · Order Desk — orders, distributors · Accountant — payments, expenses, ledgers, reports · Rider — own home-delivery route, deliveries, cash collection · Distributor — places own orders, sees own ledger.</div></div>`;
  if (tab === 'products') body = `<div class="card"><h3>Products <button class="btn sm p" onclick="prodForm()">+ Add product</button></h3><table><tr><th>Name</th><th>Unit</th><th class="n">Litres/unit</th><th class="n">Rate</th><th class="n">Cost</th><th>Line</th><th></th></tr>
    ${d.products.map(p => `<tr><td class="b">${esc(p.name)}${p.returnable ? ' <span class="pill">returnable</span>' : ''}</td><td>${esc(p.unit)}</td><td class="n">${nf(p.litres, 1)}</td><td class="n">${rs(p.price)}</td><td class="n">${rs(p.cost)}</td><td>${esc(p.line || '')}</td><td class="n"><button class="btn sm" onclick="prodForm(${p.id})">Edit</button></td></tr>`).join('')}</table></div>
    <div class="card" style="margin-top:14px"><h3>Raw materials <button class="btn sm p" onclick="matForm()">+ Add material</button></h3><table><tr><th>Name</th><th>Unit</th><th class="n">Reorder at</th><th class="n">Rate</th><th></th></tr>
    ${d.materials.map(x => `<tr><td>${esc(x.name)}</td><td>${esc(x.unit)}</td><td class="n">${nf(x.reorder)}</td><td class="n">${nf(x.cost, 2)}</td><td class="n"><button class="btn sm" onclick="matForm(${x.id})">Edit</button></td></tr>`).join('')}</table></div>`;
  if (tab === 'devices') body = `<div class="card"><h3>Meters & sensors <button class="btn sm p" id="ndv">+ Add device</button></h3><table><tr><th>Device</th><th>Type</th><th>Line</th><th>Key</th><th>Last seen</th></tr>
    ${d.devices.map(x => `<tr><td class="b">${esc(x.name)}</td><td>${x.kind === 'flow' ? 'Flow meter' : x.kind === 'level' ? 'Tank level sensor' : 'Level sensor'}${x.capacity_l > 0 ? ` · ${nf(x.capacity_l)} L` : ''}</td><td>${esc(x.line)}</td><td><code>${esc(x.api_key)}</code></td><td>${ago(x.last_seen)}</td></tr>`).join('')}</table>
    <p class="small mut">Line must match the product’s line (e.g. <code>can19</code>, <code>bottle</code>) so the app can convert litres into units. Use <code>tank</code> for the treated-water tank.</p></div>`;
  m.innerHTML = page('Settings', 'Company, logins, products, recipes and devices') +
    `<div class="tabs">${[['company', 'Company'], ['users', 'Logins & roles'], ['products', 'Products & recipes'], ['devices', 'Meters & sensors']].map(t => `<a href="#/settings/${t[0]}" class="${tab === t[0] ? 'on' : ''}">${t[1]}</a>`).join('')}</div>` + body;
  window._adm = d;
  if (tab === 'company') {
    bindForm('#f', async x => { delete x.lgfile; await api('/settings', { method: 'PUT', body: x }); ME.settings = { ...ME.settings, ...x }; toast('Saved'); shell(); route(); });
    $('#lgfile').onchange = e => { const f = e.target.files[0]; if (!f) return; const rd = new FileReader();
      rd.onload = () => { const im = new Image(); im.onload = async () => { const k = Math.min(1, 360 / Math.max(im.width, im.height)), cv = document.createElement('canvas'); cv.width = Math.round(im.width * k); cv.height = Math.round(im.height * k); cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
        const data = cv.toDataURL('image/png'); try { await api('/settings', { method: 'PUT', body: { logo: data } }); ME.settings.logo = data; toast('Logo saved'); shell(); route(); } catch (err) { toast(err.message, true); } }; im.src = rd.result; }; rd.readAsDataURL(f); };
    const del = $('#lgdel'); if (del) del.onclick = async () => { await api('/settings', { method: 'PUT', body: { logo: '' } }); ME.settings.logo = ''; toast('Logo removed'); shell(); route(); };
    $('#reset').onclick = async () => { if (!confirm('Reset ALL data to fresh demo data?')) return; toast('Resetting… (takes a few seconds)'); try { await api('/demo/reset', { body: {} }); location.reload(); } catch (e) { toast(e.message, true); } };
  }
  if (tab === 'users') $('#nu').onclick = () => {
    modal(`<h2>Add login</h2><form id="f"><label class="f"><span>Name</span><input name="name" required></label><div class="fr"><label class="f"><span>Username</span><input name="username" required></label><label class="f"><span>Password</span><input name="password" required></label></div>
      <label class="f"><span>Role</span><select name="role" id="role">${['admin', 'production', 'store', 'sales', 'accounts', 'rider', 'distributor'].map(r => `<option value="${r}">${ROLE_NAME[r]}</option>`).join('')}</select></label>
      <label class="f" id="dsel" style="display:none"><span>Distributor</span><select name="distributor_id">${opt(ME.distributors)}</select></label>
      <div class="row" style="justify-content:flex-end"><button type="button" class="btn" onclick="closeModal()">Cancel</button><button class="btn p" type="submit">Create</button></div></form>`);
    $('#role').onchange = e => $('#dsel').style.display = e.target.value === 'distributor' ? '' : 'none';
    bindForm('#f', async x => { await api('/users', { body: x }); closeModal(); toast('Login created'); route(); });
  };
  if (tab === 'devices') $('#ndv').onclick = () => {
    modal(`<h2>Add meter / sensor</h2><form id="f"><label class="f"><span>Name</span><input name="name" required placeholder="Bottle line 2 — flow meter"></label>
      <div class="fr"><label class="f"><span>Type</span><select name="kind"><option value="flow">Flow meter</option><option value="level">Tank level sounter</option><option value="level">Level sensor</option></select></label><label class="f"><span>Line</span><input name="line" value="bottle"></label></div>
      <label class="f"><span>Tank capacity (litres, for tank level sensor)</span><input name="capacity_l" type="number"></label>
      <div class="row" style="justify-content:flex-end"><button type="button" class="btn" onclick="closeModal()">Cancel</button><button class="btn p" type="submit">Add</button></div></form>`);
    bindForm('#f', async x => { const r = await api('/devices', { body: x }); closeModal(); toast('Device key: ' + r.api_key); route(); });
  };
};
window.userPw = id => { const pw = prompt('New password'); if (pw) api('/users/' + id, { method: 'PUT', body: { password: pw } }).then(() => toast('Password changed')).catch(e => toast(e.message, true)); };
window.userToggle = (id, active) => api('/users/' + id, { method: 'PUT', body: { active } }).then(route).catch(e => toast(e.message, true));
window.prodForm = id => {
  const d = window._adm, p = d.products.find(x => x.id === id) || { unit: 'pcs', pack_size: 1 };
  const bom = d.bom.filter(b => b.product_id === id);
  modal(`<h2>${id ? 'Edit' : 'Add'} product</h2><form id="f"><label class="f"><span>Name</span><input name="name" value="${esc(p.name || '')}" required></label>
    <div class="fr"><label class="f"><span>Sell unit</span><input name="unit" value="${esc(p.unit)}"></label><label class="f"><span>Bottles per unit</span><input name="pack_size" type="number" value="${p.pack_size}"></label></div>
    <div class="fr"><label class="f"><span>Water per unit (litres)</span><input name="litres" type="number" step="any" value="${p.litres || ''}"></label><label class="f"><span>Filling line</span><input name="line" value="${esc(p.line || '')}"></label></div>
    <div class="fr"><label class="f"><span>Distributor rate (Rs)</span><input name="price" type="number" value="${p.price || ''}"></label><label class="f"><span>Cost per unit (Rs)</span><input name="cost" type="number" value="${p.cost || ''}"></label></div>
    <div class="fr"><label class="f"><span>Low stock alert at</span><input name="low_stock" type="number" value="${p.low_stock || ''}"></label><label class="f"><span>Returnable container?</span><select name="returnable"><option value="">No</option><option value="1" ${p.returnable ? 'selected' : ''}>Yes (track empties)</option></select></label></div>
    <div class="small mut" style="margin-bottom:6px">Recipe — raw material used per unit</div>
    ${d.materials.map(x => `<div class="row" style="margin-bottom:4px"><span style="flex:1" class="small">${esc(x.name)} (${esc(x.unit)})</span><input style="width:100px" name="bom_${x.id}" type="number" step="any" value="${bom.find(b => b.material_id === x.id)?.qty ?? ''}"></div>`).join('')}
    <div class="row" style="justify-content:flex-end;margin-top:10px"><button type="button" class="btn" onclick="closeModal()">Cancel</button><button class="btn p" type="submit">Save</button></div></form>`);
  bindForm('#f', async x => {
    const b = d.materials.map(mm => ({ material_id: mm.id, qty: x['bom_' + mm.id] })).filter(z => +z.qty > 0);
    await api('/products', { body: { ...x, id, returnable: !!x.returnable, bom: b } }); closeModal(); toast('Saved'); ME = await api('/me'); route();
  });
};
window.matForm = id => {
  const x = window._adm.materials.find(z => z.id === id) || { unit: 'pcs' };
  modal(`<h2>${id ? 'Edit' : 'Add'} raw material</h2><form id="f"><label class="f"><span>Name</span><input name="name" value="${esc(x.name || '')}" required></label>
    <div class="fr"><label class="f"><span>Unit</span><input name="unit" value="${esc(x.unit)}"></label><label class="f"><span>Reorder level</span><input name="reorder" type="number" value="${x.reorder || ''}"></label></div>
    <label class="f"><span>Rate (Rs per unit)</span><input name="cost" type="number" step="any" value="${x.cost || ''}"></label>
    <div class="row" style="justify-content:flex-end"><button type="button" class="btn" onclick="closeModal()">Cancel</button><button class="btn p" type="submit">Save</button></div></form>`);
  bindForm('#f', async v => { await api('/materials', { body: { ...v, id } }); closeModal(); toast('Saved'); route(); });
};

// ---------- distributor portal ----------
PAGES.portal = async m => {
  const d = await api('/portal');
  m.innerHTML = page('Assalam o Alaikum, ' + esc(d.owner || d.name), esc(d.name) + ' · ' + esc(d.area || ''), '<a class="btn p" href="#/neworder">+ Place order</a>') +
    `<div class="grid g3"><div class="card kpi"><div class="l">Balance due</div><div class="v">${rs(d.balance)}</div><div class="s">Credit limit ${rs(d.credit_limit)}</div></div>
    <div class="card kpi"><div class="l">Empty 19 L cans with you</div><div class="v">${nf(d.empties_held)}</div></div>
    <div class="card kpi"><div class="l">Your rates</div><div class="small">${d.rates.map(r => `${esc(r.name)}: <b>${rs(r.price ?? r.default_price)}</b>`).join('<br>')}</div></div></div>
    <div class="card" style="margin-top:14px"><h3>Account statement</h3>${ledgerTable(d)}</div>`;
};
PAGES.neworder = m => newOrder(m, true);
PAGES.myorders = async m => {
  const rows = await api('/orders');
  m.innerHTML = page('My orders', 'Track every order from approval to delivery', '<a class="btn p" href="#/neworder">+ Place order</a>') +
    `<div class="mlist">${rows.map(o => `<div class="mcard"><div class="row" style="justify-content:space-between"><b>${o.no}</b><span class="pill ${o.status}">${o.status}</span></div><div class="small mut">${dt(o.day)}</div>
      <div class="small" style="margin:6px 0">${o.items.map(i => `${i.qty} × ${esc(i.name)}`).join('<br>')}${o.vehicle ? `<div class="mut">🚚 ${esc(o.vehicle)}</div>` : ''}</div>
      <div class="row" style="justify-content:space-between"><b>${rs(o.total)}</b>${o.status === 'pending' ? `<button class="btn sm r" onclick="cancelMine(${o.id})">Cancel</button>` : ''}</div></div>`).join('') || '<div class="card mut">No orders yet</div>'}</div>
    <div class="card dtable"><div class="tw"><table><tr><th>Order</th><th>Items</th><th class="n">Amount</th><th>Status</th><th></th></tr>
    ${rows.map(o => `<tr><td><b>${o.no}</b><div class="small mut">${dt(o.day)}</div></td><td class="small">${o.items.map(i => `${i.qty} × ${esc(i.name)}`).join('<br>')}${o.vehicle ? `<div class="mut">🚚 ${esc(o.vehicle)}</div>` : ''}</td><td class="n b">${rs(o.total)}</td><td><span class="pill ${o.status}">${o.status}</span></td>
    <td class="n">${o.status === 'pending' ? `<button class="btn sm r" onclick="cancelMine(${o.id})">Cancel</button>` : ''}</td></tr>`).join('') || '<tr><td colspan=5 class="mut">No orders yet</td></tr>'}</table></div></div>`;
};
window.cancelMine = async id => { if (!confirm('Cancel this order?')) return; try { await api(`/orders/${id}/status`, { body: { status: 'cancelled' } }); toast('Cancelled'); route(); } catch (e) { toast(e.message, true); } };


// ---------- home delivery ----------
const SCHED = { daily: 'Daily', alt: 'Alternate days', weekly: 'Weekly', oncall: 'On call' };
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const schedText = c => c.schedule === 'weekly' ? 'Weekly · ' + (WD[c.weekday] || '') : SCHED[c.schedule] || c.schedule;
const homeProducts = () => ME.products.filter(p => p.unit === 'can' || p.returnable).length ? ME.products.filter(p => p.unit === 'can' || p.returnable) : ME.products;
// ---------- inline delivery card (everything on the card, like Pak Pure Pani) ----------
window._st = {};
const homeRate = (c, pid) => pid === c.product_id && c.rate ? c.rate : (ME.products.find(p => p.id === pid)?.home_price || ME.products.find(p => p.id === pid)?.price || 0);
const pById = pid => ME.products.find(p => p.id === pid) || {};
function stOf(c) {
  return window._st[c.id] ||= { items: { [c.product_id]: c.qty }, empties: c.returnable ? c.qty : 0, cashMode: 'none', cash: 0, method: 'Cash', next: 'auto', pick: '', open: false };
}
function calc(c) {
  const s = stOf(c);
  const amount = Object.entries(s.items).reduce((t, [pid, q]) => t + q * homeRate(c, +pid), 0);
  const qty = Object.values(s.items).reduce((t, q) => t + q, 0);
  const cash = s.cashMode === 'none' ? 0 : s.cashMode === 'this' ? amount : s.cashMode === 'full' ? Math.max(0, c.balance + amount) : (+s.cash || 0);
  const nextDate = s.next === 'auto' ? '' : s.next === 'pick' ? s.pick : addD(ME.today, +s.next);
  return { amount, qty, cash, after: c.balance + amount - cash, nextDate };
}
const addD = (d, n) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
function msgOf(c) {
  const s = stOf(c), k = calc(c);
  const lines = Object.entries(s.items).filter(([, q]) => q > 0).map(([pid, q]) => `${q} × ${pById(+pid).name}`);
  return `Assalam o Alaikum ${c.name},\n${ME.settings.company}: aaj delivery ho gayi ✅\n${lines.join('\n')}\n${s.empties ? `Khali bottle wapis: ${s.empties}\n` : ''}Aaj ka bill: ${rs(k.amount)}\n${k.cash ? `Wusooli: ${rs(k.cash)}\n` : ''}Is mahine total: ${c.month_qty + k.qty} bottle\nBaqaya raqam: ${rs(k.after)}\n${k.nextDate ? `Agli delivery: ${dt(k.nextDate)}\n` : ''}Shukriya!`;
}
const chip = (on, label, click, cls = '') => `<button type="button" class="chip ${on ? 'on' : ''} ${cls}" onclick="${click}">${label}</button>`;
function custCard(c, rider) {
  const s = stOf(c), k = calc(c), done = c.today_qty > 0, open = !done || s.open;
  const others = homeProducts().filter(p => !(p.id in s.items));
  const hasRet = Object.keys(s.items).some(pid => pById(+pid).returnable);
  const nextLbl = c.next_date ? 'Next: ' + dt(c.next_date) : schedText(c);
  let h = `<div class="mcard cust ${done ? 'done' : ''}" id="cc-${c.id}">
    <div class="row" style="justify-content:space-between;align-items:flex-start;flex-wrap:nowrap">
      <div style="min-width:0"><a class="b cname" href="#/customer/${c.id}">${esc(c.name)}</a>
        <div class="small mut">${esc(c.address || c.area || '')}${!rider && c.rider ? ' · 🛵 ' + esc(c.rider) : ''}</div>
        <div class="small"><span class="pl">This month: ${nf(c.month_qty)}</span> · <span class="mut">${nextLbl}</span>${c.returnable ? ` · <span class="mut">${nf(c.empties_held)} cans out</span>` : ''}</div></div>
      <div style="text-align:right;flex:none"><div class="b ${c.balance > 0 ? 'red' : 'green'}">${c.balance > 0 ? rs(c.balance) : 'Clear'}</div>${c.phone ? `<a class="btn sm" style="margin-top:4px" href="tel:${esc(c.phone)}">📞</a>` : ''}</div></div>`;
  if (done && !s.open) return h + `<div class="row" style="justify-content:space-between;margin-top:10px"><span class="pill ok">✓ ${c.today_qty} delivered today</span><button class="btn sm" onclick="cs(${c.id},'open')">+ Deliver more</button></div></div>`;
  h += `<div class="lines">` + Object.entries(s.items).map(([pid, q]) => `<div class="prow"><div><b>${esc(pById(+pid).name)}</b><div class="small mut">Rs ${nf(homeRate(c, +pid))} each</div></div>
      <div class="stp"><button type="button" onclick="cs(${c.id},'q',${pid},-1)">−</button><span>${q}</span><button type="button" onclick="cs(${c.id},'q',${pid},1)">+</button></div></div>`).join('') +
    others.map(p => `<a class="addp" onclick="cs(${c.id},'add',${p.id})">＋ Add ${esc(p.name)}</a>`).join('') +
    (hasRet ? `<div class="prow"><div><b>Empty bottles back</b></div><div class="stp"><button type="button" onclick="cs(${c.id},'e',-1)">−</button><span>${s.empties}</span><button type="button" onclick="cs(${c.id},'e',1)">+</button></div></div>` : '') + `</div>
    <div class="cashbox"><div class="b small" style="margin-bottom:6px;color:#3f6212">Cash received now</div><div class="chips">
      ${chip(s.cashMode === 'none', 'No cash', `cs(${c.id},'cm','none')`, 'dark')}${chip(s.cashMode === 'this', 'This delivery · ' + rs(k.amount), `cs(${c.id},'cm','this')`, 'dark')}${c.balance > 0 ? chip(s.cashMode === 'full', 'Full balance · ' + rs(c.balance + k.amount), `cs(${c.id},'cm','full')`, 'dark') : ''}</div>
      <input type="number" inputmode="numeric" placeholder="Other amount Rs" value="${s.cashMode === 'other' ? esc(s.cash) : ''}" oninput="cash(${c.id},this.value)">
      ${k.cash ? `<div class="chips" style="margin-top:6px">${['Cash', 'JazzCash', 'Easypaisa'].map(m => chip(s.method === m, m, `cs(${c.id},'m','${m}')`)).join('')}</div>` : ''}</div>
    <div class="b small" style="margin:10px 0 6px">Next delivery</div><div class="chips">
      ${[['1', 'Tomorrow'], ['2', '2 days'], ['3', '3 days'], ['7', '1 week']].map(([v, l]) => chip(s.next === v, l, `cs(${c.id},'n','${v}')`)).join('')}
      <label class="chip ${s.next === 'pick' ? 'on' : ''}" style="position:relative">${s.next === 'pick' && s.pick ? dt(s.pick) : 'Pick date'}<input type="date" min="${ME.today}" value="${s.pick}" onchange="cs(${c.id},'pick',this.value)" style="position:absolute;inset:0;opacity:0"></label>
      ${chip(s.next === 'auto', c.next_date ? 'Not set' : 'Auto · ' + SCHED[c.schedule], `cs(${c.id},'n','auto')`)}</div>
    <div class="billline" id="bl-${c.id}">${billLine(c)}</div>
    ${c.phone ? `<a class="btn g dbig" id="wa-${c.id}" href="${wa(c.phone, msgOf(c))}" target="_blank" rel="noopener" onclick="return quickDeliver(${c.id})">✓ Deliver &amp; WhatsApp</a>`
      : `<button class="btn g dbig" onclick="quickDeliver(${c.id})">✓ Deliver</button>`}
    ${done ? `<button class="btn sm" style="width:100%;justify-content:center;margin-top:6px" onclick="cs(${c.id},'close')">Close</button>` : ''}</div>`;
  return h;
}
function billLine(c) { const k = calc(c); return `Bill ${rs(k.amount)}${k.cash ? ` − cash ${rs(k.cash)}` : ''} → balance <b class="${k.after > 0 ? 'red' : 'green'}">${k.after > 0 ? rs(k.after) : 'all clear'}</b>`; }
function repaintCard(id) { const c = window._custs.find(x => x.id === id), el = document.getElementById('cc-' + id); if (c && el) el.outerHTML = custCard(c, has('route')); }
window.cs = (id, act, a, b) => {
  const c = window._custs.find(x => x.id === id), s = stOf(c);
  if (act === 'q') { s.items[a] = Math.max(0, (s.items[a] || 0) + b); if (pById(a).returnable) s.empties = Math.max(0, s.empties + b); }
  if (act === 'add') { s.items[a] = 1; if (pById(a).returnable) s.empties += 1; }
  if (act === 'e') s.empties = Math.max(0, s.empties + a);
  if (act === 'cm') { s.cashMode = a; s.cash = 0; }
  if (act === 'm') s.method = a;
  if (act === 'n') s.next = a;
  if (act === 'pick') { s.next = 'pick'; s.pick = a; }
  if (act === 'open') s.open = true;
  if (act === 'close') s.open = false;
  repaintCard(id);
};
window.cash = (id, v) => {
  const c = window._custs.find(x => x.id === id), s = stOf(c);
  s.cashMode = v ? 'other' : 'none'; s.cash = v;
  document.getElementById('bl-' + id).innerHTML = billLine(c);
  const a = document.getElementById('wa-' + id); if (a) a.href = wa(c.phone, msgOf(c));
  document.querySelectorAll(`#cc-${id} .cashbox .chips:first-of-type .chip`).forEach(e => e.classList.remove('on'));
};
// one tap: saves the delivery and the link opens WhatsApp with the message ready
window.quickDeliver = id => {
  const c = window._custs.find(x => x.id === id), s = stOf(c), k = calc(c);
  if (c._busy) return false;
  if (!k.qty && !s.empties && !k.cash) { toast('Add bottles, empties or cash first', true); return false; }
  const a = document.getElementById('wa-' + id); if (a) a.href = wa(c.phone, msgOf(c));
  c._busy = true;
  const items = Object.entries(s.items).map(([pid, q]) => ({ product_id: +pid, qty: q }));
  fetch('/api/deliveries', { method: 'POST', keepalive: true, credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ customer_id: id, items, empties: s.empties, cash: k.cash, method: s.method, next_date: s.next === 'auto' ? (c.next_date ? '' : undefined) : k.nextDate }) })
    .then(r => r.json().then(j => { if (!r.ok) throw new Error(j.error || 'Not saved'); delete window._st[id]; toast(`✓ ${c.name} saved`); softRefresh(); }))
    .catch(e => { c._busy = false; toast(e.message + ' — delivery NOT saved', true); });
  return true;
};
// refresh the list in place (keeps the rider's scroll position, no "Loading…")
window.softRefresh = async () => { if (!window._paint) return route(); try { const d = await api('/home'); window._hd = d; window._custs = d.customers; window._paint(); } catch (e) { toast(e.message, true); } };

window._custs = [];
window.deliverForm = id => {
  const c = window._custs.find(x => x.id === id);
  const prods = homeProducts();
  modal(`<h2>Deliver — ${esc(c.name)}</h2><div class="small mut" style="margin:-6px 0 12px">${esc(c.address || '')} · balance ${rs(c.balance)}</div><form id="f">
    <div class="fr"><label class="f"><span>Product</span><select name="product_id">${prods.map(p => `<option value="${p.id}" ${p.id === c.product_id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>
    <label class="f"><span>Quantity</span><div class="stepper"><button type="button" onclick="step('qty',-1)">−</button><input name="qty" id="qty" type="number" min="0" value="${c.qty}"><button type="button" onclick="step('qty',1)">+</button></div></label></div>
    <div class="fr"><label class="f"><span>Empty bottles taken back</span><div class="stepper"><button type="button" onclick="step('emp',-1)">−</button><input name="empties" id="emp" type="number" min="0" value="${c.returnable ? c.qty : 0}"><button type="button" onclick="step('emp',1)">+</button></div></label>
    <label class="f"><span>Cash received (Rs)</span><input name="cash" type="number" min="0" placeholder="0"></label></div>
    <label class="f"><span>Paid by</span><select name="method"><option>Cash</option><option>JazzCash</option><option>Easypaisa</option><option>Bank transfer</option></select></label>
    <div class="row" style="justify-content:flex-end"><button type="button" class="btn" onclick="closeModal()">Cancel</button><button class="btn g" type="submit">Save delivery</button></div></form>`);
  bindForm('#f', async x => {
    const r = await api('/deliveries', { body: { ...x, customer_id: id } });
    const msg = `Assalam o Alaikum ${c.name},\n${ME.settings.company}: aaj ${x.qty} ${r.product} deliver ki gayi.\n${+x.empties ? `Khali bottle wapis: ${x.empties}\n` : ''}Is mahine total: ${r.month_qty} bottle\n${+x.cash ? `Wusooli: ${rs(x.cash)}\n` : ''}Baqaya raqam: ${rs(r.balance)}\nShukriya!`;
    modal(`<h2>✓ Saved</h2><p>${esc(c.name)} — ${x.qty} × ${esc(r.product)}${+x.cash ? ', received ' + rs(x.cash) : ''}.<br>Balance now <b>${rs(r.balance)}</b>.</p>
      ${c.phone ? `<a class="btn g" style="width:100%;justify-content:center;padding:12px" target="_blank" href="${wa(c.phone, msg)}" onclick="setTimeout(closeModal,300)">📲 Send WhatsApp to customer</a>` : '<div class="alert">No phone number saved for this customer.</div>'}
      <button class="btn" style="width:100%;justify-content:center;margin-top:8px" onclick="closeModal()">Done</button>`);
    route();
  });
};
window.step = (id, d) => { const e = document.getElementById(id); e.value = Math.max(0, (+e.value || 0) + d); };
function custForm(c = {}) {
  const prods = homeProducts(), rider = has('route');
  modal(`<h2>${c.id ? 'Edit' : 'Add'} home customer</h2><form id="f">
    <label class="f"><span>Name</span><input name="name" value="${esc(c.name || '')}" required placeholder="e.g. Dr. Saleem"></label>
    <div class="fr"><label class="f"><span>Phone / WhatsApp</span><input name="phone" type="tel" value="${esc(c.phone || '')}" placeholder="03xx…"></label><label class="f"><span>Area / route</span><input name="area" value="${esc(c.area || '')}" placeholder="Canal Road"></label></div>
    <label class="f"><span>Address</span><input name="address" value="${esc(c.address || '')}" placeholder="House, street, block"></label>
    <div class="fr"><label class="f"><span>Product</span><select name="product_id" id="cp">${prods.map(p => `<option value="${p.id}" ${p.id === c.product_id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>
    <label class="f"><span>Bottles each time</span><input name="qty" type="number" min="1" value="${c.qty || 1}"></label></div>
    <div class="fr"><label class="f"><span>Rate per bottle (Rs)</span><input name="rate" id="crate" type="number" value="${c.rate || ''}" placeholder="150"></label>
    <label class="f"><span>Delivery schedule</span><select name="schedule" id="sch">${Object.entries(SCHED).map(([k, v]) => `<option value="${k}" ${c.schedule === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label></div>
    <label class="f" id="wdl" style="display:${c.schedule === 'weekly' ? '' : 'none'}"><span>Day of the week</span><select name="weekday">${WD.map((w, i) => `<option value="${i}" ${+c.weekday === i ? 'selected' : ''}>${w}</option>`).join('')}</select></label>
    ${rider ? '' : `<label class="f"><span>Rider</span><select name="rider_id"><option value="">— none —</option>${opt(ME.riders || [], c.rider_id)}</select></label>`}
    ${c.id ? `<label class="f"><span>Status</span><select name="active"><option value="1">Active</option><option value="0" ${c.active ? '' : 'selected'}>Stopped</option></select></label>` : `<label class="f"><span>Old balance (Rs, optional)</span><input name="opening" type="number"></label>`}
    <div class="row" style="justify-content:flex-end"><button type="button" class="btn" onclick="closeModal()">Cancel</button><button class="btn p" type="submit">Save</button></div></form>`);
  $('#sch').onchange = e => $('#wdl').style.display = e.target.value === 'weekly' ? '' : 'none';
  $('#cp').onchange = e => { if (!$('#crate').value) $('#crate').value = ME.products.find(p => p.id === +e.target.value)?.price || ''; };
  bindForm('#f', async x => { await api('/customers', { body: { ...x, id: c.id, active: x.active === undefined ? true : x.active === '1' } }); closeModal(); toast('Customer saved'); route(); });
}
window.custForm = custForm;
window.undoDelivery = async id => { if (!confirm('Undo this delivery entry?')) return; try { await api('/deliveries/' + id, { method: 'DELETE' }); toast('Removed'); route(); } catch (e) { toast(e.message, true); } };
window.custPay = id => {
  const c = window._custs.find(x => x.id === id) || window._cust;
  modal(`<h2>Payment — ${esc(c.name)}</h2><p class="mut">Balance ${rs(c.balance)}</p><form id="f">
    <div class="fr"><label class="f"><span>Amount (Rs)</span><input name="amount" type="number" min="1" required value="${Math.max(0, c.balance) || ''}"></label><label class="f"><span>Method</span><select name="method"><option>Cash</option><option>JazzCash</option><option>Easypaisa</option><option>Bank transfer</option></select></label></div>
    <label class="f"><span>Note</span><input name="note" placeholder="e.g. November bill"></label>
    <div class="row" style="justify-content:flex-end"><button type="button" class="btn" onclick="closeModal()">Cancel</button><button class="btn p" type="submit">Save</button></div></form>`);
  bindForm('#f', async x => { await api('/cust-payments', { body: { ...x, customer_id: id } }); closeModal(); toast('Payment saved'); route(); });
};
function routeList(d, rider, filter, q) {
  let list = d.customers.filter(c => c.active || filter === 'all');
  if (filter === 'due') list = list.filter(c => c.due && !c.today_qty);
  if (filter === 'done') list = list.filter(c => c.today_qty > 0);
  if (q) { const s = q.toLowerCase(); list = list.filter(c => (c.name + ' ' + (c.address || '') + ' ' + (c.area || '') + ' ' + (c.phone || '')).toLowerCase().includes(s)); }
  const areas = [...new Set(list.map(c => c.area || '—'))];
  return areas.map(a => `<div class="small b mut" style="margin:14px 0 6px">📍 ${esc(a)} (${list.filter(c => (c.area || '—') === a).length})</div>` + list.filter(c => (c.area || '—') === a).map(c => custCard(c, rider)).join('')).join('') || '<div class="card mut">Nobody here.</div>';
}
function routeSummary(d) {
  const act = d.customers.filter(c => c.active), due = act.filter(c => c.due), done = act.filter(c => c.today_qty > 0);
  const qty = d.deliveries.reduce((s, x) => s + x.qty, 0), emp = d.deliveries.reduce((s, x) => s + x.empties, 0), cash = d.cash.reduce((s, x) => s + x.v, 0);
  return `<div class="grid g4">
    <div class="card kpi"><div class="l">Delivered today</div><div class="v">${done.length}<span class="mut" style="font-size:14px"> / ${due.length} due</span></div><div class="bar" style="margin-top:6px"><i style="width:${due.length ? Math.min(100, done.length / due.length * 100) : 0}%;background:#16a34a"></i></div></div>
    <div class="card kpi"><div class="l">Bottles out today</div><div class="v">${nf(qty)}</div><div class="s">${nf(emp)} empties back</div></div>
    <div class="card kpi"><div class="l">Cash collected today</div><div class="v green">${rs(cash)}</div><div class="s">${Object.entries(d.cash.reduce((o, x) => (o[x.method] = (o[x.method] || 0) + x.v, o), {})).map(([k, v]) => `${esc(k)} ${rs(v)}`).join(' · ') || '—'}</div></div>
    <div class="card kpi"><div class="l">Customers balance</div><div class="v red">${rs(act.reduce((s, c) => s + Math.max(0, c.balance), 0))}</div><div class="s">${act.length} active customers</div></div></div>`;
}
window._rf = 'due'; window._rq = '';
function routeChips(d) {
  const act = d.customers.filter(c => c.active);
  const due = act.filter(c => c.due && !c.today_qty).length, done = act.filter(c => c.today_qty > 0).length;
  const areas = [...new Set(act.map(c => c.area || '—'))];
  const ch = (k, l) => `<button class="rchip ${window._rf === k ? 'on' : ''} ${k === 'due' ? 'due' : ''}" onclick="window._rf='${k.replace(/'/g, "\\'")}';_paint()">${l}</button>`;
  return ch('due', `🔔 Due today · ${due}`) + ch('done', `✓ Delivered · ${done}`) + areas.map(a => ch('area:' + a, `${esc(a)} · ${act.filter(c => (c.area || '—') === a).length}`)).join('') + ch('all', `All · ${act.length}`);
}
function filtered(d) {
  let list = d.customers.filter(c => c.active), f = window._rf;
  if (f === 'due') list = list.filter(c => c.due && !c.today_qty);
  else if (f === 'done') list = list.filter(c => c.today_qty > 0);
  else if (f.startsWith('area:')) list = list.filter(c => (c.area || '—') === f.slice(5));
  const q = (window._rq || '').toLowerCase();
  if (q) list = d.customers.filter(c => (c.name + ' ' + (c.address || '') + ' ' + (c.area || '') + ' ' + (c.phone || '')).toLowerCase().includes(q));
  return list;
}
function paintRoute(rider) {
  const d = window._hd, list = filtered(d), areas = [...new Set(list.map(c => c.area || '—'))];
  $('#sum').innerHTML = routeSummary(d);
  $('#chips').innerHTML = routeChips(d);
  $('#rl').innerHTML = areas.map(a => `<div class="small b mut agrp">📍 ${esc(a)} (${list.filter(c => (c.area || '—') === a).length})</div>` + list.filter(c => (c.area || '—') === a).map(c => custCard(c, rider)).join('')).join('')
    || `<div class="card mut" style="text-align:center;padding:30px">${window._rf === 'due' ? '🎉 All due deliveries done for today' : 'Nobody here.'}</div>`;
}
PAGES.route = async m => {
  const d = await api('/home'); window._hd = d; window._custs = d.customers;
  m.innerHTML = page('My Route', `${dt(d.day)} · ${esc(ME.user.name)}`, '<button class="btn p" onclick="custForm()">+ New customer</button>') +
    `<div id="sum"></div><div class="rchips" id="chips"></div><input id="srch" placeholder="🔍 Search name, house, phone…" value="${esc(window._rq)}" style="margin-bottom:4px"><div id="rl"></div>`;
  window._paint = () => paintRoute(true); window._paint();
  $('#srch').oninput = e => { window._rq = e.target.value; $('#rl').innerHTML = ''; paintRoute(true); };
};
PAGES.rcustomers = async m => { location.hash = '#/route/allc'; };
PAGES.home = async (m, arg) => {
  const [tab, riderF] = (arg || 'route').split(':');
  const d = await api('/home'); window._custs = d.customers;
  const view = riderF ? { ...d, customers: d.customers.filter(c => String(c.rider_id) === riderF) } : d;
  let body = '';
  if (tab === 'route') body = `<div class="row" style="margin-bottom:8px"><select style="width:auto" onchange="location.hash='#/home/route'+(this.value?':'+this.value:'')"><option value="">All riders</option>${opt(d.riders, riderF)}</select>
      <input id="srch" placeholder="🔍 Search customer…" value="${esc(window._rq)}" style="flex:1;min-width:160px"></div><div class="rchips" id="chips"></div><div class="cgrid" id="rl"></div>`;
  if (tab === 'customers') body = `<div class="card"><div class="tw"><table class="dtable2"><tr><th>Customer</th><th>Area</th><th>Rider</th><th>Schedule</th><th class="n">Rate</th><th class="n">This month</th><th class="n">Empties</th><th class="n">Balance</th></tr>
    ${d.customers.map(c => `<tr class="click" onclick="location.hash='#/customer/${c.id}'"><td class="b">${esc(c.name)}${c.active ? '' : ' <span class="pill">stopped</span>'}<div class="small mut">${esc(c.phone || '')}</div></td><td>${esc(c.area || '')}</td><td>${esc(c.rider || '—')}</td><td class="small">${c.qty} × ${esc(c.product || '')}<br>${schedText(c)}</td><td class="n">${rs(c.rate)}</td><td class="n">${nf(c.month_qty)}</td><td class="n">${c.returnable ? nf(c.empties_held) : ''}</td><td class="n b ${c.balance > 0 ? 'red' : 'green'}">${rs(c.balance)}</td></tr>`).join('')}</table></div></div>`;
  if (tab === 'log') body = `<div class="card"><h3>Today’s deliveries</h3><div class="tw"><table><tr><th>Time</th><th>Customer</th><th>Product</th><th class="n">Qty</th><th class="n">Empties</th><th class="n">Amount</th><th>Rider</th><th></th></tr>
    ${d.deliveries.map(x => `<tr><td>${tm(x.created_at)}</td><td>${esc(x.customer)}<div class="small mut">${esc(x.area || '')}</div></td><td>${esc(x.product)}</td><td class="n b">${x.qty}</td><td class="n">${x.empties}</td><td class="n">${rs(x.amount)}</td><td class="small">${esc(x.rider_name || '')}</td><td><button class="btn sm r" onclick="undoDelivery(${x.id})">Undo</button></td></tr>`).join('') || '<tr><td colspan=8 class="mut">No deliveries yet today</td></tr>'}</table></div></div>`;
  if (tab === 'cash') {
    const by = {}; d.cash.forEach(x => { (by[x.user_name] = by[x.user_name] || { t: 0, m: [] }).t += x.v; by[x.user_name].m.push(`${x.method} ${rs(x.v)}`); });
    body = `<div class="card"><h3>Cash with riders today</h3><table><tr><th>Collected by</th><th>Breakdown</th><th class="n">Total</th></tr>${Object.entries(by).map(([k, v]) => `<tr><td class="b">${esc(k)}</td><td class="small">${v.m.join(' · ')}</td><td class="n b">${rs(v.t)}</td></tr>`).join('') || '<tr><td colspan=3 class="mut">Nothing collected yet</td></tr>'}</table>
      <p class="small mut">Cash collected on delivery goes into the cash book automatically. Match it with what each rider hands over in the evening.</p></div>`;
  }
  window._paint = null;
  m.innerHTML = page('Home Delivery', 'Door-to-door customers, daily routes, riders and monthly bills', '<button class="btn p" onclick="custForm()">+ Add customer</button>') + `<div id="sum">${routeSummary(d)}</div>` +
    `<div class="tabs" style="margin-top:14px">${[['route', 'Today’s route'], ['customers', `Customers (${d.customers.length})`], ['log', 'Delivery log'], ['cash', 'Rider cash']].map(t => `<a href="#/home/${t[0]}" class="${tab === t[0] ? 'on' : ''}">${t[1]}</a>`).join('')}</div>` + body;
  if (tab === 'route') {
    window._hd = view; window._custs = view.customers;
    window._paint = async function () { if (window._hd !== view && riderF) window._hd = { ...window._hd, customers: window._hd.customers.filter(c => String(c.rider_id) === riderF) }; paintRoute(false); };
    window._paint();
    $('#srch').oninput = e => { window._rq = e.target.value; paintRoute(false); };
  }
};
PAGES.customer = async (m, arg) => {
  const [id, mon] = (arg || '').split(':');
  const c = await api(`/customers/${id}${mon ? '?month=' + mon : ''}`); window._cust = c; window._custs = [{ ...c, today_qty: 0 }];
  const mName = new Date(c.month + '-01T00:00:00').toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
  const billMsg = `Assalam o Alaikum ${c.name},\n${ME.settings.company} — ${mName} ka bill\n\nBottles: ${c.month_qty} (${c.product})\nIs mahine ka bill: ${rs(c.bill)}\nPichla baqaya: ${rs(c.previous)}\nWusool: ${rs(c.paid)}\nKul baqaya: ${rs(c.closing)}\n${c.returnable ? `Khali bottle aap ke paas: ${c.empties_held}\n` : ''}\nShukriya!`;
  const rows = [...c.deliveries.map(x => ({ day: x.day, t: 'd', x })), ...c.payments.map(x => ({ day: x.day, t: 'p', x }))].sort((a, b) => a.day < b.day ? -1 : a.day > b.day ? 1 : 0);
  m.innerHTML = page(esc(c.name), `${esc(c.address || '')} · ${esc(c.phone || '')}${c.rider ? ' · 🛵 ' + esc(c.rider) : ''}`,
    `<a class="btn" href="${has('route') ? '#/route/allc' : '#/home/customers'}">← Back</a><button class="btn" onclick='custForm(window._cust)'>Edit</button>${has('home') || has('accounts') ? `<button class="btn" onclick="returnForm('cust',${c.id},'${esc(c.name).replace(/'/g, '')}')">↩ Return</button>` : ''}<a class="btn g" href="${has('route') ? '#/route' : '#/home/route'}" onclick="window._rq='${esc(c.name).replace(/'/g, '')}'">Deliver</a><button class="btn p" onclick="custPay(${c.id})">+ Payment</button>`) +
    `<div class="grid g4"><div class="card kpi"><div class="l">Balance due now</div><div class="v ${c.balance > 0 ? 'red' : 'green'}">${rs(c.balance)}</div><div class="s">${c.usual_qty} × ${esc(c.product || '')} @ ${rs(c.rate)} · ${schedText(c)}</div></div>
    <div class="card kpi"><div class="l">${mName} bottles</div><div class="v">${nf(c.month_qty)}</div><div class="s">Bill ${rs(c.bill)}</div></div>
    <div class="card kpi"><div class="l">Paid in ${mName.split(' ')[0]}</div><div class="v green">${rs(c.paid)}</div></div>
    <div class="card kpi"><div class="l">Empty bottles with customer</div><div class="v">${c.returnable ? nf(c.empties_held) : '—'}</div></div></div>
    <div class="card" style="margin-top:14px" id="bill"><h3><span>Monthly bill — ${mName}</span><span class="row"><input type="month" value="${c.month}" style="width:auto" onchange="location.hash='#/customer/${c.id}:'+this.value">
      ${c.phone ? `<a class="btn sm g" target="_blank" href="${wa(c.phone, billMsg)}">📲 WhatsApp bill</a>` : ''}<button class="btn sm" onclick="print()">🖨 Print</button></span></h3>
      <div class="small mut" style="margin-bottom:8px">${esc(ME.settings.company)} · ${esc(c.name)} · ${esc(c.address || '')}</div>
      <div class="tw billt"><table><tr><th>Date</th><th>Detail</th><th class="n">Bottles</th><th class="n hide-m">Empties back</th><th class="n">Amount</th><th class="n">Paid</th><th class="hide-m"></th></tr>
      <tr><td></td><td class="mut">Previous balance</td><td></td><td class="hide-m"></td><td class="n">${rs(c.previous)}</td><td></td><td class="hide-m"></td></tr>
      ${rows.map(r => r.t === 'd' ? `<tr><td style="white-space:nowrap">${dt(r.day)}</td><td>${esc(r.x.product)}<div class="small mut hide-m">${esc(r.x.rider_name || '')}</div></td><td class="n b">${r.x.qty}</td><td class="n hide-m">${r.x.empties}</td><td class="n">${rs(r.x.amount)}</td><td></td><td class="hide-m">${has('home') || r.day === ME.today ? `<button class="btn sm r" onclick="undoDelivery(${r.x.id})">✕</button>` : ''}</td></tr>`
        : `<tr><td style="white-space:nowrap">${dt(r.day)}</td><td class="green">Payment · ${esc(r.x.method || '')}<div class="small mut">${esc(r.x.note || '')}</div></td><td></td><td class="hide-m"></td><td></td><td class="n green b">${rs(r.x.amount)}</td><td class="hide-m"></td></tr>`).join('')}
      <tr><th></th><th>Total</th><th class="n">${nf(c.month_qty)}</th><th class="n hide-m">${nf(c.deliveries.reduce((s, x) => s + x.empties, 0))}</th><th class="n">${rs(c.bill)}</th><th class="n">${rs(c.paid)}</th><th class="hide-m"></th></tr>
      <tr><th></th><th>Balance at end of month</th><th></th><th class="hide-m"></th><th class="n" colspan=2 style="font-size:16px">${rs(c.closing)}</th><th class="hide-m"></th></tr></table></div></div>`;
};

window.returnForm = (type, id, name) => {
  modal(`<h2>Sale return — ${esc(name)}</h2><form id="f">
    <div class="fr"><label class="f"><span>Product</span><select name="product_id">${ME.products.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('')}</select></label>
    <label class="f"><span>Quantity returned</span><input name="qty" type="number" min="1" required></label></div>
    <label class="f"><span>Reason</span><select name="reason"><option>Extra stock returned</option><option>Wrong product</option><option>Damaged / leaking</option><option>Broken can</option><option>Quality complaint</option></select></label>
    <div class="small mut" style="margin-bottom:10px">Returns are credited to the ${type === 'dist' ? 'distributor' : 'customer'}’s account at their rate. Good stock goes back into the store; damaged / leaking / broken is recorded as damaged.</div>
    <div class="row" style="justify-content:flex-end"><button type="button" class="btn" onclick="closeModal()">Cancel</button><button class="btn p" type="submit">Save return</button></div></form>`);
  bindForm('#f', async x => { const r = await api('/returns', { body: { ...x, party_type: type, party_id: id } }); closeModal(); toast('Return saved — ' + rs(r.amount) + ' credited'); route(); });
};
// ---------- 24 live stats (dashboard) ----------
const pct = v => Math.max(0, Math.min(1, +v || 0));
function vizSpark(series, color) {
  const W = 120, H = 34, mx = Math.max(1, ...series.map(Math.abs)), mn = Math.min(0, ...series);
  const pts = series.map((v, i) => [series.length > 1 ? i * W / (series.length - 1) : W / 2, H - 3 - (v - mn) / (mx - mn || 1) * (H - 8)]);
  const line = pts.map(p => p.map(n => n.toFixed(1)).join(',')).join(' ');
  return `<svg viewBox="0 0 ${W} ${H}" class="viz"><polygon points="0,${H} ${line} ${W},${H}" fill="${color}" opacity=".14"/><polyline points="${line}" fill="none" stroke="${color}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>${pts.length ? `<circle cx="${pts[pts.length - 1][0]}" cy="${pts[pts.length - 1][1]}" r="3" fill="${color}"/>` : ''}</svg>`;
}
function vizBars(series, color) {
  const W = 120, H = 34, n = Math.max(1, series.length), mx = Math.max(1, ...series.map(Math.abs)), bw = W / n;
  return `<svg viewBox="0 0 ${W} ${H}" class="viz">${series.map((v, i) => { const h = Math.max(1.5, Math.abs(v) / mx * (H - 4)); return `<rect x="${(i * bw + bw * .15).toFixed(1)}" y="${(H - h).toFixed(1)}" width="${(bw * .7).toFixed(1)}" height="${h.toFixed(1)}" rx="1.5" fill="${v < 0 ? '#dc2626' : color}" opacity="${i === n - 1 ? 1 : .55}"/>`; }).join('')}</svg>`;
}
function vizRing(frac, color) {
  const r = 15, c = 2 * Math.PI * r, f = pct(frac);
  return `<svg viewBox="0 0 40 40" class="viz ring"><circle cx="20" cy="20" r="${r}" fill="none" stroke="#eef2f7" stroke-width="5"/><circle cx="20" cy="20" r="${r}" fill="none" stroke="${color}" stroke-width="5" stroke-linecap="round" stroke-dasharray="${(c * f).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 20 20)"/><text x="20" y="23.5" text-anchor="middle" font-size="10" font-weight="700" fill="#14213d">${Math.round(f * 100)}%</text></svg>`;
}
const vizProg = (frac, color) => `<div class="pbar"><i style="width:${(pct(frac) * 100).toFixed(0)}%;background:${color}"></i></div><div class="small mut" style="margin-top:3px">${Math.round(pct(frac) * 100)}%</div>`;
const vizH = (items, color) => { const mx = Math.max(1, ...items.map(x => x[1])); return items.length ? items.map(([k, v]) => `<div class="hb"><span>${esc(k)}</span><i style="width:${(v / mx * 100).toFixed(0)}%;background:${color}"></i><b>${nf(v)}</b></div>`).join('') : '<div class="small mut">No cash collected yet</div>'; };
function statTile(t, color, idx) {
  const val = t.rs ? rs(t.value) : nf(t.value, t.dec || 0);
  const viz = t.viz === 'spark' ? vizSpark(t.series, color) : t.viz === 'bars' ? vizBars(t.series, color) : t.viz === 'ring' ? vizRing(t.frac, color) : t.viz === 'prog' ? vizProg(t.frac, color) : t.viz === 'hbar' ? vizH(t.items, color) : '';
  return `<div class="stat ${t.viz}" role="button" tabindex="0" onclick="openStat(${idx - 1})" style="--c:${color}"><div class="sn">${idx}</div><div class="sl">${esc(t.label)}</div>
    <div class="sv ${t.bad ? 'red' : t.good ? 'green' : ''}">${val}</div>${viz ? `<div class="sz">${viz}</div>` : ''}<div class="ss">${esc(t.note || '')}</div><div class="tap">Tap for details ›</div></div>`;
}
async function statsSection() {
  const s = await api('/stats'); let i = 0;
  window._stats = s.groups.flatMap(g => g.tiles.map(t => ({ ...t, color: g.color, group: g.name })));
  return `<div class="stats-head"><div><b>24 live stats</b> <span class="live">LIVE</span></div><span class="small mut">Tap any stat for its chart & details</span></div>` +
    s.groups.map(g => `<div class="sgroup"><div class="sgname" style="color:${g.color}">● ${esc(g.name)}</div><div class="sgrid">${g.tiles.map(t => statTile(t, g.color, ++i)).join('')}</div></div>`).join('');
}

// ---------- stat pop-up (tap a mini chart) ----------
function bigChart(labels, vals, color, type) {
  const W = 680, H = 250, L = 54, B = 34, T = 26, n = Math.max(1, vals.length);
  const mx = Math.max(1, ...vals), mn = Math.min(0, ...vals), sy = v => T + (mx - v) / (mx - mn || 1) * (H - T - B), bw = (W - L - 8) / n;
  const short = v => Math.abs(v) >= 1e5 ? (v / 1e5).toFixed(1) + 'L' : Math.abs(v) >= 1e3 ? (v / 1e3).toFixed(Math.abs(v) >= 1e4 ? 0 : 1) + 'k' : String(Math.round(v * 10) / 10);
  let g = '';
  for (let i = 0; i <= 4; i++) { const v = mn + (mx - mn) * i / 4, y = sy(v); g += `<line x1="${L}" x2="${W - 4}" y1="${y}" y2="${y}" stroke="#eef2f7"/><text x="${L - 6}" y="${y + 4}" font-size="11" text-anchor="end" fill="#94a3b8">${short(v)}</text>`; }
  const step = Math.ceil(n / 12);
  labels.forEach((l, i) => { if (i % step === 0 || i === n - 1) g += `<text x="${L + i * bw + bw / 2}" y="${H - 12}" font-size="10.5" text-anchor="middle" fill="#64748b">${esc(l)}</text>`; });
  if (type === 'bars') vals.forEach((v, i) => { const y = sy(Math.max(v, 0)), h = Math.abs(sy(v) - sy(0)); g += `<rect x="${L + i * bw + bw * .14}" y="${y}" width="${bw * .72}" height="${Math.max(1.5, h)}" rx="3" fill="${v < 0 ? '#dc2626' : color}" opacity="${i === n - 1 ? 1 : .7}"><title>${esc(labels[i])}: ${nf(v)}</title></rect>${n <= 14 ? `<text x="${L + i * bw + bw / 2}" y="${y - 5}" font-size="10" text-anchor="middle" fill="#334155" font-weight="600">${short(v)}</text>` : ''}`; });
  else { const pts = vals.map((v, i) => [L + i * bw + bw / 2, sy(v)]); const line = pts.map(p => p.join(',')).join(' ');
    g += `<polygon points="${pts[0][0]},${sy(mn)} ${line} ${pts[pts.length - 1][0]},${sy(mn)}" fill="${color}" opacity=".12"/><polyline points="${line}" fill="none" stroke="${color}" stroke-width="3" stroke-linejoin="round"/>` +
      pts.map((p, i) => `<circle cx="${p[0]}" cy="${p[1]}" r="${i === n - 1 ? 5 : 3.5}" fill="#fff" stroke="${color}" stroke-width="2.5"><title>${esc(labels[i])}: ${nf(vals[i])}</title></circle>${n <= 14 ? `<text x="${p[0]}" y="${p[1] - 10}" font-size="10" text-anchor="middle" fill="#334155" font-weight="600">${short(vals[i])}</text>` : ''}`).join(''); }
  return `<svg viewBox="0 0 ${W} ${H}" class="bigchart">${g}</svg>`;
}
window.openStat = i => {
  const t = window._stats[i], c = t.color, val = t.rs ? rs(t.value) : nf(t.value, t.dec || 0);
  let body = '';
  if (t.series && t.labels) body += `<div class="pop-chart">${bigChart(t.labels, t.series, c, t.viz === 'bars' ? 'bars' : 'line')}</div>`;
  if (t.viz === 'ring') body += `<div class="pop-ring">${vizRing(t.frac, c).replace('class="viz ring"', 'class="bigring"')}<div><div class="b" style="font-size:22px">${Math.round(pct(t.frac) * 100)}%</div><div class="mut">${esc(t.note)}</div></div></div>`;
  if (t.viz === 'prog') body += `<div style="margin:6px 0 14px"><div class="pbar" style="height:16px"><i style="width:${(pct(t.frac) * 100).toFixed(0)}%;background:${c}"></i></div><div class="row" style="justify-content:space-between;margin-top:6px"><b>${Math.round(pct(t.frac) * 100)}%</b><span class="mut">${esc(t.note)}</span></div></div>`;
  if (t.viz === 'hbar') body += `<div class="pop-h">${t.items.length ? t.items.map(([k, v]) => { const mx = Math.max(...t.items.map(x => x[1])); return `<div class="hb2"><span>${esc(k)}</span><div><i style="width:${(v / mx * 100).toFixed(0)}%;background:${c}"></i></div><b>${rs(v)}</b></div>`; }).join('') : '<div class="mut">No cash collected by riders yet today.</div>'}</div>`;
  if (t.parts && t.parts.length) body += `<table class="pop-t">${t.parts.map(([k, v]) => `<tr><td>${esc(k)}</td><td class="n b">${typeof v === 'number' ? nf(v) : esc(v)}</td></tr>`).join('')}</table>`;
  if (t.list) body += `<div class="pop-lh">${esc(t.listTitle || '')} <span class="mut">(${t.list.length})</span></div><div class="pop-list">${t.list.length ? t.list.map(([k, v], j) => `<div><span class="pl-n">${j + 1}.</span><span class="pl-k">${esc(k)}</span><b>${esc(v)}</b></div>`).join('') : '<div class="mut">Nothing here — all good ✅</div>'}</div>`;
  modal(`<div class="pop" style="--c:${c}"><button class="pop-x" onclick="closeModal()" aria-label="Close">✕</button>
    <div class="pop-g" style="color:${c}">● ${esc(t.group)} · stat ${i + 1} of 24</div><h2 style="margin:4px 0 2px">${esc(t.label)}</h2>
    <div class="pop-v ${t.bad ? 'red' : t.good ? 'green' : ''}">${val}</div><div class="mut" style="margin-bottom:12px">${esc(t.note || '')}</div>${body}
    <div class="row" style="justify-content:space-between;margin-top:16px"><div class="row"><button class="btn sm" ${i ? '' : 'disabled'} onclick="openStat(${i - 1})">‹ Prev</button><button class="btn sm" ${i < 23 ? '' : 'disabled'} onclick="openStat(${i + 1})">Next ›</button></div>
    <div class="row"><button class="btn" onclick="closeModal()">Close</button><a class="btn p" href="#/${t.link}" onclick="closeModal()">Open full report →</a></div></div></div>`);
  $('#modal').classList.add('wide');
};

// ---------- beautiful PDF (letterhead) ----------
window.printReport = () => {
  const s = window._repShaped, r = window._rep, st = window._repSt || {};
  if (!s || !r) return toast('Press View Report first', true);
  const set = ME.settings, logo = set.logo || '/icon.svg', wide = s.cols.length > 7;
  const sums = s.cols.filter(c => c.k in s.tot && c.k !== '_n').slice(0, 3);
  const period = REP_NODATE.has(r.key) ? 'As of ' + dLong(ME.today) : `${dLong(r.from)} — ${dLong(r.to)}`;
  const now = new Date().toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const filt = [st.type && st.type !== 'detail' ? GROUPS.find(g => g[0] === st.type)[1] : 'Detail', st.user ? 'User: ' + st.user : 'All users', st.sort === 'bill' ? 'Sorted by bill no' : 'Sorted by date'];
  const isNum = c => ['rs', 'n', 'pct'].includes(c.t);
  let el = document.getElementById('printdoc'); if (!el) { el = document.createElement('div'); el.id = 'printdoc'; document.body.appendChild(el); }
  el.innerHTML = `<style>@page{size:A4 ${wide ? 'landscape' : 'portrait'};margin:11mm 10mm 15mm;
      @bottom-left{content:${JSON.stringify((set.company || '') + ' · ' + r.title)};font:8pt system-ui;color:#64748b}
      @bottom-right{content:"Page " counter(page) " of " counter(pages);font:8pt system-ui;color:#64748b}
      @bottom-center{content:"Powered by PokitBio · +92 339 6886174";font:8pt system-ui;color:#94a3b8}}</style>
    <div class="pd-head"><img src="${logo}" alt=""><div class="pd-co"><div class="pd-name">${esc(set.company || '')}</div>
      <div class="pd-addr">${esc([set.address, set.city].filter(Boolean).join(', '))}${set.phone ? ' · ☎ ' + esc(set.phone) : ''}</div></div>
      <div class="pd-meta"><div class="pd-doc">${esc(r.title)}</div><div>${esc(period)}</div><div class="pd-small">Printed ${esc(now)} · by ${esc(ME.user.name)}</div></div></div>
    <div class="pd-band"><span>${esc(r.title)}${st.type && st.type !== 'detail' && !r.nogroup ? ' — ' + esc(GROUPS.find(g => g[0] === st.type)[1]) : ''}</span><span>${esc(period)}</span></div>
    <div class="pd-cards"><div><small>Records</small><b>${nf(s.rows.length)}</b></div>${sums.map(c => `<div><small>${esc(c.l)}</small><b>${c.t === 'rs' ? 'Rs ' : ''}${fmtCell(s.tot[c.k], c.t === 'pct' ? 'n' : c.t)}</b></div>`).join('')}
      <div class="pd-f"><small>Filters</small><span>${filt.map(esc).join(' · ')}</span></div></div>
    <table class="pd-t"><thead><tr><th>#</th>${s.cols.map(c => `<th class="${isNum(c) ? 'n' : ''}">${esc(c.l)}</th>`).join('')}</tr></thead><tbody>
      ${s.rows.map((x, i) => `<tr><td class="pd-i">${i + 1}</td>${s.cols.map(c => `<td class="${isNum(c) ? 'n' : ''}">${fmtCell(x[c.k], c.t)}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${s.cols.length + 1}" style="text-align:center;padding:20px">No records</td></tr>`}</tbody>
      ${Object.keys(s.tot).length && s.rows.length ? `<tfoot><tr><td></td>${s.cols.map((c, i) => `<td class="${isNum(c) ? 'n' : ''}">${c.k in s.tot ? fmtCell(s.tot[c.k], c.t === 'pct' ? 'n' : c.t) : i === 0 ? 'TOTAL' : ''}</td>`).join('')}</tr></tfoot>` : ''}</table>
    <div class="pd-sign"><div>Prepared by</div><div>Checked by</div><div>Approved by</div></div>
    <div class="pd-foot">This is a computer-generated report from ${esc(set.company || '')}'s management system · Powered by <b>PokitBio</b> · WhatsApp +92 339 6886174</div>`;
  document.body.classList.add('printing');
  const done = () => { document.body.classList.remove('printing'); window.removeEventListener('afterprint', done); };
  window.addEventListener('afterprint', done);
  const img = el.querySelector('img');
  const go = () => setTimeout(() => window.print(), 60);
  if (img.complete) go(); else { img.onload = go; img.onerror = go; }
};

// ---------- ✨ AI add-ons ----------
const canAI = () => has('reports') || has('accounts');
const AI_TOOLS = [
  { k: 'aisummary', icon: '📝', name: 'AI Summary', live: 1 },
  { k: 'aisuggest', icon: '💡', name: 'AI Suggestions', live: 1 },
  { k: 'forecast', icon: '🔮', name: 'Demand Forecast' },
  { k: 'route', icon: '🗺️', name: 'Route Optimizer' },
  { k: 'collections', icon: '💸', name: 'Smart Collections' },
  { k: 'quality', icon: '🧪', name: 'Water Quality Guard' },
  { k: 'whatsapp', icon: '🤖', name: 'WhatsApp Order Bot' },
  { k: 'voice', icon: '🎙️', name: 'Urdu Voice Assistant' },
  { k: 'churn', icon: '🧲', name: 'Churn Alerts' },
];
let aiOpen = false;
window.aiToggle = e => { e && e.preventDefault(); aiOpen = !aiOpen; const sm = $('#aisub'); if (sm) sm.classList.toggle('open', aiOpen); const c = $('#aichev'); if (c) c.textContent = aiOpen ? '▾' : '▸'; };
window.aiLocked = k => {
  const t = AI_TOOLS.find(x => x.k === k); toggleMenu(false);
  modal(`<div class="ail"><button class="pop-x" onclick="closeModal()" aria-label="Close">✕</button><div class="ail-ic">${t.icon}</div><b>${esc(t.name)}</b><span class="ail-lk">🔒 Locked AI add-on</span>
    <a class="btn ai-btn" style="--g1:#7c3aed;--g2:#2563eb;width:100%;justify-content:center" target="_blank" rel="noopener" href="${wa('923396886174', `Assalam o Alaikum PokitBio,\nWe want to unlock "${t.name}" for ${ME.settings.company}.`)}">🔓 Unlock on WhatsApp</a>
    <button class="btn" style="width:100%;justify-content:center;margin-top:8px" onclick="closeModal()">Close</button></div>`);
};
function aiMenu() {
  return `<a href="#" class="ai-head" data-r="ai" onclick="aiToggle(event)"><span class="ic">✨</span>AI Add-ons<span class="nbadge">AI</span><span id="aichev" class="chev">${aiOpen ? '▾' : '▸'}</span></a>
    <div class="aisub ${aiOpen ? 'open' : ''}" id="aisub">${AI_TOOLS.map(t => t.live ? `<a href="#/${t.k}" data-r="${t.k}"><span class="ic">${t.icon}</span>${t.name}</a>`
      : `<a href="#" onclick="event.preventDefault();aiLocked('${t.k}')" class="locked"><span class="ic">${t.icon}</span>${t.name}<span class="lk">🔒</span></a>`).join('')}</div>`;
}
PAGES.ai = async m => {
  m.innerHTML = page('✨ AI Add-ons', 'AI tools for your plant') + `<div class="ai-tools">${AI_TOOLS.map(t => t.live
    ? `<a href="#/${t.k}" class="ai-tool live"><span class="ai-ti">${t.icon}</span><b>${t.name}</b><em class="ok">● Live</em></a>`
    : `<a href="#" onclick="event.preventDefault();aiLocked('${t.k}')" class="ai-tool"><span class="ai-ti">${t.icon}</span><b>${t.name}</b><em>🔒 Locked</em></a>`).join('')}</div>`;
};
// ---- AI Suggestions (working) ----
PAGES.aisuggest = async m => {
  const st = window._ais ||= { range: '7', from: addD(ME.today, -6), to: ME.today, lang: 'en' };
  const ranges = [['1', 'Today', ME.today, ME.today], ['7', 'Last 7 days', addD(ME.today, -6), ME.today], ['30', 'Last 30 days', addD(ME.today, -29), ME.today]];
  m.innerHTML = page('💡 AI Suggestions', 'What to do next, worked out from your own data') + `
    <div class="ais-hero sg"><div class="ais-left"><div class="ai-spark">✨ AI SUGGESTIONS</div><h2>Your to-do list, ranked by what matters most</h2>
      <div class="row" style="gap:10px;margin-top:6px"><div class="chips ais-ranges">${ranges.map(([k, l, a, b]) => `<button class="chip ${st.range === k ? 'on' : ''}" onclick="sgRange('${k}','${a}','${b}')">${l}</button>`).join('')}</div>
      <div class="seg"><button class="${st.lang === 'en' ? 'on' : ''}" onclick="sgLang('en')">English</button><button class="${st.lang === 'ur' ? 'on' : ''}" onclick="sgLang('ur')">Roman Urdu</button></div></div></div><div class="ai-orb sm"></div></div>
    <div id="sgout"><div class="card ais-load" style="margin-top:14px"><div class="ai-orb xs"></div><div class="mut">AI is reading your sales, payments, meters and stock…</div></div></div>`;
  window.sgRange = (k, a, b) => { st.range = k; st.from = a; st.to = b; route(); };
  window.sgLang = l => { st.lang = l; route(); };
  let d; try { [d] = await Promise.all([api(`/ai/summary?from=${st.from}&to=${st.to}&lang=${st.lang}`), new Promise(r => setTimeout(r, 700))]); } catch (e) { $('#sgout').innerHTML = `<div class="alert bad">${esc(e.message)}</div>`; return; }
  const ur = d.lang === 'ur', T = (en, u) => ur ? u : en;
  const P = { alert: ['#dc2626', T('Do today', 'Aaj karein')], watch: ['#d97706', T('This week', 'Is hafte')], good: ['#16a34a', T('Good to do', 'Acha rahega')] };
  const done = window._sgDone ||= {};
  $('#sgout').innerHTML = `<div class="sg-sum"><span>${d.suggestions.length} ${T('suggestions', 'mashware')}</span>${['alert', 'watch', 'good'].map(t => `<span class="sg-pill" style="--c:${P[t][0]}">${d.suggestions.filter(x => x.type === t).length} · ${P[t][1]}</span>`).join('')}<span class="mut small">${dt(d.from)} – ${dt(d.to)}</span></div>
    <div class="sg-list">${d.suggestions.map((x, i) => { const id = d.from + d.to + i; return `<div class="sg ${done[id] ? 'done' : ''}" style="--c:${P[x.type][0]}"><label class="sg-ck"><input type="checkbox" ${done[id] ? 'checked' : ''} onchange="window._sgDone['${id}']=this.checked;this.closest('.sg').classList.toggle('done',this.checked)"></label>
      <div class="sg-b"><span class="sg-tag">${P[x.type][1]}</span><b>${esc(x.text)}</b><div class="sg-why">${T('Why', 'Wajah')}: ${esc(x.why)}</div></div><a class="btn sm" href="#/${x.link}">${T('Open', 'Kholein')} →</a></div>`; }).join('') || `<div class="card mut">${T('Nothing to do — all good! ✅', 'Sab theek hai! ✅')}</div>`}</div>
    <div class="row" style="margin-top:12px"><a class="btn" href="#/aisummary">📝 ${T('See full AI Summary', 'Poora AI khulasa')}</a><a class="btn" target="_blank" rel="noopener" href="${wa(ME.settings.phone || '', `*${ME.settings.company} — AI suggestions*\n${d.suggestions.map((x, i) => `${i + 1}. ${x.text}`).join('\n')}\n_Powered by PokitBio_`)}">📲 ${T('Send to WhatsApp', 'WhatsApp par bhejein')}</a></div>`;
};

// ---- AI Summary (working) ----
window._ais = null;
function gauge(score) {
  const c = score >= 75 ? '#16a34a' : score >= 55 ? '#f59e0b' : '#dc2626', a = Math.PI * (1 - score / 100), x = 100 + 80 * Math.cos(a), y = 100 - 80 * Math.sin(a);
  return `<svg viewBox="0 0 200 115" class="gauge"><path d="M20 100 A80 80 0 0 1 180 100" fill="none" stroke="#eef2f7" stroke-width="16" stroke-linecap="round"/><path d="M20 100 A80 80 0 ${score > 50 ? 0 : 0} 1 ${x.toFixed(1)} ${y.toFixed(1)}" fill="none" stroke="${c}" stroke-width="16" stroke-linecap="round"/><text x="100" y="92" text-anchor="middle" font-size="38" font-weight="800" fill="#0f172a">${score}</text><text x="100" y="110" text-anchor="middle" font-size="11" fill="#64748b">out of 100</text></svg>`;
}
PAGES.aisummary = async m => {
  const st = window._ais ||= { range: '7', from: addD(ME.today, -6), to: ME.today, lang: 'en' };
  const ranges = [['1', 'Today', ME.today, ME.today], ['7', 'Last 7 days', addD(ME.today, -6), ME.today], ['m', 'This month', ME.today.slice(0, 8) + '01', ME.today], ['30', 'Last 30 days', addD(ME.today, -29), ME.today]];
  m.innerHTML = page('AI Summary Reports', '✨ Included AI add-on · explains your numbers in plain language') + `
    <div class="ais-hero"><div class="ais-left"><div class="ai-spark">✨ AI SUMMARY</div><h2>What happened, why, and what to do next</h2>
      <div class="chips ais-ranges">${ranges.map(([k, l, a, b]) => `<button class="chip ${st.range === k ? 'on' : ''}" onclick="aisRange('${k}','${a}','${b}')">${l}</button>`).join('')}<button class="chip ${st.range === 'c' ? 'on' : ''}" onclick="aisRange('c')">Custom</button></div>
      <div class="row ais-custom" style="display:${st.range === 'c' ? 'flex' : 'none'}"><input type="date" id="aif" value="${st.from}"><input type="date" id="ait" value="${st.to}"></div>
      <div class="row" style="margin-top:12px"><div class="seg"><button class="${st.lang === 'en' ? 'on' : ''}" onclick="aisLang('en')">English</button><button class="${st.lang === 'ur' ? 'on' : ''}" onclick="aisLang('ur')">Roman Urdu</button></div>
      <button class="btn ai-btn" style="--g1:#7c3aed;--g2:#2563eb" id="aigo">✨ Generate summary</button></div></div><div class="ai-orb sm"></div></div>
    <div id="aiout"></div>`;
  window.aisRange = (k, a, b) => { st.range = k; if (a) { st.from = a; st.to = b; } route(); };
  window.aisLang = l => { st.lang = l; route(); };
  $('#aigo').onclick = () => genAI(st);
  genAI(st);
};
async function genAI(st) {
  if (st.range === 'c') { st.from = $('#aif').value; st.to = $('#ait').value; }
  const steps = ['Reading sales & orders', 'Comparing with the previous period', 'Checking payments & pending credit', 'Checking meters, stock & returns', 'Writing your summary'];
  const out = $('#aiout');
  out.innerHTML = `<div class="card ais-load"><div class="ai-orb xs"></div><div>${steps.map((s, i) => `<div class="ais-step" id="aist${i}"><span class="dot"></span>${s}…</div>`).join('')}</div></div>`;
  const anim = (async () => { for (let i = 0; i < steps.length; i++) { await new Promise(r => setTimeout(r, 330)); const e = $('#aist' + i); if (e) e.classList.add('done'); } })();
  let d; try { [d] = await Promise.all([api(`/ai/summary?from=${st.from}&to=${st.to}&lang=${st.lang}`), anim]); } catch (e) { out.innerHTML = `<div class="alert bad">${esc(e.message)}</div>`; return; }
  window._aid = d; const ur = d.lang === 'ur';
  const T = (en, u) => ur ? u : en, col = { alert: '#dc2626', watch: '#d97706', good: '#16a34a' }, lab = { alert: T('Act now', 'Fori kaam'), watch: T('Keep an eye', 'Nazar rakhein'), good: T('Going well', 'Acha chal raha') };
  out.innerHTML = `
    <div class="ais-top"><div class="card ais-score">${gauge(d.score)}<div class="ais-verdict" style="color:${d.score >= 75 ? '#16a34a' : d.score >= 55 ? '#d97706' : '#dc2626'}">${esc(d.verdict)}</div><div class="small mut">${T('Business health score', 'Karobar ki sehat ka score')}</div></div>
      <div class="card ais-narr"><div class="ais-lbl">✨ ${d.source === 'ai' ? T('Written by AI', 'AI ne likha') : T('AI summary', 'AI khulasa')} · ${dt(d.from)} – ${dt(d.to)} <span class="mut">(${T('vs', 'muqabla')} ${dt(d.prevFrom)} – ${dt(d.prevTo)})</span></div><p>${esc(d.narrative)}</p>
        <div class="ais-kpis">${d.kpis.map(([k, v, s]) => `<div><small>${esc(k)}</small><b>${esc(v)}</b><em>${esc(s)}</em></div>`).join('')}</div>
        <div class="row" style="margin-top:12px"><button class="btn" onclick="printAI()">🖨 Save PDF</button><a class="btn" target="_blank" rel="noopener" href="${wa(ME.settings.phone || '', aiWaText(d))}">📲 Share on WhatsApp</a><button class="btn" onclick="genAI(window._ais)">🔄 Regenerate</button></div></div></div>
    <div class="card" style="margin-top:14px"><h3>${T('Why this score?', 'Ye score kyun?')} <span class="small mut">${T('every point is explained', 'har point ki wajah')}</span></h3>
      ${d.comp.map(c => `<div class="ais-comp"><span>${esc(c.k)}</span><div class="pbar"><i style="width:${c.v / c.mx * 100}%;background:${c.v / c.mx >= .7 ? '#16a34a' : c.v / c.mx >= .4 ? '#f59e0b' : '#dc2626'}"></i></div><b>${c.v}/${c.mx}</b><em>${esc(c.why)}</em></div>`).join('')}</div>
    <div class="dash-h" style="margin-top:18px">${T('What the AI found', 'AI ne kya dekha')} (${d.insights.length})</div>
    <div class="ais-ins">${d.insights.map(i => `<div class="ins" style="--c:${col[i.type]}"><div class="ins-h"><span class="ins-ic">${i.icon}</span><div><span class="ins-tag">${lab[i.type]}</span><b>${esc(i.title)}</b></div></div><p>${esc(i.text)}</p>
      ${i.because.length ? `<div class="ins-why"><div class="ins-wl">${T('Because', 'Wajah')}</div>${i.because.map(b => `<div>• ${esc(b)}</div>`).join('')}</div>` : ''}
      <div class="ins-ev">${i.evidence.map(([k, v]) => `<span><small>${esc(k)}</small>${esc(String(v))}</span>`).join('')}</div></div>`).join('')}</div>
    <div class="grid g2" style="margin-top:14px"><div class="card"><h3>✅ ${T('What to do next', 'Ab kya karein')}</h3>${d.actions.length ? d.actions.map((a, i) => `<label class="ais-act"><input type="checkbox"><span>${i + 1}. ${esc(a)}</span></label>`).join('') : `<div class="mut">${T('Nothing urgent — keep going!', 'Kuch fori nahi — aise hi jari rakhein!')}</div>`}</div>
      <div class="card"><details open><summary class="b">🔍 ${T('How this summary was made', 'Ye khulasa kaise bana')}</summary><div class="small" style="margin-top:8px;line-height:1.7">${d.method.map(x => `<div>• ${esc(x)}</div>`).join('')}</div></details></div></div>`;
}
function aiWaText(d) {
  return `*${ME.settings.company} — AI summary*\n${dt(d.from)} – ${dt(d.to)}\nHealth score: ${d.score}/100 (${d.verdict})\n\n${d.narrative}\n\n${d.actions.length ? '✅ ' + d.actions.slice(0, 3).join('\n✅ ') : ''}\n\n_Powered by PokitBio_`;
}
window.printAI = () => {
  const d = window._aid; if (!d) return; const set = ME.settings, ur = d.lang === 'ur', T = (en, u) => ur ? u : en;
  const col = { alert: '#dc2626', watch: '#d97706', good: '#16a34a' };
  let el = document.getElementById('printdoc'); if (!el) { el = document.createElement('div'); el.id = 'printdoc'; document.body.appendChild(el); }
  const now = new Date().toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  el.innerHTML = `<style>@page{size:A4 portrait;margin:11mm 11mm 15mm;@bottom-right{content:"Page " counter(page) " of " counter(pages);font:8pt system-ui;color:#64748b}@bottom-center{content:"Powered by PokitBio · +92 339 6886174";font:8pt system-ui;color:#94a3b8}}</style>
    <div class="pd-head"><img src="${set.logo || '/icon.svg'}" alt=""><div class="pd-co"><div class="pd-name">${esc(set.company || '')}</div><div class="pd-addr">${esc([set.address, set.city].filter(Boolean).join(', '))}${set.phone ? ' · ☎ ' + esc(set.phone) : ''}</div></div>
      <div class="pd-meta"><div class="pd-doc">✨ ${T('AI Business Summary', 'AI Karobari Khulasa')}</div><div>${dLong(d.from)} — ${dLong(d.to)}</div><div class="pd-small">Printed ${esc(now)} · by ${esc(ME.user.name)}</div></div></div>
    <div class="pd-band" style="background:linear-gradient(90deg,#7c3aed,#2563eb)"><span>✨ ${T('AI Business Summary', 'AI Karobari Khulasa')}</span><span>${T('Health score', 'Score')}: ${d.score}/100 · ${esc(d.verdict)}</span></div>
    <div class="pd-ai-narr">${esc(d.narrative)}</div>
    <div class="pd-cards">${d.kpis.map(([k, v, s]) => `<div><small>${esc(k)}</small><b>${esc(v)}</b><div style="font-size:8pt;color:#64748b">${esc(s)}</div></div>`).join('')}</div>
    <div class="pd-sec">${T('Why this score', 'Score ki wajah')}</div><table class="pd-t"><tbody>${d.comp.map(c => `<tr><td>${esc(c.k)}</td><td class="n"><b>${c.v}</b> / ${c.mx}</td><td>${esc(c.why)}</td></tr>`).join('')}</tbody></table>
    <div class="pd-sec">${T('What the AI found', 'AI ne kya dekha')}</div>${d.insights.map(i => `<div class="pd-ins" style="border-left-color:${col[i.type]}"><b>${i.icon} ${esc(i.title)}</b><div>${esc(i.text)}</div>${i.because.length ? `<div class="pd-why">${i.because.map(b => '• ' + esc(b)).join('<br>')}</div>` : ''}</div>`).join('')}
    <div class="pd-sec">✅ ${T('What to do next', 'Ab kya karein')}</div>${d.actions.map((a, i) => `<div class="pd-act">☐ ${i + 1}. ${esc(a)}</div>`).join('') || '<div>—</div>'}
    <div class="pd-sec">${T('How this summary was made', 'Ye khulasa kaise bana')}</div><div class="pd-why">${d.method.map(x => '• ' + esc(x)).join('<br>')}</div>
    <div class="pd-foot">${T('AI summary generated from', 'Ye khulasa in ki entries se bana')}: ${esc(set.company || '')} · Powered by <b>PokitBio</b> · WhatsApp +92 339 6886174</div>`;
  document.body.classList.add('printing');
  const done = () => { document.body.classList.remove('printing'); window.removeEventListener('afterprint', done); };
  window.addEventListener('afterprint', done); setTimeout(() => window.print(), 80);
};

// ---------- reports centre ----------
const REP_LIST = [['summary', 'Operation Summary'], ['sales', 'Sale Report'], ['recovery', 'Recovery Report'], ['returns', 'Sale Return Report'], ['orders', 'Sale Order Report'],
  ['purchases', 'Purchase Report'], ['ledger', 'Party Ledger / Invoice'], ['performance', 'Customer Performance'], ['itemledger', 'Item Ledger'], ['parties', 'Parties List Report'],
  ['stock', 'Stock Report'], ['ageing', 'Receivable Ageing'], ['payables', 'Payables Report'], ['expenses', 'Expense Report'], ['riders', 'Rider Performance'], ['production', 'Production Report'], ['pl', 'Monthly Profit & Loss']];
const REP_NODATE = new Set(['parties', 'stock', 'ageing', 'payables']);
const GROUPS = [['detail', 'Detail'], ['user', 'User Wise'], ['party', 'Customer Wise'], ['item', 'Item Wise'], ['zone', 'Zone Wise'], ['category', 'Category Wise']];
window._rs = null;
const dLong = d => d ? new Date(String(d).slice(0, 10) + 'T00:00:00').toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).replace(/ /g, '-') : '';
function fmtCell(v, t) {
  if (v === null || v === undefined || v === '') return '';
  if (t === 'd') return dLong(v);
  if (t === 'rs') return (v < 0 ? '−' : '') + nf(Math.abs(v));
  if (t === 'n') return nf(v, 2);
  if (t === 'pct') return `<span class="${v < 0 ? 'red' : 'green'}">${v > 0 ? '+' : ''}${v}%</span>`;
  return esc(v);
}
function shapeReport(r, st) {
  let rows = r.rows.slice(), cols = r.cols;
  if (st.user) rows = rows.filter(x => (x.user || '') === st.user);
  if (!r.keepOrder) rows.sort((a, b) => st.sort === 'bill' ? String(a.bill || '').localeCompare(String(b.bill || ''), 'en', { numeric: true }) : String(a.day || '').localeCompare(String(b.day || '')) || String(a.bill || '').localeCompare(String(b.bill || ''), 'en', { numeric: true }));
  if (st.type !== 'detail' && !r.nogroup) {
    const key = st.type === 'item' && r.itemKey ? r.itemKey : st.type, sums = cols.filter(c => c.sum), acc = {};
    for (const x of rows) { const g = x[key] || '—'; const a = acc[g] ||= { _g: g, _n: 0 }; a._n++; sums.forEach(c => a[c.k] = (a[c.k] || 0) + (+x[c.k] || 0)); }
    const label = (r.groupLabels && r.groupLabels[st.type]) || GROUPS.find(g => g[0] === st.type)[1];
    rows = Object.values(acc).sort((a, b) => (b[sums.find(c => c.t === 'rs')?.k || sums[0]?.k] || 0) - (a[sums.find(c => c.t === 'rs')?.k || sums[0]?.k] || 0));
    cols = [{ k: '_g', l: label.replace(' Wise', '').replace('Customer', 'Customer') }, { k: '_n', l: 'Entries', t: 'n', sum: true }, ...sums];
  }
  const tot = {}; cols.filter(c => c.sum).forEach(c => tot[c.k] = rows.reduce((s, x) => s + (+x[c.k] || 0), 0));
  return { rows, cols, tot };
}
function repTable(r, st) {
  const { rows, cols, tot } = shapeReport(r, st);
  window._repShaped = { rows, cols, tot };
  if (r.needParty) return '<div class="alert info">Choose a customer or distributor above, then press <b>View Report</b>.</div>';
  return `<div class="tw"><table class="rtab"><thead><tr><th class="n">#</th>${cols.map(c => `<th class="${['rs', 'n', 'pct'].includes(c.t) ? 'n' : ''}">${esc(c.l)}</th>`).join('')}</tr></thead><tbody>
    ${rows.map((x, i) => `<tr><td class="n mut">${i + 1}</td>${cols.map(c => `<td class="${['rs', 'n', 'pct'].includes(c.t) ? 'n' : ''} ${c.t === 'rs' && x[c.k] < 0 ? 'red' : ''}">${fmtCell(x[c.k], c.t)}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${cols.length + 1}" class="mut" style="text-align:center;padding:24px">No records for these filters</td></tr>`}
    </tbody>${Object.keys(tot).length && rows.length ? `<tfoot><tr><th></th>${cols.map((c, i) => `<th class="n">${c.k in tot ? fmtCell(tot[c.k], c.t === 'pct' ? 'n' : c.t) : i === 0 ? 'Total' : ''}</th>`).join('')}</tr></tfoot>` : ''}</table></div>
    <div class="small mut" style="margin-top:6px">${rows.length} rows</div>`;
}
window.repExcel = () => {
  const s = window._repShaped, r = window._rep; if (!s) return;
  const cell = v => { const t = String(v ?? '').replace(/<[^>]+>/g, ''); return /[",\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
  const lines = [[ME.settings.company], [r.title], [REP_NODATE.has(r.key) ? 'As of ' + dLong(ME.today) : `From ${dLong(r.from)} to ${dLong(r.to)}`], [],
    s.cols.map(c => c.l), ...s.rows.map(x => s.cols.map(c => c.t === 'd' ? dLong(x[c.k]) : x[c.k])), s.cols.map((c, i) => c.k in s.tot ? s.tot[c.k] : i === 0 ? 'Total' : '')];
  const blob = new Blob(['﻿' + lines.map(l => l.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${r.title.replace(/[^\w]+/g, '_')}_${r.from}_${r.to}.csv`; document.body.appendChild(a); a.click(); a.remove();
};
PAGES.reports = async (m, arg) => {
  const [key, extra] = (arg || 'summary').split(':');
  if (key === 'pl') return PAGES._pl(m, extra);
  const meta = window._rmeta ||= await api('/rep-meta');
  const st = window._rs ||= { from: ME.today.slice(0, 8) + '01', to: ME.today, user: '', type: 'detail', sort: 'date', party: '', item: '' };
  const label = REP_LIST.find(r => r[0] === key)?.[1] || 'Report';
  const nod = REP_NODATE.has(key), grp = !['summary', 'ledger', 'itemledger', 'riders', 'performance'].includes(key);
  m.innerHTML = page('Reports', esc(ME.settings.company) + ' · ' + REP_LIST.length + ' reports') + `<div class="rep">
    <div class="rep-side card"><select class="rep-sel" onchange="location.hash='#/reports/'+this.value">${REP_LIST.map(r => `<option value="${r[0]}" ${r[0] === key ? 'selected' : ''}>${r[1]}</option>`).join('')}</select>
      <div class="rep-list">${REP_LIST.map(r => `<a href="#/reports/${r[0]}" class="${r[0] === key ? 'on' : ''}">${r[1]}</a>`).join('')}</div></div>
    <div class="rep-main card"><div class="rep-title">${label}</div>
      <form class="rep-f" id="rf">
        ${nod ? '' : `<div class="fr"><label class="f"><span>Start Date</span><input type="date" name="from" value="${st.from}"></label><label class="f"><span>End Date</span><input type="date" name="to" value="${st.to}"></label></div>
        <div class="chips" style="margin:-4px 0 10px">${[['Today', ME.today, ME.today], ['Yesterday', addD(ME.today, -1), addD(ME.today, -1)], ['Last 7 days', addD(ME.today, -6), ME.today], ['This month', ME.today.slice(0, 8) + '01', ME.today], ['Last 30 days', addD(ME.today, -29), ME.today]].map(([l, a, b]) => `<button type="button" class="chip" onclick="rq('${a}','${b}')">${l}</button>`).join('')}</div>`}
        ${key === 'ledger' ? `<label class="f"><span>Customer / distributor</span><select name="party"><option value="">— choose —</option>${meta.parties.map(p => `<option value="${p.id}" ${st.party === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>` : ''}
        ${key === 'itemledger' ? `<label class="f"><span>Item</span><select name="item"><option value="">All items (summary)</option>${meta.items.map(p => `<option value="${p.id}" ${+st.item === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>` : ''}
        ${grp || key === 'performance' ? `<label class="f"><span>User</span><select name="user"><option value="">--Select User--</option>${meta.users.map(u => `<option ${st.user === u ? 'selected' : ''}>${esc(u)}</option>`).join('')}</select></label>` : ''}
        ${grp ? `<div class="rrow"><span class="rl">Type:</span>${GROUPS.map(([v, l]) => `<label class="rad"><input type="radio" name="type" value="${v}" ${st.type === v ? 'checked' : ''}>${l}</label>`).join('')}</div>
          <div class="rrow"><span class="rl">Sort By:</span><label class="rad"><input type="radio" name="sort" value="date" ${st.sort === 'date' ? 'checked' : ''}>Datewise</label><label class="rad"><input type="radio" name="sort" value="bill" ${st.sort === 'bill' ? 'checked' : ''}>Bill No Wise</label></div>` : ''}
        <div class="row rbtns"><button type="button" class="btn" onclick="printReport()">🖨 Save PDF</button><button type="button" class="btn" onclick="repExcel()">📊 Save Excel</button><button class="btn p" type="submit">View Report</button></div>
      </form>
      <div class="rep-out" id="rout"><div class="mut">Loading…</div></div></div></div>`;
  window.rq = (a, b) => { const f = $('#rf'); f.from.value = a; f.to.value = b; f.requestSubmit(); };
  const run = async () => {
    const f = $('#rf'), fd = new FormData(f);
    for (const k of ['from', 'to', 'user', 'type', 'sort', 'party', 'item']) if (fd.has(k)) st[k] = fd.get(k);
    if (!grp) st.type = st.type || 'detail';
    const qs = new URLSearchParams({ from: st.from, to: st.to, party: st.party || '', item: st.item || '' });
    $('#rout').innerHTML = '<div class="mut">Loading…</div>';
    try {
      const r = await api(`/rep/${key}?${qs}`); r.key = key; r.title = r.title || label; window._rep = r;
      const stv = grp ? st : { ...st, type: 'detail', user: key === 'performance' ? st.user : '' }; window._repSt = { ...stv };
      $('#rout').innerHTML = `<div class="rep-head"><b>${esc(ME.settings.company)}</b><div class="rh-t">${esc(r.title)}${stv.type !== 'detail' ? ' — ' + GROUPS.find(g => g[0] === stv.type)[1] : ''}</div>
        <div class="small mut">${nod ? 'As of ' + dLong(ME.today) : `From ${dLong(r.from)} to ${dLong(r.to)}`}${stv.user ? ' · User: ' + esc(stv.user) : ''} · Printed ${dLong(ME.today)}</div></div>` + repTable(r, stv);
    } catch (e) { $('#rout').innerHTML = `<div class="alert bad">${esc(e.message)}</div>`; }
  };
  bindForm('#rf', run);
  run();
};

// ---------- boot ----------
async function boot() {
  try { ME = await api('/me'); } catch { return renderLogin(); }
  shell(); route();
}
boot();
