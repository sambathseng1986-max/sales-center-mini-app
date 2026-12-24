/* Runs backend/Code.gs with real Telegram signature checks. Usage: node --test feedback/tests/backend.test.js */
const test = require('node:test'), assert = require('node:assert'), crypto = require('node:crypto'), fs = require('node:fs'), path = require('node:path');
require('../demo/gas-mock.js');
const CODE = fs.readFileSync(path.join(__dirname, '../backend/Code.gs'), 'utf8');
const TOKEN = '1:TEST';

function boot() {
  const hmac = (v, k) => Array.from(crypto.createHmac('sha256', Buffer.from(k.map(b => b & 255))).update(Buffer.from(v.map(b => b & 255))).digest()).map(b => (b > 127 ? b - 256 : b));
  const gas = globalThis.makeGas({ hmac }), names = Object.keys(gas).filter(k => k !== '_');
  let t = Date.now();
  const B = new Function(...names, 'clock', CODE + '\nnow=clock;return{doPost,setup,setupBot,morningReminders};')(...names.map(k => gas[k]), () => new Date(t));
  Object.assign(gas._.props, { BOT_TOKEN: TOKEN, WEBAPP_URL: 'https://example.test/feedback/' });
  B.setup(); B.setup(); // running it twice must be harmless
  const sign = (u, over) => {
    const f = Object.assign({ auth_date: String(Math.floor(Date.now() / 1000)), query_id: 'q', user: JSON.stringify(u) }, over);
    const check = Object.keys(f).sort().map(k => k + '=' + f[k]).join('\n');
    const hash = crypto.createHmac('sha256', crypto.createHmac('sha256', 'WebAppData').update(TOKEN).digest()).update(check).digest('hex');
    return new URLSearchParams(Object.assign({}, f, { hash })).toString();
  };
  const raw = o => JSON.parse(B.doPost({ postData: { contents: JSON.stringify(o) } }));
  const as = (u, action, d) => raw(Object.assign({ action, initData: sign(u) }, d));
  const ok = (u, a, d) => { const r = as(u, a, d); assert.ok(r.ok, r.error); return r; };
  const no = (u, a, d, re) => { const r = as(u, a, d); assert.equal(r.ok, false, a + ' should be refused'); if (re) assert.match(r.error, re); };
  const contact = (u, phone_number, user_id = u.id) => sign(u, { contact: JSON.stringify({ user_id, phone_number }) });
  return { B, gas, contact, sign, raw, as, ok, no, sent: gas._.sent, sheet: n => gas._.sheets[n].rows, pass: d => t += d * 864e5 };
}
const U = (id, first_name) => ({ id, first_name });
const boss = U(1, 'Boss'), mgr = U(2, 'Manager TK'), staff = U(3, 'Staff TK'), other = U(4, 'Staff SR'), buyer = U(5, 'Purchasing'), cust = U(50, 'Sok & Co'), cust2 = U(51, 'Lina');
const fb = o => Object.assign({ outlet: 'Toul Kork', message: 'Long wait', lang: 'en' }, o);
function withTeam() {
  const x = boot();
  x.ok(boss, 'joinTeam', { lang: 'en' });
  [[mgr, 'outlet_manager', 'Toul Kork', ''], [staff, 'staff', 'Toul Kork', ''], [other, 'staff', 'Siem Reap', ''], [buyer, 'dept_manager', '', 'Purchasing']]
    .forEach(([u, role, outlet, department]) => { x.ok(u, 'joinTeam', { lang: 'en' }); x.ok(boss, 'saveMember', { id: String(u.id), role, outlet, department, active: true }); });
  x.sent.length = 0;
  return x;
}

