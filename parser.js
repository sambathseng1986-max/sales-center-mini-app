/* Builds the app's data snapshot from the "Sale Dashboard" Excel template.
   Works in the browser (window.buildSnapshot) and in Node (module.exports).
   Reads the raw POS report sheets: Data Source, Sale by store p & e,
   Sale by Date, Sale by Hour, Monthly Total Target (and Calc as a fallback). */
(function (root) {
  'use strict';

  const num = v => {
    if (typeof v === 'number') return isFinite(v) ? v : 0;
    if (v == null || v === '') return 0;
    const n = parseFloat(String(v).replace(/[^0-9.\-]/g, ''));
    return isFinite(n) ? n : 0;
  };
  const str = v => (v == null ? '' : String(v)).trim();
  const r2 = n => Math.round(n * 100) / 100;
  const iso = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function excelDate(v) {
    if (v instanceof Date) return iso(v.getFullYear(), v.getMonth() + 1, v.getDate());
    if (typeof v === 'number') { // Excel serial
      const d = new Date(Math.round((v - 25569) * 86400000));
      return iso(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
    }
    const s = str(v);
    let m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/); // dd/mm/yyyy
    if (m) return iso(+m[3], +m[2], +m[1]);
    m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return iso(+m[1], +m[2], +m[3]);
    return '';
  }

  function buildSnapshot(XLSX, wb, opts) {
    opts = opts || {};
    const warnings = [];
    const sheet = (name, required) => {
      const key = wb.SheetNames.find(n => n.trim().toLowerCase() === name.toLowerCase());
      if (!key) { if (required) throw new Error(`Sheet "${name}" was not found in the workbook.`); warnings.push(`Sheet "${name}" not found`); return []; }
      return XLSX.utils.sheet_to_json(wb.Sheets[key], { header: 1, raw: true, defval: null });
    };

    /* ---------- Period ---------- */
    // The product sheet is "Data Source" in the template; otherwise use any sheet with the POS product header.
    let ds = sheet('Data Source');
    const isHdr = r => r && str(r[1]) === 'Code' && /desc/i.test(str(r[3]));
    if (!ds.some(isHdr)) {
      warnings.length = 0;
      const alt = wb.SheetNames.find(n => XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: null, range: 0 }).slice(0, 12).some(isHdr));
      if (!alt) throw new Error(`This file has no "Data Source" sheet with the POS product rows (#, Code, SCode, Description …). Sheets found: ${wb.SheetNames.join(', ')}. Upload the dashboard workbook (e.g. Sale_Dashboard_…_Template_Mini_App.xlsx).`);
      ds = XLSX.utils.sheet_to_json(wb.Sheets[alt], { header: 1, raw: true, defval: null });
    }
    let start = '', end = '';
    for (let i = 0; i < Math.min(ds.length, 4) && !start; i++) {
      const m = str(ds[i] && ds[i][0]).match(/(\d{4})-(\d{2})-(\d{2})\D+(\d{4})-(\d{2})-(\d{2})/);
      if (m) { start = iso(+m[1], +m[2], +m[3]); end = iso(+m[4], +m[5], +m[6]); }
    }
    if (!start) {
      const calc = sheet('Calc');
      for (const r of calc) {
        if (/period start/i.test(str(r[0]))) start = excelDate(r[1]);
        if (/period end/i.test(str(r[0]))) end = excelDate(r[1]);
      }
    }
    if (!start || !end) throw new Error('Could not read the report period (expected "Date :YYYY-MM-DD-YYYY-MM-DD" in Data Source A2).');
    const [sy, sm, sd] = start.split('-').map(Number);
    const [ey, em, ed] = end.split('-').map(Number);
    const days = Math.round((Date.UTC(ey, em - 1, ed) - Date.UTC(sy, sm - 1, sd)) / 86400000) + 1;
    const daysInMonth = new Date(Date.UTC(ey, em, 0)).getUTCDate();
    const period = { start, end, days, daysInMonth, month: em, year: ey, label: `${MONTHS[em - 1]} ${ey}` };

    /* ---------- Product sales (Data Source) ---------- */
    let h = ds.findIndex(isHdr);
    if (h < 0) throw new Error('Data Source header row (#, Code, SCode, Description …) not found.');
    const totals = { net: 0, gross: 0, disc: 0, qty: 0, skus: 0, freeSkus: 0 };
    const lineMap = {}, catMap = {}, brandMap = {}, cbMap = {}, prods = [];
    const add = (map, key, extra) => (map[key] || (map[key] = Object.assign({ net: 0, qty: 0, disc: 0, gross: 0 }, extra)));
    for (let i = h + 1; i < ds.length; i++) {
      const r = ds[i];
      if (!r || (!str(r[1]) && !str(r[3]))) continue;
      const desc = str(r[3]), cat = str(r[4]) || 'Uncategorised', brand = str(r[5]) || 'No brand', line = str(r[7]) || 'Other';
      const qty = num(r[10]), gross = num(r[11]), disc = num(r[12]), net = num(r[13]);
      totals.net += net; totals.gross += gross; totals.disc += disc; totals.qty += qty; totals.skus++;
      if (net === 0) totals.freeSkus++;
      for (const [o, k, ex] of [[lineMap, line, { skus: 0, brandSet: {} }], [catMap, cat], [brandMap, brand, { lines: {} }], [cbMap, cat + '\u0001' + brand]]) {
        const a = add(o, k, ex); a.net += net; a.qty += qty; a.disc += disc; a.gross += gross;
      }
      lineMap[line].skus++; lineMap[line].brandSet[brand] = 1;
      brandMap[brand].lines[line] = (brandMap[brand].lines[line] || 0) + net;
      prods.push({ d: desc, code: str(r[1]), c: cat, b: brand, l: line, net: r2(net), qty, disc: r2(disc) });
    }
    if (!totals.skus) throw new Error('Data Source has no product rows.');

    /* ---------- Targets (Monthly Total Target) ---------- */
    const mt = sheet('Monthly Total Target');
    const mCol = 1 + period.month; // Jan is column C (index 2)
    const branchTargets = {}, lineTargets = {};
    let mode = '';
    for (const r of mt) {
      if (!r) continue;
      if (str(r[1]) === 'Branch') { mode = 'branch'; continue; }
      if (str(r[1]) === 'Sales Line') { mode = 'line'; continue; }
      if (typeof r[0] !== 'number') { if (/total/i.test(str(r[1]))) mode = ''; continue; }
      if (mode === 'branch') branchTargets[str(r[1])] = num(r[mCol]);
      if (mode === 'line') lineTargets[str(r[16]) || str(r[1])] = num(r[mCol]);
    }
    const lines = Object.entries(lineMap).map(([name, a]) => ({
      name, target: r2(lineTargets[name] || 0), net: r2(a.net), gross: r2(a.gross), qty: a.qty, disc: r2(a.disc),
      skus: a.skus, brands: Object.keys(a.brandSet).length
    })).sort((a, b) => b.net - a.net);
    Object.keys(lineTargets).forEach(n => { if (!lineMap[n]) lines.push({ name: n, target: r2(lineTargets[n]), net: 0, gross: 0, qty: 0, disc: 0, skus: 0, brands: 0 }); });

    /* ---------- Outlets (Sale by store p & e) ---------- */
    const st = sheet('Sale by store p & e');
    const left = {};
    st.forEach(r => {
      if (!r) return;
      const name = str(r[1]);
      if (name && (typeof r[0] === 'number' || /^toul kork\s*[–-]\s*physical/i.test(name)) && typeof r[2] === 'number')
        left[/^toul kork\s*[–-]\s*physical/i.test(name) ? '__TKP' : name] = { txn: num(r[2]), gross: num(r[3]), disc: num(r[4]), net: num(r[6]) };
    });
    const outlets = [];
    let done = false;
    st.forEach(r => {
      if (done || !r) return;
      if (/^total/i.test(str(r[12]))) { done = outlets.length > 0; return; }
      if (typeof r[11] !== 'number' || !str(r[12])) return;
      const full = str(r[12]), code = str(r[13]);
      const src = /\(physical\)/i.test(full) ? left.__TKP : left[full];
      const target = num(r[14]) || branchTargets[code] || 0;
      const net = num(r[15]) || (src ? src.net : 0);
      outlets.push({
        name: full.replace(/^baby outlet\s*-\s*/i, ''), code, target: r2(target), net: r2(net),
        txn: src ? src.txn : 0, gross: r2(src ? src.gross : 0), disc: r2(src ? src.disc : 0)
      });
    });
    if (!outlets.length) warnings.push('No outlet rows found on "Sale by store p & e".');

    /* ---------- Daily (Sale by Date) ---------- */
    const daily = [];
    sheet('Sale by Date').forEach(r => {
      if (!r || typeof r[0] !== 'number') return;
      const date = excelDate(r[1]);
      if (date) daily.push({ date, txn: num(r[2]), gross: r2(num(r[3])), disc: r2(num(r[4])), net: r2(num(r[6])) });
    });
    daily.sort((a, b) => a.date < b.date ? -1 : 1);

    /* ---------- Hourly (Sale by Hour) ---------- */
    const hourly = [];
    sheet('Sale by Hour').forEach(r => {
      if (!r || typeof r[0] !== 'number') return;
      const m = str(r[1]).match(/^(\d{1,2})\s*(AM|PM)/i);
      if (!m) return;
      let hr = +m[1];
      if (/pm/i.test(m[2]) && hr < 12) hr += 12; // the POS writes noon as "12AM - 13AM"
      hourly.push({ h: hr, txn: num(r[4]), cust: num(r[5]), disc: r2(num(r[7])), net: r2(num(r[9])) });
    });
    hourly.sort((a, b) => a.h - b.h);

    /* ---------- Rankings ---------- */
    const byNet = (a, b) => b.net - a.net;
    const categories = Object.entries(catMap).map(([name, a]) => ({ name, net: r2(a.net), qty: a.qty, disc: r2(a.disc), gross: r2(a.gross) })).sort(byNet);
    const brands = Object.entries(brandMap).map(([name, a]) => ({
      name, net: r2(a.net), qty: a.qty, disc: r2(a.disc), gross: r2(a.gross),
      line: Object.entries(a.lines).sort((x, y) => y[1] - x[1])[0][0]
    })).sort(byNet);
    const catBrand = Object.entries(cbMap).map(([k, a]) => { const [c, b] = k.split('\u0001'); return [c, b, r2(a.net), a.qty, r2(a.disc)]; }).sort((a, b) => b[2] - a[2]);
    prods.sort(byNet);
    const keep = new Set(prods.slice(0, opts.topProducts || 300));
    const perLine = {};
    prods.forEach(p => { perLine[p.l] = (perLine[p.l] || 0) + 1; if (perLine[p.l] <= 40) keep.add(p); });
    const products = prods.filter(p => keep.has(p));

    Object.keys(totals).forEach(k => totals[k] = r2(totals[k]));
    return {
      v: 1, importedAt: new Date().toISOString(), source: opts.fileName || '',
      period, totals, targetTotal: r2(Object.values(branchTargets).reduce((s, x) => s + x, 0) || lines.reduce((s, l) => s + l.target, 0)),
      lines, outlets, categories, brands, catBrand, products, daily, hourly, warnings
    };
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = { buildSnapshot };
  else root.buildSnapshot = buildSnapshot;
})(this);
