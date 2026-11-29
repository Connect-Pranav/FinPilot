/* FinPilot Financial Brain — data snapshot, upcoming events, insight engine, conversation.
   Every number comes from FPCalc on the user's own data; this layer only selects and explains. ES5. */
var FPBrain = (function () {
  'use strict';
  var C = typeof FPCalc !== 'undefined' ? FPCalc : require('./calc.js');
  var F = typeof FPFormat !== 'undefined' ? FPFormat : require('./format.js');
  var api = { mode: 'compact' };
  function m$(p) { return F.display(p, api.mode); }
  function full$(p) { return F.full(p); }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var MONTHS_LONG = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
  function monthName(d) { return MONTHS[d.getMonth()] + ' ' + d.getFullYear(); }
  function ym(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1); }
  function addM(d, n) { return new Date(d.getFullYear(), d.getMonth() + n, 1); }
  function sum(list, fn) { var t = 0, i; for (i = 0; i < list.length; i++) { t += fn(list[i]); } return t; }
  function desiredOf(p) { return p.desired || (p.date ? p.date.slice(0, 7) : null); }
  function active(p) { return p.status !== 'purchased' && p.status !== 'cancelled'; }

  /* ================= data snapshot (single source for every screen) ================= */
  function buildData(S, now) {
    var d = new Date(now.getFullYear(), now.getMonth(), now.getDate()), mk = C.monthKey(d), D = { now: d }, i;
    var inMonth = [];
    for (i = 0; i < S.expenses.length; i++) {
      var e = S.expenses[i], em = e.date ? e.date.slice(0, 7) : null;
      if (em && (e.recurring === 'monthly' ? em <= mk : em === mk)) { inMonth.push(e); }
    }
    D.inc = C.monthlyIncome(S.income, d);
    D.exp = sum(inMonth, function (e) { return e.amount; });
    D.fixed = sum(inMonth, function (e) { return e.recurring === 'monthly' ? e.amount : 0; });
    D.variable = D.exp - D.fixed;
    D.subs = sum(inMonth, function (e) { return e.recurring === 'monthly' && e.subscription ? e.amount : 0; });
    D.emi = C.totalEMI(S.liabilities);
    D.surplus = C.monthlySurplus(D.inc, D.exp, D.emi);
    D.rate = C.savingsRate(D.inc, D.surplus);
    D.assets = C.totalAssets(S.assets, S.investments);
    D.liab = C.totalLiabilities(S.liabilities);
    D.nw = C.netWorth(D.assets, D.liab);
    D.ef = C.emergencyFund(S.assets);
    D.byCat = C.expensesByCategory(S.expenses, d);
    D.essential = C.essentialExpenses(S.expenses, d) + D.emi;
    D.coverage = C.emergencyCoverage(D.ef, D.essential);
    D.cardUtil = C.creditUtilisation(S.liabilities);
    D.cardOut = 0; D.cardLimit = 0;
    for (i = 0; i < S.liabilities.length; i++) { if (S.liabilities[i].kind === 'creditCard') { D.cardOut += S.liabilities[i].outstanding || 0; D.cardLimit += S.liabilities[i].limit || 0; } }
    D.liquid = C.liquidAssets(S.assets);
    D.goalContrib = sum(S.goals, function (g) { return g.current < g.target ? (g.monthly || 0) : 0; }) + sum(S.sips, function (s) { return s.amount || 0; });
    D.commitments = D.goalContrib;
    D.dti = C.debtToIncome(D.emi, D.inc);
    D.disposable = C.disposableIncome(D.inc, D.fixed, D.emi);
    D.reserveTarget6 = D.essential * 6;
    D.reserveGap = Math.max(D.reserveTarget6 - D.ef, 0);
    D.safe = C.safeToSpend({ income: D.inc, fixed: D.fixed, emi: D.emi, commitments: D.commitments, variableSpent: D.variable, reserveGap: D.reserveGap });
    D.health = C.healthScore({ savingsRate: D.rate, coverage: D.coverage, emiToIncome: D.dti, creditUtil: D.cardUtil, netWorth: D.nw, annualIncome: D.inc * 12 });
    D.hasData = S.income.length + S.expenses.length + S.assets.length + S.liabilities.length + S.investments.length > 0;
    // 3-month category average (months with data only)
    D.avg3 = {}; var counts = {}, k;
    for (i = 1; i <= 3; i++) {
      var pm = C.expensesByCategory(S.expenses, addM(d, -i));
      for (k in pm) { if (pm.hasOwnProperty(k)) { D.avg3[k] = (D.avg3[k] || 0) + pm[k]; counts[k] = (counts[k] || 0) + 1; } }
    }
    for (k in D.avg3) { if (D.avg3.hasOwnProperty(k)) { D.avg3[k] = Math.round(D.avg3[k] / counts[k]); } }
    // data quality
    D.missing = [];
    if (!(D.inc > 0)) { D.missing.push('monthly income'); }
    else if (D.inc < 100000) { D.missing.push('a realistic income (saved as ₹' + Math.round(D.inc / 100) + ' — check the unit)'); }
    if (!S.expenses.length) { D.missing.push('expenses'); }
    if (!S.assets.length) { D.missing.push('bank/cash balances'); }
    if (!D.ef) { D.missing.push('an emergency fund (mark an asset as emergency fund)'); }
    var noRate = 0; for (i = 0; i < S.liabilities.length; i++) { if (!S.liabilities[i].ratePct) { noRate++; } }
    if (noRate) { D.missing.push('interest rates for ' + noRate + ' debt' + (noRate === 1 ? '' : 's')); }
    D.confidence = !(D.inc >= 100000) || !S.expenses.length ? 'Low' : (D.missing.length > 1 ? 'Medium' : 'High');
    D.sources = ['Manual entry'];
    var src = {}; for (i = 0; i < S.liabilities.length; i++) { if (S.liabilities[i].source) { src[S.liabilities[i].source] = 1; } }
    for (k in src) { if (src.hasOwnProperty(k)) { D.sources.push(/CIBIL/i.test(k) ? 'CIBIL report import' + (S.profile.creditAsOf ? ' (' + S.profile.creditAsOf + ')' : '') : 'File import'); } }
    D.updatedAt = (S.meta && S.meta.updatedAt) || null;
    D.assumptions = ['Income and spending continue at this month’s level', 'Goal and SIP contributions continue as set', 'Emergency fund is never used for purchases',
      'No investment growth is assumed in cash-flow forecasts', 'Expected return for projections: ' + (S.settings.expectedReturn || 10) + '% a year (your setting)'];
    // purchase plan for active items
    var items = [];
    for (i = 0; i < S.purchases.length; i++) { var p = S.purchases[i]; if (active(p)) { items.push({ id: p.id, name: p.name, price: p.actual || p.price, saved: p.saved || 0, priority: p.priority, desired: desiredOf(p), created: p.id }); } }
    D.plan = C.planPurchases(items, planCtx(D), d);
    return D;
  }
  function planCtx(D) {
    return { income: D.inc, surplus: D.surplus, commitments: D.commitments, liquid: D.liquid, emergencyFund: D.ef, essentialMonthly: D.essential, cardOutstanding: D.cardOut, creditUtil: D.cardUtil };
  }

  /* ================= upcoming financial events ================= */
  function upcomingEvents(S, now, days) {
    var out = [], start = new Date(now.getFullYear(), now.getMonth(), now.getDate()), end = C.addDays(start, days || 30), i;
    function occurrences(day, from) { // monthly occurrences of a day-of-month within the window, not before `from`
      var r = [], m;
      for (m = 0; m <= 2; m++) {
        var base = new Date(start.getFullYear(), start.getMonth() + m, 1);
        var dt = new Date(base.getFullYear(), base.getMonth(), Math.min(day, C.daysInMonth(base.getFullYear(), base.getMonth())));
        if (dt >= start && dt <= end && (!from || dt >= from)) { r.push(dt); }
      }
      return r;
    }
    function push(dt, type, title, amount, act) { out.push({ date: C.toISO(dt), type: type, title: title, amount: amount, act: act }); }
    for (i = 0; i < S.expenses.length; i++) {
      var e = S.expenses[i];
      if (e.recurring !== 'monthly') { continue; }
      var od = occurrences(C.parseISO(e.date).getDate(), C.parseISO(e.date)), j;
      for (j = 0; j < od.length; j++) { push(od[j], e.subscription ? 'subscription' : 'bill', e.note || e.category, e.amount, 'go-exp'); }
    }
    for (i = 0; i < S.liabilities.length; i++) {
      var l = S.liabilities[i], day = l.dueDay || (l.startDate ? C.parseISO(l.startDate).getDate() : null);
      if (!l.emi || !day) { continue; }
      var ol = occurrences(day); for (j = 0; j < ol.length; j++) { push(ol[j], 'emi', l.name + ' EMI', l.emi, 'go-liab'); }
    }
    for (i = 0; i < S.sips.length; i++) {
      var os = occurrences(C.parseISO(S.sips[i].startDate).getDate()); for (j = 0; j < os.length; j++) { push(os[j], 'sip', S.sips[i].name + ' SIP', S.sips[i].amount, 'go-sip'); }
    }
    for (i = 0; i < S.goals.length; i++) {
      var g = S.goals[i]; if (!(g.monthly > 0) || g.current >= g.target) { continue; }
      var og = occurrences(g.day || 1); for (j = 0; j < og.length; j++) { push(og[j], 'saving', g.name + ' contribution', g.monthly, 'go-goals'); }
    }
    for (i = 0; i < S.purchases.length; i++) {
      var p = S.purchases[i], des = desiredOf(p);
      if (!active(p) || !des) { continue; }
      var pd = C.parseISO(des + '-01');
      if (pd <= end && C.addMonths(pd, 1) > start) { push(pd < start ? start : pd, 'purchase', p.name + ' (planned)', p.actual || p.price, 'pur:' + p.id); }
    }
    for (i = 0; i < S.trips.length; i++) { var td = C.parseISO(S.trips[i].start); if (td >= start && td <= end) { push(td, 'trip', S.trips[i].name, S.trips[i].budget || null, 'go-planner'); } }
    out.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
    return out;
  }

  /* ================= insight engine ================= */
  // level: 'important' (notify) | 'watch' | 'info'. Each has evidence lines and a confidence.
  function insights(S, D, now) {
    var out = [], k, i, ev = upcomingEvents(S, now, 7), conf = D.confidence;
    function add(o) { o.confidence = o.confidence || conf; out.push(o); }
    // DAILY
    for (k in S.budgets) {
      if (!S.budgets.hasOwnProperty(k) || !(S.budgets[k] > 0)) { continue; }
      var spent = D.byCat[k] || 0, u = C.budgetUtilisation(spent, S.budgets[k]);
      if (u > 100) { add({ id: 'over-' + k, cadence: 'Daily', level: 'important', title: k + ' budget exceeded by ' + m$(spent - S.budgets[k]), detail: 'Spent ' + m$(spent) + ' of ' + m$(S.budgets[k]) + ' this month.', evidence: ['Budget utilisation = spent ÷ budget = ' + F.pct(u)], act: 'go-budgets', confidence: 'High' }); }
      else if (u >= 80) { add({ id: 'near-' + k, cadence: 'Daily', level: 'watch', title: m$(S.budgets[k] - spent) + ' left in your ' + k + ' budget', detail: F.pct(u) + ' used with ' + (C.daysInMonth(now.getFullYear(), now.getMonth()) - now.getDate()) + ' days to go.', evidence: ['Spent ' + full$(spent) + ' of ' + full$(S.budgets[k])], act: 'go-budgets', confidence: 'High' }); }
    }
    var due7 = sum(ev, function (e) { return e.type === 'purchase' || e.type === 'trip' ? 0 : (e.amount || 0); });
    if (due7 > 0) {
      var cash = D.liquid;
      add({ id: 'due7', cadence: 'Daily', level: cash < due7 ? 'important' : 'info', title: m$(due7) + ' due in the next 7 days', detail: ev.filter(function (e) { return e.type !== 'purchase' && e.type !== 'trip'; }).slice(0, 3).map(function (e) { return e.title + ' (' + e.date.slice(8) + ' ' + MONTHS[+e.date.slice(5, 7) - 1] + ')'; }).join(', ') + (cash < due7 ? '. Spendable cash on record (' + m$(cash) + ') is lower than this.' : '.'), evidence: ['Bills, EMIs, SIPs and goal contributions scheduled within 7 days'], act: 'go-events', confidence: 'Medium' });
    }
    if (D.safe) {
      add({ id: 'safe', cadence: 'Daily', level: D.safe.amount < 0 ? 'important' : 'info', title: D.safe.amount < 0 ? 'This month’s plan is over by ' + m$(-D.safe.amount) : m$(D.safe.amount) + ' safe to spend this month', detail: 'After fixed bills, EMIs, goal/SIP contributions' + (D.safe.reserveTopUp ? ', an emergency top-up of ' + m$(D.safe.reserveTopUp) : '') + ' and what you’ve already spent.', evidence: ['Income ' + full$(D.inc) + ' − fixed ' + full$(D.fixed) + ' − EMIs ' + full$(D.emi) + ' − commitments ' + full$(D.commitments) + ' − variable spent ' + full$(D.variable) + (D.safe.reserveTopUp ? ' − reserve top-up ' + full$(D.safe.reserveTopUp) : '')], act: 'brain:How much money can I safely spend this month?' });
    }
    // unusual single expenses (> 2× the category’s 3-month monthly average and ≥ ₹5K)
    var mk = C.monthKey(now);
    for (i = 0; i < S.expenses.length; i++) {
      var e = S.expenses[i];
      if (e.recurring === 'monthly' || !e.date || e.date.slice(0, 7) !== mk) { continue; }
      var avg = D.avg3[e.category];
      if (avg && e.amount > avg * 2 && e.amount >= 500000) { add({ id: 'unusual-' + e.id, cadence: 'Daily', level: 'watch', title: 'Unusual ' + e.category + ' expense: ' + m$(e.amount), detail: (e.note || e.category) + ' on ' + e.date.slice(8) + ' ' + MONTHS[+e.date.slice(5, 7) - 1] + ' is over 2× your usual monthly ' + e.category + ' spend.', evidence: ['3-month average for ' + e.category + ': ' + full$(avg)], act: 'go-exp', confidence: 'Medium' }); }
    }
    // WEEKLY
    for (k in D.byCat) {
      if (!D.byCat.hasOwnProperty(k) || !D.avg3[k]) { continue; }
      var ch = (D.byCat[k] / D.avg3[k] - 1) * 100;
      if (ch >= 20 && D.byCat[k] - D.avg3[k] >= 200000) { add({ id: 'trend-' + k, cadence: 'Weekly', level: 'watch', title: k + ' spending up ' + Math.round(ch) + '%', detail: m$(D.byCat[k]) + ' this month vs ' + m$(D.avg3[k]) + ' average.', evidence: ['Change = this month ÷ 3-month average − 1'], act: 'go-exp', confidence: 'Medium' }); }
    }
    if (D.subs > 0) { add({ id: 'subs', cadence: 'Weekly', level: 'info', title: 'Subscriptions: ' + m$(D.subs) + '/month', detail: m$(D.subs * 12) + ' a year. Review any you no longer use.', evidence: ['Sum of recurring expenses marked as subscriptions'], act: 'go-exp', confidence: 'High' }); }
    for (i = 0; i < S.goals.length; i++) {
      var g = S.goals[i];
      if (!g.targetDate || g.current >= g.target) { continue; }
      var pj = C.goalProjection(g, now, g.ratePct || 0);
      if (pj.shortfall > 0 && pj.required !== null) { add({ id: 'goal-' + g.id, cadence: 'Weekly', level: 'watch', title: g.name + ' is behind by ' + m$(pj.shortfall), detail: 'Needs ' + m$(pj.required) + '/month to reach ' + m$(g.target) + ' by ' + g.targetDate.slice(0, 7) + '; you plan ' + m$(g.monthly || 0) + '.', evidence: ['Projected ' + full$(pj.projected) + ' by target date at ' + (g.ratePct || 0) + '% assumed return'], act: 'go-goals', confidence: 'Medium' }); }
    }
    var ids = D.plan.order;
    for (i = 0; i < ids.length; i++) {
      var pl = D.plan.plans[ids[i]];
      if (pl.byDesired === false && pl.timing !== 'incomplete') { add({ id: 'pur-' + pl.id, cadence: 'Weekly', level: 'watch', title: pl.name + ': ' + (pl.recommendedMonth === null ? 'not fundable yet' : 'move to ' + monthName(addM(now, pl.recommendedMonth))), detail: 'Your desired month is ' + monthName(addM(now, pl.desiredMonth)) + '. ' + pl.reasons[0], evidence: ['Purchase fund needed ' + full$(pl.need) + '; free cash ' + full$(D.plan.monthlyFree) + '/month after commitments'], act: 'pur:' + pl.id, confidence: D.plan.missing.length ? 'Low' : 'Medium' }); }
    }
    // structural risks
    if (D.cardUtil !== null && D.cardUtil >= 30) { add({ id: 'cards', cadence: 'Weekly', level: 'important', title: 'Credit cards ' + F.pct(D.cardUtil) + ' utilised', detail: m$(D.cardOut) + ' outstanding on ' + m$(D.cardLimit) + ' limits. Card interest is typically 36–48% a year.', evidence: ['Utilisation = card balances ÷ card limits'], act: 'go-liab', confidence: 'High' }); }
    if (D.coverage !== null && D.coverage < 3) { add({ id: 'ef', cadence: 'Weekly', level: 'important', title: 'Emergency fund covers ' + D.coverage.toFixed(1) + ' months', detail: 'Target 6 months = ' + m$(D.reserveTarget6) + '; gap ' + m$(D.reserveGap) + '.', evidence: ['Coverage = emergency fund ÷ (essential spending + EMIs)'], act: 'go-assets', confidence: 'High' }); }
    // CREDIT REPORT (from an uploaded CIBIL PDF)
    var CB = typeof FPCibil !== 'undefined' ? FPCibil : null;
    if (CB && S.credit) {
      var ca = CB.analyse(S.credit, now), sett = ca.negative.filter(function (a) { return /settled|written/i.test(a.status) || (a.writtenOff || 0) > 0; });
      if (sett.length) { add({ id: 'credit-settled', cadence: 'Weekly', level: 'important', title: sett.length + ' settled account on your credit report', detail: sett[0].lender + ' ··' + sett[0].last4 + ' shows “' + sett[0].status + '”. Lenders often decline applications over this — see the fix in Credit Health.', evidence: ['From your CIBIL report dated ' + (S.credit.reportDate || '—')], act: 'go-credit', confidence: 'High' }); }
      if (ca.enq6 > 2) { add({ id: 'credit-enq', cadence: 'Weekly', level: 'watch', title: ca.enq6 + ' credit applications in 6 months', detail: 'Pause new card or loan applications for 6 months to let your score recover.', evidence: ['Hard enquiries listed in your CIBIL report'], act: 'go-credit', confidence: 'High' }); }
      var rAge = S.credit.reportDate ? C.monthsBetween(C.parseISO(S.credit.reportDate), now) : null;
      if (rAge !== null && rAge >= 3) { add({ id: 'credit-old', cadence: 'Monthly', level: 'info', title: 'Credit report is ' + rAge + ' months old', detail: 'Download a fresh CIBIL report and upload it to update balances and your score.', evidence: [], act: 'go-credit', confidence: 'High' }); }
    }
    // MONTHLY (first 7 days of month or on demand)
    out.push({ id: 'monthly-' + C.monthKey(now), cadence: 'Monthly', level: 'info', title: 'Monthly report ready', detail: 'Income vs spending, savings rate, debt position, net-worth movement and budget performance.', evidence: [], act: 'go-reports', confidence: conf });
    var rank = { important: 0, watch: 1, info: 2 };
    out.sort(function (a, b) { return rank[a.level] - rank[b.level]; });
    return out;
  }

  /* ================= conversation ================= */
  function parseMonth(q, now) {
    var t = q.toLowerCase(), i, m;
    if (/next month/.test(t)) { return ym(addM(now, 1)); }
    if (/this month|today|right now|\bnow\b/.test(t)) { return ym(now); }
    m = t.match(/in (\d{1,2}) months?/); if (m) { return ym(addM(now, +m[1])); }
    if (/next year/.test(t) && !/(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/.test(t)) { return ym(addM(now, 12)); }
    for (i = 0; i < 12; i++) {
      var re = new RegExp('\\b(' + MONTHS_LONG[i] + '|' + MONTHS_LONG[i].slice(0, 3) + ')\\b(?:\\s*(\\d{4}))?');
      m = t.match(re);
      if (m) {
        var y = m[2] ? +m[2] : (i >= now.getMonth() ? now.getFullYear() : now.getFullYear() + 1);
        if (/next year/.test(t) && !m[2]) { y = now.getFullYear() + 1; }
        return y + '-' + pad(i + 1);
      }
    }
    return null;
  }
  function amountsIn(q) { // all amounts mentioned, in order
    var re = /(?:₹|rs\.?|inr)?\s*(\d+(?:[.,]\d+)*)\s*(lakhs?|lacs?|l\b|crores?|cr\b|k\b|thousand)?/gi, m, out = [];
    while ((m = re.exec(q)) !== null) {
      var raw = m[1].replace(/,/g, ''), n = parseFloat(raw), u = (m[2] || '').toLowerCase();
      if (!u && n < 100 && !/₹|rs|inr/i.test(m[0])) { continue; } // skip "6 months", "3"
      if (/^(lakh|lac|l)/.test(u)) { n *= 1e5; } else if (/^(crore|cr)/.test(u)) { n *= 1e7; } else if (/^(k|thousand)/.test(u)) { n *= 1e3; }
      out.push(Math.round(n * 100));
    }
    return out;
  }
  var LIFESTYLE = /(phone|iphone|laptop|macbook|watch|tv|television|vacation|trip|holiday|travel|camera|console|ps5|xbox|headphone|bike|gadget)/;
  var ITEM_RX = /(laptop|macbook|iphone|phone|car|bike|scooter|tv|television|watch|camera|vacation|trip|holiday|house|home|flat|furniture|sofa|fridge|ac\b|washing machine|course|wedding)/;

  function section(title, lines) { return [title, lines.filter(function (x) { return x !== null && x !== undefined && x !== ''; })]; }

  function purchaseAnswer(S, D, now, c) {
    var item = c.item || 'this purchase', price = c.price, sec = [], actions = [];
    // a matching planned purchase is the same item (its stored price is used unless a new one was given)
    var i; for (i = 0; i < S.purchases.length && !c.existing; i++) {
      if (active(S.purchases[i]) && c.item && c.item !== 'purchase' && S.purchases[i].name.toLowerCase().indexOf(c.item) >= 0) {
        c.existing = S.purchases[i].id; c.saved = S.purchases[i].saved || 0; c.priority = c.priority || S.purchases[i].priority;
        if (!price) { price = S.purchases[i].actual || S.purchases[i].price; c.price = price; }
        c.month = c.month || desiredOf(S.purchases[i]);
      }
    }
    if (!price) { c.awaiting = 'price'; return { sections: [section('I need one detail', ['What’s the approximate price of the ' + item + '? (e.g. “₹8 lakh”)'])], confidence: D.confidence, ctx: c }; }
    var dp = c.dp || 0, financed = c.dp ? Math.max(price - dp, 0) : 0;
    // cash plan: add hypothetical item alongside existing active purchases (unless it already is one)
    var items = [], k;
    for (k = 0; k < S.purchases.length; k++) { var p = S.purchases[k]; if (active(p) && p.id !== c.existing) { items.push({ id: p.id, name: p.name, price: p.actual || p.price, saved: p.saved || 0, priority: p.priority, desired: desiredOf(p), created: p.id }); } }
    var need = c.dp ? dp : price;
    items.push({ id: '__q', name: item, price: need, saved: c.saved || 0, priority: c.priority || (LIFESTYLE.test(item) ? 'lifestyle' : 'important'), desired: c.month, created: 'zzz' });
    var plan = C.planPurchases(items, planCtx(D), now), pl = plan.plans.__q;
    if (plan.missing.length) {
      return { sections: [section('Recommendation', ['I can’t schedule this yet.']), section('Missing data', ['Add ' + plan.missing.join(' and ') + ' in Money so I can calculate it.'])], confidence: 'Low', ctx: c, actions: [{ label: 'Open Money', act: 'go-money' }] };
    }
    var recDate = pl.recommendedMonth === null ? null : addM(now, pl.recommendedMonth);
    var verdict = pl.label + (recDate && pl.recommendedMonth > 0 ? ' — earliest sensible month: ' + monthName(recDate) : '') + '.';
    if (c.month) { verdict += pl.byDesired ? ' Your target of ' + monthName(C.parseISO(c.month + '-01')) + ' works.' : ' Your target of ' + monthName(C.parseISO(c.month + '-01')) + ' is too early at the current pace.'; }
    sec.push(section('Recommendation', [verdict]));
    var calc = ['Amount to fund: ' + m$(need) + (c.dp ? ' (down payment)' : '') + (c.saved ? ' after ' + m$(c.saved) + ' already saved' : ''),
      'Monthly free cash = surplus ' + m$(D.surplus) + ' − goal/SIP commitments ' + m$(D.commitments) + ' = ' + m$(plan.monthlyFree),
      'Spendable cash now (outside emergency fund' + (D.liquid ? '' : ', none recorded') + '): ' + m$(plan.fundNow)];
    if (plan.reserveGap > 0) { calc.push('Emergency reserve short of 3 months by ' + m$(plan.reserveGap) + ' → half of free cash tops it up first'); }
    if (pl.reasons.length > 1 && /Higher-priority/.test(pl.reasons.join(' '))) { calc.push('Funded after ' + (plan.order.length - 1) + ' other planned purchase' + (plan.order.length === 2 ? '' : 's') + ' with equal or higher priority'); }
    if (pl.requiredMonthly !== null && !pl.byDesired) { calc.push('To hit your month you’d need ' + m$(pl.requiredMonthly) + '/month vs ' + m$(plan.monthlyFree) + ' available'); }
    if (recDate && pl.recommendedMonth > 0) { calc.push('Earliest month the fund covers it: ' + monthName(recDate)); }
    sec.push(section('How it was calculated', calc));
    if (c.dp) {
      var rate = 9.5, emiNew = C.emi(financed, rate, 60), load = D.inc > 0 ? (D.emi + emiNew) / D.inc * 100 : null;
      sec.push(section('Loan scenario (assumption)', ['Financed: ' + m$(price) + ' − down payment ' + m$(dp) + ' = ' + m$(financed),
        'EMI at ' + rate + '% for 60 months (assumed rate): ' + m$(emiNew) + '/month',
        'Total EMIs would be ' + m$(D.emi + emiNew) + ' = ' + F.pct(load) + ' of income (lenders usually cap near 40–50%)',
        'Surplus after the new EMI: ' + m$(D.surplus - emiNew) + '/month']));
      if (load !== null && load > 40) { pl.reasons.push('EMIs would take ' + F.pct(load) + ' of income — above the comfortable 40% line.'); }
    }
    sec.push(section('Your data', ['Income ' + m$(D.inc) + ' · spending ' + m$(D.exp) + ' · EMIs ' + m$(D.emi) + ' (this month)',
      'Emergency fund ' + m$(D.ef) + (D.coverage !== null ? ' = ' + D.coverage.toFixed(1) + ' months' : ''),
      D.cardUtil !== null ? 'Credit cards ' + m$(D.cardOut) + ' (' + F.pct(D.cardUtil) + ' utilised)' : null]));
    var risks = [];
    for (k = 0; k < pl.reasons.length; k++) { if (/Credit cards|EMIs would|reserve|cannot be funded/.test(pl.reasons[k])) { risks.push(pl.reasons[k]); } }
    if (pl.shortfallAtDesired > 0) { risks.push('Buying in your month would need ' + m$(pl.shortfallAtDesired) + ' more — from the emergency fund or credit, which this plan avoids.'); }
    if (!risks.length) { risks.push('A drop in income or a new bill would push the date later.'); }
    sec.push(section('Risks', risks));
    var alt = [];
    if (pl.affordableAtDesired !== null && pl.affordableAtDesired > 0 && !pl.byDesired) { alt.push('A budget of ' + m$(pl.affordableAtDesired) + ' fits your month.'); }
    if (pl.requiredMonthly && pl.requiredMonthly > plan.monthlyFree) { alt.push('Cut spending by ' + m$(pl.requiredMonthly - plan.monthlyFree) + '/month to keep your date.'); }
    if (!c.dp && price >= 30000000) { alt.push('Ask “what if I pay ₹X down payment?” to compare a loan.'); }
    if (D.cardOut > 0) { alt.push('Clear credit cards first; the interest saved beats any festival discount.'); }
    if (!alt.length) { alt.push('Buy on your planned date; keep the receipt amount updated in the planner.'); }
    sec.push(section('Alternatives', alt));
    sec.push(section('Next step', [c.existing ? 'Open it in the Purchase Planner to track savings.' : 'Add it to the Purchase Planner so I can track and re-check it automatically.']));
    actions.push(c.existing ? { label: 'Open in planner', act: 'pur:' + c.existing } : { label: 'Add to Purchase Planner', act: 'brain-add:' + encodeURIComponent(JSON.stringify({ name: item, price: price, month: c.month || null, priority: c.priority || (LIFESTYLE.test(item) ? 'lifestyle' : 'important') })) });
    var chart = null;
    if (pl.recommendedMonth !== null && pl.recommendedMonth > 0) { chart = { kind: 'fund', target: need, months: Math.min(pl.recommendedMonth + 1, 12), free: plan.monthlyFree, start: plan.fundNow }; }
    c.awaiting = null; c.topic = 'purchase';
    return { sections: sec, confidence: D.confidence, ctx: c, actions: actions, chart: chart };
  }

  function answer(q, S, D, now, prev) {
    var t = q.toLowerCase(), amts = amountsIn(q), c = prev ? JSON.parse(JSON.stringify(prev)) : {}, month = parseMonth(q, now), i;
    var itemM = t.match(ITEM_RX);
    var followUp = !!c.topic && !/(expense|income|salary|spending|rent)/.test(t) && (/^(what if|and |also|instead|ok|okay|then|but|how about|what about)/.test(t) || /down ?payment|it costs|budget|price|instead|is this a good|good (financial )?decision|should i/.test(t)) && !itemM;
    // pending question (e.g. price)
    if (c.awaiting === 'price' && amts.length) { c.price = amts[0]; if (month) { c.month = month; } return purchaseAnswer(S, D, now, c); }
    // follow-ups on a purchase
    if (c.topic === 'purchase' && (followUp || (!itemM && (amts.length || month) && !/expense|spend|income|salary|sip|loan|emi/.test(t)))) {
      if (/down ?payment/.test(t) && amts.length) { c.dp = /increase|more|add|extra|raise/.test(t) ? (c.dp || 0) + amts[0] : amts[0]; }
      else if (amts.length && /cost|price|budget|instead|cheaper|spend/.test(t)) { c.price = amts[0]; }
      else if (amts.length && !/down/.test(t) && !month) { c.price = amts[0]; }
      if (month) { c.month = month; }
      if (/good (financial )?decision|should i|is this (wise|smart|ok)/.test(t) && !amts.length && !month) {
        var r = purchaseAnswer(S, D, now, c); r.sections[0][1].unshift(r.sections[0][1].length && /Buy now|this month/.test(r.sections[0][1][0]) ? 'Yes — it fits without touching your safety net.' : 'Not yet, financially — here’s why.'); return r;
      }
      return purchaseAnswer(S, D, now, c);
    }
    if (/(get out of|get rid of|escape|come out of).*(debt|loans|broke)|clear (all )?(my )?debts\b|debt[- ]free|3,? ?6,? ?(and )?9|where (should|do) i (put|push|send) (my )?money|financial(ly)? broke|recovery plan|plan (for|in) (the next )?\d+ months/.test(t)) {
      if (typeof planInputs === 'function' && D.inc >= 100000) {
        var pi = planInputs(D), rp = C.recoveryPlan(pi), m3 = rp.milestones[3], m6 = rp.milestones[6], m9 = rp.milestones[9];
        if (pi.cards.length) {
          return { sections: [
            section('Recommendation', ['Use ' + m$(Math.max(rp.available, 0)) + ' a month: minimums on every card, a small emergency buffer, everything else to the most expensive card. Stop new card spends and pause SIPs until cards are under 30%.']),
            section('3 · 6 · 9 months', ['3 months: card debt ' + m$(m3.cardDebt) + ' (' + F.pct(m3.util) + ' use), emergency ' + m$(m3.emergency), '6 months: ' + m$(m6.cardDebt) + ' (' + F.pct(m6.util) + '), emergency ' + m$(m6.emergency), '9 months: ' + m$(m9.cardDebt) + ' (' + F.pct(m9.util) + ')' + (m9.cleared.length ? ', cleared ' + m9.cleared.join(', ') : '')]),
            section('How it was calculated', ['Money to work with = income ' + m$(pi.income) + ' − living ' + m$(pi.living) + ' − EMIs ' + m$(pi.loanEmi + rp.cardEmi), 'Card interest at each card\u2019s rate (42%/yr assumed where unknown); minimum due 5%', 'Interest over 12 months ' + m$(rp.interestTotal)]),
            section('Risks', ['Any new card spending or a missed minimum breaks the plan.', 'Rates assumed for cards without a known rate.']),
            section('Alternatives', ['Ask banks to convert card balances to EMI (~13–18%).', 'Cut ₹10,000/month of spending to finish months sooner.']),
            section('Next step', ['Open the Debt-Free Plan for this month\u2019s rupee-by-rupee checklist.'])
          ], confidence: D.confidence, ctx: { topic: 'plan' }, actions: [{ label: 'Open Debt-Free Plan', act: 'go-plan' }] };
        }
      }
      return { sections: [section('Recommendation', [D.inc >= 100000 ? 'No credit-card debt recorded — build a 3-month emergency fund, then invest.' : 'Your income looks wrong (₹' + Math.round(D.inc / 100) + '). Fix it in Money → Income so I can build the plan.'])], confidence: D.confidence, ctx: {}, actions: [{ label: D.inc >= 100000 ? 'Open Debt-Free Plan' : 'Fix income', act: D.inc >= 100000 ? 'go-plan' : 'upd-income' }] };
    }
    // what-if: expenses or income change
    if (/what if|what happens|suppose/.test(t) && /(expense|spend|cost of living|rent|income|salary)/.test(t) && amts.length) {
      var up = !/(decrease|reduce|fall|drop|cut|less|lower)/.test(t), isInc = /income|salary/.test(t), delta = amts[0] * (up ? 1 : -1);
      var inc2 = D.inc + (isInc ? delta : 0), exp2 = D.exp + (isInc ? 0 : delta), sur2 = inc2 - exp2 - D.emi, rate2 = C.savingsRate(inc2, sur2), cov2 = C.emergencyCoverage(D.ef, D.essential + (isInc ? 0 : Math.max(delta, 0)));
      var ctx2 = planCtx(D); ctx2.income = inc2; ctx2.surplus = sur2;
      var items = []; for (i = 0; i < S.purchases.length; i++) { var p = S.purchases[i]; if (active(p)) { items.push({ id: p.id, name: p.name, price: p.actual || p.price, saved: p.saved || 0, priority: p.priority, desired: desiredOf(p), created: p.id }); } }
      var plan2 = C.planPurchases(items, ctx2, now), shifts = [];
      for (i = 0; i < D.plan.order.length && shifts.length < 3; i++) {
        var a1 = D.plan.plans[D.plan.order[i]], b1 = plan2.plans[D.plan.order[i]];
        if (a1 && b1 && a1.recommendedMonth !== b1.recommendedMonth) { shifts.push(a1.name + ': ' + (a1.recommendedMonth === null ? 'not fundable' : monthName(addM(now, a1.recommendedMonth))) + ' → ' + (b1.recommendedMonth === null ? 'not fundable' : monthName(addM(now, b1.recommendedMonth)))); }
      }
      c = { topic: 'whatif' };
      return { sections: [
        section('Recommendation', [sur2 <= 0 ? 'You would be spending more than you earn — ' + m$(-sur2) + ' short every month.' : 'Monthly surplus would ' + (sur2 < D.surplus ? 'fall' : 'rise') + ' to ' + m$(sur2) + ' (savings rate ' + F.pct(rate2) + ').']),
        section('How it was calculated', ['Surplus = income ' + m$(inc2) + ' − spending ' + m$(exp2) + ' − EMIs ' + m$(D.emi) + ' = ' + m$(sur2), 'Today: ' + m$(D.surplus) + ' (' + F.pct(D.rate) + ')']),
        section('Knock-on effects', [cov2 !== null ? 'Emergency cover: ' + (D.coverage === null ? '—' : D.coverage.toFixed(1)) + ' → ' + cov2.toFixed(1) + ' months' : null, 'Free cash after commitments: ' + m$(Math.max(D.surplus - D.commitments, 0)) + ' → ' + m$(Math.max(sur2 - D.commitments, 0)) + '/month'].concat(shifts.length ? shifts : ['Planned purchase dates unchanged'])),
        section('Risks', [sur2 - D.commitments < 0 ? 'Goal/SIP contributions (' + m$(D.commitments) + ') would no longer be covered.' : 'Assumes the change is permanent; one-off changes affect only that month.']),
        section('Alternatives', [isInc ? 'Direct the change to the emergency fund or card debt first.' : 'Offset it by trimming the largest flexible category.']),
        section('Next step', ['If this is real, update your income or expenses in Money so every plan recalculates.'])
      ], confidence: D.confidence, ctx: c, actions: [{ label: 'Open Money', act: 'go-money' }] };
    }
    // purchase / afford questions (incl. "car next year")
    if (/(afford|buy|purchase|get a|get an|plan(ning)? (to )?buy)/.test(t) || (itemM && /(can i|should i|when)/.test(t))) {
      c = { topic: 'purchase', item: itemM ? itemM[1] : (amts.length ? 'purchase' : null), price: amts.length ? amts[0] : null, month: month, priority: /essential|need it/.test(t) ? 'essential' : null };
      if (!c.item) { c.item = 'purchase'; }
      return purchaseAnswer(S, D, now, c);
    }
    // safe to spend
    if (/(safely spend|safe to spend|how much (can|could) i spend|spending money|available to spend)/.test(t)) {
      if (!D.safe) { return missingAnswer(D, 'monthly income'); }
      return { sections: [section('Recommendation', [D.safe.amount > 0 ? 'You can safely spend up to ' + m$(D.safe.amount) + ' more this month.' : 'Nothing more this month — the plan is already over by ' + m$(-D.safe.amount) + '.']),
        section('How it was calculated', ['Income ' + m$(D.inc), '− fixed bills ' + m$(D.fixed), '− EMIs ' + m$(D.emi), '− goal & SIP commitments ' + m$(D.commitments), '− flexible spending so far ' + m$(D.variable), D.safe.reserveTopUp ? '− emergency top-up ' + m$(D.safe.reserveTopUp) + ' (1/12 of the gap to 6 months)' : null, '= ' + m$(D.safe.amount)]),
        section('Your data', ['Days left in month: ' + (C.daysInMonth(now.getFullYear(), now.getMonth()) - now.getDate()), D.safe.amount > 0 ? 'That’s about ' + m$(Math.floor(D.safe.amount / Math.max(C.daysInMonth(now.getFullYear(), now.getMonth()) - now.getDate(), 1))) + ' a day' : null]),
        section('Risks', ['Bills not yet entered would reduce this.']),
        section('Alternatives', ['Keep part of it unspent to speed up your next planned purchase.']),
        section('Next step', ['Log spending as it happens so this stays accurate.'])], confidence: D.confidence, ctx: { topic: 'safe' } };
    }
    // after N months
    var nm = t.match(/(?:after|in|over) (\d{1,2}|six|three|twelve|one) (?:months?|years?)/);
    if (nm && /(have|left|money|balance|save)/.test(t)) {
      var wn = { one: 1, three: 3, six: 6, twelve: 12 }[nm[1]] || +nm[1]; if (/year/.test(nm[0])) { wn *= 12; }
      var pr = C.projectCash(D.liquid, D.surplus, D.commitments, wn), last = pr[pr.length - 1];
      return { sections: [section('Recommendation', ['In ' + wn + ' months: about ' + m$(last.spendable) + ' spendable cash plus ' + m$(last.committed) + ' added to goals/SIPs (before returns).']),
        section('How it was calculated', ['Spendable = cash now ' + m$(D.liquid) + ' + ' + wn + ' × (surplus ' + m$(D.surplus) + ' − commitments ' + m$(D.commitments) + ')', 'Goal/SIP pots = ' + wn + ' × ' + m$(D.commitments)]),
        section('Your data', ['Emergency fund ' + m$(D.ef) + ' (kept separate)', D.plan.order.length ? 'Planned purchases are not deducted here — see the planner for dates.' : null]),
        section('Risks', ['Forecast, not a guarantee: assumes income and spending stay at this month’s level.']),
        section('Alternatives', ['Ask “what if my expenses increase by ₹10,000?” to stress-test.']),
        section('Next step', ['Open Reports for the full forecast.'])], confidence: D.confidence, ctx: { topic: 'projection' }, chart: { kind: 'projection', points: pr }, actions: [{ label: 'Open Reports', act: 'go-reports' }] };
    }
    // loan prepayment
    if (/(clear|close|prepay|pay off|repay).*(loan|emi|debt)|(loan|debt).*(early|faster)/.test(t)) {
      var loans = S.liabilities.filter(function (l) { return l.kind !== 'creditCard' && l.emi && l.outstanding > 0; });
      var cardsTotal = D.cardOut;
      if (!loans.length && !cardsTotal) { return { sections: [section('Recommendation', ['No loans with an EMI are recorded.'])], confidence: D.confidence, ctx: {} }; }
      var lines = [], best = null, extra = Math.max(Math.round((D.surplus - D.commitments) / 2 / 100) * 100, 0);
      for (i = 0; i < loans.length; i++) {
        var l = loans[i], pp = l.ratePct ? C.prepayment(l.outstanding, l.ratePct, l.emi, extra, 0) : null;
        if (pp) { lines.push(l.name + ': extra ' + m$(extra) + '/month → closes ' + pp.monthsSaved + ' months earlier (' + pp.monthsAfter + ' vs ' + pp.monthsBefore + '), saves ≈ ' + m$(pp.interestSaved) + ' interest'); if (!best || l.ratePct > best.ratePct) { best = l; } }
        else { lines.push(l.name + ': add its interest rate to calculate prepayment savings'); }
      }
      return { sections: [section('Recommendation', [cardsTotal > 0 ? 'Clear credit-card balances (' + m$(cardsTotal) + ') before prepaying loans — cards cost ~36–48% vs ' + (best ? best.ratePct + '%' : 'your loan rate') + '.' : best ? 'Yes — prepay ' + best.name + ' (highest rate, ' + best.ratePct + '%).' : 'Add loan interest rates to compare options.']),
        section('How it was calculated', lines.length ? lines.concat(['Extra = half of free cash after commitments (' + m$(extra) + ')']) : ['No loan EMIs recorded']),
        section('Your data', ['Total debt ' + m$(D.liab) + ' · EMIs ' + m$(D.emi) + '/month · debt-to-income ' + F.pct(D.dti)]),
        section('Risks', ['Don’t prepay from the emergency fund; check your lender’s prepayment charges.']),
        section('Alternatives', ['A one-time part-payment from a bonus reduces tenure the same way.']),
        section('Next step', ['Open Debt & EMIs to see each loan’s schedule.'])], confidence: D.confidence, ctx: { topic: 'loan' }, actions: [{ label: 'Open Debt & EMIs', act: 'go-liab' }] };
    }
    // spending too much / where money goes
    if (/(spending too much|spend too much|overspend|where.*(money|spend)|am i spending|cut|reduce spending)/.test(t)) {
      var cats = [], k; for (k in D.byCat) { if (D.byCat.hasOwnProperty(k)) { cats.push([k, D.byCat[k]]); } }
      cats.sort(function (a, b) { return b[1] - a[1]; });
      if (!cats.length) { return missingAnswer(D, 'expenses for this month'); }
      var needsPct = D.inc ? (D.essential) / D.inc * 100 : null, wantsPct = D.inc ? (D.exp - (D.essential - D.emi)) / D.inc * 100 : null;
      var flags = [];
      for (k in D.byCat) { if (D.byCat.hasOwnProperty(k)) {
        var bu = C.budgetUtilisation(D.byCat[k], S.budgets[k]);
        if (bu !== null && bu > 100) { flags.push(k + ': ' + F.pct(bu) + ' of budget'); }
        else if (D.avg3[k] && D.byCat[k] > D.avg3[k] * 1.2) { flags.push(k + ': ' + F.pct((D.byCat[k] / D.avg3[k] - 1) * 100) + ' above your 3-month average'); }
      } }
      var tooMuch = (D.rate !== null && D.rate < S.settings.savingsTarget) || flags.length;
      return { sections: [section('Recommendation', [tooMuch ? 'Yes, a bit — savings rate is ' + F.pct(D.rate) + ' vs your ' + S.settings.savingsTarget + '% target' + (flags.length ? ' and ' + flags.length + ' categor' + (flags.length === 1 ? 'y is' : 'ies are') + ' running hot.' : '.') : 'No — you’re at ' + F.pct(D.rate) + ' savings vs your ' + S.settings.savingsTarget + '% target.']),
        section('Where your money goes (this month)', cats.slice(0, 5).map(function (x) { return x[0] + ' ' + m$(x[1]) + ' (' + F.pct(D.exp ? x[1] / D.exp * 100 : null) + ')'; }).concat([D.emi ? 'EMIs ' + m$(D.emi) : null])),
        section('How it was calculated', ['Needs (essential categories + EMIs) = ' + F.pct(needsPct) + ' of income', 'Flexible spending = ' + F.pct(wantsPct) + ' of income', 'Savings rate = surplus ÷ income = ' + F.pct(D.rate)]),
        section('Flags', flags.length ? flags : ['No category over budget or 20%+ above normal']),
        section('Alternatives', [cats.length ? 'Trimming ' + cats[0][0] + ' by 10% frees ' + m$(Math.round(cats[0][1] / 10)) + '/month.' : null]),
        section('Next step', [Object.keys(S.budgets).length ? 'Review flagged categories in Budgets.' : 'Set category budgets so I can flag overspending precisely.'])], confidence: D.confidence, ctx: { topic: 'spending' }, actions: [{ label: 'Open Budgets', act: 'go-budgets' }] };
    }
    // how much to save
    if (/(how much).*(save)|save every month|savings plan/.test(t)) {
      var target = Math.round(D.inc * S.settings.savingsTarget / 100), steps = [], left = Math.max(D.surplus, 0);
      if (D.coverage !== null && D.coverage < 6 && left > 0) { var efp = Math.min(left, Math.ceil(D.reserveGap / 12)); steps.push('Emergency fund: ' + m$(efp) + ' (closes the ' + m$(D.reserveGap) + ' gap in 12 months)'); left -= efp; }
      if (D.cardOut > 0 && left > 0) { var cp = Math.min(left, D.cardOut); steps.push('Credit-card dues: ' + m$(cp)); left -= cp; }
      if (D.commitments && left > 0) { var cm = Math.min(left, D.commitments); steps.push('Goals & SIPs already set: ' + m$(cm)); left -= cm; }
      if (left > 0) { steps.push('Purchase fund / extra investing: ' + m$(left)); }
      return { sections: [section('Recommendation', ['Save ' + m$(Math.max(D.surplus, 0)) + ' a month — ' + (D.surplus >= target ? 'that meets' : 'short of') + ' your ' + S.settings.savingsTarget + '% target (' + m$(target) + ').']),
        section('Suggested split', steps.length ? steps : ['No surplus to allocate this month']),
        section('How it was calculated', ['Surplus = income ' + m$(D.inc) + ' − spending ' + m$(D.exp) + ' − EMIs ' + m$(D.emi) + ' = ' + m$(D.surplus)]),
        section('Risks', ['Irregular expenses (insurance, festivals) aren’t in this month’s numbers unless you logged them.']),
        section('Alternatives', ['Automate the transfer on salary day so it happens before spending.']),
        section('Next step', ['Set or adjust monthly contributions in Savings & Goals.'])], confidence: D.confidence, ctx: { topic: 'save' }, actions: [{ label: 'Savings & Goals', act: 'go-goals' }] };
    }
    // prioritise this month
    if (/(prioriti[sz]e|focus on|what should i do|priority)/.test(t)) {
      var pri = [], ev = upcomingEvents(S, now, 30), due = sum(ev, function (e) { return e.type === 'purchase' || e.type === 'trip' ? 0 : (e.amount || 0); });
      if (due) { pri.push('Cover upcoming bills, EMIs and SIPs: ' + m$(due) + ' in the next 30 days.'); }
      if (D.cardOut > 0) { pri.push('Pay down credit cards (' + m$(D.cardOut) + ', ' + F.pct(D.cardUtil) + ' utilised) — highest interest first.'); }
      if (D.coverage !== null && D.coverage < 6) { pri.push('Grow the emergency fund toward 6 months (gap ' + m$(D.reserveGap) + ').'); }
      var ins = insights(S, D, now).filter(function (x) { return x.level !== 'info' && !/cards|ef|due7/.test(x.id); });
      for (i = 0; i < Math.min(2, ins.length); i++) { pri.push(ins[i].title + '.'); }
      if (D.plan.order.length) { var np = D.plan.plans[D.plan.order[0]]; pri.push('Purchase fund for ' + np.name + ': ' + np.label.toLowerCase() + '.'); }
      return { sections: [section('Recommendation', ['In this order:']), section('This month’s priorities', pri.length ? pri : ['Nothing urgent — keep logging spending.']),
        section('How it was calculated', ['Ranked by cost of delay: obligations → high-interest debt → safety net → goals → wants']),
        section('Your data', ['Surplus ' + m$(D.surplus) + ' · safe to spend ' + (D.safe ? m$(D.safe.amount) : '—')]),
        section('Risks', D.missing.length ? ['Missing: ' + D.missing.join(', ')] : ['None beyond the flags above']),
        section('Next step', ['Open Insights for the evidence behind each item.'])], confidence: D.confidence, ctx: { topic: 'priorities' }, actions: [{ label: 'Open Insights', act: 'go-insights' }] };
    }
    if (/(credit|cibil) ?score|improve (my )?(credit|score)|cibil|credit report|credit health/.test(t)) {
      var CBx = typeof FPCibil !== 'undefined' ? FPCibil : null;
      if (!S.credit || !CBx) { return { sections: [section('Recommendation', ['Upload your CIBIL report PDF in Credit Health and I\u2019ll analyse it.']), section('Next step', ['Money → Debt & EMIs → Credit Health → Upload CIBIL PDF'])], confidence: 'Low', ctx: {}, actions: [{ label: 'Open Credit Health', act: 'go-credit' }] }; }
      var an = CBx.analyse(S.credit, now);
      return { sections: [
        section('Recommendation', ['Score ' + S.credit.score + ' (' + (S.credit.band || '') + '). Biggest levers: ' + an.actions.slice(0, 2).map(function (x) { return x.title; }).join('; then ') + '.']),
        section('What\u2019s driving it', an.factors.map(function (f) { return f.name + ': ' + f.detail; })),
        section('How it was calculated', ['Card utilisation = card balances ÷ card limits = ' + Math.round(an.util) + '%', 'To reach 30%: pay ' + m$(an.toThirty * 100) + ' across cards', 'Enquiries counted from the report\u2019s enquiry list']),
        section('Risks', ['Score models aren\u2019t public; these are the factors bureaus say matter most, not a guaranteed number of points.']),
        section('Alternatives', ['If cash is short, a lower-rate personal loan to clear card balances drops utilisation — but only if you then stop using the cards heavily.']),
        section('Next step', ['Open Credit Health for the full action plan.'])
      ], confidence: 'High', ctx: { topic: 'credit' }, actions: [{ label: 'Open Credit Health', act: 'go-credit' }] };
    }
    if (/good (financial )?decision|is this (wise|smart)/.test(t)) {
      return { sections: [section('Tell me the decision', ['Which purchase or change? e.g. “Is buying a ₹1.2 lakh phone in January a good decision?”'])], confidence: D.confidence, ctx: c };
    }
    if (/emergency/.test(t)) {
      if (D.coverage === null) { return missingAnswer(D, 'an emergency fund and essential expenses'); }
      return { sections: [section('Recommendation', [D.coverage >= 6 ? 'Healthy: ' + D.coverage.toFixed(1) + ' months covered.' : 'Build it up: ' + D.coverage.toFixed(1) + ' months covered.']),
        section('How it was calculated', ['Emergency fund ' + m$(D.ef) + ' ÷ essential outflow ' + m$(D.essential) + '/month (essential spending + EMIs)']),
        section('Next step', [D.reserveGap ? m$(D.reserveGap) + ' more reaches 6 months.' : 'Keep it in a liquid account.'])], confidence: D.confidence, ctx: {} };
    }
    if (/(net worth|stand|health|overview|summary|how am i doing)/.test(t)) {
      return { sections: [section('Recommendation', ['Net worth ' + m$(D.nw) + ' · health ' + (D.health.score === null ? '—' : D.health.score + '/100') + '.']),
        section('Your data', ['Assets ' + m$(D.assets) + ' − liabilities ' + m$(D.liab), 'Surplus ' + m$(D.surplus) + '/month · savings rate ' + F.pct(D.rate), 'Debt-to-income ' + F.pct(D.dti) + ' · card utilisation ' + F.pct(D.cardUtil)]),
        section('Next step', ['Ask “what should I prioritise this month?”'])], confidence: D.confidence, ctx: {} };
    }
    return { sections: [section('I can help with', ['Can I afford a ₹1.2 lakh laptop in January?', 'How much money can I safely spend this month?', 'How much should I save every month?', 'Can I purchase a car next year?', 'Am I spending too much? / Where is my money going?', 'Can I clear my loan early?', 'How much money will I have after six months?', 'What should I prioritise this month?', 'What happens if my monthly expenses increase by ₹10,000?'])], confidence: D.confidence, ctx: c };
  }
  function missingAnswer(D, what) {
    return { sections: [section('I can’t answer this yet', ['Missing: ' + what + '.']), section('Next step', ['Add it in Money and ask again.'])], confidence: 'Low', ctx: {}, actions: [{ label: 'Open Money', act: 'go-money' }] };
  }

  api.buildData = buildData;
  api.upcomingEvents = upcomingEvents;
  api.insights = insights;
  api.answer = answer;
  api.parseMonth = parseMonth;
  api.amountsIn = amountsIn;
  api.monthName = monthName;
  api.desiredOf = desiredOf;
  return api;
})();
if (typeof module !== 'undefined') { module.exports = FPBrain; }
