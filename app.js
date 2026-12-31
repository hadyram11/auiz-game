/* ============================================================
   فهلوة — منطق اللعبة (v8)
   ------------------------------------------------------------
   الترتيب: صفحة رئيسية ← تسجيل دخول / حساب جديد ← اختيار الفئات
   ← معلومات الفرق ← البورد ← السؤال ← النهاية.
   كل خطوة مسجّلة في هيستوري المتصفح، وزرار الرجوع (بتاع المتصفح أو
   اللي على الشاشة) بيرجّعك خطوة لورا من غير ما يضيّع شغلك.

   الفئات: كل فريق بيختار ٣ فئات من المكتبة (فئات فهلوة الستة +
   أي فئة بيعملها بنفسه)، والبورد بيتبني من الستة المختارين.
   كل الست فئات مفتوحين للفريقين على البورد: أي فريق يختار أي خانة.

   الحساب والفئات اللي بيعملها المستخدم بيتحفظوا على الجهاز نفسه
   (localStorage) — مفيش سيرفر ومفيش قاعدة بيانات.
   ============================================================ */
const GAME_NAME = 'فهلوة';


/* ---------- إعدادات ---------- */
// قيمة كل سؤال: الناحية اليمين 200/400/600 والناحية الشمال 200/400/600
const POINTS = [200, 400, 600, 200, 400, 600];
const HOLE_PENALTY = 200;
const LIVES_PER_TEAM = 3;

// وقت السؤال بيتختار من برّه (شاشة الإعداد أو البورد)
const TIMER_OPTIONS = [30, 45, 60, 75];
const DEFAULT_TIME = 45;

// «جاوب جوابين» بتدي الفريق ١٥ ثانية زيادة على نفس السؤال
const EXTRA_TIME = 15;

// ألوان الفرق — كل فريق بيختار لونه من شاشة الإعداد
const TEAM_COLORS = [
  { name: 'وردي',    hex: '#ff5d8f' },
  { name: 'أزرق',    hex: '#4ea8ff' },
  { name: 'أخضر',    hex: '#35c48b' },
  { name: 'بنفسجي',  hex: '#a97bff' },
  { name: 'برتقالي', hex: '#ff9a3d' },
  { name: 'ذهبي',    hex: '#f0c265' },
  { name: 'تركواز',  hex: '#2bd4c4' },
  { name: 'أحمر',    hex: '#ff5c5c' }
];

/* ---------- أدوات اللون ---------- */
function hexRgb(hex) {
  const h = String(hex).replace('#', '');
  return {
    r: parseInt(h.slice(0, 2), 16),
    g: parseInt(h.slice(2, 4), 16),
    b: parseInt(h.slice(4, 6), 16)
  };
}

function rgbaOf(hex, a) {
  const c = hexRgb(hex);
  return 'rgba(' + c.r + ',' + c.g + ',' + c.b + ',' + a + ')';
}

// لون الكتابة اللي يبان فوق لون الفريق
function inkFor(hex) {
  const c = hexRgb(hex);
  const lum = (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b) / 255;
  return lum > 0.62 ? '#08111b' : '#ffffff';
}

// الوسائل الخمس — كل فريق بيختار منها ٣
const LIFELINE_DEFS = [
  { key: 'call', name: 'اتصال بصديق', desc: 'يقول أول كلمة من الإجابة' },
  { key: 'two',  name: 'جاوب جوابين', desc: '١٥ ثانية زيادة على نفس السؤال' },
  { key: 'rest', name: 'استريح',      desc: 'يتخطى السؤال من غير نقاط' },
  { key: 'hole', name: 'الحفرة',      desc: 'يخصم ٢٠٠ من الفريق التاني' },
  { key: 'trap', name: 'الفخ',        desc: 'الفريق التاني يخسر دوره الجاي' }
];

// كل فريق بيختار ٣ فئات، وكل فئة ٦ أسئلة (البورد ٦ صفوف)
const CATS_PER_TEAM = 3;
const QUESTIONS_PER_CAT = 6;

// مفاتيح التخزين على الجهاز
const LS_ACCOUNT = 'fahlawa.account.v1';
const LS_SESSION = 'fahlawa.session.v1';

/* ---------- تخزين على الجهاز ---------- */
function lsGet(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (e) { return fallback; }
}

function lsSet(key, val) {
  try { localStorage.setItem(key, JSON.stringify(val)); return true; }
  catch (e) { return false; }
}

function lsDel(key) { try { localStorage.removeItem(key); } catch (e) {} }

// بصمة بسيطة لكلمة السر — الحساب محلي على الجهاز، ودي مش حماية حقيقية
function passHash(s) {
  let h = 5381;
  const str = 'fahlawa::' + s;
  for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) >>> 0;
  return 'h' + h.toString(16);
}

let account = lsGet(LS_ACCOUNT, null);   // { name, email, pass, at }
let session = lsGet(LS_SESSION, null);   // { mode: 'account', name }
let guestMode = false;                   // اللعب كضيف: للعبة واحدة، مش بيتحفظ

// المكتبة = فئات فهلوة اللي في ملف البيانات questions.js وخلاص
// (مفيش إضافة فئات من جوه اللعبة — أي فئة جديدة بتتضاف في questions.js)
function library() {
  return CATEGORIES.slice();
}

/* ---------- الاشتراك وأكواد التفعيل (v11) ----------
   التحقق كله في codes.js. اللعبة بتسأل هنا: في اشتراك شغال؟
   ولو مفيش، فاضل كام لعبة مجانية النهاردة؟ */
// المجاني لكل حساب؛ الفئات المدفوعة بتتفتح لما يبقى فيه رصيد
function available(c) {
  if (!c.questions || c.questions.length < 6) return false;
  return !window.FHL || window.FHL.balance() > 0 || !!c.free;
}

function canPlayNow() {
  if (!window.FHL) return true;
  window.FHL.setUser(session && session.mode === 'account' ? session.name : 'guest');
  return window.FHL.freeLeft() > 0 || window.FHL.balance() > 0;
}

function renderSubStrip() {
  const text = $('#sub-text');
  if (!text || !window.FHL) return;
  canPlayNow();
  text.textContent = 'رصيد الألعاب: ' + arabicNum(window.FHL.balance()) +
    ' · مجاني: ' + arabicNum(window.FHL.freeLeft());
  $('#sub-dot').classList.toggle('on', canPlayNow());
}

function renderActivate() {
  const F = window.FHL;
  if (!F) return;
  $('#act-status').textContent = 'رصيدك: ' + arabicNum(F.balance()) + ' لعبة، ومجاني: ' + arabicNum(F.freeLeft());
  const P = F.PAY;
  $('#pay-info').innerHTML =
    '<p>فودافون كاش: <b dir="ltr">' + P.vodafone + '</b></p>' +
    '<p>إنستاباي: <b dir="ltr">' + P.instapay + '</b></p>' +
    '<p>IBAN (تركيا): <b dir="ltr">' + P.iban + '</b><br>باسم: ' + P.ibanName + '</p>';
}

function openActivate() {
  $('#code-msg').textContent = '';
  $('#code-input').value = '';
  const pf = $('#proof-file');
  if (pf) pf.value = '';
  setProof(null);
  renderActivate();
  show('activate');
}

/* ---------- إثبات التحويل: صورة أو ملف، وبعدها مشاركة ---------- */
let proofFile = null;
let proofUrl = null;

function setProof(file) {
  const box = $('#proof-prev');
  const img = $('#proof-img');
  const name = $('#proof-name');
  const msg = $('#proof-msg');
  if (!box) return;

  if (proofUrl) { try { URL.revokeObjectURL(proofUrl); } catch (e) {} proofUrl = null; }
  proofFile = file || null;
  if (msg) msg.textContent = '';

  if (!proofFile) {
    box.hidden = true;
    img.removeAttribute('src');
    img.hidden = true;
    name.textContent = '';
    updateShareBtn();
    return;
  }

  box.hidden = false;
  const kb = Math.max(1, Math.round(proofFile.size / 1024));
  name.textContent = proofFile.name + ' · ' + kb + ' ك.ب';
  if ((proofFile.type || '').indexOf('image/') === 0) {
    proofUrl = URL.createObjectURL(proofFile);
    img.src = proofUrl;
    img.hidden = false;
  } else {
    img.removeAttribute('src');
    img.hidden = true;
  }
  updateShareBtn();
}

function packText() {
  const pack = (window.FHL && window.FHL.PACKS[Number($('#pack').value)]) || { games: 1, price: 20 };
  return 'تحويل فهلوة — ' + pack.games + ' لعبة بسعر ' + pack.price + ' جنيه.';
}

/* ---------- الخروج من اللعبة كلها (بأنيميشن الباب) ---------- */
let leaving = false;

