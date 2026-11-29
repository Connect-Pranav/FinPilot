/* FinPilot web — dashboard cards, Purchase Planner, Budgets, Reports, Insights, Upcoming events. ES5 only. */
var PRI = [['essential', 'Essential'], ['important', 'Important'], ['lifestyle', 'Lifestyle']];
var PRI_COL = { essential: '#C8E4D9', important: '#C8DFF1', lifestyle: '#EFC8DD' };
var TIMING_COL = { buy_now: '#C8E4D9', this_month: '#C8E4D9', next_month: '#F6EACD', save_3: '#F6EACD', save_6: '#D9CBEF', postpone: '#F6D5C2', avoid: '#FFB4A8', incomplete: 'transparent' };
var PUR_IC = { Electronics: 'laptop', Travel: 'plane', Home: 'sofa', Personal: 'shirt', Lifestyle: 'head', Vehicle: 'car', Education: 'book', Other: 'box' };
var EV_IC = { bill: 'home', subscription: 'spark', emi: 'card', sip: 'chart', saving: 'target', purchase: 'bag', trip: 'plane' };
var EV_COL = { bill: '#F6D5C2', subscription: '#EFC8DD', emi: '#FFB4A8', sip: '#C8DFF1', saving: '#D9CBEF', purchase: '#EFC8DD', trip: '#C8E4D9' };

function metric(label, v, tint) {
  var col = { mint: '200,228,217', peach: '246,213,194', sky: '200,223,241', lav: '217,203,239', pink: '239,200,221', yellow: '246,234,205' }[tint];
  return '<div class="metric" style="border-color:rgba(' + col + ',var(--outline-a))"><div class="lbl">' + label + '</div><div class="mid' + (v < 0 ? ' neg' : '') + '">' + fmt(v) + '</div></div>';
}
function monthOf(m) { return m === null || m === undefined ? '—' : FPBrain.monthName(C.addMonths(new Date(today().getFullYear(), today().getMonth(), 1), m)); }
function ymLabel(ym) { return ym ? MONTHS[+ym.slice(5, 7) - 1] + ' ' + ym.slice(0, 4) : 'Any time'; }
function budgetSummary(m) {
  var t = 0, sp = 0, k; for (k in S.budgets) { if (S.budgets.hasOwnProperty(k)) { t += S.budgets[k]; sp += m.byCat[k] || 0; } }
  return t ? pct(sp / t * 100) + ' used' : 'Set up';
}
function freshness(m) {
  return '<div class="fresh"><div>' + icon('check', '#868B94', 14) + ' Data updated ' + (m.updatedAt ? FPFormat.istStamp(m.updatedAt) : '—') + '</div>' +
    '<div>Sources: ' + esc(m.sources.join(' · ')) + ' — figures are entered or imported, not live bank feeds.</div>' +
    (m.missing.length ? '<div class="warn">Missing: ' + esc(m.missing.join(', ')) + '</div>' : '') + '</div>';
}
function confPill(c) { return '<span class="conf conf-' + c.toLowerCase() + '" title="Confidence based on data completeness">' + c + ' confidence</span>'; }