test('sign-in: forged, unsigned and old sessions are refused', () => {
  const x = boot();
  assert.match(x.raw({ action: 'bootstrap' }).error, /Telegram bot/);
  assert.match(x.raw({ action: 'bootstrap', initData: x.sign(cust).replace('Sok', 'Bad') }).error, /verify/);
  assert.match(x.raw({ action: 'bootstrap', initData: x.sign(cust, { auth_date: '1000' }) }).error, /expired/);
  x.no(cust, 'constructor', {}, /Unknown action/);
  x.no(cust, 'setup', {}, /Unknown action/);
});

test('team access: only the first request becomes admin, others wait', () => {
  const x = boot();
  assert.equal(x.ok(boss, 'joinTeam', { lang: 'en' }).role, 'admin');
  assert.equal(x.ok(staff, 'joinTeam').pending, true);
  assert.ok(x.sent.some(m => m.chat_id === '1' && /asks to join/.test(m.text)));
  assert.equal(x.ok(staff, 'bootstrap').cases, undefined);
  x.no(staff, 'saveMember', { id: '3', role: 'admin', active: true }, /admin/);
  x.no(boss, 'saveMember', { id: '1', role: 'staff', active: true }, /own admin/);
  x.no(boss, 'saveMember', { id: '3', role: 'staff', active: true }, /outlet/);
});

test('submit: reference, owner, target date, notifications, no duplicate on retry', () => {
  const x = withTeam(), a = x.ok(cust, 'submit', fb({ nonce: 'n1' })), b = x.ok(cust, 'submit', fb({ nonce: 'n1' }));
  assert.match(a.ref, /^BO-\d{4}-0001$/); assert.equal(a.ref, b.ref);
  assert.equal(x.sheet('Cases').length, 2);
  const c = x.ok(boss, 'case', { ref: a.ref }).case;
  assert.equal(c.owner_id, '2'); assert.equal(c.department, 'Customer Service'); assert.equal(c.category, '');
  const to = x.sent.map(m => m.chat_id);
  ['50', '2', '3', '1'].forEach(id => assert.ok(to.includes(id), 'message to ' + id));
  assert.ok(!to.includes('4') && !to.includes('5'));
  assert.match(x.sent[0].reply_markup.inline_keyboard[0][0].web_app.url, /\?ref=BO-/);
  assert.equal(x.ok(boss, 'case', { ref: x.ok(cust, 'submit', fb({ outlet: 'Siem Reap' })).ref }).case.owner_id, ''); // no manager there yet
});

test('submit: bad input, photo type and daily limit', () => {
  const x = withTeam();
  x.no(cust, 'submit', fb({ message: '  ' })); x.no(cust, 'submit', fb({ outlet: '' }), /outlet/); x.no(cust, 'submit', fb({ outlet: 'Nowhere' }), /outlet/);
  x.no(cust, 'submit', fb({ photos: ['data:image/jpeg;base64,' + btoa('<svg>')] }), /images/);
  for (let i = 0; i < 10; i++) x.ok(cust, 'submit', fb());
  x.no(cust, 'submit', fb(), /limit/);
  x.ok(cust2, 'submit', fb());
});

test('text is stored as text: formulas and phone numbers', () => {
  const x = withTeam(); x.ok(cust, 'hello', { contact: x.contact(cust, '85512345678') });
  const { ref } = x.ok(cust, 'submit', fb({ message: '=IMPORTXML("http://x")' }));
  const c = x.ok(boss, 'case', { ref }).case;
  assert.equal(c.message, '=IMPORTXML("http://x")'); assert.equal(c.contact.phone, '+85512345678');
});