function playLeaveAnim(done) {
  const box = $('#leave-anim');
  if (!box) { done(); return; }
  leaving = true;
  box.hidden = false;
  box.classList.remove('go');
  // إعادة تشغيل الأنيميشن لو اتفتح تاني
  void box.offsetWidth;
  box.classList.add('go');
  setTimeout(function () {
    box.hidden = true;
    box.classList.remove('go');
    leaving = false;
    done();
  }, 1500);
}

function leaveGame() {
  if (leaving) return;
  const midGame = state.started && !state.over;
  if (midGame && !window.confirm('تخرج من اللعبة؟ اللعبة الحالية هتقفل والنتايج مش هتتحفظ.')) return;

  stopTimer();
  beep(360, 0.09, 'sine', 0.6);
  playLeaveAnim(function () {
    state = freshState();
    applyTeamColors();
    if (guestMode) { session = null; guestMode = false; updateHomeAccount(); }
    renderSubStrip();
    show('home');
  });
}

function isMobileDevice() {
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
}

/* مشاركة الملف نفسه متاحة على الموبايل بس — على الكمبيوتر كل حاجة بتروح لرابط واتساب */
function proofShareSupported() {
  return !!(isMobileDevice() && proofFile && navigator.canShare && navigator.canShare({ files: [proofFile] }));
}

function updateShareBtn() {
  const btn = $('#btn-share-proof');
  if (btn) btn.hidden = !proofShareSupported();
}

/* رابط واتساب مباشر على الرقم برسالة جاهزة */
function waUrl(extra) {
  const wa = (window.FHL && window.FHL.PAY && window.FHL.PAY.whatsapp) || '';
  if (!wa) return '';
  const text = packText() + (extra ? ' ' + extra : '');
  return 'https://wa.me/' + wa + '?text=' + encodeURIComponent(text);
}

/* فتح واتساب على الرقم برسالة جاهزة: تاب جديد على الكمبيوتر، ونفس التاب على الموبايل.
   لو المتصفح قفل التاب الجديد، بنفتح اللينك في نفس التاب — مفيش نافذة مشاركة ولا سكربت وسيط. */
function openWhatsApp(url) {
  if (!url) return false;
  if (isMobileDevice()) { window.location.href = url; return true; }
  let w = null;
  try { w = window.open(url, '_blank'); } catch (e) { w = null; }
  if (!w) { window.location.href = url; return true; }
  try { w.opener = null; } catch (e) {}
  return true;
}

/* زرار «ابعت التحويل»: بيفتح واتساب على الرقم بالرسالة الجاهزة، من غير أي شرط على الملف */
function sendReceipt() {
  const msg = $('#proof-msg');
  const url = waUrl('هبعت صورة التحويل هنا.');
  if (!url) {
    if (msg) msg.textContent = 'رقم واتساب مش متظبط في الموقع.';
    return;
  }
  openWhatsApp(url);
  if (msg) {
    msg.textContent = proofShareSupported()
      ? 'فاتحلك واتساب والرسالة جاهزة — دوس إرسال. ولو عايز ترفق صورة التحويل، اضغط «إرفاق صورة التحويل».'
      : 'فاتحلك واتساب والرسالة جاهزة — دوس إرسال. صورة التحويل ترفقها من واتساب نفسه.';
  }
}

/* زرار «شارك صورة التحويل»: بيستخدم مشاركة الموبايل عشان يرفق الملف نفسه */
async function shareProof() {
  const msg = $('#proof-msg');
  if (!proofFile) return;
  try {
    await navigator.share({ files: [proofFile], title: 'إثبات التحويل — فهلوة', text: packText() + ' صورة التحويل.' });
    if (msg) msg.textContent = 'تمام — التحويل اتبعت.';
  } catch (err) {
    if (err && err.name === 'AbortError') return;
    if (msg) msg.textContent = 'المتصفح مش قادر يشارك الملف — نزّل الصورة وارفعها في واتساب.';
    try {
      const u = URL.createObjectURL(proofFile);
      const a = document.createElement('a');
      a.href = u;
      a.download = proofFile.name || 'transfer';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
    } catch (e) {}
  }
}

async function applyCode(e) {
  if (e) e.preventDefault();
  if (!window.FHL) return;
  const msg = $('#code-msg');
  const res = await window.FHL.activate($('#code-input').value);
  if (!res.ok) {
    msg.textContent = { used: 'الكود ده اتستخدم قبل كده على الجهاز ده.', nokey: 'الأكواد لسه مش متفعّلة في الموقع.',
      storage: 'المتصفح مانع الحفظ.' }[res.reason] || 'الكود مش صح — انسخه كله زي ما وصلك.';
    beep(300, 0.09, 'sine', 0.6);
    return;
  }
  $('#code-input').value = '';
  renderSubStrip();
  renderActivate();
  msg.textContent = 'تمام — اتضاف ' + arabicNum(res.games) + ' لعبة لرصيدك.';
  beep(760, 0.1, 'triangle', 0.8);
}

// أرقام عربية للعرض
function arabicNum(n) {
  return String(n).replace(/[0-9]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[+d]; });
}

/* ---------- حالة اللعبة ---------- */
let state = null;

function freshState() {
  return {
    gameName: GAME_NAME,
    teams: [
      { name: 'الفريق الأول', score: 0, lives: {}, usedLives: {}, color: TEAM_COLORS[0].hex },
      { name: 'الفريق التاني', score: 0, lives: {}, usedLives: {}, color: TEAM_COLORS[1].hex }
    ],
    players: { count: 2, names: [], split: null },
    turn: 0,
    used: {},              // cellKey -> { by: 0 | 1 | null }
    over: false,
    current: null,
    revealed: false,
    who: null,
    skipNext: [false, false],
    timeLimit: DEFAULT_TIME,
    timeLeft: DEFAULT_TIME,
    paused: false,
    timeUpFired: false,
    categories: [],        // الست فئات المختارة (بالترتيب اللي هيتعرض بيه)
    picks: [[], []],       // ids الفئات اللي كل فريق اختارها
    pickTurn: 0,           // مين دوره يختار فئة
    started: false         // اللعبة بدأت (البورد اتعرض) ولا لسه
  };
}

function totalCells() {
  return state.categories.length * QUESTIONS_PER_CAT;
}

function usedCells() {
  return Object.keys(state.used).length;
}

/* ---------- أدوات صغيرة ---------- */
const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.from(document.querySelectorAll(s));

/* ---------- التنقل بين الشاشات + زرار الرجوع بتاع المتصفح ----------
   كل خطوة بقت مسجّلة في هيستوري المتصفح، فزرار الرجوع بتاع المتصفح
   بيرجّعك للشاشة اللي قبلها بدل ما يطلّعك برّه اللعبة.
   شاشة السؤال مش خطوة لوحدها: هي «فوق» البورد، والرجوع منها بيرجّعك
   للبورد من غير ما السؤال يتحسب. */
let currentScreen = 'home';   // اللي ظاهر دلوقتي
let historyScreen = 'home';   // الشاشة المسجّلة في الهيستوري دلوقتي

function paint(id) {
  $$('.screen').forEach(function (el) { el.classList.remove('active'); });
  const el = $('#screen-' + id);
  if (el) el.classList.add('active');
  currentScreen = id;
}

function show(id) {
  if (id === 'question') { paint('question'); return; }   // السؤال مش خطوة في الهيستوري
  if (id === historyScreen) { paint(id); return; }        // رجوع لنفس الخطوة
  paint(id);
  historyScreen = id;
  try { history.pushState({ screen: id }, ''); } catch (e) {}
}

// بدل الخطوة الحالية بدل ما نضيف خطوة جديدة (بعد تسجيل الدخول مثلًا)
function replaceScreen(id) {
  paint(id);
  historyScreen = id;
  try { history.replaceState({ screen: id }, ''); } catch (e) {}
}

// رجوع لشاشة معيّنة من غير ما نضيف خطوة (بيستخدمه زرار المتصفح)
function restoreScreen(id) {
  if (id === 'categories') renderCats();
  else if (id === 'setup') { categoriesFromPicks(); renderSetup(); }
  else if (id === 'board') renderBoard();
  historyScreen = id;
  paint(id);
}

function initHistory() {
  try { history.replaceState({ screen: 'home' }, ''); } catch (e) {}
  historyScreen = 'home';
  currentScreen = 'home';
  window.addEventListener('popstate', function (e) {
    const target = (e.state && e.state.screen) || 'home';

    // رجوع وانت في سؤال = رجوع للبورد، والسؤال مايتحسبش
    if (currentScreen === 'question') {
      cancelQuestion();
      paint('board');
      historyScreen = 'board';
      try { history.pushState({ screen: 'board' }, ''); } catch (err) {}
      return;
    }

    // تقدّم لخطوة «سؤال» قديمة ملهاش وجود — نفضل على البورد
    if (target === 'question') {
      paint('board');
      historyScreen = 'board';
      try { history.replaceState({ screen: 'board' }, ''); } catch (err) {}
      return;
    }

    restoreScreen(target);
  });
}