/* ---------- dashboard cards ---------- */
function brainCard(m) {
  var ins = insightList(m), top = ins[0], h = '<div class="card c-pink"><div class="row sb"><h3 style="margin:0">' + icon('spark', '#EFC8DD') + ' Financial Brain</h3><button class="btn sm" data-act="tab" data-v="brain">Ask</button></div>';
  if (!top) { return h + '<div class="lbl" style="margin-top:6px">No insights yet — add income and expenses.</div></div>'; }
  h += '<div class="row tap" data-act="' + esc(top.act) + '" style="margin-top:10px;align-items:flex-start">' + icon(LEVEL_IC[top.level], LEVEL_COL[top.level]) + '<div class="grow"><div style="font-weight:600">' + esc(top.title) + '</div><div class="cap">' + esc(top.detail) + '</div></div></div>';
  var more = 0, i; for (i = 1; i < ins.length; i++) { if (ins[i].level !== 'info') { more++; } }
  return h + '<div class="row sb" style="margin-top:10px"><span class="cap">' + (more ? more + ' more alert' + (more === 1 ? '' : 's') : 'No other alerts') + '</span><button class="btn sm sec" data-act="go-insights">All insights</button></div></div>';
}
function purchaseCard(m) {
  var o = m.plan.order;
  if (!o.length) { return '<div class="card c-mint tap" data-act="add-purchase"><div class="row">' + icon('bag', '#C8E4D9') + '<div class="grow"><b>Plan a Purchase</b><div class="cap">Tell me what you want to buy and when — I’ll find the right time.</div></div>' + icon('plus', '#868B94', 18) + '</div></div>'; }
  var pl = m.plan.plans[o[0]], p = byId(S.purchases, pl.id), fund = p.saved || 0;
  return '<div class="card c-mint tap" data-act="pur:' + pl.id + '"><div class="row sb"><h3 style="margin:0">Next purchase</h3>' + timingPill(pl) + '</div>' +
    '<div class="row sb" style="margin-top:6px"><b>' + esc(p.name) + '</b><span class="mid">' + fmt(p.actual || p.price) + '</span></div>' +
    '<div style="margin:8px 0">' + bar((p.actual || p.price) ? fund / (p.actual || p.price) * 100 : 0, 'var(--mint)') + '</div>' +
    '<div class="row sb cap"><span>Fund ' + fmt(fund) + '</span><span>Recommended: <b style="color:var(--text)">' + monthOf(pl.recommendedMonth) + '</b></span></div></div>';
}
function eventsCard() {
  var ev = FPBrain.upcomingEvents(S, today(), 30), h = '<div class="card"><div class="row sb"><h3 style="margin:0">Upcoming</h3><button class="btn sm sec" data-act="go-events">30 days</button></div>', i;
  if (!ev.length) { return h + '<div class="cap" style="margin-top:6px">No bills, EMIs or planned items in the next 30 days. Add recurring expenses and EMI dates to see them here.</div></div>'; }
  for (i = 0; i < Math.min(ev.length, 4); i++) { h += eventRow(ev[i]); }
  return h + '</div>';
}
function eventRow(e) {
  return '<div class="row tap" data-act="' + esc(e.act) + '" style="padding:7px 0">' + '<span class="dot" style="background:' + EV_COL[e.type] + '"></span><div class="grow"><div class="trunc">' + esc(e.title) + '</div><div class="cap">' + fdateShort(e.date) + ' · ' + e.type + '</div></div><span class="num">' + (e.amount ? fmt(e.amount) : '') + '</span></div>';
}
function timingPill(pl) {
  return pl.timing === 'incomplete' ? '<span class="pill o">Need data</span>' : '<span class="pill" style="background:' + TIMING_COL[pl.timing] + '">' + esc(pl.label) + '</span>';
}

