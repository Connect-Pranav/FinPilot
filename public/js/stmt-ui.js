/* FinPilot — bank statement import (review → add as expenses) and passphrase-encrypted backups.
   Loaded before app.js so its click/submit handlers run first for the actions it owns. ES5. */
var stmtState = null, stmtPdf = null;

function stmtPick() {
  var inp = document.createElement('input');
  inp.type = 'file'; inp.accept = '.csv,.txt,.pdf,text/csv,text/plain,application/pdf'; inp.style.display = 'none';
  document.body.appendChild(inp);
  inp.onchange = function () {
    var f = inp.files[0]; document.body.removeChild(inp); if (!f) { return; }
    if (/\.pdf$/i.test(f.name) || f.type === 'application/pdf') {
      var rd = new FileReader();
      rd.onload = function () { stmtPdf = { data: new Uint8Array(rd.result), name: f.name }; stmtReadPdf(null); };
      rd.readAsArrayBuffer(f); toast('Reading your statement on this device…'); return;
    }
    if (/\.(xlsx?|xlsb)$/i.test(f.name)) { stmtFail(['Excel files: open it and use File → Save As → CSV, then import the CSV. Or download the PDF/CSV statement from net banking.']); return; }
    var r = new FileReader();
    r.onload = function () { stmtReview(FPStatement.fromText(r.result), f.name); };
    r.readAsText(f);
  };
  inp.click();
}
function stmtReadPdf(password) {
  loadPdfJs(function (lib) {
    lib.getDocument({ data: stmtPdf.data.slice(0), password: password || undefined, isEvalSupported: false }).promise.then(function (doc) {
      var texts = [], done = 0, n = doc.numPages, i;
      function page(k) { return doc.getPage(k).then(function (pg) { return pg.getTextContent(); }).then(function (tc) { texts[k - 1] = FPCibil.linesFromItems(tc.items); done++; if (done === n) { fin(); } }); }
      function fin() { var lines = []; texts.forEach(function (p) { lines = lines.concat(p); }); stmtReview(FPStatement.fromLines(lines), stmtPdf.name); }
      for (i = 1; i <= n; i++) { page(i); }
    }, function (err) {
      if (err && err.name === 'PasswordException') {
        openSheet('<h2>Password-protected statement</h2><div class="lbl" style="margin-bottom:10px">' + (password ? 'That password didn’t work. ' : '') + 'Banks usually lock e-statements with part of your name and date of birth, or your customer ID. Check the email it came with.</div><form data-form="stmtpw">' + fld('PDF password', 'pw', '', 'password', ' autofocus autocomplete="off"') + '<div class="acts"><button type="button" class="btn sec" data-act="close">Cancel</button><button class="btn">Unlock</button></div></form><div class="note">Used once to open the file on this device. Not saved.</div>');
      } else { toast('Couldn’t open this PDF.'); }
    });
  });
}
function stmtFail(w) {
  openSheet('<h2>Couldn’t read this statement</h2><div class="lbl">' + esc(w.join(' ')) + '</div><div class="note">Works with CSV and PDF statements from net banking (HDFC, ICICI, SBI, Axis, Kotak and most others). Scanned images can’t be read.</div><button class="btn block" style="margin-top:12px" data-act="close">OK</button>');
}
function stmtExistingKeys() { var o = {}, i; for (i = 0; i < S.expenses.length; i++) { if (S.expenses[i].importKey) { o[S.expenses[i].importKey] = 1; } } return o; }
var KIND_NOTE = { card: 'Card bill payment, excluded so card spends aren’t counted twice', emi: 'Loan EMI, already tracked under Debt & EMIs', transfer: 'Transfer to your own account or deposit', cash: 'Cash withdrawal', invest: 'Investment or SIP' };
function stmtReview(res, fname) {
  if (!res.txns.length) { stmtFail(res.warnings); return; }
  var a = FPStatement.analyse(res.txns, S.settings.catRules || {}, stmtExistingKeys());
  stmtState = { a: a, name: fname };
  var catOpts = EXP_CATS, i, g, rows = '', shown = Math.min(a.groups.length, 60), incTotal = 0;
  for (i = 0; i < a.groups.length; i++) { if (a.groups[i].include) { incTotal += a.groups[i].total; } }
  for (i = 0; i < shown; i++) {
    g = a.groups[i];
    var note = KIND_NOTE[g.kind] || (g.person ? 'Paid to a person: pick what it was for' : (g.learned ? 'Category remembered from last time' : ''));
    rows += '<div class="li sg"><label class="chk"><input type="checkbox" name="inc_' + i + '"' + (g.include ? ' checked' : '') + ' aria-label="Include ' + esc(g.name) + '"></label>' +
      '<div style="min-width:0"><div class="t trunc">' + esc(g.name) + (g.recurring ? ' <span class="cap">· recurring ~' + fmt(g.monthly) + '/mo</span>' : '') + '</div><div class="s">' + g.txns.length + ' txn' + (g.txns.length === 1 ? '' : 's') + (note ? ' · ' + esc(note) : '') + '</div></div>' +
      '<div class="num">' + fmt(g.total) + '</div>' +
      '<select name="cat_' + i + '" aria-label="Category for ' + esc(g.name) + '">' + catOpts.map(function (c) { return '<option' + (c === g.category ? ' selected' : '') + '>' + c + '</option>'; }).join('') + '</select></div>';
  }
  var est = S.expenses.filter(function (e) { return e.recurring === 'monthly' && e.source !== 'statement'; }).length;
  var sal = a.salary.length ? a.salary[a.salary.length - 1] : null;
  var h = '<h2>Review statement</h2><div class="card c-sky"><div class="row sb"><div><div class="lbl">' + esc(fname || 'Statement') + '</div><div class="mid">' + a.count + ' transactions</div><div class="cap">' + fdate(a.from) + ' to ' + fdate(a.to) + '</div></div><div style="text-align:right"><div class="lbl">Money out</div><div class="mid">' + fmt(a.debitTotal) + '</div><div class="cap">In ' + fmt(a.creditTotal) + '</div></div></div></div>' +
    (a.dup ? '<div class="note">' + a.dup + ' transaction' + (a.dup === 1 ? ' was' : 's were') + ' already imported earlier and will be skipped.</div>' : '') +
    (sal ? '<div class="note">Salary credit found: ' + fmt(sal.amount) + ' on ' + fdate(sal.date) + '. Update income from Settings → Update my numbers if it changed.</div>' : '') +
    '<form data-form="stmt"><div class="sec-t"><span>Merchants</span><span class="cap">untick what isn’t spending</span></div><div class="list">' + rows + '</div>' +
    (a.groups.length > shown ? '<div class="note">' + (a.groups.length - shown) + ' smaller merchants are included with their suggested categories.</div>' : '') +
    (est && a.covered.length ? chk('Use these actuals instead of my monthly estimates for ' + a.covered.map(function (m) { return monthLabel(C.parseISO(m + '-01')); }).join(', '), 'replaceEst', true) : '') +
    chk('Remember my category choices for next time', 'remember', true) +
    '<div class="acts"><button type="button" class="btn sec" data-act="close">Cancel</button><button class="btn">Add expenses</button></div></form>' +
    '<div class="note">Read on this device. Card bills, EMIs and transfers are unticked so nothing is counted twice. Selected spending total: ' + fmt(incTotal) + '.</div>';
  openSheet(h);
}
function stmtApply(form) {
  var a = stmtState.a, el = form.elements, learned = S.settings.catRules || {}, touched = {}, added = 0, i, j;
  var remember = el.remember && el.remember.checked;
  for (i = 0; i < a.groups.length; i++) {
    var g = a.groups[i], ci = el['cat_' + i], ii = el['inc_' + i];
    var cat = ci ? ci.value : g.category, inc = ii ? ii.checked : g.include;
    if (remember && ci && (cat !== g.category || g.person)) { learned[g.key] = cat; }
    if (!inc) { continue; }
    for (j = 0; j < g.txns.length; j++) {
      var t = g.txns[j];
      S.expenses.push({ id: uid(), amount: t.amount, category: cat, date: t.date, recurring: 'none', subscription: false, note: g.name, source: 'statement', importKey: t.key });
      added++;
    }
    touched[cat] = 1;
  }
  if (el.replaceEst && el.replaceEst.checked && a.covered.length) {
    for (i = 0; i < S.expenses.length; i++) {
      var e = S.expenses[i];
      if (e.recurring !== 'monthly' || e.source === 'statement' || !touched[e.category]) { continue; }
      e.skip = e.skip || [];
      for (j = 0; j < a.covered.length; j++) { if (e.skip.indexOf(a.covered[j]) < 0) { e.skip.push(a.covered[j]); } }
    }
  }
  S.settings.catRules = learned;
  save(); closeSheet(); stmtState = null;
  nav.tab = 'money'; nav.push = null; nav.seg.money = 'expenses'; render();
  toast(added ? 'Added ' + added + ' expenses. Budgets, reports and the Brain now use them.' : 'Nothing selected');
}

