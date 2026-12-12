/* FinPilot — bank statement reader. Parses CSV/TXT exports and PDF text (via pdf.js lines) from Indian
   banks, finds the merchant behind UPI/POS/NEFT narrations and suggests a spending category.
   Runs entirely on the device. Nothing is uploaded. ES5. */
var FPStatement = (function () {
  'use strict';
  var MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function yr(y) { y = +y; return y < 100 ? 2000 + y : y; }
  function valid(y, m, d) { return y > 1990 && y < 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31; }

  /* 05/12/2026 · 05-12-26 · 2026-12-05 · 05 Dec 2026 · 05-Dec-26 · Dec 05, 2026 → 2026-12-05 */
  function parseDate(s) {
    if (s === null || s === undefined) { return null; }
    if (typeof s === 'number' && s > 20000 && s < 80000) {
      var dd = new Date(Math.round((s - 25569) * 86400000));
      return dd.getUTCFullYear() + '-' + pad(dd.getUTCMonth() + 1) + '-' + pad(dd.getUTCDate());
    }
    s = String(s).trim();
    var m = s.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/);
    if (m && valid(+m[1], +m[2], +m[3])) { return m[1] + '-' + pad(+m[2]) + '-' + pad(+m[3]); }
    m = s.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{2,4})(?!\d)/);
    if (m && valid(yr(m[3]), +m[2], +m[1])) { return yr(m[3]) + '-' + pad(+m[2]) + '-' + pad(+m[1]); }
    m = s.match(/^(\d{1,2})[-\s\/]?([A-Za-z]{3,4})[A-Za-z]*[-\s,\/]+(\d{2,4})(?!\d)/);
    if (m && MON[m[2].toLowerCase()] && valid(yr(m[3]), MON[m[2].toLowerCase()], +m[1])) { return yr(m[3]) + '-' + pad(MON[m[2].toLowerCase()]) + '-' + pad(+m[1]); }
    m = s.match(/^([A-Za-z]{3,4})[A-Za-z]*\s+(\d{1,2}),?\s+(\d{4})/);
    if (m && MON[m[1].toLowerCase()] && valid(+m[3], MON[m[1].toLowerCase()], +m[2])) { return m[3] + '-' + pad(MON[m[1].toLowerCase()]) + '-' + pad(+m[2]); }
    return null;
  }

  /* "1,23,456.78" · "₹ 500" · "(250.00)" · "1,200.00 Cr" → { v: rupees, dr: true|false|null } */
  function money(s) {
    if (s === null || s === undefined) { return null; }
    if (typeof s === 'number') { return isFinite(s) ? { v: Math.abs(s), dr: s < 0 ? true : null } : null; }
    var t = String(s).trim(), dr = null, neg = false;
    if (!t) { return null; }
    var suf = t.match(/\s*\b(cr|dr)\.?$/i);
    if (suf) { dr = suf[1].toLowerCase() === 'dr'; t = t.slice(0, suf.index); }
    if (/^\(.*\)$/.test(t)) { neg = true; t = t.slice(1, -1); }
    t = t.replace(/₹|inr|rs\.?/ig, '').replace(/[\s,]/g, '');
    if (t.charAt(0) === '-') { neg = true; t = t.slice(1); }
    if (t.charAt(0) === '+') { t = t.slice(1); }
    if (!/^\d+(\.\d+)?$/.test(t)) { return null; }
    var v = parseFloat(t);
    if (neg && dr === null) { dr = true; }
    return { v: v, dr: dr };
  }
  function paise(v) { return Math.round(v * 100); }

  /* CSV with quotes; delimiter detected from the first lines (comma, semicolon, tab, pipe) */
  function splitCSV(text) {
    text = String(text || '').replace(/^﻿/, '');
    var sample = text.split(/\r?\n/).slice(0, 15).join('\n'), best = ',', bestN = -1, ds = [',', ';', '\t', '|'], i;
    for (i = 0; i < ds.length; i++) { var n = sample.split(ds[i]).length; if (n > bestN) { bestN = n; best = ds[i]; } }
    var rows = [], row = [], f = '', q = false, c;
    for (i = 0; i < text.length; i++) {
      c = text.charAt(i);
      if (q) { if (c === '"') { if (text.charAt(i + 1) === '"') { f += '"'; i++; } else { q = false; } } else { f += c; } }
      else if (c === '"') { q = true; }
      else if (c === best) { row.push(f); f = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text.charAt(i + 1) === '\n') { i++; } row.push(f); rows.push(row); row = []; f = ''; }
      else { f += c; }
    }
    if (f || row.length) { row.push(f); rows.push(row); }
    return rows;
  }

  var HEAD = {
    date: ['transaction date', 'txn date', 'tran date', 'trans date', 'posting date', 'date', 'value date', 'value dt'],
    desc: ['narration', 'transaction remarks', 'transaction details', 'description', 'particulars', 'remarks', 'details'],
    debit: ['withdrawal amt.', 'withdrawal amt', 'withdrawal amount (inr)', 'withdrawal amount', 'withdrawals', 'withdrawal', 'debit amount', 'debit amt', 'debit', 'dr amount', 'dr'],
    credit: ['deposit amt.', 'deposit amt', 'deposit amount (inr)', 'deposit amount', 'deposits', 'deposit', 'credit amount', 'credit amt', 'credit', 'cr amount', 'cr'],
    amount: ['transaction amount', 'amount (inr)', 'amount', 'amt'],
    type: ['dr/cr', 'cr/dr', 'dr / cr', 'debit/credit', 'transaction type', 'type'],
    balance: ['closing balance', 'available balance', 'running balance', 'balance (inr)', 'balance', 'bal']
  };
  function norm(h) { return String(h === null || h === undefined ? '' : h).toLowerCase().replace(/\s+/g, ' ').trim(); }
  function detect(headers) {
    var h = headers.map(norm), used = {}, out = {}, order = ['date', 'desc', 'debit', 'credit', 'type', 'balance', 'amount'], i, k, a, j;
    for (i = 0; i < order.length; i++) {
      k = order[i]; out[k] = -1;
      for (a = 0; a < HEAD[k].length && out[k] < 0; a++) { for (j = 0; j < h.length; j++) { if (!used[j] && h[j] === HEAD[k][a]) { out[k] = j; break; } } }
      for (a = 0; a < HEAD[k].length && out[k] < 0; a++) {
        if (HEAD[k][a].length <= 3) { continue; }
        for (j = 0; j < h.length; j++) { if (!used[j] && h[j].indexOf(HEAD[k][a]) >= 0) { out[k] = j; break; } }
      }
      if (out[k] >= 0) { used[out[k]] = 1; }
    }
    return out;
  }
  var CREDIT_WORDS = /\b(salary|sal\b|payroll|refund|reversal|cashback|interest paid|int\.?pd|dividend|received|credited|deposit)\b/i;

  function fromRows(rows) {
    var hr = -1, map = null, i, r, out = [], warnings = [];
    for (i = 0; i < Math.min(rows.length, 40); i++) {
      var m = detect(rows[i]);
      if (m.date >= 0 && m.desc >= 0 && (m.debit >= 0 || m.credit >= 0 || m.amount >= 0)) { hr = i; map = m; break; }
    }
    if (hr < 0) { return { txns: [], warnings: ['No header row with date, description and amount columns.'] }; }
    var last = null, skipped = 0;
    for (i = hr + 1; i < rows.length; i++) {
      r = rows[i]; if (!r || !r.join('').replace(/[\s*-]/g, '')) { continue; }
      var date = parseDate(r[map.date]), desc = String(r[map.desc] || '').replace(/\s+/g, ' ').trim();
      if (!date) {
        if (last && desc && !/total|opening|closing|balance/i.test(desc)) { var other = r.filter(function (x, k) { return k !== map.desc && String(x).trim(); }).length; if (!other) { last.desc = (last.desc + ' ' + desc).slice(0, 160); } }
        continue;
      }
      var amt = null, dir = null;
      if (map.debit >= 0 || map.credit >= 0) {
        var d = map.debit >= 0 ? money(r[map.debit]) : null, c = map.credit >= 0 ? money(r[map.credit]) : null;
        if (d && d.v > 0) { amt = d.v; dir = 'debit'; } else if (c && c.v > 0) { amt = c.v; dir = 'credit'; }
      }
      if (amt === null && map.amount >= 0) {
        var a = money(r[map.amount]);
        if (a && a.v > 0) {
          amt = a.v;
          var ty = map.type >= 0 ? norm(r[map.type]) : '';
          if (/^(dr|d|debit|withdrawal)/.test(ty)) { dir = 'debit'; } else if (/^(cr|c|credit|deposit)/.test(ty)) { dir = 'credit'; }
          else if (a.dr !== null) { dir = a.dr ? 'debit' : 'credit'; }
          else { dir = CREDIT_WORDS.test(desc) ? 'credit' : 'debit'; }
        }
      }
      if (amt === null) { skipped++; continue; }
      var bal = map.balance >= 0 ? money(r[map.balance]) : null;
      last = { date: date, desc: desc || '(no description)', amount: paise(amt), dir: dir, balance: bal ? paise(bal.dr ? -bal.v : bal.v) : null };
      out.push(last);
    }
    if (skipped) { warnings.push(skipped + ' dated rows had no amount and were skipped.'); }
    return { txns: out, warnings: warnings };
  }

  /* PDF / plain-text statements: one transaction per line that starts with a date; the last amount is
     usually the running balance, and the change in balance tells debit from credit. */
  var MONEY_RE = /(?:₹|INR|Rs\.?)?\s?\(?-?\d{1,3}(?:,\d{2,3})*(?:\.\d{1,2})\)?(?:\s?(?:Cr|Dr|CR|DR)\b)?|(?:₹|INR|Rs\.?)?\s?-?\d+\.\d{2}(?:\s?(?:Cr|Dr|CR|DR)\b)?/g;
  function fromLines(lines) {
    var out = [], prevBal = null, last = null, i, warnings = [];
    for (i = 0; i < lines.length; i++) {
      var line = String(lines[i] || '').replace(/\s+/g, ' ').trim();
      if (!line) { continue; }
      var date = parseDate(line);
      if (/opening balance|b\/f|brought forward/i.test(line)) {
        var ob = line.match(MONEY_RE); if (ob) { var obm = money(ob[ob.length - 1]); if (obm) { prevBal = paise(obm.dr ? -obm.v : obm.v); } } continue;
      }
      if (!date) {
        if (last && !line.match(MONEY_RE) && line.length < 90 && !/page \d|statement|total|closing balance|customer|account no|ifsc/i.test(line)) { last.desc = (last.desc + ' ' + line).slice(0, 160); }
        continue;
      }
      if (/closing balance|total|summary/i.test(line)) { continue; }
      var rest = line.replace(/^\S+(\s+[A-Za-z]{3,4}[a-z]*\s+\d{2,4})?/, '').trim();
      rest = rest.replace(/^(\d{1,2}[-\/.]\d{1,2}[-\/.]\d{2,4}|\d{1,2}[-\s][A-Za-z]{3}[-\s]\d{2,4})\s+/, '');
      var toks = rest.match(MONEY_RE) || [];
      toks = toks.filter(function (t) { return /[.,]/.test(t) || /cr|dr|₹|rs|inr/i.test(t); });
      if (!toks.length) { continue; }
      var first = rest.indexOf(toks[0].trim()), desc = (first > 0 ? rest.slice(0, first) : rest).replace(/\s+\S*\d{6,}\S*\s*$/, '').trim();
      var bal = toks.length >= 2 ? money(toks[toks.length - 1]) : null, amtTok = money(toks.length >= 2 ? toks[toks.length - 2] : toks[0]);
      if (!amtTok || !amtTok.v) { continue; }
      var balP = bal ? paise(bal.dr ? -bal.v : bal.v) : null, amt = paise(amtTok.v), dir = null;
      if (balP !== null && prevBal !== null) {
        var delta = balP - prevBal;
        if (Math.abs(Math.abs(delta) - amt) <= 100) { dir = delta < 0 ? 'debit' : 'credit'; }
      }
      if (!dir && amtTok.dr !== null) { dir = amtTok.dr ? 'debit' : 'credit'; }
      if (!dir) { dir = CREDIT_WORDS.test(desc) ? 'credit' : 'debit'; }
      last = { date: date, desc: desc || '(no description)', amount: amt, dir: dir, balance: balP };
      out.push(last);
      if (balP !== null) { prevBal = balP; }
    }
    if (!out.length) { warnings.push('No transaction lines found. Scanned (image) PDFs can’t be read; try the CSV/Excel-to-CSV export.'); }
    return { txns: out, warnings: warnings };
  }
  function fromText(text) {
    var r = fromRows(splitCSV(text));
    if (r.txns.length) { return r; }
    var l = fromLines(String(text || '').split(/\r?\n/));
    if (!l.txns.length) { l.warnings = r.warnings.concat(l.warnings); }
    return l;
  }

  /* ---------- merchant + category ---------- */
  var NOISE = /^(UPI|DR|CR|P2M|P2A|P2P|IMPS|NEFT|RTGS|MMT|POS|ECOM|ACH|NACH|BIL|ONL|INB|PCI|VPS|IPS|VIN|TPT|CMS|MB|IB|SI|CHQ|CLG|TRF|TO|BY|FROM|REF|PAY|PAYMENT|TXN|TRANSFER|NA|OTHERS|SENT|USING|VIA|BHIM|YESB|HDFC|ICIC|SBIN|UTIB|KKBK|PUNB|BARB|IDFB|INDB|AXIS|ICICI|SBI|BANK|LTD|PVT|LIMITED|INDIA|PRIVATE|THE|AND|ON|AT|OF|FOR|IN)$/;
  var STOP = /^(PAY|PAYMENT|INDIA|LTD|PVT|LIMITED|PRIVATE|ENTERTAINMENT|BROKING|INTERNET|SERVICES|SERVICE|TECHNOLOGIES|TECHNOLOGY|RETAIL|ONLINE|COM|PAYU|PAYTM|RAZORPAY|CASHFREE|BILLDESK|ORDER|UPI)$/;
  function merchant(desc) {
    var d = String(desc || '').toUpperCase().replace(/[A-Z0-9._]+@[A-Z]+/g, ' ').replace(/[^A-Z0-9&\/\-\s.*]/g, ' ');
    var segs = d.split(/[\/\-*]+/), i, j, out = [];
    for (i = 0; i < segs.length && !out.length; i++) {
      var words = segs[i].split(/[\s.]+/);
      for (j = 0; j < words.length; j++) {
        var p = words[j];
        if (!p) { continue; }
        if (p.length < 3 || /\d{3,}/.test(p) || /^\d+$/.test(p) || NOISE.test(p)) { if (out.length) { break; } continue; }
        if (out.length && STOP.test(p)) { break; }
        out.push(p); if (out.length >= 2) { break; }
      }
    }
    if (!out.length) { return 'Unknown'; }
    return out.join(' ').toLowerCase().replace(/\b[a-z]/g, function (c) { return c.toUpperCase(); }).slice(0, 26);
  }
  function mkey(desc) { return merchant(desc).toUpperCase().replace(/\s+/g, ''); }

  // [category, kind, pattern]. kind: spend | invest | emi | card | transfer | cash
  var RULES = [
    ['Other', 'card', /^cc[ 0-9]|si-tad|credit ?card|cc ?payment|card ?bill|cred club|\bcred\b|billdesk.*card|autopay.*card|ccpay/i],
    ['Other', 'emi', /\bemi\b|loan|bajaj fin|ach d|nach.*(fin|loan|cap)|home ?first|hdfc ?ltd|lic ?hfl/i],
    ['Investments', 'invest', /zerodha|groww|upstox|kuvera|indmoney|paytm money|coin by|mutual ?fund|\bsip\b|\bmf\b|\bnps\b|\bppf\b|\bbse\b|nse clearing|smallcase|etmoney|angel ?one|iccl|clearing corp/i],
    ['Insurance', 'spend', /insurance|\blic\b|policybazaar|hdfc ?life|icici ?pru|max ?life|star ?health|acko|digit insur|niva bupa|care health|tata aia|sbi ?life/i],
    ['Housing', 'spend', /\brent\b|nobroker|nestaway|maintenance|society|apartment|housing\.com|mygate|nobrokerhood/i],
    ['Utilities', 'spend', /electricity|bescom|msedcl|tneb|tata ?power|adani ?elec|bses|airtel|\bjio\b|vodafone|\bvi\b ?(prepaid|postpaid)|broadband|act ?fibernet|hathway|tata ?play|dth|\bgas\b|indane|bharat ?gas|hp ?gas|water ?bill|bwssb|recharge|bbps|piped/i],
    ['Food', 'spend', /swiggy|zomato|blinkit|zepto|instamart|bigbasket|big basket|dmart|d mart|grofers|jiomart|more retail|reliance ?fresh|nature.?s ?basket|restaurant|\bcafe\b|coffee|starbucks|chaayos|domino|pizza|mcdonald|\bkfc\b|burger|bakery|sweets|dunzo|licious|freshtohome|country ?delight|milk|kirana|grocer/i],
    ['Transport', 'spend', /\buber\b|\bola\b|rapido|namma ?yatri|metro|bmtc|best bus|fuel|petrol|diesel|\bhpcl\b|\biocl\b|\bbpcl\b|indian ?oil|shell|fastag|parking|\bnhai\b|blusmart|yulu/i],
    ['Travel', 'spend', /irctc|makemytrip|\bmmt\b|goibibo|cleartrip|yatra|indigo|air ?india|vistara|akasa|spicejet|\boyo\b|airbnb|booking\.com|agoda|redbus|abhibus|ixigo|hotel|resort/i],
    ['Shopping', 'spend', /amazon|flipkart|myntra|ajio|nykaa|meesho|tata ?cliq|croma|reliance ?digital|vijay ?sales|decathlon|ikea|lifestyle|westside|zudio|pantaloons|\bh&m\b|uniqlo|lenskart|firstcry|snapdeal|shoppers ?stop|apple ?store/i],
    ['Health', 'spend', /apollo|pharmeasy|\b1mg\b|tata ?1mg|netmeds|medplus|pharmacy|chemist|hospital|clinic|diagnostic|practo|cult\.?fit|cultfit|healthify|dental|lab\b|thyrocare|lal ?path/i],
    ['Education', 'spend', /udemy|coursera|byju|unacademy|upgrad|simplilearn|school|college|universit|tuition|fees|vedantu|great ?learning|iim|exam/i],
    ['Entertainment', 'spend', /netflix|hotstar|disney|spotify|prime ?video|amazon ?prime|youtube|sonyliv|zee5|jiocinema|bookmyshow|\bpvr\b|inox|gaana|wynk|apple\.com\/bill|steam|playstation|xbox|district/i],
    ['Other', 'cash', /\batm\b|cash ?wd|cash ?withdrawal|nwd|\bawb\b/i],
    ['Other', 'transfer', /self|own ?account|sweep|fd ?booking|fixed ?deposit|\brd\b inst|to ?savings/i]
  ];
  function categorize(desc, learned) {
    var k = mkey(desc), i;
    if (learned && learned[k]) { return { category: learned[k], kind: 'spend', learned: true }; }
    for (i = 0; i < RULES.length; i++) { if (RULES[i][2].test(desc)) { return { category: RULES[i][0], kind: RULES[i][1], learned: false }; } }
    if (/\bupi\b|\bp2a\b/i.test(desc) && !/\bp2m\b/i.test(desc)) { return { category: 'Other', kind: 'spend', learned: false, person: true }; }
    return { category: 'Other', kind: 'spend', learned: false };
  }
  function importKey(t) { return t.date + '|' + t.amount + '|' + String(t.desc).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 40); }

  /* Months the statement fully covers (first/last month only when nearly complete). */
  function coveredMonths(txns) {
    if (!txns.length) { return []; }
    var ds = txns.map(function (t) { return t.date; }).sort(), a = ds[0], b = ds[ds.length - 1], out = [];
    var y = +a.slice(0, 4), m = +a.slice(5, 7), ey = +b.slice(0, 4), em = +b.slice(5, 7);
    while (y < ey || (y === ey && m <= em)) {
      var mk = y + '-' + pad(m), dim = new Date(y, m, 0).getDate(), ok = true;
      if (mk === a.slice(0, 7) && +a.slice(8) > 3) { ok = false; }
      if (mk === b.slice(0, 7) && +b.slice(8) < dim - 2) { ok = false; }
      if (ok) { out.push(mk); }
      m++; if (m > 12) { m = 1; y++; }
    }
    return out;
  }

  /* Group debits by merchant, flag recurring payments, find salary credits. */
  function analyse(txns, learned, existingKeys) {
    var groups = {}, order = [], dup = 0, i, t, credits = [], debitTotal = 0, creditTotal = 0;
    existingKeys = existingKeys || {};
    for (i = 0; i < txns.length; i++) {
      t = txns[i];
      if (t.dir === 'credit') { creditTotal += t.amount; credits.push(t); continue; }
      debitTotal += t.amount;
      t.key = importKey(t);
      if (existingKeys[t.key]) { t.dup = true; dup++; continue; }
      var c = categorize(t.desc, learned), k = mkey(t.desc);
      if (!groups[k]) { groups[k] = { key: k, name: c.kind === 'cash' ? 'ATM cash' : c.kind === 'card' ? 'Credit card bill' : merchant(t.desc), category: c.category, kind: c.kind, learned: c.learned, person: !!c.person, txns: [], total: 0, months: {} }; order.push(k); }
      var g = groups[k]; g.txns.push(t); g.total += t.amount; g.months[t.date.slice(0, 7)] = (g.months[t.date.slice(0, 7)] || 0) + t.amount;
    }
    var list = order.map(function (k) {
      var g = groups[k], ms = Object.keys(g.months), vals = ms.map(function (m) { return g.months[m]; });
      var mean = vals.reduce(function (s, v) { return s + v; }, 0) / (vals.length || 1);
      var sd = Math.sqrt(vals.reduce(function (s, v) { return s + (v - mean) * (v - mean); }, 0) / (vals.length || 1));
      g.recurring = ms.length >= 2 && g.txns.length <= ms.length * 2 && sd <= mean * 0.15;
      g.monthly = Math.round(mean);
      g.include = g.kind === 'spend' || g.kind === 'invest' || g.kind === 'cash';
      return g;
    }).sort(function (a, b) { return b.total - a.total; });
    var salary = credits.filter(function (c) { return /salary|sal\b|payroll/i.test(c.desc); });
    return { groups: list, dup: dup, debitTotal: debitTotal, creditTotal: creditTotal, salary: salary, covered: coveredMonths(txns),
      from: txns.length ? txns.map(function (x) { return x.date; }).sort()[0] : null, to: txns.length ? txns.map(function (x) { return x.date; }).sort().pop() : null, count: txns.length };
  }

  return { parseDate: parseDate, money: money, splitCSV: splitCSV, fromRows: fromRows, fromLines: fromLines, fromText: fromText,
    merchant: merchant, mkey: mkey, categorize: categorize, importKey: importKey, coveredMonths: coveredMonths, analyse: analyse };
})();
if (typeof module !== 'undefined') { module.exports = FPStatement; }
