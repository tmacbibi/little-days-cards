// 每日英文：聽說讀寫 + 單字間隔複習
{
const KEY = 'vocab900.v1';
const $ = s => document.querySelector(s);
const app = $('#app');
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const pad = n => String(n).padStart(2, '0');
const fmt = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const today = () => fmt(new Date());
const addDays = (s, n) => { const [y, m, d] = s.split('-').map(Number); return fmt(new Date(y, m - 1, d + n)); };
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const rnd = a => a[Math.floor(Math.random() * a.length)];

// ---------- data ----------
const LV = { d: '生活', t: '職場', a: '進階', m: '我的' };
const mk = (a, lv) => ({ w: a[0], p: a[1], zh: a[2], ex: a[3], exZh: a[4], topic: a[5], lv });
const DW = (window.DAILY || []).map(a => mk(a, 'd'));
const TW = (window.WORK || []).map(a => mk(a, 't'));
const AW = (window.ADV || []).map(a => mk(a, 'a'));
const LOOK = window.LOOK || [];
const GROUPS = [...(window.GROUPS || []), ...LOOK];
const LESSONS = window.LESSONS || [];
const byG = new Map(GROUPS.map(g => [g.id, g]));
const wordGroup = new Map();
const wordGroups = new Map();
GROUPS.forEach(g => g.w.forEach(x => { if (!wordGroup.has(x[0])) wordGroup.set(x[0], g.id); if (!wordGroups.has(x[0])) wordGroups.set(x[0], []); wordGroups.get(x[0]).push(g.id); }));
let WORDS = [], byW = new Map(), byLow = new Map(), MW = [];

// ---------- storage ----------
const fresh = () => ({ v: 2, cards: {}, gcards: {}, groups: {}, days: {}, newDays: {}, known: {}, miss: {}, stars: {}, custom: [], journal: [], drafts: {}, placed: false,
  lesson: { idx: 0, date: '', parts: {} }, set: { newPerDay: 10, len: 20, autoSpeak: true, zhAudio: true, rate: 0.9 } });
function normalize(o) { const f = fresh(); const s = { ...f, ...o, set: { ...f.set, ...(o.set || {}) }, lesson: { ...f.lesson, ...(o.lesson || {}) } }; ['source'].forEach(k => delete s.set[k]); s.v = 2; return s; }
function load() { try { const raw = localStorage.getItem(KEY); if (raw) return normalize(JSON.parse(raw)); } catch (e) {} return fresh(); }
let canSave = true;
function save() { if (!canSave) return; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { canSave = false; toast('這個瀏覽器無法儲存進度'); } }
let S = load();
function rebuild() {
  MW = (S.custom || []).map(c => ({ ...c, lv: 'm', topic: '我的單字' }));
  WORDS = [...MW, ...DW, ...TW, ...AW];
  byW = new Map(WORDS.map(x => [x.w, x]));
  byLow = new Map(WORDS.map(x => [x.w.toLowerCase(), x]));
}
rebuild();
const TOPICS = () => [...new Set(WORDS.map(x => x.topic))];

// ---------- spaced repetition ----------
function sched(c0, g) {
  const c = { r: 0, e: 2.5, i: 0, l: 0, ...(c0 || {}) }; delete c.k;
  if (g === 0) { c.r = 0; c.l++; c.e = Math.max(1.3, c.e - 0.2); c.i = 0; }
  else if (g === 1) { c.i = c.r === 0 ? 1 : Math.max(1, Math.round(c.i * 1.2)); c.e = Math.max(1.3, c.e - 0.15); c.r++; }
  else if (g === 2) { c.i = c.r === 0 ? 1 : c.r === 1 ? 3 : Math.max(c.i + 1, Math.round(c.i * c.e)); c.r++; }
  else { c.i = c.r === 0 ? 4 : c.r === 1 ? 6 : Math.max(c.i + 2, Math.round(c.i * c.e * 1.3)); c.e += 0.15; c.r++; }
  c.d = addDays(today(), c.i);
  return c;
}
const markKnown = w => { S.cards[w] = { r: 2, e: 2.6, i: 30, l: 0, k: 1, d: addDays(today(), 30) }; };
const status = w => { const c = S.cards[w]; if (!c) return 'new'; return c.i >= 21 ? 'master' : 'learn'; };
const knownCount = () => Object.values(S.cards).filter(c => c.r >= 1).length;
function logDay(n = 1) { const t = today(); S.days[t] = (S.days[t] || 0) + n; S.known[t] = knownCount(); }
function streak() { let d = today(); if (!S.days[d]) d = addDays(d, -1); let n = 0; while (S.days[d]) { n++; d = addDays(d, -1); } return n; }
function knownOn(d) { let v = 0; for (const k of Object.keys(S.known).sort()) { if (k <= d) v = S.known[k]; } return v; }
function curLesson() {
  const L = S.lesson, t = today();
  if (L.date !== t) { if (L.date && Object.values(L.parts).some(Boolean)) L.idx = (L.idx + 1) % LESSONS.length; L.parts = {}; L.date = t; save(); }
  return LESSONS[L.idx];
}
function newOrder() {
  const L = curLesson();
  const lw = L ? L.words.map(w => byW.get(w)).filter(Boolean) : [];
  const out = [...lw, ...MW]; let i = 0, j = 0, k = 0;
  while (i < DW.length || j < TW.length || k < AW.length) {
    if (i < DW.length) out.push(DW[i++]); if (j < TW.length) out.push(TW[j++]);
    if (i < DW.length) out.push(DW[i++]); if (j < TW.length) out.push(TW[j++]);
    if (k < AW.length) out.push(AW[k++]);
  }
  const seen = new Set(); return out.filter(x => !seen.has(x.w) && seen.add(x.w));
}
function dueList() { const t = today(); return WORDS.filter(x => S.cards[x.w] && S.cards[x.w].d <= t).sort((a, b) => S.cards[a.w].d.localeCompare(S.cards[b.w].d)); }
function newLeft() { return Math.max(0, S.set.newPerDay - (S.newDays[today()] || 0)); }
function newList(n) { return newOrder().filter(x => !S.cards[x.w]).slice(0, n); }
function missAdd(w) { const m = S.miss[w] || { n: 0, ok: 0 }; m.n++; m.ok = 0; S.miss[w] = m; }
function missOk(w) { const m = S.miss[w]; if (!m) return; m.ok++; if (m.ok >= 2) delete S.miss[w]; }
function gAcc(id) { const g = S.groups[id]; if (!g || g.ok + g.bad === 0) return null; return g.ok / (g.ok + g.bad); }

// ---------- speech ----------
let enV = [], zhV = null;
function pickVoices() {
  try {
    const vs = speechSynthesis.getVoices();
    const en = vs.filter(v => /^en[-_]US/i.test(v.lang)); const pref = /Samantha|Ava|Allison|Aria|Jenny|Google US|Alex|Nathan|Evan|Tom|Zoe/;
    enV = [...en.filter(v => pref.test(v.name)), ...en.filter(v => !pref.test(v.name))];
    if (!enV.length) enV = vs.filter(v => /^en/i.test(v.lang));
    zhV = vs.find(v => /zh[-_]TW/i.test(v.lang)) || vs.find(v => /zh/i.test(v.lang)) || null;
  } catch (e) {}
}
if ('speechSynthesis' in window) { pickVoices(); speechSynthesis.onvoiceschanged = pickVoices; }
let seqTok = 0;
function utter(p) { const u = new SpeechSynthesisUtterance(p.t); u.lang = p.lang || 'en-US'; u.rate = p.rate || S.set.rate; const v = p.lang && p.lang.startsWith('zh') ? zhV : enV[p.v || 0] || enV[0]; if (v) u.voice = v; return u; }
function speakSeq(parts, done) {
  if (!('speechSynthesis' in window)) { toast('這個瀏覽器不支援發音'); return; }
  const tok = ++seqTok; try { speechSynthesis.cancel(); } catch (e) {}
  let i = 0;
  const next = () => {
    if (tok !== seqTok) return;
    if (i >= parts.length) { if (done) done(); return; }
    const p = parts[i++];
    try { const u = utter(p); u.onend = () => setTimeout(next, p.gap || 200); u.onerror = () => setTimeout(next, 200); speechSynthesis.speak(u); } catch (e) { next(); }
  };
  next();
}
const speak = (t, rate) => speakSeq([{ t, rate }]);
function stopSpeak() { seqTok++; try { speechSynthesis.cancel(); } catch (e) {} }
const SRC = window.SpeechRecognition || window.webkitSpeechRecognition;
let srOff = !SRC || window.self !== window.top;
function hearOnce(cb) {
  if (srOff) return cb(null, 'off');
  let fired = false; const fin = (t, err) => { if (fired) return; fired = true; cb(t, err); };
  try {
    const r = new SRC(); r.lang = 'en-US'; r.interimResults = false; r.maxAlternatives = 1;
    r.onresult = e => fin(e.results[0][0].transcript);
    r.onerror = e => { if (/not-allowed|service-not-allowed|audio-capture/.test(e.error)) srOff = true; fin(null, e.error); };
    r.onend = () => fin(null, 'no-speech');
    r.start();
  } catch (e) { srOff = true; fin(null, 'off'); }
}
const words = s => s.toLowerCase().replace(/[’‘]/g, "'").match(/[a-z0-9']+/g) || [];
function scoreSpeech(target, heard) {
  const tw = words(target), hw = new Set(words(heard)); let hit = 0;
  const html = target.split(/(\s+)/).map(tok => { if (/^\s+$/.test(tok)) return tok; const w = words(tok)[0]; if (!w) return esc(tok); const ok = hw.has(w); if (ok) hit++; return `<span class="${ok ? 'hit' : 'missw'}">${esc(tok)}</span>`; }).join('');
  return { pct: tw.length ? Math.round(hit / tw.length * 100) : 0, html };
}

// ---------- AI 批改（之後可開啟） ----------
const AI = { enabled: false, async feedback(task, text) { return null; } };

// ---------- helpers ----------
const SAY = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H2v6h4l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/></svg>';
const MIC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
const PLAY = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>';
const PAUSE = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>';
const STAR = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="m[REDACTED-PAN]L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/></svg>';
const STAR0 = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="m[REDACTED-PAN]L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/></svg>';
const sayBtn = (t, cls = '') => `<button class="say ${cls}" data-act="say" data-arg="${esc(t)}" aria-label="發音">${SAY}</button>`;
const KK = window.KK || {};
const kkHtml = (w, cls = '') => KK[w] ? `<div class="kk ${cls}">[${esc(KK[w])}]</div>` : '';
const EX = window.EXTRA || {};
// ---------- 易混淆判斷：長得像／念起來像／意思像 ----------
function lev(a, b) { const m = a.length, n = b.length; let p = Array.from({ length: n + 1 }, (_, j) => j); for (let i = 1; i <= m; i++) { const c = [i]; for (let j = 1; j <= n; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c; } return p[n]; }
function lcsKeep(a, b) { // a 的每個字母是否在與 b 的最長共同子序列裡
  const m = a.length, n = b.length, T = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) for (let j = n - 1; j >= 0; j--) T[i][j] = a[i] === b[j] ? T[i + 1][j + 1] + 1 : Math.max(T[i + 1][j], T[i][j + 1]);
  const keep = new Array(m).fill(false); let i = 0, j = 0;
  while (i < m && j < n) { if (a[i] === b[j]) { keep[i] = true; i++; j++; } else if (T[i + 1][j] >= T[i][j + 1]) i++; else j++; }
  return keep;
}
const diffHtml = (a, ref) => { const k = lcsKeep(a.toLowerCase(), ref.toLowerCase()); return [...a].map((ch, i) => k[i] ? esc(ch) : `<mark class="df">${esc(ch)}</mark>`).join(''); };
function looksLike(a, b) {
  a = a.toLowerCase(); b = b.toLowerCase(); if (a === b || /\s/.test(a + b)) return false;
  const L = Math.max(a.length, b.length), S2 = Math.min(a.length, b.length), d = lev(a, b);
  if (S2 < 4) return d === 1 && L <= 5;
  return d <= 2 || (L >= 8 && d <= 3) || ((a.startsWith(b) || b.startsWith(a)) && L - S2 <= 3);
}
const KIND = { look: '長得像', sound: '念起來像', both: '長得像・念起來像', mean: '意思像' };
const KORD = { look: 0, both: 1, sound: 2, mean: 3 };
function kindOf(w, a, d) {
  for (const gid of wordGroups.get(w) || []) { const g = byG.get(gid); if (g.k && g.w.some(x => x[0] === a)) return g.k; }
  if (d && /發音相同|同音|音相同|發音一樣|念起來一樣|發音很像/.test(d)) return 'sound';
  return looksLike(w, a) ? 'look' : 'mean';
}
function confOf(w) {
  const rows = new Map(), gs = (wordGroups.get(w) || []).map(id => byG.get(id));
  gs.forEach(g => g.w.forEach(a => { if (a[0] !== w && !rows.has(a[0])) rows.set(a[0], { w: a[0], p: a[1], zh: a[2], kind: kindOf(w, a[0]) }); }));
  ((EX[w] || {}).s || []).forEach(([a, d]) => { if (a && a !== w && !rows.has(a)) { const y = byW.get(a); rows.set(a, { w: a, d, p: y && y.p, zh: y && y.zh, kind: kindOf(w, a, d) }); } });
  return { rows: [...rows.values()].sort((x, y) => KORD[x.kind] - KORD[y.kind]), gs };
}
const lookCache = new Map();
function confusers(x) { // 測驗用：容易搞混、而且在字庫裡的字
  if (lookCache.has(x.w)) return lookCache.get(x.w);
  const out = confOf(x.w).rows.map(r => byW.get(r.w)).filter(Boolean);
  if (out.length < 3) for (const y of WORDS) { if (out.length >= 4) break; if (y.w !== x.w && !out.includes(y) && looksLike(x.w, y.w)) out.push(y); }
  lookCache.set(x.w, out); return out;
}
// 字卡背面的補充：常用搭配、易混淆（標出長得像／念起來像／意思像）、字根字首、記憶小撇步
function notesHtml(w) {
  const e = EX[w] || {}, { rows, gs } = confOf(w);
  const coll = e.c && e.c.length ? `<div class="nb"><div class="nh">常用搭配</div><ul>${e.c.map(([en, zh]) => `<li><button class="cl" data-act="say" data-arg="${esc(en)}">${hl(en, w)}</button> <span class="muted">${esc(zh)}</span></li>`).join('')}</ul></div>` : '';
  let conf = '';
  if (rows.length) {
    const li = rows.map(r => { const vis = r.kind === 'look' || r.kind === 'both' ? diffHtml(r.w, w) : esc(r.w);
      const name = byW.get(r.w) ? `<button class="sim" data-act="sword" data-arg="${esc(r.w)}">${vis}</button>` : `<b class="simw">${vis}</b>`;
      return `<li><span class="kd ${r.kind}">${KIND[r.kind]}</span>${name} <span class="muted">${esc([r.p, r.zh].filter(Boolean).join(' '))}</span>${r.d ? `<div class="sd">${esc(r.d)}</div>` : ''}</li>`; }).join('');
    conf = `<div class="nb"><div class="nh">易混淆</div><ul>${li}</ul>${gs.slice(0, 2).map(g => `<p class="ntip">${esc(g.tip)}</p><button class="grp-link" data-act="group" data-arg="${g.id}">看 ${esc(g.t)} 的比較和練習 →</button>`).join('')}</div>`;
  }
  const root = e.r ? `<div class="nb"><div class="nh">字根字首</div><p>${esc(e.r)}</p></div>` : '';
  const tip = e.t ? `<div class="nb"><div class="nh">記憶小撇步</div><p>${esc(e.t)}</p></div>` : '';
  return coll || conf || root || tip ? `<div class="notes">${coll}${conf}${root}${tip}</div>` : '';
}
function wordRe(w, g) {
  const parts = w.split(/\s+/).map(t => { if (/^(up|to|for|with|of|in|on|out|off|down|a|the)$/i.test(t)) return escRe(t); const stem = t.length > 3 ? t.replace(/[ey]$/, '') : t; return escRe(stem) + "[\\w']{0,5}"; });
  return new RegExp('\\b' + parts.join('\\s+') + '\\b', g ? 'gi' : 'i');
}
function hl(ex, w) { const m = ex.match(wordRe(w)); if (!m) return esc(ex); return esc(ex.slice(0, m.index)) + '<b>' + esc(m[0]) + '</b>' + esc(ex.slice(m.index + m[0].length)); }
function tapText(text, hlWords) {
  const ranges = [];
  (hlWords || []).forEach(w => { const re = wordRe(w, true); let m; while ((m = re.exec(text))) { const a = m.index, b = a + m[0].length; if (!ranges.some(r => a < r[1] && b > r[0])) ranges.push([a, b, w]); } });
  ranges.sort((a, b) => a[0] - b[0]);
  const plain = s => esc(s).replace(/[A-Za-z][A-Za-z'’-]*/g, t => `<span class="tw" data-act="tapw" data-arg="${t}">${t}</span>`).replace(/\n/g, '<br>');
  let out = '', pos = 0;
  for (const [a, b, w] of ranges) { out += plain(text.slice(pos, a)); out += `<span class="tw kw" data-act="tapw" data-arg="${esc(w)}">${esc(text.slice(a, b))}</span>`; pos = b; }
  return out + plain(text.slice(pos));
}
function lookup(tok) {
  const t = tok.toLowerCase().replace(/[’]/g, "'").replace(/[^a-z' -]/g, '').trim();
  const c = [t, t.replace(/'s$/, ''), t.replace(/ies$/, 'y'), t.replace(/ied$/, 'y'), t.replace(/es$/, ''), t.replace(/s$/, ''), t.replace(/ed$/, ''), t.replace(/ed$/, 'e'), t.replace(/d$/, ''), t.replace(/ing$/, ''), t.replace(/ing$/, 'e'), t.replace(/(.)\1ing$/, '$1'), t.replace(/(.)\1ed$/, '$1')];
  for (const k of c) if (byLow.has(k)) return byLow.get(k);
  return null;
}
function toast(t) { const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 2400); }
const closeLayer = () => { $('#layer').innerHTML = ''; };

// ---------- ui state ----------
const PARTS = [['vocab', '單字', '單字', 8], ['listen', '聽', '聽力', 5], ['speak', '說', '口說', 5], ['read', '讀', '閱讀', 4]];
const PDESC = { listen: '先聽、答題，再逐句精聽', speak: '跟讀今天的句子，再用新字說兩句', read: '讀一篇短文，點字查意思' };
let V = { view: 'home', gid: null, gcat: '全部', run: null, lp: null, sp: null, rp: null, wp: null, qmode: 'mean', qrange: 'all', bq: '', bf: 'all', bt: '', open: null, play: null, place: null, lessonId: null };
function go(view) { stopSpeak(); if (V.play) V.play.on = false; V.view = view; render(); window.scrollTo(0, 0); }
function render() {
  $('#streak').textContent = '連續 ' + streak() + ' 天';
  const tabOf = { home: 'home', run: V.run && V.run.mode === 'today' ? 'home' : 'practice', listen: 'home', speak: 'home', read: 'home', write: 'home', groups: 'groups', group: 'groups', bank: 'bank' };
  const tab = tabOf[V.view] || 'practice';
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.arg === tab));
  const views = { cards: vCards, home: vHome, run: vRun, listen: vListen, speak: vSpeak, read: vRead, write: vWrite, practice: vPractice, miss: vMiss, play: vPlay, place: vPlace, drill: vDrill, journal: vJournal, lessons: vLessons, groups: vGroups, group: vGroup, bank: vBank };
  app.innerHTML = (views[V.view] || vHome)();
  if (V.view === 'bank') drawList();
  const inp = $('#spell'); if (inp) inp.focus();
}
const lessonOf = () => V.lessonId ? LESSONS.find(l => l.id === V.lessonId) : curLesson();
const isToday = () => !V.lessonId;
function partDone(k) { if (isToday() && !S.lesson.parts[k]) { S.lesson.parts[k] = true; logDay(0); save(); } }
function nextPart() { return PARTS.find(p => !S.lesson.parts[p[0]]); }
function openPart(k, lessonId) {
  V.lessonId = lessonId || null; stopSpeak();
  if (k === 'vocab') { startRun('today'); return; }
  if (k === 'listen') V.lp = { stage: 'listen', qi: 0, picked: null, right: 0, plays: 0 };
  if (k === 'speak') V.sp = { i: 0, res: {}, self: srOff, free: null };
  if (k === 'read') V.rp = { qi: 0, picked: null, done: false, right: 0 };
  if (k === 'write') { const L = lessonOf(); V.wp = { text: S.drafts[L.id] || '', sent: false }; }
  V.view = k; render(); window.scrollTo(0, 0);
}
function afterPart() {
  if (!isToday()) return `<button class="btn ghost full" data-act="go" data-arg="lessons">回課程列表</button>`;
  const n = nextPart();
  return n ? `<button class="btn full" data-act="part" data-arg="${n[0]}">下一步：${n[2]}</button><button class="btn ghost full" style="margin-top:8px" data-act="go" data-arg="home">先回首頁</button>`
    : `<button class="btn full" data-act="go" data-arg="home">今天全部完成，回首頁</button>`;
}
function partHead(k) { const p = PARTS.find(x => x[0] === k); const L = lessonOf(); return `<div class="phead"><button class="back-btn" data-act="go" data-arg="${isToday() ? 'home' : 'lessons'}" aria-label="返回">←</button><div><b>${p[2]}</b><span>第 ${L.id} 課・${esc(L.title)}</span></div>${isToday() ? `<button class="link skip" data-act="skip" data-arg="${k}">跳過</button>` : ''}</div>`; }

// ---------- home ----------
function vHome() {
  const L = curLesson(); const parts = S.lesson.parts; const nDone = PARTS.filter(p => parts[p[0]]).length;
  const n = nextPart(); const kc = knownCount();
  const wk = knownOn(today()) - knownOn(addDays(today(), -7));
  const days = []; for (let i = 13; i >= 0; i--) { const d = addDays(today(), -i); days.push([d, knownOn(d)]); }
  const mx = Math.max(...days.map(x => x[1])), mn = Math.min(...days.map(x => x[1]));
  const due = dueList().length, nl = Math.min(newLeft(), newList(99).length);
  const mins = PARTS.filter(p => !parts[p[0]]).reduce((a, p) => a + p[3], 0);
  const banner = !S.placed && kc < 20 ? `<div class="panel banner"><b>先花 2 分鐘，篩掉你已經會的字</b><p class="muted">你已經有中上程度，基本字不用再學一次。點掉認得的字，App 就從你真正不會的字開始。</p><button class="btn full" data-act="go" data-arg="place">開始篩選</button></div>` : '';
  return `
  <section class="hero">
    <p class="small">${new Date().getMonth() + 1} 月 ${new Date().getDate()} 日・第 ${L.id} 課</p>
    <h2>${esc(L.title)}</h2>
    <div class="steps">${PARTS.map(p => `<span class="${parts[p[0]] ? 'ok' : n && n[0] === p[0] ? 'cur' : ''}">${parts[p[0]] ? '✓ ' : ''}${p[1]}</span>`).join('')}</div>
    ${n ? `<div class="herobtn"><button class="btn white" data-act="part" data-arg="${n[0]}">${nDone ? '繼續：' + n[2] : '開始今天的練習'}</button><span class="small">約 ${mins} 分鐘</span></div>`
      : `<p style="margin:6px 0 12px;font-weight:600">今天的單字和聽說讀都完成了</p><button class="btn white" data-act="go" data-arg="play">通勤時聽單字</button>`}
  </section>
  ${banner}
  <div class="plist">${PARTS.map(p => `<button class="prow" data-act="part" data-arg="${p[0]}"><span class="pico ${parts[p[0]] ? 'done' : ''}">${parts[p[0]] ? '✓' : p[1]}</span><div><b>${p[2]}</b><span>${p[0] === 'vocab' ? `${due} 張待複習・${nl} 個新字・1 組易混淆` : PDESC[p[0]]}</span></div><i>${p[3]} 分</i></button>`).join('')}</div>
  <div class="stats">
    <div class="stat"><b>${kc}</b><span>認得的字</span></div>
    <div class="stat"><b>${wk > 0 ? '+' + wk : wk}</b><span>本週新增</span></div>
    <div class="stat"><b>${streak()}</b><span>連續天數</span></div>
    <div class="stat"><b>${Object.keys(S.miss).length}</b><span>錯題</span></div>
  </div>
  <div class="panel" style="margin-top:12px">
    <div class="sec" style="margin:0 0 4px"><h3>認得的字</h3><span class="muted">最近 14 天</span></div>
    <div class="week w14">${days.map(([d, v]) => `<div class="${d === today() ? 'today' : ''}"><span>${d === today() ? v : ''}</span><i style="height:${mx === mn ? (v ? 30 : 3) : Math.max(3, (v - mn) / (mx - mn) * 56 + 4)}px"></i>${Number(d.slice(8))}</div>`).join('')}</div>
    <p class="muted" style="margin:8px 0 0">字庫目前 ${WORDS.length} 字、${GROUPS.length} 組易混淆字、${LESSONS.length} 課，會陸續增加。</p>
  </div>
  ${installHint()}`;
}
function installHint() {
  const standalone = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone;
  if (standalone) return '';
  if (window.self !== window.top) return '<p class="note">這是預覽版，進度存在這個瀏覽器裡。預覽版不能用麥克風，口說會改成自己跟讀檢查。</p>';
  return '<p class="note">加到主畫面：用 Safari 開啟，點分享按鈕，選「加入主畫面」。</p>';
}

// ---------- vocab runner ----------
function fmtFor(x, check) {
  const hasCloze = !!x.ex && wordRe(x.w).test(x.ex);
  if (check) return hasCloze ? 'cloze' : 'word';
  const c = S.cards[x.w]; const l = ['mean', 'word', 'listen'];
  if (hasCloze) l.push('cloze', 'cloze');
  if (c && c.i >= 7 && /^[a-z-]+$/i.test(x.w)) l.push('spell');
  return rnd(l);
}
function buildToday() {
  const cap = S.set.len;
  const due = dueList().slice(0, Math.round(cap * 0.7));
  const nw = newList(Math.min(newLeft(), Math.max(0, cap - due.length)));
  let q = due.map(x => ({ k: 'q', w: x.w, fmt: fmtFor(x) }));
  if (nw.length) {
    const checks = shuffle(nw).map(x => ({ k: 'q', w: x.w, fmt: fmtFor(x, true), check: true }));
    const out = []; let ci = 0;
    q.forEach((it, i) => { out.push(it); if (i % 2 === 1 && ci < checks.length) out.push(checks[ci++]); });
    q = [{ k: 'deck', words: nw.map(x => x.w), i: 0, flipped: false, known: {} }, ...out, ...checks.slice(ci)];
  }
  const t = today();
  const ok = g => g.q && g.q.length;
  const tied = [...new Set(nw.flatMap(x => wordGroups.get(x.w) || []))].map(id => byG.get(id)).filter(g => ok(g) && !S.gcards[g.id]);
  const g = GROUPS.find(g => ok(g) && S.gcards[g.id] && S.gcards[g.id].d <= t) || tied[0] || GROUPS.find(g => ok(g) && !S.gcards[g.id]);
  if (g) { const qs = shuffle(g.q).slice(0, 2).map(x => ({ k: 'conf', g: g.id, q: x })); q.splice(Math.round(q.length * 0.6), 0, { k: 'gintro', g: g.id }, ...qs); }
  return q;
}
function startRun(mode, items) {
  const its = items || buildToday();
  V.run = { mode, items: its, pos: 0, ans: null, flipped: false, hint: 0, typed: '', said: -1, res: { right: 0, wrong: 0, newN: 0, knownN: 0 }, wrongs: [], gres: {} };
  its.forEach(it => { if (it.k === 'conf') { const r = V.run.gres[it.g] || { ok: 0, bad: 0, left: 0 }; r.left++; V.run.gres[it.g] = r; } });
  V.view = 'run'; render(); window.scrollTo(0, 0);
}
function distract(x, n, field, extra = []) {
  const out = [], seen = new Set([x[field]]);
  extra.forEach(y => { if (y && !seen.has(y[field]) && out.length < n) { seen.add(y[field]); out.push(y); } });
  const pos = (x.p || '').split('/')[0];
  for (const y of [...shuffle(WORDS.filter(y => (y.p || '').split('/')[0] === pos)), ...shuffle(WORDS)]) { if (out.length >= n) break; if (y.w === x.w || seen.has(y[field])) continue; seen.add(y[field]); out.push(y); }
  return out;
}
function siblings(w) { const out = []; (wordGroups.get(w) || []).forEach(id => byG.get(id).w.forEach(a => { if (a[0] !== w && !out.some(y => y.w === a[0])) out.push(byW.get(a[0]) || { w: a[0], p: a[1], zh: a[2] }); })); return out; }
function prepOpts(it) {
  if (it.opts) return;
  const x = byW.get(it.w);
  const cf = shuffle(confusers(x)).slice(0, 2);
  if (it.fmt === 'mean' || it.fmt === 'listen') it.opts = shuffle([x, ...distract(x, 3, 'zh', cf)]).map(y => ({ w: y.w, label: y.zh }));
  else if (it.fmt === 'word') it.opts = shuffle([x, ...distract(x, 3, 'w', cf)]).map(y => ({ w: y.w, label: y.w }));
  else if (it.fmt === 'cloze') it.opts = shuffle([x, ...distract(x, 3, 'w', cf)]).map(y => ({ w: y.w, label: y.w }));
}
function vRun() {
  const R = V.run; if (!R) return vHome();
  const back = R.mode === 'today' ? partHead('vocab') : `<div class="phead"><button class="back-btn" data-act="go" data-arg="practice" aria-label="返回">←</button><div><b>${R.mode === 'miss' ? '錯題練習' : '練習'}</b></div></div>`;
  if (R.pos >= R.items.length) {
    if (R.mode === 'today') partDone('vocab');
    const tot = R.res.right + R.res.wrong;
    return back + `<div class="done"><div class="hw">完成</div>
      <p class="muted">答對 ${R.res.right} / ${tot} 題${R.res.newN ? `・新學 ${R.res.newN} 字` : ''}${R.res.knownN ? `・跳過已會 ${R.res.knownN} 字` : ''}</p>
      <p>你現在認得 <b class="big2">${knownCount()}</b> 個字</p>
      ${R.wrongs.length ? `<div class="wrongs">${[...new Set(R.wrongs)].map(w => { const x = byW.get(w); return `<div><b>${esc(x.w)}</b>　${esc(x.zh)}</div>`; }).join('')}</div><p class="muted">答錯的字已放進錯題本，之後會再考你。</p>` : ''}
      <div style="margin-top:16px">${R.mode === 'today' ? afterPart() : `<button class="btn full" data-act="go" data-arg="practice">回練習</button>`}</div></div>`;
  }
  const it = R.items[R.pos];
  const head = back + `<div class="prog"><div class="bar"><i style="width:${(R.pos / R.items.length * 100).toFixed(0)}%"></i></div><span>${R.pos + 1} / ${R.items.length}</span></div>`;
  if (it.k === 'deck') return back + vDeckRun(it);
  if (it.k === 'gintro') return head + vGIntro(byG.get(it.g));
  if (it.k === 'conf') return head + vConf(it);
  return head + vQ(it);
}
function curDeck() { if (V.view === 'run' && V.run) { const it = V.run.items[V.run.pos]; return it && it.k === 'deck' ? it : null; } return V.view === 'cards' ? V.deck : null; }
function deckCard(d, extraTags = '') {
  const w = d.words[d.i], x = byW.get(w); if (!x) return '';
  const gid = wordGroup.get(x.w); const key = (V.view === 'run' ? 'r' : 'c') + d.i;
  if (d.said !== key && S.set.autoSpeak) { d.said = key; setTimeout(() => speak(x.w), 80); }
  const enter = V.enterDir ? (V.enterDir > 0 ? 'enter-r' : 'enter-l') : ''; V.enterDir = 0;
  return `<div class="fc swipe ${enter}" id="swcard"><div class="tags">${extraTags}<span class="tag ${x.lv}">${LV[x.lv]}</span><span class="tag">${esc(x.topic)}</span></div>
    <div class="front" data-act="dflip" role="button" tabindex="0" aria-label="翻面"><div class="hw">${esc(x.w)}</div>${kkHtml(x.w)}<div class="pos">${esc(x.p || '')}</div>${d.flipped ? '' : '<p class="tap">點卡片看意思</p>'}</div>
    <div class="fc-say">${sayBtn(x.w)}</div>
    ${d.flipped ? `<div class="back"><p class="zh">${esc(x.zh)}</p>${x.ex ? `<p class="ex">${hl(x.ex, x.w)}</p><p class="exzh">${esc(x.exZh || '')}</p><button class="say sm" data-act="say" data-arg="${esc(x.ex)}" aria-label="例句發音">${SAY}</button>` : ''}
      ${notesHtml(x.w)}</div>` : ''}
  </div>
  <div class="decknav"><button class="say lg" data-act="dmove" data-arg="-1" aria-label="上一個字" ${d.i ? '' : 'disabled'}>‹</button><span>${d.i + 1} / ${d.words.length}</span><button class="say lg" data-act="dmove" data-arg="1" aria-label="下一個字" ${d.i + 1 < d.words.length ? '' : 'disabled'}>›</button></div>
  ${S.seenSwipe ? '' : '<p class="note" style="margin-top:4px">往左滑看下一個字，往右滑回上一個，點卡片看意思</p>'}`;
}
function vDeckRun(d) {
  const w = d.words[d.i], known = !!d.known[w];
  const n = d.words.filter(x => !d.known[x]).length, last = d.i + 1 >= d.words.length;
  return `<p class="muted" style="margin:6px 0 10px">今天的新字共 ${d.words.length} 個，先滑過一遍，看完再考你。</p>
    ${deckCard(d, `<span class="tag new">新字</span>${known ? '<span class="tag a">已會</span>' : ''}`)}
    <div class="row2 eq" style="margin-top:10px"><button class="btn ghost" data-act="iknow">${known ? '取消「已會」' : '我早就會了'}</button><button class="btn ${last ? '' : 'ghost'}" data-act="deckdone">${n ? `記住了，開始練習（${n} 字）` : '都會了，繼續'}</button></div>`;
}
const DECK_SRC = { today: '今天的字', due: '待複習', miss: '錯題', learned: '學過的', star: '收藏' };
function deckWords(src) {
  if (src === 'today') { const L = curLesson(); const t = today(); return [...new Set([...L.words, ...newList(Math.max(0, newLeft())).map(x => x.w)])].filter(w => byW.has(w)); }
  if (src === 'due') return dueList().map(x => x.w);
  if (src === 'miss') return Object.keys(S.miss).filter(w => byW.has(w));
  if (src === 'learned') return WORDS.filter(x => S.cards[x.w] && !S.cards[x.w].k).map(x => x.w);
  if (src === 'star') return WORDS.filter(x => S.stars[x.w]).map(x => x.w);
  return [];
}
function vCards() {
  if (!V.deck) V.deck = { src: 'today', words: deckWords('today'), i: 0, flipped: false };
  const d = V.deck; const w = d.words[d.i];
  return sub('翻字卡', '左右滑換字，點卡片看意思') + `<div class="chips">${Object.entries(DECK_SRC).map(([k, v]) => `<button class="chip ${d.src === k ? 'on' : ''}" data-act="dsrc" data-arg="${k}">${v}</button>`).join('')}${d.src === 'bank' ? '<button class="chip on">字庫篩選</button>' : ''}</div>
  ${w ? deckCard(d, `<button class="star ${S.stars[w] ? 'on' : ''}" style="width:32px;height:28px" data-act="dstar" aria-label="收藏">${S.stars[w] ? STAR : STAR0}</button>`) : '<p class="note">這裡還沒有字。</p>'}`;
}
function dmove(dir) {
  const d = curDeck(); if (!d) return; const n = d.i + dir;
  if (n < 0 || n >= d.words.length) { toast(dir > 0 ? '已經是最後一個字' : '已經是第一個字'); render(); return; }
  d.i = n; d.flipped = false; V.enterDir = dir;
  if (!S.seenSwipe) { S.seenSwipe = true; save(); }
  render();
}
function vQ(it) {
  const R = V.run, x = byW.get(it.w), answered = R.ans !== null; prepOpts(it);
  const ok = answered && R.ans === x.w;
  const fb = answered ? `<div class="fb ${ok ? 'ok' : 'no'}"><b>${ok ? '答對了' : '正確答案'}：${esc(x.w)}</b>　${esc(x.zh)}${x.ex ? `<br><span class="ex" style="font-size:15px">${hl(x.ex, x.w)}</span>` : ''}
    ${!ok && it.sib ? `<div class="tip" style="margin-top:8px"><b>易混淆：</b>${esc(byG.get(wordGroup.get(x.w)).tip)}</div>` : ''}</div>
    <button class="btn full" style="margin-top:14px" data-act="next">繼續</button>` : '';
  const opt = o => `<button class="opt ${it.fmt === 'mean' || it.fmt === 'listen' ? '' : 'en'} ${answered ? (o.w === x.w ? 'right' : o.w === R.ans ? 'wrong' : '') : ''}" data-act="pick" data-arg="${esc(o.w)}" ${answered ? 'disabled' : ''}>${esc(o.label)}</button>`;
  let body = '';
  if (it.fmt === 'mean') body = `<div class="qh">選出中文意思</div><div class="hw c">${esc(x.w)}</div>${kkHtml(x.w, 'c')}<div class="pos c">${esc(x.p || '')}</div>`;
  else if (it.fmt === 'word') body = `<div class="qh">哪個英文是這個意思？</div><p class="zh c" style="margin:14px 0 4px">${esc(x.zh)}</p><div class="pos c">${esc(x.p || '')}</div>`;
  else if (it.fmt === 'listen') {
    if (R.said !== R.pos) { R.said = R.pos; setTimeout(() => speak(x.w), 60); }
    body = `<div class="qh">聽發音，選出意思</div><div class="c" style="margin:14px 0">${sayBtn(x.w, 'xl')}</div>${answered ? `<div class="hw c">${esc(x.w)}</div>` : ''}`;
  } else if (it.fmt === 'cloze') {
    const m = x.ex.match(wordRe(x.w));
    const s = answered ? hl(x.ex, x.w) : esc(x.ex.slice(0, m.index)) + '_____' + esc(x.ex.slice(m.index + m[0].length));
    body = `<div class="qh">空格該填哪個字？</div><p class="qs">${s}</p>${answered ? `<p class="exzh">${esc(x.exZh || '')}</p>` : ''}`;
  } else if (it.fmt === 'spell') {
    const pat = x.w.split('').map((ch, i) => /[a-z]/i.test(ch) ? (i < R.hint ? ch : '_') : ch).join(' ');
    body = `<div class="qh">拼出這個字（${esc(x.p || '')}）</div><p class="zh" style="margin:8px 0 4px">${esc(x.zh)}</p><div class="pat">${esc(answered ? x.w : pat)}</div>`;
    if (!answered) return `<div class="q">${body}<form class="spell" data-form="spell"><input id="spell" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="輸入單字"><button class="btn" type="submit">確定</button></form>
      <div class="row2" style="margin-top:6px"><button class="link" data-act="hint">提示一個字母</button><button class="link" style="margin-left:auto" data-act="giveup">看答案</button></div></div>`;
    return `<div class="q">${body}${R.typed && !ok ? `<p class="muted">你寫的是：${esc(R.typed)}</p>` : ''}${fb}</div>`;
  }
  return `<div class="q">${body}<div class="opts">${it.opts.map(opt).join('')}</div>${fb}</div>`;
}
const gword = (g, i) => g.k === 'look' || g.k === 'both' ? diffHtml(g.w[i][0], g.w[i ? 0 : 1][0]) : esc(g.w[i][0]);
function vGIntro(g) {
  return `<div class="q"><div class="qh">今天的易混淆字組</div><div class="pair" style="font-size:26px">${esc(g.t)}</div>
    <div class="cmp">${g.w.map((x, i) => `<div class="cmpc"><div class="row"><div class="hw" style="font-size:24px">${gword(g, i)}</div>${sayBtn(x[0])}</div>${kkHtml(x[0])}<div class="pos">${esc(x[1])}・${esc(x[2])}</div><p class="ex" style="font-size:15px">${hl(x[3], x[0])}</p></div>`).join('')}</div>
    <div class="tip"><b>怎麼分：</b>${esc(g.tip)}</div></div>
    <button class="btn full" style="margin-top:14px" data-act="next">懂了，考我</button>`;
}
function vConf(it) {
  const R = V.run, g = byG.get(it.g), [s, ans, o] = it.q; const answered = R.ans !== null;
  if (!it.opts) it.opts = shuffle(o || g.w.map(x => x[0]));
  const sent = answered ? esc(s).replace('___', `<b>${esc(ans)}</b>`) : esc(s).replace('___', '_____');
  return `<div class="q"><div class="qh">${esc(g.t)}：選出正確的字</div><p class="qs">${sent}</p>
    <div class="opts">${it.opts.map(x => `<button class="opt en ${answered ? (x === ans ? 'right' : x === R.ans ? 'wrong' : '') : ''}" data-act="pick" data-arg="${esc(x)}" ${answered ? 'disabled' : ''}>${esc(x)}</button>`).join('')}</div>
    ${answered ? `<div class="fb ${R.ans === ans ? 'ok' : 'no'}"><b>${R.ans === ans ? '答對了' : '正確答案：' + esc(ans)}</b><br>${esc(g.tip)}</div><button class="btn full" style="margin-top:14px" data-act="next">繼續</button>` : ''}</div>`;
}
function answer(picked, typed) {
  const R = V.run, it = R.items[R.pos]; if (R.ans !== null) return;
  if (it.k === 'conf') {
    const ok = picked === it.q[1]; ok ? R.res.right++ : R.res.wrong++;
    const g = S.groups[it.g] || { ok: 0, bad: 0 }; ok ? g.ok++ : g.bad++; S.groups[it.g] = g;
    const r = R.gres[it.g]; if (r) { ok ? r.ok++ : r.bad++; r.left--; if (r.left <= 0 && R.mode === 'today') S.gcards[it.g] = sched(S.gcards[it.g], r.bad ? 0 : 2); }
    if (!ok && R.mode !== 'today') S.gcards[it.g] = sched(S.gcards[it.g], 0);
  } else {
    const x = byW.get(it.w); const ok = picked === x.w;
    if (ok) { R.res.right++; missOk(x.w); if (R.mode === 'today') S.cards[x.w] = sched(S.cards[x.w], it.check || it.retry ? 2 : it.fmt === 'spell' ? 3 : 2); }
    else {
      R.res.wrong++; missAdd(x.w); S.cards[x.w] = sched(S.cards[x.w], 0); R.wrongs.push(x.w);
      if (!it.retry) R.items.splice(Math.min(R.items.length, R.pos + 4), 0, { k: 'q', w: x.w, fmt: fmtFor(x, true), retry: true });
      if (siblings(x.w).some(y => y.w === picked)) { it.sib = true; const gid = wordGroup.get(x.w); S.gcards[gid] = sched(S.gcards[gid], 0); }
    }
    R.typed = typed || '';
  }
  logDay(); save(); R.ans = picked; render();
}
function nextItem() { const R = V.run; R.pos++; R.ans = null; R.flipped = false; R.hint = 0; R.typed = ''; render(); window.scrollTo(0, 0); }

// ---------- listening ----------
function playLines(L, from = 0, only = false) {
  const lines = L.listen.lines; const speakers = [...new Set(lines.map(l => l[0]))];
  const sel = only ? [lines[from]] : lines.slice(from);
  speakSeq(sel.map(l => ({ t: l[1], v: speakers.indexOf(l[0]) % 2, gap: 450 })), () => { const b = $('#playAll'); if (b) b.innerHTML = PLAY + ' 再聽一次'; });
}
const glossary = gl => gl && gl.length ? `<div class="gloss"><b>補充</b>${gl.map(g => `<span><i>${esc(g[0])}</i> ${esc(g[1])}</span>`).join('')}</div>` : '';
function vListen() {
  const L = lessonOf(), P = V.lp, Ls = L.listen;
  const head = partHead('listen');
  if (P.stage === 'listen') {
    return head + `<div class="q"><span class="tag">${esc(Ls.type)}</span><div class="pair" style="margin-top:8px">${esc(Ls.title)}</div>
      <p class="muted">先不看文字，專心聽。聽不懂可以再聽或放慢。</p>
      <div class="c" style="margin:22px 0"><button class="playbig" id="playAll" data-act="lplay">${PLAY} ${P.plays ? '再聽一次' : '播放'}</button></div>
      <div class="seg c">${[0.75, 0.9, 1].map(r => `<button class="${S.set.rate === r ? 'on' : ''}" data-act="rate" data-arg="${r}">${r === 1 ? '正常速度' : r === 0.9 ? '稍慢' : '慢'}</button>`).join('')}</div></div>
      <button class="btn full" style="margin-top:14px" data-act="lstage" data-arg="quiz" ${P.plays ? '' : 'disabled'}>聽完了，回答問題</button>`;
  }
  if (P.stage === 'quiz') {
    const q = Ls.q[P.qi], answered = P.picked !== null;
    return head + `<div class="prog"><div class="bar"><i style="width:${P.qi / Ls.q.length * 100}%"></i></div><span>第 ${P.qi + 1} / ${Ls.q.length} 題</span></div>
      <div class="q"><p class="qs">${esc(q[0])}</p><div class="opts">${q[1].map((o, i) => `<button class="opt en ${answered ? (i === q[2] ? 'right' : i === P.picked ? 'wrong' : '') : ''}" data-act="lpick" data-arg="${i}" ${answered ? 'disabled' : ''}>${esc(o)}</button>`).join('')}</div>
      ${answered ? '' : `<button class="link" style="margin-top:10px;min-height:44px" data-act="lplay">再聽一次</button>`}</div>
      ${answered ? `<button class="btn full" style="margin-top:14px" data-act="lnextq">${P.qi + 1 < Ls.q.length ? '下一題' : '看原文'}</button>` : ''}`;
  }
  partDone('listen');
  P.shown = P.shown || {};
  return head + `<div class="q"><p class="muted" style="margin-top:0">答對 ${P.right} / ${Ls.q.length}。現在逐句精聽：先只聽、試著聽出每個字，再點「看這句」對答案。粗體是今天的字，點任何字看意思。</p>
    <div class="row2" style="margin-bottom:6px"><button class="chip ${P.blind ? 'on' : ''}" data-act="lblind">${P.blind ? '已遮住原文' : '遮住原文'}</button><button class="chip" data-act="lplayall">從頭播放</button></div>
    <div class="lines">${Ls.lines.map((l, i) => `<div class="line"><button class="say sm" data-act="lline" data-arg="${i}" aria-label="重聽這句">${SAY}</button><div><span class="spk">${esc(l[0])}</span>${P.blind && !P.shown[i] ? `<button class="blur" data-act="lshow" data-arg="${i}">看這句</button>` : `<p>${tapText(l[1], L.words)}</p>`}</div></div>`).join('')}</div>
    ${glossary(Ls.gl)}</div>
    <div style="margin-top:14px">${afterPart()}</div>`;
}

// ---------- speaking ----------
function vSpeak() {
  const L = lessonOf(), P = V.sp, lines = L.listen.lines.slice(0, 6);
  const head = partHead('speak');
  if (P.i < lines.length) {
    const s = lines[P.i][1], r = P.res[P.i];
    return head + `<div class="prog"><div class="bar"><i style="width:${P.i / (lines.length + 1) * 100}%"></i></div><span>跟讀 ${P.i + 1} / ${lines.length}</span></div>
      <div class="q"><div class="qh">先聽，再跟著唸一次</div><p class="qs">${r && r.html ? r.html : esc(s)}</p>
      <div class="row2 c" style="gap:14px;margin:16px 0 6px">${sayBtn(s, 'lg')}<button class="say lg slow" data-act="sayslow" data-arg="${esc(s)}" aria-label="慢速播放">慢</button>
      ${P.self ? '' : `<button class="mic ${P.rec ? 'rec' : ''}" data-act="mic" data-arg="${P.i}" aria-label="開始唸">${MIC}</button>`}</div>
      <p class="muted c">${P.self ? '聽完大聲跟著唸，唸順了再往下。' : P.rec ? '正在聽你說…' : '按麥克風開始唸，唸完會顯示我聽到的內容。'}</p>
      ${r ? `<div class="fb ${r.pct >= 80 ? 'ok' : 'no'}"><b>${r.pct}% 的字有唸到</b>${r.pct < 80 ? '，紅色的字再練一次' : ''}<br>我聽到：${esc(r.heard || '（沒聽到）')}</div>` : ''}</div>
      <div class="row2 eq" style="margin-top:14px">${P.self ? `<button class="btn ghost" data-act="say" data-arg="${esc(s)}">再聽一次</button><button class="btn" data-act="snext">唸順了，下一句</button>` : `<button class="btn ${r ? '' : 'ghost'}" data-act="snext">${r ? '下一句' : '跳過這句'}</button>`}</div>`;
  }
  const sw = L.words.map(x => byW.get(x)).filter(Boolean).slice(0, 2); P.wi = P.wi || 0; const w = sw[P.wi]; const f = P.free;
  return head + `<div class="prog"><div class="bar"><i style="width:${(lines.length + P.wi) / (lines.length + 2) * 100}%"></i></div><span>造句 ${P.wi + 1} / ${sw.length}</span></div><div class="q"><div class="qh">用今天的字說一句話</div><div class="hw c" style="font-size:34px">${esc(w.w)}</div><p class="zh c" style="font-size:18px">${esc(w.zh)}</p>
    <p class="muted c">想一句跟你的工作或生活有關的話，大聲說出來。</p>
    ${P.self ? '' : `<div class="c" style="margin:10px 0"><button class="mic ${P.rec ? 'rec' : ''}" data-act="mic" data-arg="free" aria-label="開始說">${MIC}</button></div>`}
    ${f ? `<div class="fb ${f.has ? 'ok' : 'no'}">我聽到：${esc(f.heard || '（沒聽到）')}<br><b>${f.has ? '有用到 ' + esc(w.w) + '，很好' : '還沒聽到 ' + esc(w.w) + '，再試一次'}</b></div>` : ''}
    <details class="model"><summary>參考說法</summary><p class="ex">${hl(w.ex || '', w.w)}</p>${w.ex ? sayBtn(w.ex) : ''}</details></div>
    <div style="margin-top:14px">${P.done ? afterPart() : P.wi + 1 < sw.length ? `<button class="btn full" data-act="snextw">下一個字</button>` : `<button class="btn full" data-act="sdone">完成口說</button>`}</div>`;
}
function doMic(arg) {
  const P = V.sp, L = lessonOf(); P.rec = true; stopSpeak(); render();
  hearOnce((t, err) => {
    P.rec = false;
    if (err === 'off' || srOff) { P.self = true; toast('這裡不能用麥克風，改成自己跟讀檢查'); render(); return; }
    if (arg === 'free') { const w = L.words.map(x => byW.get(x)).filter(Boolean)[P.wi || 0]; P.free = { heard: t || '', has: !!t && wordRe(w.w).test(t) }; }
    else { const s = L.listen.lines[+arg][1]; const sc = scoreSpeech(s, t || ''); P.res[+arg] = { heard: t || '', pct: sc.pct, html: sc.html }; }
    render();
  });
}

// ---------- reading ----------
function vRead() {
  const L = lessonOf(), P = V.rp, R = L.read; const head = partHead('read');
  const q = R.q[P.qi], answered = P.picked !== null;
  return head + `<div class="q"><span class="tag">${esc(R.type)}</span><div class="pair" style="margin-top:8px">${esc(R.title)}</div>
    <div class="reading">${tapText(R.text, L.words)}</div>
    <div class="row2" style="margin-top:10px;align-items:center"><button class="btn ghost" data-act="say" data-arg="${esc(R.text.replace(/\n+/g, ' '))}">朗讀全文</button><span class="muted">點任何字看意思</span></div>
    ${glossary(R.gl)}</div>
    ${P.done ? `<div class="fb ok" style="margin-top:14px">閱讀完成，答對 ${P.right} / ${R.q.length}</div><div style="margin-top:14px">${afterPart()}</div>` :
    `<div class="q" style="margin-top:12px"><div class="qh">第 ${P.qi + 1} / ${R.q.length} 題</div><p class="qs" style="font-size:18px">${esc(q[0])}</p>
    <div class="opts">${q[1].map((o, i) => `<button class="opt en ${answered ? (i === q[2] ? 'right' : i === P.picked ? 'wrong' : '') : ''}" data-act="rpick" data-arg="${i}" ${answered ? 'disabled' : ''}>${esc(o)}</button>`).join('')}</div></div>
    ${answered ? `<button class="btn full" style="margin-top:14px" data-act="rnext">${P.qi + 1 < R.q.length ? '下一題' : '完成閱讀'}</button>` : ''}`}`;
}
function wordSheet(tok) {
  const L = lessonOf(); const x = lookup(tok);
  const gl = L ? [...(L.listen.gl || []), ...(L.read.gl || [])].find(g => g[0].toLowerCase() === tok.toLowerCase()) : null;
  let body;
  if (x) {
    const st = status(x.w);
    body = `<div style="display:flex;align-items:center;gap:10px"><div class="hw" style="font-size:32px;flex:1">${esc(x.w)}</div>${sayBtn(x.w)}</div>
      ${kkHtml(x.w)}<div class="pos">${esc(x.p || '')}</div><p class="zh" style="margin:6px 0">${esc(x.zh)}</p>${x.ex ? `<p class="ex">${hl(x.ex, x.w)}</p><p class="exzh">${esc(x.exZh || '')}</p>` : ''}
      ${notesHtml(x.w)}
      ${st === 'new' ? `<button class="btn full" style="margin-top:12px" data-act="addreview" data-arg="${esc(x.w)}">加入今天的複習</button>` : `<p class="muted">${st === 'master' ? '你已經熟練這個字' : '這個字在你的複習清單裡'}</p>`}`;
  } else {
    body = `<div style="display:flex;align-items:center;gap:10px"><div class="hw" style="font-size:32px;flex:1">${esc(tok)}</div>${sayBtn(tok)}</div>
      ${gl ? `<p class="zh" style="margin:8px 0">${esc(gl[1])}</p>` : '<p class="muted">這個字不在字庫裡，想學的話可以加進來。</p>'}
      <button class="btn ghost full" style="margin-top:12px" data-act="addword" data-arg="${esc(tok)}|${esc(gl ? gl[1] : '')}">加到我的單字</button>`;
  }
  $('#layer').innerHTML = `<div class="modal" data-act="close"><div class="sheet">${body}<button class="btn full" style="margin-top:10px" data-act="close">關閉</button></div></div>`;
  speak(x ? x.w : tok);
}

// ---------- writing ----------
function vWrite() {
  const L = lessonOf(), P = V.wp, W = L.write; const head = partHead('write');
  const used = W.use.map(w => [w, wordRe(w).test(P.text)]);
  return head + `<div class="q"><div class="qh">寫作任務</div><p style="font-size:17px;margin:6px 0 10px">${esc(W.prompt)}</p>
    <div class="chips wrap" id="usechips">${used.map(([w, ok]) => `<span class="chip ${ok ? 'on' : ''}">${ok ? '✓ ' : ''}${esc(w)}</span>`).join('')}</div>
    <textarea id="wtext" class="write" placeholder="用英文寫兩句…" ${P.sent ? 'readonly' : ''}>${esc(P.text)}</textarea>
    ${P.sent ? `<div class="fb ok"><b>參考寫法</b><br><span class="ex">${esc(W.model)}</span> ${sayBtn(W.model, 'sm')}</div>
      <div class="check"><b>自己對照檢查</b><label><input type="checkbox"> 兩個指定的字都用到了</label><label><input type="checkbox"> 動詞時態、單複數正確</label><label><input type="checkbox"> 唸出來順，像真的會寄出的句子</label></div>
      ${P.ai ? `<div class="fb">${esc(P.ai)}</div>` : ''}` : ''}
  </div>
  ${P.sent ? `<div style="margin-top:14px">${afterPart()}</div>` : `<button class="btn full" style="margin-top:14px" data-act="wsend">寫好了，看參考寫法</button>`}`;
}

// ---------- practice hub ----------
function vPractice() {
  const L = curLesson(); const nm = Object.keys(S.miss).length;
  const tile = (arg, t, d) => `<button class="tile" data-act="go" data-arg="${arg}"><b>${t}</b><span>${d}</span></button>`;
  return `<div class="sec"><h3>練習</h3><span class="muted">想多練的時候用</span></div>
  <div class="tiles">
    ${tile('cards', '翻字卡', '左右滑換字，看音標和例句')}
    ${tile('miss', '錯題本', nm ? `${nm} 個字要加強` : '目前沒有錯題')}
    ${tile('play', '通勤播放', '自動念單字、意思和例句')}
    ${tile('drill', '單字測驗', '五種題型，每次 10 題')}
    ${tile('lessons', '課程回顧', `已到第 ${L.id} 課，可重聽重讀`)}
    ${tile('place', '篩掉已會的字', '點掉認得的，只學不會的')}
  </div>`;
}
const sub = (t, d) => `<div class="phead"><button class="back-btn" data-act="go" data-arg="practice" aria-label="返回">←</button><div><b>${t}</b>${d ? `<span>${d}</span>` : ''}</div></div>`;
function vMiss() {
  const list = Object.entries(S.miss).sort((a, b) => b[1].n - a[1].n).map(([w, m]) => [byW.get(w), m]).filter(a => a[0]);
  return sub('錯題本', '在其他時間連續答對兩次就會移出') + (list.length ? `<button class="btn acc full" data-act="missrun">練習錯題（${Math.min(15, list.length)} 題）</button>
  <div class="list" style="margin-top:12px">${list.map(([x, m]) => `<div class="wrow"><div class="h"><b>${esc(x.w)}</b><span class="zhs">${esc(x.zh)}</span><span class="muted">錯 ${m.n} 次</span></div></div>`).join('')}</div>` : '<p class="note">目前沒有錯題。答錯的字會自動放進來。</p>');
}
function vDrill() {
  const MODES = { mean: ['英翻中', '看英文選意思'], word: ['中翻英', '看中文選單字'], listen: ['聽音選意', '只聽發音'], spell: ['拼字', '看中文拼出來'], conf: ['易混淆', '句子裡用哪個字'] };
  const RANGES = { all: '全部', learned: '學過的', d: '生活', t: '職場', a: '進階', m: '我的', star: '收藏' };
  return sub('單字測驗', '答錯的字會放進錯題本') + `<div class="modes">${Object.entries(MODES).map(([k, [a, b]]) => `<button class="mode ${V.qmode === k ? 'on' : ''}" data-act="qmode" data-arg="${k}"><b>${a}</b><span>${b}</span></button>`).join('')}</div>
  ${V.qmode === 'conf' ? '' : `<div class="sec"><h3>範圍</h3></div><div class="chips">${Object.entries(RANGES).map(([k, v]) => `<button class="chip ${V.qrange === k ? 'on' : ''}" data-act="qrange" data-arg="${k}">${v}</button>`).join('')}</div>`}
  <button class="btn full" style="margin-top:16px" data-act="qstart">開始 10 題（答錯的會再出一次）</button>`;
}
function startDrill() {
  const m = V.qmode;
  if (m === 'conf') {
    const items = [], pool = [];
    GROUPS.forEach(g => { const a = gAcc(g.id); const wt = a === null ? 2 : a < .5 ? 4 : a < .8 ? 2 : 1; g.q.forEach(q => { for (let k = 0; k < wt; k++) pool.push({ k: 'conf', g: g.id, q }); }); });
    const seen = new Set(); for (const it of shuffle(pool)) { if (seen.has(it.q[0])) continue; seen.add(it.q[0]); items.push(it); if (items.length >= 10) break; }
    return startRun('drill', items);
  }
  const r = V.qrange;
  let p = r === 'learned' ? WORDS.filter(x => S.cards[x.w]) : r === 'star' ? WORDS.filter(x => S.stars[x.w]) : r === 'all' ? WORDS : WORDS.filter(x => x.lv === r);
  if (m === 'spell') p = p.filter(x => /^[a-z-]+$/i.test(x.w));
  if (p.length < 4) { toast('這個範圍的字還不夠，改用全部字庫'); p = WORDS; }
  startRun('drill', shuffle(p).slice(0, 10).map(x => ({ k: 'q', w: x.w, fmt: m })));
}
function vLessons() {
  const upto = S.lesson.idx;
  return sub('課程回顧', '重聽、重讀之前的課') + `<div class="glist">${LESSONS.slice(0, upto + 1).map(l => `<div class="gitem col"><div class="pair" style="font-size:18px">第 ${l.id} 課・${esc(l.title)}</div><div class="muted">${l.words.map(esc).join(', ')}</div>
    <div class="row2" style="margin-top:8px">${[['listen', '聽'], ['speak', '說'], ['read', '讀']].map(([k, n]) => `<button class="chip" data-act="relesson" data-arg="${k}|${l.id}">${n}</button>`).join('')}</div></div>`).join('')}</div>
  <p class="note">每天開新的一課，目前共 ${LESSONS.length} 課，之後會繼續增加。</p>`;
}
function vJournal() {
  return sub('我的寫作', '你寫過的句子') + (S.journal.length ? `<div class="glist">${S.journal.slice().reverse().map(j => { const l = LESSONS.find(x => x.id === j.lid); return `<div class="gitem col"><div class="muted">${j.date}・${l ? esc(l.title) : ''}</div><p class="ex" style="margin:6px 0 0">${esc(j.text)}</p></div>`; }).join('')}</div>` : '<p class="note">還沒有寫作紀錄。每天「寫作」完成後會存在這裡。</p>');
}

// ---------- commute playback ----------
function playList() {
  const L = curLesson(); const lw = L.words.map(w => byW.get(w)).filter(Boolean);
  const learned = WORDS.filter(x => S.cards[x.w] && !S.cards[x.w].k).sort((a, b) => S.cards[a.w].d.localeCompare(S.cards[b.w].d));
  const seen = new Set(); return [...lw, ...learned].filter(x => !seen.has(x.w) && seen.add(x.w)).slice(0, 40);
}
function playStep() {
  const P = V.play; if (!P || !P.on) return;
  if (P.i >= P.list.length) { P.on = false; P.i = P.list.length - 1; render(); return; }
  const x = P.list[P.i]; render();
  const parts = [{ t: x.w, gap: 700 }, { t: x.w, rate: 0.75, gap: 700 }];
  if (S.set.zhAudio && zhV) parts.push({ t: x.zh.replace(/；/g, '，'), lang: 'zh-TW', rate: 1, gap: 600 });
  if (x.ex) parts.push({ t: x.ex, gap: 1200 });
  speakSeq(parts, () => { if (V.play && V.play.on) { V.play.i++; playStep(); } });
}
function vPlay() {
  if (!V.play) V.play = { list: playList(), i: 0, on: false };
  const P = V.play, x = P.list[Math.min(P.i, P.list.length - 1)];
  if (!x) return sub('通勤播放') + '<p class="note">先學幾個字，這裡就會有內容。</p>';
  return sub('通勤播放', `今天的字和最近學的字，共 ${P.list.length} 個`) + `<div class="fc" style="min-height:38vh"><div class="front"><div class="muted">${Math.min(P.i + 1, P.list.length)} / ${P.list.length}</div><div class="hw">${esc(x.w)}</div>${kkHtml(x.w)}<p class="zh">${esc(x.zh)}</p><p class="ex">${hl(x.ex || '', x.w)}</p></div></div>
  <div class="row2 c" style="gap:16px;margin-top:16px;align-items:center"><button class="say lg" data-act="pprev" aria-label="上一個">‹</button><button class="playbig round" data-act="ptoggle" aria-label="${P.on ? '暫停' : '播放'}">${P.on ? PAUSE : PLAY}</button><button class="say lg" data-act="pnext" aria-label="下一個">›</button></div>
  <p class="note">每個字念兩次英文${S.set.zhAudio ? '、中文意思' : ''}和例句。iPhone 鎖定螢幕後可能會停止播放。</p>`;
}

// ---------- placement ----------
function placeBatch() { const pool = newOrder().filter(x => !S.cards[x.w] && x.lv !== 'm'); return shuffle(pool.slice(0, 150)).slice(0, 30).map(x => x.w); }
function vPlace() {
  if (!V.place) V.place = { batch: placeBatch(), sel: {}, total: 0 };
  const P = V.place, n = Object.keys(P.sel).length;
  return `<div class="phead"><button class="back-btn" data-act="go" data-arg="home" aria-label="返回">←</button><div><b>篩掉已會的字</b><span>這次已篩掉 ${P.total} 字</span></div></div>
  <p class="muted">點選你<b>看到就知道意思、也會用</b>的字。不確定的就別點，交給 App 教你。點錯沒關係，30 天後會再考你確認。</p>
  ${P.batch.length ? `<div class="pchips">${P.batch.map(w => `<button class="pchip ${P.sel[w] ? 'on' : ''}" data-act="ptap" data-arg="${esc(w)}">${esc(w)}</button>`).join('')}</div>
  <button class="btn full" style="margin-top:16px" data-act="psubmit">${n ? `這 ${n} 個我會，看下一批` : '這批都不熟，看下一批'}</button>
  <button class="btn ghost full" style="margin-top:8px" data-act="pdone">先到這裡</button>` : '<p class="note">字庫裡的字都篩過了。</p>'}`;
}

// ---------- groups ----------
const GCATS = ['全部', ...new Set(GROUPS.map(g => g.c))];
function gDot(id) { const a = gAcc(id); return a === null ? '' : a >= .8 ? 'good' : a >= .5 ? 'mid' : 'bad'; }
function vGroups() {
  const list = GROUPS.filter(g => V.gcat === '全部' || g.c === V.gcat);
  return `<div class="sec"><h3>易混淆字組</h3><span class="muted">${GROUPS.length} 組</span></div>
  <button class="btn acc full" data-act="confrun">隨機練習 10 題</button>
  <div class="chips" style="margin-top:12px">${GCATS.map(c => `<button class="chip ${V.gcat === c ? 'on' : ''}" data-act="gcat" data-arg="${esc(c)}">${esc(c)}</button>`).join('')}</div>
  <div class="glist">${list.map(g => `<button class="gitem" data-act="group" data-arg="${g.id}"><div><div class="pair">${esc(g.t)}</div><div class="muted">${g.w.map(x => esc(x[2].split('；')[0])).join(' / ')}</div></div><span class="dot ${gDot(g.id)}"></span></button>`).join('')}</div>
  <p class="note">圓點是你在這組的答對率：綠色 80% 以上，黃色一半以上，紅色要加強。</p>`;
}
function vGroup() {
  const g = byG.get(V.gid); if (!g) return vGroups(); const st = S.groups[g.id];
  return `<button class="back-btn" data-act="go" data-arg="groups">← 全部字組</button>
  <div class="pair" style="font-size:30px">${esc(g.t)}</div><span class="tag">${esc(g.c)}</span>
  <div class="cmp">${g.w.map((x, i) => `<div class="cmpc"><div class="row"><div class="hw">${gword(g, i)}</div>${sayBtn(x[0])}</div>${kkHtml(x[0])}<div class="pos">${esc(x[1])}</div><div class="zh" style="font-size:18px;margin:2px 0">${esc(x[2])}</div><p class="ex" style="font-size:16px">${hl(x[3], x[0])}</p></div>`).join('')}</div>
  <div class="tip"><b>怎麼分：</b>${esc(g.tip)}</div>
  ${g.q.length ? `<button class="btn full" style="margin-top:14px" data-act="gquiz" data-arg="${g.id}">練習這組（${g.q.length} 題）</button>` : ''}
  <p class="note">${st ? `累計答對 ${st.ok} 題、答錯 ${st.bad} 題` : '還沒練習過這組'}</p>`;
}

// ---------- word bank ----------
const BF = { all: '全部', d: '生活', t: '職場', a: '進階', m: '我的', star: '收藏', new: '未學', learn: '學習中', master: '熟練' };
function bankRows() {
  const q = V.bq.trim().toLowerCase();
  return WORDS.filter(x => {
    if (V.bt && x.topic !== V.bt) return false;
    const f = V.bf;
    if (LV[f]) { if (x.lv !== f) return false; }
    else if (f === 'star') { if (!S.stars[x.w]) return false; }
    else if (f !== 'all' && status(x.w) !== f) return false;
    return !q || x.w.toLowerCase().includes(q) || x.zh.includes(q);
  });
}
function vBank() {
  return `<div class="row2" style="margin-top:14px"><input class="search" id="bq" type="search" placeholder="搜尋英文或中文" value="${esc(V.bq)}" aria-label="搜尋單字" style="margin:0;flex:1"><button class="btn" data-act="addword" data-arg="|">＋ 新增</button></div>
  <div class="chips" style="margin-top:8px">${Object.entries(BF).map(([k, v]) => `<button class="chip ${V.bf === k ? 'on' : ''}" data-act="bf" data-arg="${k}">${v}</button>`).join('')}</div>
  <div class="row2" style="align-items:center"><select class="sel" id="bt" aria-label="主題"><option value="">所有主題</option>${TOPICS().map(t => `<option ${V.bt === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select><button class="btn ghost" style="min-height:40px" data-act="bankdeck">用字卡看這些字</button></div>
  <div id="blist"></div>`;
}
function drawList() {
  const rows = bankRows(), box = $('#blist'); if (!box) return;
  const q = V.bq.trim().toLowerCase();
  const gs = q ? GROUPS.filter(g => g.w.some(x => x[0].toLowerCase().includes(q) || x[2].includes(q))) : [];
  const dot = w => { const s = status(w); return `<span class="dot ${s === 'master' ? 'good' : s === 'learn' ? 'mid' : ''}"></span>`; };
  box.innerHTML = (gs.length ? `<div class="count">易混淆字組</div><div class="glist" style="margin-bottom:12px">${gs.map(g => `<button class="gitem" data-act="group" data-arg="${g.id}"><div><div class="pair">${esc(g.t)}</div></div></button>`).join('')}</div>` : '')
    + `<div class="count">${rows.length} 個單字</div>` + (rows.length ? `<div class="list">${rows.map(x => `<div class="wrow">
    <div class="h"><button class="hbtn" data-act="wopen" data-arg="${esc(x.w)}">${dot(x.w)}<b>${esc(x.w)}</b><span class="zhs">${esc(x.zh)}</span></button>
    <button class="star ${S.stars[x.w] ? 'on' : ''}" data-act="star" data-arg="${esc(x.w)}" aria-label="收藏">${S.stars[x.w] ? STAR : STAR0}</button></div>
    ${V.open === x.w ? `<div class="d"><div style="display:flex;align-items:center;gap:10px;margin-bottom:6px;flex-wrap:wrap">${sayBtn(x.w)}${KK[x.w] ? `<span class="kk">[${esc(KK[x.w])}]</span>` : ''}<span class="pos">${esc(x.p || '')}</span><span class="tag ${x.lv}">${LV[x.lv]}・${esc(x.topic)}</span></div>
      ${x.ex ? `<p class="ex">${hl(x.ex, x.w)}</p><p class="exzh">${esc(x.exZh || '')}</p>` : ''}
      ${S.cards[x.w] ? `<p class="muted" style="margin:6px 0 0">下次複習：${S.cards[x.w].d}</p>` : `<button class="link" style="min-height:44px" data-act="addreview" data-arg="${esc(x.w)}">加入今天的複習</button>`}
      ${notesHtml(x.w)}
      ${x.lv === 'm' ? `<button class="link danger" style="min-height:44px" data-act="delword" data-arg="${esc(x.w)}">刪除這個字</button>` : ''}</div>` : ''}
  </div>`).join('')}</div>` : '<p class="note">找不到符合的單字。</p>');
}
function addWordSheet(w, zh) {
  $('#layer').innerHTML = `<div class="modal" data-act="close"><div class="sheet"><h3>新增我的單字</h3>
    <p class="muted" style="margin-top:0">生活或工作中遇到的字，加進來就會優先排進新字。</p>
    <form data-form="addword">
    <div class="field"><label for="aw">英文 *</label><input class="search" id="aw" value="${esc(w || '')}" autocapitalize="off" autocomplete="off"></div>
    <div class="field"><label for="az">中文意思 *</label><input class="search" id="az" value="${esc(zh || '')}"></div>
    <div class="field"><label for="ap">詞性</label><select class="sel" id="ap"><option>n.</option><option>v.</option><option>adj.</option><option>adv.</option><option>phr.</option><option>prep.</option></select></div>
    <div class="field"><label for="ae">例句（選填）</label><input class="search" id="ae" autocomplete="off"></div>
    <div class="field"><label for="ax">例句翻譯（選填）</label><input class="search" id="ax" autocomplete="off"></div>
    <button class="btn full" type="submit">加入</button></form>
    <button class="btn ghost full" style="margin-top:8px" data-act="close">取消</button></div></div>`;
}
addEventListener('claude:export', e => { try { e.detail.setRows('#blist', WORDS.map(x => ({ 單字: x.w, 詞性: x.p || '', 中文: x.zh, 例句: x.ex || '', 例句翻譯: x.exZh || '', 類別: LV[x.lv], 主題: x.topic }))); } catch (err) {} });

// ---------- settings ----------
function settings() {
  const s = S.set;
  const seg = (k, opts) => `<div class="seg">${opts.map(([v, l]) => `<button class="${String(s[k]) === String(v) ? 'on' : ''}" data-act="set" data-arg="${k}|${v}">${l}</button>`).join('')}</div>`;
  $('#layer').innerHTML = `<div class="modal" data-act="close"><div class="sheet" role="dialog" aria-label="設定"><h3>設定</h3>
    <div class="field"><label>每天新字數</label>${seg('newPerDay', [[5, '5'], [10, '10'], [15, '15'], [20, '20'], [30, '30']])}</div>
    <div class="field"><label>單字段落長度</label>${seg('len', [[10, '短・約 4 分'], [20, '標準・約 8 分'], [30, '長・約 12 分']])}</div>
    <div class="field"><label>英文語速</label>${seg('rate', [[0.75, '慢'], [0.9, '稍慢'], [1, '正常']])}</div>
    <div class="field"><label>新字出現時自動發音</label>${seg('autoSpeak', [[true, '開'], [false, '關']])}</div>
    <div class="field"><label>通勤播放時念中文意思</label>${seg('zhAudio', [[true, '開'], [false, '關']])}</div>
    <div class="field"><label>備份進度</label><p class="muted" style="margin:0 0 8px">進度只存在這支手機。換手機，或從預覽版換到正式版前，先複製備份碼，再到新的地方貼上還原。</p>
      <button class="btn ghost" data-act="copy">複製備份碼</button>
      <textarea id="imp" placeholder="把備份碼貼在這裡" style="margin-top:10px"></textarea>
      <button class="btn ghost" style="margin-top:8px" data-act="import">還原備份</button></div>
    <div class="field"><label>離線使用</label><p class="muted" style="margin:0">${'serviceWorker' in navigator && navigator.serviceWorker.controller ? '已就緒，沒有網路也能開啟。' : '第一次開啟後，關掉再打開一次就能離線使用。'}</p></div>
    <div class="field"><label>重設</label><button class="btn ghost" data-act="reset">清除所有學習進度</button></div>
    <button class="btn full" data-act="close">完成</button></div></div>`;
}

// ---------- events ----------
const act = {
  go: (a, el) => { if (a === 'cards' && el && el.classList.contains('tile')) V.deck = null; if (a === 'play') V.play = null; if (a === 'place') V.place = null; go(a); },
  part: a => openPart(a),
  relesson: a => { const [k, id] = a.split('|'); openPart(k, +id); },
  skip: a => { S.lesson.parts[a] = true; save(); const n = nextPart(); n ? openPart(n[0]) : go('home'); },
  settings: () => settings(),
  close: (a, el, e) => { if (el.classList.contains('modal') && e.target !== el) return; closeLayer(); render(); },
  say: a => speak(a),
  sayslow: a => speak(a, 0.65),
  flip: () => { V.run.flipped = true; render(); },
  dflip: () => { const d = curDeck(); if (!d) return; d.flipped = !d.flipped; render(); },
  dmove: a => dmove(+a),
  dsrc: a => { V.deck = { src: a, words: deckWords(a), i: 0, flipped: false }; render(); },
  dstar: () => { const d = V.deck, w = d.words[d.i]; if (S.stars[w]) delete S.stars[w]; else S.stars[w] = 1; save(); render(); },
  bankdeck: () => { const ws = bankRows().map(x => x.w).slice(0, 300); if (!ws.length) return toast('沒有符合的字'); V.deck = { src: 'bank', words: ws, i: 0, flipped: false }; go('cards'); },
  iknow: () => {
    const d = curDeck(); if (!d || V.view !== 'run') return; const w = d.words[d.i];
    if (d.known[w]) { delete d.known[w]; render(); return; }
    d.known[w] = 1;
    const nonKnown = d.words.filter(x => !d.known[x]).length;
    if (nonKnown < newLeft()) { const inRun = new Set(V.run.items.flatMap(x => x.words || [x.w])); const more = newOrder().find(x => !S.cards[x.w] && !inRun.has(x.w)); if (more) { d.words.push(more.w); V.run.items.push({ k: 'q', w: more.w, fmt: fmtFor(more, true), check: true }); toast('已補上一個新字'); } }
    render();
  },
  deckdone: () => {
    const R = V.run, d = curDeck(); if (!d) return;
    d.words.forEach(w => {
      if (d.known[w]) { if (!S.cards[w]) markKnown(w); R.res.knownN++; const ci = R.items.findIndex(x => x.k === 'q' && x.w === w && x.check); if (ci > -1) R.items.splice(ci, 1); }
      else if (!S.cards[w]) { S.newDays[today()] = (S.newDays[today()] || 0) + 1; S.cards[w] = { r: 0, e: 2.5, i: 0, l: 0, d: today() }; R.res.newN++; }
    });
    logDay(); save(); nextItem();
  },
  pick: a => answer(a),
  next: () => nextItem(),
  hint: () => { const R = V.run; const w = R.items[R.pos].w; R.hint = Math.min(w.length, R.hint + 1); const v = ($('#spell') || {}).value || ''; render(); const i = $('#spell'); if (i) i.value = v; },
  giveup: () => answer('', ''),
  group: a => { closeLayer(); V.gid = a; V.view = 'group'; render(); window.scrollTo(0, 0); },
  gcat: a => { V.gcat = a; render(); },
  gquiz: a => startRun('drill', shuffle(byG.get(a).q).map(q => ({ k: 'conf', g: a, q }))),
  confrun: () => { V.qmode = 'conf'; startDrill(); },
  qmode: a => { V.qmode = a; render(); },
  qrange: a => { V.qrange = a; render(); },
  qstart: () => startDrill(),
  missrun: () => { const ws = shuffle(Object.keys(S.miss)).slice(0, 15).map(w => byW.get(w)).filter(Boolean); startRun('miss', ws.map(x => ({ k: 'q', w: x.w, fmt: fmtFor(x, true), retry: true }))); },
  lplay: () => { V.lp.plays++; const b = $('#playAll'); if (b) b.innerHTML = PAUSE + ' 播放中'; const n = $('[data-act=lstage]'); if (n) n.disabled = false; playLines(lessonOf()); },
  rate: a => { S.set.rate = +a; save(); render(); },
  lstage: a => { stopSpeak(); V.lp.stage = a; render(); },
  lpick: a => { const P = V.lp, q = lessonOf().listen.q[P.qi]; if (P.picked !== null) return; P.picked = +a; if (+a === q[2]) P.right++; render(); },
  lnextq: () => { const P = V.lp; if (P.qi + 1 < lessonOf().listen.q.length) { P.qi++; P.picked = null; } else P.stage = 'text'; logDay(); save(); render(); window.scrollTo(0, 0); },
  lline: a => playLines(lessonOf(), +a, true),
  lblind: () => { V.lp.blind = !V.lp.blind; V.lp.shown = {}; render(); },
  lshow: a => { V.lp.shown[a] = 1; render(); },
  lplayall: () => playLines(lessonOf()),
  mic: a => doMic(a),
  snext: () => { V.sp.i++; render(); window.scrollTo(0, 0); },
  snextw: () => { V.sp.wi++; V.sp.free = null; render(); window.scrollTo(0, 0); },
  sdone: () => { V.sp.done = true; partDone('speak'); render(); },
  tapw: a => wordSheet(a),
  rpick: a => { const P = V.rp, q = lessonOf().read.q[P.qi]; if (P.picked !== null) return; P.picked = +a; if (+a === q[2]) P.right++; render(); },
  rnext: () => { const P = V.rp; if (P.qi + 1 < lessonOf().read.q.length) { P.qi++; P.picked = null; } else { P.done = true; partDone('read'); } render(); },
  wsend: async () => {
    const P = V.wp, L = lessonOf(); P.text = ($('#wtext') || {}).value || P.text;
    if (!P.text.trim()) return toast('先寫一點再送出');
    P.sent = true; S.journal.push({ date: today(), lid: L.id, text: P.text.trim() }); delete S.drafts[L.id]; partDone('write'); save(); render();
    if (AI.enabled) { try { const fb = await AI.feedback(L.write, P.text); if (fb && V.wp === P) { P.ai = fb; render(); } } catch (e) {} }
  },
  addreview: a => { if (!S.cards[a]) { S.cards[a] = { r: 0, e: 2.5, i: 0, l: 0, d: today() }; save(); toast('已加入今天的複習'); } closeLayer(); if (V.view === 'bank') drawList(); },
  addword: a => { const [w, zh] = a.split('|'); addWordSheet(w, zh); },
  delword: (a, el) => { if (!el.dataset.sure) { el.dataset.sure = 1; el.textContent = '再按一次確定刪除'; return; } S.custom = S.custom.filter(c => c.w !== a); delete S.cards[a]; delete S.stars[a]; delete S.miss[a]; save(); rebuild(); drawList(); },
  bf: a => { V.bf = a; render(); },
  sword: a => wordSheet(a),
  wopen: a => { V.open = V.open === a ? null : a; drawList(); },
  star: a => { if (S.stars[a]) delete S.stars[a]; else S.stars[a] = 1; save(); drawList(); },
  ptoggle: () => { const P = V.play; P.on = !P.on; if (P.on) playStep(); else { stopSpeak(); render(); } },
  pnext: () => { const P = V.play; P.i = Math.min(P.list.length - 1, P.i + 1); P.on ? playStep() : render(); },
  pprev: () => { const P = V.play; P.i = Math.max(0, P.i - 1); P.on ? playStep() : render(); },
  ptap: a => { const P = V.place; if (P.sel[a]) delete P.sel[a]; else P.sel[a] = 1; render(); },
  psubmit: () => { const P = V.place; Object.keys(P.sel).forEach(w => markKnown(w)); P.total += Object.keys(P.sel).length; S.placed = true; logDay(0); save(); P.sel = {}; P.batch = placeBatch(); render(); window.scrollTo(0, 0); },
  pdone: () => { const P = V.place; if (Object.keys(P.sel).length) { Object.keys(P.sel).forEach(w => markKnown(w)); P.total += Object.keys(P.sel).length; logDay(0); } S.placed = true; save(); toast(`已篩掉 ${P.total} 個字`); go('home'); },
  set: a => { const [k, v] = a.split('|'); S.set[k] = k === 'autoSpeak' || k === 'zhAudio' ? v === 'true' : +v; save(); settings(); },
  copy: () => { const txt = btoa(unescape(encodeURIComponent(JSON.stringify(S)))); try { navigator.clipboard.writeText(txt).then(() => toast('備份碼已複製'), () => { $('#imp').value = txt; toast('無法自動複製，備份碼已放在下方框內'); }); } catch (e) { $('#imp').value = txt; toast('備份碼已放在下方框內'); } },
  import: () => { const v = ($('#imp').value || '').trim(); if (!v) return toast('請先貼上備份碼'); try { const o = JSON.parse(decodeURIComponent(escape(atob(v)))); if (!o || typeof o.cards !== 'object') throw 0; S = normalize(o); save(); rebuild(); toast('進度已還原'); closeLayer(); render(); } catch (e) { toast('備份碼格式不對'); } },
  reset: (a, el) => { if (el.dataset.sure) { S = fresh(); save(); rebuild(); V.run = null; toast('進度已清除'); closeLayer(); go('home'); } else { el.dataset.sure = 1; el.textContent = '再按一次確定清除'; el.classList.add('acc'); el.classList.remove('ghost'); } },
};
let sw = null, swSuppress = false;
const reduceMotion = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
document.addEventListener('pointerdown', e => { const el = e.target.closest('.swipe'); if (!el || e.target.closest('button') || e.button > 0) return; sw = { el, x: e.clientX, y: e.clientY, dx: 0, drag: false, id: e.pointerId }; });
document.addEventListener('pointermove', e => {
  if (!sw || e.pointerId !== sw.id) return;
  const dx = e.clientX - sw.x, dy = e.clientY - sw.y;
  if (!sw.drag) { if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) { sw.drag = true; sw.el.classList.add('dragging'); try { sw.el.setPointerCapture(e.pointerId); } catch (err) {} } else if (Math.abs(dy) > 12) { sw = null; return; } else return; }
  sw.dx = dx; sw.el.style.transform = `translateX(${dx}px) rotate(${dx / 30}deg)`;
}, { passive: true });
const swEnd = () => {
  if (!sw) return; const s = sw; sw = null; if (!s.drag) return;
  swSuppress = true; setTimeout(() => { swSuppress = false; }, 80);
  s.el.classList.remove('dragging');
  const d = curDeck(); const dir = s.dx < -70 ? 1 : s.dx > 70 ? -1 : 0;
  if (dir && d && d.i + dir >= 0 && d.i + dir < d.words.length) {
    if (reduceMotion()) return dmove(dir);
    s.el.style.transform = `translateX(${dir > 0 ? -130 : 130}%) rotate(${dir > 0 ? -8 : 8}deg)`; s.el.style.opacity = '0';
    setTimeout(() => dmove(dir), 170);
  } else { s.el.style.transform = ''; if (dir) toast(dir > 0 ? '已經是最後一個字' : '已經是第一個字'); }
};
document.addEventListener('pointerup', swEnd); document.addEventListener('pointercancel', swEnd);
document.addEventListener('click', e => {
  if (swSuppress) { e.preventDefault(); e.stopPropagation(); return; }
  const el = e.target.closest('[data-act]'); if (!el) return;
  const f = act[el.dataset.act]; if (!f) return;
  if (el.dataset.act === 'close') return f(el.dataset.arg, el, e);
  e.stopPropagation(); f(el.dataset.arg, el, e);
});
document.addEventListener('submit', e => {
  const f = e.target.closest('[data-form]'); if (!f) return; e.preventDefault();
  if (f.dataset.form === 'spell') { const v = $('#spell').value; if (!v.trim()) return; const x = byW.get(V.run.items[V.run.pos].w); const n = s => s.trim().toLowerCase().replace(/\s+/g, ' '); answer(n(v) === n(x.w) ? x.w : '__wrong', v); }
  if (f.dataset.form === 'addword') {
    const w = $('#aw').value.trim(), zh = $('#az').value.trim(); if (!w || !zh) return toast('英文和中文都要填');
    if (byLow.has(w.toLowerCase())) { toast('字庫裡已經有這個字'); return; }
    S.custom.push({ w, zh, p: $('#ap').value, ex: $('#ae').value.trim(), exZh: $('#ax').value.trim() }); save(); rebuild(); closeLayer(); toast('已加入我的單字'); render();
  }
});
document.addEventListener('input', e => {
  if (e.target.id === 'bq') { V.bq = e.target.value; drawList(); }
  if (e.target.id === 'wtext' && V.wp) {
    V.wp.text = e.target.value; const L = lessonOf(); S.drafts[L.id] = V.wp.text; save();
    const box = $('#usechips'); if (box) box.innerHTML = L.write.use.map(w => { const ok = wordRe(w).test(V.wp.text); return `<span class="chip ${ok ? 'on' : ''}">${ok ? '✓ ' : ''}${esc(w)}</span>`; }).join('');
  }
});
document.addEventListener('change', e => { if (e.target.id === 'bt') { V.bt = e.target.value; drawList(); } });
document.addEventListener('keydown', e => {
  if (e.target.matches('input,textarea,select')) return;
  if (V.view === 'cards') { if (e.key === 'ArrowRight') dmove(1); else if (e.key === 'ArrowLeft') dmove(-1); else if (e.key === ' ') { e.preventDefault(); act.dflip(); } return; }
  if (V.view === 'run' && V.run && V.run.pos < V.run.items.length) {
    const it = V.run.items[V.run.pos];
    if (it.k === 'deck') { if (e.key === 'ArrowRight') dmove(1); else if (e.key === 'ArrowLeft') dmove(-1); else if (e.key === ' ') { e.preventDefault(); act.dflip(); } return; }
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (it.k === 'gintro' || V.run.ans !== null) nextItem(); }
    else if (V.run.ans === null && it.opts && '1234'.includes(e.key)) { const o = it.opts[+e.key - 1]; if (o) answer(typeof o === 'string' ? o : o.w); }
  }
});

// ---------- boot ----------
function start(d) { if (d && ['practice', 'groups', 'bank', 'lessons', 'journal', 'miss', 'drill'].includes(d.view)) V.view = d.view; render(); }
const hot = window.claude && window.claude.hot;
if (hot) { try { hot.snapshot(() => ({ view: V.view })); } catch (e) {} }
if (hot && hot.ready) hot.ready(start); else start((hot && hot.data) || {});
if ('serviceWorker' in navigator && window.self === window.top) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
