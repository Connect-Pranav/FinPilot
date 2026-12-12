/* FinPilot financial calculation engine — deterministic, pure, ES5.
   All money values are integer paise (₹1 = 100). Rates are annual percentages.
   Functions return null when an answer cannot be computed from the data
   (e.g. zero income) rather than silently returning 0. */
var FPCalc = (function () {
  'use strict';

  var ESSENTIAL = { Housing: 1, Food: 1, Transport: 1, Utilities: 1, Health: 1, Insurance: 1, Education: 1 };
  var LIQUID_ASSET_TYPES = { Bank: 1, Cash: 1, FD: 1 };

  function sum(list, fn) {
    var t = 0, i;
    for (i = 0; i < list.length; i++) { t += fn ? fn(list[i]) : list[i]; }
    return t;
  }
  function round(x) { return Math.round(x); }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }

  /* ---------- dates (ISO strings YYYY-MM-DD, local, no timezone drift) ---------- */
  function parseISO(s) {
    var p = String(s).split('-');
    return new Date(+p[0], +p[1] - 1, +p[2]);
  }
  function toISO(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function monthKey(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1); }
  function addDays(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); }
  function addMonths(d, n) {
    var y = d.getFullYear(), m = d.getMonth() + n, day = d.getDate();
    var last = new Date(y, m + 1, 0).getDate();
    return new Date(y, m, Math.min(day, last));
  }
  function monthsBetween(a, b) { // whole months from a to b (b later)
    var m = (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth());
    if (b.getDate() < a.getDate()) { m -= 1; }
    return m;
  }
  function isLeap(y) { return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; }
  function daysInMonth(y, m) { return new Date(y, m + 1, 0).getDate(); }

  /* ---------- income & expenses ---------- */
  var FREQ_PER_MONTH = { monthly: 1, quarterly: 1 / 3, yearly: 1 / 12, weekly: 52 / 12 };

  // Monthly income for the month containing `ref` (Date).
  function monthlyIncome(income, ref) {
    var mk = monthKey(ref);
    return round(sum(income, function (e) {
      if (e.frequency === 'once') { return e.date && e.date.slice(0, 7) === mk ? e.amount : 0; }
      if (e.date && e.date.slice(0, 7) > mk) { return 0; } // starts later
      return e.amount * (FREQ_PER_MONTH[e.frequency] || 0);
    }));
  }

  function expenseAppliesTo(e, mk) {
    var em = e.date ? e.date.slice(0, 7) : null;
    if (!em) { return false; }
    // Monthly estimates step aside for months covered by imported bank-statement actuals.
    if (e.skip && e.skip.indexOf(mk) >= 0) { return false; }
    if (e.recurring === 'monthly') { return em <= mk; }
    return em === mk;
  }
  function monthlyExpenses(expenses, ref) {
    var mk = monthKey(ref);
    return sum(expenses, function (e) { return expenseAppliesTo(e, mk) ? e.amount : 0; });
  }
  function expensesByCategory(expenses, ref) {
    var mk = monthKey(ref), out = {}, i, e;
    for (i = 0; i < expenses.length; i++) {
      e = expenses[i];
      if (expenseAppliesTo(e, mk)) { out[e.category] = (out[e.category] || 0) + e.amount; }
    }
    return out;
  }
  function essentialExpenses(expenses, ref) {
    var by = expensesByCategory(expenses, ref), t = 0, k;
    for (k in by) { if (by.hasOwnProperty(k) && ESSENTIAL[k]) { t += by[k]; } }
    return t;
  }
  function totalEMI(liabilities) {
    return sum(liabilities, function (l) { return l.emi || 0; });
  }
  // Surplus = income − expenses − EMIs (EMIs tracked on liabilities, not as expenses).
  function monthlySurplus(incomeAmt, expenseAmt, emiAmt) { return incomeAmt - expenseAmt - (emiAmt || 0); }

  function savingsRate(incomeAmt, surplusAmt) {
    if (!incomeAmt || incomeAmt <= 0) { return null; }
    return surplusAmt / incomeAmt * 100;
  }
  function budgetUtilisation(spent, budget) {
    if (!budget || budget <= 0) { return null; }
    return spent / budget * 100;
  }

  /* ---------- balance sheet ---------- */
  function totalAssets(assets, investments) {
    return sum(assets, function (a) { return a.value || 0; }) +
      sum(investments || [], function (v) { return v.current || 0; });
  }
  function totalLiabilities(liabilities) { return sum(liabilities, function (l) { return l.outstanding || 0; }); }
  function netWorth(assetsTotal, liabilitiesTotal) { return assetsTotal - liabilitiesTotal; }

  function emergencyFund(assets) {
    return sum(assets, function (a) { return a.emergency ? (a.value || 0) : 0; });
  }
  function liquidAssets(assets) {
    return sum(assets, function (a) { return LIQUID_ASSET_TYPES[a.type] && !a.emergency ? (a.value || 0) : 0; });
  }
  // months of essential outflow (essential expenses + EMIs) covered
  function emergencyCoverage(fund, essentialMonthly) {
    if (!essentialMonthly || essentialMonthly <= 0) { return null; }
    return fund / essentialMonthly;
  }
  function creditUtilisation(liabilities) {
    var cards = [], i;
    for (i = 0; i < liabilities.length; i++) { if (liabilities[i].kind === 'creditCard') { cards.push(liabilities[i]); } }
    var limit = sum(cards, function (c) { return c.limit || 0; });
    if (!limit) { return null; }
    return sum(cards, function (c) { return c.outstanding || 0; }) / limit * 100;
  }
  function goalProgress(current, target) {
    if (!target || target <= 0) { return null; }
    return Math.min(current / target * 100, 100);
  }

  /* ---------- loans ---------- */
  function emi(principal, annualRatePct, months) {
    if (!(principal > 0) || !(months > 0)) { return null; }
    var r = annualRatePct / 1200;
    if (r === 0) { return round(principal / months); }
    var f = Math.pow(1 + r, months);
    return round(principal * r * f / (f - 1));
  }
  function amortisation(principal, annualRatePct, months, emiAmt) {
    var r = annualRatePct / 1200, bal = principal, rows = [], i, interest, princ;
    var pay = emiAmt || emi(principal, annualRatePct, months);
    if (pay === null) { return []; }
    for (i = 1; i <= months && bal > 0; i++) {
      interest = round(bal * r);
      princ = Math.min(pay - interest, bal);
      if (i === months) { princ = bal; } // final payment clears rounding residue
      bal -= princ;
      rows.push({ n: i, payment: princ + interest, interest: interest, principal: princ, balance: bal });
    }
    return rows;
  }
  function outstandingAfter(principal, annualRatePct, months, paid) {
    var rows = amortisation(principal, annualRatePct, months);
    if (paid <= 0) { return principal; }
    if (paid >= rows.length) { return 0; }
    return rows[paid - 1].balance;
  }
  function interestPaid(principal, annualRatePct, months, paid) {
    var rows = amortisation(principal, annualRatePct, months), t = 0, i;
    for (i = 0; i < Math.min(paid, rows.length); i++) { t += rows[i].interest; }
    return t;
  }
  // months left to clear `balance` paying `pay` monthly; null if pay never covers interest
  function remainingTenure(balance, annualRatePct, pay) {
    if (balance <= 0) { return 0; }
    if (!(pay > 0)) { return null; }
    var r = annualRatePct / 1200;
    if (r === 0) { return Math.ceil(balance / pay); }
    if (pay <= balance * r) { return null; }
    return Math.ceil(-Math.log(1 - r * balance / pay) / Math.log(1 + r));
  }

  /* ---------- investments ---------- */
  // SIP future value, payments at start of each month (annuity due)
  function sipFutureValue(monthly, annualRatePct, months) {
    var i = annualRatePct / 1200;
    if (months <= 0) { return 0; }
    if (i === 0) { return monthly * months; }
    return round(monthly * (Math.pow(1 + i, months) - 1) / i * (1 + i));
  }
  function lumpSumFutureValue(amount, annualRatePct, years) {
    return round(amount * Math.pow(1 + annualRatePct / 100, years));
  }
  function cagr(start, end, years) {
    if (!(start > 0) || !(end > 0) || !(years > 0)) { return null; }
    return (Math.pow(end / start, 1 / years) - 1) * 100;
  }
  function absoluteReturn(invested, current) {
    if (!(invested > 0)) { return null; }
    return (current - invested) / invested * 100;
  }
  // cashflows: [{date:'YYYY-MM-DD', amount}] outflows negative, final value positive
  function xirr(cashflows) {
    if (!cashflows || cashflows.length < 2) { return null; }
    var hasNeg = false, hasPos = false, i;
    for (i = 0; i < cashflows.length; i++) { if (cashflows[i].amount < 0) { hasNeg = true; } if (cashflows[i].amount > 0) { hasPos = true; } }
    if (!hasNeg || !hasPos) { return null; }
    var t0 = parseISO(cashflows[0].date).getTime();
    function npv(rate) {
      var s = 0, j, t;
      for (j = 0; j < cashflows.length; j++) {
        t = (parseISO(cashflows[j].date).getTime() - t0) / 86400000 / 365;
        s += cashflows[j].amount / Math.pow(1 + rate, t);
      }
      return s;
    }
    var lo = -0.9999, hi = 10, mid, k, flo = npv(lo), fmid;
    if (flo * npv(hi) > 0) { return null; }
    for (k = 0; k < 200; k++) {
      mid = (lo + hi) / 2; fmid = npv(mid);
      if (Math.abs(fmid) < 1e-7) { break; }
      if (flo * fmid < 0) { hi = mid; } else { lo = mid; flo = fmid; }
    }
    return mid * 100;
  }

  /* ---------- goals ---------- */
  function requiredMonthly(target, current, months, annualRatePct) {
    if (months <= 0) { return null; }
    var i = (annualRatePct || 0) / 1200;
    var grown = current * Math.pow(1 + i, months);
    var gap = target - grown;
    if (gap <= 0) { return 0; }
    if (i === 0) { return Math.ceil(gap / months); }
    return Math.ceil(gap * i / ((Math.pow(1 + i, months) - 1) * (1 + i)));
  }
  function monthsToTarget(target, current, monthly, annualRatePct) {
    if (current >= target) { return 0; }
    if (!(monthly > 0)) { return null; }
    var i = (annualRatePct || 0) / 1200, bal = current, m = 0;
    while (bal < target && m < 1200) { bal = (bal + monthly) * (1 + i); m++; }
    return m >= 1200 ? null : m;
  }
  function goalProjection(goal, today, annualRatePct) {
    var months = goal.targetDate ? monthsBetween(today, parseISO(goal.targetDate)) : null;
    var rate = annualRatePct || 0;
    var proj = months !== null && months > 0 ?
      round(goal.current * Math.pow(1 + rate / 1200, months)) + sipFutureValue(goal.monthly || 0, rate, months) : goal.current;
    return {
      monthsLeft: months,
      required: months !== null ? requiredMonthly(goal.target, goal.current, months, rate) : null,
      projected: proj,
      shortfall: Math.max(goal.target - proj, 0),
      eta: monthsToTarget(goal.target, goal.current, goal.monthly || 0, rate)
    };
  }

  /* ---------- financial health score (0–100) ---------- */
  function clamp01(x) { return Math.max(0, Math.min(1, x)); }
  function healthScore(m) {
    // m: {savingsRate, coverage, emiToIncome, creditUtil, netWorth, annualIncome}
    var parts = [], got = 0, max = 0;
    function add(label, weight, value) {
      if (value === null || value === undefined || isNaN(value)) { parts.push({ label: label, weight: weight, score: null }); return; }
      var s = weight * value; got += s; max += weight;
      parts.push({ label: label, weight: weight, score: Math.round(s) });
    }
    add('Savings rate', 25, m.savingsRate === null ? null : clamp01(m.savingsRate / 30));
    add('Emergency fund', 25, m.coverage === null ? null : clamp01(m.coverage / 6));
    add('EMI load', 20, m.emiToIncome === null ? null : clamp01((50 - m.emiToIncome) / 40));
    add('Card utilisation', 15, m.creditUtil === null ? null : clamp01((90 - m.creditUtil) / 60));
    add('Net worth', 15, !(m.annualIncome > 0) ? null : clamp01(m.netWorth / m.annualIncome));
    return { score: max ? Math.round(got / max * 100) : null, factors: parts, used: max };
  }

  /* ---------- purchase affordability ---------- */
  // ctx: {income, surplus, liquid, emergencyFund, essentialMonthly, cardOutstanding, creditUtil, goalContrib}
  function affordability(item, ctx) {
    var res = { status: null, label: '', months: null, reasons: [], assumptions: [], missing: [] };
    var remaining = Math.max((item.price || 0) - (item.saved || 0), 0);
    if (!(item.price > 0)) { res.missing.push('price'); }
    if (!(ctx.income > 0)) { res.missing.push('monthly income'); }
    if (ctx.essentialMonthly === null || !(ctx.essentialMonthly > 0)) { res.missing.push('essential monthly expenses'); }
    if (res.missing.length && !(remaining === 0 && item.price > 0)) {
      res.status = 'incomplete'; res.label = 'Need more info';
      res.reasons.push('Add ' + res.missing.join(', ') + ' to get a recommendation.');
      return res;
    }
    var coverage = ctx.essentialMonthly > 0 ? ctx.emergencyFund / ctx.essentialMonthly : 0;
    var spare = Math.max(ctx.surplus - (ctx.goalContrib || 0), 0);
    var monthly = item.monthly > 0 ? Math.min(item.monthly, spare || item.monthly) : round(spare * 0.5);
    res.assumptions.push('Monthly surplus stays at today’s level');
    res.assumptions.push(item.monthly > 0 ? 'You set aside your planned monthly amount' : 'Half of spare surplus (after goal contributions) goes to this purchase');
    res.assumptions.push('Emergency fund is not touched');

    if (remaining === 0) { res.status = 'now'; res.label = 'Affordable now'; res.reasons.push('You have already saved the full amount.'); return res; }
    var revolving = ctx.cardOutstanding > 0 && ctx.creditUtil !== null && ctx.creditUtil >= 30;
    if (ctx.surplus <= 0) {
      res.status = 'risky'; res.label = 'Financially risky';
      res.reasons.push('Your monthly outflow is at or above your income, so there is nothing left to save towards this.');
      return res;
    }
    res.monthly = monthly;
    res.months = monthly > 0 ? Math.ceil(remaining / monthly) : null;
    if (coverage >= 3 && !revolving && remaining <= ctx.liquid) {
      res.status = 'now'; res.label = 'Affordable now';
      res.reasons.push('Spare cash outside your emergency fund covers it, your emergency fund covers ' + coverage.toFixed(1) + ' months, and card utilisation is healthy.');
      return res;
    }
    if (revolving) {
      res.reasons.push('Credit cards are ' + Math.round(ctx.creditUtil) + '% utilised. Card interest (often 36–48% a year) costs more than any discount on this purchase.');
    }
    if (coverage < 3) { res.reasons.push('Emergency fund covers ' + coverage.toFixed(1) + ' months of essentials; 3–6 months is the usual safety floor.'); }
    if (res.months === null || res.months > 24 || remaining > ctx.income * 6) {
      res.status = 'risky'; res.label = 'Financially risky';
      res.reasons.push('At the current pace this would take ' + (res.months === null ? 'an open-ended time' : res.months + ' months') + ' to fund.');
      return res;
    }
    if (revolving || coverage < 3) {
      res.status = 'delay'; res.label = 'Better to delay';
      res.reasons.push('Clear high-interest balances or build the emergency fund first; then this takes about ' + res.months + ' months of saving.');
      return res;
    }
    res.status = 'later'; res.label = 'Affordable after saving';
    res.reasons.push('At your planned pace this is funded in about ' + res.months + ' months.');
    return res;
  }

  /* ---------- leave planning ---------- */
  // off(dateISO) -> true if weekend/holiday/existing leave. Returns suggestions within [from, to].
  function longWeekends(holidays, weekendDays, from, to, maxLeave, takenLeave) {
    var hol = {}, i, out = [], seen = {}, tk = {};
    for (i = 0; i < holidays.length; i++) { hol[holidays[i].date] = holidays[i].name; }
    for (i = 0; i < (takenLeave || []).length; i++) { tk[takenLeave[i]] = 1; }
    function isOff(d) { var s = toISO(d); return weekendDays.indexOf(d.getDay()) >= 0 || !!hol[s] || !!tk[s]; }
    for (i = 0; i < holidays.length; i++) {
      var h = parseISO(holidays[i].date);
      if (h < from || h > to || weekendDays.indexOf(h.getDay()) >= 0) { continue; }
      var best = null, s, e, len, leave, d, k, score;
      for (s = -6; s <= 0; s++) {
        for (e = 0; e <= 6; e++) {
          var start = addDays(h, s), end = addDays(h, e);
          // window must be maximal: days just outside are workdays
          if (isOff(addDays(start, -1)) || isOff(addDays(end, 1))) { continue; }
          leave = []; len = e - s + 1;
          for (k = 0; k < len; k++) { d = addDays(start, k); if (!isOff(d)) { leave.push(toISO(d)); } }
          if (leave.length > maxLeave || len < 3) { continue; }
          if (leave.length === 0 && len < 3) { continue; }
          score = len - leave.length * 1.6;
          if (!best || score > best.score || (score === best.score && leave.length < best.leave.length)) {
            best = { start: toISO(start), end: toISO(end), days: len, leave: leave, holiday: holidays[i].name, score: score };
          }
        }
      }
      if (best && best.days >= 3 && !seen[best.start + best.end]) { seen[best.start + best.end] = 1; out.push(best); }
    }
    out.sort(function (a, b) { return a.start < b.start ? -1 : 1; });
    return out;
  }


  /* ---------- cash-flow capacity ---------- */
  // ctx: {income, fixed, variableSpent, emi, commitments, reserveGap, essentialMonthly}
  // Safe to spend this month = income − fixed bills − EMIs − goal/SIP commitments − variable already spent − reserve top-up.
  function safeToSpend(ctx) {
    if (!(ctx.income > 0)) { return null; }
    var top = ctx.reserveGap > 0 ? Math.ceil(ctx.reserveGap / 12) : 0;
    var v = ctx.income - ctx.fixed - ctx.emi - ctx.commitments - ctx.variableSpent - top;
    return { amount: v, reserveTopUp: top };
  }
  function debtToIncome(emiAmt, incomeAmt) { return incomeAmt > 0 ? emiAmt / incomeAmt * 100 : null; }
  function disposableIncome(incomeAmt, fixedAmt, emiAmt) { return incomeAmt - fixedAmt - emiAmt; }
  // Balances after n months assuming today's pattern: spendable cash grows by (surplus − commitments); goal/SIP pots by commitments.
  function projectCash(liquid, surplus, commitments, months) {
    var out = [], k, free = surplus - commitments;
    for (k = 0; k <= months; k++) { out.push({ month: k, spendable: liquid + free * k, committed: Math.max(commitments, 0) * k }); }
    return out;
  }

  /* ---------- loan prepayment ---------- */
  function prepayment(outstanding, annualRatePct, emiAmt, extraMonthly, lumpSum) {
    var bal = Math.max(outstanding - (lumpSum || 0), 0);
    var n0 = remainingTenure(outstanding, annualRatePct, emiAmt);
    var n1 = remainingTenure(bal, annualRatePct, emiAmt + (extraMonthly || 0));
    if (n0 === null || n1 === null) { return null; }
    function totalInterest(b, pay, n) { // simulate exactly
      var r = annualRatePct / 1200, i, t = 0, interest;
      for (i = 0; i < n && b > 0; i++) { interest = Math.round(b * r); t += interest; b = Math.max(b + interest - pay, 0); }
      return t;
    }
    var i0 = totalInterest(outstanding, emiAmt, n0), i1 = totalInterest(bal, emiAmt + (extraMonthly || 0), n1);
    return { monthsBefore: n0, monthsAfter: n1, monthsSaved: n0 - n1, interestBefore: i0, interestAfter: i1, interestSaved: i0 - i1 };
  }


  /* ---------- debt-free recovery plan (month-by-month, deterministic) ----------
     in: {income, living, loanEmi, cards:[{id,name,balance,limit,apr,emi}], emergency, essential, months, defaultApr, minPct}
     All money in paise. Card interest accrues monthly at APR/12; minimum due = max(minPct% of balance, ₹200).
     Order each month: living costs → loan EMIs & card EMIs → card minimums → starter emergency fund (1 month)
     → all extra to the most expensive card (highest APR, then highest utilisation) → once cards are clear:
     emergency fund to 3 months, then investing. */
  function recoveryPlan(inp) {
    var months = inp.months || 12, defApr = inp.defaultApr || 42, minPct = inp.minPct || 5, i, m;
    var cards = [], cardEmi = 0;
    for (i = 0; i < inp.cards.length; i++) {
      var c = inp.cards[i];
      cards.push({ id: c.id, name: c.name, bal: Math.max(c.balance || 0, 0), limit: c.limit || 0, apr: c.apr || defApr, aprKnown: !!c.apr, emi: c.emi || 0, cleared: (c.balance || 0) <= 0 ? 0 : null, paidTotal: 0, interestTotal: 0 });
      cardEmi += c.emi || 0;
    }
    var limitTotal = sum(cards, function (c) { return c.limit; });
    var avail = inp.income - inp.living - inp.loanEmi - cardEmi;
    var ef = inp.emergency || 0, starter = inp.essential, full = inp.essential * 3, invest = 0, rows = [], interestAll = 0;
    var res = { available: avail, cardEmi: cardEmi, shortfall: false, rows: rows, cards: cards, milestones: {}, util30Month: null, cardFreeMonth: null, efStarterMonth: ef >= starter ? 0 : null, ef3Month: ef >= full ? 0 : null };
    for (m = 1; m <= months; m++) {
      var row = { month: m, pay: {}, interest: 0, toEmergency: 0, toInvest: 0, minimums: 0, extra: 0, target: null };
      // interest accrues on last month's balance
      for (i = 0; i < cards.length; i++) { var it = Math.round(cards[i].bal * cards[i].apr / 1200); cards[i].bal += it; cards[i].interestTotal += it; row.interest += it; }
      interestAll += row.interest;
      var left = avail;
      // card EMIs (already-converted balances) are inside avail; minimum dues next
      var mins = [], minSum = 0;
      for (i = 0; i < cards.length; i++) { var mn = cards[i].bal > 0 ? Math.min(cards[i].bal, Math.max(Math.round(cards[i].bal * minPct / 100), 20000)) : 0; mins.push(mn); minSum += mn; }
      if (left < minSum) { res.shortfall = true; var ratio = Math.max(left, 0) / (minSum || 1); for (i = 0; i < cards.length; i++) { mins[i] = Math.floor(mins[i] * ratio); } minSum = Math.max(left, 0); }
      for (i = 0; i < cards.length; i++) { cards[i].bal -= mins[i]; cards[i].paidTotal += mins[i]; row.pay[cards[i].id] = mins[i]; }
      row.minimums = minSum; left -= minSum;
      // starter emergency fund: 20% of what's left until 1 month of essentials
      if (left > 0 && ef < starter) { var e1 = Math.min(Math.round(left * 0.2), starter - ef); ef += e1; left -= e1; row.toEmergency += e1; if (ef >= starter && res.efStarterMonth === null) { res.efStarterMonth = m; } }
      // avalanche: everything else to the costliest card, rolling over as cards clear
      while (left > 0) {
        var tgt = null;
        for (i = 0; i < cards.length; i++) { if (cards[i].bal > 0 && (!tgt || cards[i].apr > tgt.apr || (cards[i].apr === tgt.apr && (cards[i].limit ? cards[i].bal / cards[i].limit : 1) > (tgt.limit ? tgt.bal / tgt.limit : 1)))) { tgt = cards[i]; } }
        if (!tgt) { break; }
        var x = Math.min(left, tgt.bal); tgt.bal -= x; tgt.paidTotal += x; row.pay[tgt.id] += x; row.extra += x; left -= x;
        if (!row.target) { row.target = tgt.id; }
      }
      for (i = 0; i < cards.length; i++) { if (cards[i].bal <= 0 && cards[i].cleared === null) { cards[i].cleared = m; } }
      // after cards: emergency to 3 months (60%), invest the rest
      if (left > 0) { var e2 = ef < full ? Math.min(Math.round(left * 0.6), full - ef) : 0; ef += e2; left -= e2; row.toEmergency += e2; invest += left; row.toInvest = left; left = 0; }
      if (ef >= full && res.ef3Month === null) { res.ef3Month = m; }
      var debt = sum(cards, function (c) { return c.bal; });
      row.cardDebt = debt; row.util = limitTotal ? debt / limitTotal * 100 : null; row.emergency = ef; row.invested = invest; row.interestToDate = interestAll;
      if (res.util30Month === null && row.util !== null && row.util <= 30) { res.util30Month = m; }
      if (res.cardFreeMonth === null && debt <= 0) { res.cardFreeMonth = m; }
      rows.push(row);
      if (m === 3 || m === 6 || m === 9) { res.milestones[m] = { cardDebt: debt, util: row.util, emergency: ef, invested: invest, interestToDate: interestAll, cleared: cards.filter(function (c) { return c.cleared !== null && c.cleared <= m; }).map(function (c) { return c.name; }) }; }
    }
    res.interestTotal = interestAll;
    res.startDebt = sum(inp.cards, function (c) { return Math.max(c.balance || 0, 0); });
    res.limitTotal = limitTotal;
    return res;
  }
  // Paying only minimum dues — the baseline the plan is compared with.
  function minimumOnly(cards, months, defaultApr, minPct) {
    var bal = cards.map(function (c) { return { b: Math.max(c.balance || 0, 0), apr: c.apr || defaultApr || 42 }; }), interest = 0, m, i;
    for (m = 1; m <= months; m++) { for (i = 0; i < bal.length; i++) { var it = Math.round(bal[i].b * bal[i].apr / 1200); interest += it; bal[i].b += it; bal[i].b -= Math.min(bal[i].b, Math.max(Math.round(bal[i].b * (minPct || 5) / 100), 20000)); } }
    return { interest: interest, debt: sum(bal, function (x) { return x.b; }) };
  }

  /* ---------- purchase scheduler ---------- */
  var PRIORITY_RANK = { essential: 0, important: 1, lifestyle: 2 };
  function normPriority(p) { return p === 'high' ? 'essential' : p === 'low' ? 'lifestyle' : p === 'medium' ? 'important' : (PRIORITY_RANK[p] !== undefined ? p : 'important'); }
  // months from the start of `start`'s month to the start of the 'YYYY-MM' month
  function monthIndex(start, ym) {
    if (!ym) { return null; }
    var y = +ym.slice(0, 4), m = +ym.slice(5, 7) - 1;
    return (y - start.getFullYear()) * 12 + (m - start.getMonth());
  }
  function timingFor(m, leftoverAfter, essentialMonthly) {
    if (m === null) { return 'avoid'; }
    if (m === 0) { return leftoverAfter >= essentialMonthly ? 'buy_now' : 'this_month'; }
    if (m === 1) { return 'next_month'; }
    if (m <= 3) { return 'save_3'; }
    if (m <= 6) { return 'save_6'; }
    if (m <= 24) { return 'postpone'; }
    return 'avoid';
  }
  var TIMING_LABEL = { buy_now: 'Buy now', this_month: 'Buy this month', next_month: 'Buy next month', save_3: 'Save for 3 months', save_6: 'Save for 6 months', postpone: 'Postpone', avoid: 'Avoid for now', incomplete: 'Need more data' };

  // items: [{id, name, price, saved, priority, desired:'YYYY-MM'|null, created}]
  // ctx: {income, surplus, commitments, liquid, emergencyFund, essentialMonthly, cardOutstanding, creditUtil}
  // Rules: goal/SIP commitments and the emergency fund are never used; if the reserve is below
  // `reserveMonths` of essential outflow, half of the monthly free cash tops it up first;
  // purchases are funded one at a time in priority order (Essential → Important → Lifestyle), then desired date.
  function planPurchases(items, ctx, start, opts) {
    opts = opts || {};
    var reserveMonths = opts.reserveMonths || 3, horizon = opts.horizon || 36, i, m;
    var res = { plans: {}, order: [], monthlyFree: 0, reserveGap: 0, fundNow: 0, missing: [] };
    if (!(ctx.income > 0)) { res.missing.push('monthly income'); }
    if (!(ctx.essentialMonthly > 0)) { res.missing.push('essential expenses or EMIs'); }
    var free = Math.max(ctx.surplus - ctx.commitments, 0);
    var gap = Math.max(ctx.essentialMonthly * reserveMonths - ctx.emergencyFund, 0);
    var fund = ctx.liquid, fromLiquid = Math.min(fund, gap);
    fund -= fromLiquid; gap -= fromLiquid;
    res.monthlyFree = free; res.reserveGap = gap; res.fundNow = fund;
    var list = items.slice().sort(function (a, b) {
      var pa = PRIORITY_RANK[normPriority(a.priority)], pb = PRIORITY_RANK[normPriority(b.priority)];
      if (pa !== pb) { return pa - pb; }
      if ((a.desired || '9999') !== (b.desired || '9999')) { return (a.desired || '9999') < (b.desired || '9999') ? -1 : 1; }
      return (a.created || '') < (b.created || '') ? -1 : 1;
    });
    // month-by-month fund levels and reserve top-ups
    var levels = [fund], g = gap, f = fund, toRes;
    for (m = 1; m <= horizon; m++) { toRes = g > 0 ? Math.min(Math.round(free / 2), g) : 0; g -= toRes; f += free - toRes; levels.push(f); }
    var spentBefore = 0, revolving = ctx.cardOutstanding > 0 && ctx.creditUtil !== null && ctx.creditUtil >= 30;
    for (i = 0; i < list.length; i++) {
      var it = list[i], need = Math.max((it.price || 0) - (it.saved || 0), 0), cum = spentBefore + need, rec = null;
      for (m = 0; m <= horizon; m++) { if (levels[m] >= cum) { rec = m; break; } }
      var d = monthIndex(start, it.desired), pri = normPriority(it.priority);
      var leftover = rec === null ? null : levels[rec] - cum;
      var timing = res.missing.length ? 'incomplete' : timingFor(rec, leftover, ctx.essentialMonthly);
      var reasons = [];
      if (timing === 'incomplete') { reasons.push('Add ' + res.missing.join(' and ') + ' to calculate a date.'); }
      else if (rec === null) { reasons.push('At the current surplus this cannot be funded within ' + horizon + ' months.'); }
      else if (rec === 0) { reasons.push('Your spendable cash already covers it while keeping the emergency reserve and commitments intact.'); }
      else { reasons.push('Purchase fund reaches the required amount in ' + rec + ' month' + (rec === 1 ? '' : 's') + ' at the current surplus.'); }
      if (i > 0 && spentBefore > 0) { reasons.push('Higher-priority purchases ahead of it are funded first.'); }
      if (gap > 0) { reasons.push('Half of free cash goes to the emergency reserve until it covers ' + reserveMonths + ' months.'); }
      if (revolving && pri === 'lifestyle' && timing !== 'incomplete') {
        if (rec === null || rec > 6) { timing = 'avoid'; } else if (timing === 'buy_now' || timing === 'this_month' || timing === 'next_month') { timing = 'postpone'; }
        reasons.push('Credit cards are ' + Math.round(ctx.creditUtil) + '% utilised; clearing them first saves more than this purchase is worth.');
      }
      var monthsToDesired = d === null ? null : Math.max(d, 0);
      var reqMonthly = d === null ? null : (cum - fund <= 0 ? 0 : Math.ceil((cum - fund) / Math.max(monthsToDesired, 1)));
      var availAtDesired = d === null ? null : levels[Math.min(Math.max(d, 0), horizon)] - spentBefore;
      res.plans[it.id] = {
        id: it.id, name: it.name, priority: pri, need: need, recommendedMonth: rec, desiredMonth: d,
        timing: timing, label: TIMING_LABEL[timing], reasons: reasons,
        affordableToday: rec === 0 && timing !== 'incomplete',
        byDesired: d === null ? null : (rec !== null && rec <= Math.max(d, 0)),
        leftoverAfter: leftover, requiredMonthly: reqMonthly, monthlyAvailable: free,
        shortfallAtDesired: d === null ? null : Math.max(need - Math.max(availAtDesired, 0), 0),
        affordableAtDesired: d === null ? null : Math.max(Math.min(availAtDesired, need), 0),
        emergencyHit: d === null ? null : Math.max(need - Math.max(availAtDesired, 0), 0) > 0
      };
      res.order.push(it.id);
      spentBefore = cum;
    }
    return res;
  }

  /* ---------- amount parsing for the assistant ---------- */
  function parseAmount(text) {
    var m = String(text).toLowerCase().replace(/,/g, '').match(/(?:₹|rs\.?|inr)?\s*(\d+(?:\.\d+)?)\s*(lakhs?|lacs?|l\b|crores?|cr\b|k\b|thousand)?/);
    if (!m) { return null; }
    var n = parseFloat(m[1]), u = m[2] || '';
    if (/^(lakh|lac|l)/.test(u)) { n *= 100000; } else if (/^(crore|cr)/.test(u)) { n *= 10000000; } else if (/^(k|thousand)/.test(u)) { n *= 1000; }
    return round(n * 100);
  }

  return {
    ESSENTIAL: ESSENTIAL, parseISO: parseISO, toISO: toISO, monthKey: monthKey, addDays: addDays, addMonths: addMonths,
    monthsBetween: monthsBetween, isLeap: isLeap, daysInMonth: daysInMonth,
    monthlyIncome: monthlyIncome, monthlyExpenses: monthlyExpenses, expensesByCategory: expensesByCategory,
    essentialExpenses: essentialExpenses, totalEMI: totalEMI, monthlySurplus: monthlySurplus, savingsRate: savingsRate,
    budgetUtilisation: budgetUtilisation, totalAssets: totalAssets, totalLiabilities: totalLiabilities, netWorth: netWorth,
    emergencyFund: emergencyFund, liquidAssets: liquidAssets, emergencyCoverage: emergencyCoverage,
    creditUtilisation: creditUtilisation, goalProgress: goalProgress, emi: emi, amortisation: amortisation,
    outstandingAfter: outstandingAfter, interestPaid: interestPaid, remainingTenure: remainingTenure,
    sipFutureValue: sipFutureValue, lumpSumFutureValue: lumpSumFutureValue, cagr: cagr, absoluteReturn: absoluteReturn,
    xirr: xirr, requiredMonthly: requiredMonthly, monthsToTarget: monthsToTarget, goalProjection: goalProjection,
    healthScore: healthScore, affordability: affordability, safeToSpend: safeToSpend, debtToIncome: debtToIncome,
    disposableIncome: disposableIncome, projectCash: projectCash, prepayment: prepayment, planPurchases: planPurchases,
    normPriority: normPriority, monthIndex: monthIndex, TIMING_LABEL: TIMING_LABEL, recoveryPlan: recoveryPlan, minimumOnly: minimumOnly, longWeekends: longWeekends, parseAmount: parseAmount
  };
})();
if (typeof module !== 'undefined') { module.exports = FPCalc; }
