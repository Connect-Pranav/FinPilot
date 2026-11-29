/* FinPilot web — core: store, formatting, icons, charts, sheets. ES5 only. */
var C = FPCalc;
var KEY = 'finpilot.v1';
var memStore = null;

function defaults() {
  return {
    v: 1,
    profile: { name: '', onboarded: false, creditScore: null, creditAsOf: null, created: C.toISO(new Date()) },
    settings: {
      texture: true, intensity: 'normal', reduceMotion: false, density: 'comfortable',
      savingsTarget: 30, expectedReturn: 10, weekend: [0, 6], cashPeriod: 'monthly',
      dash: ['health', 'plan', 'overview', 'brain', 'purchase', 'events', 'cashflow', 'quick'], dashHidden: {},
      displayFormat: 'compact', deviceNotify: false,
      notify: { budget: true, purchase: true, sip: true, goal: true, leave: true, review: true },
      pinHash: null
    },
    income: [], expenses: [], budgets: {}, assets: [], liabilities: [], investments: [], sips: [], goals: [],
    purchases: [], leaveEnt: { year: new Date().getFullYear(), annual: 0, casual: 0, sick: 0, earned: 0, other: 0 },
    leaves: [], holidays: [], trips: [], reminders: [], snapshots: {}, chat: [],
    meta: { updatedAt: null }, credit: null, brain: { threads: [], active: null }, insightState: { dismissed: {}, notified: {} }
  };
}
function merge(base, over) {
  var k;
  for (k in over) {
    if (over.hasOwnProperty(k)) {
      if (over[k] && typeof over[k] === 'object' && !(over[k] instanceof Array) && base[k] && typeof base[k] === 'object' && !(base[k] instanceof Array)) {
        merge(base[k], over[k]);
      } else { base[k] = over[k]; }
    }
  }
  return base;
}
function load() {
  var raw = null;
  try { raw = window.localStorage.getItem(KEY); } catch (e) { raw = memStore; }
  if (!raw) { return defaults(); }
  try { return merge(defaults(), JSON.parse(raw)); } catch (e2) { return defaults(); }
}
var S = migrate(load());
// Data migrations keep existing user data intact.
function migrate(st) {
  var d = st.settings.dash, i, map = { summary: 'overview', alerts: 'brain' }, out = [], seen = {};
  for (i = 0; i < d.length; i++) { var k = map[d[i]] || d[i]; if (!seen[k]) { seen[k] = 1; out.push(k); } }
  var all = ['health', 'plan', 'overview', 'brain', 'purchase', 'events', 'cashflow', 'quick'];
  for (i = 0; i < all.length; i++) { if (!seen[all[i]]) { out.splice(Math.min(i, out.length), 0, all[i]); seen[all[i]] = 1; } }
  st.settings.dash = out;
  for (i = 0; i < st.purchases.length; i++) {
    var p = st.purchases[i];
    p.priority = C.normPriority(p.priority);
    if (!p.desired && p.date) { p.desired = p.date.slice(0, 7); }
  }
  if (st.chat && st.chat.length && !st.brain.threads.length) {
    st.brain.threads.push({ id: 'legacy', title: 'Earlier chat', created: Date.now(), msgs: [], ctx: null }); st.chat = [];
  }
  if (!st.meta.updatedAt && (st.income.length || st.expenses.length)) { st.meta.updatedAt = Date.now(); }
  return st;
}
var storageOK = true;
function save(noTouch) {
  if (!noTouch) { S.meta.updatedAt = Date.now(); }
  var s = JSON.stringify(S);
  try { window.localStorage.setItem(KEY, s); } catch (e) { storageOK = false; memStore = s; }
}