/* ---------- Budgets page ---------- */
function moneyBudgets(m) {
  var h = '', k, i, tot = 0, sp = 0, rows = '';
  for (i = 0; i < EXP_CATS.length; i++) {
    k = EXP_CATS[i]; var b = S.budgets[k], s = m.byCat[k] || 0;
    if (!b && !s) { continue; }
    if (b) { tot += b; sp += s; }
    var u = C.budgetUtilisation(s, b);
    rows += '<div style="padding:9px 0;border-top:1px solid rgba(52,57,65,.6)"><div class="row sb"><span><span class="dot" style="display:inline-block;background:' + CAT_COLORS[k] + ';margin-right:8px"></span>' + k + '</span><span class="num">' + fmt(s) + (b ? ' <span class="cap">/ ' + fmt(b) + '</span>' : ' <span class="cap">no budget</span>') + '</span></div>' +
      (b ? '<div style="margin-top:6px">' + bar(u, u > 100 ? 'var(--peach)' : CAT_COLORS[k]) + '</div><div class="cap" style="margin-top:3px">' + (u > 100 ? '<span class="warn">Over by ' + fmt(s - b) + '</span>' : fmt(b - s) + ' left') + (m.avg3[k] ? ' · 3-month avg ' + fmt(m.avg3[k]) : '') + '</div>' : '') + '</div>';
  }
  var tu = C.budgetUtilisation(sp, tot);
  h += '<div class="card c-mint"><div class="row sb"><div><div class="lbl">Budgeted spending · ' + MONTHS[today().getMonth()] + '</div><div class="big">' + fmt(sp) + (tot ? ' <span class="lbl">/ ' + fmt(tot) + '</span>' : '') + '</div></div><button class="btn sm" data-act="budgets">Edit</button></div>' + (tot ? '<div style="margin-top:8px">' + bar(tu, tu > 100 ? 'var(--peach)' : 'var(--mint)') + '</div>' : '<div class="note">Set limits per category to get overspending alerts.</div>') + '</div>';
  h += '<div class="card"><h3>By category</h3>' + (rows || '<div class="cap">No spending this month yet.</div>') + '</div>';
  if (m.inc > 0) {
    var needs = m.essential / m.inc * 100, wants = (m.exp - (m.essential - m.emi)) / m.inc * 100, save = m.rate;
    h += '<div class="card"><h3>Needs · Wants · Savings</h3><div class="kv"><span>Needs (essentials + EMIs)</span><span>' + pct(needs) + '</span></div><div class="kv"><span>Wants (flexible spending)</span><span>' + pct(wants) + '</span></div><div class="kv"><span>Savings (surplus)</span><span>' + pct(save) + '</span></div><div class="note">A common guide is 50 / 30 / 20. Calculated from this month’s entries.</div></div>';
  }
  return h;
}

