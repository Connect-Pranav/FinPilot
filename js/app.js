/* FinPilot web — app shell, forms, actions, onboarding, settings. ES5 only. */
var unlocked = !S.settings.pinHash;

function applyTheme() {
  var b = document.body, st = S.settings;
  b.className = (st.texture ? 'texture ' : '') + (st.reduceMotion ? 'reduce ' : '') + (st.density === 'compact' ? 'compact ' : '') + (st.intensity === 'soft' ? 'soft' : st.intensity === 'vivid' ? 'vivid' : '') + (st.displayFormat === 'full' ? ' fullfmt' : '');
}
function render() {
  applyTheme();
  var app = document.getElementById('app'), m = metrics(), body = '', old = document.querySelector('.screen'), key = nav.push || nav.tab;
  if (old) { nav.scroll[old.getAttribute('data-k')] = old.scrollTop; }
  snapshot(m);
  alertCount = alertsList(m).length;
  FPBrain.mode = S.settings.displayFormat;
  if (!unlocked) { app.innerHTML = lockScreen(); return; }
  if (!S.profile.onboarded) { app.innerHTML = onboarding(); bindOnboarding(); return; }
  if (nav.push === 'investments') { body = screenInvest(m); }
  else if (nav.push === 'settings') { body = screenSettings(); }
  else if (nav.push === 'reports') { body = screenReports(); }
  else if (nav.push === 'insights') { body = screenInsights(m); }
  else if (nav.push === 'events') { body = screenEvents(); }
  else if (nav.push === 'credit') { body = screenCredit(); }
  else if (nav.push === 'plan') { body = screenPlan(m); }
  else if (nav.tab === 'home') { body = screenHome(m); }
  else if (nav.tab === 'money') { body = screenMoney(m); }
  else if (nav.tab === 'planner') { body = screenPlanner(m); }
  else if (nav.tab === 'purchases') { body = screenPurchases(m); }
  else if (nav.tab === 'brain') { body = screenBrain(m); }
  var fab = '';
  if (!nav.push) {
    if (nav.tab === 'money') { fab = nav.seg.money === 'income' ? 'add-income' : nav.seg.money === 'assets' ? 'add-asset' : nav.seg.money === 'liabilities' ? 'add-liab' : nav.seg.money === 'budgets' ? '' : 'add-expense'; }
    if (nav.tab === 'purchases' && nav.seg.purchases !== 'history') { fab = 'add-purchase'; }
    if (nav.tab === 'planner') { fab = nav.seg.planner === 'ideas' ? 'add-holiday' : 'add-trip'; }
  } else if (nav.push === 'investments') { fab = nav.seg.inv === 'sip' ? 'add-sip' : nav.seg.inv === 'goals' ? 'add-goal' : nav.seg.inv === 'portfolio' ? 'add-inv' : ''; }
  var sheetEl = sheetOpen;
  app.innerHTML = '<main class="screen' + (nav.push ? ' pushed' : '') + '" data-k="' + key + '">' + body + '</main>' +
    (fab ? '<button class="fab" data-act="' + fab + '" aria-label="Add">' + icon('plus', '#16131c', 26) + '</button>' : '') +
    (nav.tab === 'brain' && !nav.push ? composer() : '') + (nav.push ? '' : tabbar());
  if (sheetEl) { app.appendChild(sheetEl); }
  var sc = document.querySelector('.screen');
  if (sc && nav.scroll[key]) { sc.scrollTop = nav.scroll[key]; }
  if (nav.push === 'investments' && nav.seg.inv === 'tools') { runCalcs(sc); }
  var onSeg = document.querySelector('.screen .seg button.on');
  if (onSeg && onSeg.parentNode.scrollWidth > onSeg.parentNode.clientWidth) { onSeg.parentNode.scrollLeft = onSeg.offsetLeft - 40; }
  if (fab && sc) { sc.style.paddingBottom = '96px'; }
  revealAmounts(sc); if (sheetOpen) { revealAmounts(sheetOpen); }
  notifyImportant(m);
  if (!storageOK) { toast('Storage unavailable — changes last until you close the app.'); storageOK = true; }
}
function tabbar() {
  var t = [['home', 'Home', 'home'], ['money', 'Money', 'money'], ['brain', 'Brain', 'spark'], ['purchases', 'Purchases', 'bag'], ['planner', 'Planner', 'cal']], h = '<nav class="tabbar" aria-label="Main">', i;
  for (i = 0; i < t.length; i++) { h += '<button class="' + (nav.tab === t[i][0] ? 'on' : '') + '" data-act="tab" data-v="' + t[i][0] + '" aria-current="' + (nav.tab === t[i][0] ? 'page' : 'false') + '">' + icon(t[i][2]) + '<span>' + t[i][1] + '</span></button>'; }
  return h + '</nav>';
}

/* ---------- forms ---------- */
// One sheet to refresh everything that changes month to month. focus: 'income' | 'assets' | 'debt' | null
function updateForm(focus) {
  var h = '', i, x, sec = function (t, k) { return '<div class="sec-t" id="u-' + k + '" style="margin-top:14px"><span>' + t + '</span></div>'; };
  h += '<div class="lbl" style="margin-bottom:6px">Change what\u2019s different and tap Save — the plan, health score and Brain update instantly. Type 1.5L · 5K · 5H · 2CR.</div>';
  h += sec('Income (per month)', 'income');
  if (!S.income.length) { h += fld('Take-home salary (₹)', 'newinc', '', 'number'); }
  for (i = 0; i < S.income.length; i++) { x = S.income[i]; h += fld(esc(x.name || x.source) + ' · ' + x.frequency + ' (₹)', 'i_' + x.id, rupees(x.amount), 'number'); }
  h += sec('Bank & savings', 'assets');
  if (!S.assets.length) { h += fld('Savings account balance (₹)', 'newbank', '', 'number'); }
  for (i = 0; i < S.assets.length; i++) { x = S.assets[i]; h += fld(esc(x.name) + (x.emergency ? ' · emergency' : '') + ' (₹)', 'a_' + x.id, rupees(x.value), 'number'); }
  var cards = S.liabilities.filter(function (l) { return !l.closed && l.kind === 'creditCard'; }), loans = S.liabilities.filter(function (l) { return !l.closed && l.kind !== 'creditCard'; });
  if (cards.length) {
    h += sec('Credit cards — current balance & interest', 'debt');
    for (i = 0; i < cards.length; i++) { x = cards[i]; h += '<div class="fld2">' + fld(esc(x.name) + ' (₹)', 'c_' + x.id, rupees(x.outstanding), 'number') + fld('% a year' + (x.ratePct ? '' : ' (unknown → 42%)'), 'r_' + x.id, x.ratePct || '', 'number', ' step="0.1" placeholder="e.g. 42"') + '</div>'; }
  }
  if (loans.length) {
    h += sec('Loans — outstanding & EMI', cards.length ? 'loans' : 'debt');
    for (i = 0; i < loans.length; i++) { x = loans[i]; h += '<div class="fld2">' + fld(esc(x.name) + ' (₹)', 'c_' + x.id, rupees(x.outstanding), 'number') + fld('EMI (₹)', 'e_' + x.id, rupees(x.emi), 'number') + '</div>'; }
  }
  var rec = S.expenses.filter(function (e) { return e.recurring === 'monthly'; });
  if (rec.length) {
    h += sec('Monthly bills & living costs', 'exp');
    for (i = 0; i < rec.length; i++) { x = rec[i]; h += fld(esc(x.note || x.category) + ' (₹)', 'x_' + x.id, rupees(x.amount), 'number'); }
  }
  h += '<div class="note">To add or delete items, use Money → Income / Spend / Debt & EMIs / Assets (tap any row to edit, ✎).</div>';
  openSheet(sheetForm('Update my numbers', 'update', h, null, null), function (el) {
    if (focus) { var t = el.querySelector('#u-' + focus); if (t) { setTimeout(function () { t.scrollIntoView({ block: 'start' }); var inp = t.nextElementSibling && t.nextElementSibling.querySelector('input'); if (inp) { inp.focus(); } }, 60); } }
  });
}

