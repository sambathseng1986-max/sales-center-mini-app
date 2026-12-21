/* Sales Center – Telegram Mini App
   Live mode: APP_CONFIG.API_URL is set and the app is opened from Telegram.
   Demo mode: everything else; uses the embedded snapshot and this device's storage. */
{
const CFG = window.APP_CONFIG || {};
const TG = window.Telegram && window.Telegram.WebApp;
const IN_TG = !!(TG && TG.initData);
const LIVE = !!(CFG.API_URL && IN_TG);
const $ = s => document.querySelector(s);
const view = $('#view');

/* ---------- helpers ---------- */
const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (n, d = 0) => (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d });
const short = n => { const a = Math.abs(n), s = n < 0 ? '-$' : '$'; return a >= 1e6 ? s + (a / 1e6).toFixed(2) + 'M' : a >= 1e4 ? s + (a / 1e3).toFixed(1) + 'K' : s + Math.round(a).toLocaleString('en-US'); };
const pct = (n, d = 1) => (isFinite(n) ? (n * 100).toFixed(d) : '0') + '%';
const int = n => Math.round(n).toLocaleString('en-US');
const W = Math.min, X = Math.max;
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const dparse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const dlabel = s => { const d = dparse(s); return d.getDate() + ' ' + MON[d.getMonth()]; };
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const ago = t => { const s = (Date.now() - new Date(t)) / 1000; return s < 90 ? 'just now' : s < 3600 ? Math.round(s / 60) + ' min ago' : s < 86400 ? Math.round(s / 3600) + ' h ago' : Math.round(s / 86400) + ' d ago'; };
const store = {
  get(k, d) { try { const v = localStorage.getItem('sc.' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('sc.' + k, JSON.stringify(v)); return true; } catch (e) { return false; } }
};
const haptic = t => { try { TG && TG.HapticFeedback && TG.HapticFeedback.notificationOccurred(t); } catch (e) {} };
let toastTimer;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => t.hidden = true, 2800); }

const ISSUE_TYPES = ['Stock-out / low stock', 'Pricing or promotion', 'Customer complaint', 'Staffing', 'POS / system', 'Competitor activity', 'Expiry / damaged goods', 'Other'];
const STATUSES = ['Open', 'In progress', 'Resolved'];
const PRIORITIES = ['High', 'Medium', 'Low'];

/* ---------- state ---------- */
const S = { snap: null, me: null, entries: [], issues: [], tab: 'overview', prodMode: 'categories', prodLine: 'All', prodQ: '', prodLimit: 30, outSort: 'pct', teamSub: 'daily', issueFilter: 'Open', loadedAt: null, err: '' };
const canManage = () => S.me && (S.me.role === 'admin' || S.me.role === 'manager');

/* ---------- data layer ---------- */
async function api(action, data) {
  const res = await fetch(CFG.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ action, initData: TG.initData }, data || {})) });
  const j = await res.json();
  if (!j.ok) throw new Error(j.error || 'Request failed');
  return j;
}
function demoSeed() {
  const snap = S.snap, e = snap.period.end, d = dparse(e); d.setDate(d.getDate() + 1);
  const next = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const o = snap.outlets;
  const pick = i => o[i % o.length].name;
  const now = Date.now();
  return {
    entries: [0, 1, 2, 3, 4].map(i => ({ id: 'd' + i, date: next, outlet: pick(i), net: Math.round(o[i % o.length].net / snap.period.days * (0.92 + i * 0.04)), txn: Math.round(o[i % o.length].txn / snap.period.days), note: i === 1 ? 'Promotion on Wakodo drove traffic' : '', by: 'Sample staff', at: new Date(now - i * 3600e3).toISOString() })),
    issues: [
      { id: 'i1', at: new Date(now - 5 * 3600e3).toISOString(), outlet: pick(12), type: ISSUE_TYPES[0], priority: 'High', desc: 'Aptamil Stage 1 800g out of stock since Monday; customers going to other shops.', status: 'Open', owner: '', action: '', by: 'Sample staff' },
      { id: 'i2', at: new Date(now - 26 * 3600e3).toISOString(), outlet: pick(14), type: ISSUE_TYPES[1], priority: 'Medium', desc: 'Online price on BBO Exclusive lines higher than in-store; customers asking for match.', status: 'In progress', owner: 'Sample manager', action: 'Checking with pricing team', by: 'Sample staff' },
      { id: 'i3', at: new Date(now - 50 * 3600e3).toISOString(), outlet: pick(13), type: ISSUE_TYPES[3], priority: 'Low', desc: 'Only 2 cashiers on evening shift during 6–8 PM peak.', status: 'Resolved', owner: 'Sample manager', action: 'Added one part-time cashier for evenings', by: 'Sample staff' }
    ]
  };
}
async function load(quiet) {
  try {
    if (LIVE) {
      const j = await api('bootstrap');
      S.me = j.me; S.snap = j.snapshot; S.entries = j.entries || []; S.issues = j.issues || []; S.users = j.users || [];
    } else {
      S.snap = store.get('demo.snap', null) || window.DEMO_SNAPSHOT || null;
      const role = store.get('demo.role', 'admin');
      S.me = { name: 'Demo user', role, outlet: role === 'staff' ? (S.snap.outlets[0] || {}).name : '', id: 0 };
      let db = store.get('demo.db', null);
      if (!db) { db = S.snap && window.DEMO_SNAPSHOT ? demoSeed() : { entries: [], issues: [] }; store.set('demo.db', db); }
      S.entries = db.entries; S.issues = db.issues;
    }
    S.err = ''; S.loadedAt = new Date();
  } catch (e) { S.err = e.message; if (!quiet) toast(e.message); }
  render();
}
async function save(kind, payload) {
  if (LIVE) { const j = await api(kind, payload); S.entries = j.entries || S.entries; S.issues = j.issues || S.issues; if (j.users) S.users = j.users; if (j.snapshot) S.snap = j.snapshot; return; }
  if (kind === 'updateUser') throw new Error('Team members are managed in the live app.');
  const db = store.get('demo.db', { entries: [], issues: [] });
  const stamp = new Date().toISOString();
  if (kind === 'addDaily') {
    db.entries = db.entries.filter(x => !(x.date === payload.date && x.outlet === payload.outlet));
    db.entries.unshift(Object.assign({ id: 'd' + Date.now(), by: S.me.name, at: stamp }, payload));
  } else if (kind === 'addIssue') {
    db.issues.unshift(Object.assign({ id: 'i' + Date.now(), at: stamp, status: 'Open', owner: '', action: '', by: S.me.name }, payload));
  } else if (kind === 'updateIssue') {
    const it = db.issues.find(x => x.id === payload.id);
    if (it) Object.assign(it, { status: payload.status, action: payload.action, owner: S.me.name, updatedAt: stamp });
  } else if (kind === 'importSnapshot') {
    if (!store.set('demo.snap', payload.snapshot)) throw new Error('Not enough storage on this device for the demo import.');
    S.snap = payload.snapshot;
  }
  store.set('demo.db', db); S.entries = db.entries; S.issues = db.issues;
}

