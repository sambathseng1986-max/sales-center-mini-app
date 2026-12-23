/**
 * Baby Outlet Feedback – backend for the Telegram Mini App (Google Apps Script).
 * Bind this script to its OWN Google Sheet (not the Sales Center one), set the
 * Script properties below, run setup() once, then deploy as a Web app.
 *
 * Script properties (Project Settings → Script properties):
 *   BOT_TOKEN       required. Token of the customer feedback bot, from @BotFather.
 *   WEBAPP_URL      required. The https address where feedback/index.html is hosted.
 *   REPORT_CHAT_ID  optional. Management group that gets new cases and the morning summary.
 */

const TZ = 'Asia/Phnom_Penh';
const SHEETS = {
  Cases: ['ref', 'at', 'outlet', 'category', 'message', 'photos', 'receipt', 'name', 'private', 'phone', 'customer_id', 'username', 'lang',
    'status', 'priority', 'department', 'owner_id', 'due', 'topic', 'updated_at', 'resolved_at', 'closed_at', 'rating', 'reopened'],
  Events: ['id', 'ref', 'at', 'kind', 'status', 'text', 'by', 'by_id'],
  Tasks: ['id', 'ref', 'at', 'text', 'assignee_id', 'due', 'done_at', 'by'],
  Team: ['telegram_id', 'name', 'role', 'outlet', 'department', 'active', 'added_at'],
  Outlets: ['outlet', 'outlet_km', 'active'],
  Categories: ['category', 'category_km', 'department', 'target_days', 'active'],
  Lists: ['department', 'topic'],
  Log: ['at', 'telegram_id', 'name', 'action', 'detail']
};
const STATUSES = ['New', 'Under Review', 'In Progress', 'Resolved', 'Closed'];
const PRIORITIES = ['High', 'Normal', 'Low'];
const ROLES = ['staff', 'outlet_manager', 'dept_manager', 'management', 'top_management', 'admin'];
const TOP = ['management', 'top_management', 'admin'];

/* Starting lists. After setup() they live in the Sheet, where they can be edited freely. */
const SEED = {
  Outlets: ['Toul Kork', 'Vimean Ekreach', 'St. Kampuchea Krum', 'St. 271 Wat Sansom Kosal', 'Chouk Meas', 'Chroy Changvar', 'Chbar Ampov',
    'Chamkar Doung', 'Siem Reap', 'Krong Takhmau', 'Angkor Phnom Penh', 'Veng Sreng', 'Koh Norea', 'Stop Bokor', 'Online'].map(n => [n, '', true]),
  Categories: [
    ['Suggestion', 'សំណូមពរ', 'Marketing', 14, true],
    ['Compliment', 'ការសរសើរ', 'Operations', 7, true],
    ['Complaint', 'ការត្អូញត្អែរ', 'Customer Service', 3, true],
    ['Service Issue', 'បញ្ហាសេវាកម្ម', 'Operations', 3, true],
    ['Product Issue', 'បញ្ហាផលិតផល', 'Purchasing', 3, true],
    ['Other', 'ផ្សេងៗ', 'Customer Service', 7, true]
  ],
  Lists: [['Customer Service', 'Staff attitude'], ['Operations', 'Long wait at cashier'], ['Purchasing', 'Out of stock'], ['Marketing', 'Price or promotion'],
    ['Online', 'Product quality'], ['HR', 'Expired or damaged product'], ['IT', 'Wrong or missing item'], ['', 'Delivery delay'], ['', 'Return or exchange'],
    ['', 'Store cleanliness'], ['', 'Parking or facilities'], ['', 'Staff praise']]
};

const prop = k => PropertiesService.getScriptProperties().getProperty(k) || '';
const ss = () => SpreadsheetApp.getActive();
const sheet = n => ss().getSheetByName(n);
function now() { return new Date(); }
const stamp = () => now().toISOString();
const dayPlus = n => Utilities.formatDate(new Date(now().getTime() + n * 86400000), TZ, 'yyyy-MM-dd');
const clip = (s, n) => String(s == null ? '' : s).trim().slice(0, n);
/* Everything typed by people is stored as plain text: a leading apostrophe stops Sheets
   from running it as a formula and keeps the first 0 of phone numbers. */
const cell = v => (typeof v === 'string' && v !== '' ? "'" + v : v == null ? '' : v);

