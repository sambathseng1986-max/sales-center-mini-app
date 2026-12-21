/**
 * Sales Center – backend for the Telegram Mini App (Google Apps Script).
 * Bind this script to a Google Sheet (Extensions → Apps Script), set the
 * Script properties below, run setup() once, then deploy as a Web app.
 *
 * Script properties (Project Settings → Script properties):
 *   BOT_TOKEN       required. From @BotFather.
 *   WEBAPP_URL      required for setupBot(). The https address where index.html is hosted.
 *   REPORT_CHAT_ID  optional. Telegram group/chat id that gets alerts and the daily summary.
 */

const SHEETS = {
  Users: ['telegram_id', 'name', 'role', 'outlet', 'active', 'added_at'],
  Daily: ['id', 'date', 'outlet', 'net', 'txn', 'note', 'by', 'by_id', 'at'],
  Issues: ['id', 'at', 'outlet', 'type', 'priority', 'desc', 'status', 'owner', 'action', 'by', 'by_id', 'updated_at'],
  Snapshot: ['chunk'],
  Log: ['at', 'telegram_id', 'name', 'action', 'detail']
};
const ROLES = ['admin', 'manager', 'staff'];
const prop = k => PropertiesService.getScriptProperties().getProperty(k) || '';
const ss = () => SpreadsheetApp.getActive();

/* ---------------- setup ---------------- */
function setup() {
  Object.keys(SHEETS).forEach(name => {
    let sh = ss().getSheetByName(name);
    if (!sh) sh = ss().insertSheet(name);
    if (sh.getLastRow() === 0) sh.appendRow(SHEETS[name]);
    sh.setFrozenRows(1);
  });
  const u = ss().getSheetByName('Users');
  u.getRange('C2:C1000').setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(ROLES, true).build());
  u.getRange('E2:E1000').setDataValidation(SpreadsheetApp.newDataValidation().requireCheckbox().build());
}

/** Sets the bot's menu button to open the Mini App and adds bot commands. */
function setupBot() {
  if (!prop('WEBAPP_URL')) throw new Error('Set the WEBAPP_URL script property first.');
  tg('setChatMenuButton', { menu_button: { type: 'web_app', text: 'Sales', web_app: { url: prop('WEBAPP_URL') } } });
  tg('setMyCommands', { commands: [{ command: 'start', description: 'Open Sales Center' }] });
}

/** Sends the daily summary every evening at about 9 PM (script time zone). */
function installTriggers() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'sendDailySummary').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('sendDailySummary').timeBased().everyDays(1).atHour(21).create();
}

/* ---------------- web app ---------------- */
function doGet() { return out({ ok: true, app: 'Sales Center API' }); }

function doPost(e) {
  try {
    const req = JSON.parse(e.postData.contents);
    const me = auth(req.initData);
    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      switch (req.action) {
        case 'bootstrap': return out(Object.assign({ ok: true, me, snapshot: readSnapshot(), users: me.role === 'admin' ? users() : undefined }, lists()));
        case 'updateUser': need(me, 'admin'); updateUser(me, req); return out({ ok: true, users: users() });
        case 'addDaily': addDaily(me, req); break;
        case 'addIssue': addIssue(me, req); break;
        case 'updateIssue': need(me, 'manager'); updateIssue(me, req); break;
        case 'importSnapshot': need(me, 'manager'); writeSnapshot(req.snapshot); log(me, 'importSnapshot', req.snapshot.period.start + '..' + req.snapshot.period.end); return out(Object.assign({ ok: true, snapshot: readSnapshot() }, lists()));
        default: throw new Error('Unknown action');
      }
    } finally { lock.releaseLock(); }
    return out(Object.assign({ ok: true }, lists()));
  } catch (err) {
    return out({ ok: false, error: String(err && err.message || err) });
  }
}
const out = o => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
const need = (me, role) => { if (me.role !== 'admin' && !(role === 'manager' && me.role === 'manager')) throw new Error('Only managers can do this.'); };

