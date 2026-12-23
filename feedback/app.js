/* Baby Outlet Feedback – Telegram Mini App.
   Customers send feedback and follow it. Approved team members also get the cases,
   their own work and the monitoring screen. All permissions are enforced in backend/Code.gs. */
{
const CFG = window.FB_CONFIG || {};
const TG = window.Telegram && window.Telegram.WebApp;
const IN_TG = !!(TG && TG.initData);
const Q = new URLSearchParams(location.search);
const DEMO = !CFG.API_URL || Q.has('demo');
const $ = s => document.querySelector(s);
const view = $('#view'), sheetEl = $('#sheet');
const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = {
  get(k, d) { try { const v = localStorage.getItem('fb.' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('fb.' + k, JSON.stringify(v)); } catch (e) {} }
};

/* ---------- words (customer side in English and Khmer) ---------- */
const EN = {
  brand: 'Baby Outlet', switchLang: 'ខ្មែរ', heroT: 'We are listening', heroP: 'Tell us what went well or what went wrong. We read every message and answer you here.',
  tabNew: 'Share', tabMine: 'My feedback', category: 'What is it about?', outlet: 'Which outlet?', pick: 'Choose an outlet', noOutlet: 'Not about one outlet',
  message: 'Your message', messagePh: 'Write anything you want to tell us', photos: 'Photos', photosH: 'Optional, up to 4', addPhoto: 'Add photo', rmPhoto: 'Remove photo',
  receipt: 'Receipt number', phone: 'Phone number', optional: 'Optional', private: 'Keep my name private', privateH: 'Only Baby Outlet management will see your name.',
  send: 'Send feedback', sending: 'Sending…', thanks: 'Thank you!', refIs: 'Your reference number', copy: 'Copy number', copied: 'Copied',
  doneP: 'We will message you on Telegram when there is news. You can also follow it under My feedback.', follow: 'Follow my feedback', another: 'Send another',
  none: 'You have not sent any feedback yet.', yours: 'Your message', progress: 'Progress', history: 'Updates', team: 'Baby Outlet', you: 'You',
  write: 'Add a message', writePh: 'Write to our team', sendMsg: 'Send message', closedNote: 'This feedback is closed. To tell us something new, please send new feedback.',
  askT: 'Is it solved?', askP: 'Please tell us how we did.', yes: 'Yes, it is solved', no: 'Not yet', rate: 'How happy are you with our answer?', rateNote: 'Anything else? (optional)', noNote: 'What is still not right?', confirm: 'Send answer', back: 'Back',
  needCat: 'Please choose what it is about.', needOutlet: 'Please choose an outlet.', needMsg: 'Please write your message.', needStars: 'Please choose the stars.',
  join: 'I work at Baby Outlet', waiting: 'Your request to join the team is waiting for approval.', joined: 'Request sent. The admin will approve you.', offline: 'No connection. Please try again.', photo: 'Photo',
  st: { New: 'Received', 'Under Review': 'Under review', 'In Progress': 'In progress', Resolved: 'Resolved', Closed: 'Closed' }
};
const KM = {
  brand: 'Baby Outlet', switchLang: 'English', heroT: 'យើងកំពុងស្ដាប់អ្នក', heroP: 'ប្រាប់យើងពីអ្វីដែលល្អ ឬអ្វីដែលមិនទាន់ល្អ។ យើងអានគ្រប់សារ ហើយឆ្លើយតបអ្នកនៅទីនេះ។',
  tabNew: 'ផ្ញើមតិ', tabMine: 'មតិរបស់ខ្ញុំ', category: 'តើអំពីអ្វី?', outlet: 'សាខាណា?', pick: 'ជ្រើសរើសសាខា', noOutlet: 'មិនទាក់ទងនឹងសាខាណាមួយទេ',
  message: 'សាររបស់អ្នក', messagePh: 'សរសេរអ្វីដែលអ្នកចង់ប្រាប់យើង', photos: 'រូបភាព', photosH: 'មិនចាំបាច់ក៏បាន រហូតដល់ ៤ រូប', addPhoto: 'បន្ថែមរូបភាព', rmPhoto: 'លុបរូបភាព',
  receipt: 'លេខវិក្កយបត្រ', phone: 'លេខទូរស័ព្ទ', optional: 'មិនចាំបាច់ក៏បាន', private: 'រក្សាឈ្មោះខ្ញុំជាការសម្ងាត់', privateH: 'មានតែថ្នាក់គ្រប់គ្រង Baby Outlet ប៉ុណ្ណោះដែលឃើញឈ្មោះអ្នក។',
  send: 'ផ្ញើមតិ', sending: 'កំពុងផ្ញើ…', thanks: 'សូមអរគុណ!', refIs: 'លេខយោងរបស់អ្នក', copy: 'ចម្លងលេខ', copied: 'បានចម្លង',
  doneP: 'យើងនឹងផ្ញើសារទៅអ្នកតាម Telegram ពេលមានព័ត៌មានថ្មី។ អ្នកក៏អាចតាមដាននៅក្នុង «មតិរបស់ខ្ញុំ»។', follow: 'តាមដានមតិរបស់ខ្ញុំ', another: 'ផ្ញើមតិមួយទៀត',
  none: 'អ្នកមិនទាន់បានផ្ញើមតិនៅឡើយទេ។', yours: 'សាររបស់អ្នក', progress: 'ដំណើរការ', history: 'ព័ត៌មានថ្មីៗ', team: 'Baby Outlet', you: 'អ្នក',
  write: 'បន្ថែមសារ', writePh: 'សរសេរទៅក្រុមការងារយើង', sendMsg: 'ផ្ញើសារ', closedNote: 'មតិនេះត្រូវបានបិទ។ បើមានរឿងថ្មី សូមផ្ញើមតិថ្មី។',
  askT: 'តើបានដោះស្រាយហើយឬនៅ?', askP: 'សូមប្រាប់យើងពីលទ្ធផល។', yes: 'បាទ/ចាស បានដោះស្រាយ', no: 'មិនទាន់ទេ', rate: 'តើអ្នកពេញចិត្តនឹងចម្លើយរបស់យើងកម្រិតណា?', rateNote: 'មានអ្វីបន្ថែមទេ? (មិនចាំបាច់ក៏បាន)', noNote: 'តើអ្វីដែលនៅមិនទាន់ត្រឹមត្រូវ?', confirm: 'ផ្ញើចម្លើយ', back: 'ថយក្រោយ',
  needCat: 'សូមជ្រើសរើសប្រភេទមតិ។', needOutlet: 'សូមជ្រើសរើសសាខា។', needMsg: 'សូមសរសេរសាររបស់អ្នក។', needStars: 'សូមជ្រើសរើសផ្កាយ។',
  join: 'ខ្ញុំធ្វើការនៅ Baby Outlet', waiting: 'សំណើចូលក្រុមរបស់អ្នកកំពុងរង់ចាំការអនុម័ត។', joined: 'បានផ្ញើសំណើ។ អ្នកគ្រប់គ្រងនឹងអនុម័តអ្នក។', offline: 'គ្មានការតភ្ជាប់។ សូមព្យាយាមម្ដងទៀត។', photo: 'រូបភាព',
  st: { New: 'បានទទួល', 'Under Review': 'កំពុងពិនិត្យ', 'In Progress': 'កំពុងដោះស្រាយ', Resolved: 'បានដោះស្រាយ', Closed: 'បានបិទ' }
};
const tgUser = (IN_TG && TG.initDataUnsafe && TG.initDataUnsafe.user) || {};
let lang = store.get('lang', null) || (tgUser.language_code === 'km' ? 'km' : 'en');
let T = lang === 'km' ? KM : EN;

/* ---------- constants ---------- */
const STATUSES = ['New', 'Under Review', 'In Progress', 'Resolved', 'Closed'];
const ROLE = { staff: 'Outlet staff', outlet_manager: 'Outlet manager', dept_manager: 'Department manager', management: 'Management', top_management: 'Top management', admin: 'Admin' };
const KIND = { status: 'Status', public: 'Message to customer', customer: 'Customer', internal: 'Internal comment', action: 'Action taken', assign: 'Responsibility', task: 'Task' };
const ICON = {
  Suggestion: 'M9 18h6M10 21h4M12 3a6 6 0 00-4 10.5c.7.7 1 1.500 1 2.500h6c0-1 .3-1.800 1-2.500A6 6 0 0012 3z', Compliment: 'M12 20s-7-4.400-7-10a4 4 0 017-2.600A4 4 0 0119 10c0 5.600-7 10-7 10z',
  Complaint: 'M12 9v4M12 17h.01M10.300 4.500L2.500 18a2 2 0 001.700 3h15.600a2 2 0 001.700-3L13.700 4.500a2 2 0 00-3.400 0z', 'Service Issue': 'M16 20v-2a4 4 0 00-4-4H7a4 4 0 00-4 4v2M9.500 10a3.500 3.500 0 100-7 3.500 3.500 0 000 7zM18 8v4M18 15.500h.01',
  'Product Issue': 'M21 8l-9-5-9 5v8l9 5 9-5V8zM3 8l9 5 9-5M12 13v8', Other: 'M21 12a8 8 0 01-8 8H4l2-3a8 8 0 1115-5zM9 12h.01M13 12h.01M17 12h.01',
  share: 'M21 12a8 8 0 01-8 8H4l2-3a8 8 0 1115-5zM13 9v6M10 12h6', mine: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01', cases: 'M4 13l2.500-8h11L20 13v6H4v-6zM4 13h5l1 2.500h4l1-2.500h5',
  work: 'M9 11l3 3 8-8M20 12v7H4V5h11', monitor: 'M4 20V10M10 20V4M16 20v-7M21 20H3', people: 'M16 20v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2M9 10a3.500 3.500 0 100-7 3.500 3.500 0 000 7zM22 20v-2a4 4 0 00-3-3.900M16 3.200a3.500 3.500 0 010 6.600',
  back: 'M15 5l-7 7 7 7', plus: 'M12 5v14M5 12h14'
};
const icon = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[n] || ICON.Other}"/></svg>`;
const BUBBLE = `<svg viewBox="0 0 220 200" aria-hidden="true"><path d="M112 10c58 0 98 36 98 84s-40 84-98 84c-12 0-23-1-33-4-14 13-34 22-58 24 12-12 19-27 21-43C24 140 14 118 14 94c0-48 40-84 98-84z" fill="#fff"/><path d="M210 94c0 48-40 84-98 84-12 0-23-1-33-4-14 13-34 22-58 24 5-5 9-11 12-17 20-4 34-11 46-21 70 10 116-20 118-88 8 7 13 14 13 22z" fill="#f3e3a4"/><path d="M104 12c-6 12 2 24 14 22 10-2 12-15 3-18-6-2-11 4-7 9" fill="none" stroke="#101418" stroke-width="5" stroke-linecap="round"/><circle cx="80" cy="86" r="8" fill="#101418"/><circle cx="142" cy="86" r="8" fill="#101418"/><circle cx="83" cy="83" r="2.500" fill="#fff"/><circle cx="145" cy="83" r="2.500" fill="#fff"/><ellipse cx="60" cy="108" rx="13" ry="8" fill="#ff9d8a"/><ellipse cx="162" cy="108" rx="13" ry="8" fill="#ff9d8a"/><path d="M88 110c10 20 36 20 46 0z" fill="#101418"/><path d="M99 121c7-5 17-5 24 0-7 5-17 5-24 0z" fill="#ff7a66"/></svg>`;

/* ---------- state ---------- */
const blankForm = () => ({ category: '', outlet: null, message: '', receipt: '', phone: '', private: false, photos: [], nonce: String(Date.now()) + Math.random().toString(36).slice(2, 8) });
const S = { d: null, tab: 'new', form: Object.assign(blankForm(), store.get(DEMO ? 'none' : 'draft', {})), sent: '', open: null, cust: null, draft: {}, asCustomer: false,
  persona: 'customer', filter: 'Pending', fOutlet: '', q: '', limit: 40, period: 90, mOutlet: '', busy: false };
const isTeam = () => S.d && S.d.me.role !== 'customer' && !S.asCustomer;
const hash = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/* ---------- helpers ---------- */
const LOC = () => (lang === 'km' && !isTeam() ? 'km-KH' : 'en-GB');
const when = t => new Date(t).toLocaleString(LOC(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const day = s => (s ? new Date(s.slice(0, 10) + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : 'none');
const outletName = n => { if (!n) return isTeam() ? 'No specific outlet' : T.noOutlet; const o = S.d.outlets.find(x => x.name === n); return lang === 'km' && !isTeam() && o && o.km || n; };
const catName = n => { const c = S.d.categories.find(x => x.name === n); return lang === 'km' && !isTeam() && c && c.km || n; };
const person = id => (S.d.team.find(m => m.id === id) || { name: id ? 'Former team member' : 'Nobody yet' }).name;
const pending = c => !['Resolved', 'Closed'].includes(c.status);
const late = c => pending(c) && !!c.due && c.due < S.d.today;
const tag = s => `<span class="tag s${STATUSES.indexOf(s)}">${esc(isTeam() ? s : T.st[s])}</span>`;
const opt = (v, label, cur) => `<option value="${esc(v)}"${String(v) === String(cur == null ? '\u0000' : cur) ? ' selected' : ''}>${esc(label)}</option>`;
const haptic = t => { try { TG.HapticFeedback.notificationOccurred(t); } catch (e) {} };
let toastT;
function toast(m) { const t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, 3500); }

/* ---------- server ---------- */
let demo;
async function api(action, data) {
  if (DEMO) return demo.api(S.persona, action, data);
  let res;
  try { res = await fetch(CFG.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ action, initData: TG.initData }, data)) }); }
  catch (e) { throw new Error(T.offline); }
  const j = await res.json();
  if (!j.ok) throw new Error(j.error || 'Request failed');
  return j;
}
/** Runs one button's request: blocks double taps, shows errors, keeps what was typed when it fails. */
async function run(btn, fn) {
  if (S.busy) return;
  S.busy = true; if (btn) btn.disabled = true;
  try { await fn(); } catch (e) { haptic('error'); toast(e.message); }
  S.busy = false; if (btn) btn.disabled = false;
}
async function load() { S.d = await api('bootstrap'); }

