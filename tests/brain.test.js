var C = require('../public/js/calc.js'); global.FPCalc = C;
var F = require('../public/js/format.js'); global.FPFormat = F;
var B = require('../public/js/brain.js');
var assert = require('assert'), pass = 0, fail = 0;
function t(name, fn) { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', name, '-', e.message); } }
var L = 100, now = new Date(2026, 10, 29);
function state() {
  return {
    profile: {}, meta: { updatedAt: Date.UTC(2026, 10, 29, 12, 27) },
    settings: { savingsTarget: 30, expectedReturn: 10 },
    income: [{ id: 'i1', amount: 180000 * L, frequency: 'monthly', date: '2026-01-01', source: 'Salary' }],
    expenses: [
      { id: 'e1', amount: 35000 * L, category: 'Housing', date: '2026-01-05', recurring: 'monthly', note: 'Rent' },
      { id: 'e2', amount: 1500 * L, category: 'Entertainment', date: '2026-01-10', recurring: 'monthly', subscription: true, note: 'Netflix' },
      { id: 'e3', amount: 12000 * L, category: 'Food', date: '2026-08-15' }, { id: 'e4', amount: 12000 * L, category: 'Food', date: '2026-09-15' },
      { id: 'e5', amount: 12000 * L, category: 'Food', date: '2026-10-15' }, { id: 'e6', amount: 18000 * L, category: 'Food', date: '2026-11-10' },
      { id: 'e7', amount: 30000 * L, category: 'Shopping', date: '2026-11-20' }],
    budgets: { Food: 15000 * L, Entertainment: 5000 * L },
    assets: [{ id: 'a1', name: 'Bank', type: 'Bank', value: 150000 * L }, { id: 'a2', name: 'EF', type: 'Bank', value: 300000 * L, emergency: true }],
    liabilities: [{ id: 'l1', name: 'Personal loan', kind: 'personalLoan', outstanding: 222091 * L, emi: 11065 * L, ratePct: 14, startDate: '2023-09-05' },
      { id: 'c1', name: 'Card', kind: 'creditCard', outstanding: 50000 * L, limit: 200000 * L }],
    investments: [], sips: [{ id: 's1', name: 'Index', amount: 10000 * L, startDate: '2025-02-03' }], goals: [],
    purchases: [{ id: 'p1', name: 'iPhone', price: 120000 * L, saved: 0, priority: 'lifestyle', desired: '2027-01', status: 'wishlist' }],
    trips: []
  };
}
var S = state(), D = B.buildData(S, now);
t('snapshot core figures', function () {
  assert.strictEqual(D.inc, 180000 * L); assert.strictEqual(D.exp, (35000 + 1500 + 18000 + 30000) * L);
  assert.strictEqual(D.fixed, 36500 * L); assert.strictEqual(D.variable, 48000 * L); assert.strictEqual(D.subs, 1500 * L);
  assert.strictEqual(D.surplus, (180000 - 84500 - 11065) * L); assert.strictEqual(D.commitments, 10000 * L);
  assert.strictEqual(D.avg3.Food, 12000 * L); assert.strictEqual(D.confidence, 'High');
});
t('upcoming events next 30 days', function () {
  var ev = B.upcomingEvents(S, now, 30), types = ev.map(function (e) { return e.type; });
  assert.ok(types.indexOf('bill') >= 0 && types.indexOf('emi') >= 0 && types.indexOf('sip') >= 0 && types.indexOf('subscription') >= 0);
  var emi = ev.filter(function (e) { return e.type === 'emi'; })[0]; assert.strictEqual(emi.date, '2026-12-05');
});
t('insights: budget overrun, trend, subscriptions, monthly report', function () {
  var ids = B.insights(S, D, now).map(function (x) { return x.id; });
  assert.ok(ids.indexOf('over-Food') >= 0); assert.ok(ids.indexOf('subs') >= 0); assert.ok(ids.indexOf('monthly-2026-11') >= 0);
  assert.ok(ids.indexOf('trend-Food') >= 0); // 18k vs 12k avg = +50%, +6k
});
t('insights: every item has evidence & confidence', function () {
  B.insights(S, D, now).forEach(function (x) { assert.ok(x.confidence); assert.ok(x.evidence instanceof Array); });
});
t('month parsing', function () {
  assert.strictEqual(B.parseMonth('in March', now), '2027-03'); assert.strictEqual(B.parseMonth('next month', now), '2026-12');
  assert.strictEqual(B.parseMonth('car next year', now), '2027-11'); assert.strictEqual(B.parseMonth('January 2027', now), '2027-01');
  assert.strictEqual(B.parseMonth('in 6 months', now), '2027-05'); assert.strictEqual(B.parseMonth('no date', now), null);
});
t('amount parsing skips small counts', function () {
  assert.deepStrictEqual(B.amountsIn('Can I afford a ₹2 lakh purchase in March?'), [200000 * L]);
  assert.deepStrictEqual(B.amountsIn('after 6 months'), []);
  assert.deepStrictEqual(B.amountsIn('increase by ₹10,000'), [10000 * L]);
});
function txt(a) { return a.sections.map(function (s) { return s[0] + ': ' + s[1].join(' | '); }).join('\n'); }
t('6-part purchase answer with dates', function () {
  var a = B.answer('Can I purchase a laptop worth ₹1,20,000 in January?', S, D, now, null);
  var titles = a.sections.map(function (s) { return s[0]; });
  ['Recommendation', 'How it was calculated', 'Your data', 'Risks', 'Alternatives', 'Next step'].forEach(function (x) { assert.ok(titles.indexOf(x) >= 0, x); });
  assert.strictEqual(a.ctx.topic, 'purchase'); assert.strictEqual(a.ctx.price, 120000 * L); assert.strictEqual(a.ctx.month, '2027-01');
});
t('conversation context: car → down payment follow-up', function () {
  var a1 = B.answer('Can I purchase a car next year?', S, D, now, null);
  assert.strictEqual(a1.ctx.awaiting, 'price');
  var a2 = B.answer('about 8 lakh', S, D, now, a1.ctx);
  assert.strictEqual(a2.ctx.price, 800000 * L); assert.strictEqual(a2.ctx.month, '2027-11');
  var a3 = B.answer('What if I increase my down payment by ₹1 lakh?', S, D, now, a2.ctx);
  assert.strictEqual(a3.ctx.dp, 100000 * L); assert.ok(/Loan scenario/.test(txt(a3)));
  var a4 = B.answer('what if I increase my down payment by 1 lakh', S, D, now, a3.ctx);
  assert.strictEqual(a4.ctx.dp, 200000 * L);
  var a5 = B.answer('Is this a good financial decision?', S, D, now, a4.ctx);
  assert.strictEqual(a5.ctx.price, 800000 * L);
});
t('existing planned purchase is recognised', function () {
  var a = B.answer('Can I buy the iphone?', S, D, now, null);
  assert.strictEqual(a.ctx.existing, 'p1'); assert.strictEqual(a.ctx.price, 120000 * L);
});
t('what-if expenses +10k changes surplus', function () {
  var a = B.answer('What happens if my monthly expenses increase by ₹10,000?', S, D, now, { topic: 'purchase', item: 'car', price: 1 });
  assert.ok(txt(a).indexOf(F.compact(D.surplus - 1000000)) >= 0);
});
t('safe spend, projection, prepay, spending, save, prioritise', function () {
  assert.ok(/safely spend/.test(txt(B.answer('How much money can I safely spend this month?', S, D, now, null))));
  var pr = B.answer('How much money will I have after six months?', S, D, now, null); assert.strictEqual(pr.chart.kind, 'projection'); assert.strictEqual(pr.chart.points.length, 7);
  assert.ok(/credit-card balances/.test(txt(B.answer('Can I clear my loan early?', S, D, now, null))));
  assert.ok(/Where your money goes/.test(txt(B.answer('Am I spending too much?', S, D, now, null))));
  assert.ok(/Suggested split/.test(txt(B.answer('How much should I save every month?', S, D, now, null))));
  assert.ok(/priorities/.test(txt(B.answer('What should I prioritize this month?', S, D, now, null))));
});
t('missing data lowers confidence', function () {
  var S2 = state(); S2.income = []; var D2 = B.buildData(S2, now);
  assert.strictEqual(D2.confidence, 'Low');
  var a = B.answer('Can I afford a ₹2 lakh purchase in March?', S2, D2, now, null);
  assert.strictEqual(a.confidence, 'Low'); assert.ok(/monthly income/.test(txt(a)));
});
t('compact formatting in answers (no raw paise)', function () {
  var a = txt(B.answer('Can I afford a ₹2 lakh purchase in March?', S, D, now, null));
  assert.ok(a.indexOf('₹2L') >= 0); assert.ok(!/₹\d{7,}/.test(a));
});
console.log('brain: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