/* ---------------- Telegram auth ---------------- */
function auth(initData) {
  if (!initData) throw new Error('Open the app from the Telegram bot.');
  const token = prop('BOT_TOKEN');
  if (!token) throw new Error('BOT_TOKEN is not set on the server.');
  const pairs = initData.split('&').map(p => { const i = p.indexOf('='); return [p.slice(0, i), decodeURIComponent(p.slice(i + 1).replace(/\+/g, ' '))]; });
  const data = {}; pairs.forEach(([k, v]) => data[k] = v);
  const check = pairs.filter(([k]) => k !== 'hash').map(([k, v]) => k + '=' + v).sort().join('\n');
  const bytes = s => Utilities.newBlob(s).getBytes();
  const secret = Utilities.computeHmacSha256Signature(bytes(token), bytes('WebAppData'));
  const hex = Utilities.computeHmacSha256Signature(bytes(check), secret).map(b => ('0' + (b & 255).toString(16)).slice(-2)).join('');
  if (hex !== data.hash) throw new Error('Could not verify Telegram sign-in.');
  if (Date.now() / 1000 - Number(data.auth_date) > 7 * 86400) throw new Error('Session expired: close and reopen the app.');
  const tu = JSON.parse(data.user || '{}');
  const name = [tu.first_name, tu.last_name].filter(Boolean).join(' ') || tu.username || String(tu.id);

  const sh = ss().getSheetByName('Users');
  const rows = sh.getDataRange().getValues().slice(1).filter(x => String(x[0]).trim()); // ignore blank checkbox rows
  if (!rows.length) { // the first person to open the app becomes admin
    sh.getRange(2, 1, 1, 6).setValues([[String(tu.id), name, 'admin', '', true, new Date()]]);
    return { id: tu.id, name, role: 'admin', outlet: '' };
  }
  const r = rows.find(x => String(x[0]).trim() === String(tu.id));
  if (!r) { // first visit: record an access request and tell the admins
    const label = name + (tu.username ? ' (@' + tu.username + ')' : '');
    sh.getRange(firstEmptyRow(sh), 1, 1, 6).setValues([[String(tu.id), label, '', '', false, new Date()]]);
    rows.filter(x => String(x[2]) === 'admin' && x[4] !== false).forEach(a => {
      try { tg('sendMessage', { chat_id: String(a[0]), text: `🙋 New access request for Sales Center\n${label}\nTelegram ID ${tu.id}\nApprove it in the app: tap your name → Team members.` }); } catch (e) {}
    });
  }
  if (!r || r[4] === false || !ROLES.includes(String(r[2]))) throw new Error(`Your access request has been sent to the admin. Open the app again once you are approved. (Telegram ID ${tu.id})`);
  return { id: tu.id, name: r[1] || name, role: String(r[2]), outlet: String(r[3] || '') };
}

function firstEmptyRow(sh) {
  const a = sh.getRange(1, 1, Math.max(sh.getLastRow(), 1), 1).getValues();
  for (let i = 1; i < a.length; i++) if (!String(a[i][0]).trim()) return i + 1;
  return a.length + 1;
}
function users() {
  return ss().getSheetByName('Users').getDataRange().getValues().slice(1).filter(x => String(x[0]).trim())
    .map(x => ({ id: String(x[0]).trim(), name: String(x[1]), role: ROLES.includes(String(x[2])) ? String(x[2]) : '', outlet: String(x[3] || ''), active: x[4] !== false && ROLES.includes(String(x[2])) }));
}
function updateUser(me, r) {
  const sh = ss().getSheetByName('Users'), v = sh.getDataRange().getValues();
  const i = v.findIndex((x, k) => k > 0 && String(x[0]).trim() === String(r.id));
  if (i < 1) throw new Error('User not found.');
  const role = ROLES.includes(r.role) ? r.role : '';
  if (String(r.id) === String(me.id) && role !== 'admin') throw new Error('You cannot remove your own admin role.');
  sh.getRange(i + 1, 3, 1, 3).setValues([[role, clip(r.outlet, 80), !!(r.active && role)]]);
  log(me, 'updateUser', r.id + ' ' + role + ' ' + (r.active ? 'active' : 'inactive'));
  if (r.active && role) try { tg('sendMessage', { chat_id: String(r.id), text: '✅ You now have access to Sales Center. Tap the Sales button to open it.' }); } catch (e) {}
}

/* ---------------- data ---------------- */
function rowsOf(name) {
  const v = ss().getSheetByName(name).getDataRange().getValues(), h = v.shift();
  return v.map((r, i) => { const o = { _row: i + 2 }; h.forEach((k, j) => o[k] = r[j] instanceof Date ? r[j].toISOString() : r[j]); return o; });
}
function lists() {
  const tz = ss().getSpreadsheetTimeZone();
  const day = v => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) ? v : Utilities.formatDate(new Date(v), tz, 'yyyy-MM-dd');
  const cutoff = Utilities.formatDate(new Date(Date.now() - 62 * 86400000), tz, 'yyyy-MM-dd');
  const entries = rowsOf('Daily').map(r => ({ id: r.id, date: day(r.date), outlet: r.outlet, net: Number(r.net), txn: Number(r.txn), note: r.note, by: r.by, at: r.at }))
    .filter(e => e.date >= cutoff).sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : (a.at < b.at ? 1 : -1));
  const all = rowsOf('Issues').map(r => ({ id: String(r.id), at: r.at, outlet: r.outlet, type: r.type, priority: r.priority, desc: r.desc, status: r.status, owner: r.owner, action: r.action, by: r.by }))
    .sort((a, b) => a.at < b.at ? 1 : -1);
  const issues = all.filter(i => i.status !== 'Resolved').concat(all.filter(i => i.status === 'Resolved').slice(0, 100));
  return { entries, issues };
}
const clip = (s, n) => String(s == null ? '' : s).slice(0, n);
const outletOk = (me, outlet) => { if (me.role === 'staff' && me.outlet && outlet !== me.outlet) throw new Error('You can only report for ' + me.outlet + '.'); };

