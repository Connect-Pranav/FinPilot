// Bank statement reader tests on synthetic statements shaped like common Indian bank exports (no real data).
var ST = require('../public/js/statement.js'), assert = require('assert'), pass = 0, fail = 0;
function t(n, f) { try { f(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } }

t('dates: dd/mm/yy, dd-Mon-yyyy, ISO, Excel serial', function () {
  assert.strictEqual(ST.parseDate('05/12/26'), '2026-12-05');
  assert.strictEqual(ST.parseDate('05-Dec-2026'), '2026-12-05');
  assert.strictEqual(ST.parseDate('5 Dec 2026'), '2026-12-05');
  assert.strictEqual(ST.parseDate('2026-12-05'), '2026-12-05');
  assert.strictEqual(ST.parseDate('Dec 05, 2026'), '2026-12-05');
  assert.strictEqual(ST.parseDate(46361), '2026-12-05');
  assert.strictEqual(ST.parseDate('UPI/123'), null);
  assert.strictEqual(ST.parseDate('31/02/26'), '2026-02-31'.replace('31', '31')); // day validity is loose by design (bank data)
});
t('money: Indian grouping, Cr/Dr suffix, brackets', function () {
  assert.deepStrictEqual(ST.money('1,23,456.78'), { v: 123456.78, dr: null });
  assert.deepStrictEqual(ST.money('1,200.00 Cr'), { v: 1200, dr: false });
  assert.deepStrictEqual(ST.money('500.00 DR'), { v: 500, dr: true });
  assert.deepStrictEqual(ST.money('(250.00)'), { v: 250, dr: true });
  assert.deepStrictEqual(ST.money('₹ 99'), { v: 99, dr: null });
  assert.strictEqual(ST.money(''), null);
  assert.strictEqual(ST.money('abc'), null);
});

var HDFC = [
  'HDFC BANK Ltd.,,,,,,', 'Statement of account,,,,,,', '',
  'Date,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance',
  '01/11/26,UPI-SWIGGY-SWIGGY8@YBL-YESB0YBLUPI-631234567890-PAYMENT,0000631234567890,01/11/26,456.00,,98544.00',
  '01/11/26,SALARY NOV 2026 DEMO TECH PVT LTD,NEFT123,01/11/26,,150000.00,248544.00',
  '03/11/26,POS 512345XXXXXX1234 AMAZON PAY INDIA,000000,03/11/26,"2,499.00",,246045.00',
  '05/11/26,ACH D- BAJAJ FINANCE LTD-P123456,0000,05/11/26,"11,065.00",,234980.00',
  '06/11/26,UPI-NETFLIX ENTERTAINMENT-NETFLIX@HDFCBANK-HDFC0000001-631299-UPI,0001,06/11/26,649.00,,234331.00',
  '06/12/26,UPI-NETFLIX ENTERTAINMENT-NETFLIX@HDFCBANK-HDFC0000001-641299-UPI,0001,06/12/26,649.00,,230000.00',
  '07/11/26,CC 000412345XXXX9876 AUTOPAY SI-TAD,0002,07/11/26,"25,000.00",,209331.00',
  '08/11/26,UPI-RAHUL VERMA-RAHULV@OKAXIS-UTIB0001-631-DINNER SPLIT,0003,08/11/26,800.00,,208531.00',
  '09/11/26,NWD-512345XXXXXX1234-S1AW0001-BENGALURU,0004,09/11/26,"5,000.00",,203531.00',
  '30/11/26,UPI-ZERODHA BROKING-ZERODHA@HDFC-SIP,0005,30/11/26,"10,000.00",,193531.00',
  ',,,,,,', 'STATEMENT SUMMARY,,,,,,'
].join('\n');
t('HDFC CSV: header after title rows, debit/credit columns', function () {
  var r = ST.fromText(HDFC);
  assert.strictEqual(r.txns.length, 10);
  assert.strictEqual(r.txns[0].date, '2026-11-01');
  assert.strictEqual(r.txns[0].amount, 45600);
  assert.strictEqual(r.txns[0].dir, 'debit');
  assert.strictEqual(r.txns[1].dir, 'credit');
  assert.strictEqual(r.txns[2].amount, 249900);
});
t('merchants extracted from UPI / POS / ACH narrations', function () {
  assert.strictEqual(ST.merchant('UPI-SWIGGY-SWIGGY8@YBL-YESB0YBLUPI-631234567890-PAYMENT'), 'Swiggy');
  assert.strictEqual(ST.merchant('POS 512345XXXXXX1234 AMAZON PAY INDIA'), 'Amazon');
  assert.strictEqual(ST.merchant('UPI/DR/412345678901/ZOMATO LTD/YESB/zomato@ybl/Order'), 'Zomato');
  assert.strictEqual(ST.merchant('UPI-RAHUL VERMA-RAHULV@OKAXIS-UTIB0001-631-DINNER SPLIT'), 'Rahul Verma');
});
t('categories and kinds', function () {
  assert.strictEqual(ST.categorize('UPI-SWIGGY-SWIGGY8@YBL').category, 'Food');
  assert.strictEqual(ST.categorize('POS AMAZON PAY INDIA').category, 'Shopping');
  assert.strictEqual(ST.categorize('ACH D- BAJAJ FINANCE LTD').kind, 'emi');
  assert.strictEqual(ST.categorize('CC 000412345XXXX9876 AUTOPAY SI-TAD credit card').kind, 'card');
  assert.strictEqual(ST.categorize('UPI-NETFLIX ENTERTAINMENT').category, 'Entertainment');
  assert.strictEqual(ST.categorize('NWD-512345XXXXXX1234-S1AW0001').kind, 'cash');
  assert.strictEqual(ST.categorize('UPI-ZERODHA BROKING-ZERODHA@HDFC-SIP').kind, 'invest');
  assert.strictEqual(ST.categorize('BESCOM ELECTRICITY BBPS').category, 'Utilities');
  assert.strictEqual(ST.categorize('UPI-UBER INDIA').category, 'Transport');
  assert.strictEqual(ST.categorize('UPI-RAHUL VERMA-RAHULV@OKAXIS').person, true);
});
t('learned rule overrides built-in category', function () {
  var k = ST.mkey('UPI-RAHUL VERMA-RAHULV@OKAXIS'), L = {}; L[k] = 'Housing';
  assert.strictEqual(ST.categorize('UPI-RAHUL VERMA-RAHULV@OKAXIS-RENT', L).category, 'Housing');
});
t('analyse: groups, exclusions, recurring, salary, duplicates', function () {
  var r = ST.fromText(HDFC), a = ST.analyse(r.txns, {}, {});
  var byName = {}; a.groups.forEach(function (g) { byName[g.name] = g; });
  assert.ok(byName.Netflix.recurring, 'netflix recurring');
  assert.strictEqual(byName.Netflix.monthly, 64900);
  assert.strictEqual(byName.Swiggy.include, true);
  var card = a.groups.filter(function (g) { return g.kind === 'card'; })[0];
  assert.ok(card && !card.include, 'card bill excluded by default');
  var emi = a.groups.filter(function (g) { return g.kind === 'emi'; })[0];
  assert.ok(emi && !emi.include, 'EMI excluded by default (tracked under Debt)');
  assert.strictEqual(a.salary.length, 1);
  assert.strictEqual(a.creditTotal, 15000000);
  var keys = {}; keys[r.txns[0].key] = 1;
  var a2 = ST.analyse(ST.fromText(HDFC).txns, {}, keys);
  assert.strictEqual(a2.dup, 1);
});

var ICICI = [
  'S No.,Value Date,Transaction Date,Cheque Number,Transaction Remarks,Withdrawal Amount (INR ),Deposit Amount (INR ),Balance (INR )',
  '1,02/12/2026,02/12/2026,-,UPI/412345678901/BLINKIT/blinkit.payu@hdfcbank/Payment,612.50,0.00,"45,387.50"',
  '2,04/12/2026,04/12/2026,-,BIL/ONL/000123/BESCOM/Electricity,"1,840.00",0.00,"43,547.50"',
  '3,05/12/2026,05/12/2026,-,MMT/IMPS/412398765432/REFUND/AMAZON,0.00,499.00,"44,046.50"'
].join('\n');
t('ICICI CSV: transaction date preferred over value date', function () {
  var r = ST.fromText(ICICI);
  assert.strictEqual(r.txns.length, 3);
  assert.strictEqual(r.txns[0].amount, 61250);
  assert.strictEqual(r.txns[2].dir, 'credit');
  assert.strictEqual(ST.categorize(r.txns[1].desc).category, 'Utilities');
});
var KOTAK = [
  'Sl. No.;Transaction Date;Value Date;Description;Chq / Ref No.;Amount;Dr / Cr;Balance;Dr / Cr',
  '1;10-12-2026;10-12-2026;UPI/UBER INDIA/412311112222;UPI-412311112222;"320.00";DR;"9,680.00";CR',
  '2;11-12-2026;11-12-2026;IMPS-CASHBACK-CRED;IMPS-1;"50.00";CR;"9,730.00";CR'
].join('\n');
t('Kotak-style: single amount column with Dr/Cr, semicolon delimited', function () {
  var r = ST.fromText(KOTAK);
  assert.strictEqual(r.txns.length, 2);
  assert.strictEqual(r.txns[0].dir, 'debit');
  assert.strictEqual(r.txns[1].dir, 'credit');
});
t('PDF lines: balance delta decides direction; multi-line narration joined', function () {
  var lines = [
    'Account Statement for 01-12-2026 to 12-12-2026', 'Date Narration Withdrawal Deposit Balance',
    'Opening Balance 50,000.00',
    '01 Dec 2026 UPI/DR/412345/SWIGGY 456.00 49,544.00',
    'YESB/swiggy@ybl/food',
    '02 Dec 2026 NEFT CR DEMO TECH SALARY 1,50,000.00 1,99,544.00',
    '03 Dec 2026 POS FLIPKART INTERNET 3,299.00 1,96,245.00',
    'Page 1 of 2', 'Closing Balance 1,96,245.00'
  ];
  var r = ST.fromLines(lines);
  assert.strictEqual(r.txns.length, 3);
  assert.strictEqual(r.txns[0].dir, 'debit');
  assert.strictEqual(r.txns[0].amount, 45600);
  assert.ok(/swiggy@ybl/i.test(r.txns[0].desc), 'continuation joined');
  assert.strictEqual(r.txns[1].dir, 'credit');
  assert.strictEqual(r.txns[1].amount, 15000000);
  assert.strictEqual(r.txns[2].dir, 'debit');
  assert.strictEqual(ST.categorize(r.txns[2].desc).category, 'Shopping');
});
t('covered months: only months the statement fully spans', function () {
  var tx = [{ date: '2026-09-02' }, { date: '2026-10-15' }, { date: '2026-11-12' }];
  assert.deepStrictEqual(ST.coveredMonths(tx), ['2026-09', '2026-10']);
  assert.deepStrictEqual(ST.coveredMonths([{ date: '2026-09-10' }, { date: '2026-09-30' }]), []);
});
t('garbage input gives a clear warning, no crash', function () {
  var r = ST.fromText('hello world\nnothing here');
  assert.strictEqual(r.txns.length, 0);
  assert.ok(r.warnings.length);
});

console.log('statement: ' + pass + ' passed, ' + fail + ' failed');
if (fail) { process.exit(1); }