/* ---------- frame ---------- */
function render() {
  if (!S.d) return;
  const teamOk = S.d.me.role !== 'customer', tm = isTeam();
  document.documentElement.lang = tm ? 'en' : lang;
  const tabs = tm ? [['cases', 'Cases'], ['work', 'My work'], ['monitor', 'Monitor']].concat(S.d.me.role === 'admin' ? [['people', 'Team']] : []) : [['new', T.tabNew, 'share'], ['mine', T.tabMine, 'mine']];
  if (!tabs.some(t => t[0] === S.tab)) S.tab = tabs[0][0];
  $('#top').innerHTML = `<div><b>${tm ? 'Customer feedback' : esc(T.brand)}</b>${teamOk ? `<button data-a="side">${tm ? 'Customer view' : 'Team view'}</button>` : ''}${tm ? '' : `<button data-a="lang">${T.switchLang}</button>`}</div>`;
  $('#tabs').innerHTML = tabs.map(([id, label, ic]) => `<button data-a="tab" data-v="${id}"${S.tab === id ? ' aria-current="page"' : ''}>${icon(ic || id)}${esc(label)}</button>`).join('');
  view.innerHTML = { new: vNew, mine: vMine, cases: vCases, work: vWork, monitor: vMonitor, people: vPeople }[S.tab]();
}