test('customers see only their own feedback, and nothing internal', () => {
  const x = withTeam(), { ref } = x.ok(cust, 'submit', fb({ photos: ['data:image/jpeg;base64,' + Buffer.from([255, 216, 255, 1]).toString('base64')] }));
  x.ok(mgr, 'addEvent', { ref, kind: 'internal', text: 'SECRET1' }); x.ok(mgr, 'addEvent', { ref, kind: 'action', text: 'SECRET2' });
  x.ok(mgr, 'addTask', { ref, text: 'SECRET3', assignee_id: '3', due: '' }); x.ok(mgr, 'addEvent', { ref, kind: 'public', text: 'Hello there' });
  const s = JSON.stringify([x.ok(cust, 'myCase', { ref }), x.ok(cust, 'bootstrap')]);
  assert.ok(s.includes('Hello there')); assert.ok(!/SECRET|Manager TK|owner_id|"due"/.test(s));
  assert.ok(!x.sent.some(m => m.chat_id === '50' && /SECRET/.test(m.text)));
  x.no(cust2, 'myCase', { ref }, /not found/); x.no(cust2, 'photo', { ref, i: 0 }, /not found/); x.no(cust2, 'reply', { ref, text: 'x' }); x.no(cust2, 'confirm', { ref, solved: true, rating: 5 });
  assert.match(x.ok(cust, 'photo', { ref, i: 0 }).data, /^data:image\/jpeg;base64,\/9j/);
  ['case', 'setStatus', 'addEvent', 'assign', 'addTask', 'toggleTask', 'saveMember'].forEach(a => x.no(cust, a, { ref, kind: 'internal', text: 'x', status: 'Closed' }));
});

test('who may do what in the team; private names', () => {
  const x = withTeam(); x.ok(cust, 'hello', { contact: x.contact(cust, '85512999') });
  const { ref } = x.ok(cust, 'submit', fb({ private: true }));
  const hidden = JSON.stringify([x.ok(staff, 'case', { ref }), x.ok(staff, 'bootstrap').cases]); assert.ok(!/Sok|85512999|"50"/.test(hidden)); // staff only
  for (const u of [mgr, buyer, boss]) { const c = x.ok(u, 'case', { ref }).case; assert.deepEqual([c.name, c.contact.phone, c.private], ['Sok & Co', '+85512999', true]); }
  x.ok(staff, 'setStatus', { ref, status: 'Under Review' });
  x.no(staff, 'setStatus', { ref, status: 'Closed', text: 'x' }, /manager/); x.no(staff, 'assign', { ref, due: '2099-01-01' }, /manager/);
  x.ok(staff, 'assign', { ref, topic: 'Staff attitude' });
  x.no(mgr, 'assign', { ref, owner_id: '999' }); x.no(mgr, 'assign', { ref, due: '' });
  const d = x.ok(mgr, 'assign', { ref, owner_id: '3', due: '2099-01-01' });
  assert.match(d.events.at(-1).text, /Responsible: Manager TK → Staff TK\nTarget date/);
  assert.ok(x.sent.some(m => m.chat_id === '3' && /now responsible/.test(m.text)));
  // a department manager controls every case, also outside their own department
  assert.equal(x.ok(buyer, 'case', { ref }).case.department, 'Customer Service');
  x.ok(buyer, 'assign', { ref, owner_id: '2', due: '2099-02-02' }); x.ok(buyer, 'addTask', { ref, text: 'Call', assignee_id: '3', due: '' });
  x.ok(buyer, 'addEvent', { ref, kind: 'public', text: 'Hello' }); x.ok(buyer, 'setStatus', { ref, status: 'Closed', text: 'Done' }); x.ok(buyer, 'setStatus', { ref, status: 'In Progress' });
});

test('from submission to resolution: reopen, then confirm and rate', () => {
  const x = withTeam(), { ref } = x.ok(cust, 'submit', fb({ lang: 'km' }));
  x.no(cust, 'confirm', { ref, solved: true, rating: 5 }, /not waiting/);
  x.no(mgr, 'setStatus', { ref, status: 'Resolved' }, /Write what was done/);
  x.ok(mgr, 'setStatus', { ref, status: 'Resolved', text: 'Fixed' });
  x.pass(5);
  x.no(cust, 'confirm', { ref, solved: false, text: '' });
  assert.equal(x.ok(cust, 'confirm', { ref, solved: false, text: 'Still slow' }).case.status, 'In Progress');
  let c = x.ok(boss, 'case', { ref }).case;
  assert.equal(c.reopened, 1); assert.equal(c.resolved_at, ''); assert.ok(c.due >= x.ok(boss, 'bootstrap').today);
  x.ok(mgr, 'setStatus', { ref, status: 'Resolved', text: 'Added a cashier' });
  x.no(cust, 'confirm', { ref, solved: true });
  x.ok(cust, 'confirm', { ref, solved: true, rating: 4 });
  c = x.ok(boss, 'case', { ref }).case;
  assert.equal(c.status, 'Closed'); assert.equal(c.rating, 4); assert.ok(c.closed_at);
  x.no(cust, 'reply', { ref, text: 'hi' }, /closed/);
});

