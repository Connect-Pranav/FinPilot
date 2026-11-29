/* FinPilot — Debt-Free Plan (3 · 6 · 9 months). Uses FPCalc.recoveryPlan; nothing here moves money. ES5. */
function planInputs(m, over) {
  over = over || {};
  var cards = [], loanEmi = 0, i;
  for (i = 0; i < S.liabilities.length; i++) {
    var l = S.liabilities[i];
    if (l.closed) { continue; }
    if (l.kind === 'creditCard') { if ((l.outstanding || 0) > 0) { cards.push({ id: l.id, name: l.name, balance: l.outstanding, limit: l.limit || 0, apr: over.apr !== undefined ? over.apr(l) : l.ratePct, emi: l.emi || 0 }); } }
    else { loanEmi += l.emi || 0; }
  }
  return { income: m.inc + (over.income || 0), living: Math.max(m.exp - (over.cut || 0), 0), loanEmi: loanEmi, cards: cards, emergency: m.ef, essential: Math.max(m.essential, 1), months: 12 };
}
function planIssues(m) {
  var out = [];
  if (!(m.inc > 0)) { out.push({ t: 'Monthly income is missing', s: 'Add your take-home salary in Money → Income.', act: 'upd-income' }); }
  else if (m.inc < 100000) { out.push({ t: 'Income is saved as ' + fmtFull(m.inc), s: 'That looks like a unit mistake (did you mean ' + fmtFull(m.inc * 100000) + ' — Lakh — or ' + fmtFull(m.inc * 1000) + ' — Thousand?). Fix it in Money → Income.', act: 'upd-income' }); }
  if (!S.expenses.length) { out.push({ t: 'Monthly expenses are missing', s: 'Add rent, food, transport and bills so the plan knows your real outflow.', act: 'go-exp' }); }
  var tiny = S.expenses.filter(function (e) { return e.amount > 0 && e.amount < 10000; });
  if (tiny.length) { out.push({ t: tiny.length + ' expense' + (tiny.length === 1 ? '' : 's') + ' under ₹100', s: tiny.slice(0, 3).map(function (e) { return (e.note || e.category) + ' ' + fmtFull(e.amount); }).join(', ') + ' — check the unit (Thousand/Lakh).', act: 'go-exp' }); }
  if (!S.assets.length) { out.push({ t: 'No bank balance recorded', s: 'Add your savings account balance (even if small) so “Available” is real.', act: 'upd-assets' }); }
  return out;
}
function screenPlan(m) {
  var h = pushHeader('Debt-Free Plan'), i;
  h += '<div class="row sb" style="margin:-8px 2px 12px;gap:10px;align-items:flex-start"><div class="lbl">Where every rupee goes, month by month — and where you’ll be in 3, 6 and 9 months.</div><button class="chipbtn" data-act="update">✎ Update</button></div>';
  var issues = planIssues(m);
  if (issues.length) {
    h += '<div class="card" style="border-color:rgba(255,180,168,.6)"><h3>' + icon('alert', '#FFB4A8') + ' Fix these first — the plan uses them</h3>';
    for (i = 0; i < issues.length; i++) { h += '<div class="row tap" data-act="' + issues[i].act + '" style="padding:7px 0;align-items:flex-start"><div class="grow"><b>' + esc(issues[i].t) + '</b><div class="cap">' + esc(issues[i].s) + '</div></div>' + icon('chev', '#868B94', 18) + '</div>'; }
    h += '</div>';
    if (!(m.inc >= 100000)) { return h + '<div class="note">Once income is correct, this page fills in automatically.</div>'; }
  }
  var inp = planInputs(m), p = C.recoveryPlan(inp);
  if (!inp.cards.length) {
    return h + '<div class="card c-mint"><b>No credit-card debt recorded</b><div class="lbl" style="margin-top:4px">Build the emergency fund to 3 months, then invest the surplus. Ask Financial Brain “how much should I save every month?”.</div></div>';
  }
  var base = C.minimumOnly(inp.cards, 12, 42, 5);
  // Money available each month
  h += '<div class="card c-pink"><div class="row sb"><div><div class="lbl">Money to work with each month</div><div class="big ' + (p.available < 0 ? 'neg' : '') + '">' + fmt(p.available) + '</div></div><div style="text-align:right"><div class="lbl">Card debt</div><div class="mid">' + fmt(p.startDebt) + '</div></div></div>' +
    '<div class="cap tap" data-act="update" style="margin-top:6px">✎ Income ' + fmt(inp.income) + ' − living costs ' + fmt(inp.living) + ' − loan EMIs ' + fmt(inp.loanEmi) + (p.cardEmi ? ' − card EMIs ' + fmt(p.cardEmi) : '') + '</div></div>';
  if (p.available <= 0 || p.shortfall) {
    h += '<div class="card" style="border-color:rgba(255,180,168,.6)"><h3>' + icon('alert', '#FFB4A8') + ' Your outgoings are higher than your income</h3><div class="lbl">Minimum card dues can’t all be covered. Do these this week:</div><ul class="recs"><li>Call each card bank and ask to convert the balance into an EMI (usually 13–18% a year instead of ~40%).</li><li>Cut flexible spending — every ₹1,000 cut goes straight to debt.</li><li>Pay at least the minimum on every card so nothing is reported late.</li><li>Don’t borrow from apps or other cards to pay cards.</li></ul></div>';
  }
  // Milestones
  h += '<div class="sec-t"><span>Where you’ll be</span><span class="cap">if you follow the plan</span></div><div class="ms3">';
  var marks = [3, 6, 9];
  for (i = 0; i < marks.length; i++) {
    var ms = p.milestones[marks[i]];
    if (!ms) { continue; }
    h += '<div class="card ms"><div class="hand" style="font-size:22px;color:var(--yellow)">' + marks[i] + ' months</div><div class="cap">' + FPBrain.monthName(C.addMonths(new Date(today().getFullYear(), today().getMonth(), 1), marks[i])) + '</div>' +
      kv('Card debt', fmt(ms.cardDebt)) + kv('Card use', pct(ms.util)) + kv('Emergency fund', fmt(ms.emergency)) +
      (ms.cleared.length ? '<div class="cap pos" style="margin-top:6px">✓ Cleared: ' + esc(ms.cleared.join(', ')) + '</div>' : '') + '</div>';
  }
  h += '</div><div class="card"><div class="kv"><span>Cards under 30% use</span><span>' + (p.util30Month ? FPBrain.monthName(C.addMonths(today(), p.util30Month)) : 'after 12 months') + '</span></div>' +
    '<div class="kv"><span>All cards cleared</span><span>' + (p.cardFreeMonth ? FPBrain.monthName(C.addMonths(today(), p.cardFreeMonth)) : 'after 12 months') + '</span></div>' +
    '<div class="kv"><span>Emergency fund 1 month / 3 months</span><span>' + (p.efStarterMonth !== null ? (p.efStarterMonth ? 'month ' + p.efStarterMonth : 'done') : '—') + ' / ' + (p.ef3Month !== null ? 'month ' + p.ef3Month : 'after cards') + '</span></div>' +
    '<div class="kv"><span>Interest paid in 12 months</span><span>' + fmt(p.interestTotal) + ' <span class="pos">(' + fmt(Math.max(base.interest - p.interestTotal, 0)) + ' less than paying minimums)</span></span></div></div>';
  // This month checklist
  var r1 = p.rows[0], salaryDay = S.income.length ? C.parseISO(S.income[0].date).getDate() : 1, next = new Date(today().getFullYear(), today().getMonth() + (today().getDate() > salaryDay ? 1 : 0), salaryDay);
  h += '<div class="sec-t"><span>This month — where to put your money</span></div><div class="card c-mint"><div class="cap" style="margin-bottom:6px">On salary day (' + fdateShort(C.toISO(next)) + '), in this order:</div><ol class="steps">';
  h += '<li><b>Living costs ' + fmt(inp.living) + '</b><span>Rent, food, bills — keep this in your main account; stick to it.</span></li>';
  if (inp.loanEmi + p.cardEmi) { h += '<li><b>EMIs ' + fmt(inp.loanEmi + p.cardEmi) + '</b><span>Auto-debit on the due dates (loan and card EMIs).</span></li>'; }
  var minLines = [], extraLines = [];
  for (i = 0; i < p.cards.length; i++) {
    var cd = p.cards[i], paid = r1.pay[cd.id] || 0, mn = Math.min(paid, Math.max(Math.round((inp.cards[i].balance + Math.round(inp.cards[i].balance * cd.apr / 1200)) * 5 / 100), 20000));
    if (paid > mn + 100) { extraLines.push(esc(cd.name) + ': ' + fmt(paid) + ' (' + fmt(mn) + ' minimum + ' + fmt(paid - mn) + ' extra)'); } else if (paid) { minLines.push(esc(cd.name) + ' ' + fmt(paid)); }
  }
  h += '<li><b>Card minimum dues ' + fmt(r1.minimums) + '</b><span>' + minLines.join(' · ') + '. Pay before each card’s due date — set autopay for “minimum amount due”.</span></li>';
  if (r1.toEmergency) { h += '<li><b>Emergency fund ' + fmt(r1.toEmergency) + '</b><span>Move to a separate savings account or sweep FD you don’t use with UPI. Target: 1 month of essentials (' + fmt(inp.essential) + ').</span></li>'; }
  if (extraLines.length) { h += '<li><b>Extra to the costliest card</b><span>' + extraLines.join('<br>') + '<br>Pay this a few days <i>before the statement date</i> so a lower balance is reported to CIBIL.</span></li>'; }
  if (r1.toInvest) { h += '<li><b>Invest ' + fmt(r1.toInvest) + '</b><span>Restart SIPs only now — debt is cleared and the emergency fund is building.</span></li>'; }
  h += '</ol></div>';
  // Rules while on the plan
  var sipTotal = 0; for (i = 0; i < S.sips.length; i++) { sipTotal += S.sips[i].amount; }
  h += '<div class="sec-t"><span>Rules until the cards are clear</span></div><div class="card"><ul class="recs">' +
    '<li><b>Stop new spending on credit cards.</b> Use UPI/debit for everything; the plan assumes no new card spends.</li>' +
    (sipTotal ? '<li><b>Pause your SIPs (' + fmt(sipTotal) + '/month)</b> and send that money to cards: cards cost ~36–48% a year, SIPs return ~10–12%. Restart when cards are under 30% use.</li>' : '<li><b>Don’t start SIPs yet</b> — every rupee earns more paying a ~40% card. Start once cards are under 30% use.</li>') +
    '<li><b>No new loans or card applications.</b> Each one is a hard enquiry and new debt.</li>' +
    (S.credit && S.credit.accounts.some(function (a) { return /settled/i.test(a.status); }) ? '<li><b>Month 1: call the bank about your settled account</b> and ask for the closure amount. Budget for it once your 1-month emergency fund is built (see Credit Health).</li>' : '') +
    '<li><b>Bonus, refund or incentive?</b> Put 100% on the top card in the list below — it cuts months off the plan.</li></ul></div>';
  // Faster options
  var cut = C.recoveryPlan(planInputs(m, { cut: 1000000 })), conv = C.recoveryPlan(planInputs(m, { apr: function (l) { return 16; } }));
  h += '<div class="sec-t"><span>Ways to finish faster</span></div><div class="card">' +
    kv('Cut spending by ₹10,000/month', 'cards ≤30% by ' + (cut.util30Month ? FPBrain.monthName(C.addMonths(today(), cut.util30Month)) : 'after 12 months') + ' · ' + fmt(Math.max(p.interestTotal - cut.interestTotal, 0)) + ' less interest') +
    kv('Convert card balances to EMI at ~16%', fmt(Math.max(p.interestTotal - conv.interestTotal, 0)) + ' less interest in 12 months') +
    (inp.cards.some(function (c) { return !c.apr; }) ? '<div class="row tap" data-act="upd-debt" style="padding:8px 0"><div class="grow warn">' + inp.cards.filter(function (c) { return !c.apr; }).length + ' card(s) have no interest rate — tap to add (check the card app or statement)</div>' + icon('chev', '#868B94', 18) + '</div>' : '') +
    '<div class="note">EMI conversion is something you request from each bank (app or customer care); check the processing fee. Cards without a known rate are assumed at 42% a year — add real rates in Debt & EMIs for accuracy.</div></div>';
  // Month by month
  h += '<div class="sec-t"><span>Month by month</span></div><div class="card"><table class="tl"><tr><th>Month</th><th>Extra to</th><th>Card debt</th><th>Use</th></tr>';
  for (i = 0; i < p.rows.length; i++) {
    var rw = p.rows[i], tg = null, k; for (k = 0; k < p.cards.length; k++) { if (p.cards[k].id === rw.target) { tg = p.cards[k].name; } }
    h += '<tr><td>' + MONTHS[C.addMonths(today(), rw.month).getMonth()] + '</td><td class="trunc" style="max-width:130px">' + esc(tg || (rw.toInvest ? 'Invest' : '—')) + '</td><td class="num">' + fmt(rw.cardDebt) + '</td><td>' + pct(rw.util) + '</td></tr>';
  }
  h += '</table><div class="note">Order: highest interest first (avalanche) — it costs the least. Planning estimate from your entered data; it recalculates whenever you update income, expenses or balances. FinPilot never moves money.</div></div>';
  return h;
}
function planCard(m) {
  var issues = planIssues(m), debt = 0, i;
  for (i = 0; i < S.liabilities.length; i++) { if (S.liabilities[i].kind === 'creditCard' && !S.liabilities[i].closed) { debt += S.liabilities[i].outstanding || 0; } }
  if (!debt && !issues.length) { return ''; }
  var h = '<div class="card c-yellow tap" data-act="go-plan"><div class="row sb"><h3 style="margin:0">' + icon('target', '#F6EACD') + ' Your 3 · 6 · 9 month plan</h3>' + icon('chev', '#868B94', 18) + '</div>';
  if (issues.length) { return h + '<div class="lbl warn" style="margin-top:6px">' + esc(issues[0].t) + '</div><div class="cap">' + esc(issues[0].s) + '</div></div>'; }
  var p = C.recoveryPlan(planInputs(m)), m3 = p.milestones[3], m9 = p.milestones[9];
  return h + '<div class="row sb" style="margin-top:8px"><div><div class="cap">Card debt now</div><div class="mid">' + fmt(p.startDebt) + '</div></div><div style="text-align:center"><div class="cap">In 3 months</div><div class="mid">' + fmt(m3.cardDebt) + '</div></div><div style="text-align:right"><div class="cap">In 9 months</div><div class="mid pos">' + fmt(m9.cardDebt) + '</div></div></div>' +
    '<div class="cap" style="margin-top:6px">' + (p.available > 0 ? fmt(p.available) + '/month to work with · this month: tap to see where each rupee goes' : 'Outgoings exceed income — open for the rescue steps') + '</div></div>';
}