/* ---------------- setup ---------------- */
function setup() {
  ss().setSpreadsheetTimeZone(TZ);
  Object.keys(SHEETS).forEach(name => {
    let sh = sheet(name);
    if (!sh) sh = ss().insertSheet(name);
    if (sh.getLastRow() === 0) {
      sh.appendRow(SHEETS[name]);
      (SEED[name] || []).forEach(r => sh.appendRow(r));
    }
    sh.setFrozenRows(1);
  });
  photoFolder();
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'morningReminders').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('morningReminders').timeBased().everyDays(1).atHour(8).inTimezone(TZ).create();
}
/** Puts the Feedback button in the bot chat and fills in the bot's description. */
function setupBot() {
  if (!prop('WEBAPP_URL')) throw new Error('Set the WEBAPP_URL script property first.');
  const calls = [
    ['setChatMenuButton', { menu_button: { type: 'web_app', text: 'Feedback', web_app: { url: prop('WEBAPP_URL') } } }],
    ['setMyShortDescription', { short_description: 'Share feedback with Baby Outlet and follow it until it is solved.' }],
    ['setMyDescription', { description: 'Tell Baby Outlet what you think. Tap Start, then the Feedback button, to send a suggestion, compliment or problem and follow our answer.\n\nសូមចុច Start រួចចុចប៊ូតុង Feedback ដើម្បីផ្ញើមតិ និងតាមដានចម្លើយរបស់យើង។' }]
  ];
  calls.forEach(([m, p]) => { const r = tg(m, p); if (!r.ok) throw new Error(m + ': ' + r.description); });
}
function photoFolder() {
  const id = prop('PHOTO_FOLDER_ID');
  if (id) return DriveApp.getFolderById(id);
  const f = DriveApp.createFolder('Baby Outlet Feedback photos');
  PropertiesService.getScriptProperties().setProperty('PHOTO_FOLDER_ID', f.getId());
  return f;
}

/* ---------------- web app ---------------- */
function doGet() { return out({ ok: true, app: 'Baby Outlet Feedback API' }); }

const READS = { bootstrap, photo, myCase, case: teamCaseDetail };
const WRITES = { submit, reply, confirm, joinTeam, setStatus, addEvent, assign, addTask, toggleTask, saveMember };
let outbox = [];

function doPost(e) {
  outbox = [];
  let res;
  try {
    const req = JSON.parse(e.postData.contents);
    const tu = auth(req.initData);
    const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
    if (own(READS, req.action)) res = READS[req.action](who(tu), req);
    else if (own(WRITES, req.action)) {
      const lock = LockService.getScriptLock();
      lock.waitLock(25000);
      try { res = WRITES[req.action](who(tu), req); SpreadsheetApp.flush(); } finally { lock.releaseLock(); }
    } else throw new Error('Unknown action');
    res.ok = true;
  } catch (err) {
    return out({ ok: false, error: String(err && err.message || err) });
  }
  flushOutbox(); // after the lock is released, so slow messages never block other customers
  return out(res);
}
const out = o => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);

/* ---------------- who is calling ---------------- */
function auth(initData) {
  if (!initData) throw new Error('Open the app from the Telegram bot.');
  const token = prop('BOT_TOKEN');
  if (!token) throw new Error('BOT_TOKEN is not set on the server.');
  const pairs = String(initData).split('&').map(p => { const i = p.indexOf('='); return [p.slice(0, i), decodeURIComponent(p.slice(i + 1).replace(/\+/g, ' '))]; });
  const data = {}; pairs.forEach(([k, v]) => data[k] = v);
  const check = pairs.filter(([k]) => k !== 'hash').map(([k, v]) => k + '=' + v).sort().join('\n');
  const bytes = s => Utilities.newBlob(s).getBytes();
  const secret = Utilities.computeHmacSha256Signature(bytes(token), bytes('WebAppData'));
  const hex = Utilities.computeHmacSha256Signature(bytes(check), secret).map(b => ('0' + (b & 255).toString(16)).slice(-2)).join('');
  if (hex !== data.hash) throw new Error('Could not verify Telegram sign-in.');
  if (Date.now() / 1000 - Number(data.auth_date) > 2 * 86400) throw new Error('Session expired: close and reopen the app.');
  const u = JSON.parse(data.user || '{}');
  if (!u.id) throw new Error('Could not verify Telegram sign-in.');
  return { id: String(u.id), name: clip([u.first_name, u.last_name].filter(Boolean).join(' ') || u.username || 'Customer', 80), username: clip(u.username, 60) };
}
/** Adds the team role, if this person is an approved team member. Everyone else is a customer. */
function who(tu) {
  const m = team().find(x => x.id === tu.id);
  const on = !!(m && m.active);
  return Object.assign({}, tu, {
    role: on ? m.role : 'customer', pending: !!m && !on, outlet: on ? m.outlet : '', department: on ? m.department : '',
    name: on ? m.name : tu.name
  });
}
const isTeam = me => me.role !== 'customer';
const isTop = me => TOP.includes(me.role);
function needTeam(me) { if (!isTeam(me)) throw new Error('Only the Baby Outlet team can do this.'); }