function sheetForm(title, formName, inner, id, delAct) {
  return '<h2>' + esc(title) + '</h2><form data-form="' + formName + '"' + (id ? ' data-id="' + id + '"' : '') + '>' + inner +
    '<div class="acts">' + (delAct ? '<button type="button" class="btn danger" data-act="' + delAct + '" data-id="' + id + '">Delete</button>' : '<button type="button" class="btn sec" data-act="close">Cancel</button>') + '<button class="btn" type="submit">Save</button></div></form>';
}
function incomeForm(e) {
  e = e || { source: 'Salary', frequency: 'monthly', date: C.toISO(today()) };
  openSheet(sheetForm(e.id ? 'Edit income' : 'Add income', 'income',
    fld('Name', 'name', e.name || '', 'text', ' placeholder="e.g. magicpin salary"') + '<div class="fld2">' + fld('Amount (₹)', 'amount', rupees(e.amount), 'number', ' required autofocus') + sel('Source', 'source', INC_SRC, e.source) + '</div>' +
    '<div class="fld2">' + sel('Frequency', 'frequency', [['monthly', 'Monthly'], ['quarterly', 'Quarterly'], ['yearly', 'Yearly'], ['weekly', 'Weekly'], ['once', 'One-time']], e.frequency) + fld('Date / start', 'date', e.date, 'date') + '</div>' +
    fld('Notes', 'notes', e.notes || ''), e.id, e.id ? 'del-income' : null));
}
function expenseForm(e) {
  e = e || { category: 'Food', date: C.toISO(today()), recurring: 'none' };
  openSheet(sheetForm(e.id ? 'Edit expense' : 'Add expense', 'expense',
    '<div class="fld2">' + fld('Amount (₹)', 'amount', rupees(e.amount), 'number', ' required autofocus') + sel('Category', 'category', EXP_CATS, e.category) + '</div>' +
    '<div class="fld2">' + fld('Date', 'date', e.date, 'date', ' required') + sel('Repeats', 'recurring', [['none', 'No'], ['monthly', 'Monthly']], e.recurring) + '</div>' +
    fld('Note', 'note', e.note || '', 'text', ' placeholder="e.g. Rent, groceries"') + chk('Subscription (e.g. Netflix, gym) — counted as a recurring subscription', 'subscription', e.subscription) + '<div class="note">Monthly items count as fixed bills and appear in Upcoming on the same day each month.</div>', e.id, e.id ? 'del-expense' : null));
}
function assetForm(a) {
  a = a || { type: 'Bank' };
  openSheet(sheetForm(a.id ? 'Edit asset' : 'Add asset', 'asset',
    fld('Name', 'name', a.name || '', 'text', ' required placeholder="e.g. HDFC savings"') + '<div class="fld2">' + sel('Type', 'type', ASSET_T, a.type) + fld('Value (₹)', 'value', rupees(a.value), 'number', ' required') + '</div>' +
    chk('This is (part of) my emergency fund', 'emergency', a.emergency), a.id, a.id ? 'del-asset' : null));
}
function liabForm(l) {
  l = l || { kind: 'creditCard' };
  openSheet(sheetForm(l.id ? 'Edit liability' : 'Add liability', 'liab',
    fld('Name', 'name', l.name || '', 'text', ' required') + '<div class="fld2">' + sel('Type', 'kind', LIAB_T, l.kind) + fld('Outstanding (₹)', 'outstanding', rupees(l.outstanding), 'number', ' required') + '</div>' +
    '<div class="fld2">' + fld('Interest % / yr', 'ratePct', l.ratePct || '', 'number') + fld('EMI / month (₹)', 'emi', rupees(l.emi), 'number') + '</div>' +
    '<div class="fld2">' + fld('Card limit (₹)', 'limit', rupees(l.limit), 'number') + fld('Original loan (₹)', 'principal', rupees(l.principal), 'number') + '</div>' +
    '<div class="fld2">' + fld('Tenure (months)', 'tenureMonths', l.tenureMonths || '', 'number') + fld('Start date', 'startDate', l.startDate || '', 'date') + '</div>' + fld('EMI due day of month (1–28)', 'dueDay', l.dueDay || '', 'number', ' min="1" max="31" step="1"'), l.id, l.id ? 'del-liab' : null));
}
function liabDetail(l) {
  var h = '<h2>' + esc(l.name) + '</h2><div class="kv"><span>Outstanding</span><span>' + fmt(l.outstanding) + '</span></div>';
  if (l.ratePct) { h += '<div class="kv"><span>Interest rate</span><span>' + l.ratePct + '% a year</span></div>'; }
  if (l.kind === 'creditCard') {
    if (l.limit) { h += '<div class="kv"><span>Limit</span><span>' + fmt(l.limit) + ' · ' + pct(l.outstanding / l.limit * 100) + ' used</span></div>'; }
    h += '<h3 style="margin-top:16px">Payoff planner</h3><form data-calc="payoff">' + fld('Pay per month (₹)', 'pay', Math.round((l.outstanding || 0) / 600) * 1, 'number') + '</form><div data-out="payoff" class="lbl"></div>' +
      (l.ratePct ? '' : '<div class="note">Add the card’s interest rate (often 36–48% a year) for an accurate payoff time.</div>');
  } else {
    if (l.emi) { h += '<div class="kv"><span>EMI</span><span>' + fmt(l.emi) + '</span></div>'; }
    var rt = l.emi ? C.remainingTenure(l.outstanding, l.ratePct || 0, l.emi) : null;
    if (l.emi) { h += '<div class="kv"><span>Remaining tenure</span><span>' + (rt === null ? 'EMI doesn’t cover interest' : plural(rt, 'month') + ' (to ' + monthLabel(C.addMonths(today(), rt)) + ')') + '</span></div>'; }
    if (l.emi && rt) { h += '<div class="kv"><span>Interest still to pay</span><span>' + fmt(Math.max(l.emi * rt - l.outstanding, 0)) + ' (approx.)</span></div>'; }
    if (l.principal && l.tenureMonths && l.ratePct !== undefined) {
      var paid = l.startDate ? Math.max(C.monthsBetween(C.parseISO(l.startDate), today()), 0) : 0;
      h += '<div class="kv"><span>Scheduled EMI (' + l.ratePct + '%, ' + l.tenureMonths + ' mo)</span><span>' + fmt(C.emi(l.principal, l.ratePct, l.tenureMonths)) + '</span></div>';
      h += '<div class="kv"><span>Interest paid so far (schedule)</span><span>' + fmt(C.interestPaid(l.principal, l.ratePct, l.tenureMonths, paid)) + '</span></div>';
      var rows = C.amortisation(l.principal, l.ratePct, l.tenureMonths), i, t = '<table class="amort"><tr><th>#</th><th>Interest</th><th>Principal</th><th>Balance</th></tr>';
      for (i = 0; i < rows.length; i++) { t += '<tr' + (i + 1 === paid ? ' style="color:var(--mint)"' : '') + '><td>' + rows[i].n + '</td><td>' + fmtFull(rows[i].interest) + '</td><td>' + fmtFull(rows[i].principal) + '</td><td>' + fmtFull(rows[i].balance) + '</td></tr>'; }
      h += '<details style="margin-top:12px"><summary class="lbl" style="cursor:pointer;padding:8px 0">Amortisation schedule</summary>' + t + '</table></details>';
    }
  }
  h += '<div class="acts"><button class="btn sec" data-act="edit-liab" data-id="' + l.id + '">Edit</button><button class="btn" data-act="close">Done</button></div>';
  openSheet(h, function (el) {
    var f = el.querySelector('form[data-calc="payoff"]');
    if (!f) { return; }
    function go() {
      var pay = toPaise(f.elements.pay.value), out = el.querySelector('[data-out="payoff"]');
      var n = C.remainingTenure(l.outstanding, l.ratePct || 0, pay);
      out.innerHTML = n === null ? 'This doesn’t cover monthly interest — the balance would keep growing.' : 'Cleared in <b>' + plural(n, 'month') + '</b> (' + monthLabel(C.addMonths(today(), n)) + '), total paid ≈ ' + fmt(pay * n) + (l.ratePct ? '' : ' (no interest assumed)') + '.';
    }
    f.addEventListener('input', go); go();
  });
}
function investForm(v) {
  v = v || { type: 'Mutual fund' };
  openSheet(sheetForm(v.id ? 'Edit investment' : 'Add investment', 'inv',
    fld('Name', 'name', v.name || '', 'text', ' required autofocus') + sel('Type', 'type', INV_T, v.type) + '<div class="fld2">' + fld('Invested (₹)', 'invested', rupees(v.invested), 'number', ' required') + fld('Current value (₹)', 'current', rupees(v.current), 'number', ' required') + '</div>', v.id, v.id ? 'del-inv' : null));
}
function sipForm(s) {
  s = s || { startDate: C.toISO(today()), ratePct: S.settings.expectedReturn, frequency: 'monthly' };
  var gopts = [['', 'None']], i; for (i = 0; i < S.goals.length; i++) { gopts.push([S.goals[i].id, S.goals[i].name]); }
  openSheet(sheetForm(s.id ? 'Edit SIP' : 'Add SIP', 'sip',
    fld('Fund / name', 'name', s.name || '', 'text', ' required autofocus') + '<div class="fld2">' + fld('Amount / month (₹)', 'amount', rupees(s.amount), 'number', ' required') + fld('Start date', 'startDate', s.startDate, 'date') + '</div>' +
    '<div class="fld2">' + fld('Expected return % (est.)', 'ratePct', s.ratePct, 'number') + sel('Linked goal', 'goalId', gopts, s.goalId || '') + '</div>', s.id, s.id ? 'del-sip' : null));
}
function goalForm(g) {
  g = g || { priority: 'medium', ratePct: 0 };
  openSheet(sheetForm(g.id ? 'Edit goal' : 'Add goal', 'goal',
    fld('Goal', 'name', g.name || '', 'text', ' required autofocus placeholder="e.g. Emergency fund"') + '<div class="fld2">' + fld('Target (₹)', 'target', rupees(g.target), 'number', ' required') + fld('Saved so far (₹)', 'current', rupees(g.current), 'number') + '</div>' +
    '<div class="fld2">' + fld('Target date', 'targetDate', g.targetDate || '', 'date') + fld('Monthly contribution (₹)', 'monthly', rupees(g.monthly), 'number') + '</div>' +
    '<div class="fld2">' + sel('Priority', 'priority', [['high', 'High'], ['medium', 'Medium'], ['low', 'Low']], g.priority) + fld('Assumed return %', 'ratePct', g.ratePct || 0, 'number') + '</div>', g.id, g.id ? 'del-goal' : null));
}
function budgetsForm() {
  var h = '', i;
  for (i = 0; i < EXP_CATS.length; i += 2) { h += '<div class="fld2">' + fld(EXP_CATS[i] + ' (₹)', EXP_CATS[i], rupees(S.budgets[EXP_CATS[i]]), 'number') + (EXP_CATS[i + 1] ? fld(EXP_CATS[i + 1] + ' (₹)', EXP_CATS[i + 1], rupees(S.budgets[EXP_CATS[i + 1]]), 'number') : '') + '</div>'; }
  openSheet(sheetForm('Monthly budgets', 'budgets', h + '<div class="note">Leave blank for no limit. You’ll get an in-app alert at 80%.</div>'));
}
function dayForm(iso) {
  var dm = dayMaps(), lv = dm.lv[iso], hol = dm.hol[iso], h = '<h2>' + fdate(iso) + ' · ' + DAYS[C.parseISO(iso).getDay()] + '</h2>', i;
  if (hol) { h += '<div class="row sb card c-pink" style="padding:10px 12px"><span>Holiday: <b>' + esc(hol.name) + '</b></span><button class="btn sm danger" data-act="del-holiday" data-id="' + hol.id + '">Remove</button></div>'; }
  for (i = 0; i < S.trips.length; i++) { var tp = S.trips[i]; if (iso >= tp.start && iso <= (tp.end || tp.start)) { h += '<div class="row sb card c-sky" style="padding:10px 12px"><span>Trip: <b>' + esc(tp.name) + '</b> <span class="cap">' + fdateShort(tp.start) + '–' + fdateShort(tp.end || tp.start) + '</span></span><button class="btn sm danger" data-act="del-trip" data-id="' + tp.id + '">Remove</button></div>'; } }
  for (i = 0; i < S.reminders.length; i++) { if (S.reminders[i].date === iso) { h += '<div class="row sb card c-yellow" style="padding:10px 12px"><span>' + esc(S.reminders[i].text) + '</span><button class="btn sm danger" data-act="del-rem" data-id="' + S.reminders[i].id + '">Remove</button></div>'; } }
  h += '<form data-form="leaveday" data-v="' + iso + '"><div class="row" style="align-items:flex-end">' + '<div class="grow">' + sel(lv ? 'Leave marked' : 'Mark leave', 'type', LEAVE_T, lv ? lv.type : 'annual') + '</div>' +
    '<button class="btn" style="margin-bottom:12px">' + (lv ? 'Update' : 'Mark') + '</button></div>' + (lv ? '<button type="button" class="btn danger block" data-act="del-leave" data-v="' + iso + '" style="margin-bottom:12px">Remove leave</button>' : '') + '</form>';
  h += '<form data-form="holiday" data-v="' + iso + '" class="row" style="align-items:flex-end"><div class="grow">' + fld('Add holiday', 'name', '', 'text', ' placeholder="Holiday name" required') + '</div><button class="btn sec" style="margin-bottom:12px">Add</button></form>';
  h += '<form data-form="reminder" data-v="' + iso + '" class="row" style="align-items:flex-end"><div class="grow">' + fld('Add reminder', 'text', '', 'text', ' placeholder="e.g. Insurance renewal" required') + '</div><button class="btn sec" style="margin-bottom:12px">Add</button></form>';
  h += '<button class="btn ghost block" data-act="add-trip" data-v="' + iso + '">+ Plan a trip from this date</button>';
  openSheet(h);
}
function tripForm(start) {
  openSheet(sheetForm('Plan a trip', 'trip', fld('Trip', 'name', '', 'text', ' required autofocus placeholder="e.g. Spiti"') + '<div class="fld2">' + fld('From', 'start', start || C.toISO(today()), 'date', ' required') + fld('To', 'end', start || C.toISO(today()), 'date', ' required') + '</div>' +
    fld('Budget (₹)', 'budget', '', 'number') + chk('Also add to Purchases to save for it', 'toPurchase', true)));
}
function holidayForm() { openSheet(sheetForm('Add holiday', 'holiday', fld('Name', 'name', '', 'text', ' required autofocus') + fld('Date', 'date', C.toISO(today()), 'date', ' required'))); }
function leaveEntForm() {
  var e = S.leaveEnt, h = '<div class="note" style="margin:0 0 10px">Entitlement for ' + today().getFullYear() + ' (days).</div>', i;
  for (i = 0; i < LEAVE_T.length; i += 2) { h += '<div class="fld2">' + fld(LEAVE_T[i][1], LEAVE_T[i][0], e.year === today().getFullYear() ? e[LEAVE_T[i][0]] : 0, 'number') + (LEAVE_T[i + 1] ? fld(LEAVE_T[i + 1][1], LEAVE_T[i + 1][0], e.year === today().getFullYear() ? e[LEAVE_T[i + 1][0]] : 0, 'number') : '') + '</div>'; }
  openSheet(sheetForm('Leave entitlement', 'leaveent', h));
}
function healthSheet() {
  var m = metrics(), h = '<h2>Financial Health ' + (m.health.score === null ? '' : m.health.score + '/100') + '</h2><div class="lbl" style="margin-bottom:10px">A simple, transparent score from five factors. Factors without data are skipped and the score is rescaled.</div>', i, f;
  var vals = { 'Savings rate': pct(m.rate) + ' (full marks at 30%)', 'Emergency fund': (m.coverage === null ? '—' : m.coverage.toFixed(1) + ' months') + ' (full at 6)', 'EMI load': (m.inc ? pct(m.emi / m.inc * 100) : '—') + ' of income (full at ≤10%)', 'Card utilisation': pct(m.cardUtil) + ' (full at ≤30%)', 'Net worth': fmt(m.nw) + ' vs annual income (full at ≥1×)' };
  for (i = 0; i < m.health.factors.length; i++) {
    f = m.health.factors[i];
    h += '<div style="padding:8px 0;border-bottom:1px dashed var(--divider)"><div class="row sb"><b>' + f.label + '</b><span class="num">' + (f.score === null ? 'no data' : f.score + ' / ' + f.weight) + '</span></div><div class="cap">' + vals[f.label] + '</div>' + (f.score !== null ? '<div style="margin-top:6px">' + bar(f.score / f.weight * 100, 'var(--lav)') + '</div>' : '') + '</div>';
  }
  openSheet(h + '<button class="btn block" style="margin-top:14px" data-act="close">Got it</button>');
}
function bellSheet() {
  var al = alertsList(metrics()), h = '<h2>Notifications</h2>', i;
  if (!al.length) { h += '<div class="empty"><span class="hand">All clear</span><div class="lbl">Nothing needs your attention.</div></div>'; }
  for (i = 0; i < al.length; i++) { h += '<div class="li" data-act="' + al[i].act + '" style="padding:12px 0">' + icon(al[i].ic, '#F3C97A') + '<div class="grow"><div class="t">' + esc(al[i].t) + '</div><div class="s">' + esc(al[i].s) + '</div></div></div>'; }
  openSheet(h + '<div class="note">In-app reminders. Choose which appear in Settings → Notifications.</div>');
}