// أزرار «رجوع» اللي على الشاشات: بتستخدم هيستوري المتصفح نفسه
// عشان الاتنين يفضلوا متزامنين، ولو مفيش خطوة قبلها بتعمل الخطوة عادي
function goBackTo(screenId) {
  if (historyScreen !== 'home' && historyScreen !== screenId) { history.back(); return; }
  show(screenId);
}

function catById(id) {
  return state.categories.find((c) => c.id === id) || library().find((c) => c.id === id);
}

function cellKey(catId, row) {
  return catId + ':' + row;
}

function chosenLives(teamIndex) {
  const team = state.teams[teamIndex];
  return LIFELINE_DEFS.filter((l) => team.lives[l.key]);
}

/* ---------- البداية: من شاشة الفئات ---------- */
function goNewGame() {
  // الاشتراك: لو مفيش اشتراك شغال واللعب المجاني خلص، بنفتح شاشة الكود
  if (session && session.mode === 'account') { startFlow(); return; }
  if (guestMode) { startFlow(); return; }
  showAuth();
}

function startFlow() {
  if (!canPlayNow()) { openActivate(); return; }
  beep(520, 0.08, 'triangle', 0.7);
  state = freshState();
  applyTeamColors();
  const search = $('#cat-search');
  if (search) search.value = '';
  renderCats();
  // بعد تسجيل الدخول مفيش معنى للرجوع لشاشة الدخول: بنستبدلها
  if (currentScreen === 'auth') replaceScreen('categories');
  else show('categories');
}

function renderSetup() {
  $('#game-name-input').value = state.gameName;
  $('#team-a-name').value = state.teams[0].name;
  $('#team-b-name').value = state.teams[1].name;
  renderColorPicker(0);
  renderColorPicker(1);
  renderLifelinePicker(0);
  renderLifelinePicker(1);
  renderPlayers();
  renderTimerOptions($('#setup-timer-opts'));
  renderSplit();
  renderSetupCats();
  updateSetupState();
  const startBtn = $('#btn-start');
  if (startBtn) startBtn.textContent = state.started ? 'ارجع للبورد' : 'ابدأ اللعب';
}

// التقسيمة بتفضل زي ما هي لو رجعت للشاشة تاني
function renderSplit() {
  const box = $('#split-result');
  if (!box) return;
  box.innerHTML = '';
  const split = state.players.split;
  if (!split) return;
  box.innerHTML =
    '<div class="split-line"><span class="split-team">' + state.teams[0].name + '</span><span>' + ((split.a || []).join('، ') || '—') + '</span></div>' +
    '<div class="split-line"><span class="split-team">' + state.teams[1].name + '</span><span>' + ((split.b || []).join('، ') || '—') + '</span></div>';
}

// شريط الفئات المختارة فوق شاشة معلومات الفرق
function renderSetupCats() {
  const box = $('#setup-cats');
  if (!box) return;
  box.innerHTML = '';
  if (!state.categories.length) return;
  const label = document.createElement('span');
  label.className = 'sc-label';
  label.textContent = 'فئات اللعبة:';
  box.appendChild(label);
  state.categories.forEach(function (cat, i) {
    const chip = document.createElement('span');
    chip.className = 'sc-chip';
    const team = i < CATS_PER_TEAM ? 0 : 1;
    chip.style.setProperty('--tc', state.teams[team].color);
    chip.textContent = cat.name;
    box.appendChild(chip);
  });
}

/* ---------- وقت السؤال ---------- */
function setTimeLimit(sec) {
  state.timeLimit = sec;
  if (!state.current) state.timeLeft = sec;
  renderTimerOptions($('#setup-timer-opts'));
  beep(560, 0.05, 'triangle', 0.7);
}

// وقت السؤال بيتظبط من شاشة معلومات الفرق بس (اختيار الاسم واللون) —
// مفيش صف وقت على البورد. وبنعرض الأرقام الصحيحة بس، عشان مايظهرش
// أي اختيار فاضي من غير رقم.
function timeOptions() {
  return TIMER_OPTIONS.filter(function (sec) {
    return typeof sec === 'number' && isFinite(sec) && sec > 0;
  });
}

function renderTimerOptions(box) {
  if (!box) return;
  const opts = timeOptions();
  if (opts.indexOf(state.timeLimit) < 0) {
    state.timeLimit = opts.indexOf(DEFAULT_TIME) >= 0 ? DEFAULT_TIME : opts[0];
    if (!state.current) state.timeLeft = state.timeLimit;
  }
  box.innerHTML = '';
  opts.forEach(function (sec) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 't-pill' + (state.timeLimit === sec ? ' on' : '');
    btn.textContent = sec + ' ث';
    btn.title = 'وقت السؤال ' + sec + ' ثانية';
    btn.addEventListener('click', function () { setTimeLimit(sec); });
    box.appendChild(btn);
  });
}

/* ---------- ألوان الفرق ---------- */
function renderColorPicker(i) {
  const box = $('#colors-' + (i === 0 ? 'a' : 'b'));
  const team = state.teams[i];
  const other = state.teams[1 - i];
  box.innerHTML = '';

  TEAM_COLORS.forEach(function (c) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'swatch';
    btn.style.setProperty('--c', c.hex);
    btn.style.setProperty('--ink', inkFor(c.hex));
    btn.title = c.name;
    btn.setAttribute('aria-label', 'لون ' + c.name);
    if (team.color === c.hex) btn.classList.add('on');
    if (other.color === c.hex) {
      btn.classList.add('taken');
      btn.disabled = true;
    } else {
      btn.addEventListener('click', function () { setTeamColor(i, c.hex); });
    }
    box.appendChild(btn);
  });
}

function setTeamColor(i, hex) {
  const other = state.teams[1 - i];
  if (other.color === hex) return;
  state.teams[i].color = hex;
  applyTeamColors();
  renderColorPicker(0);
  renderColorPicker(1);
  beep(620, 0.06);
}

// بيلوّن أي عنصر بلون فريق (--tc)
function tint(el, i) {
  if (!el) return;
  const hex = state.teams[i].color;
  el.style.setProperty('--tc', hex);
  el.style.setProperty('--tc-ink', inkFor(hex));
  el.style.setProperty('--tc-soft', rgbaOf(hex, 0.16));
  el.style.setProperty('--tc-line', rgbaOf(hex, 0.5));
}

function applyTeamColors() {
  const root = document.documentElement.style;
  [0, 1].forEach(function (i) {
    const key = i === 0 ? '--a' : '--b';
    const hex = state.teams[i].color;
    root.setProperty(key, hex);
    root.setProperty(key + '-ink', inkFor(hex));
    root.setProperty(key + '-soft', rgbaOf(hex, 0.16));
    root.setProperty(key + '-line', rgbaOf(hex, 0.5));
    root.setProperty(key + '-glow', rgbaOf(hex, 0.28));
  });
  tint($('#team-card-a'), 0);
  tint($('#team-card-b'), 1);
  const helps = document.querySelectorAll('.help-col');
  if (helps.length === 2) { tint(helps[0], 0); tint(helps[1], 1); }
}

/* ---------- اختيار الوسائل ---------- */
function renderLifelinePicker(i) {
  const box = $('#lives-' + (i === 0 ? 'a' : 'b'));
  const team = state.teams[i];
  box.innerHTML = '';

  LIFELINE_DEFS.forEach(function (def) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'life-card' + (team.lives[def.key] ? ' on' : '');
    card.title = def.desc;
    card.innerHTML = '<span class="lc-name">' + def.name + '</span>';
    card.addEventListener('click', function () { toggleLifeline(i, def.key); });
    box.appendChild(card);
  });

  const left = LIVES_PER_TEAM - chosenLives(i).length;
  const label = $('#pick-label-' + (i === 0 ? 'a' : 'b'));
  label.textContent = (i === 0 ? 'الفريق الأول' : 'الفريق التاني') + ': اختار ' + LIVES_PER_TEAM + ' وسائل مساعدة' +
    (left > 0 ? ' — باقي ' + left : ' — تمام');
}

function toggleLifeline(i, key) {
  const team = state.teams[i];
  if (team.lives[key]) {
    delete team.lives[key];
  } else {
    if (chosenLives(i).length >= LIVES_PER_TEAM) return;
    team.lives[key] = true;
  }
  renderLifelinePicker(i);
  updateSetupState();
}

