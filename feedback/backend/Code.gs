/**
 * Baby Outlet Feedback – backend for the Telegram Mini App (Google Apps Script).
 * Bind this script to its OWN Google Sheet (not the Sales Center one), set the
 * Script properties below, run setup() once, then deploy as a Web app.
 *
 * Script properties (Project Settings → Script properties):
 *   BOT_TOKEN       required. Token of the customer feedback bot, from @BotFather.
 *   WEBAPP_URL      required. The https address where feedback/index.html is hosted.
 *   REPORT_CHAT_ID  optional. Management group that gets new cases and the morning summary.
 *   GROUP_LANG      optional. Language of the group messages: km (default), en or zh.
 */

const TZ = 'Asia/Phnom_Penh';
const SHEETS = {
  Cases: ['ref', 'at', 'outlet', 'category', 'message', 'photos', 'video', 'name', 'private', 'phone', 'customer_id', 'username', 'lang',
    'status', 'priority', 'department', 'owner_id', 'due', 'topic', 'updated_at', 'resolved_at', 'closed_at', 'rating', 'reopened'],
  Customers: ['telegram_id', 'name', 'username', 'phone', 'lang', 'first_seen', 'last_seen'],
  Events: ['id', 'ref', 'at', 'kind', 'status', 'text', 'by', 'by_id'],
  Tasks: ['id', 'ref', 'at', 'text', 'assignee_id', 'due', 'done_at', 'by'],
  Team: ['telegram_id', 'name', 'role', 'outlet', 'department', 'active', 'added_at', 'lang'],
  Outlets: ['outlet', 'outlet_km', 'outlet_zh', 'active'],
  Categories: ['category', 'category_km', 'category_zh', 'department', 'target_days', 'active'],
  Departments: ['department', 'department_km', 'department_zh'],
  Topics: ['topic', 'topic_km', 'topic_zh'],
  Log: ['at', 'telegram_id', 'name', 'action', 'detail']
};
const STATUSES = ['New', 'Under Review', 'In Progress', 'Resolved', 'Closed'];
const PRIORITIES = ['High', 'Normal', 'Low'];
const ROLES = ['staff', 'outlet_manager', 'dept_manager', 'management', 'top_management', 'admin'];
const TOP = ['management', 'top_management', 'admin'];

/* Starting lists. After setup() they live in the Sheet, where they can be edited freely. */
const SEED = {
  Outlets: [['Toul Kork', 'ទួលគោក', '堆谷 (Toul Kork)'], ['Vimean Ekreach', 'វិមានឯករាជ្យ', '独立碑 (Vimean Ekreach)'], ['St. Kampuchea Krum', 'ផ្លូវកម្ពុជាក្រោម', ''],
    ['St. 271 Wat Sansom Kosal', 'ផ្លូវ ២៧១ វត្តសន្សំកុសល', ''], ['Chouk Meas', 'ឈូកមាស', ''], ['Chroy Changvar', 'ជ្រោយចង្វារ', '水净华 (Chroy Changvar)'], ['Chbar Ampov', 'ច្បារអំពៅ', ''],
    ['Chamkar Doung', 'ចំការដូង', ''], ['Siem Reap', 'សៀមរាប', '暹粒 (Siem Reap)'], ['Krong Takhmau', 'ក្រុងតាខ្មៅ', '大金欧 (Krong Takhmau)'], ['Angkor Phnom Penh', 'អង្គរភ្នំពេញ', ''],
    ['Veng Sreng', 'វ៉េងស្រេង', ''], ['Koh Norea', 'កោះនរា', ''], ['Stop Bokor', 'ស្តុបបូកគោ', '']].map(r => r.concat(true)),
  Categories: [
    ['Suggestion', 'សំណូមពរ', '建议', 'Marketing', 14, true],
    ['Compliment', 'ការសរសើរ', '表扬', 'Operations', 7, true],
    ['Complaint', 'ការត្អូញត្អែរ', '投诉', 'Customer Service', 3, true],
    ['Service Issue', 'បញ្ហាសេវាកម្ម', '服务问题', 'Operations', 3, true],
    ['Product Issue', 'បញ្ហាផលិតផល', '产品问题', 'Purchasing', 3, true],
    ['Other', 'ផ្សេងៗ', '其他', 'Customer Service', 7, true]
  ],
  Departments: [['Customer Service', 'សេវាអតិថិជន', '客户服务部'], ['Operations', 'ប្រតិបត្តិការ', '运营部'], ['Purchasing', 'ការទិញ', '采购部'], ['Marketing', 'ទីផ្សារ', '市场部'],
    ['Online', 'អនឡាញ', '线上部'], ['HR', 'ធនធានមនុស្ស', '人事部'], ['IT', 'ព័ត៌មានវិទ្យា', '信息技术部']],
  Topics: [['Staff attitude', 'ឥរិយាបថបុគ្គលិក', '员工态度'], ['Long wait at cashier', 'រង់ចាំយូរនៅបេឡាករ', '收银等候时间长'], ['Out of stock', 'អស់ស្តុក', '缺货'], ['Price or promotion', 'តម្លៃ ឬប្រូម៉ូសិន', '价格或促销'],
    ['Product quality', 'គុណភាពផលិតផល', '产品质量'], ['Expired or damaged product', 'ផលិតផលផុតកំណត់ ឬខូច', '产品过期或损坏'], ['Wrong or missing item', 'ទំនិញខុស ឬខ្វះ', '错发或漏发商品'], ['Delivery delay', 'ដឹកជញ្ជូនយឺត', '配送延误'],
    ['Return or exchange', 'ប្តូរ ឬសងទំនិញ', '退换货'], ['Store cleanliness', 'អនាម័យហាង', '店内卫生'], ['Parking or facilities', 'ចំណត ឬបរិក្ខារ', '停车或设施'], ['Staff praise', 'សរសើរបុគ្គលិក', '表扬员工']]
};
/* Customers do not choose a category. Until the team sets one, a new case has these. */
const UNSORTED = { department: 'Customer Service', days: 3 };
const LANGS = ['km', 'en', 'zh'];
const langOf = v => (LANGS.includes(String(v)) ? String(v) : 'km');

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
  const about = {
    km: ['ផ្ញើមតិទៅ Baby Outlet និងតាមដានរហូតដល់បានដោះស្រាយ។', 'សូមប្រាប់ Baby Outlet ពីអ្វីដែលអ្នកគិត។ ចុច Start រួចចុចប៊ូតុង Feedback ដើម្បីផ្ញើសំណូមពរ ការសរសើរ ឬបញ្ហា។'],
    en: ['Share feedback with Baby Outlet and follow it until it is solved.', 'Tell Baby Outlet what you think. Tap Start, then the Feedback button, to send a suggestion, compliment or problem.'],
    zh: ['向 Baby Outlet 提交反馈，并跟进直至解决。', '欢迎告诉 Baby Outlet 您的想法。点击 Start，再点击 Feedback 按钮，即可提交建议、表扬或问题。']
  };
  const calls = [
    ['setChatMenuButton', { menu_button: { type: 'web_app', text: 'Feedback', web_app: { url: prop('WEBAPP_URL') } } }]
  ];
  // Khmer is the default; Telegram shows English or Chinese to people whose phone uses that language.
  LANGS.forEach(l => {
    const code = l === 'km' ? {} : { language_code: l };
    calls.push(['setMyShortDescription', Object.assign({ short_description: about[l][0] }, code)], ['setMyDescription', Object.assign({ description: about[l][1] }, code)]);
  });
  calls.forEach(([m, p]) => { const r = tg(m, p); if (!r.ok) throw new Error(m + ': ' + r.description); });
}
function photoFolder() {
  const id = prop('PHOTO_FOLDER_ID');
  if (id) return DriveApp.getFolderById(id);
  const f = DriveApp.createFolder('Baby Outlet Feedback photos and videos');
  PropertiesService.getScriptProperties().setProperty('PHOTO_FOLDER_ID', f.getId());
  return f;
}