/* ---------- customer: send feedback ---------- */
function vNew() {
  if (S.sent) return `<section class="card done">${BUBBLE}<h1>${T.thanks}</h1><p class="hint">${T.refIs}</p><p class="ref">${esc(S.sent)}</p>
    <button class="btn ghost small" data-a="copy" data-v="${esc(S.sent)}">${T.copy}</button><p style="margin:18px 0">${T.doneP}</p>
    <button class="btn" data-a="openMine" data-v="${esc(S.sent)}">${T.follow}</button><button class="link" data-a="again">${T.another}</button></section>`;
  const f = S.form;
  return `<section class="hero"><div><div><h1>${T.heroT}</h1><p>${T.heroP}</p></div>${BUBBLE}</div></section>
  <form class="card" data-form="submit" novalidate>
    <fieldset class="f"><legend>${T.category}</legend><div class="cats">${S.d.categories.map(c => `<button type="button" data-a="cat" data-v="${esc(c.name)}" aria-pressed="${f.category === c.name}">${icon(c.name)}${esc(catName(c.name))}</button>`).join('')}</div></fieldset>
    <label class="f"><span>${T.outlet}</span><select id="f-outlet" data-f="outlet"><option value="?"${f.outlet == null ? ' selected' : ''} disabled>${T.pick}</option>${S.d.outlets.map(o => opt(o.name, outletName(o.name), f.outlet)).join('')}${opt('', T.noOutlet, f.outlet)}</select></label>
    <label class="f"><span>${T.message}</span><textarea id="f-message" data-f="message" maxlength="3000" placeholder="${T.messagePh}">${esc(f.message)}</textarea></label>
    <div class="f"><span>${T.photos}<small>${T.photosH}</small></span><div class="photos">${f.photos.map((p, i) => `<div><img src="${esc(p)}" alt="${T.photo} ${i + 1}"><button type="button" class="rm" data-a="rmPhoto" data-v="${i}" aria-label="${T.rmPhoto}">×</button></div>`).join('')}${f.photos.length < 4 ? `<label class="add">${icon('plus')}<input type="file" id="f-photos" accept="image/*" multiple aria-label="${T.addPhoto}"></label>` : ''}</div></div>
    <div class="two"><label class="f"><span>${T.phone}<small>${T.optional}</small></span><input type="tel" id="f-phone" data-f="phone" maxlength="30" autocomplete="tel" value="${esc(f.phone)}"></label>
    <label class="f"><span>${T.receipt}<small>${T.optional}</small></span><input type="text" id="f-receipt" data-f="receipt" maxlength="60" value="${esc(f.receipt)}"></label></div>
    <label class="check"><input type="checkbox" id="f-private" data-f="private"${f.private ? ' checked' : ''}><span>${T.private}<small>${T.privateH}</small></span></label>
    <button class="btn" type="submit">${T.send}</button>
  </form>
  ${S.d.me.role !== 'customer' ? '' : `<p class="center">${S.d.me.pending ? `<span class="hint">${T.waiting}</span>` : `<button class="link" data-a="join">${T.join}</button>`}</p>`}`;
}
/** Shrinks a photo on the phone so it uploads quickly on mobile data. */
function shrink(file) {
  return new Promise((ok, no) => {
    const url = URL.createObjectURL(file), im = new Image();
    im.onload = () => {
      const k = Math.min(1, 1400 / Math.max(im.width, im.height)), c = document.createElement('canvas');
      c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url); ok(c.toDataURL('image/jpeg', 0.8));
    };
    im.onerror = () => { URL.revokeObjectURL(url); no(new Error('This photo cannot be opened. Please choose another one.')); };
    im.src = url;
  });
}
function saveDraft() { if (DEMO) return; const { photos, nonce, ...rest } = S.form; store.set('draft', rest); }
async function submitForm(btn) {
  const f = S.form, miss = !f.category ? T.needCat : f.outlet == null ? T.needOutlet : !f.message.trim() ? T.needMsg : '';
  if (miss) { haptic('error'); toast(miss); (f.category && f.outlet == null ? $('#f-outlet') : f.category ? $('#f-message') : $('.cats button')).focus(); return; }
  btn.textContent = T.sending;
  try {
    // Lets the bot write to people who came through a link and never pressed Start.
    if (IN_TG && TG.isVersionAtLeast && TG.isVersionAtLeast('6.9') && !tgUser.allows_write_to_pm) { try { TG.requestWriteAccess(); } catch (e) {} }
    const r = await api('submit', Object.assign({}, f, { lang }));
    S.sent = r.ref; S.d.mine = r.mine; S.form = blankForm(); saveDraft(); haptic('success'); render(); scrollTo(0, 0);
    if (S.d.me.role !== 'customer') load().catch(() => {});
  } catch (e) { btn.textContent = T.send; throw e; }
}

