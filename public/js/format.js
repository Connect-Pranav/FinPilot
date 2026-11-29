/* FinPilot central INR formatter. Input is always integer paise (₹1 = 100); output is display text only.
   Calculations must never parse these strings back. ES5. */
var FPFormat = (function () {
  'use strict';
  var registry = {}; // compact text -> full text, for tap-to-reveal

  function groupIN(intStr) {
    var last3 = intStr.slice(-3), rest = intStr.slice(0, -3);
    if (!rest) { return last3; }
    return rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + last3;
  }
  // ₹1,25,000 — paise shown only when asked and non-zero
  function full(p, showPaise) {
    if (p === null || p === undefined || isNaN(p)) { return '—'; }
    var neg = p < 0, a = Math.abs(Math.round(p)), r = showPaise ? Math.floor(a / 100) : Math.round(a / 100), ps = a % 100;
    if (!showPaise && r === 0) { neg = false; }
    var s = '₹' + groupIN(String(r)) + (showPaise && ps ? '.' + (ps < 10 ? '0' : '') + ps : '');
    return neg ? '−' + s : s;
  }
  function trim(x, dp) {
    var t = x.toFixed(dp);
    if (t.indexOf('.') >= 0) { t = t.replace(/0+$/, '').replace(/\.$/, ''); }
    return t;
  }
  // ₹950 · ₹1K · ₹28.3K · ₹1L · ₹2.5L · ₹1.25L · ₹1Cr · ₹1.5Cr
  function compact(p) {
    if (p === null || p === undefined || isNaN(p)) { return '—'; }
    var neg = p < 0, r = Math.abs(p) / 100, s;
    if (r < 1000) { s = '₹' + groupIN(String(Math.round(r))); }
    else if (r < 1e5) {
      var k = Number(trim(r / 1e3, 1));
      s = k >= 100 ? '₹' + trim(r / 1e5, 2) + 'L' : '₹' + trim(r / 1e3, 1) + 'K';
    } else if (r < 1e7) {
      var l = Number(trim(r / 1e5, 2));
      s = l >= 100 ? '₹' + trim(r / 1e7, 2) + 'Cr' : '₹' + trim(r / 1e5, 2) + 'L';
    } else { var c = trim(r / 1e7, 2).split('.'); s = '₹' + groupIN(c[0]) + (c[1] ? '.' + c[1] : '') + 'Cr'; }
    s = neg ? '−' + s : s;
    if (/[KL]|Cr/.test(s)) { registry[s] = full(p); }
    return s;
  }
  // mode: 'compact' | 'full'
  function display(p, mode) { return mode === 'full' ? full(p) : compact(p); }
  function lookup(text) { return registry[text] || null; }
  function pct(x, dp) { return x === null || x === undefined || isNaN(x) ? '—' : x.toFixed(dp === undefined ? 0 : dp) + '%'; }
  // Asia/Kolkata timestamps regardless of device timezone
  function istStamp(ms) {
    var d = new Date(ms);
    try {
      return d.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' IST';
    } catch (e) { return d.toString(); }
  }
  return { full: full, compact: compact, display: display, lookup: lookup, pct: pct, istStamp: istStamp, groupIN: groupIN };
})();
if (typeof module !== 'undefined') { module.exports = FPFormat; }