function updateSetupState() {
  const okA = chosenLives(0).length === LIVES_PER_TEAM;
  const okB = chosenLives(1).length === LIVES_PER_TEAM;
  const msg = $('#setup-msg');
  if (okA && okB) {
    msg.textContent = '';
    $('#btn-start').disabled = false;
  } else {
    const missing = [];
    if (!okA) missing.push('الفريق الأول');
    if (!okB) missing.push('الفريق التاني');
    msg.textContent = 'ناقص تختار ' + LIVES_PER_TEAM + ' وسائل لـ ' + missing.join(' و ');
    $('#btn-start').disabled = true;
  }
}

/* ---------- اللاعبين والتقسيمة ---------- */
function renderPlayers() {
  $('#p-count').textContent = state.players.count;
  const box = $('#player-names');
  const old = Array.from(box.querySelectorAll('input')).map(function (el) { return el.value; });
  box.innerHTML = '';
  for (let i = 0; i < state.players.count; i++) {
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'field field-sm';
    input.placeholder = 'اسم اللاعب ' + (i + 1);
    input.maxLength = 18;
    input.value = old[i] || state.players.names[i] || '';
    box.appendChild(input);
  }
}

function changePlayerCount(delta) {
  const next = state.players.count + delta;
  if (next < 2 || next > 8) return;
  state.players.count = next;
  renderPlayers();
}

function splitTeams() {
  const names = Array.from($('#player-names').querySelectorAll('input'))
    .map(function (el) { return el.value.trim(); })
    .filter(Boolean);

  const box = $('#split-result');
  box.innerHTML = '';
  if (!names.length) {
    box.innerHTML = '<p class="hint">اكتب أسماء اللاعبين الأول.</p>';
    return;
  }

  const a = [], b = [];
  names.forEach(function (n, i) { (i % 2 === 0 ? a : b).push(n); });
  state.players.split = { a: a, b: b };

  box.innerHTML =
    '<div class="split-line"><span class="split-team">' + state.teams[0].name + '</span><span>' + (a.join('، ') || '—') + '</span></div>' +
    '<div class="split-line"><span class="split-team">' + state.teams[1].name + '</span><span>' + (b.join('، ') || '—') + '</span></div>';
}

/* ---------- بدء اللعب ---------- */
function startGame() {
  state.gameName = $('#game-name-input').value.trim() || GAME_NAME;
  state.teams[0].name = $('#team-a-name').value.trim() || 'الفريق الأول';
  state.teams[1].name = $('#team-b-name').value.trim() || 'الفريق التاني';

  // لو اللعبة بادئة خلاص، الزرار بيرجّعك للبورد من غير ما يمسح النتايج
  if (!state.started) {
    if (!canPlayNow()) { openActivate(); return; }
    if (!state.categories.every(available)) { startFlow(); return; }
    state.started = true;
    state.turn = 0;
    state.skipNext = [false, false];
    state.used = {};
    state.over = false;
    state.timeLeft = state.timeLimit;
    // لعبة جديدة على النسخة المجانية = لعبة من المسموح النهاردة
    if (window.FHL) window.FHL.consume();
    renderSubStrip();
  }
  applyTeamColors();
  renderBoard();
  show('board');
}

/* ---------- البورد ---------- */
function makeCell(catId, row) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'cell';
  btn.textContent = POINTS[row];
  btn.dataset.cat = catId;
  btn.dataset.row = row;

  const taken = state.used[cellKey(catId, row)];
  if (taken) {
    btn.classList.add('used');
    if (taken.by === 0 || taken.by === 1) {
      btn.classList.add(taken.by === 0 ? 'by-a' : 'by-b');
    } else {
      btn.classList.add('noone');
    }
    btn.disabled = true;
    btn.title = taken.by === 0 || taken.by === 1
      ? 'خداها ' + state.teams[taken.by].name
      : 'محدش خدها';
  } else {
    btn.addEventListener('click', function () { openQuestion(catId, row); });
  }
  return btn;
}

function makeCard(catId) {
  const cat = catById(catId);
  const card = document.createElement('div');
  card.className = 'card';

  const right = document.createElement('div');
  right.className = 'side';
  [0, 1, 2].forEach(function (row) { right.appendChild(makeCell(catId, row)); });

  const mid = document.createElement('div');
  mid.className = 'mid';

  const imgWrap = document.createElement('div');
  imgWrap.className = 'img';
  if (cat.image) {
    const img = document.createElement('img');
    img.alt = cat.name;
    img.src = cat.image;
    img.addEventListener('error', function () {
      imgWrap.classList.add('noimg');
      img.remove();
    });
    imgWrap.appendChild(img);
  } else {
    imgWrap.classList.add('noimg');
  }

  const bar = document.createElement('div');
  bar.className = 'bar';
  bar.textContent = cat.name;

  mid.appendChild(imgWrap);
  mid.appendChild(bar);

  const left = document.createElement('div');
  left.className = 'side';
  [3, 4, 5].forEach(function (row) { left.appendChild(makeCell(catId, row)); });

  card.appendChild(right);
  card.appendChild(mid);
  card.appendChild(left);
  return card;
}

function renderBoard() {
  const board = $('#board');
  board.innerHTML = '';

  state.categories.forEach(function (cat, i) {
    const card = makeCard(cat.id);
    card.style.animationDelay = (i * 45) + 'ms';
    board.appendChild(card);
  });

  updateScores();
}

function updateScores() {
  const t = state.teams;
  $('#sc-a-name').textContent = t[0].name;
  $('#sc-b-name').textContent = t[1].name;
  $('#sc-a-pts').textContent = t[0].score;
  $('#sc-b-pts').textContent = t[1].score;
  $('#score-a').classList.toggle('active', state.turn === 0);
  $('#score-b').classList.toggle('active', state.turn === 1);

  const badge = $('#turn-switch');
  const label = 'دور ' + t[state.turn].name;
  if (badge.textContent !== label) {
    badge.classList.remove('pulse');
    void badge.offsetWidth;
    badge.classList.add('pulse');
  }
  badge.textContent = label;
  badge.title = 'دوس تبدّل الدور لـ ' + t[1 - state.turn].name;
  tint(badge, state.turn);

  renderBoardLifelines();
  $('#board-game-name').textContent = state.gameName;
}

// شارة الدور زرار: تدوس عليها الدور يروح للفريق التاني
function switchTurn() {
  if (state.over) return;
  state.turn = 1 - state.turn;
  beep(480, 0.07, 'triangle', 0.8);
  updateScores();
}

/* ---------- وسائل المساعدة على البورد ---------- */
const LIFE_ICONS = { call: '📞', two: '✌️', rest: '☕', hole: '💣', trap: '⛔' };

function renderBoardLifelines() {
  [0, 1].forEach(function (i) {
    const box = document.getElementById('sc-' + (i === 0 ? 'a' : 'b') + '-lifes');
    if (!box) return;
    box.innerHTML = '';
    chosenLives(i).forEach(function (def) {
      const chip = document.createElement('span');
      chip.className = 'sc-life' + (state.teams[i].usedLives[def.key] ? ' used' : '');
      chip.textContent = LIFE_ICONS[def.key] || '•';
      chip.title = def.name;
      box.appendChild(chip);
    });
  });
}

/* ---------- لمسات النقاط والاحتفال ---------- */
function flashPoints(i, pts) {
  const card = document.getElementById(i === 0 ? 'score-a' : 'score-b');
  if (!card) return;
  const el = document.createElement('span');
  el.className = 'pts-pop';
  el.textContent = '+' + pts;
  card.appendChild(el);
  setTimeout(function () { el.remove(); }, 1200);
  const num = card.querySelector('.sc-pts');
  if (num) {
    num.classList.remove('bump');
    void num.offsetWidth;
    num.classList.add('bump');
  }
}

function burstConfetti(color) {
  const box = document.getElementById('burst');
  if (!box) return;
  const palette = [color || state.teams[0].color, state.teams[0].color, state.teams[1].color, '#ffffff', '#f0c265'];
  const cx = window.innerWidth / 2;
  const cy = window.innerHeight * 0.42;
  for (let i = 0; i < 34; i++) {
    const bit = document.createElement('i');
    const ang = (Math.PI * 2 * i) / 34 + Math.random() * 0.4;
    const dist = 120 + Math.random() * 260;
    bit.style.left = cx + 'px';
    bit.style.top = cy + 'px';
    bit.style.background = palette[i % palette.length];
    bit.style.setProperty('--dx', Math.cos(ang) * dist + 'px');
    bit.style.setProperty('--dy', Math.sin(ang) * dist + 120 + 'px');
    bit.style.setProperty('--rot', (Math.random() * 360 - 180) + 'deg');
    bit.style.animationDelay = (Math.random() * 80) + 'ms';
    box.appendChild(bit);
    setTimeout(function () { bit.remove(); }, 1200);
  }
}

/* ---------- الصوت ---------- */
let soundOn = true;
let audioCtx = null;