/* ---------- customer: follow feedback ---------- */
function vMine() {
  if (!S.d.mine.length) return `<div class="empty"><p>${T.none}</p><button class="btn small" style="margin-top:14px" data-a="tab" data-v="new">${T.tabNew}</button></div>`;
  return `<div class="list">${S.d.mine.map(c => `<button class="case" data-a="openMine" data-v="${esc(c.ref)}"><span class="h"><b>${esc(c.ref)}</b>${tag(c.status)}</span><p>${esc(c.message)}</p><span class="m"><span>${esc(catName(c.category))}</span><span>${esc(outletName(c.outlet))}</span><span>${when(c.at)}</span></span></button>`).join('')}</div>`;
}
const steps = c => { const n = STATUSES.indexOf(c.status); return `<ol class="steps">${STATUSES.map((s, i) => `<li class="${i <= n ? 'on' : ''}${i === n ? ' now' : ''}"${i === n ? ' aria-current="step"' : ''}>${esc(isTeam() ? s : T.st[s])}</li>`).join('')}</ol>`; };
const photosHtml = c => c.photos ? `<div class="photos" style="margin-top:12px">${Array.from({ length: c.photos }, (_, i) => `<button class="ph" data-a="zoom" data-photo="${i}" aria-label="${T.photo} ${i + 1}"></button>`).join('')}</div>` : '';
const page = (title, body) => `<div class="ph"><div class="bar"><button data-a="close" aria-label="${T.back}">${icon('back')}</button><h1>${esc(title)}</h1></div></div><div class="body">${body}</div>`;

function custPage() {
  const c = S.cust, a = S.draft.answer;
  const ask = c.status !== 'Resolved' ? '' : `<section class="card center"><h2>${T.askT}</h2>${!a ? `<p>${T.askP}</p><div class="two" style="margin-top:12px"><button class="btn" data-a="answer" data-v="yes">${T.yes}</button><button class="btn ghost" data-a="answer" data-v="no">${T.no}</button></div>`
    : `<form data-form="confirm">${a === 'yes' ? `<p>${T.rate}</p><div class="stars">${[1, 2, 3, 4, 5].map(n => `<button type="button" data-a="star" data-v="${n}" aria-pressed="${n <= (S.draft.stars || 0)}" aria-label="${n} / 5">★</button>`).join('')}</div>` : ''}
      <label class="f" style="text-align:left"><span>${a === 'yes' ? T.rateNote : T.noNote}</span><textarea id="d-answer" data-d="answerText">${esc(S.draft.answerText)}</textarea></label>
      <div class="two"><button type="button" class="btn ghost" data-a="answer" data-v="">${T.back}</button><button class="btn" type="submit">${T.confirm}</button></div></form>`}</section>`;
  return page(c.ref, `${ask}<section class="card"><h2>${T.progress}</h2>${steps(c)}</section>
    <section class="card"><h2>${T.yours}</h2><p class="msg">${esc(c.message)}</p>${photosHtml(c)}<p class="hint" style="margin-top:10px">${esc(catName(c.category))} · ${esc(outletName(c.outlet))} · ${when(c.at)}${c.receipt ? ` · ${T.receipt} ${esc(c.receipt)}` : ''}</p></section>
    <section class="card"><h2>${T.history}</h2><ul class="line">${c.events.slice().reverse().map(e => `<li class="${esc(e.kind)}"><div class="t"><b>${e.kind === 'customer' ? T.you : e.kind === 'status' ? esc(T.st[e.status]) : T.team}</b><span>${when(e.at)}</span></div>${e.text ? `<p class="msg">${esc(e.text)}</p>` : ''}</li>`).join('')}</ul></section>
    ${c.status === 'Closed' ? `<p class="hint center">${T.closedNote}</p>` : `<form class="card" data-form="reply"><label class="f"><span>${T.write}</span><textarea id="d-reply" data-d="reply" maxlength="2000" placeholder="${T.writePh}">${esc(S.draft.reply)}</textarea></label><button class="btn" type="submit">${T.sendMsg}</button></form>`}`);
}

/* ---------- sheet (full-screen case) ---------- */
const photoCache = {};
function showSheet(keep) {
  const y = sheetEl.scrollTop;
  sheetEl.innerHTML = S.open ? casePage() : custPage();
  sheetEl.hidden = false; document.body.style.overflow = 'hidden';
  sheetEl.scrollTop = keep ? y : 0;
  if (IN_TG) TG.BackButton.show();
  const ref = (S.open ? S.open.case : S.cust).ref;
  sheetEl.querySelectorAll('[data-photo]').forEach(async b => {
    const k = ref + ':' + b.dataset.photo;
    try { photoCache[k] = photoCache[k] || (await api('photo', { ref, i: +b.dataset.photo })).data; const im = new Image(); im.src = photoCache[k]; im.alt = ''; b.replaceChildren(im); } catch (e) { b.textContent = '!'; }
  });
}
function closeSheet() { sheetEl.hidden = true; sheetEl.innerHTML = ''; S.open = S.cust = null; S.draft = {}; document.body.style.overflow = ''; if (IN_TG) TG.BackButton.hide(); render(); }
async function openMine(ref) { S.draft = {}; S.cust = (await api('myCase', { ref })).case; S.open = null; showSheet(); }
async function openCase(ref) { S.draft = { kind: 'internal' }; S.open = await api('case', { ref }); S.cust = null; showSheet(); }
/** Puts a changed case back into the lists without reloading everything. */
function took(r) {
  S.open = r;
  S.d.cases = S.d.cases.map(c => (c.ref === r.case.ref ? r.case : c));
  S.d.tasks = S.d.tasks.filter(t => t.ref !== r.case.ref).concat(r.tasks);
  haptic('success'); showSheet(true);
}
function tookMine(r) { S.cust = r.case; S.d.mine = S.d.mine.map(c => (c.ref === r.case.ref ? r.case : c)); haptic('success'); S.draft = {}; showSheet(true); }

/* ---------- team: cases ---------- */
const caseCard = c => `<button class="case" data-a="openCase" data-v="${esc(c.ref)}"><span class="h"><b>${esc(c.ref)}</b><span>${c.priority === 'High' && pending(c) ? '<span class="tag bad">High</span> ' : ''}${tag(c.status)}</span></span><p>${esc(c.message)}</p>
  <span class="m"><span>${esc(c.category)}</span><span>${esc(outletName(c.outlet))}</span><span>${c.owner_id ? esc(person(c.owner_id)) : '<span class="bad">Nobody responsible</span>'}</span>${pending(c) ? `<span class="${late(c) ? 'bad' : ''}">${late(c) ? 'Overdue since' : 'Due'} ${day(c.due)}</span>` : ''}${c.rating ? `<span>${c.rating}/5 stars</span>` : ''}</span></button>`;