/* Every team member sees every case. canWork: may move the case forward.
   canManage: may also change who is responsible and the target date. */
function canWork(me, c) {
  return isTop(me) || c.owner_id === me.id || (!!me.outlet && me.outlet === c.outlet) || (!!me.department && me.department === c.department);
}
function canManage(me, c) {
  return isTop(me) || (me.role === 'outlet_manager' && (me.outlet === c.outlet || c.owner_id === me.id)) || (me.role === 'dept_manager' && (me.department === c.department || c.owner_id === me.id));
}

/* ---------------- sheet helpers ---------------- */
function rowsOf(name) {
  const v = sheet(name).getDataRange().getValues(), h = v.shift();
  return v.map((r, i) => {
    const o = { _row: i + 2 };
    h.forEach((k, j) => o[k] = r[j] instanceof Date ? r[j].toISOString() : r[j]);
    return o;
  }).filter(o => String(o[h[0]]).trim() !== '');
}
function append(name, o) { sheet(name).appendRow(SHEETS[name].map(k => cell(o[k]))); }
function saveRow(name, o) { sheet(name).getRange(o._row, 1, 1, SHEETS[name].length).setValues([SHEETS[name].map(k => cell(o[k]))]); }
const isOn = v => v === true || /^(true|yes|1)$/i.test(String(v));

function team() {
  return rowsOf('Team').map(m => {
    const role = ROLES.includes(String(m.role)) ? String(m.role) : '';
    return { _row: m._row, id: String(m.telegram_id).trim(), name: String(m.name), role, outlet: String(m.outlet || ''), department: String(m.department || ''), active: isOn(m.active) && !!role, added_at: m.added_at };
  });
}
function cases() {
  return rowsOf('Cases').map(c => {
    ['ref', 'outlet', 'category', 'message', 'photos', 'receipt', 'name', 'phone', 'customer_id', 'username', 'department', 'owner_id', 'topic'].forEach(k => c[k] = String(c[k] == null ? '' : c[k]));
    c.due = /^\d{4}-\d{2}-\d{2}$/.test(c.due) ? c.due : c.due ? Utilities.formatDate(new Date(c.due), TZ, 'yyyy-MM-dd') : '';
    c.private = isOn(c.private); c.rating = Number(c.rating) || 0; c.reopened = Number(c.reopened) || 0;
    return c;
  });
}
function findCase(ref) {
  const c = cases().find(x => x.ref === String(ref));
  if (!c) throw new Error('Feedback not found.');
  return c;
}
function categories() { return rowsOf('Categories').filter(c => isOn(c.active)).map(c => ({ name: String(c.category), km: String(c.category_km || ''), department: String(c.department || ''), days: Number(c.target_days) || 7 })); }
function outlets() { return rowsOf('Outlets').filter(o => isOn(o.active)).map(o => ({ name: String(o.outlet), km: String(o.outlet_km || '') })); }
function listOf(col) {
  const v = sheet('Lists').getDataRange().getValues(), j = v[0].indexOf(col);
  return v.slice(1).map(r => String(r[j]).trim()).filter(Boolean);
}
function addEv(ref, kind, text, me, status) {
  append('Events', { id: Utilities.getUuid(), ref, at: stamp(), kind, status: status || '', text: text || '', by: me.name, by_id: me.id });
}
function log(me, action, detail) { append('Log', { at: stamp(), telegram_id: me.id, name: me.name, action, detail: clip(detail, 300) }); }

/* ---------------- what each side may see ---------------- */
const PUBLIC_KINDS = ['status', 'public', 'customer'];
/** Customer copy: no staff names, internal comments, tasks, owner or target date. */
function forCustomer(c, events) {
  const o = { ref: c.ref, at: c.at, outlet: c.outlet, category: c.category, message: c.message, receipt: c.receipt, photos: photoIds(c).length, status: c.status, updated_at: c.updated_at, rating: c.rating };
  if (events) o.events = events.filter(e => e.ref === c.ref && PUBLIC_KINDS.includes(e.kind)).map(e => ({ at: e.at, kind: e.kind, status: e.status, text: String(e.text) }));
  return o;
}
/** Team copy: a private name is shown to management only, a phone number to people who manage the case. */
function forTeam(me, c) {
  return {
    ref: c.ref, at: c.at, outlet: c.outlet, category: c.category, message: c.message, receipt: c.receipt, photos: photoIds(c).length,
    name: c.private && !isTop(me) ? '' : c.name, private: c.private,
    phone: canManage(me, c) && (!c.private || isTop(me)) ? c.phone : '', hasPhone: !!c.phone,
    status: c.status, priority: c.priority, department: c.department, owner_id: c.owner_id, due: c.due, topic: c.topic,
    updated_at: c.updated_at, resolved_at: c.resolved_at, closed_at: c.closed_at, rating: c.rating, reopened: c.reopened,
    canWork: canWork(me, c), canManage: canManage(me, c)
  };
}
const photoIds = c => String(c.photos || '').split(',').filter(Boolean);

