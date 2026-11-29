// CIBIL parser tests on a synthetic report laid out like pdf.js output (no real personal data in the repo).
global.FPCalc = require('../public/js/calc.js'); global.FPFormat = require('../public/js/format.js');
var CB = require('../public/js/cibil.js'), assert = require('assert'), pass = 0, fail = 0;
function t(n, f) { try { f(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } }
var text = [
  'Report Number (ECN) : 10000000001', 'Report Date : 02-11-2026', 'Hey Mr,', 'here is your Credit Report for Nov \'26', '742', 'GOOD',
  'Credit Enquiries', 'Sr. No.    Enquiry Purpose    Financial Institution    Enquired on',
  '1    Credit Card    DEMO BANK    11-09-2026', '2    Personal Loan    SAMPLE FIN    01-07-2026', '3    Credit Card    TEST CARD    05-03-2025',
  'Summary: Loan Accounts', 'Report to CIBIL    Table of Contents',
  'DEMO FINANCE    Active', 'Account Number:    XXXX1111    Account type:    Personal Loan    Account Status:    Active    Ownership:    Individual',
  'Account Opened Date    05-09-2023    Loan Amount    5,00,000    Settlement Amount    -', 'Account Closed Date    -',
  'Overdue Amount    0    EMI Amount    11,634', 'Outstanding Balance    2,50,000', 'Interest Rate    14%    Collateral    -', 'Repayment Tenure    4 years 6 months',
  'DEMO BANK    Active', 'Account Number:    XXXX2222    Account type:    Credit Card    Account Status:    Active    Ownership:    Individual',
  'Account Opened Date    01-09-2014    Maximum Utilization    90,000    Settlement Amount    -', 'Overdue Amount    0', 'Outstanding Balance    90,000    Written-Off Total Amount    -',
  'Credit Limit    1,00,000    Actual Last Payment    -',
  'OLD BANK    Settled', 'Account Number:    XXXX3333    Account type:    Credit Card    Account Status:    Settled    Ownership:    Individual',
  'Account Opened Date    12-02-2018    Maximum Utilization    1,20,000    Settlement Amount    70,000', 'Account Closed Date    19-05-2019',
  'Outstanding Balance    0    Written-Off Total Amount    50,000', 'Credit Limit    -',
  'ZERO FIN    Active', 'Account Number:    XXXX4444    Account type:    Consumer Loan    Account Status:    Active    Ownership:    Individual',
  'Account Opened Date    30-11-2021    Loan Amount    60,000', 'Outstanding Balance    0'
].join('\n');
var r = CB.parse(text);
t('score, band, date', function () { assert.strictEqual(r.score, 742); assert.strictEqual(r.band, 'GOOD'); assert.strictEqual(r.reportDate, '2026-11-02'); });
t('enquiries', function () { assert.strictEqual(r.enquiries.length, 3); assert.strictEqual(r.enquiries[0].lender, 'DEMO BANK'); assert.strictEqual(r.enquiries[1].date, '2026-07-01'); });
t('loan fields', function () { var a = r.accounts[0]; assert.strictEqual(a.lender, 'DEMO FINANCE'); assert.strictEqual(a.last4, '1111'); assert.strictEqual(a.outstanding, 250000); assert.strictEqual(a.emi, 11634); assert.strictEqual(a.ratePct, 14); assert.strictEqual(a.tenureMonths, 54); assert.strictEqual(a.opened, '2023-09-05'); assert.strictEqual(a.kind, 'personalLoan'); });
t('card fields', function () { var a = r.accounts[1]; assert.strictEqual(a.kind, 'creditCard'); assert.strictEqual(a.limit, 100000); assert.strictEqual(a.outstanding, 90000); assert.ok(a.active); });
t('settled account flagged', function () { var a = r.accounts[2]; assert.strictEqual(a.status, 'Settled'); assert.ok(a.negative); assert.strictEqual(a.writtenOff, 50000); assert.strictEqual(a.settlement, 70000); assert.ok(!a.active); });
var an = CB.analyse(r, new Date(2026, 10, 29));
t('analysis: utilisation and 30% target', function () { assert.strictEqual(Math.round(an.util), 90); assert.strictEqual(an.toThirty, 60000); });
t('analysis: enquiries & age', function () { assert.strictEqual(an.enq6, 2); assert.strictEqual(an.enq12, 2); assert.strictEqual(an.ageYears, 12); });
t('analysis: settled fix is first action', function () { assert.ok(/Settled/.test(an.actions[0].title)); });
t('analysis: zero-balance active loan flagged', function () { assert.strictEqual(an.zeroBalanceActive.length, 1); });
t('non-CIBIL text rejected', function () { var x = CB.parse('Hello world'); assert.ok(!x.ok); assert.ok(x.warnings.length); });
t('pdf.js items to lines', function () {
  var items = [{ str: 'Overdue Amount', transform: [1, 0, 0, 1, 10, 100], width: 60 }, { str: '0', transform: [1, 0, 0, 1, 120, 100.5], width: 5 }, { str: 'Next', transform: [1, 0, 0, 1, 10, 80], width: 20 }];
  assert.strictEqual(CB.linesFromItems(items), 'Overdue Amount    0\nNext');
});
console.log('cibil: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