const FILTERS = { Pending: pending, Overdue: late, 'Nobody responsible': c => pending(c) && !c.owner_id, 'Waiting for customer': c => c.status === 'Resolved', Closed: c => c.status === 'Closed', All: () => true };
function vCases() {
  const base = S.d.cases.filter(c => S.fOutlet === '' || (S.fOutlet === '-' ? !c.outlet : c.outlet === S.fOutlet));
  return `<div class="chips">${Object.keys(FILTERS).map(k => `<button data-a="filter" data-v="${k}" aria-pressed="${S.filter === k}">${k} ${base.filter(FILTERS[k]).length}</button>`).join('')}</div>
    <div class="filters"><input type="search" id="q" placeholder="Search" aria-label="Search cases" value="${esc(S.q)}">${outletSelect('c-outlet', S.fOutlet)}</div><div id="caselist">${caseList(base)}</div>`;
}
const outletSelect = (id, cur) => `<select id="${id}" aria-label="Outlet">${opt('', 'All outlets', cur)}${S.d.outlets.map(o => opt(o.name, o.name, cur)).join('')}${opt('-', 'No specific outlet', cur)}</select>`;
function caseList(base) {
  const q = S.q.trim().toLowerCase();
  let l = base.filter(FILTERS[S.filter]);
  if (q) l = l.filter(c => [c.ref, c.message, c.name, c.outlet, c.category, c.topic, c.department, person(c.owner_id)].join(' ').toLowerCase().includes(q));
  if (['Pending', 'Overdue'].includes(S.filter)) l = l.slice().sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0));
  if (!l.length) return '<p class="empty">No cases here.</p>';
  return `<div class="list">${l.slice(0, S.limit).map(caseCard).join('')}</div>${l.length > S.limit ? `<p class="center"><button class="link" data-a="more">Show more (${l.length - S.limit})</button></p>` : ''}`;
}
function casePage() {
  const { case: c, events, tasks } = S.open, D = S.draft, dis = c.canManage ? '' : ' disabled';
  const kinds = [['internal', 'Internal comment']].concat(c.canWork ? [['action', 'Action taken'], ['public', 'Message to customer']] : []);
  const next = STATUSES.slice(1).filter(s => s !== c.status && ((s !== 'Closed' && c.status !== 'Closed') || c.canManage));
  return page(c.ref, `<section class="card"><div class="case" style="padding:0;cursor:default"><span class="h"><b>${esc(c.category)} · ${esc(outletName(c.outlet))}</b>${late(c) ? '<span class="tag bad">Overdue</span>' : ''}</span></div>
      <p class="msg" style="margin-top:8px">${esc(c.message)}</p>${photosHtml(c)}
      <dl><dt>Customer</dt><dd>${c.private ? (c.name ? esc(c.name) + ' (asked to stay private)' : 'Asked to stay private') : esc(c.name)}</dd>${c.phone ? `<dt>Phone</dt><dd><a href="tel:${esc(c.phone.replace(/[^+\d]/g, ''))}">${esc(c.phone)}</a></dd>` : c.hasPhone ? '<dt>Phone</dt><dd>Visible to managers of this case</dd>' : ''}${c.receipt ? `<dt>Receipt</dt><dd>${esc(c.receipt)}</dd>` : ''}<dt>Sent</dt><dd>${when(c.at)}</dd>${c.rating ? `<dt>Rating</dt><dd>${c.rating} of 5 stars</dd>` : ''}${c.reopened ? `<dt>Reopened</dt><dd>${c.reopened} time${c.reopened > 1 ? 's' : ''}</dd>` : ''}</dl></section>
    <section class="card"><h2>Status</h2>${steps(c)}
      ${c.canWork && next.length ? `<form data-form="status" style="margin-top:18px"><div class="seg">${next.map(s => `<button type="button" data-a="next" data-v="${s}" aria-pressed="${D.status === s}">${s}</button>`).join('')}</div>
      ${D.status ? `<label class="f"><span>Message to the customer<small>${['Resolved', 'Closed'].includes(D.status) ? 'Required. Say what was done.' : 'Optional. They are told about the new status either way.'}</small></span><textarea id="d-status" data-d="statusText" maxlength="2000">${esc(D.statusText)}</textarea></label><button class="btn" type="submit">Change to ${esc(D.status)}</button>` : ''}</form>` : ''}
      ${c.status === 'Resolved' ? '<p class="hint" style="margin-top:12px">Waiting for the customer to confirm. If they say it is not solved, the case reopens by itself.</p>' : ''}</section>
    <section class="card"><h2>Responsibility</h2>${c.canWork ? `<form data-form="assign">
      <label class="f"><span>Responsible person</span><select id="a-owner" name="owner_id"${dis}>${c.owner_id ? '' : opt('', 'Nobody yet', '')}${S.d.team.map(m => opt(m.id, `${m.name}, ${ROLE[m.role]}${m.outlet || m.department ? ' ' + (m.outlet || m.department) : ''}`, c.owner_id)).join('')}${c.owner_id && !S.d.team.some(m => m.id === c.owner_id) ? opt(c.owner_id, 'Former team member', c.owner_id) : ''}</select></label>
      <div class="two"><label class="f"><span>Department</span><select id="a-dept" name="department"${dis}>${opts(S.d.departments, c.department)}</select></label><label class="f"><span>Target date</span><input type="date" id="a-due" name="due" value="${esc(c.due)}"${dis}></label>
      <label class="f"><span>Topic</span><select id="a-topic" name="topic">${opt('', 'Not set', c.topic)}${opts(S.d.topics, c.topic)}</select></label><label class="f"><span>Priority</span><select id="a-prio" name="priority">${['High', 'Normal', 'Low'].map(p => opt(p, p, c.priority)).join('')}</select></label></div>
      <button class="btn ghost" type="submit">Save</button></form>` : `<dl><dt>Person</dt><dd>${esc(person(c.owner_id))}</dd><dt>Department</dt><dd>${esc(c.department)}</dd><dt>Target date</dt><dd>${day(c.due)}</dd><dt>Topic</dt><dd>${esc(c.topic || 'Not set')}</dd></dl>`}</section>
    <section class="card"><h2>Tasks</h2><div>${tasks.map(t => taskRow(t, c)).join('') || '<p class="hint">No tasks yet.</p>'}</div>
      ${c.canWork ? `<form data-form="task" style="margin-top:12px"><label class="f"><span>New task</span><input type="text" id="t-text" data-d="taskText" maxlength="500" value="${esc(D.taskText)}"></label><div class="two"><label class="f"><span>For</span><select id="t-who" name="assignee_id">${S.d.team.map(m => opt(m.id, m.name, S.d.me.id)).join('')}</select></label><label class="f"><span>Due</span><input type="date" id="t-due" name="due" value="${esc(pending(c) ? c.due : S.d.today)}"></label></div><button class="btn ghost" type="submit">Add task</button></form>` : ''}</section>
    <form class="card" data-form="event"><h2>Add an update</h2><div class="seg">${kinds.map(([k, l]) => `<button type="button" data-a="kind" data-v="${k}" aria-pressed="${D.kind === k}">${l}</button>`).join('')}</div>
      <label class="f"><small>${D.kind === 'public' ? 'The customer gets this on Telegram.' : 'Only the team sees this.'}</small><textarea id="d-event" data-d="eventText" aria-label="Update" maxlength="2000">${esc(D.eventText)}</textarea></label><button class="btn" type="submit">${D.kind === 'public' ? 'Send to customer' : 'Save update'}</button></form>
    <section class="card"><h2>History</h2><ul class="line">${events.slice().reverse().map(e => `<li class="${esc(e.kind)}"><div class="t"><b>${e.kind === 'status' ? esc(e.status) : KIND[e.kind] || esc(e.kind)}</b><span>${esc(e.by)}, ${when(e.at)}</span></div>${e.text ? `<p class="msg">${esc(e.text)}</p>` : ''}</li>`).join('')}</ul></section>`);
}
const opts = (list, cur) => (cur && !list.includes(cur) ? [cur] : []).concat(list).map(v => opt(v, v, cur)).join('');
const taskRow = (t, c, link) => `<div class="task"><input type="checkbox" id="k-${esc(t.id)}${link ? 'w' : ''}" data-task="${esc(t.id)}"${t.done ? ' checked' : ''}${t.assignee_id === S.d.me.id || (c && c.canWork) ? '' : ' disabled'} aria-label="Done"><div><label for="k-${esc(t.id)}${link ? 'w' : ''}">${t.done ? `<s>${esc(t.text)}</s>` : esc(t.text)}</label><p class="hint">${esc(person(t.assignee_id))}, due ${day(t.due)}${!t.done && t.due < S.d.today ? ' <span class="tag bad">Late</span>' : ''}</p>${link ? `<button class="link" data-a="openCase" data-v="${esc(t.ref)}">Open ${esc(t.ref)}</button>` : ''}</div></div>`;

