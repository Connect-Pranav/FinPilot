/* FinPilot web — screens. ES5 only. */
var nav = { tab: 'home', push: null, pushArg: null, seg: { money: 'overview', planner: 'calendar', purchases: 'wishlist', inv: 'portfolio' }, cal: null, scroll: {} };
var EXP_CATS = ['Housing', 'Food', 'Transport', 'Utilities', 'Shopping', 'Travel', 'Health', 'Education', 'Entertainment', 'Insurance', 'Investments', 'Other'];
var INC_SRC = ['Salary', 'Bonus', 'Freelance', 'Business', 'Rental', 'Other'];
var ASSET_T = [['Bank', 'Bank balance'], ['Cash', 'Cash'], ['FD', 'Fixed deposit'], ['MF', 'Mutual funds'], ['Stocks', 'Stocks'], ['EPF', 'EPF'], ['PPF', 'PPF'], ['Gold', 'Gold'], ['Property', 'Property'], ['Other', 'Other asset']];
var LIAB_T = [['creditCard', 'Credit card'], ['personalLoan', 'Personal loan'], ['homeLoan', 'Home loan'], ['vehicleLoan', 'Vehicle loan'], ['educationLoan', 'Education loan'], ['other', 'Other liability']];
var INV_T = ['Mutual fund', 'Stocks', 'Fixed deposit', 'PPF', 'EPF', 'NPS', 'Gold', 'Other'];
var PUR_CATS = ['Electronics', 'Travel', 'Home', 'Personal', 'Lifestyle', 'Vehicle', 'Education', 'Other'];
var PUR_ST = [['wishlist', 'Wishlist'], ['planning', 'Planning'], ['saving', 'Saving'], ['ready', 'Ready to buy'], ['purchased', 'Purchased'], ['cancelled', 'Cancelled']];
var LEAVE_T = [['annual', 'Annual'], ['casual', 'Casual'], ['sick', 'Sick'], ['earned', 'Earned'], ['other', 'Other']];
function labelOf(pairs, v) { var i; for (i = 0; i < pairs.length; i++) { if (pairs[i][0] === v) { return pairs[i][1]; } } return v; }

/* ---------- derived metrics: single source for every screen ---------- */
function metrics(ref) {
  // Single source of truth for every screen (see js/brain.js → buildData, which calls FPCalc).
  return FPBrain.buildData(S, ref || today());
}
function affCtx(m) { return { income: m.inc, surplus: m.surplus, liquid: m.liquid, emergencyFund: m.ef, essentialMonthly: m.essential, cardOutstanding: m.cardOut, creditUtil: m.cardUtil, goalContrib: m.goalContrib }; }
function snapshot(m) {
  if (!S.profile.onboarded || !m.hasData) { return; }
  var k = C.monthKey(today());
  if (S.snapshots[k] !== m.nw) { S.snapshots[k] = m.nw; save(); }
}
function nwChange(m) {
  var y = today().getFullYear(), keys = [], k;
  for (k in S.snapshots) { if (S.snapshots.hasOwnProperty(k) && k.slice(0, 4) === String(y)) { keys.push(k); } }
  keys.sort();
  if (!keys.length || keys[0] === C.monthKey(today())) { return { text: 'Tracking from ' + MONTHS[today().getMonth()], cls: 'cap' }; }
  var base = S.snapshots[keys[0]], diff = m.nw - base;
  var p = base !== 0 ? diff / Math.abs(base) * 100 : null;
  var lbl = keys[0].slice(5) === '01' ? 'YTD' : 'since ' + MONTHS[+keys[0].slice(5) - 1];
  return { text: (diff >= 0 ? '↑ ' : '↓ ') + (p === null ? fmt(Math.abs(diff)) : Math.abs(p).toFixed(1) + '%') + ' ' + lbl, cls: diff >= 0 ? 'pos' : 'neg' };
}
function greeting() { var h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; }

/* ---------- notifications (in-app) ---------- */
var NOTIFY_MAP = { over: 'budget', near: 'budget', pur: 'purchase', due7: 'sip', goal: 'goal', monthly: 'review', unusual: 'budget', trend: 'budget', subs: 'budget' };
function insightList(m) {
  var all = FPBrain.insights(S, m, today()), out = [], i, n = S.settings.notify;
  for (i = 0; i < all.length; i++) {
    var x = all[i], cat = NOTIFY_MAP[x.id.split('-')[0]];
    if (cat && n[cat] === false) { continue; }
    if (S.insightState.dismissed[x.id]) { continue; }
    out.push(x);
  }
  return out;
}
var LEVEL_IC = { important: 'alert', watch: 'chart', info: 'spark' };
var LEVEL_COL = { important: '#FFB4A8', watch: '#F3C97A', info: '#C8DFF1' };
function alertsList(m) {
  var all = insightList(m), out = [], i;
  for (i = 0; i < all.length; i++) { if (all[i].level !== 'info') { out.push({ ic: LEVEL_IC[all[i].level], t: all[i].title, s: all[i].detail, act: all[i].act, id: all[i].id, level: all[i].level }); } }
  return out;
}

/* ---------- shell ---------- */
function header(title, ic, color, extra) {
  return '<div class="hdr"><h1>' + (ic ? icon(ic, color) : '') + esc(title) + '</h1>' + (extra || '') +
    '<button class="iconbtn" data-act="bell" aria-label="Notifications">' + icon('bell') + (alertCount ? '<span class="badge-dot">' + alertCount + '</span>' : '') + '</button></div>';
}
function pushHeader(title) {
  return '<div class="hdr"><button class="iconbtn" data-act="pop" aria-label="Back">' + icon('back') + '</button><h1>' + esc(title) + '</h1></div>';
}
function segs(key, opts, cls) {
  var h = '<div class="seg ' + (cls || '') + '" role="tablist">', i;
  for (i = 0; i < opts.length; i++) { h += '<button role="tab" aria-selected="' + (nav.seg[key] === opts[i][0]) + '" class="' + (nav.seg[key] === opts[i][0] ? 'on' : '') + '" data-act="seg" data-k="' + key + '" data-v="' + opts[i][0] + '">' + opts[i][1] + '</button>'; }
  return h + '</div>';
}
function emptyState(title, text, act, btn) {
  return '<div class="card empty"><span class="hand">' + esc(title) + '</span><div class="lbl">' + esc(text) + '</div>' + (act ? '<button class="btn sm" style="margin-top:12px" data-act="' + act + '">' + esc(btn) + '</button>' : '') + '</div>';
}
var alertCount = 0;