function bootstrap(me) {
  const all = cases();
  const res = {
    me: { id: me.id, name: me.name, role: me.role, outlet: me.outlet, department: me.department, pending: me.pending },
    today: dayPlus(0), outlets: outlets(), categories: categories(),
    mine: all.filter(c => c.customer_id === me.id).reverse().map(c => forCustomer(c))
  };
  if (isTeam(me)) {
    const members = team(), cutoff = new Date(now().getTime() - 400 * 86400000).toISOString();
    res.departments = listOf('department'); res.topics = listOf('topic');
    res.cases = all.filter(c => c.at >= cutoff || c.status !== 'Closed').reverse().map(c => forTeam(me, c));
    res.tasks = rowsOf('Tasks').filter(t => !t.done_at || t.done_at >= cutoff).map(taskOut);
    res.team = members.filter(m => m.active).map(m => ({ id: m.id, name: m.name, role: m.role, outlet: m.outlet, department: m.department }));
    if (me.role === 'admin') res.members = members.map(memberOut);
  }
  return res;
}
const memberOut = m => ({ id: m.id, name: m.name, role: m.role, outlet: m.outlet, department: m.department, active: m.active });
const taskOut = t => ({ id: String(t.id), ref: String(t.ref), text: String(t.text), assignee_id: String(t.assignee_id), due: String(t.due || '').slice(0, 10), done: !!t.done_at, by: String(t.by) });

function detail(me, ref) {
  const c = findCase(ref);
  return {
    case: forTeam(me, c),
    events: rowsOf('Events').filter(e => String(e.ref) === c.ref).map(e => ({
      at: e.at, kind: e.kind, status: e.status, text: String(e.text), by: e.kind === 'customer' || (e.kind === 'status' && e.by_id === c.customer_id) ? 'Customer' : String(e.by)
    })),
    tasks: rowsOf('Tasks').filter(t => String(t.ref) === c.ref).map(taskOut)
  };
}
function teamCaseDetail(me, r) { needTeam(me); return detail(me, r.ref); }
function ownCase(me, ref) {
  const c = findCase(ref);
  if (c.customer_id !== me.id) throw new Error('Feedback not found.');
  return c;
}
function myCase(me, r) { return { case: forCustomer(ownCase(me, r.ref), rowsOf('Events')) }; }
function photo(me, r) {
  const c = isTeam(me) ? findCase(r.ref) : ownCase(me, r.ref);
  const id = photoIds(c)[Number(r.i)];
  if (!id) throw new Error('Photo not found.');
  return { data: 'data:image/jpeg;base64,' + Utilities.base64Encode(DriveApp.getFileById(id).getBlob().getBytes()) };
}