function addDaily(me, r) {
  const outlet = clip(r.outlet, 80), date = clip(r.date, 10), net = Number(r.net), txn = Math.round(Number(r.txn) || 0);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !(net >= 0)) throw new Error('Check the date and net sales.');
  outletOk(me, outlet);
  const sh = ss().getSheetByName('Daily'), tz = ss().getSpreadsheetTimeZone();
  const day = v => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v)) ? v.slice(0, 10) : Utilities.formatDate(new Date(v), tz, 'yyyy-MM-dd');
  const existing = rowsOf('Daily').find(x => x.outlet === outlet && day(x.date) === date);
  const row = [Utilities.getUuid(), "'" + date, outlet, net, txn, clip(r.note, 500), me.name, String(me.id), new Date().toISOString()];
  if (existing) sh.getRange(existing._row, 1, 1, row.length).setValues([row]);
  else sh.appendRow(row);
  log(me, 'addDaily', outlet + ' ' + date + ' ' + net);
}
function addIssue(me, r) {
  const outlet = clip(r.outlet, 80); outletOk(me, outlet);
  const desc = clip(r.desc, 800).trim(); if (!desc) throw new Error('Describe the challenge.');
  const pri = ['High', 'Medium', 'Low'].includes(r.priority) ? r.priority : 'Medium';
  const id = Utilities.getUuid().slice(0, 8);
  ss().getSheetByName('Issues').appendRow([id, new Date().toISOString(), outlet, clip(r.type, 60), pri, desc, 'Open', '', '', me.name, String(me.id), '']);
  log(me, 'addIssue', id);
  if (pri === 'High') notify(`🔴 High-priority sales challenge\n${outlet} · ${clip(r.type, 60)}\n${desc}\n— ${me.name}`);
}
function updateIssue(me, r) {
  const it = rowsOf('Issues').find(x => String(x.id) === String(r.id));
  if (!it) throw new Error('Challenge not found.');
  const status = ['Open', 'In progress', 'Resolved'].includes(r.status) ? r.status : it.status;
  const sh = ss().getSheetByName('Issues'), h = SHEETS.Issues;
  sh.getRange(it._row, h.indexOf('status') + 1, 1, 3).setValues([[status, me.name, clip(r.action, 500)]]);
  sh.getRange(it._row, h.indexOf('updated_at') + 1).setValue(new Date().toISOString());
  log(me, 'updateIssue', r.id + ' ' + status);
}

/* Snapshot JSON is stored in 45,000-character chunks (a cell holds 50,000). */
function writeSnapshot(snap) {
  if (!snap || !snap.period || !snap.totals) throw new Error('Invalid sales data.');
  snap.importedAt = new Date().toISOString();
  const s = JSON.stringify(snap), sh = ss().getSheetByName('Snapshot'), parts = [];
  for (let i = 0; i < s.length; i += 45000) parts.push([s.slice(i, i + 45000)]);
  if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, 1).clearContent();
  sh.getRange(2, 1, parts.length, 1).setNumberFormat('@').setValues(parts);
}
function readSnapshot() {
  const sh = ss().getSheetByName('Snapshot');
  if (sh.getLastRow() < 2) return null;
  return JSON.parse(sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().map(r => r[0]).join(''));
}

/* ---------------- Telegram messages ---------------- */
function tg(method, payload) {
  const res = UrlFetchApp.fetch(`https://api.telegram.org/bot${prop('BOT_TOKEN')}/${method}`, { method: 'post', contentType: 'application/json', payload: JSON.stringify(payload), muteHttpExceptions: true });
  return JSON.parse(res.getContentText());
}
function notify(text) { if (prop('REPORT_CHAT_ID')) tg('sendMessage', { chat_id: prop('REPORT_CHAT_ID'), text }); }

function sendDailySummary() {
  const snap = readSnapshot(); if (!snap) return;
  const tz = ss().getSpreadsheetTimeZone(), today = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
  const { entries, issues } = lists();
  const P = snap.period, pace = P.days / P.daysInMonth, pct = snap.totals.net / snap.targetTotal;
  const m = n => '$' + Math.round(n).toLocaleString('en-US');
  const todays = entries.filter(e => e.date === today);
  const missing = snap.outlets.map(o => o.name).filter(n => !todays.some(e => e.outlet === n));
  const open = issues.filter(i => i.status !== 'Resolved');
  const lines = [
    `📊 Sales Center – ${today}`,
    `POS MTD (${P.start} to ${P.end}): ${m(snap.totals.net)} of ${m(snap.targetTotal)} = ${(pct * 100).toFixed(1)}% (pace ${(pace * 100).toFixed(1)}%)`,
    `Today's staff reports: ${todays.length}/${snap.outlets.length} outlets, ${m(todays.reduce((a, e) => a + e.net, 0))}`,
    missing.length ? `Not reported: ${missing.join(', ')}` : 'All outlets reported ✅',
    `Open challenges: ${open.length} (${open.filter(i => i.priority === 'High').length} high)`
  ];
  notify(lines.join('\n'));
}
function log(me, action, detail) { ss().getSheetByName('Log').appendRow([new Date(), String(me.id), me.name, action, clip(detail, 300)]); }