test('tasks and morning reminders', () => {
  const x = withTeam(), { ref } = x.ok(cust, 'submit', fb());
  const t = x.ok(mgr, 'addTask', { ref, text: 'Call customer', assignee_id: '3', due: '' }).tasks[0];
  x.no(other, 'toggleTask', { id: t.id, done: true });
  x.pass(6); x.sent.length = 0; x.B.morningReminders();
  const to = id => x.sent.filter(m => m.chat_id === id).map(m => m.text).join();
  assert.match(to('2'), /overdue since/); assert.match(to('3'), /Call customer/); assert.match(to('1'), /Overdue: 1/); assert.equal(to('4'), '');
  assert.equal(x.ok(staff, 'toggleTask', { id: t.id, done: true }).tasks[0].done, true);
});

test('languages: Khmer by default, each person gets their own, switching follows', () => {
  const x = withTeam(), last = id => x.sent.filter(m => m.chat_id === id).at(-1).text;
  x.ok(cust, 'submit', fb({ lang: undefined })); assert.match(last('50'), /សូមអរគុណ/); assert.match(last('2'), /Responsible: Manager TK/);
  x.ok(mgr, 'setLang', { lang: 'zh' }); x.ok(staff, 'setLang', { lang: 'nonsense' });
  const { ref } = x.ok(cust, 'submit', fb({ lang: 'zh' }));
  assert.match(last('50'), /谢谢您/); assert.match(last('2'), /堆谷[\s\S]*负责人：Manager TK（客户服务部）/); assert.match(last('3'), /ទួលគោក/);
  x.ok(cust, 'setLang', { lang: 'en' }); x.ok(mgr, 'addEvent', { ref, kind: 'public', text: 'Hi' }); assert.match(last('50'), /sent you an update[\s\S]*Hi/);
  x.ok(boss, 'assign', { ref, category: 'Complaint', owner_id: '3' }); assert.match(last('3'), /ការត្អូញត្អែរ · ទួលគោក/);
  x.gas._.props.REPORT_CHAT_ID = '-100'; x.ok(cust2, 'submit', fb()); assert.match(last('-100'), /ទួលគោក/);
});

test('every word on screen and every message exists in all three languages', () => {
  const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), w = {};
  new Function('window', read('i18n.js'))(w);
  const { CUST, TR } = w.FB_TEXT, app = read('app.js'), need = new Set();
  const flat = o => Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' ? flat(v).map(x => k + '.' + x) : v ? [k] : [])).sort();
  assert.deepEqual(flat(CUST.km), flat(CUST.en)); assert.deepEqual(flat(CUST.zh), flat(CUST.en));
  for (const m of app.matchAll(/\bT\.(\w+)/g)) assert.ok(m[1] in CUST.en, 'T.' + m[1]);
  for (const m of app.matchAll(/\bt\(([^`]*?)(?:, \{|\)[},`;)\s])/g)) for (const q of m[1].matchAll(/'((?:[^'\\]|\\.)+)'/g)) need.add(q[1]);
  for (const m of (CODE + app).matchAll(/new Error\('([^']+)'\)/g)) need.add(m[1]);
  need.delete('Set the WEBAPP_URL script property first.'); // only shown in the Apps Script editor
  const missing = [...need].filter(k => /^[A-Z{]/.test(k) && !TR[k]); assert.deepEqual(missing, []);
  for (const [k, v] of Object.entries(TR)) { assert.equal(v.length, 2, k); const ph = s => (s.match(/\{\w+\}/g) || []).sort().join(); v.forEach(s => assert.ok(s && ph(s) === ph(k), k)); }
  for (const m of [...app.matchAll(/const (?:ROLE|KIND) = \{([^}]+)\}/g)]) for (const q of m[1].matchAll(/: '([^']+)'/g)) assert.ok(TR[q[1]], q[1]);
});