/* ---------------- customer actions ---------------- */
function submit(me, r) {
  const cache = CacheService.getScriptCache(), key = 'sub:' + me.id + ':' + clip(r.nonce, 40);
  const again = r.nonce && cache.get(key); // the phone retried after a lost connection
  if (again) return { ref: again, mine: mineOf(me) };

  const cat = categories().find(c => c.name === r.category), outlet = clip(r.outlet, 80);
  if (!cat) throw new Error('Choose a category.');
  if (outlet && !outlets().some(o => o.name === outlet)) throw new Error('Choose an outlet.');
  const message = clip(r.message, 3000);
  if (!message) throw new Error('Please write your feedback.');
  const dayAgo = new Date(now().getTime() - 86400000).toISOString();
  if (cases().filter(c => c.customer_id === me.id && c.at > dayAgo).length >= 10) throw new Error('You have reached the limit of 10 submissions a day. Please try again tomorrow.');

  const blobs = (Array.isArray(r.photos) ? r.photos : []).slice(0, 4).map((p, i) => {
    const b64 = String(p).replace(/^data:image\/jpeg;base64,/, '');
    if (b64.length > 3000000) throw new Error('A photo is too large.');
    const bytes = Utilities.base64Decode(b64);
    if ((bytes[0] & 255) !== 0xFF || (bytes[1] & 255) !== 0xD8) throw new Error('Photos must be images.');
    return [bytes, i];
  });

  const ref = nextRef();
  const folder = blobs.length ? photoFolder() : null;
  const ids = blobs.map(([bytes, i]) => folder.createFile(Utilities.newBlob(bytes, 'image/jpeg', ref + '-' + (i + 1) + '.jpg')).getId());
  const members = team().filter(m => m.active);
  const owner = (outlet && members.find(m => m.role === 'outlet_manager' && m.outlet === outlet)) || members.find(m => m.role === 'dept_manager' && m.department === cat.department);
  const c = {
    ref, at: stamp(), outlet, category: cat.name, message, photos: ids.join(','), receipt: clip(r.receipt, 60), name: me.name, private: !!r.private,
    phone: clip(r.phone, 30), customer_id: me.id, username: me.username, lang: r.lang === 'km' ? 'km' : 'en', status: 'New',
    priority: cat.name === 'Complaint' ? 'High' : 'Normal', department: cat.department, owner_id: owner ? owner.id : '', due: dayPlus(cat.days),
    topic: '', updated_at: stamp(), resolved_at: '', closed_at: '', rating: '', reopened: 0
  };
  append('Cases', c);
  addEv(ref, 'status', '', me, 'New');
  if (r.nonce) cache.put(key, ref, 21600);

  tellCustomer(c, MSG.received);
  const text = `🆕 ${ref} · ${c.category}\n${c.outlet || 'No specific outlet'}\n\n${clip(message, 500)}\n\nResponsible: ${owner ? owner.name : 'nobody yet, please assign'} (${c.department})\nTarget: ${c.due}`;
  const audience = members.filter(m => (owner && m.id === owner.id) || (outlet && m.outlet === outlet) || (m.role === 'dept_manager' && m.department === c.department) || (!prop('REPORT_CHAT_ID') && TOP.includes(m.role)));
  audience.forEach(m => send(m.id, text, ref));
  if (prop('REPORT_CHAT_ID')) send(prop('REPORT_CHAT_ID'), text);
  return { ref, mine: mineOf(me) };
}
const mineOf = me => cases().filter(c => c.customer_id === me.id).reverse().map(c => forCustomer(c));
function nextRef() {
  const p = PropertiesService.getScriptProperties(), n = Number(p.getProperty('LAST_NUMBER') || 0) + 1;
  p.setProperty('LAST_NUMBER', String(n));
  return 'BO-' + Utilities.formatDate(now(), TZ, 'yyMM') + '-' + ('000' + n).slice(-Math.max(4, String(n).length));
}
function reply(me, r) {
  const c = ownCase(me, r.ref), text = clip(r.text, 2000);
  if (!text) throw new Error('Write a message first.');
  if (c.status === 'Closed') throw new Error('This feedback is closed. Please send a new one.');
  addEv(c.ref, 'customer', text, me);
  c.updated_at = stamp(); saveRow('Cases', c);
  tellResponsible(c, `💬 ${c.ref}: the customer replied\n\n${clip(text, 500)}`);
  return myCase(me, r);
}
/** The customer says whether a resolved case is really solved. Yes closes it, no reopens it. */
function confirm(me, r) {
  const c = ownCase(me, r.ref), note = clip(r.text, 2000);
  if (c.status !== 'Resolved') throw new Error('This feedback is not waiting for your answer.');
  if (r.solved) {
    const stars = Math.min(5, Math.max(1, Math.round(Number(r.rating)) || 0));
    if (!Number(r.rating)) throw new Error('Please choose a rating.');
    c.rating = stars; c.status = 'Closed'; c.closed_at = stamp();
    addEv(c.ref, 'customer', '★★★★★'.slice(0, stars) + '☆☆☆☆☆'.slice(stars) + (note ? '\n' + note : ''), me);
    addEv(c.ref, 'status', '', me, 'Closed');
    tellResponsible(c, `✅ ${c.ref} closed: the customer confirmed it is solved (${stars}/5)${note ? '\n\n' + clip(note, 500) : ''}`);
  } else {
    if (!note) throw new Error('Please tell us what is still not right.');
    c.status = 'In Progress'; c.resolved_at = ''; c.reopened += 1;
    if (c.due < dayPlus(2)) c.due = dayPlus(2);
    addEv(c.ref, 'customer', note, me);
    addEv(c.ref, 'status', '', me, 'In Progress');
    const text = `🔁 ${c.ref} reopened: the customer says it is not solved\n\n${clip(note, 500)}\n\nNew target: ${c.due}`;
    tellResponsible(c, text);
    if (prop('REPORT_CHAT_ID')) send(prop('REPORT_CHAT_ID'), text);
  }
  c.updated_at = stamp(); saveRow('Cases', c);
  return myCase(me, r);
}
/** A colleague asks for team access. The very first one becomes the admin. */
function joinTeam(me) {
  const all = team(), have = all.find(m => m.id === me.id);
  if (have && have.active) return { role: have.role };
  const first = !all.some(m => m.active && m.role === 'admin');
  const label = me.name + (me.username ? ' (@' + me.username + ')' : '');
  const row = { telegram_id: me.id, name: first ? me.name : label, role: first ? 'admin' : '', outlet: '', department: '', active: first, added_at: stamp() };
  if (have) { if (first) saveRow('Team', Object.assign({ _row: have._row }, row)); }
  else append('Team', row);
  log(me, 'joinTeam', first ? 'first admin' : 'requested');
  if (!first && !have) all.filter(m => m.active && m.role === 'admin').forEach(a => send(a.id, `🙋 ${label} asks to join the feedback team.\nOpen Feedback → Team to approve.`));
  return { role: first ? 'admin' : 'customer', pending: !first };
}