/* ---------- metrics ---------- */
function status(p, pace) { return p >= pace ? ['On track', 'good'] : p >= pace * 0.85 ? ['At risk', 'warn'] : ['Behind', 'bad']; }
function M() {
  const s = S.snap, P = s.period, pace = P.days / P.daysInMonth, rem = X(P.daysInMonth - P.days, 0);
  const target = s.targetTotal, net = s.totals.net, gap = X(target - net, 0), avg = net / P.days;
  const dTxn = s.daily.reduce((a, d) => a + d.txn, 0), dNet = s.daily.reduce((a, d) => a + d.net, 0);
  const live = S.entries.filter(e => e.date > P.end);
  return {
    P, pace, rem, target, net, gap, avg, pct: net / target, proj: avg * P.daysInMonth, projPct: avg * P.daysInMonth / target,
    req: rem ? gap / rem : 0, dailyTarget: target / P.daysInMonth, txn: dTxn, basket: dTxn ? dNet / dTxn : 0,
    discPct: s.totals.gross ? s.totals.disc / s.totals.gross : 0, live, liveNet: live.reduce((a, e) => a + (+e.net || 0), 0)
  };
}
function outletM(o, m) {
  const avg = o.net / m.P.days, dt = o.target / m.P.daysInMonth, gap = X(o.target - o.net, 0), req = m.rem ? gap / m.rem : 0;
  const live = m.live.filter(e => e.outlet === o.name).reduce((a, e) => a + (+e.net || 0), 0);
  return Object.assign({}, o, { pct: o.target ? o.net / o.target : 0, avg, dt, gap, req, inc: avg ? req / avg - 1 : 0, vsDaily: dt ? avg / dt : 0, proj: avg * m.P.daysInMonth, basket: o.txn ? o.net / o.txn : 0, discPct: o.gross ? o.disc / o.gross : 0, live });
}

/* ---------- small renderers ---------- */
const bar = (v, pace, cls) => `<div class="bar ${cls || ''}"><i style="width:${W(X(v, 0), 1) * 100}%"></i>${pace != null ? `<b style="left:${W(pace, 1) * 100}%"></b>` : ''}</div>`;
const kpi = (label, val, note, alert) => `<div class="kpi${alert ? ' alert' : ''}"><span>${esc(label)}</span><b>${esc(val)}</b><small>${esc(note)}</small></div>`;
const tag = ([t, c]) => `<span class="tag ${c}">${esc(t)}</span>`;
const seg = (name, opts, cur) => `<div class="seg" role="group">${opts.map(([v, l]) => `<button data-${name}="${esc(v)}" aria-pressed="${v === cur}">${esc(l)}</button>`).join('')}</div>`;