/* ---------- settings ---------- */
function screenSettings() {
  var st = S.settings, h = pushHeader('Settings'), i;
  h += '<div class="sec-t"><span>Profile & preferences</span></div><div class="list"><div class="li" data-act="update"><div class="grow"><div class="t">Update my numbers</div><div class="s">Salary, bank balances, card dues, EMIs, bills — one screen</div></div>' + icon('chev', '#868B94', 18) + '</div><div class="li" data-act="profile"><div class="grow"><div class="t">' + esc(S.profile.name || 'Your name') + ' ✎</div><div class="s">India · INR · ₹1,00,000 format</div></div>' + icon('chev', '#868B94', 18) + '</div>' +
    '<div class="li" data-act="prefs"><div class="grow"><div class="t">Financial preferences</div><div class="s">Savings target ' + st.savingsTarget + '% · expected return ' + st.expectedReturn + '% · weekend ' + (st.weekend.length === 2 ? 'Sat–Sun' : 'Sun only') + '</div></div>' + icon('chev', '#868B94', 18) + '</div>' +
    '<div class="li" data-act="budgets"><div class="grow"><div class="t">Budgets</div></div>' + icon('chev', '#868B94', 18) + '</div>' +
    '<div class="li" data-act="leave-ent"><div class="grow"><div class="t">Leave entitlement</div></div>' + icon('chev', '#868B94', 18) + '</div></div>';
  h += '<div class="sec-t"><span>Display format</span></div><div class="list"><div class="toggle"><span>Amounts<div class="cap">' + (st.displayFormat === 'full' ? '₹12,50,000' : '₹12.5L · tap or long-press to see ₹12,50,000') + '</div></span><div class="seg" style="margin:0;flex:none"><button class="' + (st.displayFormat !== 'full' ? 'on' : '') + '" data-act="fmt" data-v="compact">Compact</button><button class="' + (st.displayFormat === 'full' ? 'on' : '') + '" data-act="fmt" data-v="full">Full</button></div></div></div>';
  h += '<div class="sec-t"><span>Dashboard</span></div><div class="list">';
  var names = { plan: 'Debt-free plan', health: 'Net worth & health', overview: 'Financial overview', brain: 'Financial Brain insights', purchase: 'Purchase planner', events: 'Upcoming events', cashflow: 'Cash flow chart', quick: 'Quick access' };
  for (i = 0; i < st.dash.length; i++) {
    h += '<div class="toggle"><span class="grow">' + names[st.dash[i]] + '</span><button class="iconbtn" data-act="dash-up" data-v="' + i + '" aria-label="Move up"' + (i === 0 ? ' disabled style="opacity:.3"' : '') + '>' + icon('up', null, 18) + '</button>' + sw('dash-hide:' + st.dash[i], !st.dashHidden[st.dash[i]], 'Show ' + names[st.dash[i]]) + '</div>';
  }
  h += '</div><div class="sec-t"><span>Appearance</span></div><div class="list">' +
    '<div class="toggle"><span>Chalk texture</span>' + sw('set:texture', st.texture, 'Chalk texture') + '</div>' +
    '<div class="toggle"><span>Reduce motion</span>' + sw('set:reduceMotion', st.reduceMotion, 'Reduce motion') + '</div>' +
    '<div class="toggle"><span>Pastel intensity</span><div class="seg" style="margin:0;flex:none">' + ['soft', 'normal', 'vivid'].map(function (v) { return '<button class="' + (st.intensity === v ? 'on' : '') + '" data-act="intensity" data-v="' + v + '">' + v.charAt(0).toUpperCase() + v.slice(1) + '</button>'; }).join('') + '</div></div>' +
    '<div class="toggle"><span>Layout</span><div class="seg" style="margin:0;flex:none">' + ['comfortable', 'compact'].map(function (v) { return '<button class="' + (st.density === v ? 'on' : '') + '" data-act="density" data-v="' + v + '">' + v.charAt(0).toUpperCase() + v.slice(1) + '</button>'; }).join('') + '</div></div></div>';
  var nn = { budget: 'Budget thresholds', purchase: 'Upcoming purchases', sip: 'SIP reminders', goal: 'Goal contributions', leave: 'Leave reminders', review: 'Monthly review' }, k;
  h += '<div class="sec-t"><span>Notifications</span><span class="cap">only when something needs attention</span></div><div class="list"><div class="toggle"><span>Device notifications<div class="cap">Important alerts while FinPilot is open (iPhone: Home Screen app, iOS 16.4+)</div></span>' + sw('devnotify', st.deviceNotify, 'Device notifications') + '</div>';
  for (k in nn) { if (nn.hasOwnProperty(k)) { h += '<div class="toggle"><span>' + nn[k] + '</span>' + sw('notify:' + k, st.notify[k], nn[k]) + '</div>'; } }
  h += '</div><div class="sec-t"><span>Security & data</span></div><div class="list">' +
    '<div class="toggle"><span>App lock (PIN)</span>' + sw('pin', !!st.pinHash, 'App lock') + '</div>' +
    '<div class="li" data-act="import"><div class="grow"><div class="t">Import CIBIL report or backup</div><div class="s">CIBIL PDF (read on this phone) or FinPilot backup (.json)</div></div>' + icon('chev', '#868B94', 18) + '</div>' +
    '<div class="li" data-act="stmt-import"><div class="grow"><div class="t">Import bank statement</div><div class="s">CSV or PDF · auto-categorised on this device</div></div>' + icon('chev', '#868B94', 18) + '</div>' +
    '<div class="li" data-act="export"><div class="grow"><div class="t">Export backup</div><div class="s">Download all data as JSON</div></div>' + icon('chev', '#868B94', 18) + '</div>' +
    '<div class="li" data-act="enc-export"><div class="grow"><div class="t">Encrypted backup</div><div class="s">Passphrase-locked file (AES-256). Safe to keep in email or Drive</div></div>' + icon('chev', '#868B94', 18) + '</div>' +
    '<div class="li" data-act="wipe"><div class="grow"><div class="t neg">Delete all data</div></div></div></div>' +
    '<div class="sec-t"><span>Privacy</span></div><div class="card"><div class="lbl">All data stays in this browser on this device (local storage). Nothing is sent to a server, the Financial Brain runs on-device, and there are no bank integrations — FinPilot never moves money, pays, invests or borrows. Clearing Safari website data deletes it — export a backup regularly.</div></div>' +
    '<div class="card"><b>FinPilot</b> <span class="cap">web v2.0 · Financial Brain · Pastel Rainbow Blackboard</span><div class="note">For information only — not investment, tax or legal advice. Projections are estimates.</div></div><input type="file" id="fileIn" accept=".pdf,application/pdf,.json,application/json" style="display:none">';
  return h;
}
function prefsForm() {
  var st = S.settings;
  openSheet(sheetForm('Financial preferences', 'prefs', '<div class="fld2">' + fld('Savings target %', 'savingsTarget', st.savingsTarget, 'number') + fld('Expected return % (est.)', 'expectedReturn', st.expectedReturn, 'number') + '</div>' +
    sel('Weekly off days', 'weekend', [['0,6', 'Saturday & Sunday'], ['0', 'Sunday only']], st.weekend.join(','))));
}
function profileForm() { openSheet(sheetForm('Profile', 'profile', fld('Name', 'name', S.profile.name, 'text', ' autofocus') + '<div class="note">Country India · Currency INR (₹) · Indian number grouping.</div>')); }
function pinSheet() {
  openSheet(sheetForm('Set a PIN', 'pin', fld('4–6 digit PIN', 'pin', '', 'password', ' inputmode="numeric" pattern="[0-9]{4,6}" required autofocus') + fld('Confirm PIN', 'pin2', '', 'password', ' inputmode="numeric" pattern="[0-9]{4,6}" required') +
    '<div class="note">Locks the app when opened. This is a privacy screen, not encryption; Face ID needs the native iOS app.</div>'));
}
function hashPin(pin, cb) {
  var data = 'finpilot:' + pin;
  if (window.crypto && window.crypto.subtle && window.TextEncoder) {
    window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(data)).then(function (buf) {
      var a = new Uint8Array(buf), s = '', i; for (i = 0; i < a.length; i++) { s += (a[i] < 16 ? '0' : '') + a[i].toString(16); } cb(s);
    });
  } else { var h = 0, i; for (i = 0; i < data.length; i++) { h = (h * 31 + data.charCodeAt(i)) | 0; } cb('w' + h); }
}
function lockScreen() {
  return '<div class="lock">' + icon('lock', '#D9CBEF', 40) + '<div class="mid">FinPilot is locked</div><form data-form="unlock"><input name="pin" type="password" inputmode="numeric" autocomplete="off" aria-label="PIN" autofocus></form><div class="cap" id="lockmsg">Enter your PIN</div></div>';
}