function beep(freq, dur, type, vol) {
  if (!soundOn) return;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    audioCtx = audioCtx || new Ctx();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type || 'sine';
    osc.frequency.value = freq;
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const t = audioCtx.currentTime;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.09 * (vol === undefined ? 1 : vol), t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + dur);
  } catch (e) {
    // المتصفح رفض الصوت — اللعبة شغالة عادي
  }
}

// نغمة من كذا صوت ورا بعض
function chime(notes) {
  notes.forEach(function (f, i) {
    setTimeout(function () { beep(f, 0.15, 'triangle', 1); }, i * 95);
  });
}

// مؤثرات الأحداث: [التردد، البداية بالمللي، المدة بالثانية، نوع الموجة]
const SFX = {
  correct: [[523, 0, 0.14], [659, 90, 0.14], [784, 180, 0.14], [1047, 270, 0.4]],
  nobody:  [[330, 0, 0.2, 'sawtooth'], [262, 180, 0.2, 'sawtooth'], [196, 360, 0.45, 'sawtooth']],
  timeup:  [[180, 0, 0.18, 'square'], [180, 240, 0.45, 'square']],
  reveal:  [[440, 0, 0.08], [660, 80, 0.08], [880, 160, 0.22]],
  win:     [[523, 0, 0.18], [523, 180, 0.12], [523, 310, 0.12], [659, 440, 0.3],
            [587, 740, 0.18], [659, 920, 0.18], [784, 1100, 0.7], [1047, 1100, 0.7]]
};

function sfx(name) {
  SFX[name].forEach(function (n) {
    setTimeout(function () {
      beep(n[0], n[2], n[3] || 'triangle', n[3] ? 0.55 : 1);
    }, n[1]);
  });
}

function updateSoundBtn() {
  const btn = $('#btn-sound');
  btn.textContent = soundOn ? 'الصوت: شغال' : 'الصوت: مقفول';
  btn.classList.toggle('off', !soundOn);
}

function toggleSound() {
  soundOn = !soundOn;
  updateSoundBtn();
  if (soundOn) beep(660, 0.12);
}

/* ---------- المؤقت ---------- */
let timerId = null;

function fmtTime(sec) {
  const neg = sec < 0;
  const abs = Math.abs(sec);
  const m = Math.floor(abs / 60);
  const s = abs % 60;
  return (neg ? '-' : '') + (m < 10 ? '0' + m : m) + ':' + (s < 10 ? '0' + s : s);
}

function renderTimer() {
  $('#timer-text').textContent = fmtTime(state.timeLeft);
  const ring = $('#ring-fg');
  if (ring) {
    const ratio = Math.max(0, Math.min(1, state.timeLeft / state.timeLimit));
    ring.style.strokeDashoffset = String(97.4 * (1 - ratio));
  }
  const box = $('#q-timer');
  box.classList.toggle('warn', state.timeLeft <= 5 && state.timeLeft > 0);
  box.classList.toggle('done', state.timeLeft <= 0);

  // أزرار المؤقت أيقونات: وقف بتبقى كمّل (علامة تشغيل) لما الوقت يوقف
  const tbtn = $('#btn-timer');
  const label = state.paused ? 'كمّل' : 'وقف';
  tbtn.classList.toggle('is-paused', !!state.paused);
  tbtn.title = label;
  tbtn.setAttribute('aria-label', label);
  tbtn.setAttribute('aria-pressed', state.paused ? 'true' : 'false');
}

function timerStep() {
  if (state.paused) return;
  // المؤقت بيكمل بعد الصفر للسلبي (-00:01، -00:02 …) عشان الفرق تاخد وقتها
  state.timeLeft--;
  if (state.timeLeft <= 0 && !state.timeUpFired) {
    state.timeUpFired = true;
    renderTimer();
    sfx('timeup');
    onTimeUp();
    return;
  }
  if (state.timeLeft > 0 && state.timeLeft <= 5) beep(1250, 0.05, 'square', 0.45);
  renderTimer();
}

function runTimer() {
  stopTimer();
  state.paused = false;
  state.timeUpFired = false;
  renderTimer();
  timerId = setInterval(timerStep, 1000);
}

function stopTimer() {
  if (timerId) { clearInterval(timerId); timerId = null; }
}

function startTimer() {
  state.timeLeft = state.timeLimit;
  runTimer();
}

// إعادة المؤقت من الأول
function resetTimer() {
  if (!state.current || state.revealed) return;
  state.timeLeft = state.timeLimit;
  runTimer();
  beep(700, 0.06, 'triangle', 0.7);
}

// وقف / كمّل
function toggleTimer() {
  if (!state.current || state.revealed) return;
  state.paused = !state.paused;
  renderTimer();
}

// الوقت خلص: المؤقت بيكمل بالسالب وخلاص — مفيش فرصة تانية ولا لوحة
function onTimeUp() {
  if (!state.current || state.revealed) return;
  const hint = $('#q-hint');
  hint.className = 'q-hint bad';
  hint.textContent = 'الوقت خلص — لسه ممكن تجاوبوا، والعداد بيكمل بالسالب. دوس «الإجابة» لما تخلصوا.';
  hint.hidden = false;
}

/* ---------- السؤال ---------- */
// رجوع من السؤال للبورد من غير ما السؤال يتحسب
function cancelQuestion() {
  stopTimer();
  state.current = null;
  state.revealed = false;
  state.who = null;
  state.paused = false;
  state.timeLeft = state.timeLimit;
  const who = $('#who-panel');
  if (who) who.hidden = true;
  const backQ = $('#btn-back-q');
  if (backQ) backQ.hidden = true;
  renderBoard();
}

function questionBack() {
  cancelQuestion();
  show('board');
  beep(420, 0.07, 'triangle', 0.75);
}

function openQuestion(catId, row) {
  if (state.over) return;
  if (state.used[cellKey(catId, row)]) return;
  const cat = catById(catId);
  if (!cat) return;
  const q = cat.questions[row];
  if (!q) return;

  state.current = { catId: catId, row: row, q: q };
  state.revealed = false;
  state.who = null;
  state.paused = false;
  state.timeLeft = state.timeLimit;

  $('#q-cat').textContent = cat.name;
  $('#q-value').textContent = POINTS[row] + ' نقطة';
  $('#q-team').textContent = state.teams[state.turn].name;
  $('#q-text').textContent = q.q;

  const ans = $('#q-answer');
  ans.hidden = true;
  ans.textContent = '';
  ans.className = 'q-answer';

  renderQuestionImage(q);
  renderQuestionTeams();
  renderLifelines();

  $('#btn-reveal').hidden = false;
  $('#btn-back-q').hidden = true;
  $('#who-panel').hidden = true;
  $('#who-a-name').textContent = state.teams[0].name;
  $('#who-b-name').textContent = state.teams[1].name;
  tint($('#q-team'), state.turn);
  tint(document.querySelector('.q-frame'), state.turn);
  const timer = $('#q-timer');
  tint(timer, state.turn);

  const hint = $('#q-hint');
  hint.className = 'q-hint';
  hint.textContent = 'الفرق بترد بصوتها — دوس «الإجابة» لما تخلص';
  hint.hidden = false;

  startTimer();
  show('question');
}

function renderQuestionImage(q) {
  const box = $('#q-img');
  box.innerHTML = '';
  if (!q.image) {
    box.classList.add('noimg');
    return;
  }
  box.classList.remove('noimg');
  const img = document.createElement('img');
  img.alt = '';
  img.src = q.image;
  img.addEventListener('error', function () {
    box.innerHTML = '';
    box.classList.add('noimg');
  });
  box.appendChild(img);
}

function renderQuestionTeams() {
  [0, 1].forEach(function (i) {
    const key = i === 0 ? 'a' : 'b';
    $('#tl-' + key + '-name').textContent = state.teams[i].name;
    $('#tl-' + key + '-pts').textContent = state.teams[i].score;
    $('#team-line-' + key).classList.toggle('active', i === state.turn);
  });
}

function renderLifelines() {
  [0, 1].forEach(function (i) {
    const box = $('#help-' + (i === 0 ? 'a' : 'b'));
    box.innerHTML = '';
    const team = state.teams[i];
    const mine = i === state.turn;
    const col = box.closest('.help-col');
    if (col) {
      col.classList.toggle('idle', !mine);
      const ttl = col.querySelector('.help-title');
      if (ttl) ttl.textContent = 'وسائل ' + team.name;
    }

    chosenLives(i).forEach(function (def) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'life';
      btn.textContent = def.name;
      btn.title = def.desc;
      const used = !!team.usedLives[def.key];
      btn.disabled = !mine || used || state.revealed;
      if (used) btn.classList.add('used');
      if (mine) btn.addEventListener('click', function () { useLifeline(def.key); });
      box.appendChild(btn);
    });
  });
}