/* ---------------- team actions ---------------- */
function workable(me, ref) {
  needTeam(me);
  const c = findCase(ref);
  if (!canWork(me, c)) throw new Error('Only the responsible outlet, department or person can do this. You can still add an internal comment.');
  return c;
}
function setStatus(me, r) {
  const c = workable(me, r.ref), text = clip(r.text, 2000);
  if (!STATUSES.includes(r.status) || r.status === 'New') throw new Error('Choose a status.');
  if (r.status === c.status) throw new Error('The case already has this status.');
  if ((r.status === 'Closed' || c.status === 'Closed') && !canManage(me, c)) throw new Error('Only a manager can close or reopen a case without the customer.');
  if (['Resolved', 'Closed'].includes(r.status) && !text) throw new Error('Write a message telling the customer what was done.');
  const was = c.status;
  c.status = r.status; c.updated_at = stamp();
  if (r.status === 'Resolved') c.resolved_at = stamp();
  if (r.status === 'Closed') { c.closed_at = stamp(); if (!c.resolved_at) c.resolved_at = stamp(); }
  if (['Under Review', 'In Progress'].includes(r.status)) {
    if (['Resolved', 'Closed'].includes(was)) c.reopened += 1;
    c.resolved_at = ''; c.closed_at = '';
  }
  saveRow('Cases', c);
  addEv(c.ref, 'status', text, me, r.status);
  tellCustomer(c, MSG[r.status], text);
  return detail(me, c.ref);
}
function addEvent(me, r) {
  const text = clip(r.text, 2000);
  if (!text) throw new Error('Write something first.');
  let c;
  if (r.kind === 'internal') { needTeam(me); c = findCase(r.ref); } // every colleague may comment
  else if (r.kind === 'public' || r.kind === 'action') c = workable(me, r.ref);
  else throw new Error('Unknown update type.');
  addEv(c.ref, r.kind, text, me);
  c.updated_at = stamp(); saveRow('Cases', c);
  if (r.kind === 'public') tellCustomer(c, MSG.update, text);
  else if (c.owner_id && c.owner_id !== me.id) send(c.owner_id, `${r.kind === 'action' ? '🛠 Action recorded' : '📝 Internal comment'} on ${c.ref} by ${me.name}\n\n${clip(text, 500)}`, c.ref);
  return detail(me, c.ref);
}
function assign(me, r) {
  const c = workable(me, r.ref), members = team(), changes = [];
  const nameOf = id => (members.find(m => m.id === id) || { name: 'nobody' }).name;
  const set = (k, v, label, show) => { if (v !== undefined && v !== c[k]) { changes.push(`${label}: ${show(c[k])} → ${show(v)}`); c[k] = v; } };
  const plain = v => v || 'none';
  const before = c.owner_id;
  if (r.topic !== undefined && r.topic && !listOf('topic').includes(r.topic)) throw new Error('Choose a topic from the list.');
  if (r.priority !== undefined && !PRIORITIES.includes(r.priority)) throw new Error('Choose a priority.');
  set('topic', r.topic, 'Topic', plain);
  set('priority', r.priority, 'Priority', plain);
  const moves = [['department', r.department], ['owner_id', r.owner_id], ['due', r.due]].some(([k, v]) => v !== undefined && v !== c[k]);
  if (moves) {
    if (!canManage(me, c)) throw new Error('Only a manager can change who is responsible or the target date.');
    if (r.department && !listOf('department').includes(r.department)) throw new Error('Choose a department from the list.');
    if (r.owner_id && !members.some(m => m.id === r.owner_id && m.active)) throw new Error('Choose an active team member.');
    if (r.due !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(r.due)) throw new Error('Every case needs a target date.');
    set('department', r.department, 'Department', plain);
    set('owner_id', r.owner_id, 'Responsible', nameOf);
    set('due', r.due, 'Target date', plain);
  }
  if (changes.length) {
    c.updated_at = stamp(); saveRow('Cases', c);
    addEv(c.ref, 'assign', changes.join('\n'), me);
    if (c.owner_id && c.owner_id !== before && c.owner_id !== me.id) send(c.owner_id, `👤 You are now responsible for ${c.ref}\n${c.category} · ${c.outlet || 'No specific outlet'}\n\n${clip(c.message, 400)}\n\nTarget: ${c.due}`, c.ref);
  }
  return detail(me, c.ref);
}
function addTask(me, r) {
  const c = workable(me, r.ref), text = clip(r.text, 500);
  if (!text) throw new Error('Describe the task.');
  const who = team().find(m => m.id === String(r.assignee_id) && m.active);
  if (!who) throw new Error('Choose who does the task.');
  const due = /^\d{4}-\d{2}-\d{2}$/.test(r.due) ? r.due : c.due;
  append('Tasks', { id: Utilities.getUuid(), ref: c.ref, at: stamp(), text, assignee_id: who.id, due, done_at: '', by: me.name });
  addEv(c.ref, 'task', `Task for ${who.name}: ${text}`, me);
  c.updated_at = stamp(); saveRow('Cases', c);
  if (who.id !== me.id) send(who.id, `📌 New task from ${me.name} on ${c.ref}\n\n${text}\n\nDue: ${due}`, c.ref);
  return detail(me, c.ref);
}
function toggleTask(me, r) {
  needTeam(me);
  const t = rowsOf('Tasks').find(x => String(x.id) === String(r.id));
  if (!t) throw new Error('Task not found.');
  const c = findCase(t.ref);
  if (String(t.assignee_id) !== me.id && !canWork(me, c)) throw new Error('This task belongs to someone else.');
  t.assignee_id = String(t.assignee_id); t.done_at = r.done ? stamp() : '';
  saveRow('Tasks', t);
  addEv(c.ref, 'task', (r.done ? 'Task done: ' : 'Task reopened: ') + t.text, me);
  if (r.done && c.owner_id && c.owner_id !== me.id) send(c.owner_id, `☑️ Task done on ${c.ref} by ${me.name}\n\n${t.text}`, c.ref);
  return detail(me, c.ref);
}
function saveMember(me, r) {
  if (me.role !== 'admin') throw new Error('Only the admin can manage the team.');
  const m = rowsOf('Team').find(x => String(x.telegram_id).trim() === String(r.id));
  if (!m) throw new Error('Person not found.');
  const role = ROLES.includes(r.role) ? r.role : '', active = !!(r.active && role), was = isOn(m.active) && ROLES.includes(String(m.role));
  if (String(r.id) === me.id && (role !== 'admin' || !active)) throw new Error('You cannot remove your own admin role.');
  if (active && ['staff', 'outlet_manager'].includes(role) && !r.outlet) throw new Error('Choose the outlet for this person.');
  if (active && role === 'dept_manager' && !r.department) throw new Error('Choose the department for this person.');
  m.telegram_id = String(m.telegram_id).trim(); m.role = role; m.active = active;
  m.outlet = ['staff', 'outlet_manager'].includes(role) ? clip(r.outlet, 80) : '';
  m.department = role === 'dept_manager' ? clip(r.department, 80) : '';
  saveRow('Team', m);
  log(me, 'saveMember', r.id + ' ' + role + ' ' + (active ? 'active' : 'inactive'));
  if (active && !was) send(m.telegram_id, '✅ You now have access to the Baby Outlet feedback team. Close the app and tap Feedback again.');
  return { members: team().map(memberOut) };
}

