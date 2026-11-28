/* FinPilot assistant — on-device, deterministic. Every number comes from FPCalc.
   AIProvider abstraction: 'local' answers here; an LLM provider can be plugged in later
   via a secure backend to rephrase these structured answers (never to compute them). */
var AIProvider = {
  name: 'local',
  answer: function (q) { return localAnswer(q); }
};
var MONTH_RX = /(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*/;
function targetMonths(q) {
  var t = today(), mm;
  if (/next month/.test(q)) { return 1; }
  if (/this month|now|today/.test(q)) { return 0; }
  mm = q.match(MONTH_RX);
  if (mm) {
    var idx = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].indexOf(mm[1]);
    var diff = idx - t.getMonth(); if (diff < 0) { diff += 12; }
    return diff;
  }
  var inM = q.match(/in (\d+) months?/); if (inM) { return +inM[1]; }
  return null;
}
function reply(sections, reco) { return { sections: sections, reco: reco }; }
function missingBasics(m) {
  var miss = [];
  if (!m.inc) { miss.push('monthly income'); }
  if (!m.exp && !m.emi) { miss.push('monthly expenses'); }
  return miss;
}
function localAnswer(raw) {
  var q = String(raw).toLowerCase(), m = metrics(), amt = C.parseAmount(raw), i;
  var miss = missingBasics(m);
  var missLine = miss.length ? ['Missing: ' + miss.join(', ') + ' — answers will be rough until you add these.'] : [];

  // ---- SIP increase
  if (/sip/.test(q) && /(increase|raise|add|more|top ?up|step)/.test(q) && amt) {
    var r = S.settings.expectedReturn, y10 = C.sipFutureValue(amt, r, 120), y5 = C.sipFutureValue(amt, r, 60);
    return reply([
      ['Summary', ['An extra ' + fmt(amt) + '/month could grow to about ' + fmtC(y10) + ' in 10 years.']],
      ['Calculation', ['SIP future value at ' + r + '% a year (your assumption), monthly compounding', '5 years: ' + fmt(y5) + ' (you put in ' + fmt(amt * 60) + ')', '10 years: ' + fmt(y10) + ' (you put in ' + fmt(amt * 120) + ')']],
      ['Risks', ['Market returns vary; ' + r + '% is an assumption, not a promise.', m.surplus - m.goalContrib < amt ? 'This is more than your spare surplus of ' + fmt(Math.max(m.surplus - m.goalContrib, 0)) + '.' : 'Fits within your spare surplus of ' + fmt(m.surplus - m.goalContrib) + '.'].concat(missLine)],
      ['Next action', [m.cardOut > 0 ? 'Card balances cost far more than equity returns — clear those first.' : 'Increase the SIP from your bank/AMC app and update it under Investments → SIP.']]
    ], m.cardOut > 0 ? 'Pay down card dues before raising the SIP.' : 'Go ahead if this amount is spare every month.');
  }
  // ---- purchase / trip affordability
  if (/(buy|afford|purchase|trip|travel|vacation|holiday)/.test(q) && amt) {
    var tm = targetMonths(q), item = { name: /trip|travel|vacation|holiday/.test(q) ? 'Trip' : 'Purchase', price: amt, saved: 0 };
    var a = C.affordability(item, affCtx(m));
    var calc = ['Price ' + fmt(amt), 'Monthly surplus ' + fmt(m.surplus) + ' (income ' + fmt(m.inc) + ' − spending ' + fmt(m.exp) + ' − EMIs ' + fmt(m.emi) + ')',
      'Goal & SIP commitments ' + fmt(m.goalContrib) + '/mo', 'Emergency fund ' + fmt(m.ef) + (m.coverage !== null ? ' = ' + m.coverage.toFixed(1) + ' months of essentials' : '')];
    if (a.monthly) { calc.push('At ' + fmt(a.monthly) + '/mo set aside → ' + (a.months ? plural(a.months, 'month') : '—')); }
    var timing = '';
    if (tm !== null && a.months !== null && a.status !== 'now') { timing = a.months <= tm ? ' Your timeline of ' + plural(tm, 'month') + ' works at this pace.' : ' That’s later than your timeline of ' + plural(tm, 'month') + '.'; }
    return reply([
      ['Summary', [a.label + '.' + timing]],
      ['Calculation', calc],
      ['Why', a.reasons],
      ['Assumptions', a.assumptions.length ? a.assumptions : ['—']],
      ['Next action', [a.status === 'incomplete' ? 'Add ' + a.missing.join(', ') + ' in Money.' : 'Add it to Purchases to track savings and get reminders.']]
    ], a.status === 'now' ? 'You can buy it now without touching your safety net.' : a.status === 'later' ? 'Save for it — no-cost EMI only if you’d otherwise pay cash on the same date.' : a.status === 'delay' ? 'Wait: fix debt / emergency fund first, then save for it.' : a.status === 'risky' ? 'Not recommended right now.' : 'Add the missing data first.');
  }
  // ---- emergency fund
  if (/emergency/.test(q)) {
    if (m.coverage === null) { return reply([['Summary', ['I can’t calculate this yet.']], ['Missing', ['Mark an asset as your emergency fund and add essential expenses (housing, food, transport, utilities, health, insurance, education).']]], null); }
    var need6 = m.essential * 6 - m.ef;
    return reply([
      ['Summary', ['Your emergency fund covers ' + m.coverage.toFixed(1) + ' months.']],
      ['Calculation', ['Emergency fund ' + fmt(m.ef), 'Essential outflow ' + fmt(m.essential) + '/mo (essential spending + EMIs)', fmt(m.ef) + ' ÷ ' + fmt(m.essential) + ' = ' + m.coverage.toFixed(1) + ' months']],
      ['Recommendation', [m.coverage >= 6 ? 'You’re at or above the 6-month mark.' : 'To reach 6 months you need ' + fmt(Math.max(need6, 0)) + ' more' + (m.surplus > 0 ? ' — about ' + plural(Math.ceil(need6 / m.surplus), 'month') + ' of full surplus.' : '.')]]
    ], m.coverage >= 6 ? 'Healthy buffer.' : m.coverage >= 3 ? 'Okay, keep building to 6 months.' : 'Priority: build this up.');
  }
  // ---- overspending
  if (/(overspend|over spend|spending too|where.*(money|spend)|cut|reduce)/.test(q)) {
    var t = today(), by = C.expensesByCategory(S.expenses, t), lines = [], k, over = [];
    for (k in by) {
      if (!by.hasOwnProperty(k)) { continue; }
      var avg = 0, n = 0, j;
      for (j = 1; j <= 3; j++) { var mv = C.expensesByCategory(S.expenses, C.addMonths(new Date(t.getFullYear(), t.getMonth(), 1), -j))[k]; if (mv) { avg += mv; n++; } }
      avg = n ? avg / n : 0;
      var u = C.budgetUtilisation(by[k], S.budgets[k]);
      if (u !== null && u > 100) { over.push(k + ': ' + fmt(by[k]) + ' vs budget ' + fmt(S.budgets[k]) + ' (' + pct(u) + ')'); }
      else if (avg && by[k] > avg * 1.2) { over.push(k + ': ' + fmt(by[k]) + ', ' + pct((by[k] / avg - 1) * 100) + ' above your 3-month average'); }
      lines.push({ k: k, v: by[k] });
    }
    lines.sort(function (x, y) { return y.v - x.v; });
    var top = [];
    for (i = 0; i < Math.min(3, lines.length); i++) { top.push(lines[i].k + ' ' + fmt(lines[i].v) + ' (' + pct(lines[i].v / m.exp * 100) + ')'); }
    if (!lines.length) { return reply([['Summary', ['No spending logged this month yet.']], ['Next action', ['Log expenses in Money → Expenses.']]], null); }
    return reply([
      ['Summary', [over.length ? plural(over.length, 'category') + ' running hot this month.' : 'Nothing is over budget or well above your usual this month.']],
      ['Biggest categories', top],
      ['Flags', over.length ? over : ['None']],
      ['Next action', [Object.keys(S.budgets).length ? 'Review the flagged categories.' : 'Set category budgets so I can flag overspending precisely.']]
    ], over.length ? 'Trim ' + over[0].split(':')[0] + ' first.' : null);
  }
  // ---- how much to save
  if (/(save|saving)/.test(q)) {
    var steps = [], left = m.surplus;
    if (m.surplus <= 0) { return reply([['Summary', ['There’s no surplus this month (' + fmt(m.surplus) + ').']], ['Calculation', ['Income ' + fmt(m.inc) + ' − spending ' + fmt(m.exp) + ' − EMIs ' + fmt(m.emi)]], ['Next action', ['Look at the biggest spending categories or high-interest debt.']].concat([])], 'Focus on cutting outflow first.'); }
    if (m.coverage !== null && m.coverage < 6) { var ef = Math.min(left, Math.max(Math.ceil((m.essential * 6 - m.ef) / 6), 0)); if (ef > 0) { steps.push('Emergency fund: ' + fmt(ef)); left -= ef; } }
    if (m.cardOut > 0) { var cp = Math.min(left, m.cardOut); steps.push('Credit card dues: ' + fmt(cp) + ' (highest rate first)'); left -= cp; }
    for (i = 0; i < S.goals.length && left > 0; i++) { var gp = C.goalProjection(S.goals[i], today(), S.goals[i].ratePct || 0); if (gp.required) { var gx = Math.min(left, gp.required); steps.push(S.goals[i].name + ': ' + fmt(gx)); left -= gx; } }
    if (left > 0) { steps.push('Invest / flexible savings: ' + fmt(left)); }
    return reply([
      ['Summary', ['You can set aside up to ' + fmt(m.surplus) + ' this month (' + pct(m.rate) + ' of income; target ' + S.settings.savingsTarget + '%).']],
      ['Suggested split', steps],
      ['Calculation', ['Income ' + fmt(m.inc) + ' − spending ' + fmt(m.exp) + ' − EMIs ' + fmt(m.emi) + ' = ' + fmt(m.surplus)]].concat(missLine.length ? [['Missing', missLine]] : [])
    ], 'Automate the transfer on salary day.');
  }
  // ---- invest to reach goal
  if (/(invest|reach|goal)/.test(q)) {
    if (!S.goals.length) { return reply([['Summary', ['You haven’t set any goals yet.']], ['Next action', ['Add a goal under Home → Goals with a target amount and date.']]], null); }
    var gl = [], r2 = S.settings.expectedReturn;
    for (i = 0; i < S.goals.length; i++) {
      var g = S.goals[i];
      if (!g.targetDate) { gl.push(g.name + ': add a target date'); continue; }
      var mo = C.monthsBetween(today(), C.parseISO(g.targetDate));
      var req = C.requiredMonthly(g.target, g.current, mo, r2), req0 = C.requiredMonthly(g.target, g.current, mo, 0);
      gl.push(g.name + ': ' + (req === null ? 'target date has passed' : fmt(req) + '/mo at ' + r2 + '% est. (' + fmt(req0) + '/mo with no growth) for ' + plural(mo, 'month')));
    }
    return reply([['Summary', ['Monthly investment needed per goal:']], ['Calculation', gl], ['Assumptions', [r2 + '% annual return is your setting (Settings → Financial preferences). Equity returns are not guaranteed.']]], null);
  }
  // ---- debt
  if (/(debt|loan|credit card|card|emi|payoff|pay off)/.test(q)) {
    if (!S.liabilities.length) { return reply([['Summary', ['No liabilities recorded.']]], null); }
    var ls = S.liabilities.slice().sort(function (x, y) { return (y.ratePct || (y.kind === 'creditCard' ? 40 : 12)) - (x.ratePct || (x.kind === 'creditCard' ? 40 : 12)); }), dl = [];
    for (i = 0; i < Math.min(ls.length, 5); i++) { dl.push(ls[i].name + ' — ' + fmt(ls[i].outstanding) + (ls[i].ratePct ? ' @ ' + ls[i].ratePct + '%' : ls[i].kind === 'creditCard' ? ' (card rate not set; typically 36–48%)' : '')); }
    var months = m.surplus > 0 ? Math.ceil(m.cardOut / m.surplus) : null;
    return reply([
      ['Summary', ['Total debt ' + fmt(m.liab) + '; cards ' + fmt(m.cardOut) + (m.cardUtil !== null ? ' (' + pct(m.cardUtil) + ' utilised)' : '') + '.']],
      ['Pay in this order (highest interest first)', dl],
      ['Calculation', [months !== null && m.cardOut ? 'Putting your full surplus of ' + fmt(m.surplus) + ' to cards clears them in about ' + plural(months, 'month') + ' (before interest).' : 'No surplus to direct to repayment right now.']],
      ['Risks', ['Paying only the minimum on cards keeps balances growing at 3–4% a month.']]
    ], 'Avalanche: pay minimums on all, extra on the highest-rate card.');
  }
  // ---- overall
  if (/(stand|net worth|health|overview|summary|how am i)/.test(q)) {
    return reply([
      ['Summary', ['Net worth ' + fmt(m.nw) + ', health score ' + (m.health.score === null ? '—' : m.health.score + '/100') + '.']],
      ['Calculation', ['Assets ' + fmt(m.assets) + ' − liabilities ' + fmt(m.liab), 'Surplus ' + fmt(m.surplus) + '/mo · savings rate ' + pct(m.rate), 'Emergency cover ' + (m.coverage === null ? '—' : m.coverage.toFixed(1) + ' months'), 'Card utilisation ' + pct(m.cardUtil)]].concat(missLine.length ? [['Missing', missLine]] : [])
    ], null);
  }
  return reply([['I can help with', ['“Can I buy a ₹1.2 lakh laptop next month?”', '“How much should I save this month?”', '“Where am I overspending?”', '“How many months of emergency fund do I have?”', '“Can I afford a ₹60k trip in December?”', '“How much should I invest to reach my goal?”', '“What if I increase my SIP by ₹5,000?”', '“How do I pay off my debt?”']]], null);
}
function renderAnswer(a) {
  var h = '', i, j;
  for (i = 0; i < a.sections.length; i++) {
    h += '<h4>' + esc(a.sections[i][0]) + '</h4>';
    var items = a.sections[i][1];
    if (items.length === 1) { h += '<div>' + esc(items[0]) + '</div>'; } else { h += '<ul>'; for (j = 0; j < items.length; j++) { h += '<li>' + esc(items[j]) + '</li>'; } h += '</ul>'; }
  }
  if (a.reco) { h += '<div class="reco"><b>Recommendation:</b> ' + esc(a.reco) + '</div>'; }
  return h;
}
function screenAI() {
  var h = header('FinPilot AI', 'spark', '#EFC8DD'), i;
  h += '<div class="chat" id="chat">';
  if (!S.chat.length) {
    h += '<div class="msg ai"><h4>Hi' + (S.profile.name ? ' ' + esc(S.profile.name) : '') + '</h4><div>Ask me about purchases, savings, goals or debt. I work on your phone with your FinPilot numbers — every figure comes from the calculation engine, and nothing is sent anywhere.</div></div>';
  }
  for (i = 0; i < S.chat.length; i++) {
    var c = S.chat[i];
    h += c.me ? '<div class="msg me">' + esc(c.text) + '</div>' : '<div class="msg ai">' + renderAnswer(c.a) + '</div>';
  }
  h += '</div>';
  return h;
}
function composer() {
  var chips = ['Analyse a purchase', 'How much to save?', 'Emergency fund', 'Overspending?', 'Pay off debt', 'Reach my goal'];
  var q = ['Can I buy a ₹1.2 lakh laptop next month?', 'How much should I save this month?', 'How many months of emergency fund do I have?', 'Where am I overspending?', 'How do I pay off my debt?', 'How much should I invest to reach my goal?'];
  var h = '<div class="composer"><div class="chips">', i;
  for (i = 0; i < chips.length; i++) { h += '<button data-act="ask" data-v="' + esc(q[i]) + '">' + chips[i] + '</button>'; }
  return h + '</div><form class="inbox" data-form="ask"><input name="q" placeholder="Ask anything about your money…" aria-label="Ask FinPilot" autocomplete="off"><button aria-label="Send">' + icon('send', '#16131c', 18) + '</button></form>' +
    (S.chat.length ? '<div style="text-align:center;margin-top:6px"><button class="btn sm ghost" data-act="clear-chat" style="min-height:28px;padding:4px 10px">Clear chat</button></div>' : '') + '</div>';
}
function ask(text) {
  if (!text || !text.replace(/\s/g, '')) { return; }
  S.chat.push({ me: true, text: text });
  S.chat.push({ me: false, a: AIProvider.answer(text) });
  if (S.chat.length > 40) { S.chat = S.chat.slice(-40); }
  save(); render();
  var sc = document.querySelector('.screen'); if (sc) { sc.scrollTop = sc.scrollHeight; }
}
