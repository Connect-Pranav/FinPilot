var C = require('../public/js/calc.js');
var assert = require('assert');
var pass = 0, fail = 0;
function t(name, fn) { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', name, '-', e.message); } }
function near(a, b, tol, msg) { assert.ok(Math.abs(a - b) <= tol, (msg || '') + ' expected ' + b + ' got ' + a); }
var L = 100; // paise per rupee

t('net worth', function () { assert.strictEqual(C.netWorth(500000 * L, 800000 * L), -300000 * L); });
t('surplus with EMI', function () { assert.strictEqual(C.monthlySurplus(180000 * L, 112000 * L, 10000 * L), 58000 * L); });
t('savings rate', function () { near(C.savingsRate(100000, 25000), 25, 1e-9); });
t('savings rate zero income -> null', function () { assert.strictEqual(C.savingsRate(0, 100), null); });
t('negative cash flow', function () { near(C.savingsRate(100, -50), -50, 1e-9); });
t('budget utilisation', function () { near(C.budgetUtilisation(112000, 140000), 80, 1e-9); assert.strictEqual(C.budgetUtilisation(5, 0), null); });
t('emergency coverage', function () { near(C.emergencyCoverage(300000, 50000), 6, 1e-9); assert.strictEqual(C.emergencyCoverage(1, 0), null); });
t('goal progress capped', function () { near(C.goalProgress(2840000, 10000000), 28.4, 1e-9); assert.strictEqual(C.goalProgress(200, 100), 100); assert.strictEqual(C.goalProgress(1, 0), null); });
t('credit utilisation (sample import)', function () {
  var j = require('./fixtures/sample-import.json');
  var libs = j.liabilities.map(function (l) { return { kind: l.kind, outstanding: l.outstanding * L, limit: (l.limit || 0) * L }; });
  near(C.creditUtilisation(libs), 80000 / 300000 * 100, 1e-6);
  assert.strictEqual(C.totalLiabilities(libs), 280000 * L);
});
t('EMI standard (10L, 8.5%, 240m)', function () { near(C.emi(1000000 * L, 8.5, 240), 867823 * 100 / 100 * 1, 100 * 1); });
t('EMI 5L @14% 60m', function () { near(C.emi(500000 * L, 14, 60) / L, 11634, 1); });
t('EMI zero rate', function () { assert.strictEqual(C.emi(120000, 0, 12), 10000); });
t('EMI invalid', function () { assert.strictEqual(C.emi(0, 10, 12), null); assert.strictEqual(C.emi(100, 10, 0), null); });
t('amortisation clears to zero', function () {
  var rows = C.amortisation(500000 * L, 14, 60);
  assert.strictEqual(rows.length, 60); assert.strictEqual(rows[59].balance, 0);
  var p = rows.reduce(function (s, r) { return s + r.principal; }, 0); assert.strictEqual(p, 500000 * L);
});
t('interest paid first month', function () { near(C.interestPaid(100000 * L, 12, 12, 1), 1000 * L, 1); });
t('remaining tenure', function () { assert.strictEqual(C.remainingTenure(0, 14, 100), 0); assert.strictEqual(C.remainingTenure(100000, 12, 500), null); near(C.remainingTenure(250000 * L, 14, 11634 * L), 25, 1); });
t('SIP FV (5k, 12%, 120m)', function () { near(C.sipFutureValue(5000 * L, 12, 120) / L, 1161695, 2); });
t('SIP zero rate', function () { assert.strictEqual(C.sipFutureValue(100, 0, 12), 1200); });
t('lump sum', function () { near(C.lumpSumFutureValue(100000, 10, 2), 121000, 1); });
t('CAGR', function () { near(C.cagr(100, 200, 5), 14.8698, 1e-3); assert.strictEqual(C.cagr(0, 1, 1), null); });
t('absolute return', function () { near(C.absoluteReturn(100, 118.4), 18.4, 1e-9); });
t('XIRR one year 10%', function () { near(C.xirr([{ date: '2025-01-01', amount: -1000 }, { date: '2026-01-01', amount: 1100 }]), 10, 0.01); });
t('XIRR invalid', function () { assert.strictEqual(C.xirr([{ date: '2025-01-01', amount: 100 }]), null); });
t('required monthly zero rate', function () { assert.strictEqual(C.requiredMonthly(120000, 0, 12, 0), 10000); assert.strictEqual(C.requiredMonthly(100, 200, 12, 0), 0); });
t('required monthly round trip', function () {
  var p = C.requiredMonthly(1000000 * L, 0, 60, 10);
  assert.ok(C.sipFutureValue(p, 10, 60) >= 1000000 * L);
});
t('months to target', function () { assert.strictEqual(C.monthsToTarget(1200, 0, 100, 0), 12); assert.strictEqual(C.monthsToTarget(100, 0, 0, 0), null); });
t('monthly income frequencies', function () {
  var ref = new Date(2026, 10, 15);
  var inc = [{ amount: 120000, frequency: 'monthly', date: '2026-01-01' }, { amount: 120000, frequency: 'yearly', date: '2026-01-01' },
    { amount: 5000, frequency: 'once', date: '2026-11-03' }, { amount: 999, frequency: 'once', date: '2026-10-03' }, { amount: 7, frequency: 'monthly', date: '2027-01-01' }];
  assert.strictEqual(C.monthlyIncome(inc, ref), 120000 + 10000 + 5000);
});
t('recurring expenses & month boundaries', function () {
  var ex = [{ amount: 100, category: 'Housing', date: '2026-01-31', recurring: 'monthly' }, { amount: 50, category: 'Food', date: '2026-02-01' }, { amount: 9, category: 'Food', date: '2026-01-31' }];
  assert.strictEqual(C.monthlyExpenses(ex, new Date(2026, 1, 28)), 150);
  assert.strictEqual(C.monthlyExpenses(ex, new Date(2026, 0, 1)), 109);
  assert.strictEqual(C.essentialExpenses(ex, new Date(2026, 1, 10)), 150);
});
t('addMonths leap year', function () { assert.strictEqual(C.toISO(C.addMonths(new Date(2028, 0, 31), 1)), '2028-02-29'); assert.strictEqual(C.toISO(C.addMonths(new Date(2027, 0, 31), 1)), '2027-02-28'); assert.ok(C.isLeap(2000) && !C.isLeap(1900)); });
t('monthsBetween', function () { assert.strictEqual(C.monthsBetween(new Date(2026, 10, 28), new Date(2027, 3, 1)), 4); });
t('health score partial factors', function () {
  var h = C.healthScore({ savingsRate: 30, coverage: null, emiToIncome: null, creditUtil: null, netWorth: 0, annualIncome: 0 });
  assert.strictEqual(h.score, 100); assert.strictEqual(h.used, 25);
  assert.strictEqual(C.healthScore({ savingsRate: null, coverage: null, emiToIncome: null, creditUtil: null, annualIncome: 0 }).score, null);
});
t('affordability: incomplete', function () { assert.strictEqual(C.affordability({ price: 100 }, { income: 0, surplus: 0, essentialMonthly: 0 }).status, 'incomplete'); });
t('affordability: risky when no surplus', function () { assert.strictEqual(C.affordability({ price: 100 }, { income: 100, surplus: -1, essentialMonthly: 50, emergencyFund: 0, liquid: 0, cardOutstanding: 0, creditUtil: null }).status, 'risky'); });
t('affordability: delay with high card use', function () {
  var r = C.affordability({ price: 120000 * L }, { income: 180000 * L, surplus: 40000 * L, essentialMonthly: 60000 * L, emergencyFund: 400000 * L, liquid: 500000 * L, cardOutstanding: 500000 * L, creditUtil: 76 });
  assert.strictEqual(r.status, 'delay'); assert.ok(r.months > 0);
});
t('affordability: now', function () {
  assert.strictEqual(C.affordability({ price: 10000 * L }, { income: 100000 * L, surplus: 30000 * L, essentialMonthly: 40000 * L, emergencyFund: 240000 * L, liquid: 50000 * L, cardOutstanding: 0, creditUtil: 0 }).status, 'now');
});
t('affordability: later', function () {
  var r = C.affordability({ price: 120000 * L }, { income: 100000 * L, surplus: 30000 * L, essentialMonthly: 40000 * L, emergencyFund: 240000 * L, liquid: 0, cardOutstanding: 0, creditUtil: 0 });
  assert.strictEqual(r.status, 'later'); assert.strictEqual(r.months, 8);
});
t('long weekends (Holi 2027 Mon 22 Mar)', function () {
  var s = C.longWeekends([{ date: '2027-03-22', name: 'Holi' }], [0, 6], new Date(2027, 0, 1), new Date(2027, 11, 31), 2);
  assert.strictEqual(s.length, 1); assert.ok(s[0].days >= 3);
  var s0 = C.longWeekends([{ date: '2027-03-22', name: 'Holi' }], [0, 6], new Date(2027, 0, 1), new Date(2027, 11, 31), 0);
  assert.strictEqual(s0[0].start, '2027-03-20'); assert.strictEqual(s0[0].end, '2027-03-22'); assert.strictEqual(s0[0].leave.length, 0);
});
t('long weekend counts booked leave', function () {
  var s = C.longWeekends([{ date: '2026-12-25', name: 'Christmas' }], [0, 6], new Date(2026, 10, 1), new Date(2027, 10, 1), 2, ['2026-12-24']);
  assert.strictEqual(s[0].start, '2026-12-24'); assert.strictEqual(s[0].days, 4); assert.strictEqual(s[0].leave.length, 0);
});
t('parse amounts', function () {
  assert.strictEqual(C.parseAmount('Can I buy a ₹1.2 lakh laptop'), 12000000);
  assert.strictEqual(C.parseAmount('increase SIP by ₹5,000'), 500000);
  assert.strictEqual(C.parseAmount('50k trip'), 5000000);
  assert.strictEqual(C.parseAmount('1 cr goal'), 1000000000);
  assert.strictEqual(C.parseAmount('nothing'), null);
});
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