/* ---------------- Telegram messages ---------------- */
const MSG = {
  received: { en: '💛 Thank you! We received your feedback.', km: '💛 សូមអរគុណ! យើងបានទទួលមតិរបស់អ្នកហើយ។' },
  'Under Review': { en: '👀 Our team is reviewing your feedback.', km: '👀 ក្រុមការងារកំពុងពិនិត្យមតិរបស់អ្នក។' },
  'In Progress': { en: '🛠 We are working on your feedback.', km: '🛠 យើងកំពុងដោះស្រាយមតិរបស់អ្នក។' },
  Resolved: { en: '✅ We have an answer for you. Please open it and tell us if it is solved.', km: '✅ យើងមានចម្លើយជូនអ្នក។ សូមបើកមើល ហើយប្រាប់យើងថាបានដោះស្រាយឬនៅ។' },
  Closed: { en: '💛 Your feedback is now closed. Thank you for helping us improve.', km: '💛 មតិរបស់អ្នកត្រូវបានបិទ។ សូមអរគុណដែលជួយយើងឱ្យកាន់តែប្រសើរ។' },
  update: { en: '💬 Baby Outlet sent you an update.', km: '💬 Baby Outlet បានផ្ញើព័ត៌មានថ្មីជូនអ្នក។' },
  open: { en: 'Open my feedback', km: 'បើកមតិរបស់ខ្ញុំ' }
};
function tellCustomer(c, msg, text) {
  const lang = c.lang === 'km' ? 'km' : 'en';
  send(c.customer_id, `${msg[lang]}\n${c.ref}${text ? '\n\n' + text : ''}`, c.ref, MSG.open[lang]);
}
function tellResponsible(c, text) {
  const to = c.owner_id ? [c.owner_id] : team().filter(m => m.active && ((m.role === 'dept_manager' && m.department === c.department) || TOP.includes(m.role))).map(m => m.id);
  to.forEach(id => send(id, text, c.ref));
}
/** Queues a message. With a ref it gets a button that opens that case (private chats only). */
function send(chat, text, ref, label) {
  const p = { chat_id: String(chat), text };
  if (ref && prop('WEBAPP_URL')) p.reply_markup = { inline_keyboard: [[{ text: label || 'Open case', web_app: { url: prop('WEBAPP_URL') + '?ref=' + encodeURIComponent(ref) } }]] };
  outbox.push(p);
}
function flushOutbox() {
  const q = outbox; outbox = [];
  if (!q.length || !prop('BOT_TOKEN')) return;
  const url = `https://api.telegram.org/bot${prop('BOT_TOKEN')}/sendMessage`;
  try { UrlFetchApp.fetchAll(q.map(p => ({ url, method: 'post', contentType: 'application/json', payload: JSON.stringify(p), muteHttpExceptions: true }))); }
  catch (e) { console.error('Telegram messages not sent: ' + e.message); } // the case itself is already saved
}
function tg(method, payload) {
  const res = UrlFetchApp.fetch(`https://api.telegram.org/bot${prop('BOT_TOKEN')}/${method}`, { method: 'post', contentType: 'application/json', payload: JSON.stringify(payload), muteHttpExceptions: true });
  return JSON.parse(res.getContentText());
}