test('customer details are saved by themselves; phone only when really shared', () => {
  const x = withTeam(), u = { id: 60, first_name: 'Srey', last_name: 'Neang', username: 'srey_n' }, row = () => x.sheet('Customers').slice(1).find(r => r[0] === '60');
  let me = x.ok(u, 'bootstrap').me; assert.ok(me.greet && me.askPhone);
  x.ok(u, 'hello', { lang: 'zh' }); assert.deepEqual(row().slice(0, 5), ['60', 'Srey Neang', 'srey_n', '', 'zh']);
  me = x.ok(u, 'bootstrap').me; assert.ok(!me.greet && me.askPhone);
  const { ref } = x.ok(u, 'submit', fb());
  x.no(u, 'hello', { contact: x.contact(u, '85599', 1) }, /verify/); // someone else's number
  x.no(u, 'hello', { contact: x.contact(u, '85599').replace('85599', '85588') }, /verify/); // changed on the way
  x.ok(u, 'hello', { contact: x.contact(u, '855 12-345') }); assert.equal(row()[3], '+85512345');
  assert.deepEqual(x.ok(mgr, 'case', { ref }).case.contact, { phone: '+85512345', username: 'srey_n', id: '60' }); // added to the case already sent
  assert.equal(x.ok(staff, 'case', { ref }).case.contact, null);
  assert.equal(x.ok(u, 'bootstrap').me.askPhone, false); assert.equal(x.sheet('Customers').length, 2);
  x.ok(u, 'hello', { lang: 'km' }); assert.equal(row()[3], '+85512345');
  x.ok(mgr, 'hello', {}); assert.equal(x.sheet('Customers').length, 2); // the team is not listed as customers
});

test('customers are not disturbed: one thank-you, then only what the team chooses to send', () => {
  const x = withTeam(), { ref } = x.ok(cust, 'submit', fb()), got = () => x.sent.filter(m => m.chat_id === '50').length;
  assert.equal(got(), 1);
  x.ok(mgr, 'setStatus', { ref, status: 'Under Review' }); x.ok(mgr, 'setStatus', { ref, status: 'In Progress', text: 'TEAMNOTE' });
  x.ok(staff, 'setStatus', { ref, status: 'Resolved', text: 'TEAMNOTE' }); x.ok(mgr, 'setStatus', { ref, status: 'Closed', text: 'TEAMNOTE' });
  x.B.morningReminders(); assert.equal(got(), 1);
  const s = JSON.stringify(x.ok(cust, 'myCase', { ref })); assert.ok(s.includes('Closed') && !s.includes('TEAMNOTE'));
  assert.ok(JSON.stringify(x.ok(mgr, 'case', { ref })).includes('TEAMNOTE'));
});