/* ---------- Purchase Planner ---------- */
function screenPurchases(m) {
  var h = header('Purchase Planner', 'bag', '#EFC8DD') + segs('purchases', [['wishlist', 'Plan'], ['plan', 'Timeline'], ['history', 'History']], 'pink'), s = nav.seg.purchases, i;
  var plan = m.plan;
  if (s === 'history') {
    var done = S.purchases.filter(function (p) { return p.status === 'purchased' || p.status === 'cancelled'; });
    if (!done.length) { return h + emptyState('Nothing here yet', 'Purchased and cancelled items move here.'); }
    h += '<div class="list">';
    for (i = 0; i < done.length; i++) { h += '<div class="li" data-act="pur:' + done[i].id + '"><div class="grow"><div class="t">' + esc(done[i].name) + '</div><div class="s">' + (done[i].status === 'purchased' ? 'Purchased' + (done[i].purchasedOn ? ' ' + fdate(done[i].purchasedOn) : '') : 'Cancelled') + '</div></div><span class="num">' + fmt(done[i].actual || done[i].price) + '</span></div>'; }
    return h + '</div>';
  }
  if (!plan.order.length) { return h + emptyState('Plan a Purchase', 'Add an item, its rough price and when you’d like it. FinPilot works out when you can responsibly buy it.', 'add-purchase', 'Plan a Purchase'); }
  h += '<div class="card c-pink"><div class="row sb"><div><div class="lbl">Free cash / month</div><div class="big">' + fmt(plan.monthlyFree) + '</div></div><div style="text-align:right"><div class="lbl">Spendable now</div><div class="mid">' + fmt(plan.fundNow) + '</div></div></div>' +
    '<div class="note">After bills, EMIs and goal/SIP contributions. Emergency fund is never used' + (plan.reserveGap ? '; ' + fmt(plan.reserveGap) + ' still goes to the 3-month reserve first' : '') + '.</div>' + (plan.missing.length ? '<div class="note warn">Missing: ' + esc(plan.missing.join(', ')) + '</div>' : '') + '</div>';
  if (s === 'plan') {
    h += '<div class="card"><table class="tl"><tr><th>Item</th><th>Budget</th><th>Desired</th><th>Recommended</th></tr>';
    for (i = 0; i < plan.order.length; i++) {
      var pl = plan.plans[plan.order[i]], p = byId(S.purchases, pl.id), late = pl.byDesired === false;
      h += '<tr data-act="pur:' + pl.id + '"><td><span class="dot" style="display:inline-block;background:' + PRI_COL[pl.priority] + ';margin-right:6px"></span>' + esc(p.name) + '</td><td class="num">' + fmt(p.actual || p.price) + '</td><td>' + ymLabel(FPBrain.desiredOf(p)) + '</td><td class="' + (late ? 'warn' : '') + '">' + (pl.timing === 'incomplete' ? '—' : monthOf(pl.recommendedMonth)) + '</td></tr>';
    }
    h += '</table><div class="legend" style="margin-top:10px"><span><i style="background:#C8E4D9"></i>Essential</span><span><i style="background:#C8DFF1"></i>Important</span><span><i style="background:#EFC8DD"></i>Lifestyle</span></div></div>';
    return h + '<div class="note">Purchases are funded one at a time: Essential → Important → Lifestyle, then by desired date. Dates recalculate whenever your income, expenses or balances change.</div>';
  }
  for (i = 0; i < plan.order.length; i++) {
    var q = plan.plans[plan.order[i]], it = byId(S.purchases, q.id), price = it.actual || it.price, prog = price ? Math.min((it.saved || 0) / price * 100, 100) : 0;
    h += '<div class="card tap" data-act="pur:' + q.id + '" style="border-color:' + PRI_COL[q.priority] + '55"><div class="row">' + '<div class="chip-ic" style="width:44px;height:44px">' + icon(PUR_IC[it.category] || 'box', '#C8DFF1', 26) + '</div>' +
      '<div class="grow"><div class="row sb"><b class="trunc">' + esc(it.name) + '</b>' + timingPill(q) + '</div><div class="row sb" style="margin:2px 0 6px"><span class="mid">' + fmt(price) + '</span><span class="cap">' + labelOf(PRI, q.priority) + '</span></div>' +
      '<div class="row sb cap"><span>Wanted: ' + ymLabel(FPBrain.desiredOf(it)) + '</span><span>Best: <b style="color:var(--text)">' + (q.timing === 'incomplete' ? '—' : monthOf(q.recommendedMonth)) + '</b></span></div>' +
      (it.saved ? '<div style="margin-top:6px">' + bar(prog, 'var(--pink)') + '</div>' : '') + '</div></div></div>';
  }
  return h;
}
function purchaseForm(p) {
  p = p || { category: 'Other', priority: 'important', status: 'wishlist' };
  var more = fld('Saved so far (₹)', 'saved', rupees(p.saved), 'number') + sel('Category', 'category', PUR_CATS, p.category) + fld('Link', 'url', p.url || '', 'url') +
    (p.id ? sel('Status', 'status', PUR_ST, p.status) : '');
  openSheet(sheetForm(p.id ? 'Edit purchase' : 'Plan a Purchase', 'purchase',
    fld('Item', 'name', p.name || '', 'text', ' required autofocus placeholder="e.g. iPhone"') +
    '<div class="fld2">' + fld('Estimated amount (₹)', 'price', rupees(p.actual || p.price), 'number', ' required') + fld('Desired month', 'desired', FPBrain.desiredOf(p) || '', 'month') + '</div>' +
    sel('Priority', 'priority', PRI, C.normPriority(p.priority)) + fld('Notes (optional)', 'notes', p.notes || '') +
    '<details' + (p.id ? ' open' : '') + '><summary class="lbl" style="padding:6px 0 12px;cursor:pointer">More options</summary>' + more + '</details>', p.id, p.id ? 'del-purchase' : null));
}
function purchaseDetail(p) {
  var m = metrics(), pl = m.plan.plans[p.id], price = p.actual || p.price, h = '<h2>' + esc(p.name) + '</h2>', closed = p.status === 'purchased' || p.status === 'cancelled';
  h += '<div class="row sb"><span class="big">' + fmt(price) + '</span>' + (pl ? timingPill(pl) : '<span class="pill o">' + labelOf(PUR_ST, p.status) + '</span>') + '</div>';
  if (pl && !closed) {
    var desired = FPBrain.desiredOf(p), rec = pl.recommendedMonth;
    h += '<div class="card c-pink" style="margin-top:10px"><div class="row">' + icon('spark', '#EFC8DD') + '<b>' + esc(pl.label) + (rec !== null && rec > 0 && pl.timing !== 'incomplete' ? ' · ' + monthOf(rec) : '') + '</b><span class="grow"></span>' + confPill(m.confidence) + '</div>';
    for (var i = 0; i < pl.reasons.length; i++) { h += '<div class="lbl" style="margin-top:6px">' + esc(pl.reasons[i]) + '</div>'; }
    h += '</div><div class="card"><h3>Feasibility</h3>' +
      kv('1. Afford it today?', pl.affordableToday ? 'Yes' : 'No') +
      kv('2. By your desired date?', desired ? (pl.byDesired ? 'Yes — ' + ymLabel(desired) : 'No — ' + ymLabel(desired) + ' is too early') : 'No date set') +
      kv('3. Fund left after buying', pl.leftoverAfter === null ? '—' : fmt(pl.leftoverAfter)) +
      kv('4. Affects savings?', 'No — goal & SIP contributions (' + fmt(m.commitments) + '/mo) stay intact') +
      kv('5. Affects emergency reserve?', desired && pl.emergencyHit ? 'Buying in ' + ymLabel(desired) + ' would need ' + fmt(pl.shortfallAtDesired) + ' from it' : 'No') +
      kv('6. Earliest sensible date', pl.timing === 'incomplete' ? '—' : monthOf(rec)) +
      kv('7. Monthly saving needed', desired && pl.requiredMonthly !== null ? fmt(pl.requiredMonthly) + ' to hit ' + ymLabel(desired) + ' (available ' + fmt(pl.monthlyAvailable) + ')' : 'Set a desired month') +
      kv('8. Better alternative', desired && !pl.byDesired && pl.affordableAtDesired > 0 ? 'A ' + fmt(pl.affordableAtDesired) + ' budget fits ' + ymLabel(desired) : (m.cardOut > 0 ? 'Clear card dues first' : 'None needed')) +
      '<div class="note">Planning estimate from your entered data (' + (m.updatedAt ? FPFormat.istStamp(m.updatedAt) : '—') + '). Assumes this month’s income and spending continue.</div></div>';
    h += '<form data-form="addsaved" data-id="' + p.id + '" class="row" style="margin-bottom:8px"><label class="fld grow" style="margin:0"><span class="sr">Add to purchase fund</span><input name="amt" type="number" inputmode="decimal" placeholder="Add to purchase fund (₹)" min="0" step="any"></label><button class="btn sm" style="min-height:44px">Add</button></form>';
  }
  h += (p.url ? '<a class="btn sec block" style="text-align:center;text-decoration:none;margin-bottom:8px" href="' + esc(p.url) + '" target="_blank" rel="noopener">Open link</a>' : '') +
    '<div class="acts"><button class="btn sec" data-act="edit-purchase" data-id="' + p.id + '">Edit</button>' + (!closed ? '<button class="btn sec" data-act="cancel-pur" data-id="' + p.id + '">Cancel plan</button><button class="btn" data-act="bought" data-id="' + p.id + '">Purchased</button>' : '<button class="btn" data-act="close">Done</button>') + '</div>' +
    '<div class="note">FinPilot never buys anything or moves money — it only plans.</div>';
  openSheet(h);
}
function kv(k, v) { return '<div class="kv"><span>' + k + '</span><span style="text-align:right;max-width:58%">' + v + '</span></div>'; }

