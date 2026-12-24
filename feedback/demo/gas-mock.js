/* In-memory stand-ins for the Google services that backend/Code.gs uses.
   Shared by the browser demo and the automated tests, so both run the real backend code. */
(function (root) {
  function makeGas(opts) {
    opts = opts || {};
    const sheets = {}, props = {}, cache = {}, files = {}, sent = [], triggers = [];
    let n = 0;
    const parse = v => (typeof v === 'string' && v[0] === "'" ? v.slice(1) : typeof v === 'string' && v[0] === '=' ? '#FORMULA!' : v === undefined ? '' : v);
    const makeSheet = () => {
      const rows = [];
      return {
        rows,
        getLastRow: () => rows.length, setFrozenRows() {},
        appendRow(r) { rows.push(r.map(parse)); },
        getDataRange: () => ({ getValues: () => rows.map(r => r.slice()) }),
        getRange: (row, col, nr, nc) => ({
          setValues(v) {
            if (v.length !== nr || v[0].length !== nc) throw new Error('Range size mismatch');
            v.forEach((r, i) => { const t = rows[row - 1 + i] = rows[row - 1 + i] || []; r.forEach((x, j) => t[col - 1 + j] = parse(x)); });
          }
        })
      };
    };
    const book = { getSheetByName: k => sheets[k] || null, insertSheet: k => (sheets[k] = makeSheet()), setSpreadsheetTimeZone() {} };
    const toBytes = s => Array.from(new TextEncoder().encode(s));
    const folder = { getId: () => 'folder', createFile: b => { const id = 'f' + (++n); files[id] = b; return { getId: () => id }; } };
    const reply = { getContentText: () => '{"ok":true}' };
    const trigger = { timeBased: () => trigger, everyDays: () => trigger, atHour: () => trigger, inTimezone: () => trigger, create() { triggers.push(1); } };
    return {
      _: { sheets, props, sent, files },
      SpreadsheetApp: { getActive: () => book, flush() {} },
      PropertiesService: { getScriptProperties: () => ({ getProperty: k => (k in props ? props[k] : null), setProperty(k, v) { props[k] = v; } }) },
      CacheService: { getScriptCache: () => ({ get: k => cache[k] || null, put(k, v) { cache[k] = v; } }) },
      LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
      ScriptApp: { getProjectTriggers: () => [], deleteTrigger() {}, newTrigger: () => trigger },
      DriveApp: { createFolder: () => folder, getFolderById: () => folder, getFileById: id => ({ getBlob: () => files[id], getName: () => files[id].name }) },
      ContentService: { MimeType: { JSON: 'json' }, createTextOutput: t => ({ setMimeType: () => t }) },
      UrlFetchApp: { fetch(url, o) { sent.push(JSON.parse(o.payload)); return reply; }, fetchAll(list) { list.forEach(o => sent.push(JSON.parse(o.payload))); return []; } },
      Utilities: {
        getUuid: () => 'id' + (++n),
        newBlob: (d, type, name) => ({ name, getBytes: () => (typeof d === 'string' ? toBytes(d) : d) }),
        computeHmacSha256Signature: opts.hmac || (() => { throw new Error('Not available in the demo'); }),
        base64Encode: b => btoa(b.map(x => String.fromCharCode(x & 255)).join('')),
        base64Decode: s => Array.from(atob(s), c => c.charCodeAt(0)),
        formatDate(d, tz, f) {
          const p = {}; new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(d).forEach(x => p[x.type] = x.value);
          return f === 'yyMM' ? p.year.slice(2) + p.month : `${p.year}-${p.month}-${p.day}`;
        }
      }
    };
  }
  root.makeGas = makeGas;
})(typeof window !== 'undefined' ? window : globalThis);