/* ================= HOME ================= */
function screenHome(m) {
  var h = '<div class="hdr"><h1>' + icon('chart', '#EFC8DD') + '<span>FinPilot</span></h1>' +
    '<button class="iconbtn" data-act="bell" aria-label="Notifications">' + icon('bell') + (alertCount ? '<span class="badge-dot">' + alertCount + '</span>' : '') + '</button>' +
    '<button class="iconbtn" data-act="push" data-v="settings" aria-label="Settings">' + icon('gear') + '</button></div>';
  h += '<div class="greet"><div><h2 class="tap" data-act="profile">' + greeting() + (S.profile.name ? ', ' + esc(S.profile.name) : '') + ' <span class="pen">✎</span></h2><p>Your Financial Life OS</p></div>' + doodleMountain() + '</div>';
  var order = S.settings.dash, i;
  for (i = 0; i < order.length; i++) {
    if (S.settings.dashHidden[order[i]]) { continue; }
    h += homeSection(order[i], m);
  }
  return h;
}
function homeSection(id, m) {
  var i;
  if (id === 'health') {
    var ch = nwChange(m), hs = m.health;
    return '<div class="card chalk c-pink"><div class="row sb"><div class="grow"><div class="lbl">Net Worth</div><div class="hero num" style="margin:4px 0">' + fmt(m.nw) + '</div>' +
      '<div class="' + ch.cls + '" style="font-size:13px;font-weight:600">' + ch.text + '</div>' +
      (S.profile.creditScore ? '<div class="cap" style="margin-top:6px">CIBIL ' + S.profile.creditScore + (S.profile.creditAsOf ? ' · ' + fdateShort(S.profile.creditAsOf) : '') + '</div>' : '') +
      '</div>' + ring(hs.score, null, 'Financial<br>Health', hs.used && hs.used < 100 ? 'partial data' : '') + '</div></div>';
  }
  if (id === 'overview') {
    var savings = m.ef; for (var gi = 0; gi < S.goals.length; gi++) { savings += S.goals[gi].current || 0; }
    return '<div class="sec-t"><span>Financial Overview</span><button class="chipbtn" data-act="update">✎ Update numbers</button></div><div class="metrics six">' +
      metric('Income', m.inc, 'mint', 'upd-income') + metric('Expenses', m.exp + m.emi, 'peach', 'go-exp') + metric('Available', m.liquid, 'sky', 'upd-assets') +
      metric('Savings', savings, 'lav', 'upd-assets') + metric('Debt', m.liab, 'pink', 'upd-debt') + metric('Net worth', m.nw, 'yellow', 'update') + '</div>';
  }
  if (id === 'brain') { return brainCard(m); }
  if (id === 'plan') { return planCard(m); }
  if (id === 'purchase') { return purchaseCard(m); }
  if (id === 'events') { return eventsCard(); }
  if (id === 'cashflow') {
    var per = S.settings.cashPeriod, data = cashSeries(per);
    return '<div class="card"><div class="row sb" style="margin-bottom:8px"><h3 style="margin:0">Cash Flow</h3>' +
      '<div class="seg" style="margin:0;flex:none">' + [['weekly', 'Week'], ['monthly', '6M'], ['yearly', '12M']].map(function (p) { return '<button class="' + (per === p[0] ? 'on' : '') + '" data-act="cashper" data-v="' + p[0] + '" style="padding:5px 10px;min-height:28px;font-size:12px">' + p[1] + '</button>'; }).join('') + '</div></div>' +
      barChart(data.labels, data.series) + (data.note ? '<div class="note">' + data.note + '</div>' : '') + '</div>';
  }
  if (id === 'quick') {
    var lb = leaveBalance(), invT = 0, active = 0, pend = 0;
    for (i = 0; i < S.investments.length; i++) { invT += S.investments[i].current || 0; }
    for (i = 0; i < S.goals.length; i++) { if (S.goals[i].current < S.goals[i].target) { active++; } }
    for (i = 0; i < S.purchases.length; i++) { if (S.purchases[i].status !== 'purchased' && S.purchases[i].status !== 'cancelled') { pend++; } }
    return '<div class="sec-t"><span>Quick access</span></div><div class="quick">' +
      qtile('cal', '#F6EACD', 'Leaves', lb.total ? plural(lb.remaining, 'day') : 'Set up', 'go-planner') +
      qtile('bag', '#EFC8DD', 'Purchases', plural(pend, 'item'), 'go-purchases') +
      qtile('chart', '#C8DFF1', 'Investments', fmt(invT), 'go-inv') +
      qtile('target', '#D9CBEF', 'Goals', active + ' active', 'go-goals') + '</div><div class="quick" style="margin-top:8px">' +
      qtile('chart', '#C8E4D9', 'Budgets', budgetSummary(m), 'go-budgets') + qtile('card', '#F6D5C2', 'EMIs', fmt(m.emi) + '/mo', 'go-liab') +
      qtile('book', '#F6EACD', 'Reports', MONTHS[today().getMonth()], 'go-reports') + qtile('spark', '#EFC8DD', 'Credit', S.profile.creditScore ? 'CIBIL ' + S.profile.creditScore : 'Upload', 'go-credit') + '</div>' + freshness(m);
  }
  return '';
}
function qtile(ic, col, t, s, act) { return '<button class="qt" data-act="' + act + '">' + icon(ic, col) + '<b>' + t + '</b><span>' + s + '</span></button>'; }
function cashSeries(per) {
  var t = today(), labels = [], inc = [], exp = [], i, d, note = '';
  if (per === 'weekly') {
    // spend per week (dated entries; recurring monthly items count in the week of their day-of-month)
    for (i = 7; i >= 0; i--) {
      var ws = C.addDays(t, -t.getDay() - i * 7), we = C.addDays(ws, 6), s = 0, j, e, dd;
      for (j = 0; j < S.expenses.length; j++) {
        e = S.expenses[j]; dd = C.parseISO(e.date);
        if (e.recurring === 'monthly') {
          var occ = new Date(ws.getFullYear(), ws.getMonth(), Math.min(dd.getDate(), C.daysInMonth(ws.getFullYear(), ws.getMonth())));
          var occ2 = new Date(we.getFullYear(), we.getMonth(), Math.min(dd.getDate(), C.daysInMonth(we.getFullYear(), we.getMonth())));
          if ((occ >= ws && occ <= we && occ >= dd) || (occ2.getTime() !== occ.getTime() && occ2 >= ws && occ2 <= we && occ2 >= dd)) { s += e.amount; }
        } else if (dd >= ws && dd <= we) { s += e.amount; }
      }
      labels.push(ws.getDate() + '/' + (ws.getMonth() + 1)); exp.push(s);
    }
    return { labels: labels, series: [{ name: 'Spending', color: '#F6D5C2', values: exp }], note: 'Weekly view shows spending only; income is tracked monthly.' };
  }
  var n = per === 'yearly' ? 12 : 6, sur = [], first = null, q;
  for (q = 0; q < S.income.length; q++) { if (S.income[q].date && (!first || S.income[q].date < first)) { first = S.income[q].date; } }
  for (q = 0; q < S.expenses.length; q++) { if (S.expenses[q].date && (!first || S.expenses[q].date < first)) { first = S.expenses[q].date; } }
  if (first) { n = Math.max(1, Math.min(n, C.monthsBetween(C.parseISO(first.slice(0, 7) + '-01'), new Date(t.getFullYear(), t.getMonth(), 1)) + 1)); }
  for (i = n - 1; i >= 0; i--) {
    d = C.addMonths(new Date(t.getFullYear(), t.getMonth(), 1), -i);
    labels.push(per === 'yearly' ? MONTHS[d.getMonth()].charAt(0) : MONTHS[d.getMonth()]);
    var mi = C.monthlyIncome(S.income, d), me = C.monthlyExpenses(S.expenses, d) + C.totalEMI(S.liabilities);
    inc.push(mi); exp.push(me); sur.push(Math.max(mi - me, 0));
  }
  if (S.liabilities.length) { note = 'Spend includes your current EMIs.'; }
  if (n < (per === 'yearly' ? 12 : 6)) { note += (note ? ' ' : '') + 'History builds as you log months.'; }
  return { labels: labels, series: [{ name: 'Income', color: '#C8E4D9', values: inc }, { name: 'Spend', color: '#F6D5C2', values: exp }, { name: 'Surplus', color: '#D9CBEF', values: sur }], note: note };
}

