/* FinPilot — CIBIL report reader. Runs entirely on the device: text is extracted with pdf.js
   (bundled in /vendor/pdfjs) and parsed here. Nothing is uploaded. ES5. */
var FPCibil = (function () {
  'use strict';

  /* pdf.js text items → layout-like lines (group by baseline y, order by x, keep column gaps) */
  function linesFromItems(items) {
    var rows = [], i, j;
    for (i = 0; i < items.length; i++) {
      var it = items[i];
      if (!it.str || !it.str.replace(/\s/g, '')) { continue; }
      var x = it.transform[4], y = it.transform[5], row = null;
      for (j = 0; j < rows.length; j++) { if (Math.abs(rows[j].y - y) < 2.5) { row = rows[j]; break; } }
      if (!row) { row = { y: y, parts: [] }; rows.push(row); }
      row.parts.push({ x: x, w: it.width || 0, s: it.str });
    }
    rows.sort(function (a, b) { return b.y - a.y; });
    var out = [];
    for (i = 0; i < rows.length; i++) {
      var ps = rows[i].parts.sort(function (a, b) { return a.x - b.x; }), line = '', end = null;
      for (j = 0; j < ps.length; j++) {
        if (end !== null) { line += ps[j].x - end > 6 ? '    ' : (ps[j].x - end > 1 ? ' ' : ''); }
        line += ps[j].s; end = ps[j].x + ps[j].w;
      }
      out.push(line);
    }
    return out.join('\n');
  }

  function num(s) { if (s === undefined || s === null) { return null; } var t = String(s).replace(/[₹,\s]/g, ''); if (t === '-' || t === '') { return null; } var n = parseFloat(t); return isNaN(n) ? null : n; }
  function isoDate(s) { var m = s && s.match(/(\d{2})-(\d{2})-(\d{4})/); return m ? m[3] + '-' + m[2] + '-' + m[1] : null; }
  // value right after a label on the same line: "Label    12,345" / "Label  14%" / "Label  -"
  function field(block, label) {
    var re = new RegExp(label.replace(/ /g, '\\s+') + '\\s+(\\d{2}-\\d{2}-\\d{4}|\\d+\\s+years?(?:\\s+\\d+\\s+months?)?|\\d+\\s+months?|-|₹?[\\d,]+(?:\\.\\d+)?%?)', 'i');
    var m = block.match(re);
    return m ? m[1] : null;
  }
  function tenureMonths(s) {
    if (!s) { return null; }
    var y = s.match(/(\d+)\s*year/), mo = s.match(/(\d+)\s*month/);
    var t = (y ? +y[1] * 12 : 0) + (mo ? +mo[1] : 0);
    return t || null;
  }
  var KIND = { 'credit card': 'creditCard', 'personal loan': 'personalLoan', 'consumer loan': 'personalLoan', 'housing loan': 'homeLoan', 'home loan': 'homeLoan',
    'auto loan': 'vehicleLoan', 'two-wheeler loan': 'vehicleLoan', 'education loan': 'educationLoan', 'gold loan': 'other', 'business loan': 'personalLoan' };

  function parse(text) {
    var r = { ok: false, bureau: null, score: null, band: null, reportDate: null, ecn: null, accounts: [], enquiries: [], warnings: [] };
    if (!/CIBIL|TransUnion|Credit\s+Report/i.test(text)) { r.warnings.push('This doesn’t look like a CIBIL credit report.'); return r; }
    r.bureau = 'CIBIL';
    var m = text.match(/Report\s+Date\s*:\s*(\d{2}-\d{2}-\d{4})/i); if (m) { r.reportDate = isoDate(m[1]); }
    m = text.match(/\(ECN\)\s*:\s*(\d+)/); if (m) { r.ecn = m[1]; }
    m = text.match(/(?:^|\n)\s*([3-8]\d{2}|900)\s*\n\s*(EXCELLENT|VERY GOOD|GOOD|FAIR|AVERAGE|POOR|LOW)\b/i);
    if (m) { r.score = +m[1]; r.band = m[2].toUpperCase(); }
    else { m = text.match(/(?:CIBIL\s+)?Score[^\d\n]{0,20}([3-8]\d{2}|900)\b/i); if (m) { r.score = +m[1]; } }
    // enquiries
    var eStart = text.search(/Enquiry\s+Purpose/i), eEnd = text.search(/Summary:\s*Loan\s+Accounts|Summary:\s*Credit\s+Cards/i);
    var enqSec = eStart >= 0 ? text.slice(eStart, eEnd > eStart ? eEnd : undefined) : '';
    var lines = enqSec.split('\n'), i;
    for (i = 0; i < lines.length; i++) {
      var em = lines[i].match(/^\s*\d{1,3}\s{2,}(.+?)\s{2,}(.+?)\s{2,}(\d{2}-\d{2}-\d{4})\s*$/);
      if (em) { r.enquiries.push({ purpose: em[1].trim(), lender: em[2].trim(), date: isoDate(em[3]) }); }
    }
    // detailed account blocks
    var all = text.split('\n'), starts = [];
    for (i = 0; i < all.length; i++) { if (/Account\s+Number:/i.test(all[i])) { starts.push(i); } }
    for (i = 0; i < starts.length; i++) {
      var head = all[starts[i]], end = i + 1 < starts.length ? starts[i + 1] : all.length;
      var block = all.slice(starts[i], end).join('\n');
      var acct = (head.match(/Account\s+Number:\s*(\S+)/i) || [])[1] || '';
      var type = ((head.match(/Account\s+type:\s+(.+?)\s{2,}Account\s+Status/i) || [])[1] || '').trim();
      var status = ((head.match(/Account\s+Status:\s+(\S+(?:\s\S+)?)\s{2,}/i) || head.match(/Account\s+Status:\s+(\S+)/i) || [])[1] || '').trim();
      // lender is the nearest non-empty line above the account number, minus the trailing status word
      var lender = '', k;
      for (k = starts[i] - 1; k >= Math.max(0, starts[i] - 6); k--) {
        var ln = all[k].replace(/\s+$/, '');
        if (ln.replace(/\s/g, '') && !/Report\s+(Date|Number)|Table\s+of\s+Contents|Report\s+to\s+CIBIL/i.test(ln)) { lender = ln.replace(/\s{2,}(Active|Closed|Settled|Written[- ]?off|Suit Filed|Restructured)\s*$/i, '').trim(); break; }
      }
      var a = {
        lender: lender || 'Unknown lender', last4: acct.replace(/^X+/i, '').slice(-4) || acct, accountNo: acct,
        type: type || (/Credit\s+Limit/i.test(block) ? 'Credit Card' : 'Loan'), status: status || 'Unknown',
        opened: isoDate(field(block, 'Account Opened Date')), closed: isoDate(field(block, 'Account Closed Date')),
        lastUpdate: isoDate(field(block, 'Last Bank Update')),
        outstanding: num(field(block, 'Outstanding Balance')) || 0, overdue: num(field(block, 'Overdue Amount')) || 0,
        limit: num(field(block, 'Credit Limit')), loanAmount: num(field(block, 'Loan Amount')), highest: num(field(block, 'Maximum Utilization')),
        emi: num(field(block, 'EMI Amount')), ratePct: num(field(block, 'Interest Rate')), tenureMonths: tenureMonths(field(block, 'Repayment Tenure')),
        settlement: num(field(block, 'Settlement Amount')), writtenOff: num(field(block, 'Written-Off Total Amount'))
      };
      a.kind = KIND[a.type.toLowerCase()] || (/card/i.test(a.type) ? 'creditCard' : 'other');
      a.active = /^active/i.test(a.status);
      a.negative = /settled|written|suit|restructur|doubtful|loss|substandard/i.test(a.status) || (a.writtenOff || 0) > 0 || a.overdue > 0;
      r.accounts.push(a);
    }
    if (!r.accounts.length) { r.warnings.push('No account details were found. Upload the full report PDF from CIBIL.'); }
    if (r.score === null) { r.warnings.push('Credit score not found in the PDF.'); }
    r.ok = r.accounts.length > 0;
    return r;
  }

  /* Credit health analysis: deterministic rules on the parsed report. Amounts in rupees. */
  function analyse(rep, today) {
    var cards = [], loans = [], neg = [], oldest = null, i, out = { factors: [], actions: [] };
    for (i = 0; i < rep.accounts.length; i++) {
      var a = rep.accounts[i];
      if (a.opened && (!oldest || a.opened < oldest)) { oldest = a.opened; }
      if (a.negative) { neg.push(a); }
      if (!a.active) { continue; }
      if (a.kind === 'creditCard') { cards.push(a); } else { loans.push(a); }
    }
    var out$ = 0, lim = 0; for (i = 0; i < cards.length; i++) { out$ += cards[i].outstanding; lim += cards[i].limit || 0; }
    var util = lim ? out$ / lim * 100 : null;
    var t = today || new Date(), ms6 = new Date(t.getFullYear(), t.getMonth() - 6, t.getDate()), ms12 = new Date(t.getFullYear() - 1, t.getMonth(), t.getDate());
    var e6 = 0, e12 = 0; for (i = 0; i < rep.enquiries.length; i++) { var d = FPCalc.parseISO(rep.enquiries[i].date); if (d >= ms6) { e6++; } if (d >= ms12) { e12++; } }
    var ageY = oldest ? Math.floor(FPCalc.monthsBetween(FPCalc.parseISO(oldest), t) / 12) : null;
    var overdue = 0; for (i = 0; i < rep.accounts.length; i++) { overdue += rep.accounts[i].active ? rep.accounts[i].overdue : 0; }
    out.cards = cards.map(function (c) { return { lender: c.lender, last4: c.last4, outstanding: c.outstanding, limit: c.limit, util: c.limit ? c.outstanding / c.limit * 100 : null, toThirty: c.limit ? Math.max(c.outstanding - Math.floor(c.limit * 0.3), 0) : null }; })
      .sort(function (a, b) { return (b.util || 0) - (a.util || 0); });
    out.util = util; out.cardOutstanding = out$; out.cardLimit = lim; out.toThirty = lim ? Math.max(out$ - Math.floor(lim * 0.3), 0) : null;
    out.enq6 = e6; out.enq12 = e12; out.ageYears = ageY; out.negative = neg; out.overdue = overdue;
    out.activeLoans = loans; out.zeroBalanceActive = loans.filter(function (l) { return l.outstanding === 0; });
    // factors (impact labels follow how Indian bureaus weigh them: payment history & settlements > utilisation > enquiries > age/mix)
    out.factors.push({ name: 'Payment history', status: overdue > 0 ? 'bad' : (neg.length ? 'bad' : 'good'), impact: 'High',
      detail: overdue > 0 ? 'Overdue now: ₹' + FPFormat.groupIN(String(overdue)) : neg.length ? neg.length + ' account(s) marked ' + neg.map(function (n) { return n.status; }).join(', ') + ' — settled/written-off status stays on the report for up to 7 years' : 'No overdue amounts on active accounts' });
    out.factors.push({ name: 'Credit card utilisation', status: util === null ? 'na' : util <= 30 ? 'good' : util <= 50 ? 'warn' : 'bad', impact: 'High',
      detail: util === null ? 'No active cards' : Math.round(util) + '% of ₹' + FPFormat.groupIN(String(lim)) + ' limits used (aim ≤ 30%)' });
    out.factors.push({ name: 'Recent credit applications', status: e6 <= 2 ? 'good' : e6 <= 4 ? 'warn' : 'bad', impact: 'Medium',
      detail: e6 + ' in the last 6 months · ' + e12 + ' in 12 months (each hard enquiry dents the score; many in a short time signals credit hunger)' });
    out.factors.push({ name: 'Credit age', status: ageY === null ? 'na' : ageY >= 7 ? 'good' : ageY >= 3 ? 'warn' : 'bad', impact: 'Low',
      detail: ageY === null ? '—' : 'Oldest account ' + ageY + ' years' });
    out.factors.push({ name: 'Credit mix', status: cards.length && loans.length ? 'good' : 'warn', impact: 'Low',
      detail: cards.length + ' active cards · ' + loans.length + ' active loans' });
    // actions, most impactful first
    var settled = neg.filter(function (n) { return /settled|written/i.test(n.status) || (n.writtenOff || 0) > 0; });
    for (i = 0; i < settled.length; i++) {
      var s = settled[i];
      out.actions.push({ priority: 1, title: 'Convert the ' + s.lender + ' ··' + s.last4 + ' card from “Settled” to “Closed”',
        detail: 'It shows ' + (s.writtenOff ? '₹' + FPFormat.groupIN(String(s.writtenOff)) + ' written off' : 'a settlement') + (s.settlement ? ' (settled for ₹' + FPFormat.groupIN(String(s.settlement)) + ')' : '') + '. Ask ' + s.lender + ' for the closure amount to clear the remaining dues, pay it, get a No Dues / NOC letter, and request them to update CIBIL to “Closed”. If it isn’t updated in ~45 days, raise a dispute at cibil.com with the NOC.',
        impact: 'High — lenders often reject applications over a settled account' });
    }
    if (overdue > 0) { out.actions.push({ priority: 1, title: 'Clear overdue amounts now', detail: '₹' + FPFormat.groupIN(String(overdue)) + ' is past due. Every month it stays overdue is reported.', impact: 'High' }); }
    if (util !== null && util > 30) {
      var hot = out.cards.filter(function (c) { return c.util !== null && c.util > 70; });
      out.actions.push({ priority: 2, title: 'Bring card utilisation under 30%', detail: 'Pay down ₹' + FPFormat.groupIN(String(out.toThirty)) + ' across cards. Start with the most-used: ' + hot.slice(0, 3).map(function (c) { return c.lender + ' ··' + c.last4 + ' (' + Math.round(c.util) + '%)'; }).join(', ') + '. Pay before the statement date so the lower balance is what gets reported.', impact: 'High — usually the fastest score gain (1–2 billing cycles)' });
    }
    if (e6 > 2) { out.actions.push({ priority: 3, title: 'Pause new card/loan applications for 6 months', detail: e6 + ' enquiries in 6 months. Each new application is a hard enquiry; check eligibility with lenders’ “pre-approved” tools (soft checks) instead.', impact: 'Medium' }); }
    if (out.zeroBalanceActive.length) { out.actions.push({ priority: 4, title: 'Close zero-balance active loans', detail: out.zeroBalanceActive.map(function (l) { return l.lender + ' ··' + l.last4; }).join(', ') + ' still show Active with ₹0 due. Request a closure/NOC so the report is clean.', impact: 'Low' }); }
    if (cards.length >= 6) { out.actions.push({ priority: 5, title: 'Keep old cards open; don’t add more', detail: 'Closing your oldest cards would cut available limit and credit age. Use them lightly and pay in full.', impact: 'Low' }); }
    out.actions.push({ priority: 6, title: 'Pay every bill in full and on time', detail: 'Set autopay for at least the minimum due on every card so nothing is ever reported late.', impact: 'High (protective)' });
    out.actions.sort(function (a, b) { return a.priority - b.priority; });
    return out;
  }

  return { linesFromItems: linesFromItems, parse: parse, analyse: analyse, _num: num };
})();
if (typeof module !== 'undefined') { module.exports = FPCibil; }