/* ---------- import / export ---------- */
function importData(obj) {
  var i, added = 0;
  if (obj && obj.format === 'finpilot-import-v1') {
    for (i = 0; i < obj.liabilities.length; i++) {
      var l = obj.liabilities[i], dup = false, j;
      for (j = 0; j < S.liabilities.length; j++) { if (S.liabilities[j].last4 && S.liabilities[j].last4 === l.last4 && S.liabilities[j].lender === l.lender) { dup = S.liabilities[j]; } }
      var rec = { kind: l.kind, lender: l.lender, last4: l.last4, name: l.name, outstanding: Math.round(l.outstanding * 100), limit: l.limit ? Math.round(l.limit * 100) : null, principal: l.principal ? Math.round(l.principal * 100) : null, ratePct: l.ratePct || null, emi: l.emi ? Math.round(l.emi * 100) : null, tenureMonths: l.tenureMonths || null, startDate: l.startDate || null, source: obj.source };
      if (dup) { merge(dup, rec); } else { rec.id = uid(); S.liabilities.push(rec); added++; }
    }
    if (obj.creditScore) { S.profile.creditScore = obj.creditScore; S.profile.creditAsOf = obj.asOf || null; }
    save(); return 'Imported ' + obj.liabilities.length + ' accounts (' + added + ' new)' + (obj.creditScore ? ', CIBIL ' + obj.creditScore : '');
  }
  if (obj && obj.v === 1 && obj.profile) { S = merge(defaults(), obj); save(); return 'Backup restored'; }
  return null;
}
function pickFile() {
  var inp = document.getElementById('fileIn') || document.getElementById('obFile');
  if (!inp) { return; }
  inp.value = '';
  inp.onchange = function () {
    var f = inp.files[0]; if (!f) { return; }
    if (/\.pdf$/i.test(f.name) || f.type === 'application/pdf') { importCibilPdf(f); return; }
    var r = new FileReader();
    r.onload = function () {
      var msg = null;
      var o = null; try { o = JSON.parse(r.result); } catch (e0) { o = null; }
      if (o && o.format === 'finpilot-enc-v1') { encImportPrompt(o); return; }
      try { msg = importData(o); } catch (e) { msg = null; }
      toast(msg || 'That file isn’t a FinPilot backup or import file.');
      render();
    };
    r.readAsText(f);
  };
  inp.click();
}
function exportData() {
  var blob = new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' }), a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = 'finpilot-backup-' + C.toISO(today()) + '.json';
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  toast('Backup downloaded');
}