test('outlet managers and staff see only their own outlet; everyone above sees all', () => {
  const x = withTeam(), mk = o => x.ok(cust, 'submit', fb(Object.assign({ photos: ['data:image/jpeg;base64,' + Buffer.from([255, 216, 255, 1]).toString('base64')] }, o))).ref;
  const tk = mk({}), sr = mk({ outlet: 'Siem Reap' }), refs = u => x.ok(u, 'bootstrap').cases.map(c => c.ref).sort();
  assert.deepEqual(refs(mgr), [tk]); assert.deepEqual(refs(staff), [tk]); assert.deepEqual(refs(other), [sr]);
  assert.deepEqual(refs(buyer), [tk, sr]); assert.deepEqual(refs(boss), [tk, sr]);
  for (const role of ['management', 'top_management']) { x.ok(boss, 'saveMember', { id: '5', role, active: true }); assert.equal(refs(buyer).length, 2); }
  const taskSr = x.ok(boss, 'addTask', { ref: sr, text: 'Check', assignee_id: '4', due: '' }).tasks[0].id;
  for (const ref of [sr]) for (const [a, d] of [['case'], ['photo', { i: 0 }], ['addEvent', { kind: 'internal', text: 'x' }], ['addEvent', { kind: 'public', text: 'x' }], ['setStatus', { status: 'Under Review' }], ['assign', { priority: 'Low' }], ['addTask', { text: 'x', assignee_id: '2' }]])
    x.no(mgr, a, Object.assign({ ref }, d), /not found/);
  x.no(mgr, 'toggleTask', { id: taskSr, done: true }, /not found/); assert.equal(x.ok(mgr, 'bootstrap').tasks.length, 0);
  x.no(boss, 'assign', { ref: sr, owner_id: '2' }, /another outlet/); x.no(boss, 'addTask', { ref: sr, text: 'x', assignee_id: '3' }, /another outlet/);
  // moved to another outlet: loses the old cases and gets no more messages about them
  x.ok(boss, 'saveMember', { id: '2', role: 'outlet_manager', outlet: 'Siem Reap', active: true }); x.sent.length = 0;
  assert.deepEqual(refs(mgr), [sr]); x.ok(cust, 'reply', { ref: tk, text: 'Hello?' }); x.pass(6); x.B.morningReminders();
  assert.ok(!x.sent.some(m => m.chat_id === '2')); assert.ok(x.sent.some(m => m.chat_id === '1' && m.text.includes('Hello?')));
  // a team member's own feedback about another outlet stays readable to them as a customer
  const own = x.ok(staff, 'submit', fb({ outlet: 'Siem Reap' })).ref; x.ok(staff, 'myCase', { ref: own }); x.no(staff, 'case', { ref: own }, /not found/);
});

test('outlet manager: full rights in their outlet, including their staff, and nothing outside it', () => {
  const x = withTeam(), { ref } = x.ok(cust, 'submit', fb()), nu = U(70, 'New TK'), sr = U(71, 'New SR'), office = U(72, 'Office');
  x.ok(mgr, 'assign', { ref, owner_id: '3', due: '2099-01-01', department: 'Operations', topic: 'Staff attitude', priority: 'Low' });
  x.ok(mgr, 'addTask', { ref, text: 'x', assignee_id: '3', due: '' });
  for (const kind of ['internal', 'action', 'public']) x.ok(mgr, 'addEvent', { ref, kind, text: 'x' });
  for (const status of ['Under Review', 'In Progress', 'Resolved', 'Closed', 'In Progress']) x.ok(mgr, 'setStatus', { ref, status, text: 'x' });
  x.sent.length = 0; x.ok(nu, 'joinTeam', { outlet: 'Toul Kork' }); x.ok(sr, 'joinTeam', { outlet: 'Siem Reap' }); x.ok(office, 'joinTeam', { outlet: '' });
  assert.equal(x.sent.filter(m => m.chat_id === '2').length, 1); assert.equal(x.sent.filter(m => m.chat_id === '1').length, 3);
  assert.deepEqual(x.ok(mgr, 'bootstrap').members.map(m => m.id).sort(), ['3', '70']);
  assert.equal(x.ok(staff, 'bootstrap').members, undefined); assert.equal(x.ok(nu, 'bootstrap').cases, undefined);
  x.ok(mgr, 'saveMember', { id: '70', role: 'admin', outlet: 'Siem Reap', active: true }); // cannot hand out more than staff of this outlet
  const me = x.ok(nu, 'bootstrap').me; assert.equal(me.role, 'staff'); assert.equal(me.outlet, 'Toul Kork');
  for (const id of ['1', '2', '4', '5', '71', '72']) x.no(mgr, 'saveMember', { id, active: false }, /not found/);
  x.no(staff, 'saveMember', { id: '70', active: false }, /outlet manager/);
  x.ok(mgr, 'saveMember', { id: '3', active: false }); assert.equal(x.ok(staff, 'bootstrap').me.role, 'customer');
});