/* ---------- team: my work ---------- */
function vWork() {
  const me = S.d.me, mine = S.d.cases.filter(c => pending(c) && c.owner_id === me.id).sort((a, b) => (a.due < b.due ? -1 : 1));
  const tasks = S.d.tasks.filter(t => t.assignee_id === me.id && !t.done).sort((a, b) => (a.due < b.due ? -1 : 1));
  const near = S.d.cases.filter(c => pending(c) && c.owner_id !== me.id && ((me.outlet && c.outlet === me.outlet) || (me.department && c.department === me.department)));
  return `<section class="card"><h2>My tasks (${tasks.length})</h2>${tasks.map(t => taskRow(t, null, true)).join('') || '<p class="hint">No open tasks.</p>'}</section>
    <h2 style="margin:18px 0 10px">Cases I am responsible for (${mine.length})</h2><div class="list">${mine.map(caseCard).join('') || '<p class="empty">None right now.</p>'}</div>
    ${me.outlet || me.department ? `<h2 style="margin:22px 0 10px">Others in ${esc(me.outlet || me.department)} (${near.length})</h2><div class="list">${near.map(caseCard).join('') || '<p class="empty">None right now.</p>'}</div>` : ''}`;
}

/* ---------- team: monitor ---------- */
function vMonitor() {
  const all = S.d.cases.filter(c => S.mOutlet === '' || (S.mOutlet === '-' ? !c.outlet : c.outlet === S.mOutlet));
  const from = Date.now() - S.period * 864e5, inP = all.filter(c => new Date(c.at) >= from);
  const solved = inP.filter(c => !pending(c)), rated = inP.filter(c => c.rating), days = solved.filter(c => c.resolved_at).map(c => (new Date(c.resolved_at) - new Date(c.at)) / 864e5);
  const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null, f1 = v => v == null ? '–' : v.toFixed(1);
  const group = (list, key) => { const m = {}; list.forEach(c => { const k = c[key]; (m[k] = m[k] || []).push(c); }); return Object.entries(m).sort((a, b) => b[1].length - a[1].length); };
  const open = all.filter(pending), byOutlet = group(open, 'outlet'), maxO = Math.max(1, ...byOutlet.map(x => x[1].length));
  const tagged = inP.filter(c => c.topic && c.category !== 'Compliment'), byTopic = group(tagged, 'topic').slice(0, 8), maxT = Math.max(1, ...byTopic.map(x => x[1].length)), untagged = inP.filter(c => !c.topic).length;
  const byCat = group(inP, 'category'), maxC = Math.max(1, ...byCat.map(x => x[1].length));
  const people = group(open.filter(c => c.owner_id), 'owner_id'), maxP = Math.max(1, ...people.map(x => x[1].length));
  const weeks = Math.min(8, Math.ceil(S.period / 7)), wk = Array.from({ length: weeks }, (_, i) => { const b = Date.now() - (weeks - 1 - i) * 6048e5, a = b - 6048e5; return { n: all.filter(c => new Date(c.at) > a && new Date(c.at) <= b).length, l: new Date(a + 864e5) }; }), maxW = Math.max(1, ...wk.map(w => w.n));
  const split = (l, max) => { const n = l.filter(late).length, r = l.length - n; return `<i>${r ? `<u style="width:${r / max * 100}%"></u>` : ''}${n ? `<u class="late" style="width:${n / max * 100}%"></u>` : ''}</i>`; };
  const lateTxt = l => { const n = l.filter(late).length; return `${l.length} pending${n ? `, ${n} overdue` : ''}`; };
  const key = '<p class="key"><span><i style="background:var(--c-open)"></i>On time</span><span><i style="background:var(--c-late)"></i>Overdue</span></p>';
  const fig = (v, l, bad) => `<div class="fig${bad ? ' bad' : ''}"><b>${v}</b><span>${l}</span></div>`;
  const now = (k, l, bad) => { const n = all.filter(FILTERS[k]).length; return `<button class="fig${bad && n ? ' bad' : ''}" data-a="drill" data-v="${k}"><b>${n}</b><span>${l}</span></button>`; };
  return `<div class="filters"><select id="m-period" aria-label="Period">${[[7, 'Last 7 days'], [30, 'Last 30 days'], [90, 'Last 90 days'], [365, 'Last 12 months']].map(([v, l]) => opt(v, l, S.period)).join('')}</select>${outletSelect('m-outlet', S.mOutlet)}</div>
    <section class="card"><h2>Right now</h2><div class="now4">${now('Pending', 'Pending')}${now('Overdue', 'Overdue', 1)}${now('Nobody responsible', 'Nobody responsible', 1)}${now('Waiting for customer', 'Waiting for customer')}</div></section>
    <section class="card"><h2>In this period</h2><div class="now4">${fig(inP.length, 'Received')}${fig(inP.length ? Math.round(solved.length / inP.length * 100) + '%' : '–', 'Resolved')}${fig(f1(avg(days)), 'Days to resolve, average')}${fig(f1(avg(rated.map(c => c.rating))), `Customer rating of 5, from ${rated.length}`)}</div></section>
    <section class="card"><h2>Recurring problems</h2><div class="bars">${byTopic.map(([k, l]) => `<button data-a="topic" data-v="${esc(k)}"><span class="l"><b>${esc(k)}</b><span>${l.length}</span></span><i><u style="width:${l.length / maxT * 100}%"></u></i><span class="hint">${group(l, 'outlet').slice(0, 3).map(([o, x]) => `${esc(outletName(o))} ${x.length}`).join(', ')}</span></button>`).join('') || '<p class="hint">Set a topic on cases to see which problems repeat.</p>'}</div>${untagged && byTopic.length ? `<p class="hint">${untagged} case${untagged > 1 ? 's have' : ' has'} no topic yet.</p>` : ''}</section>
    <section class="card"><h2>Pending by outlet</h2>${key}<div class="bars" style="margin-top:12px">${byOutlet.map(([k, l]) => `<button data-a="outletDrill" data-v="${esc(k || '-')}"><span class="l"><b>${esc(outletName(k))}</b><span>${lateTxt(l)}</span></span>${split(l, maxO)}</button>`).join('') || '<p class="hint">Nothing pending.</p>'}</div></section>
    <section class="card"><h2>Pending by responsible person</h2>${key}<div class="bars" style="margin-top:12px">${people.map(([k, l]) => `<div><span class="l"><b>${esc(person(k))}</b><span>${lateTxt(l)}</span></span>${split(l, maxP)}</div>`).join('') || '<p class="hint">Nobody has pending cases.</p>'}</div></section>
    <section class="card"><h2>Received by category</h2><div class="bars">${byCat.map(([k, l]) => `<div><span class="l"><b>${esc(k)}</b><span>${l.length}</span></span><i><u style="width:${l.length / maxC * 100}%"></u></i></div>`).join('') || '<p class="hint">Nothing received in this period.</p>'}</div></section>
    <section class="card"><h2>Received per week</h2><div class="cols">${wk.map(w => `<div><b>${w.n}</b><u style="height:${w.n / maxW * 100}px"></u><span>${w.l.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span></div>`).join('')}</div></section>`;
}

/* ---------- admin: team members ---------- */
function vPeople() {
  const m = S.d.members.slice().sort((a, b) => a.active - b.active);
  return `<p class="hint" style="margin-bottom:12px">Colleagues open the bot, tap Feedback, then "${EN.join}" at the bottom. They appear here for you to approve.</p><div class="list">${m.map(p => `<form class="card" data-form="member" data-id="${esc(p.id)}" style="margin:0"><h2>${esc(p.name)} ${p.active ? '' : `<span class="tag ${p.role ? '' : 's0'}">${p.role ? 'Switched off' : 'New request'}</span>`}</h2>
    <label class="f"><span>Role</span><select id="r-${esc(p.id)}" name="role">${opt('', 'Choose a role', p.role)}${Object.entries(ROLE).map(([k, l]) => opt(k, l, p.role)).join('')}</select></label>
    <div class="two"><label class="f"><span>Outlet<small>Staff and outlet managers</small></span><select id="o-${esc(p.id)}" name="outlet">${opt('', 'None', p.outlet)}${opts(S.d.outlets.map(o => o.name), p.outlet)}</select></label>
    <label class="f"><span>Department<small>Department managers</small></span><select id="d-${esc(p.id)}" name="department">${opt('', 'None', p.department)}${opts(S.d.departments, p.department)}</select></label></div>
    <label class="check"><input type="checkbox" id="x-${esc(p.id)}" name="active"${p.active || !p.role ? ' checked' : ''}><span>Has access</span></label><button class="btn ghost" type="submit">Save</button></form>`).join('')}</div>`;
}

/* ---------- clicks, typing, forms ---------- */
const ACT = {
  tab: v => { S.tab = v; S.sent = ''; render(); scrollTo(0, 0); if (!DEMO) refresh(); },
  side: () => { S.asCustomer = !S.asCustomer; S.tab = ''; render(); scrollTo(0, 0); },
  lang: () => { lang = lang === 'km' ? 'en' : 'km'; T = lang === 'km' ? KM : EN; store.set('lang', lang); render(); },
  cat: (v, b) => { S.form.category = v; saveDraft(); document.querySelectorAll('.cats button').forEach(x => x.setAttribute('aria-pressed', x === b)); },
  rmPhoto: v => { S.form.photos.splice(+v, 1); render(); },
  copy: v => { navigator.clipboard.writeText(v).then(() => toast(T.copied), () => toast(v)); },
  again: () => { S.sent = ''; render(); scrollTo(0, 0); },
  openMine: (v, b) => run(b, async () => { await openMine(v); if (S.sent) { S.sent = ''; S.tab = 'mine'; } }),
  openCase: (v, b) => run(b, () => openCase(v)),
  close: closeSheet,
  zoom: (v, b) => { const im = b.querySelector('img'); if (im) { const x = new Image(); x.src = im.src; x.alt = T.photo; $('#viewer').replaceChildren(x); $('#viewer').hidden = false; } },
  answer: v => { S.draft.answer = v; showSheet(true); }, star: v => { S.draft.stars = +v; showSheet(true); },
  next: v => { S.draft.status = S.draft.status === v ? '' : v; showSheet(true); }, kind: v => { S.draft.kind = v; showSheet(true); },
  filter: v => { S.filter = v; S.limit = 40; render(); }, more: () => { S.limit += 40; render(); },
  drill: v => { S.filter = v; S.fOutlet = S.mOutlet; S.q = ''; S.limit = 40; S.tab = 'cases'; render(); scrollTo(0, 0); },
  outletDrill: v => { S.filter = 'Pending'; S.fOutlet = v; S.q = ''; S.tab = 'cases'; render(); scrollTo(0, 0); },
  topic: v => { S.filter = 'All'; S.fOutlet = S.mOutlet; S.q = v; S.tab = 'cases'; render(); scrollTo(0, 0); },
  join: (v, b) => run(b, async () => { const r = await api('joinTeam'); await load(); toast(r.role === 'admin' ? 'You are now the admin.' : T.joined); S.tab = ''; render(); })
};
document.addEventListener('click', e => {
  if (e.target.closest('#viewer')) { $('#viewer').hidden = true; return; }
  const b = e.target.closest('[data-a]');
  if (b) ACT[b.dataset.a](b.dataset.v, b);
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') back(); });
function back() { if (!$('#viewer').hidden) $('#viewer').hidden = true; else if (!sheetEl.hidden) closeSheet(); }
document.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.f) { S.form[t.dataset.f] = t.type === 'checkbox' ? t.checked : t.value; saveDraft(); }
  else if (t.dataset.d) S.draft[t.dataset.d] = t.value;
  else if (t.id === 'q') { S.q = t.value; $('#caselist').innerHTML = caseList(S.d.cases.filter(c => S.fOutlet === '' || (S.fOutlet === '-' ? !c.outlet : c.outlet === S.fOutlet))); }
});
document.addEventListener('change', async e => {
  const t = e.target;
  if (t.id === 'c-outlet') { S.fOutlet = t.value; render(); }
  else if (t.id === 'm-outlet') { S.mOutlet = t.value; render(); }
  else if (t.id === 'm-period') { S.period = +t.value; render(); }
  else if (t.id === 'persona') { S.persona = t.value; S.sent = ''; S.asCustomer = false; S.tab = ''; S.fOutlet = S.mOutlet = S.q = ''; S.filter = 'Pending'; if (!sheetEl.hidden) closeSheet(); await load(); render(); scrollTo(0, 0); }
  else if (t.id === 'f-photos') {
    for (const f of Array.from(t.files).slice(0, 4 - S.form.photos.length)) { try { S.form.photos.push(await shrink(f)); } catch (x) { toast(x.message); } }
    render();
  } else if (t.dataset.task) {
    const inSheet = !sheetEl.hidden;
    await run(t, async () => { const r = await api('toggleTask', { id: t.dataset.task, done: t.checked }); if (inSheet) took(r); else { S.d.tasks = S.d.tasks.map(x => r.tasks.find(y => y.id === x.id) || x); render(); } });
    if (t.isConnected) { const k = S.d.tasks.find(x => x.id === t.dataset.task); if (k) t.checked = k.done; }
  }
});
const FORMS = {
  submit: (f, b) => submitForm(b),
  reply: async () => { if (!(S.draft.reply || '').trim()) throw new Error(T.needMsg); tookMine(await api('reply', { ref: S.cust.ref, text: S.draft.reply })); },
  confirm: async () => {
    const yes = S.draft.answer === 'yes';
    if (yes && !S.draft.stars) throw new Error(T.needStars);
    if (!yes && !(S.draft.answerText || '').trim()) throw new Error(T.noNote);
    tookMine(await api('confirm', { ref: S.cust.ref, solved: yes, rating: S.draft.stars, text: S.draft.answerText }));
  },
  status: async () => { const r = await api('setStatus', { ref: S.open.case.ref, status: S.draft.status, text: S.draft.statusText }); S.draft.status = S.draft.statusText = ''; took(r); toast('Status changed. The customer has been told.'); },
  assign: async f => { const d = { ref: S.open.case.ref }; ['owner_id', 'department', 'due', 'topic', 'priority'].forEach(k => { const el = f.elements[k]; if (el && !el.disabled) d[k] = el.value; }); took(await api('assign', d)); toast('Saved'); },
  task: async f => { const r = await api('addTask', { ref: S.open.case.ref, text: S.draft.taskText, assignee_id: f.elements.assignee_id.value, due: f.elements.due.value }); S.draft.taskText = ''; took(r); toast('Task added'); },
  event: async () => { const r = await api('addEvent', { ref: S.open.case.ref, kind: S.draft.kind, text: S.draft.eventText }); S.draft.eventText = ''; took(r); toast(S.draft.kind === 'public' ? 'Sent to the customer' : 'Saved'); },
  member: async f => { const r = await api('saveMember', { id: f.dataset.id, role: f.elements.role.value, outlet: f.elements.outlet.value, department: f.elements.department.value, active: f.elements.active.checked }); await load(); S.d.members = r.members; render(); toast('Saved'); }
};
document.addEventListener('submit', e => { e.preventDefault(); const f = e.target, b = f.querySelector('[type=submit]'); run(b, () => FORMS[f.dataset.form](f, b)); });