/* ---------- onboarding ---------- */
var ob = { step: 0, d: { goals: {} } };
var OB_GOALS = ['Emergency fund', 'Home purchase', 'Car purchase', 'Travel', 'Education', 'Retirement', 'Wealth creation'];
function onboarding() {
  var s = ob.step, d = ob.d, h = '<div class="ob"><div class="steps">', i;
  for (i = 0; i < 7; i++) { h += '<i class="' + (i <= s ? 'on' : '') + '"></i>'; }
  h += '</div><form data-form="ob" style="display:flex;flex-direction:column;flex:1">';
  if (s === 0) { h += '<div style="margin-top:12vh">' + doodleMountain() + '</div><h1>FinPilot <span class="hand">your financial life OS</span></h1><p class="sub">Your money, goals, and plans — organised in one place.</p><div class="lbl">Net worth, budgets, purchases, investments, leave and an assistant that explains your numbers. Everything stays on this device.</div>'; }
  if (s === 1) { h += '<h1>Region</h1><p class="sub">Defaults for India.</p>' + fld('Your name', 'name', d.name || S.profile.name, 'text', ' placeholder="What should we call you?"') + '<div class="card"><div class="kv"><span>Country</span><span>India</span></div><div class="kv"><span>Currency</span><span>INR (₹)</span></div><div class="kv"><span>Number format</span><span>₹1,00,000</span></div></div>'; }
  if (s === 2) { h += '<h1>Income</h1><p class="sub">Take-home amounts are best. You can skip this.</p>' + fld('Monthly salary (₹)', 'salary', d.salary, 'number') + fld('Other monthly income (₹)', 'other', d.other, 'number') + sel('Salary paid', 'payfreq', [['monthly', 'Monthly'], ['weekly', 'Weekly']], d.payfreq || 'monthly'); }
  if (s === 3) { h += '<h1>Monthly expenses</h1><p class="sub">Rough numbers are fine. Don’t include loan EMIs — those come from your liabilities.</p><div class="fld2">' + fld('Housing / rent (₹)', 'Housing', d.Housing, 'number') + fld('Food & groceries (₹)', 'Food', d.Food, 'number') + '</div><div class="fld2">' + fld('Transport (₹)', 'Transport', d.Transport, 'number') + fld('Utilities & bills (₹)', 'Utilities', d.Utilities, 'number') + '</div><div class="fld2">' + fld('Insurance (₹)', 'Insurance', d.Insurance, 'number') + fld('Everything else (₹)', 'Other', d.Other, 'number') + '</div>'; }
  if (s === 4) {
    h += '<h1>Assets & liabilities</h1><p class="sub">Optional — add more anytime.</p><div class="fld2">' + fld('Bank balance (₹)', 'bank', d.bank, 'number') + fld('Emergency fund (₹)', 'efund', d.efund, 'number') + '</div>' + fld('Investments current value (₹)', 'invest', d.invest, 'number') +
      '<div class="card c-peach"><b>Import credit report</b><div class="lbl" style="margin:4px 0 10px">Upload your <b>CIBIL report PDF</b> (from cibil.com) — FinPilot reads it on this phone and adds your loans, cards and score. Nothing is uploaded.</div><button type="button" class="btn sm sec" data-act="ob-import">Choose PDF</button><div class="cap" style="margin-top:6px">' + S.liabilities.length + ' liabilities loaded' + (S.profile.creditScore ? ' · CIBIL ' + S.profile.creditScore : '') + '</div></div><input type="file" id="obFile" accept=".pdf,application/pdf,.json,application/json" style="display:none">';
  }
  if (s === 5) {
    h += '<h1>Goals</h1><p class="sub">Pick any and set a target. Optional.</p><div class="gchips">';
    for (i = 0; i < OB_GOALS.length; i++) { h += '<button type="button" class="' + (d.goals[OB_GOALS[i]] !== undefined ? 'on' : '') + '" data-act="ob-goal" data-v="' + OB_GOALS[i] + '">' + OB_GOALS[i] + '</button>'; }
    h += '</div>';
    for (i = 0; i < OB_GOALS.length; i++) { if (d.goals[OB_GOALS[i]] !== undefined) { h += fld(OB_GOALS[i] + ' target (₹)', 'g:' + OB_GOALS[i], d.goals[OB_GOALS[i]], 'number'); } }
  }
  if (s === 6) {
    h += '<h1>Privacy</h1><p class="sub">How FinPilot handles your data.</p><div class="card"><div class="kv"><span>Where data lives</span><span>This device only</span></div><div class="kv"><span>App lock</span><span>Optional PIN</span></div><div class="kv"><span>Assistant</span><span>On-device, no upload</span></div><div class="kv"><span>Bank links</span><span>None</span></div><div class="kv"><span>Export / delete</span><span>Settings, anytime</span></div></div><div class="note">FinPilot is for information only — not investment, tax or legal advice.</div>';
  }
  h += '<div class="foot">' + (s > 0 ? '<button type="button" class="btn sec" data-act="ob-back">Back</button>' : '') + (s > 1 && s < 6 ? '<button type="button" class="btn ghost" data-act="ob-skip">Skip</button>' : '') + '<button class="btn">' + (s === 0 ? 'Get started' : s === 6 ? 'Open FinPilot' : 'Continue') + '</button></div></form></div>';
  return h;
}
function obCollect() {
  var f = document.querySelector('form[data-form="ob"]'); if (!f) { return; }
  var v = formVals(f), k;
  for (k in v) { if (v.hasOwnProperty(k)) { if (k.indexOf('g:') === 0) { ob.d.goals[k.slice(2)] = v[k]; } else { ob.d[k] = v[k]; } } }
}
function bindOnboarding() { }
function finishOnboarding() {
  var d = ob.d, t = C.toISO(new Date(today().getFullYear(), today().getMonth(), 1)), i, k;
  S.profile.name = (d.name || '').trim();
  if (toPaise(d.salary)) { S.income.push({ id: uid(), name: 'Salary', source: 'Salary', amount: d.payfreq === 'weekly' ? toPaise(d.salary) : toPaise(d.salary), frequency: d.payfreq || 'monthly', date: t }); }
  if (toPaise(d.other)) { S.income.push({ id: uid(), name: 'Other income', source: 'Other', amount: toPaise(d.other), frequency: 'monthly', date: t }); }
  var cats = ['Housing', 'Food', 'Transport', 'Utilities', 'Insurance', 'Other'];
  for (i = 0; i < cats.length; i++) { if (toPaise(d[cats[i]])) { S.expenses.push({ id: uid(), amount: toPaise(d[cats[i]]), category: cats[i], date: t, recurring: 'monthly', note: cats[i] + ' (monthly estimate)' }); } }
  if (toPaise(d.bank)) { S.assets.push({ id: uid(), name: 'Bank balance', type: 'Bank', value: toPaise(d.bank) }); }
  if (toPaise(d.efund)) { S.assets.push({ id: uid(), name: 'Emergency fund', type: 'Bank', value: toPaise(d.efund), emergency: true }); }
  if (toPaise(d.invest)) { S.investments.push({ id: uid(), name: 'Existing investments', type: 'Other', invested: toPaise(d.invest), current: toPaise(d.invest) }); }
  for (k in d.goals) { if (d.goals.hasOwnProperty(k)) { S.goals.push({ id: uid(), name: k, target: toPaise(d.goals[k]) || 0, current: k === 'Emergency fund' ? (toPaise(d.efund) || 0) : 0, monthly: 0, priority: 'medium', ratePct: 0 }); } }
  S.profile.onboarded = true; save(); nav.tab = 'home'; render();
}

