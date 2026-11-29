var F = require('../public/js/format.js');
var assert = require('assert');
var pass = 0, fail = 0;
function t(name, fn) { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', name, '-', e.message); } }
var R = 100; // paise per rupee
var table = [[1000, '₹1K'], [10000, '₹10K'], [50000, '₹50K'], [100000, '₹1L'], [250000, '₹2.5L'], [1000000, '₹10L'],
  [10000000, '₹1Cr'], [15000000, '₹1.5Cr'], [100000000, '₹10Cr'], [1250000, '₹12.5L'], [125000, '₹1.25L'], [120000, '₹1.2L'],
  [28300, '₹28.3K'], [950, '₹950'], [0, '₹0'], [99999, '₹1L'], [9999999, '₹1Cr'], [2840000, '₹28.4L'], [1234567890, '₹123.46Cr']];
table.forEach(function (row) { t('compact ' + row[0], function () { assert.strictEqual(F.compact(row[0] * R), row[1]); }); });
t('negative compact', function () { assert.strictEqual(F.compact(-1250000 * R), '−₹12.5L'); });
t('full Indian commas', function () {
  assert.strictEqual(F.full(125000 * R), '₹1,25,000');
  assert.strictEqual(F.full(1250000 * R), '₹12,50,000');
  assert.strictEqual(F.full(12500000 * R), '₹1,25,00,000');
  assert.strictEqual(F.full(999 * R), '₹999');
  assert.strictEqual(F.full(-5000 * R), '−₹5,000');
});
t('precision: paise', function () { assert.strictEqual(F.full(12345678, true), '₹1,23,456.78'); assert.strictEqual(F.full(12345605, true), '₹1,23,456.05'); assert.strictEqual(F.full(12345678), '₹1,23,457'); });
t('display modes', function () { assert.strictEqual(F.display(1250000 * R, 'full'), '₹12,50,000'); assert.strictEqual(F.display(1250000 * R, 'compact'), '₹12.5L'); });
t('tap-to-reveal lookup', function () { F.compact(1250000 * R); assert.strictEqual(F.lookup('₹12.5L'), '₹12,50,000'); });
t('null safe', function () { assert.strictEqual(F.compact(null), '—'); assert.strictEqual(F.full(undefined), '—'); });
t('IST stamp', function () { assert.ok(/IST$/.test(F.istStamp(Date.UTC(2026, 10, 29, 12, 27)))); assert.ok(F.istStamp(Date.UTC(2026, 10, 29, 12, 27)).indexOf('5:57') >= 0); });
console.log('format: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