/* ================= MONEY ================= */
function screenMoney(m) {
  var h = header('Money', 'money', '#C8DFF1') + segs('money', [['overview', 'Overview'], ['income', 'Income'], ['expenses', 'Spend'], ['budgets', 'Budgets'], ['liabilities', 'Debt & EMIs'], ['assets', 'Assets'], ['activity', 'Activity']]);
  var s = nav.seg.money;
  if (s === 'overview') { h += moneyOverview(m); }
  if (s === 'income') { h += moneyIncome(m); }
  if (s === 'expenses') { h += moneyExpenses(m); }
  if (s === 'budgets') { h += moneyBudgets(m); }
  if (s === 'assets') { h += moneyAssets(m); }
  if (s === 'liabilities') { h += moneyLiabs(m); }
  if (s === 'activity') { h += moneyActivity(); }
  return h;
}
function catParts(by) {
  var arr = [], k;
  for (k in by) { if (by.hasOwnProperty(k) && by[k] > 0) { arr.push({ k: k, v: by[k], c: CAT_COLORS[k] || '#9AA0A8' }); } }
  arr.sort(function (a, b) { return b.v - a.v; });
  if (arr.length > 5) { var o = 0, i; for (i = 4; i < arr.length; i++) { o += arr[i].v; } arr = arr.slice(0, 4); arr.push({ k: 'Others', v: o, c: '#9AA0A8' }); }
  return arr;
}
function moneyOverview(m) {
  var by = C.expensesByCategory(S.expenses, today()), parts = catParts(by), i, h = '<button class="btn sec block" data-act="update" style="margin-bottom:var(--gap)">✎ Update my numbers — salary, balances, card dues</button>';
  var legend = '';
  for (i = 0; i < parts.length; i++) { legend += '<div class="row sb" style="padding:3px 0;font-size:14px"><span><span class="dot" style="display:inline-block;background:' + parts[i].c + ';margin-right:8px"></span>' + esc(parts[i].k) + '</span><span class="num">' + pct(parts[i].v / m.exp * 100) + '</span></div>'; }
  h += '<div class="card"><div class="row" style="align-items:center">' + donut(parts, fmt(m.exp), 'Spent · ' + MONTHS[today().getMonth()]) + '<div class="grow">' + (legend || '<div class="cap">No spending logged this month.</div>') + '</div></div></div>';
  var bt = 0, bs = 0, k; for (k in S.budgets) { if (S.budgets.hasOwnProperty(k)) { bt += S.budgets[k] || 0; bs += by[k] || 0; } }
  var bu = C.budgetUtilisation(bs, bt);
  h += '<div class="card c-mint tap" data-act="budgets"><div class="row sb"><h3>Monthly Budget</h3>' + (bu === null ? '<span class="pill o">Set budgets</span>' : '<span class="mid">' + pct(bu) + '</span>') + '</div>' +
    '<div class="row sb" style="margin-bottom:8px"><span class="num">' + fmt(bt ? bs : m.exp) + (bt ? ' / ' + fmt(bt) : '') + '</span>' + (bu !== null && bu > 100 ? '<span class="warn" style="font-size:13px">Over by ' + fmt(bs - bt) + '</span>' : bt ? '<span class="cap">budgeted categories</span>' : '') + '</div>' + bar(bu, bu > 100 ? 'var(--peach)' : 'var(--mint)') + '</div>';
  h += '<div class="card"><div class="row sb"><h3>Savings Rate</h3><span class="pill o">Target ' + S.settings.savingsTarget + '%</span></div><div class="big ' + (m.rate !== null && m.rate < 0 ? 'neg' : '') + '" style="margin-bottom:8px">' + pct(m.rate) + '</div>' + bar(m.rate === null ? 0 : m.rate / S.settings.savingsTarget * 100, 'var(--lav)') +
    '<div class="note">Surplus after spending and EMIs ÷ income.' + (m.inc ? '' : ' Add income to calculate.') + '</div></div>';
  h += '<div class="card"><h3>Balance sheet</h3>' +
    '<div class="kv"><span>Total assets</span><span>' + fmt(m.assets) + '</span></div>' +
    '<div class="kv"><span>Total liabilities</span><span>' + fmt(m.liab) + '</span></div>' +
    '<div class="kv"><span><b>Net worth</b></span><span class="' + (m.nw < 0 ? 'neg' : 'pos') + '"><b>' + fmt(m.nw) + '</b></span></div>' +
    '<div class="kv"><span>Monthly cash flow</span><span>' + fmt(m.surplus) + '</span></div>' +
    '<div class="kv"><span>Emergency fund</span><span>' + fmt(m.ef) + (m.coverage !== null ? ' · ' + m.coverage.toFixed(1) + ' mo' : '') + '</span></div></div>';
  return h;
}
function moneyIncome(m) {
  var h = '<div class="card c-mint"><div class="lbl">Monthly income (' + MONTHS[today().getMonth()] + ')</div><div class="big pos">' + fmt(m.inc) + '</div></div>';
  if (!S.income.length) { return h + emptyState('No income yet', 'Add your salary and other sources. Recurring income counts every month.', 'add-income', 'Add income'); }
  h += '<div class="list">';
  var i, e;
  for (i = 0; i < S.income.length; i++) {
    e = S.income[i];
    h += '<div class="li" data-act="edit-income" data-id="' + e.id + '"><div class="chip-ic">' + icon('money', '#C8E4D9') + '</div><div class="grow"><div class="t trunc">' + esc(e.name || e.source) + '</div><div class="s">' + esc(e.source) + ' · ' + (e.frequency === 'once' ? 'One-time ' + fdateShort(e.date) : e.frequency) + '</div></div><div class="num">' + fmt(e.amount) + '</div></div>';
  }
  return h + '</div><div class="cap" style="margin:-4px 4px 10px">Tap any row to edit or delete ✎</div><button class="btn ghost block" data-act="add-income">+ Add income</button>';
}
function moneyExpenses(m) {
  var t = today(), by = C.expensesByCategory(S.expenses, t), h = '', i, k, rows = '';
  for (i = 0; i < EXP_CATS.length; i++) {
    k = EXP_CATS[i];
    if (!by[k] && !S.budgets[k]) { continue; }
    var u = C.budgetUtilisation(by[k] || 0, S.budgets[k]);
    rows += '<div style="padding:8px 0"><div class="row sb" style="font-size:14px"><span><span class="dot" style="display:inline-block;background:' + CAT_COLORS[k] + ';margin-right:8px"></span>' + k + '</span><span class="num">' + fmt(by[k] || 0) + (S.budgets[k] ? ' <span class="cap">/ ' + fmt(S.budgets[k]) + '</span>' : '') + '</span></div>' +
      (S.budgets[k] ? '<div style="margin-top:6px">' + bar(u, u > 100 ? 'var(--peach)' : CAT_COLORS[k]) + '</div>' : '') + '</div>';
  }
  h += '<div class="card"><div class="row sb"><h3 style="margin:0">' + monthLabel(t) + '</h3><span class="row" style="gap:6px"><button class="btn sm sec" data-act="stmt-import">Import statement</button><button class="btn sm sec" data-act="budgets">Budgets</button></span></div>' + (rows || '<div class="cap" style="padding-top:8px">No spending this month yet.</div>') + '</div>';
  // 6-month trend
  var labels = [], vals = [];
  for (i = 5; i >= 0; i--) { var d = C.addMonths(new Date(t.getFullYear(), t.getMonth(), 1), -i); labels.push(MONTHS[d.getMonth()]); vals.push(C.monthlyExpenses(S.expenses, d)); }
  h += '<div class="card"><h3>Monthly trend</h3>' + barChart(labels, [{ name: 'Spending', color: '#F6D5C2', values: vals }], 120) + '</div>';
  var list = S.expenses.slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; });
  if (!list.length) { return h + emptyState('Nothing logged', 'Log expenses as they happen, or add recurring ones like rent.', 'add-expense', 'Add expense'); }
  h += '<div class="sec-t"><span>Entries</span><span class="cap">' + list.length + '</span></div><div class="list">';
  for (i = 0; i < Math.min(list.length, 40); i++) {
    var e = list[i];
    h += '<div class="li" data-act="edit-expense" data-id="' + e.id + '"><span class="dot" style="background:' + (CAT_COLORS[e.category] || '#999') + '"></span><div class="grow"><div class="t trunc">' + esc(e.note || e.category) + '</div><div class="s">' + esc(e.category) + ' · ' + (e.recurring === 'monthly' ? 'Monthly from ' + fdateShort(e.date) : fdate(e.date)) + '</div></div><div class="num">' + fmt(e.amount) + '</div></div>';
  }
  return h + '</div>';
}
function moneyAssets(m) {
  var h = '<div class="card c-sky"><div class="row sb"><div><div class="lbl">Assets incl. investments</div><div class="big">' + fmt(m.assets) + '</div></div><div style="text-align:right"><div class="lbl">Emergency fund</div><div class="mid">' + fmt(m.ef) + '</div></div></div></div>';
  if (!S.assets.length) { return h + emptyState('No assets yet', 'Add bank balances, FDs, EPF, gold, property. Mark one as your emergency fund.', 'add-asset', 'Add asset'); }
  h += '<div class="list">';
  var i, a;
  for (i = 0; i < S.assets.length; i++) {
    a = S.assets[i];
    h += '<div class="li" data-act="edit-asset" data-id="' + a.id + '"><div class="chip-ic">' + icon(a.type === 'Bank' ? 'bank' : a.type === 'Property' ? 'home' : 'box', '#C8DFF1') + '</div><div class="grow"><div class="t trunc">' + esc(a.name) + '</div><div class="s">' + esc(labelOf(ASSET_T, a.type)) + (a.emergency ? ' · Emergency fund' : '') + '</div></div><div class="num">' + fmt(a.value) + '</div></div>';
  }
  return h + '</div><button class="btn ghost block" data-act="add-asset">+ Add asset</button><div class="note">Investments are tracked separately under Home → Investments and included in totals.</div>';
}
function moneyLiabs(m) {
  var h = '<div class="card c-peach"><div class="row sb"><div><div class="lbl">Total outstanding</div><div class="big">' + fmt(m.liab) + '</div></div><div style="text-align:right"><div class="lbl">EMIs / month</div><div class="mid">' + fmt(m.emi) + '</div></div></div>' +
    (m.cardUtil !== null ? '<div style="margin-top:12px"><div class="row sb lbl"><span>Card utilisation</span><span class="num ' + (m.cardUtil >= 30 ? 'warn' : '') + '">' + pct(m.cardUtil, 1) + '</span></div><div style="margin-top:6px">' + bar(m.cardUtil, m.cardUtil >= 30 ? 'var(--peach)' : 'var(--mint)') + '</div></div>' : '') + '</div>';
  h += '<div class="card c-sky tap" data-act="go-credit"><div class="row">' + icon('card', '#C8DFF1') + '<div class="grow"><b>Credit Health</b><div class="cap">' + (S.credit ? 'CIBIL ' + S.credit.score + ' · ' + (S.credit.reportDate ? fdate(S.credit.reportDate) : '') + ' · action plan' : 'Upload your CIBIL PDF for score factors and a plan') + '</div></div>' + icon('chev', '#868B94', 18) + '</div></div>';
  if (!S.liabilities.length) { return h + emptyState('No liabilities', 'Add cards and loans, or upload your CIBIL report PDF in Credit Health.', 'add-liab', 'Add liability'); }
  var sorted = S.liabilities.slice().sort(function (a, b) { return (b.outstanding || 0) - (a.outstanding || 0); }), i, l;
  h += '<div class="list">';
  for (i = 0; i < sorted.length; i++) {
    l = sorted[i];
    var util = l.kind === 'creditCard' && l.limit ? l.outstanding / l.limit * 100 : null;
    h += '<div class="li" data-act="liab" data-id="' + l.id + '" style="flex-wrap:wrap"><div class="chip-ic">' + icon(l.kind === 'creditCard' ? 'card' : 'bank', '#F6D5C2') + '</div><div class="grow"><div class="t trunc">' + esc(l.name) + '</div><div class="s">' + esc(labelOf(LIAB_T, l.kind)) + (l.ratePct ? ' · ' + l.ratePct + '%' : '') + (l.emi ? ' · EMI ' + fmt(l.emi) : '') + '</div></div><div class="num">' + fmt(l.outstanding) + '</div>' +
      (util !== null ? '<div style="flex-basis:100%;padding-left:50px">' + bar(util, util >= 30 ? 'var(--peach)' : 'var(--mint)') + '<div class="cap" style="margin-top:3px">' + pct(util) + ' of ' + fmt(l.limit) + '</div></div>' : '') + '</div>';
  }
  return h + '</div><button class="btn ghost block" data-act="add-liab">+ Add liability</button>';
}
function moneyActivity() {
  var all = [], i;
  for (i = 0; i < S.expenses.length; i++) { all.push({ d: S.expenses[i].date, t: S.expenses[i].note || S.expenses[i].category, s: S.expenses[i].category + (S.expenses[i].recurring === 'monthly' ? ' · recurring' : ''), a: -S.expenses[i].amount, act: 'edit-expense', id: S.expenses[i].id }); }
  for (i = 0; i < S.income.length; i++) { all.push({ d: S.income[i].date, t: S.income[i].name || S.income[i].source, s: S.income[i].source + ' · ' + S.income[i].frequency, a: S.income[i].amount, act: 'edit-income', id: S.income[i].id }); }
  var imp = '<div class="card c-sky tap" data-act="stmt-import"><div class="row">' + icon('bank', '#C8DFF1') + '<div class="grow"><b>Import bank statement</b><div class="cap">CSV or PDF from net banking. Read on this device, auto-categorised, duplicates skipped.</div></div>' + icon('chev', '#868B94', 18) + '</div></div>';
  if (!all.length) { return imp + emptyState('No activity', 'Import a statement or add income and expenses.', 'add-expense', 'Add expense'); }
  all.sort(function (a, b) { return a.d < b.d ? 1 : -1; });
  var h = imp + '<div class="list">';
  for (i = 0; i < Math.min(all.length, 60); i++) {
    h += '<div class="li" data-act="' + all[i].act + '" data-id="' + all[i].id + '"><div class="grow"><div class="t trunc">' + esc(all[i].t) + '</div><div class="s">' + fdate(all[i].d) + ' · ' + esc(all[i].s) + '</div></div><div class="num ' + (all[i].a > 0 ? 'pos' : '') + '">' + (all[i].a > 0 ? '+' : '') + fmt(all[i].a) + '</div></div>';
  }
  return h + '</div>';
}

