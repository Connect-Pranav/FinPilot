/* FinPilot — CIBIL PDF import (on-device) and Credit Health page. ES5. */
var pdfLib = null;
function loadPdfJs(cb) {
  if (pdfLib) { cb(pdfLib); return; }
  var s = document.createElement('script');
  s.src = 'vendor/pdfjs/pdf.min.js';
  s.onload = function () { pdfLib = window.pdfjsLib; pdfLib.GlobalWorkerOptions.workerSrc = 'vendor/pdfjs/pdf.worker.min.js'; cb(pdfLib); };
  s.onerror = function () { toast('Couldn’t load the PDF reader — check your connection once, then it works offline.'); };
  document.head.appendChild(s);
}
var pendingPdf = null;
function importCibilPdf(file, password) {
  toast('Reading your credit report on this device…');
  var reader = new FileReader();
  reader.onload = function () {
    pendingPdf = { data: new Uint8Array(reader.result), name: file.name, file: file };
    loadPdfJs(function (lib) { readPdf(lib, pendingPdf.data.slice(0), password); });
  };
  reader.readAsArrayBuffer(file);
}
function readPdf(lib, data, password) {
  var task = lib.getDocument({ data: data, password: password || undefined, isEvalSupported: false });
  task.promise.then(function (doc) {
    var texts = [], n = doc.numPages, done = 0, i;
    function page(k) {
      return doc.getPage(k).then(function (pg) { return pg.getTextContent(); }).then(function (tc) { texts[k - 1] = FPCibil.linesFromItems(tc.items); done++; if (done === n) { finish(); } });
    }
    for (i = 1; i <= n; i++) { page(i); }
    function finish() {
      var rep = FPCibil.parse(texts.join('\n'));
      if (!rep.ok) { openSheet('<h2>Couldn’t read this PDF</h2><div class="lbl">' + esc(rep.warnings.join(' ')) + '</div><div class="note">Download the full report from cibil.com (Dashboard → Download report) and upload it here. Scanned images can’t be read.</div><button class="btn block" style="margin-top:12px" data-act="close">OK</button>'); return; }
      reviewCibil(rep);
    }
  }, function (err) {
    if (err && err.name === 'PasswordException') {
      openSheet('<h2>Password-protected report</h2><div class="lbl" style="margin-bottom:10px">' + (password ? 'That password didn’t work. ' : '') + 'CIBIL reports are usually locked with your date of birth (e.g. DDMMYYYY) — check the email you got with it.</div><form data-form="pdfpw">' + fld('PDF password', 'pw', '', 'password', ' autofocus autocomplete="off"') + '<div class="acts"><button type="button" class="btn sec" data-act="close">Cancel</button><button class="btn">Unlock</button></div></form><div class="note">The password is used once to open the file on this device and is not saved.</div>');
    } else { toast('Couldn’t open this PDF.'); }
  });
}
var reviewRep = null;
function reviewCibil(rep) {
  reviewRep = rep;
  var act = rep.accounts.filter(function (a) { return a.active; }), cards = act.filter(function (a) { return a.kind === 'creditCard'; }), loans = act.filter(function (a) { return a.kind !== 'creditCard'; });
  var outC = 0, lim = 0, outL = 0, i;
  for (i = 0; i < cards.length; i++) { outC += cards[i].outstanding; lim += cards[i].limit || 0; }
  for (i = 0; i < loans.length; i++) { outL += loans[i].outstanding; }
  var neg = rep.accounts.filter(function (a) { return a.negative; });
  var h = '<h2>CIBIL report found</h2><div class="row sb card c-sky" style="padding:12px"><div><div class="lbl">Score</div><div class="big">' + (rep.score || '—') + ' <span class="lbl">' + esc(rep.band || '') + '</span></div></div><div style="text-align:right"><div class="lbl">Report date</div><div class="mid">' + (rep.reportDate ? fdate(rep.reportDate) : '—') + '</div></div></div>' +
    kv('Active credit cards', cards.length + ' · ' + fmt(outC * 100) + ' of ' + fmt(lim * 100)) +
    kv('Active loans', loans.length + ' · ' + fmt(outL * 100) + ' outstanding') +
    kv('Closed accounts', String(rep.accounts.length - act.length)) +
    kv('Enquiries on record', String(rep.enquiries.length)) +
    (neg.length ? kv('<span class="warn">Needs attention</span>', neg.map(function (a) { return esc(a.lender + ' ··' + a.last4 + ' — ' + a.status); }).join('<br>')) : '') +
    '<div class="note" style="margin-top:10px">Import adds or updates your active cards and loans in Debt & EMIs (matched by last 4 digits), sets your credit score, and builds a Credit Health plan. Rates you entered yourself are kept if the report has none. Payment-history colours in the PDF are images and can’t be read.</div>' +
    '<div class="acts"><button class="btn sec" data-act="close">Cancel</button><button class="btn" data-act="cibil-apply">Import</button></div><div class="note">Read on this device — the PDF was not uploaded anywhere.</div>';
  openSheet(h);
}
function applyCibil(rep) {
  var i, j, added = 0, updated = 0, closedNow = 0;
  for (i = 0; i < rep.accounts.length; i++) {
    var a = rep.accounts[i], match = null;
    for (j = 0; j < S.liabilities.length; j++) {
      var l = S.liabilities[j];
      if (l.last4 && l.last4 === a.last4 && (l.kind === 'creditCard') === (a.kind === 'creditCard')) { match = l; break; }
    }
    if (!a.active) { if (match && match.source && /CIBIL/i.test(match.source)) { match.outstanding = 0; match.emi = null; match.closed = true; closedNow++; } continue; }
    if (a.kind !== 'creditCard' && !a.outstanding && !match) { continue; } // active loan with nothing due: shown on Credit Health only
    var rec = { kind: a.kind === 'other' ? 'other' : a.kind, lender: a.lender, last4: a.last4, outstanding: Math.round(a.outstanding * 100),
      limit: a.limit ? Math.round(a.limit * 100) : null, principal: a.loanAmount ? Math.round(a.loanAmount * 100) : null,
      emi: a.emi ? Math.round(a.emi * 100) : null, tenureMonths: a.tenureMonths, startDate: a.opened, source: 'CIBIL report ' + (rep.reportDate || '') };
    if (a.ratePct) { rec.ratePct = a.ratePct; }
    if (match) { merge(match, rec); match.closed = false; updated++; }
    else { rec.id = uid(); rec.name = titleCase(a.lender) + (a.kind === 'creditCard' ? (/card$/i.test(a.lender) ? ' ··' : ' Card ··') + a.last4 : ' ' + labelOf(LIAB_T, a.kind) + ' ··' + a.last4); S.liabilities.push(rec); added++; }
  }
  // keep only what the Credit Health page needs (no names, no addresses)
  S.credit = { importedAt: Date.now(), score: rep.score, band: rep.band, reportDate: rep.reportDate, enquiries: rep.enquiries,
    accounts: rep.accounts.map(function (a) { return { lender: a.lender, last4: a.last4, type: a.type, kind: a.kind, status: a.status, active: a.active, negative: a.negative, opened: a.opened, closed: a.closed,
      outstanding: a.outstanding, overdue: a.overdue, limit: a.limit, loanAmount: a.loanAmount, emi: a.emi, ratePct: a.ratePct, settlement: a.settlement, writtenOff: a.writtenOff }; }) };
  S.profile.creditScore = rep.score; S.profile.creditAsOf = rep.reportDate;
  save(); closeSheet(); if (S.profile.onboarded) { nav.push = 'credit'; } render();
  toast('Imported: ' + added + ' added, ' + updated + ' updated' + (closedNow ? ', ' + closedNow + ' closed' : ''));
}
function titleCase(s) { return String(s).toLowerCase().replace(/\b[a-z]/g, function (c) { return c.toUpperCase(); }).replace(/\b(Sbi|Rbl|Hdfc|Icici|Idfc|Hsbc|Scb|Amex|Au|Sfb)\b/g, function (w) { return w.toUpperCase(); }).replace(/\bIndusind\b/g, 'IndusInd'); }

