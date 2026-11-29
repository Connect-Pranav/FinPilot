/* Financial Brain — conversational UI. Answers come from FPBrain (deterministic, on-device).
   Provider abstraction: an LLM could later rephrase FPBrain's structured answers via the user's own
   backend; it must never compute figures. No API key ships with this app. ES5. */
var BrainProvider = { name: 'On-device', answer: function (q, m, prevCtx) { FPBrain.mode = S.settings.displayFormat; return FPBrain.answer(q, S, m, today(), prevCtx); } };

function activeThread(create) {
  var b = S.brain, i;
  for (i = 0; i < b.threads.length; i++) { if (b.threads[i].id === b.active) { return b.threads[i]; } }
  if (!create) { return null; }
  var t = { id: uid(), title: 'New conversation', created: Date.now(), msgs: [], ctx: null };
  b.threads.unshift(t); b.active = t.id;
  if (b.threads.length > 20) { b.threads.length = 20; }
  return t;
}
function screenBrain(m) {
  var t = activeThread(false), h = '<div class="hdr"><h1>' + icon('spark', '#EFC8DD') + '<span>Financial Brain</span></h1>' +
    '<button class="iconbtn" data-act="brain-history" aria-label="Previous conversations">' + icon('book') + '</button>' +
    '<button class="iconbtn" data-act="brain-new" aria-label="New conversation">' + icon('plus') + '</button></div>';
  h += '<div class="lbl" style="margin:-10px 2px 10px">Your money. Your goals. Smarter decisions.</div>';
  h += '<details class="ctxp"><summary>' + confPill(m.confidence) + ' <span class="cap">Data ' + (m.updatedAt ? FPFormat.istStamp(m.updatedAt) : '—') + '</span></summary>' +
    '<div class="kv"><span>Income / spending</span><span>' + fmt(m.inc) + ' / ' + fmt(m.exp) + '</span></div>' +
    '<div class="kv"><span>Surplus / commitments</span><span>' + fmt(m.surplus) + ' / ' + fmt(m.commitments) + '</span></div>' +
    '<div class="kv"><span>Spendable cash</span><span>' + fmt(m.liquid) + '</span></div>' +
    '<div class="kv"><span>Emergency fund</span><span>' + fmt(m.ef) + (m.coverage !== null ? ' · ' + m.coverage.toFixed(1) + ' mo' : '') + '</span></div>' +
    '<div class="kv"><span>Debt / EMIs</span><span>' + fmt(m.liab) + ' / ' + fmt(m.emi) + '</span></div>' +
    '<div class="note">Sources: ' + esc(m.sources.join(' · ')) + '. Not a live bank feed.' + (m.missing.length ? '<br><span class="warn">Missing: ' + esc(m.missing.join(', ')) + '</span>' : '') + '</div></details>';
  h += '<div class="chat" id="chat">';
  if (!t || !t.msgs.length) {
    h += '<div class="msg ai"><h4>Hi' + (S.profile.name ? ' ' + esc(S.profile.name) : '') + '</h4><div>Ask me anything about your money. I read your FinPilot data, run the numbers with the calculation engine, and show how I got there. Nothing leaves your phone.</div></div>';
  } else {
    var i; for (i = 0; i < t.msgs.length; i++) { var c = t.msgs[i]; h += c.me ? '<div class="msg me">' + esc(c.text) + '</div>' : '<div class="msg ai">' + renderBrain(c.a) + '</div>'; }
  }
  return h + '</div>';
}
function renderBrain(a) {
  var h = '<div class="row sb" style="margin-bottom:4px">' + confPill(a.confidence || 'Medium') + '<span class="cap">' + (a.at ? FPFormat.istStamp(a.at).replace(/^.*?, /, '').replace(/ /g, '\u00a0') : '') + '</span></div>', i, j;
  for (i = 0; i < a.sections.length; i++) {
    var sec = a.sections[i], items = sec[1];
    h += '<h4>' + esc(sec[0]) + '</h4>';
    if (i === 0 && items.length === 1) { h += '<div class="reco-line">' + esc(items[0]) + '</div>'; }
    else if (items.length === 1) { h += '<div>' + esc(items[0]) + '</div>'; }
    else { h += '<ul>'; for (j = 0; j < items.length; j++) { h += '<li>' + esc(items[j]) + '</li>'; } h += '</ul>'; }
    if (i === 0 && a.chart) { h += brainChart(a.chart); }
  }
  if (a.actions && a.actions.length) { h += '<div class="acts" style="flex-wrap:wrap">'; for (i = 0; i < a.actions.length; i++) { h += '<button class="btn sm sec" data-act="' + esc(a.actions[i].act) + '">' + esc(a.actions[i].label) + '</button>'; } h += '</div>'; }
  return h + '<div class="note">Planning estimate, not a guarantee. FinPilot never moves money.</div>';
}
function brainChart(c) {
  var labels = [], vals = [], i;
  if (c.kind === 'projection') { for (i = 0; i < c.points.length; i++) { labels.push(i ? '+' + i + 'm' : 'Now'); vals.push(c.points[i].spendable); } return barChart(labels, [{ name: 'Spendable cash', color: '#C8DFF1', values: vals }], 110); }
  if (c.kind === 'fund') { for (i = 0; i < c.months; i++) { labels.push(i ? '+' + i + 'm' : 'Now'); vals.push(Math.min(c.start + c.free * i, c.target * 1.15)); } return barChart(labels, [{ name: 'Purchase fund (target ' + fmt(c.target) + ')', color: '#EFC8DD', values: vals }], 110); }
  return '';
}
var SPEECH = window.SpeechRecognition || window.webkitSpeechRecognition || null;
function composer() {
  var chips = [['3·6·9 month plan', 'How do I get out of debt in 3, 6 and 9 months? Where should I put my money?'], ['Afford a laptop?', 'Can I afford a ₹1.2 lakh laptop in January?'], ['Safe to spend', 'How much money can I safely spend this month?'], ['Monthly saving', 'How much should I save every month?'],
    ['Spending too much?', 'Am I spending too much?'], ['Clear loan early', 'Can I clear my loan early?'], ['In 6 months', 'How much money will I have after six months?'],
    ['Priorities', 'What should I prioritize this month?'], ['Expenses +₹10K', 'What happens if my monthly expenses increase by ₹10,000?'], ['Car next year', 'Can I purchase a car next year?']];
  var h = '<div class="composer"><div class="chips">', i;
  for (i = 0; i < chips.length; i++) { h += '<button data-act="ask" data-v="' + esc(chips[i][1]) + '">' + chips[i][0] + '</button>'; }
  return h + '</div><form class="inbox" data-form="ask"><input name="q" placeholder="Ask about your money…" aria-label="Ask Financial Brain" autocomplete="off">' +
    (SPEECH ? '<button type="button" data-act="voice" aria-label="Voice input" style="background:var(--elev);color:var(--text)">' + icon('mic', null, 18) + '</button>' : '') +
    '<button aria-label="Send">' + icon('send', '#16131c', 18) + '</button></form></div>';
}
function ask(text) {
  if (!text || !text.replace(/\s/g, '')) { return; }
  var t = activeThread(true), m = metrics();
  if (!t.msgs.length) { t.title = text.length > 48 ? text.slice(0, 46) + '…' : text; }
  var a = BrainProvider.answer(text, m, t.ctx);
  a.at = Date.now();
  t.ctx = a.ctx || null; delete a.ctx;
  t.msgs.push({ me: true, text: text }); t.msgs.push({ me: false, a: a });
  if (t.msgs.length > 60) { t.msgs = t.msgs.slice(-60); }
  save(true); render();
  var sc = document.querySelector('.screen'), last = document.querySelectorAll('.msg.ai');
  if (sc && last.length) { sc.scrollTop = last[last.length - 1].offsetTop - 60; }
}
function historySheet() {
  var th = S.brain.threads, h = '<h2>Conversations</h2>', i;
  if (!th.length) { h += '<div class="lbl">No previous conversations.</div>'; }
  h += '<div class="list">';
  for (i = 0; i < th.length; i++) { h += '<div class="li" data-act="brain-open" data-v="' + th[i].id + '"><div class="grow"><div class="t trunc">' + esc(th[i].title) + '</div><div class="s">' + FPFormat.istStamp(th[i].created) + ' · ' + Math.floor(th[i].msgs.length / 2) + ' questions</div></div>' + (th[i].id === S.brain.active ? '<span class="pill">Open</span>' : '') + '</div>'; }
  openSheet(h + '</div>' + (th.length ? '<button class="btn danger block" data-act="brain-clear">Delete all conversations</button>' : ''));
}
function startVoice() {
  if (!SPEECH) { return; }
  var r = new SPEECH(); r.lang = 'en-IN'; r.interimResults = false; r.maxAlternatives = 1;
  toast('Listening…');
  r.onresult = function (e) { var q = e.results[0][0].transcript; var inp = document.querySelector('.inbox input'); if (inp) { inp.value = q; } ask(q); };
  r.onerror = function () { toast('Voice input unavailable — type your question'); };
  try { r.start(); } catch (e) { toast('Voice input unavailable'); }
}
/* device notifications for new important insights (only if the user turned them on and granted permission) */
function notifyImportant(m) {
  if (!S.settings.deviceNotify || !window.Notification || Notification.permission !== 'granted') { return; }
  var ins = insightList(m), i, fresh = false;
  for (i = 0; i < ins.length; i++) {
    if (ins[i].level === 'important' && !S.insightState.notified[ins[i].id]) {
      S.insightState.notified[ins[i].id] = Date.now(); fresh = true;
      try { new Notification('FinPilot: ' + ins[i].title, { body: ins[i].detail, icon: 'icons/icon-192.png', tag: ins[i].id }); } catch (e) { /* some browsers only allow via service worker */ }
    }
  }
  if (fresh) { save(true); }
}