function revealAnswer() {
  if (!state.current || state.revealed) return;
  state.revealed = true;
  state.who = null;
  stopTimer();

  const ans = $('#q-answer');
  ans.hidden = false;
  ans.textContent = 'الإجابة: ' + state.current.q.answer;
  ans.className = 'q-answer';

  $('#btn-reveal').hidden = true;
  $('#btn-back-q').hidden = false;
  $('#who-panel').hidden = false;
  $('#q-hint').hidden = true;
  const timer = $('#q-timer');
  tint(timer, state.turn);
  chime([520, 700]);
  renderLifelines();
}

// ارجع للسؤال تاني (من غير ما تتحسب)
function goBackToQuestion() {
  if (!state.current || !state.revealed) return;
  state.revealed = false;
  state.who = null;
  $('#who-panel').hidden = true;
  $('#btn-back-q').hidden = true;
  $('#btn-reveal').hidden = false;

  const ans = $('#q-answer');
  ans.hidden = true;
  ans.textContent = '';
  ans.className = 'q-answer';

  const hint = $('#q-hint');
  hint.className = 'q-hint';
  hint.textContent = 'الفرق بترد بصوتها — دوس «الإجابة» لما تخلص';
  hint.hidden = false;

  const timer = $('#q-timer');
  tint(timer, state.turn);

  renderLifelines();
  if (state.timeLeft <= 0) state.timeLeft = state.timeLimit;
  runTimer();
  sfx('reveal');
}

/* ---------- مين اللي جاوب ----------
   مفيش خطوة صح/غلط: أول ما تختار الفريق، النقاط بتتحسب على طول. */
function awardTo(idx) {
  if (!state.current || !state.revealed) return;
  const team = state.teams[idx];
  const pts = POINTS[state.current.row];

  team.score += pts;
  state.used[cellKey(state.current.catId, state.current.row)] = { by: idx };
  sfx('correct');
  flashPoints(idx, pts);
  burstConfetti(team.color);
  updateScores();
  renderQuestionTeams();
  nextTurn();
}

function noOneAnswered() {
  if (!state.current || !state.revealed) return;
  state.used[cellKey(state.current.catId, state.current.row)] = { by: null };
  $('#who-panel').hidden = true;
  $('#btn-back-q').hidden = true;

  const hint = $('#q-hint');
  hint.className = 'q-hint bad';
  hint.textContent = 'لا أحد جاوب — مفيش نقاط للفريقين، والدور بيعدي';
  hint.hidden = false;
  sfx('nobody');

  setTimeout(function () { nextTurn(); }, 700);
}

function useLifeline(key) {
  if (!state.current) return;
  const team = state.teams[state.turn];
  if (!team.lives[key] || team.usedLives[key] || state.revealed) return;

  const ans = $('#q-answer');

  if (key === 'call') {
    const words = String(state.current.q.answer).split(' ');
    let hint;
    if (words.length > 1) {
      hint = words[0] + ' ...';
    } else {
      const w = words[0];
      hint = w.slice(0, Math.max(1, Math.ceil(w.length / 2))) + '...';
    }
    ans.hidden = false;
    ans.textContent = 'بداية الجواب: ' + hint;
    ans.className = 'q-answer info';
  }

  if (key === 'two') {
    // محاولة تانية: ١٥ ثانية زيادة على نفس السؤال
    state.timeLeft = EXTRA_TIME;
    const timer = $('#q-timer');
    tint(timer, state.turn);
    ans.hidden = false;
    ans.textContent = 'محاولة تانية — ' + EXTRA_TIME + ' ثانية زيادة';
    ans.className = 'q-answer info';
    const hint = $('#q-hint');
    hint.className = 'q-hint';
    hint.textContent = 'الفريق بترد بصوتها — دوس «الإجابة» لما تخلص';
    hint.hidden = false;
    runTimer();
  }

  if (key === 'hole') {
    const other = state.teams[1 - state.turn];
    other.score = Math.max(0, other.score - HOLE_PENALTY);
    ans.hidden = false;
    ans.textContent = 'الحفرة — ' + other.name + ' خسر ' + HOLE_PENALTY + ' نقطة';
    ans.className = 'q-answer info';
    updateScores();
    renderQuestionTeams();
  }

  if (key === 'trap') {
    const other = state.teams[1 - state.turn];
    state.skipNext[1 - state.turn] = true;
    ans.hidden = false;
    ans.textContent = 'الفخ — ' + other.name + ' هيخسر دوره الجاي';
    ans.className = 'q-answer info';
  }

  if (key === 'rest') {
    state.used[cellKey(state.current.catId, state.current.row)] = { by: null };
    team.usedLives.rest = true;
    stopTimer();
    nextTurn();
    return;
  }

  team.usedLives[key] = true;
  renderLifelines();
}

function nextTurn() {
  stopTimer();
  state.current = null;
  state.revealed = false;
  state.who = null;
  state.paused = false;
  $('#who-panel').hidden = true;
  $('#btn-back-q').hidden = true;

  if (usedCells() >= totalCells()) {
    endGame();
    return;
  }

  const other = 1 - state.turn;
  const skipped = state.skipNext[other];
  if (skipped) state.skipNext[other] = false;

  if (!skipped) {
    state.turn = other;
  }

  state.timeLeft = state.timeLimit;
  renderBoard();
  show('board');
}

/* ---------- النهاية ---------- */
function endGame() {
  // حماية من الدوس الغلط: لو لسه فيه خانات ما اتلعبتش، نسأل الأول
  if (!state.over && usedCells() < totalCells()) {
    if (!window.confirm('لسه فيه ' + arabicNum(totalCells() - usedCells()) + ' خانة ما اتلعبتش. تخلص اللعبة؟')) return;
  }
  stopTimer();
  state.over = true;
  renderBoard();
  const a = state.teams[0];
  const b = state.teams[1];

  const title = $('#end-title');
  if (a.score === b.score) title.textContent = 'تعادل — الفريقين بنفس النقاط';
  else title.textContent = (a.score > b.score ? a.name : b.name) + ' كسب';

  const box = $('#end-scores');
  box.innerHTML = '';
  [a, b].forEach(function (team, i) {
    const winner = a.score !== b.score && team.score === Math.max(a.score, b.score);
    const card = document.createElement('div');
    card.className = 'end-card' + (winner ? ' win' : '');
    tint(card, i);
    card.innerHTML = '<div class="nm">' + team.name + '</div><div class="pt">' + team.score + '</div>';
    box.appendChild(card);
  });

  makeConfetti();
  show('end');
  sfx('win');
}

function makeConfetti() {
  const box = $('#confetti');
  box.innerHTML = '';
  const colors = [state.teams[0].color, state.teams[1].color, '#ffffff', '#f0c265', state.teams[0].color];
  for (let i = 0; i < 70; i++) {
    const bit = document.createElement('i');
    bit.style.left = (Math.random() * 100).toFixed(1) + '%';
    bit.style.background = colors[i % colors.length];
    bit.style.width = (6 + Math.random() * 6).toFixed(0) + 'px';
    bit.style.height = (10 + Math.random() * 9).toFixed(0) + 'px';
    bit.style.animationDelay = '-' + (Math.random() * 5).toFixed(2) + 's';
    bit.style.animationDuration = (2.6 + Math.random() * 2.6).toFixed(2) + 's';
    box.appendChild(bit);
  }
}

/* ---------- الحساب: تسجيل دخول / حساب جديد ----------
   الحساب بيتحفظ على الجهاز بس (localStorage). مفيش سيرفر،
   وكلمة السر بتتخزن كبصمة بسيطة — ده حساب محلي مش حماية حقيقية. */
function showAuth(tab) {
  setAuthTab(tab || (account ? 'login' : 'signup'));
  show('auth');
}

function setAuthTab(which) {
  const login = which === 'login';
  $('#tab-login').classList.toggle('on', login);
  $('#tab-signup').classList.toggle('on', !login);
  $('#tab-login').setAttribute('aria-selected', login ? 'true' : 'false');
  $('#tab-signup').setAttribute('aria-selected', login ? 'false' : 'true');
  $('#form-login').hidden = !login;
  $('#form-signup').hidden = login;
  $('#login-msg').textContent = '';
  $('#signup-msg').textContent = '';
  $('#btn-forgot').hidden = !(login && account);
  if (login && account) $('#login-email').value = account.email;
}

function authError(msgEl, text) {
  msgEl.textContent = text;
  beep(220, 0.16, 'triangle', 0.8);
}