/* ---------- Reports (pushed) ---------- */
function screenReports() {
  if (!nav.repMonth) { nav.repMonth = new Date(today().getFullYear(), today().getMonth(), 1); }
  var rm = nav.repMonth, isNow = C.monthKey(rm) === C.monthKey(today()), ref = isNow ? today() : new Date(rm.getFullYear(), rm.getMonth() + 1, 0);
  var m = FPBrain.buildData(S, ref), prev = FPBrain.buildData(S, new Date(rm.getFullYear(), rm.getMonth(), 0)), h = pushHeader('Reports'), i;
  h += '<div class="card c-yellow"><div class="row sb"><button class="iconbtn" data-act="repnav" data-v="-1" aria-label="Previous month">' + icon('back') + '</button><div class="mid">' + monthLabel(rm) + (isNow ? ' · so far' : '') + '</div><button class="iconbtn" data-act="repnav" data-v="1" aria-label="Next month"' + (isNow ? ' disabled style="opacity:.3"' : '') + '>' + icon('chev') + '</button></div></div>';
  h += '<div class="card"><h3>Income vs expenditure</h3>' + barChart(['Income', 'Spending', 'EMIs', 'Surplus'], [{ name: monthLabel(rm), color: '#D9CBEF', values: [m.inc, m.exp, m.emi, Math.max(m.surplus, 0)] }], 120) +
    kv('Savings rate', pct(m.rate) + (prev.rate !== null && m.rate !== null ? ' (' + (m.rate >= prev.rate ? '+' : '') + (m.rate - prev.rate).toFixed(1) + ' pts vs last month)' : '')) + kv('Fixed / flexible', fmt(m.fixed) + ' / ' + fmt(m.variable)) + kv('Subscriptions', fmt(m.subs)) + '</div>';
  h += '<div class="card"><h3>Debt position</h3>' + kv('Outstanding', fmt(m.liab)) + kv('EMIs', fmt(m.emi) + '/month') + kv('Debt-to-income', pct(m.dti)) + kv('Card utilisation', pct(m.cardUtil)) + '<div class="note">Balances are the latest you entered or imported, not month-end statements.</div></div>';
  var keys = [], k; for (k in S.snapshots) { if (S.snapshots.hasOwnProperty(k)) { keys.push(k); } } keys.sort();
  var nwVals = [], nwLab = []; for (i = Math.max(0, keys.length - 12); i < keys.length; i++) { nwVals.push(S.snapshots[keys[i]] / 100); nwLab.push(MONTHS[+keys[i].slice(5) - 1]); }
  h += '<div class="card"><h3>Net worth</h3><div class="big">' + fmt(m.nw) + '</div>' + (nwVals.length > 1 ? lineChart(nwLab, nwVals, '#C8DFF1') : '<div class="note">Movement appears after a second month of tracking (snapshots are saved monthly).</div>') + '</div>';
  var rows = ''; for (k in S.budgets) { if (S.budgets.hasOwnProperty(k)) { var u = C.budgetUtilisation(m.byCat[k] || 0, S.budgets[k]); rows += kv(k, fmt(m.byCat[k] || 0) + ' / ' + fmt(S.budgets[k]) + ' · <span class="' + (u > 100 ? 'warn' : 'pos') + '">' + pct(u) + '</span>'); } }
  h += '<div class="card"><h3>Budget performance</h3>' + (rows || '<div class="cap">No budgets set.</div>') + '</div>';
  var ins = FPBrain.insights(S, m, ref).filter(function (x) { return x.level !== 'info'; }), recs = '';
  for (i = 0; i < Math.min(ins.length, 4); i++) { recs += '<li>' + esc(ins[i].title) + '</li>'; }
  if (m.safe) { recs += '<li>Plan next month’s flexible spending around ' + fmt(Math.max(m.inc - m.fixed - m.emi - m.commitments, 0)) + ' (income − fixed − EMIs − commitments).</li>'; }
  h += '<div class="card c-pink"><h3>Next-month recommendations</h3><ul class="recs">' + (recs || '<li>Keep logging — nothing flagged.</li>') + '</ul></div>';
  h += '<div class="card"><h3>Forecast assumptions</h3><ul class="recs">' + m.assumptions.map(function (a) { return '<li>' + esc(a) + '</li>'; }).join('') + '</ul>' + freshness(m) + '</div>';
  return h;
}