/* ---------- utils ---------- */
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function esc(s) { return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function today() { var d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
function byId(list, id) { var i; for (i = 0; i < list.length; i++) { if (list[i].id === id) { return list[i]; } } return null; }
function removeId(list, id) { var i; for (i = 0; i < list.length; i++) { if (list[i].id === id) { list.splice(i, 1); return; } } }
function toPaise(v) { if (v === '' || v === null || v === undefined) { return null; } var n = parseAmountInput(v, 1); return n === null ? null : Math.round(n * 100); }
function rupees(p) { return p === null || p === undefined ? '' : String(Math.round(p) / 100); }
var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
var DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// All money display goes through FPFormat (js/format.js). Values stay integer paise everywhere else.
function fmt(p) { return FPFormat.display(p, S.settings.displayFormat); } // follows Display Format setting
function fmtFull(p, showPaise) { return FPFormat.full(p, showPaise); }       // always ₹1,25,000
function fmtC(p) { return FPFormat.compact(p); }                             // always ₹12.5L (tight spaces)
function pct(x, dp) { return x === null || x === undefined || isNaN(x) ? '—' : x.toFixed(dp === undefined ? 0 : dp) + '%'; }
function fdate(iso) { if (!iso) { return '—'; } var d = C.parseISO(iso); return d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear(); }
function fdateShort(iso) { var d = C.parseISO(iso); return d.getDate() + ' ' + MONTHS[d.getMonth()]; }
function monthLabel(d) { return MONTHS[d.getMonth()] + ' ' + d.getFullYear(); }
function plural(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }

/* ---------- icons (stroke, 24 grid) ---------- */
var IC = {
  home: '<path d="M4 11l8-6 8 6v8a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1z"/>',
  money: '<circle cx="12" cy="12" r="8"/><path d="M9 8.5h6M9 11.5h6M10.5 8.5c2.5 0 3 3 0 3h-1l4 4"/>',
  cal: '<rect x="4" y="5.5" width="16" height="14" rx="2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4M8 13.5h2M12 13.5h2M8 16.5h2"/>',
  bag: '<path d="M5.5 8h13l-1 12h-11z"/><path d="M9 10V7a3 3 0 0 1 6 0v3"/>',
  spark: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM18.5 15.5l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6 6l1.6 1.6M16.4 16.4L18 18M6 18l1.6-1.6M16.4 7.6L18 6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  chev: '<path d="M9 6l6 6-6 6"/>', back: '<path d="M15 6l-6 6 6 6"/>',
  chart: '<path d="M4 20h16M7 16v-4M11 16V8M15 16v-6M19 16V5"/>',
  target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1"/><path d="M12 12l7-7M16 5h3v3"/>',
  palm: '<path d="M12 21c0-5 .5-8 1.5-11"/><path d="M13.5 10c-2-3-5.5-3.5-8-2 3 0 5 1 6 3M13.5 10c1-3 4.5-4.5 7-3.5-3 .5-5 2-5.5 4M13.5 10c3-1 6 .5 6.5 3"/><path d="M6 21h12"/>',
  laptop: '<rect x="5" y="6" width="14" height="9.5" rx="1.2"/><path d="M3 18.5h18"/>',
  plane: '<path d="M3 13l18-7-5 15-3.5-6.5z"/><path d="M12.5 14.5L21 6"/>',
  sofa: '<path d="M5 11V8a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v3"/><path d="M3 12a2 2 0 0 1 4 0v2h10v-2a2 2 0 0 1 4 0v5H3z"/><path d="M6 17v2M18 17v2"/>',
  car: '<path d="M5 16V12l2-5h10l2 5v4z"/><path d="M5 12h14"/><circle cx="8" cy="16.5" r="1.5"/><circle cx="16" cy="16.5" r="1.5"/>',
  book: '<path d="M5 5h6a2 2 0 0 1 2 2v12a2 2 0 0 0-2-2H5zM19 5h-6M19 5v12h-6"/>',
  user: '<circle cx="12" cy="8.5" r="3.5"/><path d="M5 20c1-4 4-5.5 7-5.5s6 1.5 7 5.5"/>',
  send: '<path d="M4 12l16-7-5 16-3-6.5z"/>',
  card: '<rect x="3.5" y="6" width="17" height="12" rx="2"/><path d="M3.5 10h17M7 14.5h4"/>',
  bank: '<path d="M4 10l8-5 8 5M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3.5 19.5h17"/>',
  alert: '<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17v.5"/>',
  lock: '<rect x="5" y="10.5" width="14" height="9.5" rx="2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>',
  trash: '<path d="M5 7h14M10 7V5h4v2M7 7l1 13h8l1-13"/>',
  up: '<path d="M6 15l6-6 6 6"/>', down: '<path d="M6 9l6 6 6-6"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>',
  head: '<path d="M5 15v-3a7 7 0 0 1 14 0v3"/><rect x="4" y="14" width="4" height="6" rx="1.5"/><rect x="16" y="14" width="4" height="6" rx="1.5"/>',
  shirt: '<path d="M8 4l-4 3 2 3 2-1v11h8V9l2 1 2-3-4-3c-.5 1.5-2 2.5-4 2.5S8.5 5.5 8 4z"/>',
  mic: '<rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M6 11a6 6 0 0 0 12 0M12 17v3.5M9 20.5h6"/>',
  box: '<path d="M4 8l8-4 8 4v8l-8 4-8-4z"/><path d="M4 8l8 4 8-4M12 12v8"/>'
};
function icon(name, color, size) {
  return '<span class="ic" aria-hidden="true"' + (size ? ' style="width:' + size + 'px;height:' + size + 'px"' : '') + '><svg viewBox="0 0 24 24" fill="none" stroke="' + (color || 'currentColor') + '" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' + (IC[name] || IC.box) + '</svg></span>';
}
var CAT_COLORS = { Housing: '#C8DFF1', Food: '#D9CBEF', Transport: '#C8E4D9', Utilities: '#F6EACD', Shopping: '#EFC8DD', Travel: '#F6D5C2', Health: '#A9D6C5', Education: '#B7C9EA', Entertainment: '#E6B8CF', Insurance: '#E9DDB6', Investments: '#BBD3EC', Other: '#9AA0A8' };
var PASTELS = ['#C8DFF1', '#D9CBEF', '#C8E4D9', '#F6D5C2', '#EFC8DD', '#F6EACD', '#B7C9EA', '#A9D6C5'];

/* ---------- charts (hand-rolled SVG, chalk-like) ---------- */
function chalkFilter() {
  return '<defs><filter id="chalk" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency="1.6" numOctaves="1" seed="3"/><feDisplacementMap in="SourceGraphic" scale="1.3"/></filter></defs>';
}
function ring(value, color, label, sub) {
  var r = 44, c = 2 * Math.PI * r, v = value === null ? 0 : Math.max(0, Math.min(100, value));
  return '<div class="ring-wrap" data-act="health" role="button" aria-label="Financial health ' + (value === null ? 'not enough data' : Math.round(value) + ' out of 100') + '">' +
    '<svg viewBox="0 0 104 104" width="100%" height="100%">' + chalkFilter() +
    '<defs><linearGradient id="rg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#C8E4D9"/><stop offset=".5" stop-color="#C8DFF1"/><stop offset="1" stop-color="#EFC8DD"/></linearGradient></defs>' +
    '<circle cx="52" cy="52" r="' + r + '" fill="none" stroke="#2a2e35" stroke-width="7"/>' +
    '<circle cx="52" cy="52" r="' + r + '" fill="none" stroke="' + (color || 'url(#rg)') + '" stroke-width="7" stroke-linecap="round" stroke-dasharray="' + (c * v / 100).toFixed(1) + ' ' + c.toFixed(1) + '" transform="rotate(-90 52 52)" filter="url(#chalk)" class="ringarc"/></svg>' +
    '<div class="in"><span class="lbl">' + label + '</span><b>' + (value === null ? '—' : Math.round(value)) + (value === null ? '' : '<small>/100</small>') + '</b>' + (sub ? '<span class="cap" style="font-size:10px">' + sub + '</span>' : '') + '</div></div>';
}
function donut(parts, centerTop, centerSub) {
  var total = 0, i, out = '', a0 = -Math.PI / 2, R = 62, r = 46, cx = 75, cy = 75;
  for (i = 0; i < parts.length; i++) { total += parts[i].v; }
  if (!total) { return '<svg viewBox="0 0 150 150" width="150" height="150"><circle cx="75" cy="75" r="54" fill="none" stroke="#2a2e35" stroke-width="16"/><text x="75" y="80" text-anchor="middle" fill="#868B94" font-size="12">No data yet</text></svg>'; }
  for (i = 0; i < parts.length; i++) {
    var ang = parts[i].v / total * Math.PI * 2, a1 = a0 + ang - (parts.length > 1 ? 0.035 : 0);
    if (ang >= Math.PI * 2 - 0.001) { out += '<circle cx="75" cy="75" r="54" fill="none" stroke="' + parts[i].c + '" stroke-width="16"/>'; break; }
    var large = a1 - a0 > Math.PI ? 1 : 0;
    out += '<path d="M' + (cx + R * Math.cos(a0)).toFixed(2) + ' ' + (cy + R * Math.sin(a0)).toFixed(2) + ' A' + R + ' ' + R + ' 0 ' + large + ' 1 ' + (cx + R * Math.cos(a1)).toFixed(2) + ' ' + (cy + R * Math.sin(a1)).toFixed(2) +
      ' L' + (cx + r * Math.cos(a1)).toFixed(2) + ' ' + (cy + r * Math.sin(a1)).toFixed(2) + ' A' + r + ' ' + r + ' 0 ' + large + ' 0 ' + (cx + r * Math.cos(a0)).toFixed(2) + ' ' + (cy + r * Math.sin(a0)).toFixed(2) + 'Z" fill="' + parts[i].c + '" opacity=".92" filter="url(#chalk)"/>';
    a0 += ang;
  }
  return '<svg viewBox="0 0 150 150" width="150" height="150" role="img" aria-label="Breakdown chart">' + chalkFilter() + out +
    '<text x="75" y="76" text-anchor="middle" fill="#F2F1EC" font-size="20" font-weight="700" style="font-variant-numeric:tabular-nums">' + esc(centerTop) + '</text>' +
    '<text x="75" y="94" text-anchor="middle" fill="#B9BCC2" font-size="11">' + esc(centerSub) + '</text></svg>';
}
// grouped bars: series [{name,color,values[]}], labels[]
function barChart(labels, series, h) {
  var W = 340, H = h || 150, pb = 22, pt = 10, max = 0, i, j, out = '';
  for (i = 0; i < series.length; i++) { for (j = 0; j < series[i].values.length; j++) { max = Math.max(max, Math.abs(series[i].values[j] || 0)); } }
  if (!max) { return '<div class="empty" style="padding:18px 0"><span class="cap">Add income and expenses to see your cash flow.</span></div>'; }
  var gw = W / labels.length, bw = Math.min(14, (gw - 10) / series.length);
  for (j = 0; j < labels.length; j++) {
    for (i = 0; i < series.length; i++) {
      var v = Math.max(series[i].values[j] || 0, 0), bh = v / max * (H - pb - pt);
      if (!v) { continue; }
      var x = j * gw + (gw - bw * series.length - 2 * (series.length - 1)) / 2 + i * (bw + 2);
      out += '<rect x="' + x.toFixed(1) + '" y="' + (H - pb - bh).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + Math.max(bh, 2).toFixed(1) + '" rx="3" fill="' + series[i].color + '" filter="url(#chalk)"><title>' + esc(series[i].name + ' ' + labels[j] + ': ' + fmt(series[i].values[j])) + '</title></rect>';
    }
    out += '<text x="' + (j * gw + gw / 2).toFixed(1) + '" y="' + (H - 6) + '" text-anchor="middle" fill="#868B94" font-size="11">' + esc(labels[j]) + '</text>';
  }
  var leg = '<div class="legend" style="margin-top:6px">';
  for (i = 0; i < series.length; i++) { leg += '<span><i style="background:' + series[i].color + '"></i>' + esc(series[i].name) + '</span>'; }
  leg += '</div>';
  return '<div class="chart"><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Cash flow chart">' + chalkFilter() +
    '<line x1="0" y1="' + (H - pb) + '" x2="' + W + '" y2="' + (H - pb) + '" stroke="#343941" stroke-dasharray="3 4"/>' + out + '</svg>' + leg + '</div>';
}
function lineChart(labels, values, color) {
  var W = 340, H = 120, pb = 20, pt = 8, max = -Infinity, min = Infinity, i, pts = [];
  for (i = 0; i < values.length; i++) { max = Math.max(max, values[i]); min = Math.min(min, values[i]); }
  if (values.length < 2) { return ''; }
  if (max === min) { max += 1; min -= 1; }
  for (i = 0; i < values.length; i++) { pts.push([(i / (values.length - 1)) * (W - 16) + 8, pt + (1 - (values[i] - min) / (max - min)) * (H - pb - pt)]); }
  var d = '', area, lab = '';
  for (i = 0; i < pts.length; i++) { d += (i ? ' L' : 'M') + pts[i][0].toFixed(1) + ' ' + pts[i][1].toFixed(1); }
  area = d + ' L' + pts[pts.length - 1][0].toFixed(1) + ' ' + (H - pb) + ' L' + pts[0][0].toFixed(1) + ' ' + (H - pb) + 'Z';
  var step = Math.ceil(labels.length / 6);
  for (i = 0; i < labels.length; i += step) { lab += '<text x="' + pts[i][0].toFixed(1) + '" y="' + (H - 4) + '" text-anchor="middle" fill="#868B94" font-size="11">' + esc(labels[i]) + '</text>'; }
  return '<div class="chart"><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Trend chart">' + chalkFilter() +
    '<defs><linearGradient id="lg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + color + '" stop-opacity=".35"/><stop offset="1" stop-color="' + color + '" stop-opacity="0"/></linearGradient></defs>' +
    '<path d="' + area + '" fill="url(#lg)"/><path d="' + d + '" fill="none" stroke="' + color + '" stroke-width="2.2" stroke-linecap="round" filter="url(#chalk)"/>' +
    '<circle cx="' + pts[pts.length - 1][0].toFixed(1) + '" cy="' + pts[pts.length - 1][1].toFixed(1) + '" r="4" fill="' + color + '"/>' + lab + '</svg></div>';
}
function bar(p, color) {
  var v = p === null || isNaN(p) ? 0 : Math.max(0, Math.min(100, p));
  return '<div class="bar" role="progressbar" aria-valuenow="' + Math.round(v) + '" aria-valuemin="0" aria-valuemax="100"><i style="width:' + v.toFixed(1) + '%;background:' + (color || 'var(--mint)') + '"></i></div>';
}
function doodleMountain() {
  return '<svg class="doodle" viewBox="0 0 92 52" fill="none" stroke="#F6EACD" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + chalkFilter() +
    '<g filter="url(#chalk)"><path d="M4 48L30 20l10 10 12-16 34 34"/><path d="M52 14V2l10 4-10 4"/><path d="M24 34l4 3 4-3M40 30l4 4"/><path d="M2 49h88" stroke="#C8E4D9" opacity=".6"/></g></svg>';
}

/* ---------- sheets, toasts ---------- */
var sheetOpen = null;
function openSheet(html, onMount) {
  closeSheet();
  var el = document.createElement('div');
  el.className = 'scrim';
  el.innerHTML = '<div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>' + html + '</div>';
  el.addEventListener('click', function (e) { if (e.target === el) { closeSheet(); } });
  document.getElementById('app').appendChild(el);
  sheetOpen = el;
  var f = el.querySelector('input,select,textarea');
  if (f && f.getAttribute('autofocus') !== null) { f.focus(); }
  if (onMount) { onMount(el); }
  revealAmounts(el);
}
function closeSheet() { if (sheetOpen && sheetOpen.parentNode) { sheetOpen.parentNode.removeChild(sheetOpen); } sheetOpen = null; }
function toast(msg) {
  var t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = msg;
  document.getElementById('app').appendChild(t);
  setTimeout(function () { if (t.parentNode) { t.parentNode.removeChild(t); } }, 2200);
}
function formVals(form) {
  var o = {}, i, el, units = {};
  for (i = 0; i < form.elements.length; i++) {
    el = form.elements[i];
    if (!el.name) { continue; }
    if (el.name.slice(-6) === '__unit') { units[el.name.slice(0, -6)] = +el.value || 1; continue; }
    if (el.type === 'checkbox') { o[el.name] = el.checked; } else { o[el.name] = el.value; }
  }
  // Amount fields: number × chosen unit (Hundred / Thousand / Lakh / Crore) → plain rupees, rounded to paise.
  for (var k in units) {
    if (units.hasOwnProperty(k) && o[k] !== undefined && String(o[k]).replace(/\s/g, '') !== '') {
      var n = parseAmountInput(o[k], units[k]);
      o[k] = n === null ? 'invalid' : String(Math.round(n * 100) / 100);
    }
  }
  return o;
}
// Typed shorthand: 1.5L / 1.5 lakh = 1,50,000 · 5K = 5,000 · 5H = 500 · 2CR = 2,00,00,000. A typed suffix wins over the dropdown.
var SUFFIX = { cr: 1e7, crore: 1e7, crores: 1e7, l: 1e5, lac: 1e5, lacs: 1e5, lakh: 1e5, lakhs: 1e5, k: 1e3, th: 1e3, thousand: 1e3, h: 100, hundred: 100 };
function parseAmountInput(text, unit) {
  var m = String(text || '').replace(/[₹,\s]/g, '').toLowerCase().match(/^(\d*\.?\d+)(cr|crores?|l|lacs?|lakhs?|k|th|thousand|h|hundred)?$/);
  if (!m) { return null; }
  return parseFloat(m[1]) * (m[2] ? SUFFIX[m[2]] : (unit || 1));
}
var UNITS = [[1, '₹'], [100, 'Hundred'], [1000, 'Thousand'], [100000, 'Lakh'], [10000000, 'Crore']];
// Pick the unit that shows an existing amount most naturally (₹1,50,000 → 1.5 Lakh).
function bestUnit(r) {
  var a = Math.abs(+r || 0);
  if (a >= 1e7) { return 1e7; } if (a >= 1e5) { return 1e5; } if (a >= 1e3) { return 1e3; }
  return 1;
}
function amountFld(label, name, value, extra) {
  var has = value !== null && value !== undefined && value !== '' && !isNaN(+value), u = has ? bestUnit(value) : 1, i;
  var shown = has ? String(Math.round(+value / u * 10000) / 10000) : '';
  var h = '<label class="fld amtgrp"><span>' + label.replace(/\s*\(₹[^)]*\)/, '') + '</span><div class="amtrow">' +
    '<input name="' + name + '" type="text" autocomplete="off" autocapitalize="characters" placeholder="e.g. 1.5L, 5K" value="' + esc(shown) + '"' + (extra || '').replace(/\s(min|step)="[^"]*"/g, '') + '>' +
    '<select name="' + name + '__unit" aria-label="Unit">';
  for (i = 0; i < UNITS.length; i++) { h += '<option value="' + UNITS[i][0] + '"' + (UNITS[i][0] === u ? ' selected' : '') + '>' + UNITS[i][1] + '</option>'; }
  return h + '</select></div><small class="amtprev">' + amtPreview(shown, u) + '</small></label>';
}
function amtPreview(v, u) {
  if (!String(v || '').replace(/\s/g, '')) { return 'Type 1.5L · 5K · 5H · 2CR — or pick a unit'; }
  var n = parseAmountInput(v, u);
  if (n === null) { return '⚠ Use a number like 1.5L, 5K, 5H or 2CR'; }
  var p = Math.round(n * 100);
  return '= ' + FPFormat.full(p, true) + (p > 0 && p < 100000 ? '  ⚠ very small — did you mean K or L?' : '');
}
document.addEventListener('input', function (e) {
  var g = e.target && e.target.closest ? e.target.closest('.amtgrp') : null;
  if (!g) { return; }
  var inp = g.querySelector('input'), su = g.querySelector('select'), pv = g.querySelector('.amtprev');
  if (pv) { pv.textContent = amtPreview(inp.value, +su.value); }
});
document.addEventListener('change', function (e) {
  if (e.target && e.target.name && e.target.name.slice(-6) === '__unit') { var ev = document.createEvent('Event'); ev.initEvent('input', true, true); e.target.dispatchEvent(ev); }
});
// Every field labelled with (₹) is an amount field with a unit picker.
function fld(label, name, value, type, extra) {
  if (type === 'number' && label.indexOf('₹') >= 0) { return amountFld(label, name, value, extra); }
  return '<label class="fld"><span>' + label + '</span><input name="' + name + '" type="' + (type || 'text') + '" value="' + esc(value === null || value === undefined ? '' : value) + '"' +
    (type === 'number' ? ' inputmode="decimal" step="any" min="0"' : '') + (extra || '') + '></label>';
}
function sel(label, name, options, value) {
  var h = '<label class="fld"><span>' + label + '</span><select name="' + name + '">', i, o;
  for (i = 0; i < options.length; i++) {
    o = options[i] instanceof Array ? options[i] : [options[i], options[i]];
    h += '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(value) ? ' selected' : '') + '>' + esc(o[1]) + '</option>';
  }
  return h + '</select></label>';
}
function chk(label, name, on) { return '<label class="chk"><input type="checkbox" name="' + name + '"' + (on ? ' checked' : '') + '><span>' + label + '</span></label>'; }
function sw(act, on, label) { return '<button class="sw' + (on ? ' on' : '') + '" data-act="' + act + '" role="switch" aria-checked="' + (on ? 'true' : 'false') + '" aria-label="' + esc(label) + '"></button>'; }

/* ---------- tap / long-press a compact amount to see the full figure ---------- */
var AMT_RX = /−?₹\d[\d,]*(?:\.\d+)?(?:K|L|Cr)/g;
function revealAmounts(root) {
  if (!root || !document.createTreeWalker) { return; }
  var w = document.createTreeWalker(root, 4, null, false), nodes = [], n, i;
  while ((n = w.nextNode())) {
    var par = n.parentNode;
    if (!par || par.namespaceURI === 'http://www.w3.org/2000/svg' || /^(OPTION|TEXTAREA|SCRIPT|STYLE)$/.test(par.nodeName) || (par.className && String(par.className).indexOf('amt') >= 0)) { continue; }
    AMT_RX.lastIndex = 0;
    if (AMT_RX.test(n.nodeValue)) { nodes.push(n); }
  }
  for (i = 0; i < nodes.length; i++) {
    var t = nodes[i], frag = document.createDocumentFragment(), last = 0, m, txt = t.nodeValue;
    AMT_RX.lastIndex = 0;
    while ((m = AMT_RX.exec(txt)) !== null) {
      var full = FPFormat.lookup(m[0]);
      if (!full) { continue; }
      frag.appendChild(document.createTextNode(txt.slice(last, m.index)));
      var sp = document.createElement('span'); sp.className = 'amt'; sp.setAttribute('data-full', full); sp.setAttribute('aria-label', full); sp.textContent = m[0];
      frag.appendChild(sp); last = m.index + m[0].length;
    }
    if (last) { frag.appendChild(document.createTextNode(txt.slice(last))); t.parentNode.replaceChild(frag, t); }
  }
}
var pressTimer = null;
document.addEventListener('touchstart', function (e) {
  var a = e.target && e.target.closest ? e.target.closest('.amt') : null;
  if (!a) { return; }
  pressTimer = setTimeout(function () { toast(a.textContent + ' = ' + a.getAttribute('data-full')); pressTimer = 'fired'; }, 450);
}, { passive: true });
document.addEventListener('touchend', function () { if (pressTimer && pressTimer !== 'fired') { clearTimeout(pressTimer); } }, { passive: true });