function doSignup() {
  const name = $('#signup-name').value.trim();
  const email = $('#signup-email').value.trim().toLowerCase();
  const p1 = $('#signup-pass').value;
  const p2 = $('#signup-pass2').value;
  const msg = $('#signup-msg');

  if (name.length < 2) return authError(msg, 'اكتب اسمك الأول.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return authError(msg, 'البريد الإلكتروني مش مظبوط.');
  if (p1.length < 6) return authError(msg, 'كلمة السر لازم ٦ حروف على الأقل.');
  if (p1 !== p2) return authError(msg, 'كلمتين السر مش زي بعض.');
  if (account && account.email === email) return authError(msg, 'فيه حساب بالبريد ده على الجهاز — سجّل دخول بدل ما تعمل واحد جديد.');

  const prev = account;
  account = { name: name, email: email, pass: passHash(p1), at: Date.now() };
  if (!lsSet(LS_ACCOUNT, account)) {
    account = prev;
    return authError(msg, 'المتصفح مش راضي يحفظ الحساب (مساحة التخزين مقفولة أو مليانة).');
  }
  setSession('account', name);
  chime([520, 700]);
  startFlow();
}

function doLogin() {
  const email = $('#login-email').value.trim().toLowerCase();
  const pass = $('#login-pass').value;
  const msg = $('#login-msg');

  if (!account) return authError(msg, 'مفيش حساب على الجهاز ده لسه — دوس «حساب جديد».');
  if (email !== account.email || passHash(pass) !== account.pass) return authError(msg, 'البريد أو كلمة السر غلط.');
  setSession('account', account.name);
  chime([520, 700]);
  startFlow();
}

function setSession(mode, name) {
  session = { mode: mode, name: name };
  guestMode = mode === 'guest';
  if (mode === 'account') lsSet(LS_SESSION, session);
  else lsDel(LS_SESSION);
  updateHomeAccount();
}

function logout() {
  session = null;
  guestMode = false;
  lsDel(LS_SESSION);
  updateHomeAccount();
  beep(300, 0.1, 'triangle', 0.7);
}

function updateHomeAccount() {
  const user = $('#hb-user');
  const btn = $('#btn-account');
  if (!user || !btn) return;
  if (session && session.mode === 'account') {
    user.hidden = false;
    user.textContent = 'أهلاً ' + session.name;
    btn.textContent = 'خروج';
  } else if (session && session.mode === 'guest') {
    user.hidden = false;
    user.textContent = 'ضيف';
    btn.textContent = 'تسجيل الدخول';
  } else {
    user.hidden = true;
    user.textContent = '';
    btn.textContent = 'تسجيل الدخول';
  }
}

/* ---------- شاشة اختيار الفئات ---------- */
function pickedBy(id) {
  if (state.picks[0].indexOf(id) >= 0) return 0;
  if (state.picks[1].indexOf(id) >= 0) return 1;
  return -1;
}

function renderCats() {
  const grid = $('#cats-grid');
  if (!grid) return;
  const q = ($('#cat-search').value || '').trim();
  const list = library().filter(function (c) { return !q || c.name.indexOf(q) >= 0; });
  grid.innerHTML = '';
  const empty = $('#cats-empty');
  if (empty) empty.hidden = list.length > 0;
  const groups = [];
  list.forEach(function (c) { if (groups.indexOf(c.group) < 0) groups.push(c.group); });
  groups.forEach(function (group) {
    const head = document.createElement('h3');
    head.textContent = group;
    head.style.gridColumn = '1 / -1';
    grid.appendChild(head);
    list.filter(function (c) { return c.group === group; }).forEach(function (cat) {
      const card = makeCatCard(cat);
      if (!available(cat)) {
        card.style.opacity = '0.4';
        card.querySelectorAll('button').forEach(function (b) { b.disabled = true; });
        const meta = card.querySelector('.cp-meta');
        if (meta) meta.textContent = cat.questions.length < 6 ? 'قريباً' : 'مدفوعة 🔒';
      }
      grid.appendChild(card);
    });
  });
  renderCatsTurn();
  renderCatsSummary();
  updateCatsNext();
}

function initialOf(name) {
  return String(name || '؟').trim().charAt(0);
}

function makeCatCard(cat) {
  const by = pickedBy(cat.id);
  const wrap = document.createElement('div');
  wrap.className = 'cat-pick' + (by >= 0 ? ' picked' : '');
  if (by >= 0) {
    const hex = state.teams[by].color;
    wrap.style.setProperty('--tc', hex);
    wrap.style.setProperty('--tc-ink', inkFor(hex));
  }

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'cp-main';
  btn.title = cat.name;

  const imgWrap = document.createElement('div');
  imgWrap.className = 'cp-img';
  if (cat.image) {
    const img = document.createElement('img');
    img.alt = '';
    img.src = cat.image;
    img.loading = 'lazy';
    img.addEventListener('error', function () {
      img.remove();
      imgWrap.classList.add('noimg');
      imgWrap.textContent = initialOf(cat.name);
    });
    imgWrap.appendChild(img);
  } else {
    imgWrap.classList.add('noimg');
    imgWrap.textContent = initialOf(cat.name);
  }

  const bar = document.createElement('div');
  bar.className = 'cp-bar';
  bar.textContent = cat.name;

  const meta = document.createElement('div');
  meta.className = 'cp-meta';
  meta.textContent = arabicNum(cat.questions ? cat.questions.length : 0) + ' أسئلة';

  btn.appendChild(imgWrap);
  btn.appendChild(bar);
  btn.appendChild(meta);
  btn.addEventListener('click', function () { pickCategory(cat.id); });
  wrap.appendChild(btn);

  if (by >= 0) {
    const badge = document.createElement('span');
    badge.className = 'cp-badge';
    badge.textContent = arabicNum(state.picks[by].indexOf(cat.id) + 1);
    wrap.appendChild(badge);
  }

  return wrap;
}

function pickCategory(id) {
  const by = pickedBy(id);

  // فئة مختارة: الدوس عليها بيشيلها ويرجّع الدور لصاحبها
  if (by >= 0) {
    state.picks[by].splice(state.picks[by].indexOf(id), 1);
    state.pickTurn = by;
    beep(420, 0.05, 'triangle', 0.7);
    renderCats();
    return;
  }

  const team = state.pickTurn;
  const mine = state.picks[team];
  if (mine.length >= CATS_PER_TEAM) return;      // الفريق خلّص تلاتة
  mine.push(id);
  if (mine.length === CATS_PER_TEAM && team === 0) state.pickTurn = 1;
  beep(600, 0.05, 'triangle', 0.7);
  renderCats();
}

function renderCatsTurn() {
  const team = state.pickTurn;
  const box = $('#cats-turn');
  if (!box) return;
  const both = state.picks[0].length === CATS_PER_TEAM && state.picks[1].length === CATS_PER_TEAM;
  const hex = both ? '#f0c265' : state.teams[team].color;
  box.style.setProperty('--tc', hex);
  box.style.setProperty('--tc-ink', inkFor(hex));
  box.classList.toggle('done', both);
  if (both) {
    $('#cats-turn-text').textContent = 'الست فئات جاهزة — دوس «كمّل»';
    $('#cats-turn-count').textContent = arabicNum(CATS_PER_TEAM * 2) + ' / ' + arabicNum(CATS_PER_TEAM * 2);
  } else {
    $('#cats-turn-text').textContent = 'دور الفريق ' + (team === 0 ? 'الأول' : 'التاني');
    $('#cats-turn-count').textContent = arabicNum(state.picks[team].length) + ' / ' + arabicNum(CATS_PER_TEAM);
  }
}

function renderCatsSummary() {
  const box = $('#cats-summary');
  if (!box) return;
  box.innerHTML = '';
  [0, 1].forEach(function (i) {
    const line = document.createElement('div');
    line.className = 'cs-line';
    line.style.setProperty('--tc', state.teams[i].color);
    line.style.setProperty('--tc-ink', inkFor(state.teams[i].color));

    const nm = document.createElement('span');
    nm.className = 'cs-name';
    nm.textContent = i === 0 ? 'الفريق الأول' : 'الفريق التاني';
    line.appendChild(nm);

    const chips = document.createElement('span');
    chips.className = 'cs-chips';
    if (!state.picks[i].length) {
      const e = document.createElement('span');
      e.className = 'cs-empty';
      e.textContent = 'لسه مفيش فئات';
      chips.appendChild(e);
    } else {
      state.picks[i].forEach(function (id) {
        const cat = catById(id);
        if (!cat) return;
        const chip = document.createElement('span');
        chip.className = 'cs-chip';
        chip.textContent = cat.name;
        chips.appendChild(chip);
      });
    }
    line.appendChild(chips);
    box.appendChild(line);
  });
}

function updateCatsNext() {
  const a = state.picks[0].length;
  const b = state.picks[1].length;
  const btn = $('#btn-cats-next');
  const msg = $('#cats-msg');
  if (!btn || !msg) return;
  const done = a === CATS_PER_TEAM && b === CATS_PER_TEAM;
  btn.disabled = !done;
  if (done) {
    msg.textContent = 'تمام — ' + arabicNum(a + b) + ' فئات جاهزة';
  } else {
    const parts = [];
    if (a < CATS_PER_TEAM) parts.push('الفريق الأول ناقصه ' + arabicNum(CATS_PER_TEAM - a));
    if (b < CATS_PER_TEAM) parts.push('الفريق التاني ناقصه ' + arabicNum(CATS_PER_TEAM - b));
    msg.textContent = parts.join(' · ');
  }
}

// اختيار عشوائي: بيكمّل للفريق اللي لسه ناقصه، ولو الاتنين كاملين بيخلط من الأول
function randomCats() {
  if (state.picks[0].length === CATS_PER_TEAM && state.picks[1].length === CATS_PER_TEAM) {
    state.picks = [[], []];
    state.pickTurn = 0;
  }
  let guard = 0;
  while (guard++ < 100) {
    const team = state.picks[0].length < CATS_PER_TEAM ? 0 : (state.picks[1].length < CATS_PER_TEAM ? 1 : -1);
    if (team < 0) break;
    const free = library().filter(function (c) { return pickedBy(c.id) < 0 && available(c); });
    if (!free.length) break;
    state.picks[team].push(free[Math.floor(Math.random() * free.length)].id);
  }
  state.pickTurn = state.picks[0].length < CATS_PER_TEAM ? 0 : 1;
  beep(660, 0.06, 'triangle', 0.8);
  renderCats();
}

function goSetup() {
  if (!categoriesFromPicks()) {
    $('#cats-msg').textContent = 'لازم كل فريق يختار ' + arabicNum(CATS_PER_TEAM) + ' فئات الأول.';
    return;
  }
  renderSetup();
  show('setup');
  beep(640, 0.07, 'triangle', 0.8);
}

// بيبني فئات اللعبة من اختيار الفريقين. لو الاختيار اتغير بعد ما اللعبة
// بدأت، النتايج بتتصفّر لأن البورد بقى غير.
function categoriesFromPicks() {
  if (state.picks[0].length !== CATS_PER_TEAM || state.picks[1].length !== CATS_PER_TEAM) return false;
  const chosen = state.picks[0].concat(state.picks[1]).map(function (id) {
    return library().find(function (c) { return c.id === id; });
  }).filter(Boolean);
  if (chosen.length !== CATS_PER_TEAM * 2) return false;

  const before = state.categories.map(function (c) { return c.id; }).join('|');
  const after = chosen.map(function (c) { return c.id; }).join('|');
  state.categories = chosen;
  if (before && before !== after) resetProgress();
  return true;
}

// تصفير النتايج مع الاحتفاظ بالفئات وأسماء الفرق ووسائل المساعدة
function resetProgress() {
  stopTimer();
  state.teams.forEach(function (t) { t.score = 0; t.usedLives = {}; });
  state.used = {};
  state.over = false;
  state.current = null;
  state.revealed = false;
  state.who = null;
  state.skipNext = [false, false];
  state.turn = 0;
  state.paused = false;
  state.timeLeft = state.timeLimit;
  state.started = false;
}

/* ---------- لعبة جديدة من شاشة النهاية ---------- */
function replayGame() {
  // لعبة جديدة من شاشة النهاية: لو مفيش رصيد (ولا لعبة مجانية) بنوديه للشراء،
  // ولو عنده رصيد بنوديه لاختيار الفئات
  if (!canPlayNow()) { openActivate(); return; }
  startFlow();
}

document.addEventListener('DOMContentLoaded', function () {
  $('#game-name').textContent = GAME_NAME;
  document.title = GAME_NAME + ' — أسئلة بين فريقين';

  // الشاشة الرئيسية
  renderSubStrip();
  $('#btn-new-game').addEventListener('click', goNewGame);
  $('#btn-activate-open').addEventListener('click', openActivate);
  $('#form-activate').addEventListener('submit', applyCode);
  $('#btn-receipt').addEventListener('click', sendReceipt);
  $('#btn-share-proof').addEventListener('click', shareProof);
  $('#btn-proof-pick').addEventListener('click', function () { $('#proof-file').click(); });
  $('#proof-file').addEventListener('change', function (e) {
    const f = e.target.files && e.target.files[0];
    setProof(f || null);
  });
  $('#btn-proof-clear').addEventListener('click', function () {
    $('#proof-file').value = '';
    setProof(null);
  });
  document.querySelectorAll('[data-pack]').forEach(function (btn) {
    btn.addEventListener('click', function () { openActivate(); $('#pack').value = btn.dataset.pack; });
  });
  $('#btn-restart').addEventListener('click', replayGame);

  $('#btn-sound').addEventListener('click', toggleSound);
  $('#btn-exit').addEventListener('click', function () {
    leaveGame();
    return;
    stopTimer();
    if (guestMode) { session = null; guestMode = false; updateHomeAccount(); }
    renderSubStrip();
    show('home');
  });

  $('#p-plus').addEventListener('click', function () { changePlayerCount(1); });
  $('#p-minus').addEventListener('click', function () { changePlayerCount(-1); });
  $('#btn-split').addEventListener('click', splitTeams);

  $$('[data-back]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      goBackTo(btn.dataset.back);
    });
  });

  // خانة الاسم واسمي الفريقين بيتحفظوا في الحالة أول بأول،
  // عشان لو رجعت للشاشة تاني تلقاهم زي ما سيبتهم
  [['#game-name-input', 'game'], ['#team-a-name', 'a'], ['#team-b-name', 'b']].forEach(function (pair) {
    const el = $(pair[0]);
    if (!el) return;
    el.addEventListener('input', function () {
      const v = el.value.trim();
      if (pair[1] === 'game') state.gameName = v || GAME_NAME;
      else state.teams[pair[1] === 'a' ? 0 : 1].name = v || (pair[1] === 'a' ? 'الفريق الأول' : 'الفريق التاني');
    });
  });

  // ---- ربط باقي الشاشات (اتأكدنا من وجود العنصر قبل الربط) ----
  function on(sel, ev, fn) {
    const el = $(sel);
    if (el) el.addEventListener(ev, fn);
  }

  // الشاشة الرئيسية
  on('#btn-how', 'click', function () {
    const how = $('#how');
    if (how) how.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  on('#btn-account', 'click', function () {
    if (session && session.mode === 'account') { logout(); return; }
    showAuth();
  });

  // تسجيل الدخول / حساب جديد
  on('#tab-login', 'click', function () { setAuthTab('login'); });
  on('#tab-signup', 'click', function () { setAuthTab('signup'); });
  on('#form-login', 'submit', function (e) { e.preventDefault(); doLogin(); });
  on('#form-signup', 'submit', function (e) { e.preventDefault(); doSignup(); });
  on('#btn-guest', 'click', function () {
    setSession('guest', 'ضيف');
    startFlow();
  });
  on('#btn-forgot', 'click', function () {
    if (!account) return;
    if (!window.confirm('الحساب محفوظ على الجهاز بس، فمفيش استرجاع لكلمة السر. تحذف الحساب وتعمل واحد جديد؟')) return;
    account = null;
    lsDel(LS_ACCOUNT);
    logout();
    showAuth('signup');
  });

  // اختيار الفئات
  on('#cat-search', 'input', renderCats);
  on('#btn-random', 'click', randomCats);
  on('#btn-cats-next', 'click', goSetup);

  // اللعبة
  on('#btn-start', 'click', startGame);
  on('#btn-reveal', 'click', revealAnswer);
  on('#btn-back-q', 'click', goBackToQuestion);
  on('#who-a', 'click', function () { awardTo(0); });
  on('#who-b', 'click', function () { awardTo(1); });
  on('#who-none', 'click', noOneAnswered);
  on('#btn-timer', 'click', toggleTimer);
  on('#btn-timer-reset', 'click', resetTimer);
  on('#btn-q-back', 'click', questionBack);
  on('#btn-board-back', 'click', function () { goBackTo('setup'); });
  on('#turn-switch', 'click', switchTurn);
  on('#btn-end-game', 'click', endGame);
  on('#btn-act-logout', 'click', function () {
    if (!window.confirm('تسجيل الخروج من الحساب؟ هترجع للصفحة الرئيسية، والحساب نفسه بيفضل محفوظ على الجهاز.')) return;
    logout();
    renderSubStrip();
    replaceScreen('home');
  });
  on('#btn-act-home', 'click', function () {
    renderSubStrip();
    replaceScreen('home');
  });
  on('#btn-leave', 'click', leaveGame);
  on('#btn-leave-q', 'click', leaveGame);

  state = freshState();
  applyTeamColors();
  updateSoundBtn();
  updateHomeAccount();
  setAuthTab(account ? 'login' : 'signup');
  initHistory();
});