/* ---------------- web app ---------------- */
function doGet() { return out({ ok: true, app: 'Baby Outlet Feedback API' }); }

// videoPart is here because it changes no sheet: slow uploads must not hold the lock and block other customers.
const READS = { bootstrap, photo, video, videoPart, myCase, case: teamCaseDetail };
const WRITES = { submit, reply, confirm, joinTeam, setStatus, addEvent, assign, addTask, toggleTask, saveMember, setLang, hello };
let outbox = [];

function doPost(e) {
  outbox = []; names = null;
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
/** Checks that Telegram itself signed this text and that it is recent. Returns its fields. */
function signed(text) {
  const token = prop('BOT_TOKEN');
  if (!token) throw new Error('BOT_TOKEN is not set on the server.');
  const pairs = String(text).split('&').map(p => { const i = p.indexOf('='); return [p.slice(0, i), decodeURIComponent(p.slice(i + 1).replace(/\+/g, ' '))]; });
  const data = {}; pairs.forEach(([k, v]) => data[k] = v);
  const check = pairs.filter(([k]) => k !== 'hash').map(([k, v]) => k + '=' + v).sort().join('\n');
  const bytes = s => Utilities.newBlob(s).getBytes();
  const secret = Utilities.computeHmacSha256Signature(bytes(token), bytes('WebAppData'));
  const hex = Utilities.computeHmacSha256Signature(bytes(check), secret).map(b => ('0' + (b & 255).toString(16)).slice(-2)).join('');
  if (hex !== data.hash) throw new Error('Could not verify Telegram sign-in.');
  if (Date.now() / 1000 - Number(data.auth_date) > 2 * 86400) throw new Error('Session expired: close and reopen the app.');
  return data;
}
function auth(initData) {
  if (!initData) throw new Error('Open the app from the Telegram bot.');
  const data = signed(initData);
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

/* canSee: outlet managers and staff see only their own outlet's feedback; department managers,
   management, top management and admins see everything.
   canWork: may move the case forward. canManage: may also change who is responsible and the target date. */
const OUTLET_ROLES = ['staff', 'outlet_manager'];
function canSee(me, c) {
  return OUTLET_ROLES.includes(me.role) ? !!me.outlet && me.outlet === c.outlet : ROLES.includes(me.role);
}
function canWork(me, c) {
  return canSee(me, c) && (isTop(me) || c.owner_id === me.id || OUTLET_ROLES.includes(me.role) || (!!me.department && me.department === c.department));
}
function canManage(me, c) {
  return isTop(me) || (me.role === 'outlet_manager' && canSee(me, c)) || (me.role === 'dept_manager' && (me.department === c.department || c.owner_id === me.id));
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
    return { _row: m._row, id: String(m.telegram_id).trim(), name: String(m.name), role, outlet: String(m.outlet || ''), department: String(m.department || ''), active: isOn(m.active) && !!role, lang: langOf(m.lang) };
  });
}
function cases() {
  return rowsOf('Cases').map(c => {
    ['ref', 'outlet', 'category', 'message', 'photos', 'video', 'name', 'phone', 'customer_id', 'username', 'department', 'owner_id', 'topic'].forEach(k => c[k] = String(c[k] == null ? '' : c[k]));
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
function categories() { return rowsOf('Categories').filter(c => isOn(c.active)).map(c => ({ name: String(c.category), km: String(c.category_km || ''), zh: String(c.category_zh || ''), department: String(c.department || ''), days: Number(c.target_days) || 7 })); }
function outlets() { return rowsOf('Outlets').filter(o => isOn(o.active)).map(o => ({ name: String(o.outlet), km: String(o.outlet_km || ''), zh: String(o.outlet_zh || '') })); }
function departments() { return rowsOf('Departments').map(d => ({ name: String(d.department), km: String(d.department_km || ''), zh: String(d.department_zh || '') })); }
function topics() { return rowsOf('Topics').map(d => ({ name: String(d.topic), km: String(d.topic_km || ''), zh: String(d.topic_zh || '') })); }
const has = (list, name) => list.some(x => x.name === name);
function addEv(ref, kind, text, me, status) {
  append('Events', { id: Utilities.getUuid(), ref, at: stamp(), kind, status: status || '', text: text || '', by: me.name, by_id: me.id });
}
function log(me, action, detail) { append('Log', { at: stamp(), telegram_id: me.id, name: me.name, action, detail: clip(detail, 300) }); }

/* ---------------- what each side may see ---------------- */
const PUBLIC_KINDS = ['status', 'public', 'customer'];
/** Customer copy: no staff names, status notes, internal comments, tasks, owner or target date. */
function forCustomer(c, events) {
  const o = { ref: c.ref, at: c.at, outlet: c.outlet, message: c.message, photos: idList(c.photos).length, video: idList(c.video).length, status: c.status, updated_at: c.updated_at, rating: c.rating };
  if (events) o.events = events.filter(e => e.ref === c.ref && PUBLIC_KINDS.includes(e.kind)).map(e => ({ at: e.at, kind: e.kind, status: e.status, text: e.kind === 'status' ? '' : String(e.text) }));
  return o;
}
/** Team copy: a private name is shown to management only, contact details to people who manage the case. */
function forTeam(me, c) {
  return {
    ref: c.ref, at: c.at, outlet: c.outlet, category: c.category, message: c.message, photos: idList(c.photos).length, video: idList(c.video).length,
    name: c.private && !isTop(me) ? '' : c.name, private: c.private,
    contact: canManage(me, c) && (!c.private || isTop(me)) ? { phone: c.phone, username: c.username, id: c.customer_id } : null,
    status: c.status, priority: c.priority, department: c.department, owner_id: c.owner_id, due: c.due, topic: c.topic,
    updated_at: c.updated_at, resolved_at: c.resolved_at, closed_at: c.closed_at, rating: c.rating, reopened: c.reopened,
    canWork: canWork(me, c), canManage: canManage(me, c)
  };
}
const idList = v => String(v || '').split(',').filter(Boolean);

function bootstrap(me) {
  const all = cases(), known = isTeam(me) ? null : customer(me.id);
  const res = {
    me: { id: me.id, name: me.name, role: me.role, outlet: me.outlet, department: me.department, pending: me.pending,
      greet: !isTeam(me) && (!known || known.name !== me.name || known.username !== me.username || known.last_seen.slice(0, 10) !== stamp().slice(0, 10)), askPhone: !isTeam(me) && !(known && known.phone) },
    today: dayPlus(0), outlets: outlets(), categories: categories(),
    mine: all.filter(c => c.customer_id === me.id).reverse().map(c => forCustomer(c))
  };
  if (isTeam(me)) {
    const members = team(), cutoff = new Date(now().getTime() - 400 * 86400000).toISOString();
    res.departments = departments(); res.topics = topics();
    const seen = all.filter(c => canSee(me, c)), refs = new Set(seen.map(c => c.ref));
    res.cases = seen.filter(c => c.at >= cutoff || c.status !== 'Closed').reverse().map(c => forTeam(me, c));
    res.tasks = rowsOf('Tasks').filter(t => refs.has(String(t.ref)) && (!t.done_at || t.done_at >= cutoff)).map(taskOut);
    res.team = members.filter(m => m.active).map(m => ({ id: m.id, name: m.name, role: m.role, outlet: m.outlet, department: m.department }));
    if (me.role === 'admin' || me.role === 'outlet_manager') res.members = members.filter(m => managesMember(me, m)).map(memberOut);
  }
  return res;
}
/** The admin manages everyone. An outlet manager manages the staff, and new requests, of their own outlet. */
function managesMember(me, m) {
  return me.role === 'admin' || (me.role === 'outlet_manager' && !!me.outlet && m.outlet === me.outlet && ['', 'staff'].includes(m.role));
}
const memberOut = m => ({ id: m.id, name: m.name, role: m.role, outlet: m.outlet, department: m.department, active: m.active });
const taskOut = t => ({ id: String(t.id), ref: String(t.ref), text: String(t.text), assignee_id: String(t.assignee_id), due: String(t.due || '').slice(0, 10), done: !!t.done_at, by: String(t.by) });

/** A case this team member may see. Others get the same answer as for a number that does not exist. */
function seenCase(me, ref) {
  needTeam(me);
  const c = findCase(ref);
  if (!canSee(me, c)) throw new Error('Feedback not found.');
  return c;
}
function detail(me, ref) {
  const c = seenCase(me, ref);
  return {
    case: forTeam(me, c),
    events: rowsOf('Events').filter(e => String(e.ref) === c.ref).map(e => ({
      at: e.at, kind: e.kind, status: e.status, text: String(e.text), by: e.kind === 'customer' || (e.kind === 'status' && e.by_id === c.customer_id) ? 'Customer' : String(e.by)
    })),
    tasks: rowsOf('Tasks').filter(t => String(t.ref) === c.ref).map(taskOut)
  };
}
function teamCaseDetail(me, r) { return detail(me, r.ref); }
function ownCase(me, ref) {
  const c = findCase(ref);
  if (c.customer_id !== me.id) throw new Error('Feedback not found.');
  return c;
}
function myCase(me, r) { return { case: forCustomer(ownCase(me, r.ref), rowsOf('Events')) }; }
/** A photo or video opens for the customer who sent it and for team members who may see the case. */
function mediaCase(me, ref) { return isTeam(me) && findCase(ref).customer_id !== me.id ? seenCase(me, ref) : ownCase(me, ref); }
const fileData = id => Utilities.base64Encode(DriveApp.getFileById(id).getBlob().getBytes());
function photo(me, r) {
  const id = idList(mediaCase(me, r.ref).photos)[Number(r.i)];
  if (!id) throw new Error('Photo not found.');
  return { data: 'data:image/jpeg;base64,' + fileData(id) };
}

/* A video is too big for one Apps Script request, so the phone sends it in parts before the feedback itself.
   The parts stay separate files in the folder, and the app puts them together again to play the video. */
const VIDEO = { part: 4 * 1024 * 1024, parts: 13, partsPerDay: 100 };
const videoName = (me, nonce, i) => 'video-' + me.id + '-' + String(nonce).replace(/\W/g, '').slice(0, 40) + '-' + i;
function videoPart(me, r) {
  const i = Number(r.i), b64 = String(r.data);
  if (!(Number.isInteger(i) && i >= 0 && i < VIDEO.parts) || b64.length > VIDEO.part * 4 / 3 + 4) throw new Error('The video is too large.');
  const cache = CacheService.getScriptCache(), key = 'video:' + me.id, used = Number(cache.get(key)) || 0;
  if (used >= VIDEO.partsPerDay) throw new Error('Too many videos. Please try again tomorrow.');
  const bytes = Utilities.base64Decode(b64);
  if (i === 0 && !isVideo(bytes)) throw new Error('This file is not a video.');
  cache.put(key, String(used + 1), 21600);
  return { id: photoFolder().createFile(Utilities.newBlob(bytes, 'application/octet-stream', videoName(me, r.nonce, i))).getId() };
}
/** MP4, MOV and 3GP have "ftyp" at byte 4; WebM starts with 1A 45 DF A3. */
function isVideo(b) {
  const starts = (at, sign) => sign.every((x, k) => (b[at + k] & 255) === x);
  return starts(4, [0x66, 0x74, 0x79, 0x70]) || starts(0, [0x1A, 0x45, 0xDF, 0xA3]);
}
/** Only parts that this customer uploaded for this same feedback are accepted. */
function videoIds(me, r) {
  const ids = (Array.isArray(r.video) ? r.video : []).map(String);
  const mine = (id, i) => { try { return DriveApp.getFileById(id).getName() === videoName(me, r.nonce, i); } catch (e) { return false; } };
  if (ids.length > VIDEO.parts || !ids.every(mine)) throw new Error('Video not found.');
  return ids;
}
function video(me, r) {
  const id = idList(mediaCase(me, r.ref).video)[Number(r.i)];
  if (!id) throw new Error('Video not found.');
  return { data: fileData(id) };
}

/* ---------------- customer actions ---------------- */
function customer(id) {
  const c = rowsOf('Customers').find(x => String(x.telegram_id) === id);
  if (c) ['telegram_id', 'name', 'username', 'phone', 'last_seen'].forEach(k => c[k] = String(c[k] || ''));
  return c;
}
/** Runs when a customer opens the app: saves their Telegram ID, name and username, and the phone number once they share it. */
function hello(me, r) {
  if (isTeam(me)) return {};
  const old = customer(me.id), c = old || { telegram_id: me.id, phone: '', first_seen: stamp() };
  if (r.contact) {
    const p = JSON.parse(signed(r.contact).contact || '{}');
    if (String(p.user_id) !== me.id) throw new Error('Could not verify Telegram sign-in.');
    c.phone = '+' + String(p.phone_number).replace(/\D/g, '').slice(0, 20);
    cases().filter(x => x.customer_id === me.id && x.phone !== c.phone && x.status !== 'Closed').forEach(x => { x.phone = c.phone; saveRow('Cases', x); });
  }
  c.name = me.name; c.username = me.username; c.last_seen = stamp();
  if (r.lang) c.lang = langOf(r.lang);
  if (old) saveRow('Customers', c); else append('Customers', c);
  return { phone: !!c.phone };
}
function submit(me, r) {
  const cache = CacheService.getScriptCache(), key = 'sub:' + me.id + ':' + clip(r.nonce, 40);
  const again = r.nonce && cache.get(key); // the phone retried after a lost connection
  if (again) return { ref: again, mine: mineOf(me) };

  const outlet = clip(r.outlet, 80);
  if (!outlets().some(o => o.name === outlet)) throw new Error('Choose an outlet.');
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

  const video = videoIds(me, r);

  const ref = nextRef();
  const folder = blobs.length ? photoFolder() : null;
  const ids = blobs.map(([bytes, i]) => folder.createFile(Utilities.newBlob(bytes, 'image/jpeg', ref + '-' + (i + 1) + '.jpg')).getId());
  const members = team().filter(m => m.active);
  const owner = members.find(m => m.role === 'outlet_manager' && m.outlet === outlet) || members.find(m => m.role === 'dept_manager' && m.department === UNSORTED.department);
  const c = {
    ref, at: stamp(), outlet, category: '', message, photos: ids.join(','), video: video.join(','), name: me.name, private: !!r.private,
    phone: (customer(me.id) || { phone: '' }).phone, customer_id: me.id, username: me.username, lang: langOf(r.lang), status: 'New',
    priority: 'Normal', department: UNSORTED.department, owner_id: owner ? owner.id : '', due: dayPlus(UNSORTED.days),
    topic: '', updated_at: stamp(), resolved_at: '', closed_at: '', rating: '', reopened: 0
  };
  append('Cases', c);
  addEv(ref, 'status', '', me, 'New');
  if (r.nonce) cache.put(key, ref, 21600);

  tellCustomer(c, MSG.received);
  const vars = { ref, outlet: c.outlet, text: clip(message, 500), owner: owner ? owner.name : '', department: c.department, due: c.due };
  members.filter(m => (owner && m.id === owner.id) || m.outlet === outlet || (m.role === 'dept_manager' && m.department === c.department) || (!prop('REPORT_CHAT_ID') && TOP.includes(m.role)))
    .forEach(m => say(m, 'newCase', vars, ref));
  sayGroup('newCase', vars);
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
  tellResponsible(c, 'replied', { text: clip(text, 500) });
  return myCase(me, r);
}
/** Optional: a customer who opens a resolved case may say whether it is solved. Yes closes it, no reopens it. */
function confirm(me, r) {
  const c = ownCase(me, r.ref), note = clip(r.text, 2000);
  if (c.status !== 'Resolved') throw new Error('This feedback is not waiting for your answer.');
  if (r.solved) {
    const stars = Math.min(5, Math.max(1, Math.round(Number(r.rating)) || 0));
    if (!Number(r.rating)) throw new Error('Please choose a rating.');
    c.rating = stars; c.status = 'Closed'; c.closed_at = stamp();
    addEv(c.ref, 'customer', '★★★★★'.slice(0, stars) + '☆☆☆☆☆'.slice(stars) + (note ? '\n' + note : ''), me);
    addEv(c.ref, 'status', '', me, 'Closed');
    tellResponsible(c, 'confirmed', { stars, text: clip(note, 500) });
  } else {
    if (!note) throw new Error('Please tell us what is still not right.');
    c.status = 'In Progress'; c.resolved_at = ''; c.reopened += 1;
    if (c.due < dayPlus(2)) c.due = dayPlus(2);
    addEv(c.ref, 'customer', note, me);
    addEv(c.ref, 'status', '', me, 'In Progress');
    const vars = { ref: c.ref, text: clip(note, 500), due: c.due };
    tellResponsible(c, 'reopened', vars);
    sayGroup('reopened', vars);
  }
  c.updated_at = stamp(); saveRow('Cases', c);
  return myCase(me, r);
}
/** A colleague asks for team access and says which outlet they work at (empty for the office). The very first one becomes the admin. */
function joinTeam(me, r) {
  const all = team(), have = all.find(m => m.id === me.id);
  if (have && have.active) return { role: have.role };
  const first = !all.some(m => m.active && m.role === 'admin');
  const label = me.name + (me.username ? ' (@' + me.username + ')' : '');
  const row = { telegram_id: me.id, name: first ? me.name : label, role: first ? 'admin' : '', outlet: first || !outlets().some(o => o.name === r.outlet) ? '' : r.outlet, department: '', active: first, added_at: stamp(), lang: langOf(r.lang) };
  if (have) { if (first) saveRow('Team', Object.assign({ _row: have._row }, row)); }
  else append('Team', row);
  log(me, 'joinTeam', first ? 'first admin' : 'requested');
  if (!first && !have) all.filter(m => m.active && (m.role === 'admin' || (m.role === 'outlet_manager' && m.outlet === row.outlet))).forEach(a => say(a, 'join', { who: label, outlet: row.outlet }));
  return { role: first ? 'admin' : 'customer', pending: !first };
}

/* ---------------- team actions ---------------- */
function workable(me, ref) {
  const c = seenCase(me, ref);
  if (!canWork(me, c)) throw new Error('Only the responsible outlet, department or person can do this. You can still add an internal comment.');
  return c;
}
/** The note is for the team. Customers are not messaged; they see the new status if they open the app. */
function setStatus(me, r) {
  const c = workable(me, r.ref), text = clip(r.text, 2000);
  if (!STATUSES.includes(r.status) || r.status === 'New') throw new Error('Choose a status.');
  if (r.status === c.status) throw new Error('The case already has this status.');
  if ((r.status === 'Closed' || c.status === 'Closed') && !canManage(me, c)) throw new Error('Only a manager can close or reopen a case.');
  if (['Resolved', 'Closed'].includes(r.status) && !text) throw new Error('Write what was done.');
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
  return detail(me, c.ref);
}
function addEvent(me, r) {
  const text = clip(r.text, 2000);
  if (!text) throw new Error('Write something first.');
  let c;
  if (r.kind === 'internal') c = seenCase(me, r.ref); // everyone who sees the case may comment
  else if (r.kind === 'public' || r.kind === 'action') c = workable(me, r.ref);
  else throw new Error('Unknown update type.');
  addEv(c.ref, r.kind, text, me);
  c.updated_at = stamp(); saveRow('Cases', c);
  if (r.kind === 'public') tellCustomer(c, MSG.update, text);
  else if (c.owner_id && c.owner_id !== me.id) sayTo(c.owner_id, r.kind, { ref: c.ref, who: me.name, text: clip(text, 500) }, c.ref);
  return detail(me, c.ref);
}
/** The first time a category is set, the department, target date and priority follow it, unless they are changed in the same save. */
function assign(me, r) {
  const c = workable(me, r.ref), members = team(), changes = [];
  const nameOf = id => (members.find(m => m.id === id) || { name: 'nobody' }).name;
  const set = (k, v, label, show) => { if (v !== undefined && v !== c[k]) { changes.push(`${label}: ${show(c[k])} → ${show(v)}`); c[k] = v; } };
  const plain = v => v || 'none';
  const before = c.owner_id;
  if (r.topic !== undefined && r.topic && !has(topics(), r.topic)) throw new Error('Choose a topic from the list.');
  if (r.priority !== undefined && !PRIORITIES.includes(r.priority)) throw new Error('Choose a priority.');
  if (r.category !== undefined && r.category !== c.category) {
    const cat = categories().find(x => x.name === r.category), first = !c.category;
    if (!cat) throw new Error('Choose a category.');
    set('category', cat.name, 'Category', plain);
    if (first) {
      const same = k => r[k] === undefined || r[k] === c[k];
      const follow = { department: same('department') && cat.department, due: same('due') && Utilities.formatDate(new Date(new Date(c.at).getTime() + cat.days * 86400000), TZ, 'yyyy-MM-dd'), priority: same('priority') && cat.name === 'Complaint' && 'High' };
      const labels = { department: 'Department', due: 'Target date', priority: 'Priority' };
      Object.keys(follow).forEach(k => { if (follow[k]) { set(k, follow[k], labels[k], plain); r[k] = c[k]; } });
    }
  }
  set('topic', r.topic, 'Topic', plain);
  set('priority', r.priority, 'Priority', plain);
  const moves = [['department', r.department], ['owner_id', r.owner_id], ['due', r.due]].some(([k, v]) => v !== undefined && v !== c[k]);
  if (moves) {
    if (!canManage(me, c)) throw new Error('Only a manager can change who is responsible or the target date.');
    if (r.department && !has(departments(), r.department)) throw new Error('Choose a department from the list.');
    if (r.owner_id && !members.some(m => m.id === r.owner_id && m.active)) throw new Error('Choose an active team member.');
    if (r.owner_id && r.owner_id !== c.owner_id && !canSee(members.find(m => m.id === r.owner_id), c)) throw new Error('This person works at another outlet and cannot see this feedback.');
    if (r.due !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(r.due)) throw new Error('Every case needs a target date.');
    set('department', r.department, 'Department', plain);
    set('owner_id', r.owner_id, 'Responsible', nameOf);
    set('due', r.due, 'Target date', plain);
  }
  if (changes.length) {
    c.updated_at = stamp(); saveRow('Cases', c);
    addEv(c.ref, 'assign', changes.join('\n'), me);
    if (c.owner_id && c.owner_id !== before && c.owner_id !== me.id) sayTo(c.owner_id, 'assigned', { ref: c.ref, category: c.category, outlet: c.outlet, text: clip(c.message, 400), due: c.due }, c.ref);
  }
  return detail(me, c.ref);
}
function addTask(me, r) {
  const c = workable(me, r.ref), text = clip(r.text, 500);
  if (!text) throw new Error('Describe the task.');
  const who = team().find(m => m.id === String(r.assignee_id) && m.active);
  if (!who) throw new Error('Choose who does the task.');
  if (!canSee(who, c)) throw new Error('This person works at another outlet and cannot see this feedback.');
  const due = /^\d{4}-\d{2}-\d{2}$/.test(r.due) ? r.due : c.due;
  append('Tasks', { id: Utilities.getUuid(), ref: c.ref, at: stamp(), text, assignee_id: who.id, due, done_at: '', by: me.name });
  addEv(c.ref, 'task', `Task for ${who.name}: ${text}`, me);
  c.updated_at = stamp(); saveRow('Cases', c);
  if (who.id !== me.id) say(who, 'task', { ref: c.ref, who: me.name, text, due }, c.ref);
  return detail(me, c.ref);
}
function toggleTask(me, r) {
  needTeam(me);
  const t = rowsOf('Tasks').find(x => String(x.id) === String(r.id));
  if (!t) throw new Error('Task not found.');
  const c = seenCase(me, t.ref);
  if (String(t.assignee_id) !== me.id && !canWork(me, c)) throw new Error('This task belongs to someone else.');
  t.assignee_id = String(t.assignee_id); t.done_at = r.done ? stamp() : '';
  saveRow('Tasks', t);
  addEv(c.ref, 'task', (r.done ? 'Task done: ' : 'Task reopened: ') + t.text, me);
  if (r.done && c.owner_id && c.owner_id !== me.id) sayTo(c.owner_id, 'taskDone', { ref: c.ref, who: me.name, text: t.text }, c.ref);
  return detail(me, c.ref);
}
function saveMember(me, r) {
  const found = team().find(x => x.id === String(r.id));
  if (!['admin', 'outlet_manager'].includes(me.role)) throw new Error('Only the admin or the outlet manager can manage the team.');
  if (!found || !managesMember(me, found)) throw new Error('Person not found.');
  if (me.role === 'outlet_manager') r = { id: r.id, active: r.active, role: 'staff', outlet: me.outlet }; // never more than staff of this outlet
  const m = rowsOf('Team').find(x => x._row === found._row);
  const role = ROLES.includes(r.role) ? r.role : '', active = !!(r.active && role), was = isOn(m.active) && ROLES.includes(String(m.role));
  if (String(r.id) === me.id && (role !== 'admin' || !active)) throw new Error('You cannot remove your own admin role.');
  if (active && ['staff', 'outlet_manager'].includes(role) && !r.outlet) throw new Error('Choose the outlet for this person.');
  if (active && role === 'dept_manager' && !r.department) throw new Error('Choose the department for this person.');
  m.telegram_id = String(m.telegram_id).trim(); m.role = role; m.active = active;
  m.outlet = ['staff', 'outlet_manager'].includes(role) ? clip(r.outlet, 80) : '';
  m.department = role === 'dept_manager' ? clip(r.department, 80) : '';
  saveRow('Team', m);
  log(me, 'saveMember', r.id + ' ' + role + ' ' + (active ? 'active' : 'inactive'));
  if (active && !was) sayTo(m.telegram_id, 'access', {});
  return { members: team().filter(x => managesMember(me, x)).map(memberOut) };
}

/** Remembers the chosen language, so Telegram messages come in it too. */
function setLang(me, r) {
  const lang = langOf(r.lang);
  rowsOf('Team').filter(m => String(m.telegram_id).trim() === me.id && langOf(m.lang) !== lang).forEach(m => { m.telegram_id = me.id; m.lang = lang; saveRow('Team', m); });
  cases().filter(c => c.customer_id === me.id && c.status !== 'Closed' && c.lang !== lang).forEach(c => { c.lang = lang; saveRow('Cases', c); });
  return {};
}

/* ---------------- Telegram messages ---------------- */
const MSG = {
  received: { km: '💛 សូមអរគុណ! យើងបានទទួលមតិរបស់អ្នកហើយ។', en: '💛 Thank you! We received your feedback.', zh: '💛 谢谢您！我们已收到您的反馈。' },
  update: { km: '💬 Baby Outlet បានផ្ញើព័ត៌មានថ្មីជូនអ្នក។', en: '💬 Baby Outlet sent you an update.', zh: '💬 Baby Outlet 给您发来了新消息。' },
  open: { km: 'បើកមតិរបស់ខ្ញុំ', en: 'Open my feedback', zh: '打开我的反馈' }
};
/* Messages to the team. {name} parts are filled in by fill(). */
const TEAM_MSG = {
  newCase: {
    km: '🆕 {ref} · {outlet}\n\n{text}\n\nអ្នកទទួលខុសត្រូវ៖ {owner} ({department})\nថ្ងៃកំណត់៖ {due}',
    en: '🆕 {ref} · {outlet}\n\n{text}\n\nResponsible: {owner} ({department})\nTarget: {due}',
    zh: '🆕 {ref} · {outlet}\n\n{text}\n\n负责人：{owner}（{department}）\n目标日期：{due}'
  },
  replied: { km: '💬 {ref}៖ អតិថិជនបានឆ្លើយតប\n\n{text}', en: '💬 {ref}: the customer replied\n\n{text}', zh: '💬 {ref}：客户已回复\n\n{text}' },
  confirmed: { km: '✅ {ref} បានបិទ៖ អតិថិជនបញ្ជាក់ថាបានដោះស្រាយ ({stars}/5)\n\n{text}', en: '✅ {ref} closed: the customer confirmed it is solved ({stars}/5)\n\n{text}', zh: '✅ {ref} 已关闭：客户确认问题已解决（{stars}/5）\n\n{text}' },
  reopened: { km: '🔁 {ref} បើកឡើងវិញ៖ អតិថិជនថាមិនទាន់ដោះស្រាយ\n\n{text}\n\nថ្ងៃកំណត់ថ្មី៖ {due}', en: '🔁 {ref} reopened: the customer says it is not solved\n\n{text}\n\nNew target: {due}', zh: '🔁 {ref} 重新打开：客户表示问题未解决\n\n{text}\n\n新目标日期：{due}' },
  join: { km: '🙋 {who} សុំចូលក្រុមមតិអតិថិជន។\n{outlet}\nសូមបើក Feedback → ក្រុម ដើម្បីអនុម័ត។', en: '🙋 {who} asks to join the feedback team.\n{outlet}\nOpen Feedback → Team to approve.', zh: '🙋 {who} 申请加入反馈团队。\n{outlet}\n请打开 Feedback → 团队 进行批准。' },
  action: { km: '🛠 {who} បានកត់ត្រាសកម្មភាពលើ {ref}\n\n{text}', en: '🛠 Action recorded on {ref} by {who}\n\n{text}', zh: '🛠 {who} 在 {ref} 记录了已采取的措施\n\n{text}' },
  internal: { km: '📝 {who} បានសរសេរមតិផ្ទៃក្នុងលើ {ref}\n\n{text}', en: '📝 Internal comment on {ref} by {who}\n\n{text}', zh: '📝 {who} 在 {ref} 添加了内部备注\n\n{text}' },
  assigned: { km: '👤 ឥឡូវនេះអ្នកទទួលខុសត្រូវលើ {ref}\n{category} · {outlet}\n\n{text}\n\nថ្ងៃកំណត់៖ {due}', en: '👤 You are now responsible for {ref}\n{category} · {outlet}\n\n{text}\n\nTarget: {due}', zh: '👤 您现在负责 {ref}\n{category} · {outlet}\n\n{text}\n\n目标日期：{due}' },
  task: { km: '📌 កិច្ចការថ្មីពី {who} លើ {ref}\n\n{text}\n\nកំណត់ត្រឹម៖ {due}', en: '📌 New task from {who} on {ref}\n\n{text}\n\nDue: {due}', zh: '📌 {who} 在 {ref} 给您分配了新任务\n\n{text}\n\n到期日：{due}' },
  taskDone: { km: '☑️ {who} បានធ្វើកិច្ចការរួចរាល់លើ {ref}\n\n{text}', en: '☑️ Task done on {ref} by {who}\n\n{text}', zh: '☑️ {who} 已完成 {ref} 的任务\n\n{text}' },
  access: { km: '✅ ឥឡូវនេះអ្នកមានសិទ្ធិចូលក្រុមមតិអតិថិជន Baby Outlet។ សូមបិទកម្មវិធី ហើយចុច Feedback ម្ដងទៀត។', en: '✅ You now have access to the Baby Outlet feedback team. Close the app and tap Feedback again.', zh: '✅ 您已获准加入 Baby Outlet 反馈团队。请关闭应用，再次点击 Feedback。' },
  today: { km: '⏰ មតិអតិថិជនដែលត្រូវការអ្នកថ្ងៃនេះ', en: '⏰ Customer feedback that needs you today', zh: '⏰ 今天需要您处理的客户反馈' },
  lateLine: { km: '• {ref} {category}, {outlet}៖ ហួសកំណត់តាំងពី {due}', en: '• {ref} {category}, {outlet}: overdue since {due}', zh: '• {ref} {category}，{outlet}：{due} 起逾期' },
  dueLine: { km: '• {ref} {category}, {outlet}៖ កំណត់ត្រឹមថ្ងៃនេះ', en: '• {ref} {category}, {outlet}: due today', zh: '• {ref} {category}，{outlet}：今天到期' },
  taskLine: { km: '• កិច្ចការលើ {ref}៖ {text}', en: '• Task on {ref}: {text}', zh: '• {ref} 的任务：{text}' },
  summary: { km: '📋 មតិអតិថិជន {day}\nថ្មីក្នុង ២៤ ម៉ោងចុងក្រោយ៖ {fresh}\nមិនទាន់ដោះស្រាយ៖ {open}\nហួសកំណត់៖ {late}\nគ្មានអ្នកទទួលខុសត្រូវ៖ {nobody}', en: '📋 Customer feedback, {day}\nNew in the last 24 hours: {fresh}\nPending: {open}\nOverdue: {late}\nNobody responsible: {nobody}', zh: '📋 客户反馈 {day}\n过去 24 小时新增：{fresh}\n待处理：{open}\n已逾期：{late}\n无人负责：{nobody}' },
  open: { km: 'បើកករណី', en: 'Open case', zh: '打开反馈单' },
  noOwner: { km: 'មិនទាន់មាន សូមកំណត់', en: 'nobody yet, please assign', zh: '暂无，请指定' },
  noCategory: { km: 'មិនទាន់ចាត់ប្រភេទ', en: 'Not sorted yet', zh: '尚未分类' },
  office: { km: 'ការិយាល័យ', en: 'Office', zh: '办公室' }
};
let names = null; // outlet, category and department names, read once per request
function fill(key, lang, vars) {
  names = names || { outlet: outlets(), category: categories(), department: departments() };
  const v = Object.assign({}, vars);
  Object.keys(names).forEach(k => { if (k in v) { const o = names[k].find(x => x.name === v[k]); v[k] = (o && lang !== 'en' && o[lang]) || v[k]; } });
  if (v.category === '') v.category = TEAM_MSG.noCategory[lang];
  if (v.outlet === '') v.outlet = TEAM_MSG.office[lang]; // only access requests come without an outlet
  if (v.owner === '') v.owner = TEAM_MSG.noOwner[lang];
  return TEAM_MSG[key][lang].replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] : m)).trim();
}
function say(member, key, vars, ref) { send(member.id, fill(key, member.lang, vars), ref, TEAM_MSG.open[member.lang]); }
function sayTo(id, key, vars, ref) { const m = team().find(x => x.id === id); if (m && (!ref || (m.active && canSee(m, findCase(ref))))) say(m, key, vars, ref); }
function sayGroup(key, vars) { if (prop('REPORT_CHAT_ID')) send(prop('REPORT_CHAT_ID'), fill(key, langOf(prop('GROUP_LANG')), vars)); }
/* Customers get only two kinds of message: one thank-you with their reference number, and what the team chooses to send. */
function tellCustomer(c, msg, text) {
  const lang = langOf(c.lang);
  send(c.customer_id, `${msg[lang]}\n${c.ref}${text ? '\n\n' + text : ''}`, c.ref, MSG.open[lang]);
}
function tellResponsible(c, key, vars) {
  const members = team().filter(m => m.active && canSee(m, c)), owner = members.find(m => m.id === c.owner_id);
  (owner ? [owner] : members.filter(m => (m.role === 'dept_manager' && m.department === c.department) || TOP.includes(m.role)))
    .forEach(m => say(m, key, Object.assign({ ref: c.ref }, vars), c.ref));
}
/** Queues a message. With a ref it gets a button that opens that case (private chats only). */
function send(chat, text, ref, label) {
  const p = { chat_id: String(chat), text };
  if (ref && prop('WEBAPP_URL')) p.reply_markup = { inline_keyboard: [[{ text: label, web_app: { url: prop('WEBAPP_URL') + '?ref=' + encodeURIComponent(ref) } }]] };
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
  outbox = []; names = null;
  const today = dayPlus(0), members = team().filter(m => m.active);
  const every = cases(), open = every.filter(c => !['Resolved', 'Closed'].includes(c.status)), late = open.filter(c => c.due && c.due < today);
  const tasks = rowsOf('Tasks').filter(t => !t.done_at).map(taskOut);
  members.forEach(m => {
    const mine = open.filter(c => c.owner_id === m.id && c.due <= today && canSee(m, c));
    const todo = tasks.filter(t => t.assignee_id === m.id && t.due <= today && every.some(c => c.ref === t.ref && canSee(m, c)));
    if (!mine.length && !todo.length) return;
    send(m.id, [fill('today', m.lang, {})]
      .concat(mine.slice(0, 15).map(c => fill(c.due < today ? 'lateLine' : 'dueLine', m.lang, c)))
      .concat(todo.slice(0, 15).map(t => fill('taskLine', m.lang, { ref: t.ref, text: clip(t.text, 80) }))).join('\n'));
  });
  const recent = new Date(now().getTime() - 86400000).toISOString();
  const totals = { day: today, fresh: every.filter(c => c.at > recent).length, open: open.length, late: late.length, nobody: open.filter(c => !c.owner_id).length };
  const summary = lang => [fill('summary', lang, totals)].concat(late.length ? [''].concat(late.slice(0, 10).map(c => fill('lateLine', lang, c))) : []).join('\n');
  if (prop('REPORT_CHAT_ID')) send(prop('REPORT_CHAT_ID'), summary(langOf(prop('GROUP_LANG'))));
  else members.filter(m => TOP.includes(m.role)).forEach(m => send(m.id, summary(m.lang)));
  flushOutbox();
}