/* ================= PLANNER ================= */
function leaveBalance() {
  var e = S.leaveEnt, y = today().getFullYear(), total = 0, used = 0, pending = 0, i, k, t = C.toISO(today()), per = {};
  for (i = 0; i < LEAVE_T.length; i++) { k = LEAVE_T[i][0]; per[k] = { ent: e.year === y ? (e[k] || 0) : 0, used: 0, pending: 0 }; total += per[k].ent; }
  for (i = 0; i < S.leaves.length; i++) {
    var l = S.leaves[i];
    if (l.date.slice(0, 4) !== String(y)) { continue; }
    var b = per[l.type] || per.other;
    if (l.date < t) { b.used++; used++; } else { b.pending++; pending++; }
  }
  return { total: total, used: used, pending: pending, remaining: total - used - pending, per: per };
}
function screenPlanner(m) {
  var h = header('Leave Planner', 'cal', '#F6EACD') + segs('planner', [['calendar', 'Calendar'], ['balance', 'Balance'], ['ideas', 'Ideas']], 'yellow');
  if (nav.seg.planner === 'calendar') { h += plannerCal(); }
  if (nav.seg.planner === 'balance') { h += plannerBalance(); }
  if (nav.seg.planner === 'ideas') { h += plannerIdeas(); }
  return h;
}
function dayMaps() {
  var lv = {}, hol = {}, trip = {}, rem = {}, i, d, e;
  for (i = 0; i < S.leaves.length; i++) { lv[S.leaves[i].date] = S.leaves[i]; }
  for (i = 0; i < S.holidays.length; i++) { hol[S.holidays[i].date] = S.holidays[i]; }
  for (i = 0; i < S.trips.length; i++) {
    d = C.parseISO(S.trips[i].start); e = C.parseISO(S.trips[i].end || S.trips[i].start);
    while (d <= e) { trip[C.toISO(d)] = S.trips[i]; d = C.addDays(d, 1); }
  }
  for (i = 0; i < S.reminders.length; i++) { rem[S.reminders[i].date] = S.reminders[i]; }
  return { lv: lv, hol: hol, trip: trip, rem: rem };
}
function plannerCal() {
  if (!nav.cal) { nav.cal = new Date(today().getFullYear(), today().getMonth(), 1); }
  var c = nav.cal, y = c.getFullYear(), mo = c.getMonth(), dm = dayMaps(), wk = S.settings.weekend, tISO = C.toISO(today());
  var h = '<div class="card c-yellow"><div class="row sb" style="margin-bottom:10px"><button class="iconbtn" data-act="calnav" data-v="-1" aria-label="Previous month">' + icon('back') + '</button><div class="mid">' + monthLabel(c) + '</div><button class="iconbtn" data-act="calnav" data-v="1" aria-label="Next month">' + icon('chev') + '</button></div><div class="cal">';
  var i;
  for (i = 0; i < 7; i++) { h += '<div class="dh">' + DAYS[i] + '</div>'; }
  var first = new Date(y, mo, 1).getDay(), n = C.daysInMonth(y, mo);
  for (i = 0; i < first; i++) { h += '<div></div>'; }
  for (i = 1; i <= n; i++) {
    var iso = y + '-' + (mo < 9 ? '0' : '') + (mo + 1) + '-' + (i < 10 ? '0' : '') + i, dow = (first + i - 1) % 7, cls = 'd';
    if (wk.indexOf(dow) >= 0) { cls += ' we'; }
    if (iso === tISO) { cls += ' today'; }
    if (dm.hol[iso]) { cls += ' hol'; }
    if (dm.lv[iso]) {
      cls += ' lv' + (iso >= tISO ? ' pend' : '');
      var prev = C.toISO(C.addDays(C.parseISO(iso), -1)), next = C.toISO(C.addDays(C.parseISO(iso), 1));
      if (!dm.lv[prev] || dow === 0) { cls += ' ls'; }
      if (!dm.lv[next] || dow === 6) { cls += ' le'; }
    }
    if (dm.trip[iso]) { cls += ' trip'; } else if (dm.rem[iso]) { cls += ' rem'; }
    var aria = fdate(iso) + (dm.hol[iso] ? ', holiday ' + dm.hol[iso].name : '') + (dm.lv[iso] ? ', leave' : '') + (dm.trip[iso] ? ', trip' : '');
    h += '<div class="' + cls + '" data-act="day" data-v="' + iso + '" role="button" aria-label="' + esc(aria) + '"><span>' + i + '</span></div>';
  }
  h += '</div><div class="legend"><span><i style="background:var(--mint)"></i>Leave</span><span><i style="background:rgba(200,228,217,.4)"></i>Planned</span><span><i style="background:var(--pink)"></i>Holiday</span><span><i style="background:var(--sky)"></i>Trip</span><span><i style="background:var(--yellow)"></i>Reminder</span></div></div>';
  // upcoming
  var up = [], t = tISO, k;
  for (i = 0; i < S.holidays.length; i++) { if (S.holidays[i].date >= t) { up.push({ d: S.holidays[i].date, t: S.holidays[i].name, s: 'Holiday', c: 'var(--pink)' }); } }
  for (i = 0; i < S.trips.length; i++) { if ((S.trips[i].end || S.trips[i].start) >= t) { up.push({ d: S.trips[i].start, t: S.trips[i].name, s: 'Trip' + (S.trips[i].budget ? ' · ' + fmt(S.trips[i].budget) : ''), c: 'var(--sky)' }); } }
  for (i = 0; i < S.reminders.length; i++) { if (S.reminders[i].date >= t) { up.push({ d: S.reminders[i].date, t: S.reminders[i].text, s: 'Reminder', c: 'var(--yellow)' }); } }
  for (i = 0; i < S.leaves.length; i++) { if (S.leaves[i].date >= t) { up.push({ d: S.leaves[i].date, t: labelOf(LEAVE_T, S.leaves[i].type) + ' leave', s: S.leaves[i].note || 'Planned', c: 'var(--mint)' }); } }
  up.sort(function (a, b) { return a.d < b.d ? -1 : 1; });
  if (up.length) {
    h += '<div class="sec-t"><span>Coming up</span></div><div class="list">';
    for (k = 0; k < Math.min(up.length, 6); k++) { h += '<div class="li" data-act="day" data-v="' + up[k].d + '"><span class="dot" style="background:' + up[k].c + '"></span><div class="grow"><div class="t trunc">' + esc(up[k].t) + '</div><div class="s">' + esc(up[k].s) + '</div></div><div class="cap">' + fdateShort(up[k].d) + '</div></div>'; }
    h += '</div>';
  } else { h += '<div class="note" style="text-align:center">Tap any date to mark leave, a holiday, a trip or a reminder.</div>'; }
  return h;
}
function plannerBalance() {
  var b = leaveBalance(), i, k, h;
  h = '<div class="card c-yellow"><div class="row sb"><div><div class="lbl">Remaining ' + today().getFullYear() + '</div><div class="hero">' + b.remaining + '<span class="lbl" style="font-size:15px"> / ' + b.total + ' days</span></div></div>' +
    '<div style="text-align:right"><div class="cap">Used ' + b.used + '</div><div class="cap">Planned ' + b.pending + '</div></div></div>' + (b.total ? '<div style="margin-top:10px">' + bar((b.used + b.pending) / b.total * 100, 'var(--yellow)') + '</div>' : '') + '</div>';
  h += '<div class="list">';
  for (i = 0; i < LEAVE_T.length; i++) {
    k = LEAVE_T[i][0]; var p = b.per[k];
    if (!p.ent && !p.used && !p.pending) { continue; }
    h += '<div class="li" style="cursor:default;flex-wrap:wrap"><div class="grow"><div class="t">' + LEAVE_T[i][1] + '</div><div class="s">Used ' + p.used + ' · Planned ' + p.pending + '</div></div><div class="mid">' + (p.ent - p.used - p.pending) + '<span class="cap"> / ' + p.ent + '</span></div></div>';
  }
  h += '</div><button class="btn sec block" data-act="leave-ent">Edit leave entitlement</button>';
  if (!b.total) { h += '<div class="note">Set your yearly entitlement to track balance. Leave you mark on the calendar counts automatically.</div>'; }
  return h;
}
function plannerIdeas() {
  var b = leaveBalance(), t = today(), maxL = Math.max(0, Math.min(2, b.total ? b.remaining : 2));
  var taken = [], q; for (q = 0; q < S.leaves.length; q++) { taken.push(S.leaves[q].date); }
  var sug = C.longWeekends(S.holidays, S.settings.weekend, t, C.addMonths(t, 12), maxL, taken), h = '', i;
  if (!S.holidays.length) {
    return emptyState('No holidays yet', 'FinPilot doesn’t guess your company holidays. Add your holiday list to get long-weekend ideas.', 'add-holiday', 'Add holiday') +
      '<button class="btn ghost block" data-act="nat-hol">+ Add fixed national holidays (26 Jan, 15 Aug, 2 Oct)</button>';
  }
  if (!sug.length) { h += '<div class="card"><div class="lbl">No long-weekend opportunities found in the next 12 months with ' + plural(maxL, 'leave day') + ' or fewer.</div></div>'; }
  for (i = 0; i < sug.length; i++) {
    var s = sug[i];
    h += '<div class="card c-mint"><div class="row">' + icon('palm', '#C8E4D9', 40) + '<div class="grow"><div class="row sb"><b>' + esc(s.holiday) + '</b><span class="pill">' + s.days + '-day break</span></div>' +
      '<div class="lbl" style="margin-top:4px">' + fdateShort(s.start) + ' – ' + fdateShort(s.end) + ' · ' + (s.leave.length ? 'take leave on ' + s.leave.map(fdateShort).join(', ') : 'no leave needed') + '</div>' +
      '<div class="note">' + s.days + ' consecutive days off = ' + (s.days - s.leave.length) + ' weekend/holiday/already-booked days + ' + plural(s.leave.length, 'new leave day') + '.</div>' +
      (s.leave.length ? '<button class="btn sm" style="margin-top:8px" data-act="plan-lw" data-v="' + s.leave.join(',') + '">Add to calendar as planned</button>' : '') + '</div></div></div>';
  }
  h += '<div class="note" style="margin-bottom:12px">Planned leave is only marked in FinPilot — nothing is submitted to your employer.</div>';
  h += '<div class="sec-t"><span>Holidays</span><button class="btn sm sec" data-act="add-holiday">+ Add</button></div><div class="list">';
  var hs = S.holidays.slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; });
  for (i = 0; i < hs.length; i++) { h += '<div class="li" data-act="del-holiday" data-id="' + hs[i].id + '"><span class="dot" style="background:var(--pink)"></span><div class="grow"><div class="t">' + esc(hs[i].name) + '</div><div class="s">' + fdate(hs[i].date) + ' · ' + DAYS[C.parseISO(hs[i].date).getDay()] + '</div></div>' + icon('trash', '#868B94', 18) + '</div>'; }
  return h + '</div><button class="btn ghost block" data-act="nat-hol">+ Add fixed national holidays</button>';
}