test('the team sorts feedback: the first category brings its department, target date and priority', () => {
  const x = withTeam(), mk = () => x.ok(cust, 'submit', fb()).ref, day = n => new Date(Date.now() + 7 * 36e5 + n * 864e5).toISOString().slice(0, 10);
  let ref = mk(), c = x.ok(staff, 'case', { ref }).case; assert.equal(c.due, day(3));
  const form = o => Object.assign({ ref, category: c.category, topic: c.topic, priority: c.priority }, o); // what the screen sends
  x.no(staff, 'assign', form({ category: 'Nonsense' }), /category/);
  c = x.ok(staff, 'assign', form({ category: 'Suggestion' })).case; assert.deepEqual([c.category, c.department, c.due, c.priority], ['Suggestion', 'Marketing', day(14), 'Normal']);
  c = x.ok(staff, 'assign', form({ category: 'Complaint' })).case; assert.deepEqual([c.category, c.department, c.due, c.priority], ['Complaint', 'Marketing', day(14), 'Normal']); // later changes move nothing else
  ref = mk(); c = x.ok(mgr, 'case', { ref }).case;
  c = x.ok(mgr, 'assign', form({ category: 'Complaint', department: c.department, owner_id: c.owner_id, due: '2099-01-01' })).case;
  assert.deepEqual([c.department, c.due, c.priority], ['Customer Service', '2099-01-01', 'High']);
});

test('video: sent in parts, played back to the right people only, and checked', () => {
  const x = withTeam(), b = a => Buffer.from(a).toString('base64'), head = [0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 1, 2], nonce = 'v1';
  const part = (u, i, a, n) => x.ok(u, 'videoPart', { nonce: n || nonce, i, data: b(a) }).id;
  x.no(cust, 'videoPart', { nonce, i: 0, data: b([1, 2, 3, 4, 5, 6, 7, 8, 9]) }, /not a video/);
  x.no(cust, 'videoPart', { nonce, i: 13, data: b(head) }, /too large/); x.no(cust, 'videoPart', { nonce, i: 0, data: 'A'.repeat(5700000) }, /too large/);
  const video = [part(cust, 0, head), part(cust, 1, [200, 7])];
  x.no(cust2, 'submit', fb({ nonce, video }), /Video not found/); // someone else's upload
  x.no(cust, 'submit', fb({ nonce: 'v2', video }), /Video not found/); x.no(cust, 'submit', fb({ nonce, video: video.slice().reverse() }), /Video not found/);
  x.no(cust, 'submit', fb({ nonce, video: ['nope'] }), /Video not found/);
  const { ref } = x.ok(cust, 'submit', fb({ nonce, video }));
  for (const u of [cust, mgr, staff, buyer, boss]) assert.deepEqual([0, 1].map(i => x.ok(u, 'video', { ref, i }).data), [b(head), b([200, 7])]);
  for (const u of [cust2, other]) x.no(u, 'video', { ref, i: 0 }, /not found/);
  x.no(cust, 'video', { ref, i: 2 }, /Video not found/);
  assert.equal(x.ok(cust, 'myCase', { ref }).case.video, 2); assert.equal(x.ok(mgr, 'case', { ref }).case.video, 2);
  assert.equal(x.ok(cust, 'myCase', { ref: x.ok(cust, 'submit', fb()).ref }).case.video, 0);
  for (let i = 0; i < 98; i++) part(cust, 1, [1]);
  x.no(cust, 'videoPart', { nonce, i: 1, data: b([1]) }, /Too many videos/);
});