/* ---------- Insights (pushed) ---------- */
function screenInsights(m) {
  var all = insightList(m), h = pushHeader('Insights'), groups = ['Daily', 'Weekly', 'Monthly'], g, i;
  h += '<div class="lbl" style="margin:-6px 2px 12px">Re-analysed every time your data changes. Each insight shows the rule and evidence behind it.</div>';
  for (g = 0; g < groups.length; g++) {
    var items = all.filter(function (x) { return x.cadence === groups[g]; });
    if (!items.length) { continue; }
    h += '<div class="sec-t"><span>' + groups[g] + '</span></div>';
    for (i = 0; i < items.length; i++) {
      var x = items[i];
      h += '<div class="card" style="border-color:' + LEVEL_COL[x.level] + '66"><div class="row" style="align-items:flex-start">' + icon(LEVEL_IC[x.level], LEVEL_COL[x.level]) + '<div class="grow"><div style="font-weight:600">' + esc(x.title) + '</div><div class="lbl" style="margin-top:2px">' + esc(x.detail) + '</div>' +
        (x.evidence.length ? '<div class="ev">' + x.evidence.map(function (e) { return esc(e); }).join('<br>') + '</div>' : '') +
        '<div class="row sb" style="margin-top:8px">' + confPill(x.confidence) + '<span><button class="btn sm sec" data-act="dismiss" data-v="' + esc(x.id) + '">Dismiss</button> <button class="btn sm" data-act="' + esc(x.act) + '">Open</button></span></div></div></div></div>';
    }
  }
  var dis = 0, k; for (k in S.insightState.dismissed) { if (S.insightState.dismissed.hasOwnProperty(k)) { dis++; } }
  if (dis) { h += '<button class="btn ghost block" data-act="undismiss">Show ' + dis + ' dismissed</button>'; }
  return h + freshness(m);
}

/* ---------- Upcoming events (pushed) ---------- */
function screenEvents() {
  var ev = FPBrain.upcomingEvents(S, today(), 30), h = pushHeader('Upcoming · 30 days'), i, tot = 0;
  for (i = 0; i < ev.length; i++) { if (ev[i].type !== 'purchase' && ev[i].type !== 'trip') { tot += ev[i].amount || 0; } }
  h += '<div class="card c-peach"><div class="lbl">Committed outflow, next 30 days</div><div class="big">' + fmt(tot) + '</div><div class="note">Bills, subscriptions, EMIs, SIPs and goal contributions. Planned purchases and trips listed separately.</div></div>';
  if (!ev.length) { return h + emptyState('Nothing scheduled', 'Mark expenses as monthly and set EMI due days to see them here.', 'go-exp', 'Open expenses'); }
  h += '<div class="card">'; for (i = 0; i < ev.length; i++) { h += eventRow(ev[i]); } h += '</div>';
  var noDue = S.liabilities.filter(function (l) { return l.emi && !l.dueDay && !l.startDate; });
  if (noDue.length) { h += '<div class="note warn">Set EMI due day for: ' + esc(noDue.map(function (l) { return l.name; }).join(', ')) + '</div>'; }
  return h;
}