/* ---------- Credit Health page ---------- */
var STATUS_COL = { good: '#C8E4D9', warn: '#F3C97A', bad: '#FFB4A8', na: '#868B94' };
function screenCredit() {
  var h = pushHeader('Credit Health'), c = S.credit, i;
  if (!c) {
    return h + emptyState('Upload your CIBIL report', 'Download your free report PDF from cibil.com and upload it. FinPilot reads it on this phone — score, cards, loans, enquiries — and builds a plan to improve your score.', 'import', 'Upload CIBIL PDF') +
      '<input type="file" id="fileIn" accept=".pdf,application/pdf,.json,application/json" style="display:none">';
  }
  var an = FPCibil.analyse(c, today()), age = c.reportDate ? C.monthsBetween(C.parseISO(c.reportDate), today()) : null;
  var pct = c.score ? Math.max(0, Math.min(100, (c.score - 300) / 6)) : null;
  h += '<div class="card c-sky"><div class="row sb"><div><div class="lbl">CIBIL score</div><div class="hero">' + (c.score || '—') + '</div><div class="pos" style="font-weight:600">' + esc(c.band || '') + '</div><div class="cap">Report ' + (c.reportDate ? fdate(c.reportDate) : '—') + (age !== null && age >= 3 ? ' · <span class="warn">' + age + ' months old</span>' : '') + '</div></div>' +
    '<div style="width:120px">' + bar(pct, 'linear-gradient(90deg,#FFB4A8,#F3C97A,#C8E4D9)') + '<div class="row sb cap" style="margin-top:4px"><span>300</span><span>900</span></div></div></div>' +
    '<div class="note">Bureau score from the report you uploaded — FinPilot doesn’t fetch live scores. 750+ usually gets the best loan and card offers.</div></div>';
  h += '<div class="sec-t"><span>What’s driving your score</span></div><div class="card">';
  for (i = 0; i < an.factors.length; i++) {
    var f = an.factors[i];
    h += '<div style="padding:8px 0;' + (i ? 'border-top:1px solid rgba(52,57,65,.6)' : '') + '"><div class="row sb"><span><span class="dot" style="display:inline-block;background:' + STATUS_COL[f.status] + ';margin-right:8px"></span><b>' + f.name + '</b></span><span class="cap">' + f.impact + ' impact</span></div><div class="cap" style="margin-top:3px">' + esc(f.detail) + '</div></div>';
  }
  h += '</div><div class="sec-t"><span>Your action plan</span></div>';
  for (i = 0; i < an.actions.length; i++) {
    var a = an.actions[i];
    h += '<div class="card ' + (i === 0 ? 'c-pink' : '') + '"><div class="row" style="align-items:flex-start"><span class="pill" style="background:' + (a.priority <= 2 ? '#EFC8DD' : '#C8DFF1') + '">' + (i + 1) + '</span><div class="grow"><b>' + esc(a.title) + '</b><div class="lbl" style="margin-top:4px">' + esc(a.detail) + '</div><div class="cap" style="margin-top:4px">Impact: ' + esc(a.impact) + '</div></div></div></div>';
  }
  if (an.cards.length) {
    h += '<div class="sec-t"><span>Card utilisation</span><span class="cap">' + pct2(an.util) + ' overall</span></div><div class="card">';
    for (i = 0; i < an.cards.length; i++) {
      var cd = an.cards[i];
      h += '<div style="padding:7px 0"><div class="row sb"><span>' + esc(titleCase(cd.lender)) + ' ··' + cd.last4 + '</span><span class="num">' + fmt(cd.outstanding * 100) + ' / ' + fmt((cd.limit || 0) * 100) + '</span></div><div style="margin-top:5px">' + bar(cd.util, cd.util > 70 ? '#FFB4A8' : cd.util > 30 ? '#F3C97A' : '#C8E4D9') + '</div>' +
        '<div class="cap" style="margin-top:3px">' + pct2(cd.util) + (cd.toThirty ? ' · pay ' + fmt(cd.toThirty * 100) + ' to reach 30%' : ' · healthy') + '</div></div>';
    }
    h += '<div class="note">To bring all cards to 30%: pay ' + fmt((an.toThirty || 0) * 100) + '. Lowest-cost order for your money is highest interest first (see Brain → “pay off my debt”).</div></div>';
  }
  var recent = c.enquiries.filter(function (e) { return C.monthsBetween(C.parseISO(e.date), today()) < 12; });
  h += '<div class="sec-t"><span>Recent enquiries</span><span class="cap">' + recent.length + ' in 12 months</span></div><div class="card">' + (recent.length ? recent.map(function (e) { return '<div class="kv"><span>' + esc(e.lender) + ' · ' + esc(e.purpose) + '</span><span>' + fdateShort(e.date) + '</span></div>'; }).join('') : '<div class="cap">None in the last 12 months.</div>') + '</div>';
  var closed = c.accounts.filter(function (x) { return !x.active; });
  h += '<div class="card"><div class="kv"><span>Accounts on report</span><span>' + c.accounts.length + ' (' + closed.length + ' closed)</span></div><div class="kv"><span>Oldest account</span><span>' + (an.ageYears !== null ? an.ageYears + ' years' : '—') + '</span></div><div class="kv"><span>Overdue now</span><span>' + fmt(an.overdue * 100) + '</span></div></div>';
  h += '<button class="btn sec block" data-act="import">Upload a newer report</button><input type="file" id="fileIn" accept=".pdf,application/pdf,.json,application/json" style="display:none">' +
    '<div class="note">Imported ' + FPFormat.istStamp(c.importedAt) + ' · read on this device, never uploaded. Not financial or legal advice; lenders use their own criteria. Free report: cibil.com (one free full report a year; many banks show it free monthly).</div>';
  return h;
}
function pct2(x) { return x === null || x === undefined ? '—' : Math.round(x) + '%'; }