/* ---------- encrypted backup (PBKDF2-SHA256 → AES-GCM, all in the browser) ---------- */
function b64(buf) { var s = '', a = new Uint8Array(buf), i; for (i = 0; i < a.length; i++) { s += String.fromCharCode(a[i]); } return btoa(s); }
function unb64(s) { var b = atob(s), a = new Uint8Array(b.length), i; for (i = 0; i < b.length; i++) { a[i] = b.charCodeAt(i); } return a; }
function encKey(pass, salt, iter) {
  var sub = window.crypto.subtle;
  return sub.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']).then(function (base) {
    return sub.deriveKey({ name: 'PBKDF2', salt: salt, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  });
}
function encExportSheet() {
  if (!(window.crypto && window.crypto.subtle)) { toast('Encryption needs a secure (https) connection.'); return; }
  openSheet('<h2>Encrypted backup</h2><div class="lbl" style="margin-bottom:10px">The file is locked with a passphrase you choose. Without it, nobody (including you) can open the backup.</div><form data-form="encexp">' +
    fld('Passphrase (8+ characters)', 'p1', '', 'password', ' autofocus autocomplete="new-password" minlength="8"') + fld('Repeat passphrase', 'p2', '', 'password', ' autocomplete="new-password"') +
    '<div class="acts"><button type="button" class="btn sec" data-act="close">Cancel</button><button class="btn">Download</button></div></form>');
}
function encExport(pass) {
  var salt = window.crypto.getRandomValues(new Uint8Array(16)), iv = window.crypto.getRandomValues(new Uint8Array(12)), iter = 200000;
  encKey(pass, salt, iter).then(function (key) {
    return window.crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, new TextEncoder().encode(JSON.stringify(S)));
  }).then(function (ct) {
    var out = { format: 'finpilot-enc-v1', kdf: 'PBKDF2-SHA256', iter: iter, s: b64(salt), i: b64(iv), d: b64(ct), at: new Date().toISOString() };
    var blob = new Blob([JSON.stringify(out)], { type: 'application/json' }), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'finpilot-backup-' + C.toISO(today()) + '.locked.json';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    closeSheet(); toast('Encrypted backup downloaded');
  }, function () { toast('Couldn’t encrypt the backup.'); });
}
var encPending = null;
function encImportPrompt(obj) {
  encPending = obj;
  openSheet('<h2>Locked backup</h2><div class="lbl" style="margin-bottom:10px">Enter the passphrase used when this backup was made' + (obj.at ? ' (' + fdate(obj.at.slice(0, 10)) + ')' : '') + '.</div><form data-form="encimp">' + fld('Passphrase', 'p', '', 'password', ' autofocus autocomplete="off"') +
    '<div class="acts"><button type="button" class="btn sec" data-act="close">Cancel</button><button class="btn">Restore</button></div></form><div class="note">Restoring replaces the data on this device.</div>');
}
function encImport(pass) {
  var o = encPending;
  encKey(pass, unb64(o.s), o.iter || 200000).then(function (key) {
    return window.crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(o.i) }, key, unb64(o.d));
  }).then(function (pt) {
    var msg = importData(JSON.parse(new TextDecoder().decode(pt)));
    encPending = null; closeSheet(); render(); toast(msg || 'That backup couldn’t be restored.');
  }, function () { toast('Wrong passphrase, or the file is damaged.'); });
}

document.addEventListener('click', function (e) {
  var el = e.target.closest ? e.target.closest('[data-act]') : null; if (!el) { return; }
  var act = el.getAttribute('data-act');
  if (act === 'stmt-import') { e.stopImmediatePropagation(); closeSheet(); stmtPick(); }
  else if (act === 'enc-export') { e.stopImmediatePropagation(); encExportSheet(); }
}, true);
document.addEventListener('submit', function (e) {
  var f = e.target, name = f.getAttribute && f.getAttribute('data-form');
  if (name !== 'stmt' && name !== 'stmtpw' && name !== 'encexp' && name !== 'encimp') { return; }
  e.preventDefault(); e.stopImmediatePropagation();
  if (name === 'stmt') { stmtApply(f); }
  else if (name === 'stmtpw') { var pw = f.elements.pw.value; closeSheet(); stmtReadPdf(pw); }
  else if (name === 'encexp') {
    var p1 = f.elements.p1.value, p2 = f.elements.p2.value;
    if (p1.length < 8) { toast('Use at least 8 characters'); return; }
    if (p1 !== p2) { toast('Passphrases don’t match'); return; }
    encExport(p1);
  } else if (name === 'encimp') { encImport(f.elements.p.value); }
}, true);