/* SVG bar chart drawn at the element's width */
function drawBars(svg) {
  const data = JSON.parse(svg.dataset.d), lines = JSON.parse(svg.dataset.l || '[]');
  const w = svg.clientWidth || 320, h = +svg.dataset.h || 180, pl = 44, pb = 22, pt = 8;
  const max = X(...data.map(d => d.v), ...lines.map(l => l.v)) * 1.08 || 1;
  const bw = (w - pl) / data.length, y = v => pt + (h - pt - pb) * (1 - v / max);
  const ticks = [0, .5, 1].map(f => max / 1.08 * f);
  let s = ticks.map(t => `<text x="${pl - 6}" y="${y(t) + 4}" text-anchor="end">${esc(short(t).replace('$', ''))}</text>`).join('');
  const every = Math.ceil(data.length / X(Math.floor((w - pl) / 34), 1));
  data.forEach((d, i) => {
    const x = pl + i * bw + bw * .14, bh = h - pb - y(d.v);
    s += `<rect class="${d.c || 'b'}" x="${x}" y="${y(d.v)}" width="${X(bw * .72, 1)}" height="${X(bh, 0)}" rx="2"><title>${esc(d.t || d.x)}: ${esc(svg.dataset.p ? int(d.v) : money(d.v))}</title></rect>`;
    if (i % every === 0) s += `<text x="${x + bw * .36}" y="${h - 6}" text-anchor="middle">${esc(d.x)}</text>`;
  });
  lines.forEach(l => { s += `<line class="${l.c || 'ln'}" x1="${pl}" x2="${w}" y1="${y(l.v)}" y2="${y(l.v)}"/><text class="${l.c === 'ln2' ? '' : 'lt'}" x="${w}" y="${y(l.v) - 4}" text-anchor="end">${esc(l.t)}</text>`; });
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`); svg.setAttribute('height', h); svg.innerHTML = s;
}
const chartRO = new ResizeObserver(es => es.forEach(e => drawBars(e.target)));
const chart = (data, lines, h, label, plain) => `<svg class="chart" role="img" aria-label="${esc(label)}" data-h="${h || 180}"${plain ? ' data-p="1"' : ''} data-d='${esc(JSON.stringify(data))}' data-l='${esc(JSON.stringify(lines || []))}'></svg>`;

/* ---------- views ---------- */
function vOverview() {
  const s = S.snap, m = M();
  const st = status(m.pct, m.pace);
  const lines = s.lines.filter(l => l.target).map(l => Object.assign({ pct: l.net / l.target }, l)).sort((a, b) => b.pct - a.pct);
  const outs = s.outlets.map(o => outletM(o, m)).sort((a, b) => b.pct - a.pct);
  const alerts = [];
  const projShort = m.target - m.proj;
  alerts.push([projShort > 0 ? 'bad' : 'good', projShort > 0 ? `At today's pace ${m.P.label} ends at ${short(m.proj)}, ${short(projShort)} short of target. Daily sales need to rise from ${short(m.avg)} to ${short(m.req)} for the last ${m.rem} days.` : `At today's pace ${m.P.label} ends at ${short(m.proj)}, above target.`]);
  lines.filter(l => l.pct < m.pace * 0.5).forEach(l => alerts.push(['bad', `${l.name} is at ${pct(l.pct)} of its target, far below the ${pct(m.pace)} pace.`]));
  outs.filter(o => o.vsDaily < 0.55).forEach(o => alerts.push(['warn', `${o.name} sells ${short(o.avg)}/day against a ${short(o.dt)} daily target (${pct(o.vsDaily, 0)}).`]));
  const open = S.issues.filter(i => i.status !== 'Resolved'), high = open.filter(i => i.priority === 'High');
  if (open.length) alerts.push([high.length ? 'bad' : 'warn', `${open.length} open sales challenge${open.length > 1 ? 's' : ''}${high.length ? `, ${high.length} high priority` : ''}.`]);
  const trend = s.daily.map(d => { const wd = dparse(d.date).getDay(); return { x: dparse(d.date).getDate(), t: dlabel(d.date) + ' ' + DOW[wd], v: d.net, c: wd === 5 || wd === 6 || wd === 0 ? 'w' : 'b' }; });

  return `
  <section class="hero">
    <p class="title">${esc(m.P.label)} sales are at ${pct(m.pct)} of target, ${m.pct >= m.pace ? 'ahead of' : 'behind'} the ${pct(m.pace)} pace</p>
    <div class="big">${esc(money(m.net))}</div>
    <div class="of">of ${esc(money(m.target))} target · ${m.P.days} of ${m.P.daysInMonth} days</div>
    <div class="track" aria-label="Progress to target"><i style="width:${W(m.pct, 1) * 100}%"></i><b style="left:${m.pace * 100}%" title="Expected pace"></b></div>
    <div class="legend"><span>${tag(st)} ${pct(m.pct)} achieved</span><span>Red mark = expected pace ${pct(m.pace)}</span></div>
  </section>
  ${m.live.length ? `<section class="banner"><b>Since the POS report:</b> staff reported ${esc(money(m.liveNet))} from ${new Set(m.live.map(e => e.outlet)).size} outlet(s) after ${esc(dlabel(m.P.end))}. With that, month to date is about ${esc(short(m.net + m.liveNet))} (${pct((m.net + m.liveNet) / m.target)}).</section>` : ''}
  <div class="kpis">
    ${kpi('Gap to target', short(m.gap), pct(1 - m.pct) + ' still to go')}
    ${kpi('Projected month-end', short(m.proj), pct(m.projPct) + ' of target', m.projPct < 1)}
    ${kpi('Required per day', short(m.req), 'now ' + short(m.avg) + '/day', m.req > m.avg)}
    ${kpi('Transactions', int(m.txn), int(m.txn / m.P.days) + ' per day')}
    ${kpi('Average basket', money(m.basket, 2), 'net sales ÷ transactions')}
    ${kpi('Discount given', short(s.totals.disc), pct(m.discPct) + ' of gross sales')}
  </div>
  <section class="card"><h2>What needs attention</h2><p class="sub">Checked against the pace for day ${m.P.days} of ${m.P.daysInMonth}</p>
    <ul class="alerts">${alerts.map(([c, t]) => `<li class="${c}">${esc(t)}</li>`).join('')}</ul></section>
  <section class="card"><h2>Daily net sales</h2><p class="sub">Weekends (Fri–Sun) in yellow · lines show daily target and the daily sales now required</p>
    ${chart(trend, [{ v: m.dailyTarget, t: 'Target ' + short(m.dailyTarget), c: 'ln2' }, { v: m.req, t: 'Required ' + short(m.req) }], 190, 'Daily net sales')}</section>
  <section class="card"><h2>Sales lines vs target</h2><p class="sub">Black mark = expected pace</p>
    <div class="rows">${lines.map(l => { const t = status(l.pct, m.pace); return `<div class="row"><div class="top"><b>${esc(l.name)}</b><em>${pct(l.pct)}</em></div>${bar(l.pct, m.pace, t[1])}<div class="meta"><span>${esc(short(l.net))} of ${esc(short(l.target))}</span><span>gap ${esc(short(X(l.target - l.net, 0)))}</span></div></div>`; }).join('')}</div></section>
  <section class="card"><h2>Outlets vs target</h2><p class="sub">Tap an outlet for its daily numbers</p>
    <div class="rows">${outs.slice(0, 6).map(oRow).join('')}</div>
    <button class="more" data-go="outlets">All ${outs.length} outlets</button></section>
  <p class="sub" style="text-align:center">POS report ${esc(dlabel(m.P.start))} – ${esc(dlabel(m.P.end))} ${m.P.year}${s.importedAt ? ' · imported ' + esc(ago(s.importedAt)) : ''}</p>`;
}
function oRow(o) {
  const m = M(), t = status(o.pct, m.pace);
  return `<div class="row tap" data-outlet="${esc(o.name)}" tabindex="0" role="button"><div class="top"><b>${esc(o.name)}</b><em>${pct(o.pct)}</em></div>${bar(o.pct, m.pace, t[1])}<div class="meta"><span>${esc(short(o.net))} of ${esc(short(o.target))}</span><span>${tag(t)}</span></div></div>`;
}
function vOutlets() {
  const m = M();
  const sorts = { pct: (a, b) => b.pct - a.pct, net: (a, b) => b.net - a.net, avg: (a, b) => b.avg - a.avg, inc: (a, b) => b.inc - a.inc };
  const outs = S.snap.outlets.map(o => outletM(o, m)).sort(sorts[S.outSort]);
  const tot = outs.reduce((a, o) => ({ net: a.net + o.net, target: a.target + o.target, txn: a.txn + o.txn }), { net: 0, target: 0, txn: 0 });
  return `${seg('osort', [['pct', '% achieved'], ['net', 'Net sales'], ['avg', 'Avg daily'], ['inc', 'Increase needed']], S.outSort)}
  <section class="card"><h2>${outs.length} outlets: ${esc(short(tot.net))} of ${esc(short(tot.target))}</h2><p class="sub">${pct(tot.net / tot.target)} achieved · pace ${pct(m.pace)} · outlet totals exclude BBO Online 01-AB</p>
    <div class="rows">${outs.map(o => S.outSort === 'pct' ? oRow(o) : `<div class="row tap" data-outlet="${esc(o.name)}" tabindex="0" role="button"><div class="top"><b>${esc(o.name)}</b><em>${S.outSort === 'net' ? esc(short(o.net)) : S.outSort === 'avg' ? esc(short(o.avg)) + '/day' : '+' + pct(o.inc, 0)}</em></div>${bar(S.outSort === 'inc' ? o.inc / 3 : S.outSort === 'avg' ? o.vsDaily : o.net / outs[0].net, null, S.outSort === 'inc' ? (o.inc > 1 ? 'bad' : 'warn') : '')}<div class="meta"><span>${S.outSort === 'inc' ? `needs ${esc(short(o.req))}/day, now ${esc(short(o.avg))}` : S.outSort === 'avg' ? `${pct(o.vsDaily, 0)} of ${esc(short(o.dt))} daily target` : pct(o.net / tot.net) + ' of outlet sales'}</span><span>${tag(status(o.pct, m.pace))}</span></div></div>`).join('')}</div></section>`;
}
function outletSheet(name) {
  const m = M(), o0 = S.snap.outlets.find(o => o.name === name); if (!o0) return;
  const o = outletM(o0, m), t = status(o.pct, m.pace);
  const ent = S.entries.filter(e => e.outlet === name).slice(0, 10), iss = S.issues.filter(i => i.outlet === name && i.status !== 'Resolved');
  openSheet(name, `
  <section class="card"><div class="top" style="display:flex;justify-content:space-between;gap:8px"><b style="font-size:28px;font-weight:800">${esc(money(o.net))}</b>${tag(t)}</div>
    <p class="sub">of ${esc(money(o.target))} target · ${pct(o.pct)} achieved · code ${esc(o.code)}</p>${bar(o.pct, m.pace, t[1])}</section>
  <div class="kpis">
    ${kpi('Avg daily sales', short(o.avg), pct(o.vsDaily, 0) + ' of daily target')}
    ${kpi('Daily target', short(o.dt), 'monthly ÷ ' + m.P.daysInMonth + ' days')}
    ${kpi('Required per day', short(o.req), (o.inc > 0 ? '+' : '') + pct(o.inc, 0) + ' vs now', o.inc > 0.5)}
    ${kpi('Gap to target', short(o.gap), m.rem + ' days left')}
    ${kpi('Projected month-end', short(o.proj), pct(o.proj / o.target) + ' of target', o.proj < o.target)}
    ${kpi('Avg basket', money(o.basket, 2), int(o.txn) + ' transactions')}
    ${kpi('Discount', short(o.disc), pct(o.discPct) + ' of gross')}
    ${o.live ? kpi('Reported since POS', short(o.live), 'by outlet staff') : ''}
  </div>
  <section class="card"><h2>Daily close reports</h2>${ent.length ? `<div class="scroll"><table><tr><th>Date</th><th>Net sales</th><th>Txn</th><th>By</th></tr>${ent.map(e => `<tr><td>${esc(dlabel(e.date))}</td><td>${esc(money(+e.net))}</td><td>${esc(int(+e.txn || 0))}</td><td>${esc(e.by)}</td></tr>`).join('')}</table></div>` : '<p class="empty">No reports yet.</p>'}</section>
  <section class="card"><h2>Open challenges</h2>${iss.length ? `<div class="list">${iss.map(issueCard).join('')}</div>` : '<p class="empty">None open.</p>'}</section>`);
}

function vProducts() {
  const s = S.snap, q = S.prodQ.toLowerCase(), L = S.prodLine;
  let items, total = s.totals.net;
  if (L !== 'All') total = (s.lines.find(l => l.name === L) || { net: 0 }).net || 1;
  if (S.prodMode === 'categories') {
    if (L === 'All') items = s.categories;
    else { const bl = new Set(s.brands.filter(b => b.line === L).map(b => b.name)); const agg = {}; s.catBrand.forEach(([c, b, n, qt, d]) => { if (!bl.has(b)) return; const a = agg[c] || (agg[c] = { name: c, net: 0, qty: 0, disc: 0 }); a.net += n; a.qty += qt; a.disc += d; }); items = Object.values(agg).sort((a, b) => b.net - a.net); }
  } else if (S.prodMode === 'brands') items = s.brands.filter(b => L === 'All' || b.line === L);
  else items = s.products.filter(p => L === 'All' || p.l === L).map(p => ({ name: p.d, net: p.net, qty: p.qty, disc: p.disc, sub: p.b + ' · ' + p.c }));
  if (q) items = items.filter(i => (i.name + ' ' + (i.sub || '')).toLowerCase().includes(q));
  const max = items.length ? items[0].net : 1;
  const shown = items.slice(0, S.prodLimit);
  const lines = ['All'].concat(s.lines.map(l => l.name));
  return `${seg('pmode', [['categories', 'Categories'], ['brands', 'Brands'], ['products', 'Products']], S.prodMode)}
  <div class="chips">${lines.map(l => `<button data-pline="${esc(l)}" aria-pressed="${l === L}">${esc(l === 'All' ? 'All sales lines' : l)}</button>`).join('')}</div>
  <input type="search" id="pq" placeholder="Search ${esc(S.prodMode)}" value="${esc(S.prodQ)}" aria-label="Search">
  <section class="card" style="margin-top:12px"><h2>${S.prodMode === 'products' ? 'Top products' : 'Top ' + S.prodMode} by net sales</h2>
    <p class="sub">${items.length} ${esc(S.prodMode)}${L !== 'All' ? ' in ' + esc(L) : ''} · share of ${esc(short(total))}${S.prodMode === 'products' ? ' · the app keeps the best sellers, not every SKU' : ''}</p>
    <div class="rows" id="plist">${shown.map(i => `<div class="row${S.prodMode !== 'products' ? ' tap' : ''}" ${S.prodMode === 'categories' ? `data-cat="${esc(i.name)}"` : S.prodMode === 'brands' ? `data-brand="${esc(i.name)}"` : ''} ${S.prodMode !== 'products' ? 'tabindex="0" role="button"' : ''}><div class="top"><b>${esc(i.name)}</b><em>${esc(short(i.net))}</em></div>${bar(i.net / max)}<div class="meta"><span>${i.sub ? esc(i.sub) + ' · ' : ''}${pct(i.net / total)} share</span><span>${esc(int(i.qty))} units · disc ${esc(short(i.disc))}</span></div></div>`).join('') || '<p class="empty">Nothing matches.</p>'}</div>
    ${items.length > shown.length ? `<button class="more" id="pmore">Show more (${items.length - shown.length} left)</button>` : ''}</section>`;
}
function catSheet(cat) {
  const s = S.snap, rows = s.catBrand.filter(r => r[0] === cat), tot = rows.reduce((a, r) => a + r[2], 0), c = s.categories.find(x => x.name === cat) || {};
  const prods = s.products.filter(p => p.c === cat).slice(0, 10);
  openSheet(cat, `<div class="kpis">${kpi('Net sales', short(tot), pct(tot / s.totals.net) + ' of store')}${kpi('Units', int(c.qty || 0), rows.length + ' brands')}${kpi('Discount', short(c.disc || 0), pct(c.gross ? c.disc / c.gross : 0) + ' of gross')}</div>
  <section class="card"><h2>Brands in ${esc(cat)}</h2><div class="rows">${rows.slice(0, 40).map(r => `<div class="row"><div class="top"><b>${esc(r[1])}</b><em>${esc(short(r[2]))}</em></div>${bar(r[2] / rows[0][2])}<div class="meta"><span>${pct(r[2] / tot)} of category</span><span>${esc(int(r[3]))} units</span></div></div>`).join('')}</div></section>
  ${prods.length ? `<section class="card"><h2>Best-selling products</h2>${prodTable(prods)}</section>` : ''}`);
}
function brandSheet(brand) {
  const s = S.snap, b = s.brands.find(x => x.name === brand) || {}, rows = s.catBrand.filter(r => r[1] === brand);
  const prods = s.products.filter(p => p.b === brand).slice(0, 10);
  openSheet(brand, `<div class="kpis">${kpi('Net sales', short(b.net || 0), pct((b.net || 0) / s.totals.net) + ' of store')}${kpi('Units', int(b.qty || 0), 'avg ' + money(b.qty ? b.net / b.qty : 0, 2) + '/unit')}${kpi('Sales line', b.line || '', 'discount ' + short(b.disc || 0))}</div>
  <section class="card"><h2>By category</h2><div class="rows">${rows.map(r => `<div class="row"><div class="top"><b>${esc(r[0])}</b><em>${esc(short(r[2]))}</em></div>${bar(r[2] / rows[0][2])}<div class="meta"><span>${esc(int(r[3]))} units</span><span>disc ${esc(short(r[4]))}</span></div></div>`).join('')}</div></section>
  ${prods.length ? `<section class="card"><h2>Best-selling products</h2>${prodTable(prods)}</section>` : ''}`);
}
const prodTable = ps => `<div class="list">${ps.map(p => `<div class="item"><div class="h"><b style="font-size:14px">${esc(p.d)}</b><b>${esc(short(p.net))}</b></div><small>${esc(int(p.qty))} units · avg ${esc(money(p.qty ? p.net / p.qty : 0, 2))} · ${esc(p.l)}</small></div>`).join('')}</div>`;

function vTrends() {
  const s = S.snap, m = M();
  const days = s.daily.map(d => Object.assign({ wd: dparse(d.date).getDay() }, d));
  const isWE = wd => wd === 5 || wd === 6 || wd === 0;
  const grp = f => { const g = days.filter(f); const n = g.reduce((a, d) => a + d.net, 0), t = g.reduce((a, d) => a + d.txn, 0); return { days: g.length, net: n, avg: g.length ? n / g.length : 0, txn: g.length ? t / g.length : 0, basket: t ? n / t : 0 }; };
  const we = grp(d => isWE(d.wd)), wk = grp(d => !isWE(d.wd));
  const dow = [1, 2, 3, 4, 5, 6, 0].map(i => Object.assign({ name: DOW[i] }, grp(d => d.wd === i)));
  const dmax = X(...dow.map(d => d.avg), 1);
  const hrs = s.hourly.map(h => Object.assign({ avg: h.net / m.P.days }, h));
  const sorted = hrs.slice().sort((a, b) => b.avg - a.avg), top = sorted.slice(0, 3).map(h => h.h), low = sorted.slice(-3).map(h => h.h);
  const hl = h => { const a = h % 12 || 12; return a + (h < 12 ? 'a' : 'p'); };
  const hTot = hrs.reduce((a, h) => a + h.net, 0);
  const parts = [['Morning', '7 AM – 12 PM', h => h.h < 12], ['Afternoon', '12 PM – 5 PM', h => h.h >= 12 && h.h < 17], ['Evening', '5 PM – 10 PM', h => h.h >= 17]].map(([n, r, f]) => { const g = hrs.filter(f), net = g.reduce((a, h) => a + h.net, 0), t = g.reduce((a, h) => a + h.txn, 0); return { n, r, net, t, basket: t ? net / t : 0 }; });
  const peak = sorted[0];
  return `
  <section class="card"><h2>Weekends sell ${pct(wk.avg ? we.avg / wk.avg - 1 : 0, 0)} more per day than weekdays</h2><p class="sub">Weekend = Fri–Sun, as in the dashboard template</p>
    <div class="scroll"><table><tr><th>Day type</th><th>Days</th><th>Avg/day</th><th>Txn/day</th><th>Basket</th></tr>
    ${[['Weekend', we], ['Weekday', wk]].map(([n, g]) => `<tr><td>${n}</td><td>${g.days}</td><td>${esc(short(g.avg))}</td><td>${esc(int(g.txn))}</td><td>${esc(money(g.basket, 2))}</td></tr>`).join('')}</table></div></section>
  <section class="card"><h2>Average daily sales by day of week</h2><div class="rows">${dow.filter(d => d.days).map(d => `<div class="row"><div class="top"><b>${d.name}</b><em>${esc(short(d.avg))}</em></div>${bar(d.avg / dmax, null, isWE(DOW.indexOf(d.name)) ? 'warn' : '')}<div class="meta"><span>${d.days} day(s) · ${esc(int(d.txn))} txn/day</span><span>basket ${esc(money(d.basket, 2))}</span></div></div>`).join('')}</div></section>
  ${peak ? `<section class="card"><h2>Peak hour is ${hl(peak.h)}m–${hl(peak.h + 1)}m at ${esc(short(peak.avg))} a day</h2><p class="sub">Average net sales per day in each hour · green = top 3, red = slowest 3</p>
    ${chart(hrs.map(h => ({ x: hl(h.h), t: hl(h.h) + 'm', v: h.avg, c: top.includes(h.h) ? 'hi' : low.includes(h.h) ? 'lo' : 'b' })), [], 180, 'Sales by hour')}</section>
  <section class="card"><h2>Sales by daypart</h2><div class="rows">${parts.map(p => `<div class="row"><div class="top"><b>${p.n} <span style="font-weight:500;color:var(--hint)">${p.r}</span></b><em>${pct(p.net / hTot, 0)}</em></div>${bar(p.net / hTot)}<div class="meta"><span>${esc(short(p.net / m.P.days))}/day · ${esc(int(p.t))} txn</span><span>basket ${esc(money(p.basket, 2))}</span></div></div>`).join('')}</div></section>` : ''}
  <section class="card"><h2>Daily transactions</h2>${chart(days.map(d => ({ x: dparse(d.date).getDate(), t: dlabel(d.date) + ' (' + int(d.txn) + ' txn)', v: d.txn, c: isWE(d.wd) ? 'w' : 'b' })), [], 150, 'Daily transactions', true)}</section>`;
}

/* Team: daily close reports + challenges */
function vTeam() {
  return `${seg('tsub', [['daily', 'Daily close'], ['issues', 'Challenges']], S.teamSub)}${S.teamSub === 'daily' ? vDaily() : vIssues()}`;
}
const outletOptions = (sel, any) => (any ? `<option value="">${esc(any)}</option>` : '') + S.snap.outlets.map(o => `<option${o.name === sel ? ' selected' : ''}>${esc(o.name)}</option>`).join('');
function vDaily() {
  const mine = S.me.role === 'staff' && S.me.outlet;
  const list = S.entries.slice(0, 40);
  const td = today(), done = new Set(S.entries.filter(e => e.date === td).map(e => e.outlet));
  return `<section class="card"><h2>Send today's close</h2><p class="sub">One report per outlet per day; sending again replaces it.</p>
    <form id="fdaily">
      <label class="f">Outlet<select id="d_outlet" ${mine ? 'disabled' : ''}>${outletOptions(mine ? S.me.outlet : '')}</select></label>
      <div class="grid2"><label class="f">Date<input type="date" id="d_date" value="${td}" required></label>
      <label class="f">Transactions<input type="number" id="d_txn" inputmode="numeric" min="0" step="1" placeholder="0"></label></div>
      <label class="f">Net sales ($)<input type="number" id="d_net" inputmode="decimal" min="0" step="0.01" placeholder="0.00" required></label>
      <label class="f">Note (what helped or hurt sales)<textarea id="d_note" maxlength="500" placeholder="Promotion, stock issue, weather…"></textarea></label>
      <button class="btn" type="submit">Send report</button></form></section>
  ${canManage() ? `<section class="card"><h2>${done.size} of ${S.snap.outlets.length} outlets reported today</h2><p class="sub">Waiting on: ${esc(S.snap.outlets.filter(o => !done.has(o.name)).map(o => o.name).join(', ') || 'nobody')}</p></section>` : ''}
  <section class="card"><h2>Recent reports</h2>${list.length ? `<div class="scroll"><table><tr><th>Outlet</th><th>Date</th><th>Net sales</th><th>Txn</th></tr>${list.map(e => `<tr title="${esc(e.note || '')}"><td>${esc(e.outlet)}</td><td>${esc(dlabel(e.date))}</td><td>${esc(money(+e.net))}</td><td>${esc(int(+e.txn || 0))}</td></tr>`).join('')}</table></div>` : '<p class="empty">No reports yet.</p>'}</section>`;
}
function issueCard(i) {
  const pc = { High: 'bad', Medium: 'warn', Low: 'mute' }[i.priority] || 'mute', sc = { Open: 'bad', 'In progress': 'warn', Resolved: 'good' }[i.status] || 'mute';
  return `<div class="item"><div class="h"><b>${esc(i.type)}</b><span>${tag([i.priority, pc])} ${tag([i.status, sc])}</span></div>
    <p>${esc(i.desc)}</p>${i.action ? `<p><b>Action:</b> ${esc(i.action)}${i.owner ? ' (' + esc(i.owner) + ')' : ''}</p>` : ''}
    <small>${esc(i.outlet)} · ${esc(i.by)} · ${esc(ago(i.at))}</small>
    ${canManage() && i.status !== 'Resolved' ? `<div class="grid2" style="margin-top:8px"><select id="st_${esc(i.id)}" aria-label="Status">${STATUSES.map(s => `<option${s === i.status ? ' selected' : ''}>${s}</option>`).join('')}</select><input type="text" id="ac_${esc(i.id)}" placeholder="Action taken" value="${esc(i.action || '')}" aria-label="Action taken"></div><button class="btn small" style="margin-top:8px" data-upd="${esc(i.id)}">Update</button>` : ''}</div>`;
}
function vIssues() {
  const mine = S.me.role === 'staff' && S.me.outlet;
  const list = S.issues.filter(i => S.issueFilter === 'All' || i.status === S.issueFilter);
  const count = s => S.issues.filter(i => i.status === s).length;
  return `<section class="card"><h2>Report a sales challenge</h2><p class="sub">Stock-outs, pricing, complaints, staffing: anything that is costing sales. Managers see it at once.</p>
    <form id="fissue">
      <div class="grid2"><label class="f">Outlet<select id="i_outlet" ${mine ? 'disabled' : ''}>${outletOptions(mine ? S.me.outlet : '')}</select></label>
      <label class="f">Priority<select id="i_pri">${PRIORITIES.map(p => `<option${p === 'Medium' ? ' selected' : ''}>${p}</option>`).join('')}</select></label></div>
      <label class="f">Type<select id="i_type">${ISSUE_TYPES.map(t => `<option>${esc(t)}</option>`).join('')}</select></label>
      <label class="f">What is happening?<textarea id="i_desc" maxlength="800" required placeholder="Which product or customer, since when, how much it affects sales"></textarea></label>
      <button class="btn" type="submit">Send</button></form></section>
  <div class="chips">${['Open', 'In progress', 'Resolved', 'All'].map(s => `<button data-ifil="${s}" aria-pressed="${s === S.issueFilter}">${s}${s !== 'All' ? ' (' + count(s) + ')' : ''}</button>`).join('')}</div>
  <div class="list">${list.map(issueCard).join('') || '<p class="empty">Nothing here.</p>'}</div>`;
}

/* account / data sheet */
function accountSheet() {
  const s = S.snap, me = S.me;
  if (!s) return;
  openSheet('Account and data', `${me.role === 'admin' && LIVE ? teamMembers() : ''}
  <section class="card"><h2>${esc(me.name)}</h2><p class="sub">Role: ${esc(me.role)}${me.outlet ? ' · ' + esc(me.outlet) : ''}${me.id ? ' · Telegram ID ' + esc(me.id) : ''}</p>
    ${LIVE ? `<p class="sub">Connected to the team database. Data refreshes every minute while the app is open.</p>` : `<p class="sub">Demo mode: sample data from the December dashboard workbook. Reports and challenges you add stay on this device.${CFG.API_URL && !IN_TG ? ' Open the app from the Telegram bot to use live data.' : ''}</p>
    <label class="f">Preview as<select id="demo_role">${['admin', 'manager', 'staff'].map(r => `<option${r === me.role ? ' selected' : ''}>${r}</option>`).join('')}</select></label>
    <button class="btn ghost" id="demo_reset">Reset demo data</button>`}</section>
  <section class="card"><h2>Sales data</h2><p class="sub">POS period ${esc(s.period.start)} to ${esc(s.period.end)} · ${esc(int(s.totals.skus))} SKU rows · ${s.outlets.length} outlets${s.source ? '<br>File: ' + esc(s.source) : ''}${s.importedAt ? '<br>Imported ' + esc(ago(s.importedAt)) : ''}</p>
    ${canManage() ? `<p class="sub">To update, paste the new POS exports into the dashboard workbook as usual, save it, then choose it here.</p>
    <label class="btn" style="display:grid;place-items:center" for="xfile">Upload dashboard workbook (.xlsx)</label><input type="file" id="xfile" accept=".xlsx,.xlsm,.xls" hidden>
    <p class="sub" id="xstat" style="margin-top:8px"></p>` : '<p class="sub">Managers upload new POS data.</p>'}</section>`);
}
function teamMembers() {
  const us = (S.users || []).slice().sort((a, b) => (a.active - b.active) || a.name.localeCompare(b.name));
  const pend = us.filter(u => !u.active).length;
  return `<section class="card"><h2>Team members</h2><p class="sub">${pend ? pend + ' waiting for approval. ' : ''}New people appear here when they first open the app. Choose a role (and outlet for staff), tick Active, then Save.</p>
  <div class="list">${us.map(u => `<div class="item"><div class="h"><b>${esc(u.name)}</b>${tag(u.active ? ['Active', 'good'] : ['Waiting', 'warn'])}</div><small>Telegram ID ${esc(u.id)}</small>
    <div class="grid2" style="margin-top:8px"><select id="ur_${esc(u.id)}" aria-label="Role"><option value="">No access</option>${['staff', 'manager', 'admin'].map(r => `<option${r === u.role ? ' selected' : ''}>${r}</option>`).join('')}</select>
    <select id="uo_${esc(u.id)}" aria-label="Outlet"><option value="">All outlets</option>${S.snap.outlets.map(o => `<option${o.name === u.outlet ? ' selected' : ''}>${esc(o.name)}</option>`).join('')}</select></div>
    <div class="h" style="margin-top:8px"><label style="display:flex;gap:8px;align-items:center;font-size:14px;min-height:44px"><input type="checkbox" id="ua_${esc(u.id)}"${u.active ? ' checked' : ''} style="width:20px;height:20px"> Active</label><button class="btn small" data-usave="${esc(u.id)}">Save</button></div></div>`).join('') || '<p class="empty">Nobody yet.</p>'}</div></section>`;
}
async function importFile(file) {
  const st = $('#xstat'); st.textContent = 'Reading ' + file.name + '…';
  try {
    if (!window.XLSX) await new Promise((ok, no) => { const sc = document.createElement('script'); sc.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'; sc.onload = ok; sc.onerror = () => no(new Error('Could not load the Excel reader.')); document.head.appendChild(sc); });
    const wb = window.XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: false });
    const snap = window.buildSnapshot(window.XLSX, wb, { fileName: file.name });
    st.textContent = `Read ${int(snap.totals.skus)} products, ${snap.outlets.length} outlets for ${snap.period.start} to ${snap.period.end}. Saving…`;
    await save('importSnapshot', { snapshot: snap });
    haptic('success'); toast('Sales data updated'); closeSheet(); render();
    if (snap.warnings.length) toast('Imported with notes: ' + snap.warnings.join('; '));
  } catch (e) { haptic('error'); st.textContent = 'Import failed: ' + e.message; }
}

/* ---------- sheet (detail panel) ---------- */
function openSheet(title, html) {
  const sh = $('#sheet');
  sh.innerHTML = `<div class="panel" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="ph"><h2>${esc(title)}</h2><button class="x" data-close aria-label="Close">×</button></div>${html}</div>`;
  sh.hidden = false; document.body.style.overflow = 'hidden';
  sh.querySelectorAll('svg.chart').forEach(c => chartRO.observe(c));
  if (TG && TG.BackButton) { TG.BackButton.show(); }
}
function closeSheet() { const sh = $('#sheet'); sh.hidden = true; sh.innerHTML = ''; document.body.style.overflow = ''; if (TG && TG.BackButton) TG.BackButton.hide(); }

/* ---------- render & routing ---------- */
const VIEWS = { overview: vOverview, outlets: vOutlets, products: vProducts, trends: vTrends, team: vTeam };
function render() {
  if (!S.snap) {
    $('#period').textContent = 'No sales data yet';
    $('#who').textContent = S.me ? S.me.name.split(' ')[0] : '';
    view.innerHTML = S.err ? `<div class="loading">${esc(S.err)}</div>` : !S.me ? '<div class="loading">Loading sales data…</div>' :
      `<section class="card" style="margin-top:12px"><h2>No sales data yet</h2>${canManage() ? `<p class="sub">${LIVE ? '' : 'This copy is not connected to the team database yet, so an upload stays on this device. '}Choose the saved dashboard workbook (.xlsx) to load the sales figures.</p>
      <label class="btn" style="display:grid;place-items:center" for="xfile">Upload dashboard workbook (.xlsx)</label><input type="file" id="xfile" accept=".xlsx,.xlsm,.xls" hidden><p class="sub" id="xstat" style="margin-top:8px"></p>` : '<p class="sub">A manager needs to upload the dashboard workbook first.</p>'}</section>`;
    return;
  }
  $('#period').textContent = `${S.snap.period.label} · ${dlabel(S.snap.period.start)}–${dlabel(S.snap.period.end)}`;
  $('#who').textContent = S.me ? S.me.name.split(' ')[0] : '';
  $('#live').className = 'dot' + (LIVE && !S.err ? '' : ' off');
  document.querySelectorAll('nav#tabs a').forEach(a => a.setAttribute('aria-current', a.dataset.tab === S.tab ? 'page' : 'false'));
  const banner = !LIVE ? `<p class="banner">${window.DEMO_SNAPSHOT ? 'Demo with the December dashboard data' : 'Not connected to the team database: data stays on this device'}${CFG.API_URL ? ' · open from the Telegram bot for live data' : ''}. Tap your name above to switch role or upload a workbook.</p>` : S.err ? `<p class="banner">Could not refresh: ${esc(S.err)}</p>` : '';
  view.innerHTML = banner + VIEWS[S.tab]();
  view.querySelectorAll('svg.chart').forEach(c => chartRO.observe(c));
}
function route() { const h = location.hash.slice(1); S.tab = VIEWS[h] ? h : 'overview'; window.scrollTo(0, 0); render(); }

/* ---------- events ---------- */
document.addEventListener('click', async e => {
  const t = e.target.closest('button,[data-outlet],[data-cat],[data-brand],[data-go],[data-close],#acct');
  if (!t) { if (e.target.id === 'sheet') closeSheet(); return; }
  const d = t.dataset;
  if (t.id === 'acct') return accountSheet();
  if (d.close != null) return closeSheet();
  if (d.go) { location.hash = d.go; return; }
  if (d.outlet) return outletSheet(d.outlet);
  if (d.cat) return catSheet(d.cat);
  if (d.brand) return brandSheet(d.brand);
  if (d.osort) { S.outSort = d.osort; return render(); }
  if (d.pmode) { S.prodMode = d.pmode; S.prodLimit = 30; return render(); }
  if (d.pline) { S.prodLine = d.pline; S.prodLimit = 30; return render(); }
  if (t.id === 'pmore') { S.prodLimit += 50; return render(); }
  if (d.tsub) { S.teamSub = d.tsub; return render(); }
  if (d.ifil) { S.issueFilter = d.ifil; return render(); }
  if (t.id === 'demo_reset') { store.set('demo.db', null); store.set('demo.snap', null); closeSheet(); toast('Demo data reset'); return load(); }
  if (d.usave) {
    const id = d.usave, q = x => $('#' + x + '_' + CSS.escape(id));
    t.disabled = true;
    try { await save('updateUser', { id, role: q('ur').value, outlet: q('uo').value, active: q('ua').checked }); haptic('success'); toast('Saved'); accountSheet(); }
    catch (err) { haptic('error'); toast(err.message); t.disabled = false; }
    return;
  }
  if (d.upd) {
    t.disabled = true;
    try { await save('updateIssue', { id: d.upd, status: $('#st_' + CSS.escape(d.upd)).value, action: $('#ac_' + CSS.escape(d.upd)).value.trim() }); haptic('success'); toast('Challenge updated'); render(); }
    catch (err) { haptic('error'); toast(err.message); t.disabled = false; }
  }
});
document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[role=button]')) { e.preventDefault(); e.target.click(); } if (e.key === 'Escape' && !$('#sheet').hidden) closeSheet(); });
document.addEventListener('input', e => {
  if (e.target.id === 'pq') { S.prodQ = e.target.value; S.prodLimit = 30; const pos = e.target.selectionStart; render(); const q = $('#pq'); q.focus(); try { q.setSelectionRange(pos, pos); } catch (x) {} }
});
document.addEventListener('change', e => {
  if (e.target.id === 'demo_role') { store.set('demo.role', e.target.value); closeSheet(); load(); toast('Previewing as ' + e.target.value); }
  if (e.target.id === 'xfile' && e.target.files[0]) importFile(e.target.files[0]);
});
document.addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.target, btn = f.querySelector('button[type=submit]'); btn.disabled = true;
  try {
    if (f.id === 'fdaily') {
      const net = parseFloat($('#d_net').value);
      if (!(net >= 0)) throw new Error('Enter net sales');
      await save('addDaily', { outlet: $('#d_outlet').value, date: $('#d_date').value, net, txn: parseInt($('#d_txn').value || '0', 10), note: $('#d_note').value.trim() });
      toast('Report sent');
    } else if (f.id === 'fissue') {
      const desc = $('#i_desc').value.trim(); if (!desc) throw new Error('Describe the challenge');
      await save('addIssue', { outlet: $('#i_outlet').value, priority: $('#i_pri').value, type: $('#i_type').value, desc });
      toast('Challenge sent to managers');
    }
    haptic('success'); render();
  } catch (err) { haptic('error'); toast(err.message); btn.disabled = false; }
});
window.addEventListener('hashchange', route);
document.addEventListener('visibilitychange', () => { if (LIVE && document.visibilityState === 'visible' && Date.now() - (S.loadedAt || 0) > 30e3) load(true); });
if (LIVE) setInterval(() => { if (document.visibilityState === 'visible' && $('#sheet').hidden && !document.activeElement.matches('input,textarea,select')) load(true); }, 60e3);

/* ---------- boot ---------- */
if (IN_TG) {
  try {
    TG.ready(); TG.expand();
    document.documentElement.dataset.theme = TG.colorScheme === 'dark' ? 'dark' : 'light';
    TG.onEvent('themeChanged', () => { document.documentElement.dataset.theme = TG.colorScheme === 'dark' ? 'dark' : 'light'; });
    TG.BackButton.onClick(closeSheet);
    if (TG.setHeaderColor) TG.setHeaderColor('secondary_bg_color');
  } catch (e) {}
}
route();
load();
}