/* ================= PURCHASES ================= */
/* ================= INVESTMENTS & GOALS (pushed) ================= */
function screenInvest(m) {
  var h = pushHeader('Investments') + segs('inv', [['portfolio', 'Portfolio'], ['sip', 'SIP'], ['goals', 'Goals'], ['tools', 'Calculators']]), s = nav.seg.inv, i;
  if (s === 'portfolio') {
    var inv = 0, cur = 0, by = {};
    for (i = 0; i < S.investments.length; i++) { inv += S.investments[i].invested || 0; cur += S.investments[i].current || 0; by[S.investments[i].type] = (by[S.investments[i].type] || 0) + (S.investments[i].current || 0); }
    var ar = C.absoluteReturn(inv, cur);
    h += '<div class="card c-sky"><div class="lbl">Current value</div><div class="hero">' + fmt(cur) + '</div><div class="' + (ar === null ? 'cap' : ar >= 0 ? 'pos' : 'neg') + '" style="font-weight:600;font-size:13px">' + (ar === null ? 'Add investments to see returns' : (ar >= 0 ? '↑ ' : '↓ ') + pct(Math.abs(ar), 1) + ' · ' + fmt(cur - inv) + ' on ' + fmt(inv) + ' invested') + '</div>';
    var k;
    h +='<div class="note">Values are what you enter — FinPilot does not fetch live market prices.</div></div>';
    var parts = [], ci = 0;
    for (k in by) { if (by.hasOwnProperty(k) && by[k] > 0) { parts.push({ k: k, v: by[k], c: PASTELS[ci++ % PASTELS.length] }); } }
    if (parts.length) {
      var lg = '';
      for (i = 0; i < parts.length; i++) { lg += '<div class="row sb" style="padding:3px 0;font-size:14px"><span><span class="dot" style="display:inline-block;background:' + parts[i].c + ';margin-right:8px"></span>' + esc(parts[i].k) + '</span><span class="num">' + pct(parts[i].v / cur * 100) + '</span></div>'; }
      h += '<div class="card"><h3>Allocation</h3><div class="row">' + donut(parts, fmt(cur), 'Portfolio') + '<div class="grow">' + lg + '</div></div></div>';
    }
    if (!S.investments.length) { return h + emptyState('No investments yet', 'Track mutual funds, stocks, FDs, PPF, EPF, NPS and gold manually.', 'add-inv', 'Add investment'); }
    h += '<div class="list">';
    for (i = 0; i < S.investments.length; i++) {
      var v = S.investments[i], r = C.absoluteReturn(v.invested, v.current);
      h += '<div class="li" data-act="edit-inv" data-id="' + v.id + '"><div class="grow"><div class="t trunc">' + esc(v.name) + '</div><div class="s">' + esc(v.type) + ' · invested ' + fmt(v.invested) + '</div></div><div style="text-align:right"><div class="num">' + fmt(v.current) + '</div><div class="cap ' + (r !== null && r >= 0 ? 'pos' : 'neg') + '">' + (r === null ? '' : (r >= 0 ? '+' : '') + pct(r, 1)) + '</div></div></div>';
    }
    return h + '</div><button class="btn ghost block" data-act="add-inv">+ Add investment</button>';
  }
  if (s === 'sip') {
    var tot = 0; for (i = 0; i < S.sips.length; i++) { tot += S.sips[i].amount; }
    h += '<div class="card c-sky"><div class="row sb"><div><div class="lbl">Monthly SIPs</div><div class="big">' + fmt(tot) + '</div></div><div class="cap" style="text-align:right">' + plural(S.sips.length, 'SIP') + '</div></div></div>';
    if (!S.sips.length) { return h + emptyState('No SIPs yet', 'Record each SIP with its amount, start date and an expected-return assumption.', 'add-sip', 'Add SIP'); }
    for (i = 0; i < S.sips.length; i++) {
      var sp = S.sips[i], mo = Math.max(C.monthsBetween(C.parseISO(sp.startDate), today()) + 1, 0), g = sp.goalId ? byId(S.goals, sp.goalId) : null;
      h += '<div class="card tap" data-act="edit-sip" data-id="' + sp.id + '"><div class="row sb"><b>' + esc(sp.name) + '</b><span class="mid">' + fmt(sp.amount) + '<span class="cap">/mo</span></span></div>' +
        '<div class="cap">Since ' + fdate(sp.startDate) + ' · ~' + fmt(sp.amount * mo) + ' contributed' + (g ? ' · for ' + esc(g.name) : '') + '</div>' +
        '<div class="kv" style="margin-top:8px"><span>Est. value in 5 yrs @' + sp.ratePct + '%</span><span>' + fmt(C.sipFutureValue(sp.amount, sp.ratePct, 60)) + '</span></div>' +
        '<div class="kv"><span>Est. value in 10 yrs @' + sp.ratePct + '%</span><span>' + fmt(C.sipFutureValue(sp.amount, sp.ratePct, 120)) + '</span></div></div>';
    }
    return h + '<button class="btn ghost block" data-act="add-sip">+ Add SIP</button><div class="note">Projections are estimates using your assumed return, not guaranteed.</div>';
  }
  if (s === 'goals') { return h + goalsList(); }
  return h + calculators();
}
function goalsList() {
  var h = '', i;
  if (!S.goals.length) { return emptyState('No goals yet', 'Emergency fund, home, car, travel, retirement — set a target and date.', 'add-goal', 'Add goal'); }
  for (i = 0; i < S.goals.length; i++) {
    var g = S.goals[i], pr = C.goalProgress(g.current, g.target), pj = C.goalProjection(g, today(), g.ratePct || 0);
    h += '<div class="card tap c-pink" data-act="edit-goal" data-id="' + g.id + '"><div class="row">' + icon('target', '#EFC8DD', 30) + '<div class="grow"><div class="row sb"><b>' + esc(g.name) + '</b><span class="mid">' + pct(pr) + '</span></div>' +
      '<div class="cap num">' + fmt(g.current) + ' / ' + fmt(g.target) + (g.targetDate ? ' · by ' + fdateShort(g.targetDate) + ' ' + g.targetDate.slice(0, 4) : '') + '</div></div></div>' +
      '<div style="margin:10px 0 6px">' + bar(pr, 'var(--pink)') + '</div>' +
      (pj.required !== null ? '<div class="kv"><span>Needed per month</span><span>' + fmt(pj.required) + '</span></div>' : '') +
      '<div class="kv"><span>You plan</span><span>' + fmt(g.monthly || 0) + '/mo</span></div>' +
      (g.targetDate ? '<div class="kv"><span>Projected by target date</span><span>' + fmt(pj.projected) + '</span></div>' : '') +
      (pj.shortfall > 0 && g.targetDate ? '<div class="kv"><span>Shortfall</span><span class="warn">' + fmt(pj.shortfall) + '</span></div>' : '') +
      '<div class="kv"><span>Expected completion</span><span>' + (pj.eta === null ? 'Set a monthly amount' : pj.eta === 0 ? 'Reached' : monthLabel(C.addMonths(today(), pj.eta))) + '</span></div></div>';
  }
  return h + '<button class="btn ghost block" data-act="add-goal">+ Add goal</button><div class="note">Projections use each goal’s assumed return (0% if not set). Estimates, not guarantees.</div>';
}
function calculators() {
  return '<div class="card"><h3>SIP calculator</h3><form data-calc="sip"><div class="fld2">' + fld('Monthly (₹)', 'a', 10000, 'number') + fld('Return % (est.)', 'r', S.settings.expectedReturn, 'number') + '</div>' + fld('Years', 'y', 10, 'number') + '</form><div class="mid" data-out="sip"></div></div>' +
    '<div class="card"><h3>EMI calculator</h3><form data-calc="emi"><div class="fld2">' + fld('Loan (₹)', 'p', 500000, 'number') + fld('Rate %', 'r', 10.5, 'number') + '</div>' + fld('Months', 'n', 60, 'number') + '</form><div class="mid" data-out="emi"></div></div>' +
    '<div class="card"><h3>Lump sum</h3><form data-calc="lump"><div class="fld2">' + fld('Amount (₹)', 'a', 100000, 'number') + fld('Return % (est.)', 'r', S.settings.expectedReturn, 'number') + '</div>' + fld('Years', 'y', 10, 'number') + '</form><div class="mid" data-out="lump"></div></div>' +
    '<div class="card"><h3>CAGR</h3><form data-calc="cagr"><div class="fld2">' + fld('Start value (₹)', 's', 100000, 'number') + fld('End value (₹)', 'e', 200000, 'number') + '</div>' + fld('Years', 'y', 5, 'number') + '</form><div class="mid" data-out="cagr"></div></div>';
}
function runCalcs(root) {
  var forms = root.querySelectorAll('form[data-calc]'), i;
  for (i = 0; i < forms.length; i++) {
    (function (f) {
      function go() {
        var v = formVals(f), k = f.getAttribute('data-calc'), out = root.querySelector('[data-out="' + k + '"]'), txt = '';
        if (k === 'sip') { var n = Math.round(+v.y * 12), fv = C.sipFutureValue(toPaise(v.a) || 0, +v.r || 0, n); txt = fmt(fv) + '<div class="cap">Invested ' + fmt((toPaise(v.a) || 0) * n) + ' · gain ' + fmt(fv - (toPaise(v.a) || 0) * n) + ' (estimate)</div>'; }
        if (k === 'emi') { var e = C.emi(toPaise(v.p) || 0, +v.r || 0, Math.round(+v.n)); txt = e === null ? '—' : fmt(e) + '/mo<div class="cap">Total interest ' + fmt(e * Math.round(+v.n) - toPaise(v.p)) + '</div>'; }
        if (k === 'lump') { txt = fmt(C.lumpSumFutureValue(toPaise(v.a) || 0, +v.r || 0, +v.y || 0)) + '<div class="cap">Estimate</div>'; }
        if (k === 'cagr') { var c = C.cagr(toPaise(v.s), toPaise(v.e), +v.y); txt = c === null ? '—' : pct(c, 2) + ' a year'; }
        out.innerHTML = txt;
      }
      f.addEventListener('input', go); go();
    })(forms[i]);
  }
}