/** Every morning: each person gets their overdue and due-today work, management gets the totals. */
function morningReminders() {
  outbox = [];
  const today = dayPlus(0), members = team().filter(m => m.active);
  const open = cases().filter(c => !['Resolved', 'Closed'].includes(c.status)), late = open.filter(c => c.due && c.due < today);
  const tasks = rowsOf('Tasks').filter(t => !t.done_at).map(taskOut);
  members.forEach(m => {
    const mine = open.filter(c => c.owner_id === m.id && c.due <= today), todo = tasks.filter(t => t.assignee_id === m.id && t.due <= today);
    if (!mine.length && !todo.length) return;
    send(m.id, ['⏰ Customer feedback that needs you today']
      .concat(mine.slice(0, 15).map(c => `• ${c.ref} ${c.category}, ${c.outlet || 'no outlet'}: ${c.due < today ? 'overdue since ' + c.due : 'due today'}`))
      .concat(todo.slice(0, 15).map(t => `• Task on ${t.ref}: ${clip(t.text, 80)}`)).join('\n'));
  });
  const recent = new Date(now().getTime() - 86400000).toISOString();
  const text = [`📋 Customer feedback, ${today}`, `New in the last 24 hours: ${cases().filter(c => c.at > recent).length}`, `Pending: ${open.length}`, `Overdue: ${late.length}`, `Nobody responsible: ${open.filter(c => !c.owner_id).length}`]
    .concat(late.length ? [''].concat(late.slice(0, 10).map(c => `🔴 ${c.ref} ${c.outlet || 'no outlet'}, target ${c.due}`)) : []).join('\n');
  if (prop('REPORT_CHAT_ID')) send(prop('REPORT_CHAT_ID'), text);
  else members.filter(m => TOP.includes(m.role)).forEach(m => send(m.id, text));
  flushOutbox();
}