/** Picks up other people's changes, but never while someone is typing or reading a case. */
async function refresh() {
  const typing = () => S.busy || !sheetEl.hidden || document.hidden || S.sent || ['new', 'people'].includes(S.tab) || /INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '');
  if (typing()) return;
  try { const d = await api('bootstrap'); if (!typing()) { S.d = d; render(); } } catch (e) {}
}

/* ---------- start ---------- */
const script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('Could not load the demo.')); document.head.append(s); });
async function startDemoMode() {
  if (!window.compileBackend) {
    await script('demo/gas-mock.js'); await script('demo/demo.js');
    const code = await (await fetch('backend/Code.gs')).text(), s = document.createElement('script');
    s.textContent = DEMO_WRAP[0] + code + DEMO_WRAP[1];
    document.head.append(s);
  }
  demo = window.startDemo(window.compileBackend);
  const bar = $('#demobar');
  bar.innerHTML = `<label for="persona"><span>View sample as</span><select id="persona">${[['customer', 'Customer']].concat(Object.entries(ROLE).filter(([k]) => k !== 'management')).map(([k, l]) => opt(k, l, S.persona)).join('')}</select></label>`;
  bar.hidden = false;
}
/* The demo runs the backend file unchanged and only swaps the sign-in and the clock. */
const DEMO_WRAP = ['window.compileBackend=function(gas,caller,clock){const{SpreadsheetApp,PropertiesService,CacheService,LockService,ScriptApp,DriveApp,ContentService,UrlFetchApp,Utilities}=gas;\n', '\nauth=function(){return caller()};now=clock;return{doPost,setup};};'];
(async () => {
  try {
    if (!DEMO && !IN_TG) {
      view.innerHTML = `<section class="card done">${BUBBLE}<h1>Baby Outlet Feedback</h1><p style="margin:10px 0 18px">Please open this page in Telegram.<br>សូមបើកទំព័រនេះនៅក្នុង Telegram។</p></section>`;
      if (/^https:\/\/t\.me\//.test(CFG.BOT_URL || '')) { const a = document.createElement('a'); a.href = CFG.BOT_URL; a.textContent = 'Open in Telegram'; a.className = 'btn'; a.style.cssText = 'display:block;text-decoration:none'; view.firstElementChild.append(a); }
      return;
    }
    if (IN_TG) { TG.ready(); TG.expand(); TG.BackButton.onClick(back); try { TG.setHeaderColor('#ffd84a'); } catch (e) {} const th = () => document.documentElement.dataset.theme = TG.colorScheme; th(); TG.onEvent('themeChanged', th); }
    if (DEMO) await startDemoMode();
    await load();
    // A QR code at an outlet can open the form with that outlet already chosen: ?startapp=toul-kork
    const sp = (IN_TG && TG.initDataUnsafe.start_param) || Q.get('outlet'), hit = sp && S.d.outlets.find(o => hash(o.name) === sp);
    if (hit) S.form.outlet = hit.name;
    if (S.d.me.role !== 'customer' && hit) S.asCustomer = true;
    render();
    const ref = Q.get('ref');
    if (ref) { if (S.d.mine.some(c => c.ref === ref) && !(isTeam() && S.d.cases.some(c => c.ref === ref))) { S.asCustomer = true; S.tab = 'mine'; render(); await openMine(ref); } else if (isTeam()) await openCase(ref); }
    if (!DEMO) { setInterval(refresh, 60000); document.addEventListener('visibilitychange', refresh); }
  } catch (e) { if (S.d) toast(e.message); else view.innerHTML = `<p class="empty">${esc(e.message)}</p>`; }
})();
}