/* ---------- action dispatcher ---------- */
function num(v) { var n = parseFloat(v); return isNaN(n) ? null : n; }
document.addEventListener('click', function (e) {
  var el = e.target, act = null;
  while (el && el !== document) { if (el.getAttribute && el.getAttribute('data-act')) { act = el.getAttribute('data-act'); break; } el = el.parentNode; }
  if (!act) {
    var amt = e.target && e.target.closest ? e.target.closest('.amt') : null;
    if (amt) { toast(amt.textContent + ' = ' + amt.getAttribute('data-full')); }
    return;
  }
  var tapAmt = e.target && e.target.closest ? e.target.closest('.amt') : null;
  if (tapAmt && el.className && String(el.className).indexOf('metric') >= 0) { toast(tapAmt.textContent + ' = ' + tapAmt.getAttribute('data-full') + ' · tap the card label or ✎ to edit'); return; }
  var id = el.getAttribute('data-id'), v = el.getAttribute('data-v'), i;
  if (act === 'close') { closeSheet(); return; }
  if (act === 'tab') { nav.tab = v; nav.push = null; closeSheet(); render(); document.querySelector('.screen').scrollTop = 0; return; }
  if (act === 'seg') { nav.seg[el.getAttribute('data-k')] = v; render(); return; }
  if (act === 'push') { nav.push = v; render(); document.querySelector('.screen').scrollTop = 0; return; }
  if (act === 'pop') { nav.push = null; render(); return; }
  if (act.indexOf('go-') === 0) {
    closeSheet(); nav.push = null;
    var g = act.slice(3);
    if (g === 'planner') { nav.tab = 'planner'; } else if (g === 'purchases') { nav.tab = 'purchases'; nav.seg.purchases = 'wishlist'; }
    else if (g === 'inv') { nav.push = 'investments'; nav.seg.inv = 'portfolio'; } else if (g === 'goals') { nav.push = 'investments'; nav.seg.inv = 'goals'; } else if (g === 'sip') { nav.push = 'investments'; nav.seg.inv = 'sip'; }
    else if (g === 'reports' || g === 'insights' || g === 'events' || g === 'credit' || g === 'plan') { nav.push = g; }
    else if (g === 'income') { nav.tab = 'money'; nav.seg.money = 'income'; }
    else { nav.tab = 'money'; nav.seg.money = g === 'liab' ? 'liabilities' : g === 'assets' ? 'assets' : g === 'exp' ? 'expenses' : g === 'budgets' ? 'budgets' : 'overview'; }
    render(); var scx = document.querySelector('.screen'); if (scx) { scx.scrollTop = 0; } return;
  }
  if (act.indexOf('brain:') === 0) { closeSheet(); nav.tab = 'brain'; nav.push = null; ask(act.slice(6)); return; }
  if (act.indexOf('brain-add:') === 0) {
    var bd = JSON.parse(decodeURIComponent(act.slice(10)));
    S.purchases.push({ id: uid(), name: bd.name.charAt(0).toUpperCase() + bd.name.slice(1), category: 'Other', priority: bd.priority, price: bd.price, saved: 0, desired: bd.month, status: 'wishlist' });
    save(); render(); toast('Added to Purchase Planner'); return;
  }
  if (act.indexOf('pur:') === 0) { closeSheet(); var pp = byId(S.purchases, act.slice(4)); if (pp) { if (nav.tab !== 'purchases') { nav.tab = 'purchases'; nav.push = null; render(); } purchaseDetail(pp); } return; }
  switch (act) {
    case 'bell': bellSheet(); break;
    case 'health': healthSheet(); break;
    case 'cashper': S.settings.cashPeriod = v; save(); render(); break;
    case 'add-income': incomeForm(); break;
    case 'edit-income': incomeForm(byId(S.income, id)); break;
    case 'add-expense': expenseForm(); break;
    case 'edit-expense': expenseForm(byId(S.expenses, id)); break;
    case 'add-asset': assetForm(); break;
    case 'edit-asset': assetForm(byId(S.assets, id)); break;
    case 'add-liab': liabForm(); break;
    case 'edit-liab': liabForm(byId(S.liabilities, id)); break;
    case 'liab': liabDetail(byId(S.liabilities, id)); break;
    case 'add-purchase': purchaseForm(); break;
    case 'edit-purchase': purchaseForm(byId(S.purchases, id)); break;
    case 'bought': var bp = byId(S.purchases, id); bp.status = 'purchased'; bp.purchasedOn = C.toISO(today()); save(); closeSheet(); render(); toast('Moved to History'); break;
    case 'add-inv': investForm(); break;
    case 'edit-inv': investForm(byId(S.investments, id)); break;
    case 'add-sip': sipForm(); break;
    case 'edit-sip': sipForm(byId(S.sips, id)); break;
    case 'add-goal': goalForm(); break;
    case 'edit-goal': goalForm(byId(S.goals, id)); break;
    case 'budgets': budgetsForm(); break;
    case 'calnav': nav.cal = C.addMonths(nav.cal, +v); render(); break;
    case 'day': dayForm(v); break;
    case 'add-trip': tripForm(v); break;
    case 'add-holiday': holidayForm(); break;
    case 'leave-ent': leaveEntForm(); break;
    case 'nat-hol':
      var y0 = today().getFullYear(), yy, added = 0, fixed = [['01-26', 'Republic Day'], ['08-15', 'Independence Day'], ['10-02', 'Gandhi Jayanti']], j;
      for (yy = y0; yy <= y0 + 1; yy++) { for (j = 0; j < fixed.length; j++) { var dd = yy + '-' + fixed[j][0]; if (dd >= C.toISO(today()) && !dayMaps().hol[dd]) { S.holidays.push({ id: uid(), date: dd, name: fixed[j][1] }); added++; } } }
      save(); render(); toast('Added ' + plural(added, 'holiday') + '. Add festival & company holidays yourself.'); break;
    case 'plan-lw': var ds = v.split(','); for (i = 0; i < ds.length; i++) { if (!dayMaps().lv[ds[i]]) { S.leaves.push({ id: uid(), date: ds[i], type: 'annual', note: 'Long weekend' }); } } save(); render(); toast('Marked as planned leave'); break;
    case 'del-leave': for (i = S.leaves.length - 1; i >= 0; i--) { if (S.leaves[i].date === v) { S.leaves.splice(i, 1); } } save(); closeSheet(); render(); break;
    case 'del-holiday': if (confirmDel('holiday')) { removeId(S.holidays, id); save(); closeSheet(); render(); } break;
    case 'del-trip': removeId(S.trips, id); save(); closeSheet(); render(); break;
    case 'del-rem': removeId(S.reminders, id); save(); closeSheet(); render(); break;
    case 'del-income': if (confirmDel('income')) { removeId(S.income, id); save(); closeSheet(); render(); } break;
    case 'del-expense': if (confirmDel('expense')) { removeId(S.expenses, id); save(); closeSheet(); render(); } break;
    case 'del-asset': if (confirmDel('asset')) { removeId(S.assets, id); save(); closeSheet(); render(); } break;
    case 'del-liab': if (confirmDel('liability')) { removeId(S.liabilities, id); save(); closeSheet(); render(); } break;
    case 'del-purchase': if (confirmDel('purchase')) { removeId(S.purchases, id); save(); closeSheet(); render(); } break;
    case 'del-inv': if (confirmDel('investment')) { removeId(S.investments, id); save(); closeSheet(); render(); } break;
    case 'del-sip': if (confirmDel('SIP')) { removeId(S.sips, id); save(); closeSheet(); render(); } break;
    case 'del-goal': if (confirmDel('goal')) { removeId(S.goals, id); save(); closeSheet(); render(); } break;
    case 'ask': ask(v); break;
    case 'voice': startVoice(); break;
    case 'cibil-apply': if (reviewRep) { applyCibil(reviewRep); } break;
    case 'brain-new': S.brain.active = null; save(true); render(); break;
    case 'brain-history': historySheet(); break;
    case 'brain-open': S.brain.active = v; save(true); closeSheet(); render(); break;
    case 'brain-clear': S.brain = { threads: [], active: null }; save(true); closeSheet(); render(); break;
    case 'dismiss': S.insightState.dismissed[v] = Date.now(); save(true); render(); break;
    case 'undismiss': S.insightState.dismissed = {}; save(true); render(); break;
    case 'repnav': nav.repMonth = C.addMonths(nav.repMonth, +v); render(); break;
    case 'cancel-pur': var cp = byId(S.purchases, id); cp.status = 'cancelled'; save(); closeSheet(); render(); toast('Plan cancelled — moved to History'); break;
    case 'fmt': S.settings.displayFormat = v; save(true); render(); break;
    case 'devnotify':
      if (S.settings.deviceNotify) { S.settings.deviceNotify = false; save(true); render(); break; }
      if (!window.Notification) { toast('This browser can’t show notifications. On iPhone, add FinPilot to the Home Screen first.'); break; }
      Notification.requestPermission().then(function (p) { S.settings.deviceNotify = p === 'granted'; save(true); render(); toast(p === 'granted' ? 'Important alerts will notify you' : 'Permission not granted'); });
      break;
    case 'profile': profileForm(); break;
    case 'update': updateForm(null); break;
    case 'upd-income': updateForm('income'); break;
    case 'upd-assets': updateForm('assets'); break;
    case 'upd-debt': updateForm('debt'); break;
    case 'prefs': prefsForm(); break;
    case 'intensity': S.settings.intensity = v; save(); render(); break;
    case 'density': S.settings.density = v; save(); render(); break;
    case 'dash-up': var di = +v, tmp = S.settings.dash[di - 1]; S.settings.dash[di - 1] = S.settings.dash[di]; S.settings.dash[di] = tmp; save(); render(); break;
    case 'pin': if (S.settings.pinHash) { S.settings.pinHash = null; save(); render(); toast('App lock off'); } else { pinSheet(); } break;
    case 'import': pickFile(); break;
    case 'export': exportData(); break;
    case 'wipe':
      openSheet('<h2>Delete all data?</h2><div class="lbl" style="margin-bottom:14px">This removes everything FinPilot stores on this device. Export a backup first if you might need it.</div><div class="acts"><button class="btn sec" data-act="close">Cancel</button><button class="btn danger" data-act="wipe-yes">Delete everything</button></div>'); break;
    case 'wipe-yes': S = defaults(); save(); closeSheet(); ob = { step: 0, d: { goals: {} } }; nav.push = null; nav.tab = 'home'; render(); break;
    case 'ob-back': obCollect(); ob.step--; render(); break;
    case 'ob-skip': ob.step++; render(); break;
    case 'ob-goal': obCollect(); if (ob.d.goals[v] !== undefined) { delete ob.d.goals[v]; } else { ob.d.goals[v] = ''; } render(); break;
    case 'ob-import': obCollect(); pickFile(); break;
    default:
      if (act.indexOf('set:') === 0) { S.settings[act.slice(4)] = !S.settings[act.slice(4)]; save(); render(); }
      else if (act.indexOf('notify:') === 0) { S.settings.notify[act.slice(7)] = !S.settings.notify[act.slice(7)]; save(); render(); }
      else if (act.indexOf('dash-hide:') === 0) { var dk = act.slice(10); S.settings.dashHidden[dk] = !S.settings.dashHidden[dk]; save(); render(); }
  }
});
function confirmDel(what) { return window.confirm ? window.confirm('Delete this ' + what + '?') : true; }

document.addEventListener('submit', function (e) {
  var f = e.target, name = f.getAttribute('data-form'); if (!name) { return; }
  e.preventDefault();
  var v = formVals(f), id = f.getAttribute('data-id'), rec, i, k;
  function upsert(list, obj) { if (id) { merge(byId(list, id), obj); } else { obj.id = uid(); list.push(obj); } }
  function need(x, label) { if (x === null || x < 0) { toast('Enter a valid ' + label); throw 'invalid'; } return x; }
  try {
    switch (name) {
      case 'income': upsert(S.income, { name: v.name.trim(), amount: need(toPaise(v.amount), 'amount'), source: v.source, frequency: v.frequency, date: v.date || C.toISO(today()), notes: v.notes }); break;
      case 'expense': upsert(S.expenses, { amount: need(toPaise(v.amount), 'amount'), category: v.category, date: v.date, recurring: v.subscription ? 'monthly' : v.recurring, subscription: !!v.subscription, note: v.note.trim() }); break;
      case 'asset': upsert(S.assets, { name: v.name.trim(), type: v.type, value: need(toPaise(v.value), 'value'), emergency: v.emergency }); break;
      case 'liab': upsert(S.liabilities, { name: v.name.trim(), kind: v.kind, outstanding: need(toPaise(v.outstanding), 'amount'), ratePct: num(v.ratePct), emi: toPaise(v.emi), limit: toPaise(v.limit), principal: toPaise(v.principal), tenureMonths: num(v.tenureMonths), startDate: v.startDate || null, dueDay: num(v.dueDay) ? Math.min(Math.max(Math.round(num(v.dueDay)), 1), 31) : null }); break;
      case 'purchase': upsert(S.purchases, { name: v.name.trim(), category: v.category || 'Other', priority: v.priority, price: need(toPaise(v.price), 'amount'), actual: null, saved: toPaise(v.saved) || 0, desired: v.desired || null, date: null, status: v.status || 'wishlist', url: (v.url || '').trim(), notes: v.notes }); toast('Plan updated — dates recalculated'); break;
      case 'addsaved': rec = byId(S.purchases, id); rec.saved = (rec.saved || 0) + need(toPaise(v.amt), 'amount'); if (rec.saved >= (rec.actual || rec.price) && rec.status !== 'purchased') { rec.status = 'ready'; } save(); render(); purchaseDetail(rec); toast('Savings updated'); return;
      case 'inv': upsert(S.investments, { name: v.name.trim(), type: v.type, invested: need(toPaise(v.invested), 'amount'), current: need(toPaise(v.current), 'value') }); break;
      case 'sip': upsert(S.sips, { name: v.name.trim(), amount: need(toPaise(v.amount), 'amount'), startDate: v.startDate || C.toISO(today()), ratePct: num(v.ratePct) || 0, goalId: v.goalId || null, frequency: 'monthly' }); break;
      case 'goal': upsert(S.goals, { name: v.name.trim(), target: need(toPaise(v.target), 'target'), current: toPaise(v.current) || 0, targetDate: v.targetDate || null, monthly: toPaise(v.monthly) || 0, priority: v.priority, ratePct: num(v.ratePct) || 0 }); break;
      case 'budgets': S.budgets = {}; for (i = 0; i < EXP_CATS.length; i++) { k = toPaise(v[EXP_CATS[i]]); if (k) { S.budgets[EXP_CATS[i]] = k; } } break;
      case 'leaveday':
        var iso = f.getAttribute('data-v'), ex = dayMaps().lv[iso];
        if (ex) { ex.type = v.type; } else { S.leaves.push({ id: uid(), date: iso, type: v.type }); }
        if (S.settings.weekend.indexOf(C.parseISO(iso).getDay()) >= 0 || dayMaps().hol[iso]) { toast('Note: this is already a day off'); }
        break;
      case 'holiday': S.holidays.push({ id: uid(), date: f.getAttribute('data-v') || v.date, name: v.name.trim() }); break;
      case 'reminder': S.reminders.push({ id: uid(), date: f.getAttribute('data-v'), text: v.text.trim() }); break;
      case 'trip':
        if (v.end < v.start) { toast('End date is before start'); return; }
        S.trips.push({ id: uid(), name: v.name.trim(), start: v.start, end: v.end, budget: toPaise(v.budget) });
        if (v.toPurchase && toPaise(v.budget)) { S.purchases.push({ id: uid(), name: 'Trip – ' + v.name.trim(), category: 'Travel', priority: 'lifestyle', price: toPaise(v.budget), saved: 0, desired: v.start.slice(0, 7), status: 'saving' }); }
        break;
      case 'leaveent': S.leaveEnt = { year: today().getFullYear() }; for (i = 0; i < LEAVE_T.length; i++) { S.leaveEnt[LEAVE_T[i][0]] = Math.max(Math.round(num(v[LEAVE_T[i][0]]) || 0), 0); } break;
      case 'prefs': S.settings.savingsTarget = num(v.savingsTarget) || 30; S.settings.expectedReturn = num(v.expectedReturn) === null ? 10 : num(v.expectedReturn); S.settings.weekend = v.weekend === '0' ? [0] : [0, 6]; break;
      case 'profile': S.profile.name = v.name.trim(); break;
      case 'update':
        var ch = 0, setv = function (o, key, val) { if (val !== null && val !== undefined && o[key] !== val) { o[key] = val; ch++; } };
        for (k in v) {
          if (!v.hasOwnProperty(k) || k.indexOf('__unit') > 0 || v[k] === '') { continue; }
          var fe = f.elements[k], fu = f.elements[k + '__unit'];
          if (fe && fe.value === fe.defaultValue && (!fu || fu.selectedIndex === -1 || fu.options[fu.selectedIndex].defaultSelected)) { continue; }
          if (v[k] === 'invalid') { toast('Check the amount format (e.g. 1.5L, 5K)'); return; }
          var pre = k.slice(0, 2), rid = k.slice(2), pv = toPaise(v[k]);
          if (pre === 'i_') { setv(byId(S.income, rid), 'amount', pv); }
          else if (pre === 'a_') { setv(byId(S.assets, rid), 'value', pv); }
          else if (pre === 'c_') { setv(byId(S.liabilities, rid), 'outstanding', pv); }
          else if (pre === 'e_') { setv(byId(S.liabilities, rid), 'emi', pv); }
          else if (pre === 'r_') { setv(byId(S.liabilities, rid), 'ratePct', num(v[k])); }
          else if (pre === 'x_') { setv(byId(S.expenses, rid), 'amount', pv); }
        }
        if (v.newinc && toPaise(v.newinc)) { S.income.push({ id: uid(), name: 'Salary', source: 'Salary', frequency: 'monthly', amount: toPaise(v.newinc), date: C.toISO(today()) }); ch++; }
        if (v.newbank && toPaise(v.newbank) !== null) { S.assets.push({ id: uid(), name: 'Savings account', type: 'Bank', value: toPaise(v.newbank), emergency: false }); ch++; }
        save(); closeSheet(); render(); toast(ch ? ch + ' value' + (ch === 1 ? '' : 's') + ' updated — plan recalculated' : 'No changes'); return;
      case 'pin':
        if (!/^\d{4,6}$/.test(v.pin) || v.pin !== v.pin2) { toast('PINs must match and be 4–6 digits'); return; }
        hashPin(v.pin, function (hsh) { S.settings.pinHash = hsh; save(); closeSheet(); render(); toast('App lock on'); }); return;
      case 'unlock':
        hashPin(v.pin, function (hsh) { if (hsh === S.settings.pinHash) { unlocked = true; render(); } else { document.getElementById('lockmsg').textContent = 'Wrong PIN'; f.elements.pin.value = ''; } }); return;
      case 'ask': ask(v.q); return;
      case 'pdfpw': closeSheet(); if (pendingPdf) { loadPdfJs(function (lib) { readPdf(lib, pendingPdf.data.slice(0), v.pw); }); } return;
      case 'ob': obCollect(); if (ob.step >= 6) { finishOnboarding(); } else { ob.step++; render(); } return;
    }
  } catch (err) { if (err === 'invalid') { return; } throw err; }
  save(); closeSheet(); render();
});

applyTheme();
render();
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
}
