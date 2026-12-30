// MTI jacuzzi tracking board. Sign-in with Google, a role per email, one card per order moving through the stations.
(function () {
  var APP_VERSION = '20261230-133345';
  var auth = firebase.auth(), db = firebase.firestore();

  // Stage targets are working days (Sun–Thu). Loading and arrival are recorded by scanning the QR stickers,
  // so most stages close on their own; the buttons stay for when there is no sticker.
  // `roles` = who may press the button that completes the stage (admin always may).
  var J_STAGES = [
    { k: 'drawing',    n: 'שרטוט',                 loc: 'a1',   who: 'משרד',        roles: ['office'],                        t: 1, done: 'השרטוט נשלח ללקוח' },
    { k: 'approval',   n: 'ממתין לאישור לקוח',    loc: 'a1',   who: 'משרד',        roles: ['office'],                        t: 3, done: 'הלקוח אישר את השרטוט' },
    { k: 'kit',        n: 'קיט בהכנה',            loc: 'a1',   who: 'מחסן אשדוד',  roles: ['warehouse'],                     t: 1, done: 'הקיט מוכן והועמס לברקן' },
    { k: 'toBarkan',   n: 'בדרך לברקן',           loc: 'road', who: 'מנהל ברקן',   roles: ['barkan', 'driver'],              t: 1, done: 'התקבל בברקן' },
    { k: 'fitting',    n: 'באיבזור בברקן',        loc: 'bk',   who: 'מנהל ברקן',   roles: ['barkan'],                        t: 4, done: 'האיבזור הסתיים' },
    { k: 'loadBk',     n: 'מוכן להעמסה בברקן',     loc: 'bk',   who: 'מנהל ברקן',   roles: ['barkan', 'driver'],              t: 1, done: 'הועמס על המשאית לאשדוד' },
    { k: 'toAshdod',   n: 'בדרך חזרה לאשדוד',     loc: 'road', who: 'מחסן אשדוד',  roles: ['warehouse', 'driver'],           t: 1, done: 'התקבל באשדוד' },
    { k: 'inspect',    n: 'בדיקה ואריזה',         loc: 'a2',   who: 'מחסן אשדוד',  roles: ['warehouse'],                     t: 1, done: 'נבדק ונארז, יוצא לאספקה' },
    // after the check the jacuzzi goes out for delivery and is not followed any further (for now)
    { k: 'delivered',  n: 'יצא לאספקה',           loc: 'done', who: '',            roles: [],                                t: 0, done: '' }
  ];
  // stages that were merged on 12 Nov 2026: an order still standing on one is read as standing on the merged stage
  var SCAN_HINT = {
    kit: 'עובר ל"בדרך לברקן" כשהמשרד מסמן במסך "יוצא לברקן" שהקיט הועמס.',
    toBarkan: 'עובר לאיבזור כששלומי מסמן כאן שהאמבטיה והקיט התקבלו בברקן.'
  };
  var J_OLD = { request: 'drawing', kitOrder: 'kit', waitBarkan: 'fitting', pack: 'inspect', ready: 'delivered' };
  var J_OLD_N = { ready: 'מוכן לאספקה', request: 'בקשת אספקה', kitOrder: 'הזמנת קיט למחסן', waitBarkan: 'ממתין לאיבזור בברקן', pack: 'אריזה מחדש' };
  // Spa and swim spa: the 15 stations of the older spa system. Kobi (an admin) signs off the technical review.
  // Cladding is skipped unless the spa stands above ground; "kit sent to Barkan" is skipped when fitting is done in Ashdod.
  var S_STAGES = [
    { k: 'draft',     n: 'טיוטת מכירה',          loc: 'a1',   who: 'משרד',          roles: ['office'],                t: 2, done: 'המפרט מוכן, לבדיקה טכנית' },
    { k: 'tech',      n: 'בדיקה טכנית',          loc: 'a1',   who: 'קובי',          roles: [],                        t: 2, done: 'הבדיקה הטכנית אושרה' },
    // a sold spa waits here until the customer asks for delivery: no clock, no lateness; only then the production chain starts
    // Shlomi in Barkan may ask for the kit himself (Meir, 13/12/2026): for him the button reads "בקשת קיט לספא"
    { k: 'waitReq',   n: 'ממתין לבקשת אספקה',    loc: 'a1',   who: 'משרד / שלומי בברקן', roles: ['office', 'barkan'],    t: 0, wait: true, done: 'הלקוח ביקש אספקה', doneBk: 'בקשת קיט לספא' },
    { k: 'kitList',   n: 'הכנת קיט',             loc: 'a1',   who: 'משרד',          roles: ['office'],                t: 1, done: 'רשימת הקיט הועברה לליקוט' },
    { k: 'picking',   n: 'ליקוט',                loc: 'a1',   who: 'מחסן אשדוד',    roles: ['warehouse'],             t: 1, done: 'הליקוט הסתיים' },
    { k: 'kitSent',   n: 'קיט נשלח לברקן',       loc: 'a1',   who: 'מחסן אשדוד',    roles: ['warehouse'],             t: 1, done: 'הקיט נשלח לברקן' },
    { k: 'shell',     n: 'קליפה',                loc: 'bk',   who: 'מנהל ברקן',     roles: ['barkan'],                t: 3, done: 'הקליפה מוכנה' },
    { k: 'frame',     n: 'גישטל',                loc: 'bk',   who: 'מנהל ברקן',     roles: ['barkan'],                t: 2, done: 'הגישטל מוכן' },
    { k: 'drill',     n: 'קדיחה ושפשוף',         loc: 'bk',   who: 'מנהל ברקן',     roles: ['barkan'],                t: 1, done: 'הקדיחה והשפשוף הסתיימו' },
    { k: 'cladding',  n: 'חיפוי',                loc: 'bk',   who: 'מנהל ברקן',     roles: ['barkan'],                t: 1, done: 'החיפוי הסתיים' },
    { k: 'equip',     n: 'איבזור',               loc: 'bk',   who: 'מנהל ברקן',     roles: ['barkan', 'warehouse'],   t: 2, done: 'האיבזור הסתיים' },
    { k: 'test',      n: 'טסט, ניקיון ואריזה',   loc: 'a2',   who: 'מחסן אשדוד',    roles: ['warehouse'],             t: 1, done: 'עבר טסט, נוקה ונארז' },
    { k: 'ready',     n: 'מוכן למשלוח',          loc: 'a2',   who: 'מחסן אשדוד',    roles: ['warehouse', 'office'],   t: 1, done: 'הועבר לאישור תשלום' },
    { k: 'payment',   n: 'אישור תשלום',          loc: 'a2',   who: 'הנהלת חשבונות', roles: ['office'],                t: 2, done: 'התשלום אושר' },
    { k: 'awaiting',  n: 'ממתין למסירה',         loc: 'a2',   who: 'משרד',          roles: ['office', 'driver'],      t: 3, done: 'נמסר ללקוח' },
    { k: 'delivered', n: 'נמסר',                 loc: 'done', who: '',              roles: [],                        t: 0, done: '' }
  ];
  var S_LOCS = [
    { k: 'a1', n: 'אשדוד · מכירה וקיט',  c: 'var(--ashdod)' },
    { k: 'bk', n: 'ברקן · ייצור',        c: 'var(--barkan)' },
    { k: 'a2', n: 'אשדוד · טסט ומסירה',  c: 'var(--back)' }
  ];
  var J_LOCS = [
    { k: 'a1',   n: 'אשדוד · הכנה',           c: 'var(--ashdod)' },
    { k: 'road', n: 'בדרך במשאית',            c: 'var(--road)' },
    { k: 'bk',   n: 'ברקן',                   c: 'var(--barkan)' },
    { k: 'a2',   n: 'אשדוד · בדיקה',          c: 'var(--back)' }
  ];
  // the two trackers. kitStage: where the office builds the kit list; kitFrom..kitTo: where the frozen list is shown.
  var TRACK = {
    jacuzzi: { stages: J_STAGES, locs: J_LOCS, kitStage: 'kit', kitFrom: 'toBarkan', kitTo: 'fitting', word: "ג'קוזי" },
    spa:     { stages: S_STAGES, locs: S_LOCS, kitStage: 'kitList', kitFrom: 'picking', kitTo: 'equip', word: 'ספא' }
  };
  // shower enclosures: stages, places and the rest in shower.js (window.MTI_SHOWER)
  var SH = window.MTI_SHOWER || null;
  if (SH) TRACK.shower = { stages: SH.stages, locs: SH.locs, kitStage: null, kitFrom: null, kitTo: null, word: 'מקלחון', waitWord: SH.waitWord };
  var TR, STAGES, IDX, LOCS;
  function useTrack(k) { TR = TRACK[k] || TRACK.jacuzzi; STAGES = TR.stages; LOCS = TR.locs; IDX = {}; STAGES.forEach(function (s, i) { IDX[s.k] = i; }); }
  useTrack('jacuzzi');
  var LOCC = { a1: 'var(--ashdod)', a2: 'var(--back)', bk: 'var(--barkan)', road: 'var(--road)', done: 'var(--ok)' };
  if (SH) Object.keys(SH.locc).forEach(function (k) { LOCC[k] = SH.locc[k]; });
  // measurer: Eli, who measures and installs showers; sees and updates the shower tab only
  var ROLES = { admin: 'מנהל', office: 'משרד', warehouse: 'מחסן אשדוד', barkan: 'מנהל ברקן', driver: 'נהג', agent: 'סוכן', measurer: 'מודד מקלחונים', spasales: 'מכירות ספא' };
  // Field agents by name. An agent who should sign in and see only their own orders is also added under Users
  // with the role 'agent' and exactly the same name; new orders are then linked to that account.
  var AGENTS = ['רונן', 'מתן', 'יניב', 'אסתר'];
  // home jacuzzi add-ons, as in the digital catalog (catalog codes; tap sets also carry their ERP item number, TAP_SKU); pictures in img/addons
  var ADD = {
    taps: [['S-41', 'אינטרפוץ 3 דרך'], ['S-42', 'אינטרפוץ 3 דרך (2 חלקים)'], ['S-43', 'אינטרפוץ 4 דרך (3 חלקים)'], ['S-44', 'אינטרפוץ 4 דרך (4 חלקים)']],
    tapFin: [['nickel', 'ניקל'], ['gold', 'זהב'], ['white', 'לבן מט'], ['black', 'שחור מט']],
    // only pillows on brackets are fitted; the vacuum pillows are not offered here
    pillows: [['S-28', 'עם תושבות'], ['S-29', 'עם תושבות'], ['S-113', 'עם תושבות'], ['S-136', 'עם תושבות']],
    pillowColors: [['black', 'שחור'], ['white', 'לבן']],
    waste: [['chrome', 'כרום / ניקל'], ['bronze_red', 'ברונזה אדומה (רוז גולד)'], ['bronze_old', 'ברונזה עתיק (זהב מט)'], ['graphite', 'גרפיט'], ['white_gloss', 'לבן מבריק'], ['white_mat', 'לבן מט'], ['nickel_brushed', 'ניקל מוברש'], ['black_mat', 'שחור מט']]
  };
  // ERP item numbers (מק"ט) of the tap sets by finish, from the Integral item index (S-41 nickel is 41000, the others run 1..4)
  var TAP_SKU = { 'S-41': { nickel: '41000', gold: '41001', white: '41002', black: '41003' }, 'S-42': { nickel: '42001', gold: '42002', white: '42003', black: '42004' },
    'S-43': { nickel: '43001', gold: '43002', white: '43003', black: '43004' }, 'S-44': { nickel: '44001', gold: '44002', white: '44003', black: '44004' } };
  function tapImg(code, fin) { return 'img/addons/' + code + '-' + (fin || 'nickel') + '.jpg'; }
  // the add-on lines of a home jacuzzi order, for the card, the kit and the fitter's sheet
  // the pillow is not a kit part (it goes straight to the fitter); pass noPillow for the kit
  function addonLines(o, noPillow) {
    var out = [], t = pick(ADD.taps, o.tap), pl = noPillow ? '' : pick(ADD.pillows, o.pillow);
    if (t) out.push({ n: 'סט ברזים ' + o.tap + ' ' + t + ' · ' + (pick(ADD.tapFin, o.tapFin) || 'ניקל'), q: 1, sku: (TAP_SKU[o.tap] || {})[o.tapFin || 'nickel'] || '' });
    if (pl) out.push({ n: 'כרית ראש ' + o.pillow + ' ' + pl + (o.pillowColor ? ' · ' + pick(ADD.pillowColors, o.pillowColor) : ''), q: o.pillowQty || 1, sku: '' });
    return out;
  }
  var HOLDS = ['חסר חלק', 'ממתין ללקוח', 'תקלה באמבטיה'];
  var DAYS = ['א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ש'];
  var MODELS = window.MTI_MODELS || [], MODEL = {}; MODELS.forEach(function (m) { MODEL[m.code] = m; });
  // what to show for a stored model code: the model name, plus the size when the model comes in more than one
  var SPA = window.MTI_SPA || { models: [] }, SPA_MODEL = {}; SPA.models.forEach(function (m) { SPA_MODEL[m.id] = m; });
  // the item list for the spa kit's "add" field (spa-kit.js), once per page
  if (window.SpaKit && document.body && !document.getElementById('spaItems')) { var dl = document.createElement('datalist'); dl.id = 'spaItems'; dl.innerHTML = SpaKit.catalog().map(function (x) { return '<option value="' + x.replace(/&/g, '&amp;').replace(/"/g, '&quot;') + '">'; }).join(''); document.body.appendChild(dl); }
  function pick(list, id) { var x = (list || []).find(function (p) { return p[0] === id; }); return x ? x[1] : ''; }
  // the drawing model of a spa: size from the catalog dimensions, the top view from img/spa when there is one
  var SPA_IMG = ['30101', '30200', '30250', '30330', '30401', '30440', '30501', '30570', '30740', '30801', '31101', '31201', '32000', '32034', '32100', '33000', '34300', '34500', '361301'];
  function spaDrawModel(id) {
    var m = SPA_MODEL[id]; if (!m) return null;
    var n = (m.dims.match(/\d+/g) || ['200']).map(Number), w = n[0], h = n[1] || n[0], round = /קוטר/.test(m.dims);
    return { code: id, name: m.name, dims: m.dims, w: w, h: h, shape: round ? 'round' : 'rect', src: SPA_IMG.indexOf(id) > -1 ? 'img/spa/' + id + '.jpg' : null };
  }
  function drawModel(o) { return kindOf(o) === 'spa' ? spaDrawModel(o.model) : MODEL[o.model] || null; }
  // right- or left-handed tub (asymmetric models only): from the drawing
  function sideOf(o) { var m = kindOf(o) === 'jacuzzi' && MODEL[o.model]; if (!m || !m.sides) return ''; var sd = o.sketch && o.sketch.side; return sd === 'R' ? 'ימין' : sd === 'L' ? 'שמאל' : 'צד לא נבחר'; }
  function sideTxt(o) { var sd = sideOf(o); return !sd ? '' : sd === 'צד לא נבחר' ? sd : 'צד ' + sd; }
  function omodel(o) { var sd = sideTxt(o); return mname(o.model) + (sd ? ' · ' + sd : ''); }
  function kindOf(o) { return o && (o.kind === 'spa' || o.kind === 'shower') ? o.kind : 'jacuzzi'; }
  // the word for the finished list: spa delivered, shower installed, jacuzzi out for delivery
  function doneWord(k) { return k === 'spa' ? 'סופקו' : k === 'shower' ? 'הורכבו' : 'יצאו לאספקה'; }
  // stations a given order skips, and where an order stands (fitting in Ashdod counts as Ashdod)
  function skips(s, o) { if (kindOf(o) === 'shower') return SH.skips(s, o); return kindOf(o) === 'spa' && ((s.k === 'cladding' && o.install && o.install !== 'above') || (s.k === 'kitSent' && o.equipLoc === 'ashdod')); }
  function nextStage(o) { for (var j = IDX[o.stage] + 1; j < STAGES.length; j++) if (!skips(STAGES[j], o)) return STAGES[j]; return null; }
  // a tub Barkan says it did not get puts the order back on Ashdod's side until Ashdod marks it sent
  function locOf(s, o) { if (s.k === o.stage && missOpen(o) && !tubSent(o)) return 'a1'; return s.k === 'equip' && o.equipLoc === 'ashdod' ? 'a2' : s.loc; }
  function mname(code) { var sm = SPA_MODEL[code]; if (sm) return sm.name + ' · ' + sm.dims; var m = MODEL[code]; return !m ? (code || '') : m.name ? m.name + ' (' + m.dims + ')' : m.code; }

  var me = null, col = db.collection('orders'), usersCol = db.collection('users'), apCol = db.collection('approvals'), unsub = [], users = [];
  // Serial numbers run on their own: meta/counters.serial holds the next one to hand out.
  var counterRef = db.collection('meta').doc('counters'), FIRST_SERIAL = 9694;
  function pad4(n) { n = String(n); while (n.length < 4) n = '0' + n; return n; }
  var TOKEN = new URLSearchParams(location.search).get('a'), CUST_PAGE = /\/s\.html$/.test(location.pathname);
  var WTOKEN = new URLSearchParams(location.search).get('w'); // a shower customer signing the measuring form (shower-form.js)
  // never hand out a serial that an existing order already carries (covers orders numbered before the counter existed, or by hand)
  function serialFloor() { var m = FIRST_SERIAL; st.all.filter(function (o) { return kindOf(o) === 'jacuzzi'; }).forEach(function (o) { var n = parseInt(o.tubNum, 10); if (n >= m && n < 100000) m = n + 1; }); return m; }
  function showSerial() { var el = $('nTub'); if (el && st.kind === 'jacuzzi' && !el.dataset.manual) el.value = pad4(Math.max(st.nextSerial, serialFloor())); }
  var st = { all: [], orders: [], editId: null, loaded: false, err: '', loc: '', q: '', agent: '', tab: 'open', openId: null, holdFor: null, form: false, usersOpen: false, armed: {}, busy: {}, appr: {}, nextSerial: FIRST_SERIAL };

  function $(id) { return document.getElementById(id); }
  // two trackers on one site: home jacuzzi and spa. The choice is remembered on this computer only.
  try { st.kind = localStorage.getItem('mtiKind'); } catch (e) { st.kind = ''; }
  if (!TRACK[st.kind]) st.kind = 'jacuzzi';
  function pickOrders() { st.orders = st.all.filter(function (o) { return kindOf(o) === st.kind; }); }
  function applyKind() {
    if (me && me.role === 'measurer') st.kind = 'shower'; // Eli sees showers only
    if (spaOnly()) st.kind = 'spa'; // spa sales sees spa only
    useTrack(st.kind); pickOrders();
    document.querySelectorAll('.kind').forEach(function (b) { var on = b.dataset.kind === st.kind; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); b.hidden = !TRACK[b.dataset.kind] || (!!me && me.role === 'measurer' && b.dataset.kind !== 'shower') || (spaOnly() && b.dataset.kind !== 'spa'); });
  }
  document.querySelector('.kinds').addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-kind]'); if (!b || b.dataset.kind === st.kind) return;
    st.kind = b.dataset.kind; try { localStorage.setItem('mtiKind', st.kind); } catch (e) {}
    st.form = false; st.editId = null; st.openId = null; st.loc = ''; st.stageF = ''; st.tab = 'open'; $('form').innerHTML = '';
    applyKind(); render();
  });
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function fmt(iso) { var d = new Date(iso); if (isNaN(d)) return ''; return pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function isWork(d) { return d.getDay() <= 4; }
  function workDays(fromIso, to) {
    var a = new Date(fromIso); if (isNaN(a)) return 0;
    var d = new Date(a.getFullYear(), a.getMonth(), a.getDate()), end = new Date(to.getFullYear(), to.getMonth(), to.getDate()), n = 0, g = 0;
    while (d < end && g++ < 400) { d.setDate(d.getDate() + 1); if (isWork(d)) n++; }
    return n;
  }
  function addWork(from, n) { var d = new Date(from.getFullYear(), from.getMonth(), from.getDate()), g = 0; while (n > 0 && g++ < 400) { d.setDate(d.getDate() + 1); if (isWork(d)) n--; } while (!isWork(d) && g++ < 400) d.setDate(d.getDate() + 1); return d; }
  function info(o, now) {
    var i = IDX[o.stage], unknown = i == null; if (unknown) i = 0; // a stage this screen does not know: it is running an older version
    var s = unknown ? { k: o.stage, n: 'שלב חדש, צריך לרענן את הדף', loc: 'a1', who: '', roles: [], t: 99, done: '' } : STAGES[i], el = workDays(o.stageAt, now), late = s.k !== 'delivered' && !s.wait && el > s.t, rem = Math.max(0, s.t - el);
    for (var j = i + 1; j < STAGES.length; j++) if (!skips(STAGES[j], o)) rem += STAGES[j].t;
    return { i: i, s: s, wait: !!s.wait, loc: locOf(s, o), el: el, late: late, over: el - s.t, eta: addWork(now, rem), hold: !!(o.hold && o.hold.reason), unknown: unknown };
  }
  function dayWord(n) { return n === 0 ? 'מהיום' : n === 1 ? 'יום עבודה אחד' : n + ' ימי עבודה'; }

  // ---------- permissions (screen level; the database rules are the coarse backstop) ----------
  function isAdmin() { return me && me.role === 'admin'; }
  // a shower order may also be deleted by the shower office (test or duplicate orders); jacuzzi and spa only by a manager. Same rule in firestore.rules
  function canDelete(o) { return isAdmin() || (!!me && me.role === 'office' && kindOf(o) === 'shower'); }
  // spa sales (Yochi): office work on spa orders only; she sees only the spa tab and its orders
  function spaOnly() { return !!me && me.role === 'spasales'; }
  function isOffice() { return me && (me.role === 'admin' || me.role === 'office' || me.role === 'spasales'); }
  function canWrite() { return me && me.role !== 'agent'; }
  function doneTxt(stage) { return (me && me.role === 'barkan' && stage.doneBk) || stage.done; }
  // Customer phone: an Israeli mobile, 10 digits starting 05 (Meir, 13/12/2026). Spaces, dashes and +972 are cleaned up.
  // Returns the clean number, '' when empty, or null when it is not a valid mobile.
  function cleanPhone(s) { var d = String(s || '').replace(/\D/g, ''); if (!d) return ''; if (/^972/.test(d)) d = '0' + d.slice(3); return /^05\d{8}$/.test(d) ? d : null; }
  var PHONE_ERR = 'טלפון הלקוח צריך להיות נייד של 10 ספרות שמתחיל ב-05, למשל 0501234567.';
  function canTpl() { return !!(window.SpaTpl && me && isOffice() && SpaTpl.canUse(me.email)); }
  function canAct(stage) { return isAdmin() || (me && stage.roles.indexOf(me.role) > -1); }
  // jacuzzi: drawn until the customer approves; spa: until the technical review is signed off
  function canDraw(o) { return isOffice() && IDX[o.stage] <= (kindOf(o) === 'spa' ? IDX.tech : IDX.approval); }

  // ---------- staying up to date ----------
  // version.json changes with every update of the site. A screen left open notices it and reloads itself when nothing is
  // being typed or drawn; otherwise it shows a bar with a button.
  var newVersion = null;
  function hardReload() { location.replace(location.pathname + '?r=' + encodeURIComponent(newVersion || Date.now()) + (TOKEN ? '&a=' + TOKEN : '')); }
  function busyNow() { var a = document.activeElement, tag = a && a.tagName; return st.form || st.editId || st.usersOpen || !$('sketchView').hidden || (window.SpaTpl && SpaTpl.isOpen()) || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'; }
  function checkVersion() {
    fetch('version.json?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (!j || !j.v || j.v === APP_VERSION) return;
      newVersion = j.v;
      var tried = null; try { tried = sessionStorage.getItem('reloadedFor'); } catch (e) {}
      if (!busyNow() && tried !== j.v) { try { sessionStorage.setItem('reloadedFor', j.v); } catch (e) {} hardReload(); return; }
      var bar = $('updateBar'); if (bar) bar.hidden = false;
    }).catch(function () {});
  }
  if (!TOKEN && !CUST_PAGE && !WTOKEN) { setTimeout(checkVersion, 4000); setInterval(checkVersion, 180000); document.addEventListener('visibilitychange', function () { if (!document.hidden) checkVersion(); }); }

  // ---------- customer link ----------
  // The customer opens index.html?a=<token> without signing in, sees the drawing and approves it or sends a note.
  // approvals/<token> holds a copy of the drawing; the token is the only key to it.
  function newToken() { var a = new Uint8Array(16); crypto.getRandomValues(a); return Array.prototype.map.call(a, function (b) { return (b < 16 ? '0' : '') + b.toString(16); }).join(''); }
  // The customer's link goes to s.html, a copy of the page whose title (what WhatsApp shows in the link preview) is about approving the sketch.
  function custLink(o) { return location.origin + location.pathname.replace(/[^\/]*$/, '') + 's.html?a=' + o.approvalToken; }
  function intlPhone(p) { var d = String(p || '').replace(/\D/g, ''); if (d.indexOf('972') === 0) return d; if (d.charAt(0) === '0') return '972' + d.slice(1); return d; }
  // card title: the store first, then the end customer ("קרמיק דיפו - שמעון")
  // a spa is mostly sold to private customers: the customer first, the store (if any) in brackets
  function titleOf(o) { if (kindOf(o) === 'spa') return (o.customer || o.store || (o.num ? 'הזמנה ' + o.num : 'ללא שם')) + (o.customer && o.store ? ' (' + o.store + ')' : ''); return [o.store, o.customer].filter(Boolean).join(' - ') || (o.num ? 'הזמנה ' + o.num : kindOf(o) === 'shower' && (o.city || o.phone) ? 'מקלחון · ' + (o.city || o.phone) : 'ללא שם'); }
  function custMessage(o) { return 'שלום' + (o.customer ? ' ' + o.customer : '') + ', כאן MTI. מצורפת סקיצת הג\'קוזי שהזמנת' + (o.model ? ' (' + (MODEL[o.model] && MODEL[o.model].name || o.model) + ')' : '') + '. נא לבדוק את הקירות, פריסת הג\'טים ופתח השירות, ולאשר בקישור:\n' + custLink(o); }
  async function customerMode() {
    ['loginView', 'noAccessView', 'appView'].forEach(function (v) { $(v).hidden = true; });
    $('custView').hidden = false; document.title = 'MTI · אישור סקיצה לג\'קוזי';
    function msg(s) { $('custMsg').hidden = false; $('custMsg').textContent = s; $('custSub').textContent = ''; }
    if (!/^[a-f0-9]{32}$/.test(TOKEN)) { msg('הקישור אינו תקף. אפשר לבקש מ-MTI קישור חדש.'); return; }
    var ref = apCol.doc(TOKEN), d;
    try { var snap = await ref.get(); d = snap.exists ? snap.data() : null; } catch (e) { msg('לא הצלחנו לטעון את הסקיצה. בדקו את החיבור ונסו שוב.'); return; }
    var model = d && MODEL[d.model];
    if (!d || !model || !d.sketch) { msg('הקישור אינו תקף. אפשר לבקש מ-MTI קישור חדש.'); return; }
    if (d.status === 'draft') { msg('הסקיצה עדיין בהכנה. נשלח קישור כשתהיה מוכנה.'); return; }
    $('custSub').textContent = [d.customer, (model.name || model.code) + ' · ' + model.dims + ' ס"מ', d.system].filter(Boolean).join(' · ');
    Sketch.open($('custSketch'), { model: model, system: d.system, data: d.sketch, readOnly: true, customer: true,
      readOnlyNote: 'בדקו את הקירות, פריסת הג\'טים ופתח השירות.' });
    var box = $('custApprove'); box.hidden = false;
    function done(status, name, at) {
      box.innerHTML = status === 'approved'
        ? '<div class="stamp">הסקיצה אושרה' + (name ? ' על ידי ' + esc(name) : '') + (at ? ' · ' + fmt(at) : '') + '<br>תודה! מתחילים בהכנה.</div>'
        : '<div class="issue warn">ההערה שלך התקבלה. נעדכן את הסקיצה ונשלח קישור חדש.</div>';
    }
    if (d.status !== 'pending') { done(d.status, d.answeredName, d.answeredAt); return; }
    box.innerHTML = '<h2 style="margin:0">אישור הסקיצה</h2><div>אחרי האישור מתחילים בהכנת הג\'קוזי לפי הסקיצה הזו.</div>' +
      '<label class="f" for="cName">שם המאשר/ת<input id="cName" autocomplete="name"></label>' +
      '<button class="btn primary big" type="button" id="cOk">אני מאשר/ת את הסקיצה</button>' +
      '<label class="f" for="cNote">משהו לא נכון? כתבו מה צריך לשנות<textarea id="cNote" rows="3"></textarea></label>' +
      '<button class="btn" type="button" id="cChange">שליחת בקשה לשינוי</button><div id="cErr" style="color:var(--bad)"></div>';
    $('cName').value = d.customer || '';
    async function answer(status) {
      var name = $('cName').value.trim().slice(0, 80), note = $('cNote').value.trim().slice(0, 1000), at = new Date().toISOString();
      if (status === 'approved' && !name) { $('cErr').textContent = 'נא לכתוב את שם המאשר/ת.'; return; }
      if (status === 'changes' && !note) { $('cErr').textContent = 'נא לכתוב מה צריך לשנות.'; return; }
      $('cOk').disabled = $('cChange').disabled = true;
      try { await ref.update({ status: status, answeredAt: at, answeredName: name, comment: status === 'changes' ? note : '' }); done(status, name, at); }
      catch (e) { $('cOk').disabled = $('cChange').disabled = false; $('cErr').textContent = 'השליחה לא הצליחה. ייתכן שהסקיצה כבר אושרה או השתנתה. רעננו את הדף ונסו שוב.'; }
    }
    $('cOk').addEventListener('click', function () { answer('approved'); });
    $('cChange').addEventListener('click', function () { answer('changes'); });
  }
  if (WTOKEN && SH && SH.customerPage) { SH.customerPage(WTOKEN, db); return; }
  if (TOKEN || CUST_PAGE) { customerMode(); return; }

  // ---------- sign-in ----------
  function anonScan(arg) {
    var s = parseScan('?scan=' + arg), n = new URLSearchParams(location.search).get('n');
    try { history.replaceState(null, '', location.pathname); } catch (e) {}
    show('scanView');
    var box = $('scanResult');
    if (!s) { box.className = 'scanres bad'; box.innerHTML = '<b>קוד לא מוכר</b><p>זו לא מדבקה של המערכת.</p>'; return; }
    var what = (s.p === 'kit' ? 'קיט' : 'אמבטיה') + (n ? ' ' + esc(n) : '');
    box.className = 'scanres'; box.innerHTML = '<b>שומר…</b>';
    scanQ.add({ o: s.id, p: s.p, at: firebase.firestore.FieldValue.serverTimestamp(), done: false }).then(function () {
      box.className = 'scanres ok'; box.innerHTML = '<div class="big">✓</div><b>' + what + '</b><p>הסריקה נרשמה במערכת.</p><p class="who">אפשר לסגור את הדף ולסרוק את המדבקה הבאה.</p>';
      try { var C = window.AudioContext || window.webkitAudioContext, ac = new C(), os = ac.createOscillator(); os.frequency.value = 1200; os.connect(ac.destination); os.start(); os.stop(ac.currentTime + 0.12); } catch (e) {}
    }, function () { box.className = 'scanres bad'; box.innerHTML = '<b>הסריקה לא נשמרה</b><p>בדקו שיש אינטרנט ונסו לסרוק שוב.</p>'; });
  }
  function show(view) { ['loginView', 'noAccessView', 'appView', 'scanView'].forEach(function (v) { $(v).hidden = v !== view; }); }
  $('scanLoginBtn').addEventListener('click', function () { show('loginView'); $('loginBtn').click(); });
  // Inside our Android app (android/): Google does not allow its web sign-in in an app, so the phone's own account picker is used and hands us a Google token
  var APP = window.MTIApp || null, WEB_CLIENT = '78905589092-824ak4jm83sjvrrlm6f4mupqh3r6cd14.apps.googleusercontent.com';
  if (APP) {
    window.print = function () { APP.print(document.title); };
    window.MTISignedIn = function (t) { auth.signInWithCredential(firebase.auth.GoogleAuthProvider.credential(t)).catch(function () { $('loginErr').textContent = 'הכניסה לא הצליחה. נסו שוב.'; }); };
    window.MTISignFailed = function (c) { if (c !== 'cancel') $('loginErr').textContent = 'הכניסה עם Google לא הצליחה בטלפון הזה (' + c + ').'; };
  }
  // the phone's Back button in the app: closes the top thing that is open. false: nothing is open, so the app goes to the background
  window.MTIBack = function () {
    var vis = function (sel) { return [].filter.call(document.querySelectorAll(sel), function (e) { return e.offsetParent || e.getClientRects().length; })[0]; };
    var b = vis('#confirmBox [data-cf="0"]') || vis('[data-tp="list"]') || vis('[data-tp="close"]') || vis('#skClose') || vis('[data-wfclose]') || vis('[data-scan="close"]');
    if (b) { b.click(); return true; }
    if (st.form || st.editId) { ask('לצאת מהטופס?', '<p>מה שלא נשמר יימחק.</p>', 'יציאה', true).then(function (ok) { if (ok) { st.form = false; st.editId = null; render(); } }); return true; }
    if (st.usersOpen || st.shipOpen || st.openId) { st.usersOpen = st.shipOpen = false; st.openId = null; render(); return true; }
    return false;
  };
  $('loginBtn').addEventListener('click', async function () {
    $('loginErr').textContent = '';
    if (APP) { APP.signIn(WEB_CLIENT); return; }
    var provider = new firebase.auth.GoogleAuthProvider(); provider.setCustomParameters({ prompt: 'select_account' });
    try { await auth.signInWithPopup(provider); }
    catch (e) {
      if (e && (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment')) { try { await auth.signInWithRedirect(provider); return; } catch (e2) {} }
      if (e && (e.code === 'auth/popup-closed-by-user' || e.code === 'auth/cancelled-popup-request')) return;
      $('loginErr').textContent = 'הכניסה לא הצליחה. נסו שוב.';
    }
  });
  function logout() { unsub.forEach(function (u) { u(); }); unsub = []; me = null; if (APP) APP.signOut(); auth.signOut(); }
  $('scanBtn').addEventListener('click', function () { openScanner(); });
  $('loadListBtn').addEventListener('click', printLoadList);
  $('shipBtn').addEventListener('click', function () { st.shipOpen = !st.shipOpen; st.form = false; st.usersOpen = false; render(); if (st.shipOpen) window.scrollTo({ top: 0, behavior: 'smooth' }); });
  $('shipPanel').addEventListener('change', function (ev) { var c = ev.target.closest('input[data-ship]'); if (!c) return; st.ship = st.ship || {}; var x = st.ship[c.dataset.ship] || (st.ship[c.dataset.ship] = {}); x[c.dataset.part] = c.checked;
    var n = 0; Object.keys(st.ship).forEach(function (k) { n += (st.ship[k].tub ? 1 : 0) + (st.ship[k].kit ? 1 : 0); }); var g = $('shipPanel').querySelector('[data-shipgo]'); if (g) { g.disabled = !n; g.textContent = 'הועמס, יצא לברקן' + (n ? ' (' + n + ')' : ''); } });
  $('shipPanel').addEventListener('click', function (ev) { var b = ev.target.closest('button'); if (!b) return; var o;
    if (b.dataset.shipclose) { st.shipOpen = false; render(); }
    else if (b.dataset.shipgo) shipGo();
    else if (b.dataset.shiplist) printLoadList();
    else if (b.dataset.rcv) onAct(ev);
    else if (b.dataset.kitready && (o = find(b.dataset.kitready))) write(o.id, function () { return col.doc(o.id).update({ kitReady: { at: new Date().toISOString(), by: me.email, byName: me.name || me.email } }); });
  });
  $('logoutBtn').addEventListener('click', logout); $('logoutBtn2').addEventListener('click', logout);

  auth.onAuthStateChanged(async function (u) {
    unsub.forEach(function (x) { x(); }); unsub = []; me = null;
    if (!u) { if (SCAN_ARG && !st.scanDone) { st.scanDone = true; anonScan(SCAN_ARG); return; } show('loginView'); return; }
    var email = (u.email || '').toLowerCase(), ref = usersCol.doc(email);
    try {
      var snap = await ref.get();
      if (!snap.exists) {
        // First sign-in of the owner creates their admin record; the rules refuse this for everyone else.
        await ref.set({ role: 'admin', name: u.displayName || '', createdAt: new Date().toISOString() });
        snap = await ref.get();
      }
      me = Object.assign({ email: email }, snap.data());
    } catch (e) { $('noAccessEmail').textContent = email; show('noAccessView'); return; }
    if (!ROLES[me.role]) { $('noAccessEmail').textContent = email; show('noAccessView'); return; }
    start();
  });

  function start() {
    st.loaded = false; st.err = ''; st.orders = []; st.all = [];
    show('appView');
    $('whoami').textContent = (me.name || me.email) + ' · ' + ROLES[me.role];
    var q = me.role === 'agent' ? col.where('agentEmail', '==', me.email) : spaOnly() ? col.where('kind', '==', 'spa') : col;
    unsub.push(q.onSnapshot(function (snap) {
      st.loaded = true; st.all = snap.docs.map(function (d) { var o = Object.assign({}, d.data()); o.id = d.id; if (kindOf(o) === 'jacuzzi' && J_OLD[o.stage]) { var ns = J_OLD[o.stage]; if (isOffice()) col.doc(o.id).update({ stage: ns }).catch(function () {}); o.stage = ns; } return o; }); relearn(); pickOrders(); render();
      if (SCAN_ARG && !st.scanDone) { st.scanDone = true; try { history.replaceState(null, '', location.pathname); } catch (e) {} handleScan(SCAN_ARG); }
    }, function () { st.err = 'לא הצלחנו לטעון את ההזמנות. בדקו את החיבור ופתחו שוב.'; render(); }));
    if (me.role !== 'agent' && !spaOnly()) unsub.push(apCol.where('status', 'in', ['approved', 'changes']).onSnapshot(function (snap) {
      st.appr = {}; st.apprAll = []; snap.docs.forEach(function (d) { var a = d.data(); a.token = d.id; if (a.orderId) { st.appr[a.orderId] = a; st.apprAll.push(a); } });
      if (isOffice()) snap.docs.forEach(function (d) { var a = d.data(); if (a.status === 'approved' && a.orderId) autoApprove(a.orderId, d.id, a); });
      render();
    }, function () {}));
    if (me.role !== 'agent' && !spaOnly()) unsub.push(scanQ.where('done', '==', false).onSnapshot(function (snap) { if (st.loaded) processQueue(snap); else setTimeout(function () { processQueue(snap); }, 2500); }, function () {}));
    if (me.role !== 'agent' && window.SpaKit) unsub.push(db.collection('meta').where('type', '==', 'spakit').onSnapshot(function (s) { st.kitMeta = s.docs.map(function (d) { return d.data(); }); relearn(); render(); }, function () {}));
    if (canTpl()) unsub.push(db.collection('meta').where('type', '==', 'spasketch').onSnapshot(function (s) { SpaTpl.setSaved(s.docs.map(function (d) { return d.data(); })); }, function () {}), db.collection('meta').doc('spadrill').onSnapshot(function (s) { SpaTpl.setDrill(s.exists ? s.data().d : {}); }, function () {}));
    if (isOffice() && !spaOnly()) unsub.push(counterRef.onSnapshot(function (s) { var d = s.exists ? s.data() : null; st.nextSerial = d && d.serial ? d.serial : FIRST_SERIAL; showSerial(); }, function () {}));
    if (SH && !spaOnly()) SH.onStart();
    // the Barkan orders in Integral: requests and the office computer that prepares and sends them (barkan/worker.py)
    if (isOffice() && !spaOnly()) {
      unsub.push(db.collection('erpOrders').onSnapshot(function (s) { st.erp = {}; s.docs.forEach(function (d) { st.erp[d.id] = d.data(); }); render(); }, function () {}));
      unsub.push(db.collection('meta').doc('erpOffice').onSnapshot(function (s) { st.erpOffice = s.exists ? s.data() : null; render(); }, function () {}));
    }
    if (isOffice() && !spaOnly()) unsub.push(usersCol.onSnapshot(function (snap) { users = snap.docs.map(function (d) { return Object.assign({ email: d.id }, d.data()); }); st.usersDirty = true; render(); }, function () {}));
    render();
  }

  // ---------- rendering ----------
  function visible(now) {
    var q = st.q.trim().toLowerCase();
    return st.orders.filter(function (o) {
      var del = o.stage === 'delivered', wt = !!(STAGES[IDX[o.stage]] || {}).wait;
      if (st.tab === 'done' ? !del : st.tab === 'wait' ? !wt : (del || wt)) return false;
      if (st.loc && locOf(STAGES[IDX[o.stage] || 0], o) !== st.loc) return false;
      if (st.agent && (o.agent || '') !== st.agent) return false;
      if (st.stageF && o.stage !== st.stageF) return false;
      if (q && [o.customer, o.num, o.tubNum, o.model, o.agent, o.store, o.city, o.address, o.phone].join(' ').toLowerCase().indexOf(q) < 0) return false;
      return true;
    }).map(function (o) { return { o: o, f: info(o, now) }; }).sort(function (a, b) {
      if (st.tab !== 'open') return String(b.o.stageAt).localeCompare(String(a.o.stageAt));
      return (!!b.o.urgent - !!a.o.urgent) || (b.f.hold - a.f.hold) || (b.f.late - a.f.late) || (b.f.over - a.f.over) || (b.f.i - a.f.i);
    });
  }
  function renderTiles(now) {
    var open = st.orders.filter(function (o) { return o.stage !== 'delivered'; });
    $('tiles').style.gridTemplateColumns = LOCS.length === 3 ? 'repeat(3, 1fr)' : ''; $('tiles').innerHTML = LOCS.map(function (L) {
      var here = open.filter(function (o) { return locOf(STAGES[IDX[o.stage] || 0], o) === L.k; });
      var bad = here.filter(function (o) { var f = info(o, now); return f.late || f.hold; }).length;
      return '<button class="tile" type="button" data-loc="' + L.k + '" aria-pressed="' + (st.loc === L.k) + '" style="--tc:' + L.c + '"><span class="n">' + here.length + '</span><span class="l">' + L.n + '</span><span class="late">' + (bad ? bad + ' מתעכבות' : '') + '</span></button>';
    }).join('');
  }
  function renderFilters() {
    var agents = {}; if (st.kind !== 'spa') st.orders.forEach(function (o) { if (o.agent) agents[o.agent] = 1; });
    // stage filter: every stage with how many open orders stand in it, grouped by where the tub is
    var stSel = $('stageSel'), open = st.orders.filter(function (o) { return o.stage !== 'delivered'; }), cnt = {};
    open.forEach(function (o) { cnt[o.stage] = (cnt[o.stage] || 0) + 1; });
    if (st.stageF && !IDX.hasOwnProperty(st.stageF)) st.stageF = '';
    // a location itself can be chosen too ("loc:<key>"), then each of its stages, indented under it
    var locCnt = {}; open.forEach(function (o) { var k = locOf(STAGES[IDX[o.stage] || 0], o); locCnt[k] = (locCnt[k] || 0) + 1; });
    stSel.innerHTML = '<option value="">כל השלבים (' + open.length + ')</option>' + LOCS.map(function (L) {
      return '<option value="loc:' + L.k + '">■ ' + esc(L.n) + ' · הכול (' + (locCnt[L.k] || 0) + ')</option>' +
        STAGES.filter(function (x) { return x.loc === L.k; }).map(function (x) { return '<option value="' + x.k + '">\u00a0\u00a0\u00a0\u00a0' + esc(x.n) + ' (' + (cnt[x.k] || 0) + ')</option>'; }).join('');
    }).join('');
    stSel.value = st.stageF || (st.loc ? 'loc:' + st.loc : '');
    var sel = $('agentSel'), keys = Object.keys(agents).sort();
    sel.hidden = me.role === 'agent' || !keys.length;
    sel.innerHTML = '<option value="">כל הסוכנים</option>' + keys.map(function (a) { return '<option value="' + esc(a) + '">' + esc(a) + '</option>'; }).join('');
    if (keys.indexOf(st.agent) < 0) st.agent = ''; sel.value = st.agent;
    var nDel = st.orders.filter(function (o) { return o.stage === 'delivered'; }).length, nWait = st.orders.filter(function (o) { return !!(STAGES[IDX[o.stage]] || {}).wait; }).length;
    if (st.tab === 'wait' && !STAGES.some(function (x) { return x.wait; })) st.tab = 'open';
    $('tabs').innerHTML =
      '<button class="btn small' + (st.tab === 'open' ? ' primary' : '') + '" type="button" data-tab="open">פתוחות (' + (st.orders.length - nDel - nWait) + ')</button>' +
      (STAGES.some(function (x) { return x.wait; }) ? '<button class="btn small' + (st.tab === 'wait' ? ' primary' : '') + '" type="button" data-tab="wait">' + (TR.waitWord || 'נמכרו, ממתינים לבקשת אספקה') + ' (' + nWait + ')</button>' : '') +
      '<button class="btn small' + (st.tab === 'done' ? ' primary' : '') + '" type="button" data-tab="done">' + doneWord(st.kind) + ' (' + nDel + ')</button>' +
      (st.loc || st.stageF ? '<button class="btn small" type="button" data-loc-clear="1">הצג הכול</button>' : '');
  }
  // where the tub is at a stage: a1 still in Ashdod, bk in Barkan, a2 back in Ashdod; a truck ride counts as its destination
  function phaseOf(k, o) { var j = IDX[k], s = STAGES[j]; while (s && s.loc === 'road' && STAGES[j + 1]) s = STAGES[++j]; return s ? locOf(s, o) : 'a1'; }
  function stepsBar(o) {
    var list = STAGES.filter(function (s) { return s.k !== 'delivered' && !skips(s, o); }), cur = list.findIndex(function (s) { return s.k === o.stage; });
    return '<div class="steps" aria-hidden="true">' + list.map(function (s, j) { return '<i class="' + (j < cur ? 'd' : j === cur ? 'c' : '') + '" style="--pc:' + LOCC[phaseOf(s.k, o)] + '"></i>'; }).join('') + '</div>';
  }
  // On a wide screen the list stays on the right and the chosen order opens in a side panel on the left;
  // on a phone the card opens in place.
  var wideMq = window.matchMedia ? window.matchMedia('(min-width: 1000px)') : null, WIDE = !!(wideMq && wideMq.matches);
  if (wideMq) { var onWide = function (e) { WIDE = e.matches; render(); }; if (wideMq.addEventListener) wideMq.addEventListener('change', onWide); else if (wideMq.addListener) wideMq.addListener(onWide); }
  function cardHtml(x) {
    var o = x.o, f = x.f, del = o.stage === 'delivered', open = st.openId === o.id;
    var h = '<div class="card' + (f.hold ? ' hold' : f.late ? ' late' : '') + (open && WIDE ? ' sel' : '') + '" style="--lc:' + LOCC[f.loc] + '"><button type="button" data-open="' + esc(o.id) + '" aria-expanded="' + open + '">' + summaryHtml(o, f) + '</button>';
    if (open && !WIDE) h += detailHtml(o, f);
    return h + '</div>';
  }
  function summaryHtml(o, f) {
    var del = o.stage === 'delivered';
    var chips = kindOf(o) === 'jacuzzi' && o.stage === 'toBarkan' && rcvChip(o) ? '' : '<span class="chip' + (del ? ' ok' : '') + '">' + f.s.n + '</span>';
    if (f.hold) chips += '<span class="chip hold">מעוכב: ' + esc(o.hold.reason) + '</span>';
    else if (f.late) chips += '<span class="chip late">חריגה של ' + dayWord(f.over) + '</span>';
    var ca = custAnswer(o);
    if (ca && ca.status === 'changes') chips += '<span class="chip hold">הלקוח ביקש שינוי</span>';
    else if (o.stage === 'approval' && o.approvalSentAt) chips += '<span class="chip">נשלח ללקוח</span>';
    chips += rcvChip(o) + urgentChips(o);
    if (o.deliveryReq && o.deliveryReq.date && !del) chips += '<span class="chip">הלקוח ביקש אספקה ל-' + esc(dmy(o.deliveryReq.date)) + '</span>';
    if (kindOf(o) === 'shower') chips += SH.chips(o);
    var eta = kindOf(o) === 'shower' ? SH.etaText(o, { hold: f.hold, wait: f.wait, days: dayWord(f.el) }, 'יום ' + DAYS[f.eta.getDay()] + "' " + pad(f.eta.getDate()) + '/' + pad(f.eta.getMonth() + 1))
      : del ? (kindOf(o) === 'spa' ? 'סופק ב-' : 'יצא לאספקה ב-') + fmt(o.stageAt) : f.hold ? 'אספקה צפויה: לא ידוע עד שהעיכוב יוסר' : f.wait ? 'נמכר לפני ' + dayWord(f.el) + ' · הייצור מתחיל כשהלקוח מבקש אספקה'
      : 'בשלב הזה ' + dayWord(f.el) + ' · אספקה צפויה יום ' + DAYS[f.eta.getDay()] + "' " + pad(f.eta.getDate()) + '/' + pad(f.eta.getMonth() + 1);
    var meta = (kindOf(o) === 'shower' ? SH.metaOf(o) : kindOf(o) === 'spa' ? [mname(o.model), o.equipName, o.acrylic ? 'אקריל ' + pick(SPA.acrylics, o.acrylic) : '', o.cabinet ? 'חיפוי ' + pick(SPA.cabinets, o.cabinet) : '']
      : [omodel(o), o.system, o.panel ? 'כולל פאנל' : '', o.agent ? 'סוכן: ' + o.agent : '']).filter(Boolean).map(esc).join(' · ');
    return '<div class="c-top"><span class="c-cust">' + esc(titleOf(o)) + '</span><span class="c-num">' + [o.tubNum ? serLbl(o) + ' ' + esc(o.tubNum) : '', o.num ? 'הזמנה ' + esc(o.num) : ''].filter(Boolean).join(' · ') + (spaNoMissing(o) ? ' <span class="chip late">חסר מספר ספא</span>' : '') + '</span></div>' +
      (meta ? '<div class="c-meta">' + meta + '</div>' : '') + '<div class="c-stage">' + chips + '</div>' + (del ? '' : stepsBar(o)) + '<div class="c-eta">' + eta + '</div>';
  }
  function renderSide(now) {
    var box = $('side');
    if (!WIDE) { box.hidden = true; box.innerHTML = ''; return; }
    box.hidden = false;
    var o = st.openId && find(st.openId);
    if (!o) { box.className = 'card side empty'; box.style.removeProperty('--lc'); box.innerHTML = '<div class="state">' + (st.orders.length ? 'בוחרים הזמנה מהרשימה כדי לראות כאן את הפרטים.' : '') + '</div>'; return; }
    var f = info(o, now);
    box.className = 'card side' + (f.hold ? ' hold' : f.late ? ' late' : ''); box.style.setProperty('--lc', LOCC[f.loc]);
    box.innerHTML = '<div class="side-head">' + summaryHtml(o, f) + '<button class="btn small" type="button" data-open="' + esc(o.id) + '">סגירה</button></div>' + detailHtml(o, f);
  }
  function detailHtml(o, f) {
    var id = esc(o.id), busy = st.busy[o.id] ? ' disabled' : '', del = o.stage === 'delivered', h = '<div class="detail">';
    if (o.notes) h += '<div class="notes">' + esc(o.notes) + '</div>';
    if (kindOf(o) === 'spa') h += spaSpec(o) + laterHtml(o);
    else if (kindOf(o) === 'shower') h += SH.specHtml(o) + serviceHtml(o);
    else { var al = addonLines(o).map(function (x) { return x.n + (x.q > 1 ? ' ×' + x.q : ''); }); if (o.waste && o.waste !== 'chrome') al.push('אביק ' + pick(ADD.waste, o.waste)); if (al.length) h += '<dl class="spec"><dt>תוספות</dt><dd>' + al.map(esc).join('<br>') + '</dd></dl>'; }
    if (isOffice() && !del) h += '<button class="btn" type="button" data-edit="' + id + '">עריכת פרטי ההזמנה</button>';
    h += urgentHtml(o);
    if (canWrite() && kindOf(o) !== 'shower') h += '<div class="row tubrow"><label for="tn-' + id + '">' + (kindOf(o) === 'spa' ? 'ספא מס\'' : 'מספר סידורי') + '</label><input id="tn-' + id + '"' + (spaNoMissing(o) ? ' class="miss" placeholder="חסר מספר ספא"' : '') + ' inputmode="numeric" maxlength="' + (kindOf(o) === 'spa' ? 8 : 4) + '" autocomplete="off" value="' + esc(o.tubNum || '') + '"><button class="btn small" type="button" data-savetub="' + id + '">שמור</button></div>';
    if (drawModel(o)) h += '<button class="btn" type="button" data-sketch="' + id + '">' + (o.sketch ? (canDraw(o) ? 'עריכת השרטוט' : 'צפייה בשרטוט') : (canDraw(o) ? 'יצירת שרטוט' : 'אין עדיין שרטוט')) + '</button>';
    if (drawModel(o) && o.sketch && me.role !== 'agent') h += '<button class="btn" type="button" data-skprint="' + id + '">הדפסת סקיצה למאבזר</button>';
    if (kindOf(o) === 'jacuzzi' && canWrite() && me.role !== 'driver' && !del) h += '<div class="row stkrow"><span>מדבקות QR:</span><button class="btn small" type="button" data-stk="' + id + '" data-parts="tub,kit">אמבטיה + קיט (4)</button><button class="btn small" type="button" data-stk="' + id + '" data-parts="tub">רק אמבטיה</button><button class="btn small" type="button" data-stk="' + id + '" data-parts="kit">רק קיט (3)</button></div>';
    h += sendBox(o, '');
    if (f.unknown) return h + '<div class="issue warn">המסך הזה פועל בגרסה ישנה ולא מכיר את השלב של ההזמנה. <button class="btn small" type="button" data-reload="1">רענון</button></div></div>';
    if (!del) h += kitHtml(o, f);
    h += erpHtml(o);
    h += rcvHtml(o);
    if (!del && canWrite()) {
      h += '<div class="who">מי מעדכן עכשיו: ' + (missOpen(o) && !tubSent(o) ? 'משרד / מחסן אשדוד: לשלוח את האמבטיה לברקן' : f.s.who) + '</div>';
      if (f.hold) h += '<button class="btn primary big" type="button" data-unhold="' + id + '"' + busy + '>העיכוב הוסר, ממשיכים</button>';
      else {
        // jacuzzi stages that only a sticker scan closes: no button, just say what moves it on
        var scanHint = (kindOf(o) === 'jacuzzi' && SCAN_HINT[f.s.k]) || f.s.hint; // a shower measurement closes only from Eli's form
        if (scanHint && !(f.s.k === 'toBarkan' && o.rcvTub && o.rcvKit)) h += '<div class="scanhint">' + (f.s.hint ? '⏳ ' : '📷 ') + scanHint + '</div>';
        else if (canAct(f.s)) {
          var blockTxt = '';
          if (f.s.k === TR.kitStage && !kitNow(o).length) blockTxt = 'הרשימה ריקה. מוסיפים לפחות פריט אחד.';
          if (kindOf(o) === 'spa' && f.s.k === 'picking' && !o.equipLoc) blockTxt = 'לפני שהקיט יוצא בוחרים מקום איבזור (למעלה בכרטיס).';
          if (f.s.k === 'approval' && MODEL[o.model]) { if (!o.sketch) blockTxt = 'אי אפשר לאשר לפני שיש שרטוט.'; else if (o.sketchBlocking) blockTxt = 'בשרטוט יש בעיה מסומנת באדום. צריך לתקן לפני אישור.'; }
          h += '<button class="btn primary big" type="button" data-next="' + id + '"' + (busy || (blockTxt ? ' disabled' : '')) + '>' + doneTxt(f.s) + (f.s.k === 'inspect' && o.panel ? ' (כולל פאנל)' : '') + '</button>';
          if (blockTxt) h += '<div class="who">' + blockTxt + '</div>';
          // the customer already approved a drawing with the order (e.g. through the store): skip sending it for approval
          if (kindOf(o) === 'jacuzzi' && IDX[o.stage] <= IDX.approval) {
            var skipBlock = o.sketch && o.sketchBlocking;
            h += '<button class="btn" type="button" data-skipappr="' + id + '"' + (busy || (skipBlock ? ' disabled' : '')) + '>' + 'דילוג על אישור הלקוח (יש סקיצה מאושרת בהזמנה)' + '</button>';
            if (skipBlock) h += '<div class="who">בשרטוט יש בעיה מסומנת באדום. מתקנים לפני שמדלגים.</div>';
            else if (!o.sketch && drawModel(o)) h += '<div class="who">אין עדיין שרטוט במערכת: אחרי הדילוג רשימת הקיט לא תיגזר משרטוט, ומוסיפים פריטים ידנית.</div>';
          }
          if (f.s.k === 'inspect') h += '<button class="btn danger" type="button" data-fail="' + id + '"' + busy + '>' + 'הבדיקה נכשלה, חוזר לברקן' + '</button>';
        }
        if (st.holdFor === o.id) {
          h += '<div class="holdbox"><strong>מה מעכב?</strong><div class="row">' + (kindOf(o) === 'shower' ? SH.holds : HOLDS).map(function (r) { return '<button class="btn small" type="button" data-hold="' + id + '" data-reason="' + r + '">' + r + '</button>'; }).join('') + '</div>' +
            '<div class="row" style="flex-wrap:nowrap"><input id="holdTxt" placeholder="סיבה אחרת" autocomplete="off" aria-label="סיבה אחרת"><button class="btn small" type="button" data-hold="' + id + '">שמור</button></div></div>';
        } else h += '<button class="btn" type="button" data-holdopen="' + id + '"' + busy + '>דיווח על עיכוב</button>';
      }
    }
    h += '<div><h2 style="margin-bottom:6px">מה קרה עד עכשיו</h2><ul class="tl">' + (o.history || []).map(function (e) {
      var s = STAGES[IDX[e.s]] || { n: J_OLD_N[e.s] || e.s };
      return '<li><time>' + fmt(e.at) + '</time><span>' + esc(s.n) + (e.byName ? ' · ' + esc(e.byName) : '') + (e.note ? ' · <span class="note">' + esc(e.note) + '</span>' : '') + '</span></li>';
    }).join('') + '</ul></div>';
    var tools = '';
    if (isOffice() && (o.history || []).length > 1) tools += '<button class="btn small" type="button" data-undo="' + id + '"' + busy + '>' + 'חזרה שלב אחד' + '</button>';
    if (canDelete(o)) tools += '<button class="btn small danger" type="button" data-del="' + id + '"' + busy + '>' + 'מחיקת ההזמנה' + '</button>';
    if (tools) h += '<div class="row">' + tools + '</div>';
    return h + '</div>';
  }
  function renderList(now) {
    var box = $('list');
    if (st.err) { box.innerHTML = '<div class="state">' + esc(st.err) + '</div>'; return; }
    if (!st.loaded) { box.innerHTML = '<div class="state">טוען הזמנות…</div>'; return; }
    if (!st.orders.length) { box.innerHTML = '<div class="state">עדיין אין הזמנות במעקב.' + (isOffice() ? '<br>לוחצים על "+ הזמנה חדשה" כדי להוסיף את הראשונה.' : '') + '</div>'; return; }
    var rows = visible(now);
    box.innerHTML = rows.length ? rows.map(cardHtml).join('') : '<div class="state">אין הזמנות שמתאימות לסינון.</div>';
  }
  // One form for a new order and for changing an existing one (st.editId), in the fields of the current tracker.
  function opts(list, cur, empty) { return (empty != null ? '<option value="">' + empty + '</option>' : '') + list.map(function (p) { return '<option value="' + esc(p[0]) + '"' + (p[0] === cur ? ' selected' : '') + '>' + esc(p[1]) + '</option>'; }).join(''); }
  function fSel(id, label, list, cur, empty, cls) { return '<label' + (cls ? ' class="' + cls + '"' : '') + ' for="' + id + '">' + label + '<select id="' + id + '">' + opts(list, cur, empty) + '</select></label>'; }
  function fInp(id, label, val, attrs) { return '<label for="' + id + '">' + label + '<input id="' + id + '" autocomplete="off" value="' + esc(val || '') + '"' + (attrs || '') + '></label>'; }
  function fChk(id, label, on) { return '<label class="chk" for="' + id + '"><input id="' + id + '" type="checkbox"' + (on ? ' checked' : '') + '>' + label + '</label>'; }
  // ozone is standard except in Urban and Silver: there the box is the upgrade, elsewhere it shows as included
  function ozoneChk(equipName, on) { return window.SpaKit && equipName && SpaKit.ozoneStd({ equipName: equipName }) ? '<label class="chk"><input type="checkbox" checked disabled> אוזון (כלול)</label>' : fChk('nOzone', 'אוזון (שדרוג)', on); }
  function equipOpts(modelId, cur) { var m = SPA_MODEL[modelId]; return opts(m ? m.equip.map(function (e) { return [e[1], e[1] + (e[0] ? ' · מק"ט ' + e[0] : '')]; }) : [], cur, m ? 'בחירת איבזור' : 'בוחרים קודם דגם'); }
  // picture choices: a hidden field holds the value, the buttons set it
  function pickRow(field, cur, items) {
    return '<input type="hidden" id="' + field + '" value="' + esc(cur || '') + '"><div class="pick" data-for="' + field + '">' +
      '<button type="button" data-val=""' + (cur ? '' : ' class="on"') + '><span class="none">ללא</span></button>' +
      items.map(function (it) { return '<button type="button" data-val="' + esc(it[0]) + '"' + (it[0] === cur ? ' class="on"' : '') + '>' + (it[2] ? '<img src="' + it[2] + '" alt="" loading="lazy">' : '') + '<span>' + esc(it[1]) + '</span></button>'; }).join('') + '</div>';
  }
  function addonsForm(v) {
    var fin = v('tapFin') || 'nickel';
    return '<div class="wide addons"><h3>תוספות</h3>' +
      '<div class="lbl">סט ברזים</div>' + pickRow('nTap', v('tap'), ADD.taps.map(function (t) { return [t[0], t[0] + ' · ' + t[1], tapImg(t[0], fin)]; })) +
      '<div class="row">' + fSel('nTapFin', 'גימור הברז', ADD.tapFin, fin) + '</div>' +
      '<div class="lbl">כרית ראש</div>' + pickRow('nPillow', v('pillow'), ADD.pillows.map(function (p) { return [p[0], p[0] + ' · ' + p[1], 'img/addons/' + p[0] + '.jpg']; })) +
      '<div class="row">' + fSel('nPillowColor', 'גוון הכרית', ADD.pillowColors, v('pillowColor') || 'black') + fInp('nPillowQty', 'כמות כריות', String(v('pillowQty') || 1), ' type="number" min="1" max="4" inputmode="numeric"') + '</div>' +
      '<div class="row">' + fSel('nWaste', 'גוון אביק', ADD.waste, v('waste') || 'chrome') + '</div></div>';
  }
  function renderForm() {
    var f = $('form'), on = st.form || !!st.editId; f.hidden = !on; if (!on) { f.innerHTML = ''; return; }
    if (f.innerHTML) return;
    var o = st.editId ? find(st.editId) : null; if (st.editId && !o) { st.editId = null; f.hidden = true; return; }
    var v = function (k) { return o && o[k] != null ? o[k] : ''; };
    var names = AGENTS.slice(); users.forEach(function (u) { if (u.role === 'agent' && u.name && names.indexOf(u.name) < 0) names.push(u.name); });
    if (o && o.agent && names.indexOf(o.agent) < 0) names.push(o.agent);
    var agentSel = fSel('nAgent', 'סוכן', names.map(function (n) { return [n, n]; }), v('agent'), 'ללא סוכן');
    var h = '<h2>' + (o ? 'עריכת פרטי ההזמנה · ' + esc(titleOf(o)) : 'הזמנה חדשה · ' + TR.word) + '</h2><div class="grid">';
    if (st.kind === 'shower') h += SH.formHtml(o, v, { fInp: fInp, fSel: fSel }, agentSel);
    else if (st.kind === 'spa') {
      h += fInp('nNum', 'מס\' הזמנה באינטגרל', v('num'), ' inputmode="numeric"') + (o ? '' : fInp('nTub', 'ספא מס\'', '', ' inputmode="numeric" maxlength="8"')) +
        fInp('nCust', 'לקוח/ה', v('customer')) + fInp('nStore', 'חנות (לא חובה)', v('store')) + fInp('nPhone', 'טלפון הלקוח (נייד, 05XXXXXXXX)', v('phone'), ' inputmode="tel" dir="ltr" maxlength="16" placeholder="05XXXXXXXX"') +
        fSel('nModel', 'דגם', SPA.models.map(function (m) { return [m.id, m.name + ' · ' + m.dims + (m.swim ? ' · בריכת זרמים' : '')]; }), v('model'), 'בחירת דגם') +
        '<label for="nEquip">איבזור<select id="nEquip">' + equipOpts(v('model'), v('equipName')) + '</select></label>' +
        fSel('nAcrylic', 'צבע אקריל', SPA.acrylics.map(function (a) { return [a[0], a[1] + ' · ' + a[0]]; }), v('acrylic'), 'בחירה') + fSel('nCabinet', 'חיפוי', SPA.cabinets, v('cabinet'), 'בחירה') +
        fSel('nPhase', 'חיבור חשמל', SPA.phases, v('phase'), 'בחירה') +
        
        fSel('nDelivery', 'מסירה', SPA.delivery, v('delivery'), 'בחירה') + fSel('nController', 'בקר', SPA.controllers, v('controller'), 'בחירה') +
        fSel('nJetSer', 'ג\'טים (גוון וסדרה)', jetSerOpts(), o ? jetSer(o) : '', 'בחירה') + fSel('nLights', 'תאורה בצדדים', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(function (n) { return [String(n), String(n)]; }), v('lightSides') ? String(v('lightSides')) : '', 'ללא') +
        '<div class="wide chkrow">' + fChk('nTouch4', 'Spa Touch 4 (WiFi)', v('touch4')) + '<span id="ozWrap">' + ozoneChk(v('equipName'), v('ozone')) + '</span>' + fChk('nUv', 'UV', v('uv')) + '</div>' +
        '<div class="wide chkrow"><span class="lbl">שדרוגים</span>' + fChk('nWifi', 'מודול WIFI', v('wifi')) + fChk('nWaterfall', 'מפל נוסף', v('waterfall')) + fChk('nBlower', 'בלאוור', v('blower')) + '</div>' +
        '<div class="wide chkrow"><span class="lbl">אביזרים</span>' + SPA.accessories.map(function (a, k) { return fChk('nAcc' + k, a[1], (v('acc') || []).indexOf(a[0]) > -1); }).join('') + '</div>';
    } else {
      h += fInp('nNum', 'מס\' הזמנה באינטגרל', v('num'), ' inputmode="numeric"') +
        // the next serial is filled in; it can be overwritten for an old jacuzzi that already has a number (the counter then stays where it is)
        (o ? '' : '<label for="nTub">מספר סידורי (אוטומטי, אפשר לשנות)<input id="nTub" inputmode="numeric" maxlength="4" autocomplete="off" value="' + pad4(Math.max(st.nextSerial, serialFloor())) + '"></label>') +
        fInp('nStore', 'לקוח', v('store')) + fInp('nCust', 'לקוח סופי (לא חובה)', v('customer')) +
        fSel('nModel', 'דגם אמבטיה', MODELS.map(function (m) { return [m.code, (m.name || m.code) + ' · ' + m.dims]; }), v('model'), 'בחירת דגם') +
        fSel('nSys', 'מערכת', [['BASIC', 'BASIC'], ['TITANIUM', 'TITANIUM'], ['אחר', 'אחר']], v('system') || 'BASIC') + agentSel +
        fInp('nPhone', 'טלפון הלקוח (נייד, 05XXXXXXXX)', v('phone'), ' inputmode="tel" dir="ltr" maxlength="16" placeholder="05XXXXXXXX"') + fInp('nEmail', 'מייל הלקוח', v('custEmail'), ' type="email" dir="ltr"') +
        fSel('nTubColor', 'גוון אמבטיה', TUB_COLORS, v('tubColor') || 'לבן') +
        fChk('nPanel', 'הלקוח הזמין פאנל', v('panel')) + addonsForm(v);
    }
    h += '<label class="wide" for="nNotes">הערות<textarea id="nNotes" rows="2">' + esc(v('notes')) + '</textarea></label></div>' +
      '<div class="who" id="nWarn" hidden></div>' +
      '<div class="row"><button class="btn primary" type="button" id="nSave">' + (o ? 'שמירת השינויים' : 'הוספה למעקב') + '</button><button class="btn" type="button" id="nCancel">ביטול</button><span id="nErr" style="color:var(--bad)"></span></div>';
    f.innerHTML = h;
  }
  function renderUsers() {
    var p = $('usersPanel'); p.hidden = !st.usersOpen; if (!st.usersOpen) { p.innerHTML = ''; return; }
    if (p.innerHTML && !st.usersDirty) return; st.usersDirty = false;
    var opts = function (cur) { return Object.keys(ROLES).map(function (r) { return '<option value="' + r + '"' + (r === cur ? ' selected' : '') + '>' + ROLES[r] + '</option>'; }).join(''); };
    p.innerHTML = '<h2>משתמשים והרשאות</h2><div class="who">כל מי שמופיע כאן יכול להיכנס עם חשבון ה-Google שלו. סוכן רואה רק את ההזמנות שלו ולא מעדכן.</div>' +
      '<table class="users">' + users.slice().sort(function (a, b) { return a.email.localeCompare(b.email); }).map(function (u) {
        var self = u.email === me.email;
        return '<tr><td><strong>' + esc(u.name || '') + '</strong><div class="e">' + esc(u.email) + '</div></td><td style="text-align:left;white-space:nowrap"><select data-urole="' + esc(u.email) + '" aria-label="תפקיד"' + (self ? ' disabled' : '') + '>' + opts(u.role) + '</select> ' +
          (self ? '' : '<button class="btn small danger" type="button" data-udel="' + esc(u.email) + '">' + (st.armed['u' + u.email] ? 'בטוח?' : 'הסר') + '</button>') + '</td></tr>';
      }).join('') + '</table>' +
      '<div class="grid"><label for="uEmail">כתובת Gmail<input id="uEmail" type="email" dir="ltr" autocomplete="off"></label><label for="uName">שם<input id="uName" autocomplete="off"></label><label for="uRole">תפקיד<select id="uRole">' + opts('agent') + '</select></label></div>' +
      '<div class="row"><button class="btn primary" type="button" id="uAdd">הוספת משתמש</button><button class="btn" type="button" id="uClose">סגירה</button><span id="uErr" style="color:var(--bad)"></span></div>';
  }
  var pending = false;
  // The box that sends the drawing to the customer for approval. pfx keeps its field ids apart when it also shows in the drawing screen.
  function sendBox(o, pfx) {
    if (!(o && isOffice() && o.approvalToken && o.sketch && !o.sketchBlocking && IDX[o.stage] <= IDX.approval)) return '';
    var id = esc(o.id);
      var ph = intlPhone(o.phone), txt = encodeURIComponent(custMessage(o)), ca = custAnswer(o);
      return '<div class="sendbox"><strong>שליחת השרטוט ללקוח לאישור</strong>' +
        (ca && ca.status === 'changes' ? '<div class="st chg">הלקוח ביקש שינוי (' + fmt(ca.answeredAt) + '): ' + esc(ca.comment) + '<br>אחרי תיקון ושמירת השרטוט שולחים שוב.</div>'
          : o.approvalSentAt ? '<div class="st">נשלח ב-' + fmt(o.approvalSentAt) + '. ממתין לתשובת הלקוח.</div>' : '') +
        '<div class="row"><input id="' + pfx + 'ph-' + id + '" inputmode="tel" dir="ltr" maxlength="16" placeholder="טלפון נייד 05XXXXXXXX" aria-label="טלפון הלקוח" value="' + esc(o.phone || '') + '">' +
        '<input id="' + pfx + 'em-' + id + '" type="email" dir="ltr" placeholder="מייל הלקוח" aria-label="מייל הלקוח" value="' + esc(o.custEmail || '') + '">' +
        '<button class="btn small" type="button" data-savecontact="' + id + '" data-pfx="' + pfx + '">שמור</button></div><div class="row">' +
        (ph ? '<a class="btn small primary" target="_blank" rel="noopener" data-send="' + id + '" data-ch="WhatsApp" href="https://wa.me/' + ph + '?text=' + txt + '">WhatsApp</a>' +
              '<a class="btn small" data-send="' + id + '" data-ch="SMS" href="sms:+' + ph + '?body=' + txt + '">SMS</a>' : '') +
        (o.custEmail ? '<a class="btn small" data-send="' + id + '" data-ch="אימייל" href="mailto:' + esc(o.custEmail) + '?subject=' + encodeURIComponent('MTI · אישור סקיצה לג\'קוזי') + '&body=' + txt + '">אימייל</a>' : '') +
        '<button class="btn small" type="button" data-copy="' + id + '">העתקת קישור</button></div>' +
        (!ph && !o.custEmail ? '<div class="st">כדי לשלוח, מוסיפים טלפון או מייל של הלקוח ושומרים. אפשר גם להעתיק את הקישור ולשלוח ידנית.</div>' : '') + '</div>';
  }
  // while the drawing screen is open, its send box follows the saved order
  function refreshSketchSend() {
    var box = st.sketchId && $('sketchView').querySelector('#skExtra'); if (!box) return;
    var a = document.activeElement; if (a && box.contains(a) && a.tagName === 'INPUT') { pending = true; return; }
    box.innerHTML = sendBox(find(st.sketchId), 'sk-');
    if (st.scrollSend && box.innerHTML) { st.scrollSend = false; setTimeout(function () { if (box.scrollIntoView) box.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 50); }
  }
  function render() {
    if (!me) return;
    var a = document.activeElement;
    if (a && ($('list').contains(a) || $('side').contains(a) || $('usersPanel').contains(a) || ($('sketchView').querySelector('#skExtra') || $('list')).contains(a)) && (a.tagName === 'INPUT')) { pending = true; return; }
    pending = false;
    var now = new Date();
    $('newBtn').hidden = !isOffice(); $('usersBtn').hidden = !isAdmin(); if ($('tplBtn')) $('tplBtn').hidden = st.kind !== 'spa' || !canTpl(); $('scanBtn').hidden = me.role === 'agent' || spaOnly() || st.kind === 'shower'; $('loadListBtn').hidden = !isOffice() || spaOnly() || st.kind === 'shower'; $('shipBtn').hidden = !isOffice() || st.kind !== 'jacuzzi'; $('scanBtn').className = 'btn ' + (me.role === 'driver' || me.role === 'barkan' ? 'primary' : 'small'); applyKind();
    $('banner').hidden = me.role !== 'agent'; if (me.role === 'agent') $('banner').textContent = 'תצוגה בלבד: כאן רואים איפה כל ' + TR.word + ' של הלקוחות שלך ומתי הוא צפוי ' + (st.kind === 'shower' ? 'להיות מורכב.' : 'לרדת.');
    if (SH && SH.renderMine()) { renderUsers(); return; } // Eli (measurer): his own screen of measurements, service calls and pickups
    renderTiles(now); renderFilters(); renderForm(); renderUsers(); renderAlerts(); renderShip(); renderList(now); renderSide(now); refreshSketchSend();
    $('foot').textContent = st.loaded ? 'ימי עבודה: א\'–ה\'. חריגה מסומנת כשהזמנה נשארת בשלב יותר מהזמן שהוקצב לו.' : '';
  }
  document.addEventListener('focusout', function () { if (pending) setTimeout(render, 0); });

  // ---------- writes ----------
  function find(id) { return st.orders.find(function (o) { return o.id === id; }); }
  async function write(id, fn) {
    if (st.busy[id]) return; st.busy[id] = true; render();
    var failed = false; try { await fn(); } catch (e) { failed = true; }
    st.busy[id] = false; render();
    if (failed) { $('banner').hidden = false; $('banner').textContent = 'העדכון לא נשמר. ייתכן שאין הרשאה או שאין חיבור. נסו שוב.'; }
  }
  function event(key, note) { var ev = { s: key, at: new Date().toISOString(), by: me.email, byName: me.name || me.email }; if (note) ev.note = note; return ev; }
  // Receiving at Barkan is two separate things: the tub and the kit. Either may come first, and the tub may arrive
  // before the kit is ready. The order leaves "on the way to Barkan" only when both are there.
  function rcvOn(o) { return kindOf(o) === 'jacuzzi' && o.stage !== 'delivered' && IDX[o.stage] <= IDX.toBarkan; }
  function rcvMark() { return { at: new Date().toISOString(), by: me.email, byName: me.name || me.email }; }
  // Urgent orders and Barkan's promised date: the office marks an order urgent (optionally "needed by"),
  // Shlomi sees it on top and answers with the day the jacuzzi will be ready to leave Barkan.
  function dmy(d) { if (!d) return ''; var p = String(d).split('-'); return p.length === 3 ? +p[2] + '/' + +p[1] : d; }
  function inBarkan(o) { return kindOf(o) === 'jacuzzi' && o.stage !== 'delivered' && IDX[o.stage] <= IDX.loadBk; }
  function bkEtaLate(o) { return o.bkEta && o.bkEta.date && IDX[o.stage] <= IDX.loadBk && o.bkEta.date < new Date().toISOString().slice(0, 10); }
  // a spa without its spa number yet (Kobi fills it): marked red on the card and at the field (Meir, 13/12/2026)
  function spaNoMissing(o) { return kindOf(o) === 'spa' && !String(o.tubNum || '').trim() && o.stage !== 'delivered'; }
  function urgentChips(o) {
    var h = '';
    if (o.kitReady && o.stage === 'kit') h += '<span class="chip ok">קיט מוכן</span>';
    if (o.urgent && o.stage !== 'delivered') h += '<span class="chip urgent">דחוף' + (o.urgent.need ? ' · עד ' + dmy(o.urgent.need) : '') + '</span>';
    if (o.bkEta && o.bkEta.date && inBarkan(o)) h += '<span class="chip' + (bkEtaLate(o) ? ' late' : '') + '">יוצא מברקן: ' + dmy(o.bkEta.date) + '</span>';
    return h;
  }
  function urgentBox() {
    if (!me || me.role === 'agent' || st.kind !== 'jacuzzi') return '';
    var list = st.orders.filter(function (o) { return o.urgent && inBarkan(o); }); if (!list.length) return '';
    return '<div class="alert urgent"><strong>דחוף לברקן (' + list.length + ')</strong><ul>' + list.map(function (o) {
      var eta = o.bkEta && o.bkEta.date ? 'יוצא מברקן: ' + dmy(o.bkEta.date) + (o.bkEta.byName ? ' (' + esc(o.bkEta.byName) + ')' : '') : '<b>שלומי עוד לא עדכן מתי יוצא</b>';
      return '<li><button type="button" class="alink" data-open="' + esc(o.id) + '">' + (o.tubNum ? esc(o.tubNum) + ' · ' : '') + esc(omodel(o)) + ' · ' + esc(titleOf(o)) + '</button> <span class="who">' + esc((STAGES[IDX[o.stage]] || {}).n || '') + (o.urgent.need ? ' · צריך עד ' + dmy(o.urgent.need) : '') + ' · ' + eta + '</span></li>'; }).join('') + '</ul></div>';
  }
  function urgentHtml(o) {
    if (kindOf(o) !== 'jacuzzi' || o.stage === 'delivered') return '';
    var id = esc(o.id), busy = st.busy[o.id] ? ' disabled' : '', h = '';
    if (isOffice()) h += o.urgent ? '<div class="row"><span class="chip urgent">דחוף' + (o.urgent.need ? ' · צריך עד ' + dmy(o.urgent.need) : '') + '</span><button class="btn small" type="button" data-unurg="' + id + '"' + busy + '>כבר לא דחוף</button></div>'
      : '<button class="btn" type="button" data-urg="' + id + '"' + busy + '>סימון כדחוף לברקן</button>';
    if (inBarkan(o) && (me.role === 'barkan' || isAdmin())) h += '<div class="row etarow"><label for="eta-' + id + '">מתי יוצא מברקן</label><input id="eta-' + id + '" type="date" value="' + esc((o.bkEta && o.bkEta.date) || '') + '"><button class="btn small primary" type="button" data-eta="' + id + '"' + busy + '>שמירה</button></div>' +
      (o.bkEta && o.bkEta.at ? '<div class="who">עודכן ' + fmt(o.bkEta.at) + (o.bkEta.byName ? ' · ' + esc(o.bkEta.byName) : '') + '</div>' : '');
    else if (o.bkEta && o.bkEta.date && inBarkan(o)) h += '<div class="who">יוצא מברקן: ' + dmy(o.bkEta.date) + (o.bkEta.byName ? ' (עדכן ' + esc(o.bkEta.byName) + ')' : '') + '</div>';
    return h;
  }
  // one plain line on the card: where the tub and the kit are right now, until both are in Barkan
  function pieceAt(o, p) {
    var r = p === 'tub' ? o.rcvTub : o.rcvKit, l = o[p + 'Loc'];
    if (r && r.fix) return '';
    if (r) return p === 'tub' && r.stock ? 'מהמלאי בברקן' : 'בברקן';
    if (p === 'kit' && IDX[o.stage] <= IDX.kit) return 'בהכנה';
    if (l && l.at === 'truckB') return 'על המשאית';
    return 'באשדוד';
  }
  function rcvChip(o) {
    if (!rcvOn(o) || (IDX[o.stage] < IDX.toBarkan && !o.rcvTub && !o.tubLoc)) return '';
    var t = pieceAt(o, 'tub'), k = pieceAt(o, 'kit');
    var txt = ['אמבטיה ' + t, k && o.stage !== 'kit' ? 'קיט ' + k : ''].filter(Boolean).join(' · ');
    return '<span class="chip' + (missOpen(o) ? ' hold' : '') + '">' + txt + '</span>';
  }
  // "the tub did not arrive": flagged in Barkan, shown to the office and the Ashdod warehouse until Barkan confirms receipt
  function canSend() { return me && (isOffice() || me.role === 'warehouse'); }
  // also open on its own once the kit is in Barkan and the tub is not: then the tub is Ashdod's job
  // once the tub is scanned onto the truck it is no longer Ashdod's job: it shows under "on the truck now" instead
  function missOpen(o) { return kindOf(o) === 'jacuzzi' && !o.rcvTub && o.stage !== 'delivered' && !(o.tubLoc && o.tubLoc.at === 'truckB') && !!(o.tubMissing || (o.stage === 'toBarkan' && o.rcvKit)); }
  function tubSent(o) { return !!(o.tubMissing && o.tubMissing.sentAt); }
  function missLine(o) { var m = o.tubMissing || {};
    var head = m.at ? '⚠ ברקן סימנו שהאמבטיה לא התקבלה · ' + fmt(m.at) + (m.byName ? ' · ' + esc(m.byName) : '') : '⚠ הקיט כבר בברקן והאמבטיה עוד לא התקבלה' + (o.rcvKit && o.rcvKit.at ? ' · הקיט התקבל ' + fmt(o.rcvKit.at) : '');
    return head + (m.sentAt ? '<br>נסרקה בעלייה למשאית · ' + fmt(m.sentAt) + (m.sentName ? ' · ' + esc(m.sentName) : '') + ' · מחכים לאישור קבלה בברקן' : ''); }
  // Customers who answered the sketch link: shown to the office until someone presses "ראיתי" (seenAt on the approval).
  // Only answers from the last week, so older approvals from before this box existed don't flood it.
  function apNews() {
    if (!isOffice()) return [];
    function find(id) { return st.all.find(function (o) { return o.id === id; }); }
    var since = Date.now() - 7 * 864e5;
    return (st.apprAll || []).filter(function (a) { var o = find(a.orderId); return !a.seenAt && o && kindOf(o) === st.kind && a.token === o.approvalToken && new Date(a.answeredAt || 0).getTime() > since; })
      .sort(function (a, b) { return String(b.answeredAt).localeCompare(String(a.answeredAt)); });
  }
  function apBox() {
    function find(id) { return st.all.find(function (o) { return o.id === id; }); }
    var l = apNews(); setTitleCount(l.length); if (!l.length) return '';
    var ok = l.filter(function (a) { return a.status === 'approved'; }), ch = l.filter(function (a) { return a.status === 'changes'; });
    function line(a) { var o = find(a.orderId);
      return '<li><button type="button" class="alink" data-open="' + esc(o.id) + '">' + (o.tubNum ? esc(o.tubNum) + ' · ' : '') + esc(omodel(o)) + ' · ' + esc(titleOf(o)) + '</button> <span class="who">' + fmt(a.answeredAt) + (a.answeredName ? ' · ' + esc(a.answeredName) : '') + '</span>' +
        ' <button class="btn small" type="button" data-apseen="' + esc(a.token) + '">ראיתי</button>' +
        (a.status === 'changes' && a.comment ? '<div class="apnote">"' + esc(a.comment) + '"</div>' : '') + '</li>'; }
    return (ok.length ? '<div class="alert ap-ok"><strong>לקוחות שאישרו סקיצה (' + ok.length + ')</strong><ul>' + ok.map(line).join('') + '</ul></div>' : '') +
      (ch.length ? '<div class="alert"><strong>לקוחות שביקשו שינוי בסקיצה (' + ch.length + ')</strong><ul>' + ch.map(line).join('') + '</ul></div>' : '');
  }
  // the browser tab shows how many answers wait, e.g. "(2) MTI"
  function setTitleCount(n) { var base = document.title.replace(/^\(\d+\) /, ''); document.title = (n ? '(' + n + ') ' : '') + base; }
  // Shower service calls: opened on an installed shower, listed on top until someone marks the service done.
  function serviceHtml(o) {
    var sv = o.service, id = esc(o.id), busy = st.busy[o.id] ? ' disabled' : '', h = '';
    if (sv && sv.open) h += '<div class="alert"><strong>קריאת שירות פתוחה</strong><div>' + esc(sv.note) + '</div><div class="who">' + fmt(sv.at) + (sv.byName ? ' · ' + esc(sv.byName) : '') + '</div>' +
      (canWrite() ? '<div class="row"><button class="btn small primary" type="button" data-svcdone="' + id + '"' + busy + '>השירות בוצע</button></div>' : '') + '</div>';
    else if (o.stage === 'delivered' && canWrite()) h += '<button class="btn" type="button" data-svcopen="' + id + '"' + busy + '>פתיחת קריאת שירות</button>';
    if (sv && !sv.open && sv.doneAt) h += '<div class="who">שירות אחרון: ' + esc(sv.note) + ' · בוצע ' + fmt(sv.doneAt) + (sv.doneName ? ' · ' + esc(sv.doneName) : '') + '</div>';
    return h;
  }
  function serviceBox() {
    if (!me || me.role === 'agent' || st.kind !== 'shower') return '';
    var list = st.orders.filter(function (o) { return o.service && o.service.open; }); if (!list.length) return '';
    return '<div class="alert"><strong>קריאות שירות פתוחות (' + list.length + ')</strong><ul>' + list.map(function (o) {
      return '<li><button type="button" class="alink" data-open="' + esc(o.id) + '">' + esc(titleOf(o)) + (o.city ? ' · ' + esc(o.city) : '') + '</button> <span class="who">' + esc(o.service.note) + (o.service.date ? ' · לאלי ב-' + dmy(o.service.date) + (o.service.time ? ' ' + o.service.time : '') : ' · עוד לא נקבע תאריך') + '</span></li>'; }).join('') + '</ul></div>';
  }
  // The kit that went out to picking becomes the base for the next spa of the same model and level (Meir, 13/12/2026):
  // an item removed, added or changed here is learned for next time. Saved in meta/spakit~<model|level>.
  // The newest spa kit made in the system is the base for the next spa of the same model and level (Meir, 16/12/2026):
  // a kit saved in an order (Kobi's or the office's changes, or the list passed to picking) counts from the moment it is saved,
  // not only once it goes out. Kits learned at picking (meta/spakit~) count too; the newest one wins.
  function relearn() {
    if (!window.SpaKit || !SpaKit.learnAll) return;
    var recs = (st.kitMeta || []).slice();
    (st.all || []).forEach(function (p) {
      if (kindOf(p) !== 'spa' || !p.model) return;
      var lines = p.kitList && p.kitList.length ? p.kitList : p.spaKit && p.spaKit.lines && p.spaKit.lines.length ? p.spaKit.lines : null; if (!lines) return;
      var at = (p.spaKit && p.spaKit.at) || p.createdAt || '', d = at ? new Date(at) : null;
      recs.push({ key: SpaKit.ownKey(p), at: at, lines: SpaKit.toBase(p, lines),
        label: (p.tubNum ? 'ספא מס\' ' + p.tubNum : titleOf(p)) + (d && !isNaN(d) ? ' · ' + pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear() : '') });
    });
    SpaKit.learnAll(recs); if (window.SpaTpl) SpaTpl.kitsChanged();
  }
  function learnSpaKit(o, list) {
    if (!window.SpaKit || !o.model) return;
    var key = SpaKit.ownKey(o), lines = SpaKit.toBase(o, list); if (!lines.length) return;
    var d = new Date(), label = (o.tubNum ? 'ספא מס\' ' + o.tubNum + ' · ' : '') + pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear();
    var rec = { type: 'spakit', key: key, label: label, lines: lines.map(function (l) { return { sku: l.sku || '', q: +l.q || 0, n: l.n || '' }; }), orderId: o.id, at: d.toISOString(), by: me.email, byName: me.name || me.email };
    db.collection('meta').doc('spakit~' + key.replace(/\//g, '-')).set(rec).then(function () { SpaKit.learn(rec); }).catch(function () {});
  }

  function renderAlerts() {
    var box = $('alerts'), list = canSend() && st.kind === 'jacuzzi' ? st.orders.filter(missOpen) : [], tr = truckHtml(), ur = apBox() + urgentBox() + serviceBox() + (SH ? SH.alertsHtml() : '');
    box.hidden = !list.length && !tr && !ur; if (!list.length) { box.innerHTML = ur + tr; return; }
    var todo = list.filter(function (o) { return !tubSent(o); }), sent = list.filter(tubSent);
    function line(o) { return '<li><button type="button" class="alink" data-open="' + esc(o.id) + '">' + esc(titleOf(o)) + (o.tubNum ? ' · סידורי ' + esc(o.tubNum) : '') + ' · ' + esc(omodel(o)) + '</button> <span class="who">' + (tubSent(o) ? 'עלתה למשאית ' + fmt(o.tubMissing.sentAt) : 'מ-' + fmt((o.tubMissing && o.tubMissing.at) || (o.rcvKit && o.rcvKit.at) || o.stageAt)) + '</span>' + (tubSent(o) ? '' : ' <span class="who">· תעבור כשהנהג יסרוק את המדבקה</span>') + '</li>'; }
    box.innerHTML = ur + (todo.length ? '<div class="alert bad"><strong>צריך לשלוח אמבטיה לברקן (' + todo.length + ')</strong><ul>' + todo.map(line).join('') + '</ul></div>' : '') +
      (sent.length ? '<div class="alert"><strong>אמבטיות שעלו למשאית ועוד לא נסרקו בברקן (' + sent.length + ')</strong><ul>' + sent.map(line).join('') + '</ul></div>' : '') + tr;
  }
  function rcvHtml(o) {
    if (!rcvOn(o)) return '';
    // only Barkan marks what arrived there; managers can still undo a wrong mark
    // Meir may also mark it, standing in for Shlomi when he is busy
    var id = esc(o.id), can = me.role === 'barkan' || String(me.email).toLowerCase() === 'mti.israel.ltd@gmail.com', canUndo = can || isAdmin(), busy = st.busy[o.id] ? ' disabled' : '', kitOut = IDX[o.stage] >= IDX.toBarkan;
    function row(key, label, btn, wait) {
      var r = o[key], v;
      if (r) v = '<span class="rcv-ok">✓ ' + (r.fix ? 'לא נדרש (חזרה לתיקון)' : (r.stock ? 'מהמלאי בברקן' : key === 'rcvTub' ? 'התקבלה מאשדוד' : 'התקבל') + ' · ' + fmt(r.at) + (r.byName ? ' · ' + esc(r.byName) : '')) + '</span>' + (canUndo && !r.fix ? ' <button class="btn small" type="button" data-rcvundo="' + id + '" data-part="' + key + '"' + busy + '>ביטול</button>' : '');
      else if (wait) v = '<span class="who">' + wait + '</span>';
      else v = can ? '<button class="btn primary" type="button" data-rcv="' + id + '" data-part="' + key + '"' + busy + '>' + btn + '</button>' +
        (key === 'rcvTub' ? '<button class="btn primary" type="button" data-rcv="' + id + '" data-part="' + key + '" data-stock="1"' + busy + '>יש במלאי בברקן</button>' +
          (missOpen(o) ? '' : '<button class="btn danger" type="button" data-tubmiss="' + id + '"' + busy + '>האמבטיה לא התקבלה</button>') : '') :
        // the office may say the tub is taken from Barkan's own stock (Shlomi keeps some there); only receipt from Ashdod stays Shlomi's
        '<span class="who">עוד לא התקבל</span>' + (key === 'rcvTub' && isOffice() ? ' <button class="btn small" type="button" data-rcv="' + id + '" data-part="rcvTub" data-stock="1"' + busy + '>יש במלאי בברקן</button>' : '');
      if (key === 'rcvTub' && !r && missOpen(o)) v += '<div class="tubmiss">' + missLine(o) + '</div>';
      var lc = o[(key === 'rcvTub' ? 'tub' : 'kit') + 'Loc'];
      if (!r && lc && lc.at === 'truckB') v = '<span class="rcv-truck">🚚 על המשאית לברקן · ' + fmt(lc.t) + (lc.byName ? ' · ' + esc(lc.byName) : '') + '</span>' + v;
      return '<div class="rcv-row"><strong>' + label + '</strong>' + v + '</div>';
    }
    return '<div class="rcvbox"><h2>קבלה בברקן</h2>' +
      row('rcvTub', 'אמבטיה', 'התקבלה מאשדוד', '') +
      row('rcvKit', 'קיט', 'הקיט התקבל בברקן', kitOut ? '' : 'הקיט עוד באשדוד') +
      '<div class="who">ההזמנה עוברת לאיבזור כשגם האמבטיה וגם הקיט בברקן.</div></div>';
  }
  function move(o, key, note, extra) { var ev = event(key, note), u = { stage: key, stageAt: ev.at, hold: null, history: (o.history || []).concat([ev]) }; if (extra) Object.keys(extra).forEach(function (k) { u[k] = extra[k]; }); return col.doc(o.id).update(u); }
  // Kit order: what the warehouse has to pick. Until the office hands it over it follows the drawing plus lines the
  // office added by hand; at hand-over it is frozen into o.kitList, where the warehouse ticks each line.
  // the spa kit: the list Kobi / the office saved on the order, else the live proposal (template + rules + the order's choices; spa-kit.js)
  function kitBase(o) {
    if (kindOf(o) !== 'spa') return Sketch.kitOf(o.sketch).concat(addonLines(o, true));
    return spaKitCur(o).map(function (l) { return { n: l.n, q: l.q, sku: l.sku || '' }; });
  }
  function spaBaseKey(o) { return o.spaKit && o.spaKit.base != null ? o.spaKit.base : SpaKit.defaultBase(o); }
  // jets: one choice of colour and series together; light means ML only (Meir, 9/12/2026). Older orders kept a colour (+ suppliers): light still reads as ML
  function jetSer(o) { return o.jetSeries || (o.jetColor === 'light' ? 'ml' : ''); }
  function jetSerName(o) { var k = jetSer(o); return k ? (k === 'ml' ? 'בהירים · ' : '') + SpaKit.SER[k].n : [pick(SPA.jetColors, o.jetColor), (o.jetSup || []).join(', ')].filter(Boolean).join(' · '); }
  function jetSerOpts() { return ['ml'].concat(SpaKit.SER_ORDER.filter(function (k) { return k !== 'ml'; })).map(function (k) { return [k, (k === 'ml' ? 'בהירים · ' : '') + SpaKit.SER[k].n]; }); }
  function spaProposal(o) { return SpaKit.gen(o, spaBaseKey(o), (o.spaKit && o.spaKit.series) || jetSer(o)); }
  function spaKitCur(o) { return o.spaKit && o.spaKit.lines ? o.spaKit.lines : spaProposal(o); }
  // the spa kit editor: Kobi in the technical check, the office until the kit goes to picking. Every change is saved at once.
  function spaKitHtml(o) {
    var id = esc(o.id), edit = isOffice(), cur = spaKitCur(o), prop = spaProposal(o), key = spaBaseKey(o), ser = SpaKit.seriesOf(cur), mine = !!(o.spaKit && o.spaKit.lines);
    var pq = {}; prop.forEach(function (l) { var k = l.sku || l.n; pq[k] = (pq[k] || 0) + (+l.q || 0); });
    var cq = {}; cur.forEach(function (l) { var k = l.sku || l.n; cq[k] = (cq[k] || 0) + (+l.q || 0); });
    var h = '<div class="kitbox spakit"><strong>קיט ספא</strong>';
    h += '<div class="row"><label for="skb-' + id + '">קיט בסיס</label><select id="skb-' + id + '" data-skbase="' + id + '"' + (edit ? '' : ' disabled') + '><option value="">בלי קיט בסיס</option>' +
      SpaKit.bases(o).map(function (b) { return '<option value="' + esc(b.k) + '"' + (b.k === key ? ' selected' : '') + '>' + esc(b.n) + '</option>'; }).join('') + '</select></div>';
    if (cur.length) h += '<div class="row serrow"><span>סדרת ג\'טים:</span>' + SpaKit.SER_ORDER.map(function (s) { return '<button class="btn small' + (s === ser ? ' primary' : '') + '" type="button" data-skser="' + id + '" data-s="' + s + '"' + (edit ? '' : ' disabled') + '>' + esc(SpaKit.SER[s].n) + '</button>'; }).join('') + '</div>';
    h += '<ul class="kitlist">' + SpaKit.grouped(cur).map(function (g) { return '<li class="kgrp">' + esc(g.name) + '</li>' + g.items.map(function (it) {
      var l = it.l, i = it.i, k = l.sku || l.n, mark = pq[k] == null ? '<span class="chg add">נוסף</span>' : pq[k] !== cq[k] ? '<span class="chg">בהצעה: ' + pq[k] + '</span>' : '';
      return '<li>' + (edit ? '<input class="qty" type="number" min="0" inputmode="numeric" value="' + esc(l.q) + '" data-skq="' + id + '" data-i="' + i + '" aria-label="כמות">' : '<span class="q">' + esc(l.q) + '</span>') +
        '<span class="n">' + esc(l.n) + skuHtml(l) + mark + '</span>' + (edit ? '<button class="btn small danger" type="button" data-skdel="' + id + '" data-i="' + i + '" aria-label="הסרה">✕</button>' : '') + '</li>'; }).join(''); }).join('') + '</ul>';
    var gone = prop.filter(function (l) { return cq[l.sku || l.n] == null; });
    if (gone.length) h += '<div class="st">הוסרו מההצעה: ' + gone.map(function (l) { return esc(l.n) + (edit ? ' <button class="btn small" type="button" data-skback="' + id + '" data-k="' + esc(l.sku || l.n) + '">החזר</button>' : ''); }).join(' · ') + '</div>';
    if (edit) h += '<div class="row"><input id="ska-' + id + '" list="spaItems" placeholder="הוספת פריט: מק&quot;ט או שם" aria-label="הוספת פריט" autocomplete="off"><input id="skaq-' + id + '" class="qty" inputmode="numeric" value="1" aria-label="כמות"><button class="btn small" type="button" data-skadd="' + id + '">הוספה</button></div>';
    var w = SpaKit.warn(o, cur, key);
    if (w.length) h += '<ul class="skwarn">' + w.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>';
    h += '<div class="who">' + (key ? 'ההצעה לפי ' + esc(SpaKit.baseLabel(key)) + ' (קיט אחרון ' + esc(SpaKit.BASE[key].src.replace(/^ · /, '')) + ') ולפי הבחירות בהזמנה.' : 'אין קיט בסיס.') +
      (mine ? ' שונה ידנית' + (o.spaKit.byName ? ' על ידי ' + esc(o.spaKit.byName) : '') + (o.spaKit.at ? ' · ' + fmt(o.spaKit.at) : '') + '.' : '') + '</div>';
    if (edit && mine) h += '<div class="row"><button class="btn small" type="button" data-skreset="' + id + '">' + (st.armReset === o.id ? 'ללחוץ שוב: חזרה להצעה' : 'חזרה להצעה (מוחק את השינויים)') + '</button></div>';
    if (cur.length) h += '<div class="row"><button class="btn" type="button" data-kitprint="' + id + '">הורדת PDF / הדפסה</button></div>';
    return h + '</div>';
  }
  function saveSpaKit(o, lines, base, series) {
    var k = { base: base != null ? base : spaBaseKey(o), series: series != null ? series : (o.spaKit && o.spaKit.series) || '', lines: lines.map(function (l) { return { sku: l.sku || '', n: l.n, q: +l.q || 0 }; }).filter(function (l) { return l.q > 0; }),
      at: new Date().toISOString(), by: me.email, byName: me.name || me.email };
    write(o.id, function () { return col.doc(o.id).update({ spaKit: k, kitExtra: [] }); });
  }
  // every handle has two holes and a mini LED in each (Meir, 22/12/2026): changing the number of handles changes the mini LEDs by two per handle
  function handLeds(was, lines) {
    var n = function (l) { return l.reduce(function (s, x) { return s + (x.sku === '46520' || x.sku === '46515' ? +x.q || 0 : 0); }, 0); }, d = 2 * (n(lines) - n(was)); if (!d) return lines;
    var m = lines.find(function (x) { return x.sku === '48665'; });
    if (m) m.q = Math.max(0, (+m.q || 0) + d); else if (d > 0) lines.push({ sku: '48665', n: SpaKit.nameOf('48665'), q: d });
    return lines;
  }
  function spaCurCopy(o) { return spaKitCur(o).concat((o.spaKit ? [] : (o.kitExtra || []))).map(function (l) { return { sku: l.sku || '', n: l.n, q: +l.q || 0 }; }); }
  // decided after the sale, not in the order form: where the spa is fitted (Barkan or Ashdod, keeps changing) and how it is installed (cladding is skipped unless above ground).
  // The office or Kobi set them with buttons on the card, until the stage that depends on them starts.
  function laterHtml(o) {
    return [['equipLoc', 'מקום האיבזור', SPA.equipLocs, 'equip'], ['install', 'סוג התקנה', SPA.installs, 'cladding']].map(function (r) {
      var cur = o[r[0]] || '', edit = isOffice() && IDX[o.stage] < IDX[r[3]];
      if (!edit) return cur ? '<dl class="spec"><dt>' + r[1] + '</dt><dd>' + esc(pick(r[2], cur)) + '</dd></dl>' : '';
      return '<div class="row"><span class="who">' + r[1] + ':</span>' + r[2].map(function (l) { return '<button class="btn small' + (l[0] === cur ? ' primary' : '') + '" type="button" aria-pressed="' + (l[0] === cur) + '" data-later="' + esc(o.id) + '" data-f="' + r[0] + '" data-v="' + l[0] + '">' + esc(l[1]) + '</button>'; }).join('') +
        (cur ? '' : '<span class="who">עוד לא נקבע</span>') + '</div>';
    }).join('');
  }
  function spaSpec(o) {
    var rows = [['דגם', mname(o.model)], ['איבזור', o.equipName], ['צבע אקריל', pick(SPA.acrylics, o.acrylic)], ['חיפוי', pick(SPA.cabinets, o.cabinet)], ['חשמל', pick(SPA.phases, o.phase)],
      ['מסירה', pick(SPA.delivery, o.delivery)],
      ['בקר', pick(SPA.controllers, o.controller) + (o.touch4 ? ' + Spa Touch 4' : '')], ['חיטוי', [o.ozone || (window.SpaKit && SpaKit.ozoneStd(o)) ? 'אוזון' : '', o.uv ? 'UV' : ''].filter(Boolean).join(', ')],
      ['ג\'טים', jetSerName(o)], ['תאורה בצדדים', o.lightSides ? String(o.lightSides) : ''],
      ['שדרוגים', [o.wifi ? 'מודול WIFI' : '', o.waterfall ? 'מפל נוסף' : '', o.blower ? 'בלאוור' : ''].filter(Boolean).join(', ')],
      ['אביזרים', (o.acc || []).map(function (a) { return pick(SPA.accessories, a); }).filter(Boolean).join(', ')], ['טלפון', o.phone]];
    return '<dl class="spec">' + rows.filter(function (r) { return r[1]; }).map(function (r) { return '<dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd>'; }).join('') + '</dl>';
  }
  // the kit list while it is being prepared: the live draft, or the list already frozen for orders that reached the kit stage before the merge
  function kitNow(o) { var d = kitDraft(o); return d.length || !(o.kitList && o.kitList.length) ? d : o.kitList; }
  function kitDraft(o) { var l = kitBase(o); return l.concat((o.kitExtra || []).map(function (x, i) { return { n: x.n, q: x.q, sku: x.sku || '', extra: i }; })); }
  function skuHtml(x) { return x.sku ? '<span class="sku">מק"ט ' + esc(x.sku) + '</span>' : ''; }
  // ---------- the Barkan orders in Integral (Meir, 25/12/2026) ----------
  // Instead of Shuri typing them: the kit order and the tub order (tub + support bed) for customer 2992, prepared by the
  // office computer as drafts, shown here, and sent to Integral only after someone in the office approves them here.
  var TUB_COLORS = [['לבן', 'לבן'], ['פרגמון', 'פרגמון'], ['צבע', 'צבע']];
  function erpKit(o) { var l = o.kitList && o.kitList.length && IDX[o.stage] > IDX.kit ? o.kitList : kitNow(o); return l.map(function (x) { return { sku: x.sku || '', n: x.n, q: +x.q || 0 }; }).filter(function (x) { return x.q > 0; }); }
  function erpOffline() { var s = st.erpOffice && st.erpOffice.seen; var t = s && s.toDate ? s.toDate().getTime() : 0; return Date.now() - t > 3 * 60 * 1000; }
  function erpDraftHtml(title, d) {
    return '<div class="erp-d"><strong>' + title + ' · טיוטה ' + esc(d.draft) + '</strong><table class="erp-t"><thead><tr><th>מק"ט</th><th>פריט</th><th>כמות</th><th>מחיר</th><th>סה"כ</th></tr></thead><tbody>' +
      (d.lines || []).map(function (x) { return '<tr><td>' + esc(x.code) + '</td><td>' + esc(x.name) + '</td><td>' + esc(x.q) + '</td><td>' + esc(x.price) + '</td><td>' + esc(x.total) + '</td></tr>'; }).join('') +
      '</tbody></table><div class="who">' + 'לפני מע"מ ' + esc(d.totalEx) + ' ₪ · כולל מע"מ ' + esc(d.totalInc) + ' ₪</div>' +
      ((d.warnings || []).length ? '<ul class="skwarn">' + d.warnings.map(function (w) { return '<li>' + esc(w) + '</li>'; }).join('') + '</ul>' : '') + '</div>';
  }
  function erpHtml(o) {
    if (kindOf(o) !== 'jacuzzi' || !isOffice() || IDX[o.stage] < IDX.kit) return '';
    var id = esc(o.id), r = (st.erp || {})[o.id], busy = st.busy[o.id] ? ' disabled' : '', h = '<div class="kitbox erpbox"><strong>הזמנות לברקן באינטגרל</strong>';
    if (o.erp && (o.erp.kit || o.erp.tub)) return h + '<div class="rcv-ok">✓ נפתחו באינטגרל' + (o.erp.kit ? ' · קיט: הזמנה ' + esc(o.erp.kit) : '') + (o.erp.tub ? ' · אמבטיה: הזמנה ' + esc(o.erp.tub) : '') + '</div></div>';
    var off = erpOffline() ? '<div class="issue warn">המחשב במשרד לא מחובר עכשיו, אז ההזמנות יוכנו כשהוא יחזור.</div>' : '';
    var s = r && r.status;
    if (s === 'new' || s === 'working') return h + '<div class="who">⏳ המחשב במשרד מכין את ההזמנות…</div>' + off + '</div>';
    if (s === 'approved' || s === 'sending') return h + '<div class="who">⏳ נשלח לאינטגרל…</div>' + off + '</div>';
    if (s === 'draft') {
      var dr = r.drafts || {};
      h += (r.note ? '<div class="issue warn">' + esc(r.note) + '</div>' : '') + (dr.kit ? erpDraftHtml('הזמנת קיט', dr.kit) : '') + (dr.tub ? erpDraftHtml('הזמנת אמבטיה', dr.tub) : '<div class="who">אמבטיה: מהמלאי בברקן, בלי הזמנה.</div>');
      return h + '<div class="row"><button class="btn primary" type="button" data-erpok="' + id + '"' + busy + '>אישור ושליחה לאינטגרל</button><button class="btn" type="button" data-erpdel="' + id + '"' + busy + '>ביטול</button></div>' + off + '</div>';
    }
    if (s === 'error') h += '<div class="issue bad">' + esc(r.error || 'משהו השתבש') + '</div>' + (r.sent && (r.sent.kit || r.sent.tub) ? '<div class="who">כבר נפתחו: ' + [r.sent.kit ? 'קיט ' + esc(r.sent.kit) : '', r.sent.tub ? 'אמבטיה ' + esc(r.sent.tub) : ''].filter(Boolean).join(' · ') + '</div>' : '');
    var kit = erpKit(o), noSku = kit.filter(function (x) { return !x.sku; });
    var tubLine = o.rcvTub && o.rcvTub.stock ? 'אמבטיה: מהמלאי בברקן, בלי הזמנה.' : 'אמבטיה ' + esc(mname(o.model)) + (sideOf(o) ? ' · ' + esc(sideTxt(o)) : '') + ' · ' + esc(o.tubColor || 'לבן') + ' + מיטת תמיכה';
    h += '<div class="who">קיט: ' + kit.length + ' פריטים · ' + tubLine + '</div>';
    if (noSku.length) h += '<div class="issue warn">שורות בלי מק"ט לא נכנסות להזמנה: ' + noSku.map(function (x) { return esc(x.n); }).join(', ') + '. מוסיפים מק"ט או מסירים אותן מהקיט.</div>';
    if (s === 'error' && /אמבטיה|ידנית/.test(r.error || '')) h += '<div class="row"><label for="erpTub-' + id + '">מק"ט אמבטיה</label><input id="erpTub-' + id + '" class="skuin" inputmode="numeric" autocomplete="off" value="' + esc((r && r.tubCode) || '') + '"></div>';
    h += '<div class="row"><button class="btn" type="button" data-erpgo="' + id + '"' + (busy || (noSku.length || !kit.length || !o.tubNum ? ' disabled' : '')) + '>' + (s === 'error' ? 'לנסות שוב' : 'הכנת ההזמנות לברקן') + '</button></div>';
    if (!o.tubNum) h += '<div class="who">חסר מספר סידורי.</div>';
    return h + '<div class="who">המחשב במשרד מכין טיוטות. שום דבר לא נכנס לאינטגרל לפני שמאשרים כאן.</div>' + off + '</div>';
  }
  function kitLi(x) { return '<li><span class="q">' + esc(x.q) + '</span><span class="n">' + esc(x.n) + skuHtml(x) + '</span></li>'; }
  function kitHtml(o, f) {
    var id = esc(o.id), k = f.s.k, h = '';
    if (kindOf(o) === 'spa' && IDX[k] <= IDX[TR.kitStage] && me.role !== 'agent') return spaKitHtml(o);
    if (k === TR.kitStage && isOffice()) {
      var lines = kitNow(o);
      h += '<div class="kitbox"><strong>הזמנת קיט למחסנאי</strong>' + (o.sketch || kindOf(o) === 'spa' ? '' : '<div class="st">אין שרטוט שמור, אז הרשימה לא נגזרת אוטומטית. מוסיפים פריטים ידנית.</div>') +
        '<ul class="kitlist">' + lines.map(function (x) { return '<li><span class="q">' + esc(x.q) + '</span><span class="n">' + esc(x.n) + skuHtml(x) + '</span>' + (x.extra != null ? '<button class="btn small danger" type="button" data-kitdel="' + id + '" data-i="' + x.extra + '">הסר</button>' : '') + '</li>'; }).join('') + '</ul>' +
        '<div class="row"><input id="kn-' + id + '" placeholder="פריט נוסף" aria-label="פריט נוסף" autocomplete="off"><input id="ks-' + id + '" class="skuin" inputmode="numeric" placeholder="מק&quot;ט" aria-label="מק&quot;ט" autocomplete="off"><input id="kq-' + id + '" class="qty" inputmode="numeric" value="1" aria-label="כמות"><button class="btn small" type="button" data-kitadd="' + id + '">הוספה</button></div>' + '<div class="row"><button class="btn" type="button" data-kitprint="' + id + '">הורדת PDF / הדפסה</button></div>' + '</div>';
    } else if (k === TR.kitStage && kindOf(o) === 'jacuzzi') {
      h += '<div class="kitbox"><strong>רשימת הקיט להכנה</strong><ul class="kitlist">' + kitNow(o).map(function (x) { return '<li><span class="q">' + esc(x.q) + '</span><span class="n">' + esc(x.n) + skuHtml(x) + '</span></li>'; }).join('') + '</ul>' +
        '<div class="row"><button class="btn" type="button" data-kitprint="' + id + '">הורדת PDF / הדפסה</button></div></div>';
    } else if (o.kitList && o.kitList.length && IDX[k] >= IDX[TR.kitFrom] && IDX[k] <= IDX[TR.kitTo]) {
      // once the kit has left, the list stays folded: only the download button, the items open on request
      var prep = k === TR.kitFrom && kindOf(o) === 'spa';
      h += '<div class="kitbox' + (prep ? '' : ' kitsent') + '"><strong>' + (prep ? 'רשימת הקיט להכנה' : 'הקיט שנשלח') + '</strong>' +
        (prep ? '' : '<details class="kitmore"><summary>' + o.kitList.length + ' פריטים, להצגה</summary>') +
        '<ul class="kitlist">' + (kindOf(o) === 'spa' ? SpaKit.grouped(o.kitList).map(function (g) { return '<li class="kgrp">' + esc(g.name) + '</li>' + g.items.map(function (it) { return kitLi(it.l); }).join(''); }).join('') : o.kitList.map(kitLi).join('')) + '</ul>' +
        (prep ? '' : '</details>') +
        '<div class="row"><button class="btn" type="button" data-kitprint="' + id + '">הורדת PDF / הדפסה</button></div></div>';
    }
    return h;
  }
  // A4 sheet for the fitter in Barkan, who works without a screen: the jacuzzi number, the drawing and which jets go in. No customer details.
  function printSketch(o) {
    var model = drawModel(o), sk = o.sketch, spa = kindOf(o) === 'spa'; if (!model || !sk) return;
    var tmp = document.createElement('div'); tmp.style.display = 'none'; document.body.appendChild(tmp);
    Sketch.open(tmp, { kind: spa ? 'spa' : '', model: model, system: o.system, data: sk, readOnly: true, print: !spa });
    var svg = tmp.querySelector('#skSvg').outerHTML.replace('id="skSvg"', '');
    tmp.querySelector('#skClose').click(); tmp.remove();
    var parts = spa ? Sketch.spaCounts(sk) : Sketch.kitOf(sk).filter(function (x) { return /^ג'ט|^מנוע|^פנס|^יניקה|^ברז|^מזלף|^מערכת מיני לד/.test(x.n); }).concat(addonLines(o));
    var facts = spa ? [['דגם', mname(o.model)], ['איבזור', o.equipName], ['ג\'טים', jetSerName(o)], ['בקר', pick(SPA.controllers, o.controller)], ['התקנה', pick(SPA.installs, o.install)]].filter(function (f) { return f[1]; }) : [['דגם', mname(o.model) + ' · ' + model.dims], ['מערכת', o.system], ['כיוון', !model.sides ? '' : sk.side === 'R' ? 'ימין' : sk.side === 'L' ? 'שמאל' : ''], ['פנס', sk.light === true ? 'יש' : 'אין'], ['גימור ג\'טים', sk.series === 'prime' ? 'ניקל · PRIME' : sk.finish === 'white' ? 'לבן' : 'אפור מטאלי'], ['פאנל', o.panel ? 'כן' : '']].filter(function (f) { return f[1]; });
    $('printArea').innerHTML = '<div class="p-page"><div class="p-head"><div><div class="p-brand">MTI</div><h1>סקיצה לאיבזור</h1></div><div class="p-serial"><span>' + (spa ? 'ספא מס\'' : 'ג\'קוזי מס\'') + '</span><b>' + esc(o.tubNum || '') + '</b></div></div>' +
      '<div class="p-facts">' + facts.map(function (f) { return '<div><span>' + esc(f[0]) + '</span><b>' + esc(f[1]) + '</b></div>'; }).join('') + '</div>' +
      '<div class="p-sketch">' + svg + '</div>' + (spa ? '' : '<div class="p-legend' + (sk.finish === 'white' ? ' wh' : '') + '"><span><i class="lg j3"></i>ג\'ט 3"</span><span><i class="lg j2"></i>ג\'ט 2"</span><span><b>' + (sk.series === 'prime' ? 'ג\'טים ניקל (PRIME)' : sk.finish === 'white' ? 'ג\'טים לבנים' : 'ג\'טים אפור מטאלי') + '</b></span></div>') +
      '<table class="p-kit' + (!spa && sk.finish === 'white' ? ' wh' : '') + '"><thead><tr><th>פריט</th><th class="c">כמות</th></tr></thead><tbody>' + parts.map(function (x) { var m = /^ג'ט (\d)"/.exec(x.n); return '<tr><td>' + (m && !spa ? '<i class="lg j' + m[1] + '"></i> ' : '') + esc(x.n) + '</td><td class="c q">' + esc(x.q) + '</td></tr>'; }).join('') + '</tbody></table>' +
      (sk.notes ? '<p class="p-notes"><b>הערות למאבזר:</b> ' + esc(sk.notes) + '</p>' : '') + '</div>' + tagPage(o);
    var t = document.title, img = $('printArea').querySelector('image'), go = function () { document.title = 'סקיצה ' + (o.tubNum || ''); window.print(); document.title = t; };
    // wait for the tub picture so it is on the paper
    if (img) { var pre = new Image(), fired = false, once = function () { if (!fired) { fired = true; go(); } }; pre.onload = pre.onerror = once; pre.src = img.getAttribute('href'); setTimeout(once, 2500); } else go();
  }
  // ---------- QR stickers and scanning ----------
  // Every jacuzzi gets two stickers: the tub and the kit. A scan says where that piece is now, by who scans it:
  // the driver = loaded on the truck, Barkan = arrived in Barkan, the Ashdod warehouse = arrived in Ashdod.
  // Admins and the office get a choice instead, since they may be standing anywhere.
  var SCAN_BASE = location.href.split(/[?#]/)[0].replace(/[^/]*$/, '');
  var SCAN_ARG = new URLSearchParams(location.search).get('scan');
  var PART = { t: 'tub', k: 'kit' }, PART_N = { tub: 'אמבטיה', kit: 'קיט' };
  function scanUrl(o, p) { return SCAN_BASE + '?scan=' + encodeURIComponent(o.id) + '.' + (p === 'kit' ? 'k' : 't') + (o.tubNum ? '&n=' + encodeURIComponent(o.tubNum) : ''); }
  function parseScan(text) {
    var m = /[?&]scan=([^&#]+)/.exec(String(text || '')) || /^([A-Za-z0-9_-]+)\.([tk])$/.exec(String(text || '').trim());
    if (!m) return null; var v = decodeURIComponent(m[2] ? m[1] + '.' + m[2] : m[1]), i = v.lastIndexOf('.');
    return i > 0 && PART[v.slice(i + 1)] ? { id: v.slice(0, i), p: PART[v.slice(i + 1)] } : null;
  }
  function locMark(at) { return { at: at, t: new Date().toISOString(), by: me.email, byName: me.name || me.email }; }
  var LOC_N = { truckB: 'על המשאית לברקן', barkan: 'בברקן', truckA: 'על המשאית לאשדוד', ashdod: 'באשדוד' };
  // what a scan of this piece can mean right now
  function scanActs(o, p) {
    if (kindOf(o) !== 'jacuzzi' || o.stage === 'delivered' || IDX[o.stage] == null) return [];
    var i = IDX[o.stage], loc = o[p + 'Loc'], a = [];
    if (p === 'tub') {
      if (!o.rcvTub && i <= IDX.toBarkan) {
        if (!loc || loc.at !== 'truckB') a.push({ k: 'loadB', who: ['driver'], n: 'עלתה על המשאית לברקן' });
        a.push({ k: 'atB', who: ['barkan'], n: 'הגיעה לברקן' });
      }
      if (o.stage === 'fitting' || o.stage === 'loadBk') a.push({ k: 'loadA', who: ['driver', 'barkan'], n: "הג'קוזי עלה על המשאית לאשדוד" });
      if (o.stage === 'toAshdod') a.push({ k: 'atA', who: ['warehouse', 'driver'], n: "הג'קוזי הגיע לאשדוד" });
    } else if (!o.rcvKit && (o.stage === 'kit' || o.stage === 'toBarkan')) {
      if (!loc || loc.at !== 'truckB') a.push({ k: 'loadB', who: ['driver'], n: 'הקיט עלה על המשאית לברקן' });
      a.push({ k: 'atB', who: ['barkan'], n: 'הקיט הגיע לברקן' });
    }
    return a;
  }
  function scanState(o, p) { // a plain sentence for "nothing to do with this scan"
    if (kindOf(o) !== 'jacuzzi') return 'המדבקה שייכת להזמנת ספא. סריקה עובדת כרגע רק בג\'קוזי.';
    var loc = o[p + 'Loc'];
    if (p === 'kit' && IDX[o.stage] < IDX.kit) return 'הקיט עוד לא בהכנה במחסן (ההזמנה בשלב "' + STAGES[IDX[o.stage]].n + '").';
    return 'אין מה לעדכן. ההזמנה בשלב "' + (STAGES[IDX[o.stage]] || { n: o.stage }).n + '"' + (loc ? ', ה' + PART_N[p] + ' ' + LOC_N[loc.at] : '') + '.';
  }
  // apply one action; returns a promise of the previous values, for undo
  function scanApply(o, p, k, who) {
    var L = { loadB: 'truckB', atB: 'barkan', loadA: 'truckA', atA: 'ashdod' }[k], u = {}, to = null, note = '';
    u[p + 'Loc'] = who ? { at: L, t: who.t, by: '', byName: who.name } : locMark(L);
    if (k === 'loadB' && p === 'tub' && o.tubMissing && !o.tubMissing.sentAt) u.tubMissing = Object.assign({}, o.tubMissing, { sentAt: u.tubLoc.t, sentBy: who ? '' : me.email, sentName: who ? who.name : me.name || me.email });
    if (k === 'loadB' && p === 'kit' && o.stage === 'kit') { to = 'toBarkan'; note = 'הקיט נסרק בעלייה למשאית'; }
    if (k === 'atB') {
      u[p === 'tub' ? 'rcvTub' : 'rcvKit'] = rcvMark(); if (p === 'tub') u.tubMissing = null;
      var other = p === 'tub' ? o.rcvKit : o.rcvTub;
      if (other) { to = 'fitting'; note = (p === 'tub' ? 'האמבטיה' : 'הקיט') + ' נסרק בברקן, ' + (p === 'tub' ? 'הקיט' : 'האמבטיה') + ' כבר שם'; }
      else if (p === 'kit' && o.stage === 'kit') { to = 'toBarkan'; note = 'הקיט נסרק בברקן'; }
    }
    if (k === 'loadA') { to = 'toAshdod'; note = 'נסרק בעלייה למשאית' + (o.stage === 'fitting' ? ' (האיבזור הסתיים)' : ''); }
    if (k === 'atA') { to = 'inspect'; note = 'נסרק בהגעה לאשדוד'; }
    var ev = { p: p, k: k, at: u[p + 'Loc'].t, by: who ? '' : me.email, byName: who ? who.name : me.name || me.email };
    u.scans = (o.scans || []).concat([ev]).slice(-40);
    if (to && o.stage === 'kit') u.kitList = kitNow(o).map(function (x) { return { n: x.n, q: x.q, sku: x.sku || '', done: false }; });
    if (to) { var e2 = event(to, note); if (who) { e2.at = who.t; e2.by = ''; e2.byName = who.name; } u.stage = to; u.stageAt = e2.at; u.hold = null; u.history = (o.history || []).concat([e2]); }
    var prev = {}; Object.keys(u).forEach(function (key) { prev[key] = o[key] === undefined ? null : o[key]; });
    scanApply.lastU = u;
    return col.doc(o.id).update(u).then(function () { return prev; });
  }
  // Loaders scan without an account: the phone only drops a note in scans/ (it cannot read or change orders).
  // Any open staff screen picks the note up and records "loaded on the truck" on the order, as the driver would.
  var scanQ = db.collection('scans'), qBusy = {};
  function processQueue(snap) {
    snap.docs.forEach(function (d) {
      var q = d.data(); if (q.done || qBusy[d.id]) return; qBusy[d.id] = true;
      var ref = scanQ.doc(d.id);
      db.runTransaction(function (tx) { return tx.get(ref).then(function (x) { if (!x.exists || x.data().done) return false; tx.update(ref, { done: true, by: me.email }); return true; }); })
        .then(function (mine) {
          if (!mine) return;
          var o = st.all.find(function (x) { return x.id === q.o; }), res = 'ההזמנה לא נמצאה';
          var at = q.at && q.at.toDate ? q.at.toDate().toISOString() : new Date().toISOString();
          if (o) { var act = scanActs(o, q.p).filter(function (a) { return a.who.indexOf('driver') > -1; })[0];
            if (act) { res = act.n; return scanApply(o, q.p, act.k, { t: at, name: 'מעמיס (סריקה בלי חשבון)' }).then(function () { return ref.update({ result: res }); }); }
            res = 'לא עודכן: ' + scanState(o, q.p); }
          return ref.update({ result: res });
        }).catch(function () { qBusy[d.id] = false; });
    });
  }
  // the scan screen: what happened, with undo; on a phone with a camera it keeps scanning
  var scanUi = { open: false, rows: [], cam: null, last: {} };
  function scanBox() {
    var b = $('scanBox'); if (!b) { b = document.createElement('div'); b.id = 'scanBox'; b.className = 'modal scanbox'; document.body.appendChild(b); b.addEventListener('click', onScanClick); }
    return b;
  }
  function renderScan() {
    var b = scanBox(); b.hidden = !scanUi.open; if (!scanUi.open) { b.innerHTML = ''; return; }
    var cam = !!scanUi.cam;
    if (!b.querySelector('.scan-card')) b.innerHTML = '<div class="modal-card scan-card" role="dialog" aria-modal="true" aria-labelledby="scTitle"><h2 id="scTitle">סריקת מדבקות</h2><div class="scan-cam"></div><div class="scan-msg" role="status"></div><ul class="scan-rows"></ul><div class="row"><button class="btn big" type="button" data-scan="close">סגירה</button></div></div>';
    var camBox = b.querySelector('.scan-cam');
    if (cam && !camBox.querySelector('video')) camBox.appendChild(scanUi.cam.video);
    camBox.hidden = !cam;
    b.querySelector('.scan-msg').innerHTML = scanUi.msg || (cam ? 'מכוונים את המצלמה אל המדבקה.' : '');
    b.querySelector('.scan-rows').innerHTML = scanUi.rows.map(function (r, i) {
      return '<li class="' + r.cls + '"><div><b>' + esc(r.head) + '</b><div>' + r.text + '</div></div>' +
        (r.prev && !r.undone ? '<button class="btn small" type="button" data-scan="undo" data-i="' + i + '">ביטול</button>' : '') +
        (r.choices ? r.choices.map(function (c) { return '<button class="btn small primary" type="button" data-scan="do" data-i="' + i + '" data-k="' + c.k + '">' + esc(c.n) + '</button>'; }).join('') : '') + '</li>';
    }).join('');
  }
  function beep(ok) { try { var C = window.AudioContext || window.webkitAudioContext; scanUi.ac = scanUi.ac || new C(); var ac = scanUi.ac, os = ac.createOscillator(), g = ac.createGain(); os.frequency.value = ok ? 1200 : 300; g.gain.value = 0.15; os.connect(g); g.connect(ac.destination); os.start(); os.stop(ac.currentTime + (ok ? 0.12 : 0.35)); } catch (e) {} }
  function handleScan(text) {
    var s = parseScan(text); scanUi.open = true;
    if (!s) { scanUi.rows.unshift({ cls: 'bad', head: 'קוד לא מוכר', text: 'זו לא מדבקה של המערכת.' }); beep(false); renderScan(); return; }
    var o = st.all.find(function (x) { return x.id === s.id; });
    var head = PART_N[s.p] + (o && o.tubNum ? ' · ' + o.tubNum : '');
    if (!o) { scanUi.rows.unshift({ cls: 'bad', head: head, text: 'ההזמנה לא נמצאה (אולי נמחקה).' }); beep(false); renderScan(); return; }
    var who = esc(titleOf(o)) + ' · ' + esc(omodel(o));
    if (me.role === 'agent') { scanUi.rows.unshift({ cls: '', head: head, text: who + '<br>' + esc(scanState(o, s.p)) }); renderScan(); return; }
    var acts = scanActs(o, s.p), mine = acts.filter(function (a) { return a.who.indexOf(me.role) > -1; });
    if (!acts.length) { scanUi.rows.unshift({ cls: 'warn', head: head, text: who + '<br>' + esc(scanState(o, s.p)) }); beep(false); renderScan(); return; }
    if (!mine.length && (isAdmin() || me.role === 'office')) acts = acts.filter(function (a) { return a.k !== 'atB'; }); // arrival in Barkan is Shlomi's scan only
    if (!mine.length && (isAdmin() || me.role === 'office') && acts.length) { // choose what happened
      scanUi.rows.unshift({ cls: 'ask', head: head, text: who + '<br>מה קרה עם ה' + PART_N[s.p] + '?', choices: acts, o: o, p: s.p }); beep(true); renderScan(); return; }
    if (!acts.length) acts = [{ who: ['barkan'] }];
    if (!mine.length) { scanUi.rows.unshift({ cls: 'warn', head: head, text: who + '<br>' + esc(scanState(o, s.p)) + '<br>הסריקה הבאה צפויה אצל: ' + acts.map(function (a) { return a.who.map(function (w) { return ROLES[w]; }).join(' / '); }).join(' או ') }); beep(false); renderScan(); return; }
    runAct({ cls: 'ok', head: head, who: who, o: o, p: s.p }, mine[0]);
  }
  function runAct(row, act) {
    row.text = row.who + '<br>' + esc(act.n) + '…'; row.cls = 'ok'; row.choices = null;
    if (scanUi.rows.indexOf(row) < 0) scanUi.rows.unshift(row); renderScan();
    scanApply(row.o, row.p, act.k).then(function (prev) { row.prev = prev; row.text = row.who + '<br>✓ ' + esc(act.n); beep(true); renderScan(); },
      function () { row.cls = 'bad'; row.text = row.who + '<br>הסריקה לא נשמרה. בדקו את החיבור ונסו שוב.'; beep(false); renderScan(); });
  }
  function onScanClick(ev) {
    var b = ev.target.closest('button[data-scan]'); if (!b) return; var r = scanUi.rows[+b.dataset.i];
    if (b.dataset.scan === 'close') { stopCam(); scanUi.open = false; scanUi.rows = []; scanUi.msg = ''; renderScan(); return; }
    if (b.dataset.scan === 'undo' && r && r.prev) { b.disabled = true; col.doc(r.o.id).update(r.prev).then(function () { r.undone = true; r.cls = ''; r.text += ' · <b>בוטל</b>'; renderScan(); }, function () { r.text += ' · הביטול לא נשמר'; renderScan(); }); return; }
    if (b.dataset.scan === 'do' && r) { var o = st.all.find(function (x) { return x.id === r.o.id; }) || r.o, act = (scanActs(o, r.p).filter(function (a) { return a.k === b.dataset.k; }))[0]; if (!act) return; r.o = o; r.who = esc(titleOf(o)) + ' · ' + esc(omodel(o)); runAct(r, act); }
  }
  // camera scanning, where the browser can read QR codes itself (Chrome on Android)
  function canCam() { return 'BarcodeDetector' in window && navigator.mediaDevices && navigator.mediaDevices.getUserMedia; }
  async function openScanner() {
    scanUi.open = true; scanUi.msg = ''; renderScan();
    if (!canCam()) { scanUi.msg = 'בטלפון הזה סורקים עם אפליקציית המצלמה הרגילה: מכוונים אל המדבקה ולוחצים על הקישור שמופיע. המערכת תיפתח ותרשום את הסריקה.'; renderScan(); return; }
    try {
      var stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      var video = document.createElement('video'); video.setAttribute('playsinline', ''); video.muted = true; video.srcObject = stream; await video.play();
      var det = new window.BarcodeDetector({ formats: ['qr_code'] });
      scanUi.cam = { video: video, stream: stream, timer: null }; renderScan();
      var tick = async function () {
        if (!scanUi.cam) return;
        try { var codes = await det.detect(video); codes.forEach(function (c) { var t = c.rawValue, now = Date.now(); if (scanUi.last[t] && now - scanUi.last[t] < 5000) return; scanUi.last[t] = now; handleScan(t); }); } catch (e) {}
        if (scanUi.cam) scanUi.cam.timer = setTimeout(tick, 250);
      };
      tick();
    } catch (e) { scanUi.msg = 'אין גישה למצלמה. צריך לאשר לדפדפן להשתמש במצלמה, או לסרוק עם אפליקציית המצלמה הרגילה.'; renderScan(); }
  }
  function stopCam() { var c = scanUi.cam; scanUi.cam = null; if (!c) return; clearTimeout(c.timer); try { c.stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {} }
  // what is on the truck right now (scanned on, not yet scanned off)
  function truckList() {
    var out = []; st.all.forEach(function (o) { if (kindOf(o) !== 'jacuzzi' || o.stage === 'delivered') return;
      ['tub', 'kit'].forEach(function (p) { var l = o[p + 'Loc']; if (!l || (l.at !== 'truckB' && l.at !== 'truckA')) return;
        if (p === 'kit' && (o.rcvKit || IDX[o.stage] < IDX.toBarkan)) return; // an order moved back before "on the way" has its kit in Ashdod
        // received in Barkan by the button (not by a scan) is off the truck too; the same for the return trip once past "on the way to Ashdod"
        if (p === 'tub' && l.at === 'truckB' && o.rcvTub) return; if (l.at === 'truckA' && o.stage !== 'toAshdod') return;
        out.push({ o: o, p: p, l: l }); }); });
    return out;
  }
  function truckHtml() {
    if (!me || me.role === 'agent' || st.kind !== 'jacuzzi') return '';
    var t = truckList(); if (!t.length) return '';
    // split by direction (Meir, 21/12/2026): what is on the way to Barkan, and what is on the way back to Ashdod
    function li(x) {
      var late = (Date.now() - new Date(x.l.t)) > 20 * 3600 * 1000;
      return '<li><button type="button" class="alink" data-open="' + esc(x.o.id) + '">' + PART_N[x.p] + (x.o.tubNum ? ' ' + esc(x.o.tubNum) : '') + ' · ' + esc(titleOf(x.o)) + ' · ' + esc(omodel(x.o)) + '</button> <span class="who">עלה ' + fmt(x.l.t) + (x.l.byName ? ' · ' + esc(x.l.byName) : '') + '</span>' + (late ? ' <span class="chip hold">עלה ולא נסרק בירידה</span>' : '') + '</li>'; }
    function grp(at, name) { var l = t.filter(function (x) { return x.l.at === at; }); return l.length ? '<div class="trk-grp"><h3>' + name + ' (' + l.length + ')</h3><ul>' + l.map(li).join('') + '</ul></div>' : ''; }
    return '<div class="alert truck"><strong>על המשאית עכשיו (' + t.length + ')</strong>' + grp('truckB', 'בדרך לברקן') + grp('truckA', 'בדרך לאשדוד') + '</div>';
  }
  // today's loading list for the office, to key the delivery note into Integral: what was scanned onto a truck today
  function printLoadList() {
    var d = new Date(), day = d.toDateString(), groups = {};
    st.all.forEach(function (o) {
      if (kindOf(o) !== 'jacuzzi') return;
      (o.scans || []).forEach(function (ev) {
        if ((ev.k !== 'loadB' && ev.k !== 'loadA') || new Date(ev.at).toDateString() !== day) return;
        var key = o.id + '|' + ev.k, g = groups[key] || (groups[key] = { o: o, dir: ev.k, parts: {}, at: ev.at, who: {} });
        g.parts[ev.p] = true; if (ev.at > g.at) g.at = ev.at; if (ev.byName) g.who[ev.byName] = true;
      });
    });
    var list = Object.keys(groups).map(function (k) { return groups[k]; }).sort(function (a, b) { return a.at < b.at ? -1 : 1; });
    function hm(iso) { var t = new Date(iso); return pad(t.getHours()) + ':' + pad(t.getMinutes()); }
    function table(dir, title) {
      var rows = list.filter(function (g) { return g.dir === dir; }); if (!rows.length) return '';
      return '<h2 class="p-sec">' + title + ' (' + rows.length + ')</h2><table class="p-kit"><thead><tr><th class="c">#</th><th>הזמנה באינטגרל</th><th>מס\' סידורי</th><th>דגם</th><th>מה עלה</th><th class="c">שעה</th></tr></thead><tbody>' +
        rows.map(function (g, i) { return '<tr><td class="c">' + (i + 1) + '</td><td class="p-sku">' + esc(g.o.num || '—') + '</td><td class="q">' + esc(g.o.tubNum || '—') + '</td><td>' + esc(omodel(g.o)) + '</td><td><b>' + [g.parts.tub ? (dir === 'loadA' ? "ג'קוזי מאובזר" : 'אמבטיה') : '', g.parts.kit ? 'קיט' : ''].filter(Boolean).join(' + ') + '</b></td><td class="c">' + hm(g.at) + '</td></tr>'; }).join('') + '</tbody></table>';
    }
    var date = d.getDate() + '/' + (d.getMonth() + 1) + '/' + d.getFullYear();
    $('printArea').innerHTML = '<div class="p-head"><div><div class="p-brand">MTI</div><h1>רשימת העמסה · לתעודת משלוח</h1></div><div class="p-date">' + date + '</div></div>' +
      (list.length ? table('loadB', 'אשדוד ← ברקן') + table('loadA', 'ברקן ← אשדוד') : '<p>היום עוד לא נסרק שום דבר בעלייה למשאית.</p>') +
      '<p class="p-notes">לפי הסריקות של היום עד ' + hm(d.toISOString()) + '.</p>';
    var t = document.title; document.title = 'רשימת העמסה ' + date; window.print(); document.title = t;
  }
  // ---------- "leaving for Barkan": the office marks what was loaded, instead of scanning ----------
  // Lior tells the office which kits are ready, Tzachi loads Avi's truck and asks for delivery notes:
  // at that moment the office ticks what went on the truck and presses one button.
  function shipRows() {
    return st.all.filter(function (o) { return kindOf(o) === 'jacuzzi' && o.stage !== 'delivered' && IDX[o.stage] >= IDX.kit && IDX[o.stage] <= IDX.toBarkan; }).map(function (o) {
      var tub = !o.rcvTub && !(o.tubLoc && o.tubLoc.at === 'truckB'), kit = o.stage === 'kit' || (o.stage === 'toBarkan' && !o.rcvKit && !(o.kitLoc && o.kitLoc.at === 'truckB')); // at "kit in preparation" the kit is still in Ashdod, whatever an older mark says
      return { o: o, tub: tub, kit: kit };
    }).filter(function (r) { return r.tub || r.kit; }).sort(function (a, b) {
      return (!!b.o.kitReady - !!a.o.kitReady) || (!!b.o.urgent - !!a.o.urgent) || (IDX[b.o.stage] - IDX[a.o.stage]) || String(a.o.tubNum || '').localeCompare(String(b.o.tubNum || ''));
    });
  }
  function renderShip() {
    var p = $('shipPanel'); p.hidden = !st.shipOpen; if (!st.shipOpen) { p.innerHTML = ''; return; }
    st.ship = st.ship || {};
    var rows = shipRows(), n = 0;
    var h = '<div class="ship-head"><h2>יוצא לברקן</h2><button class="btn small" type="button" data-shipclose="1">סגירה</button></div>' +
      '<p class="who">מסמנים מה עלה על המשאית ולוחצים "הועמס, יצא לברקן". קיט שליאור אמר שמוכן מסמנים "קיט מוכן", והוא עולה לראש הרשימה. אמבטיה ששלומי לוקח מהמלאי שלו בברקן מסמנים "במלאי בברקן", והיא יוצאת מהרשימה.</p>';
    if (!rows.length) h += '<div class="state">אין כרגע ג\'קוזים שמחכים לנסיעה לברקן.</div>';
    else h += '<div class="ship-list">' + rows.map(function (r) {
      var o = r.o, sel = st.ship[o.id] || {}, id = esc(o.id);
      if (sel.tub && r.tub) n++; if (sel.kit && r.kit) n++;
      var kitState = o.stage !== 'kit' && o.stage !== 'toBarkan' ? '<span class="who">הקיט עוד לא בהכנה (' + esc(STAGES[IDX[o.stage]].n) + ')</span>'
        : o.kitReady ? '<span class="chip ok">קיט מוכן · ' + fmt(o.kitReady.at) + '</span>' : (r.kit ? '<button class="btn small" type="button" data-kitready="' + id + '">קיט מוכן</button>' : '');
      return '<div class="ship-row' + (o.urgent ? ' urg' : '') + '"><div class="ship-who"><b>' + esc(o.tubNum || '—') + '</b> · ' + esc(omodel(o)) + (o.urgent ? ' <span class="chip urgent">דחוף</span>' : '') + '<div class="who">' + esc(titleOf(o)) + (o.num ? ' · הזמנה ' + esc(o.num) : '') + '</div></div>' +
        '<div class="ship-pick">' +
        (r.tub ? '<label class="chk"><input type="checkbox" data-ship="' + id + '" data-part="tub"' + (sel.tub ? ' checked' : '') + '>אמבטיה</label><button class="btn small" type="button" data-rcv="' + id + '" data-part="rcvTub" data-stock="1">במלאי בברקן</button>' : '<span class="who">אמבטיה: ' + (o.rcvTub ? (o.rcvTub.stock ? 'מהמלאי בברקן' : 'בברקן') : 'על המשאית') + '</span>') +
        (r.kit ? '<label class="chk"><input type="checkbox" data-ship="' + id + '" data-part="kit"' + (sel.kit ? ' checked' : '') + '>קיט</label>' : '') + kitState + '</div></div>';
    }).join('') + '</div>';
    h += '<div class="row"><button class="btn primary big" type="button" data-shipgo="1"' + (n ? '' : ' disabled') + '>הועמס, יצא לברקן' + (n ? ' (' + n + ')' : '') + '</button><button class="btn" type="button" data-shiplist="1">רשימת העמסה להיום</button></div>';
    p.innerHTML = h;
  }
  function shipGo() {
    var rows = shipRows(), picks = [];
    rows.forEach(function (r) { var sel = (st.ship || {})[r.o.id] || {}, parts = []; if (sel.tub && r.tub) parts.push('tub'); if (sel.kit && r.kit) parts.push('kit'); if (parts.length) picks.push({ o: r.o, parts: parts }); });
    if (!picks.length) return;
    ask('הועמס, יצא לברקן', '<ul class="ship-sum">' + picks.map(function (x) { return '<li><b>' + esc(x.o.tubNum || '—') + '</b> · ' + esc(omodel(x.o)) + ' · ' + x.parts.map(function (p) { return PART_N[p]; }).join(' + ') + '</li>'; }).join('') + '</ul><p class="who">הכול יסומן "על המשאית לברקן". קיט שיוצא עובר ל"בדרך לברקן".</p>', 'כן, הועמס').then(function (ok) {
      if (!ok) return;
      var chain = Promise.resolve();
      picks.forEach(function (x) { chain = chain.then(function () {
        var o = x.o, step = Promise.resolve();
        x.parts.slice().sort().reverse().forEach(function (p) { step = step.then(function () { return scanApply(o, p, 'loadB').then(function () { o = Object.assign({}, o, scanApply.lastU); }); }); }); // tub first, then kit
        return step.then(function () { delete st.ship[x.o.id]; });
      }); });
      chain.then(function () { render(); }, function () { $('banner').hidden = false; $('banner').textContent = 'חלק מהסימונים לא נשמרו. בדקו את החיבור ונסו שוב.'; render(); });
    });
  }
  // stickers: 100 x 150 mm, portrait, one per page
  function stickerHtml(o, p) {
    return '<div class="stk"><div class="stk-top"><span class="stk-brand">MTI</span><span class="stk-part">' + PART_N[p] + '</span></div>' +
      '<div class="stk-num">' + esc(o.tubNum || '----') + '</div><div class="stk-model">' + esc(mname(o.model)) + (o.system ? ' · ' + esc(o.system) : '') + '</div>' + (sideOf(o) ? '<div class="stk-side">' + sideTxt(o) + '</div>' : '') +
      '<div class="stk-qr">' + MTIQR.svg(scanUrl(o, p)) + '</div>' +
      '<div class="stk-foot">' + (o.num ? 'הזמנה ' + esc(o.num) + ' · ' : '') + 'לסרוק בכל העמסה ופריקה</div></div>';
  }
  function printStickers(o, parts) {
    // the kit always goes out with 3 stickers (one per box), the tub with one
    var pages = []; parts.forEach(function (p) { for (var c = 0; c < (p === 'kit' ? 3 : 1); c++) pages.push(stickerHtml(o, p)); });
    $('printArea').innerHTML = '<div class="stks">' + pages.join('') + '</div>';
    var ps = document.createElement('style'); ps.id = 'pageSize'; ps.textContent = '@page { size: 100mm 150mm; margin: 0; }'; document.head.appendChild(ps);
    var t = document.title; document.title = 'מדבקות ' + (o.tubNum || ''); window.print(); document.title = t;
    setTimeout(function () { ps.remove(); }, 1500);
  }
  // second page of the fitter's sheet: A4 cut into 4 tags with the serial and the model, to stick on the tub
  function tagPage(o) {
    var sm = SPA_MODEL[o.model], code = sm ? ((sm.name.match(/MTI-\d+/) || [''])[0]) : (o.model || '');
    code = code.replace(/^MTI-?\s*/, 'MTI - ');
    var one = '<div class="p-tag"><div class="p-tag-in"><div class="p-tag-n"><small>#</small>' + esc(o.tubNum || '') + '</div><div class="p-tag-m">' + esc(code) + '</div></div></div>';
    return '<div class="p-tags">' + one + one + one + one + '</div>';
  }
  // A4 sheet of one order's kit, sent to the browser's print dialog (where it can also be saved as PDF)
  function printKit(o) {
    var lines = o.stage === TR.kitStage ? kitNow(o) : !(o.kitList && o.kitList.length) ? kitDraft(o) : o.kitList, sk = o.sketch || {};
    var facts = kindOf(o) === 'spa' ? [['לקוח', o.customer], ['הזמנה באינטגרל', o.num], ['ספא מס\'', o.tubNum], ['דגם', mname(o.model)], ['איבזור', o.equipName], ['מקום האיבזור', pick(SPA.equipLocs, o.equipLoc)]].filter(function (f) { return f[1]; }) : [['חנות', o.store], ['לקוח', o.customer], ['הזמנה באינטגרל', o.num], ['מספר סידורי', o.tubNum], ['דגם', mname(o.model)], ['מערכת', o.system], ['כיוון', sk.side === 'R' ? 'ימין' : sk.side === 'L' ? 'שמאל' : ''], ['פנס', sk.light === true ? 'יש' : sk.light === false ? 'אין' : ''], ['פאנל', o.panel ? 'כן (מורכב באשדוד)' : 'לא'], ['סוכן', o.agent]].filter(function (f) { return f[1]; });
    var d = new Date(), date = d.getDate() + '/' + (d.getMonth() + 1) + '/' + d.getFullYear();
    $('printArea').innerHTML = '<div class="p-head"><div><div class="p-brand">MTI</div><h1>הזמנת קיט ל' + (kindOf(o) === 'spa' ? 'ספא' : 'ג\'קוזי') + '</h1></div><div class="p-date">' + date + '</div></div>' +
      '<div class="p-facts">' + facts.map(function (f) { return '<div><span>' + esc(f[0]) + '</span><b>' + esc(f[1]) + '</b></div>'; }).join('') + '</div>' +
      '<table class="p-kit"><thead><tr><th class="c">#</th><th>מק"ט</th><th>פריט</th><th class="c">כמות</th></tr></thead><tbody>' +
      (function () { var nr = 0, row = function (x) { return '<tr><td class="c">' + (++nr) + '</td><td class="p-sku">' + esc(x.sku || '') + '</td><td>' + esc(x.n) + '</td><td class="c q">' + esc(x.q) + '</td></tr>'; };
        return kindOf(o) === 'spa' ? SpaKit.grouped(lines).map(function (g) { return '<tr class="p-grp"><th colspan="4">' + esc(g.name) + '</th></tr>' + g.items.map(function (it) { return row(it.l); }).join(''); }) : lines.map(row); })().join('') + '</tbody></table>' +
      (o.notes ? '<p class="p-notes"><b>הערות להזמנה:</b> ' + esc(o.notes) + '</p>' : '') + (sk.notes ? '<p class="p-notes"><b>הערות למאבזר:</b> ' + esc(sk.notes) + '</p>' : '') +
      '<div class="p-sign"><div>הוכן על ידי: ____________________</div><div>תאריך: ______________</div><div>חתימה: ______________</div></div>';
    var t = document.title; document.title = 'קיט ' + (o.tubNum || '') + ' ' + titleOf(o);
    window.print(); document.title = t;
  }
  // The customer approved through the link: move the order on, once, whichever office screen sees it first.
  function autoApprove(orderId, token, a) {
    var ref = col.doc(orderId);
    db.runTransaction(async function (tx) {
      var s = await tx.get(ref); if (!s.exists) return; var o = s.data();
      if (o.stage !== 'approval' || o.approvalToken !== token) return;
      var ev = { s: 'kit', at: new Date().toISOString(), byName: 'הלקוח', note: 'אושר בקישור' + (a.answeredName ? ' על ידי ' + a.answeredName : '') };
      tx.update(ref, { stage: 'kit', stageAt: ev.at, hold: null, history: (o.history || []).concat([ev]) });
    }).catch(function () {});
  }
  function custAnswer(o) { var a = st.appr[o.id]; return a && a.token === o.approvalToken && IDX[o.stage] <= IDX.approval ? a : null; }
  // A small dialog that explains what a button will do, with a final confirm. Escape, the backdrop or "ביטול" cancel.
  function ask(title, body, okText, danger) {
    return new Promise(function (resolve) {
      var box = $('confirmBox'); if (!box) { box = document.createElement('div'); box.id = 'confirmBox'; box.className = 'modal'; document.body.appendChild(box); }
      box.innerHTML = '<div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="cfTitle"><h2 id="cfTitle">' + esc(title) + '</h2><div class="modal-body">' + body + '</div>' +
        '<div class="row"><button class="btn ' + (danger ? 'danger' : 'primary') + ' big" type="button" data-cf="1">' + esc(okText) + '</button><button class="btn big" type="button" data-cf="0">ביטול</button></div></div>';
      box.hidden = false;
      var prev = document.activeElement;
      function done(v) { ask.vals = {}; box.querySelectorAll('input, select, textarea').forEach(function (e) { if (e.id) ask.vals[e.id] = e.value; }); box.hidden = true; box.innerHTML = ''; document.removeEventListener('keydown', key); box.onclick = null; if (prev && prev.focus) try { prev.focus(); } catch (e) {} resolve(v); }
      function key(ev) { if (ev.key === 'Escape') done(false); }
      document.addEventListener('keydown', key);
      box.onclick = function (ev) { var b = ev.target.closest('[data-cf]'); if (b) done(b.dataset.cf === '1'); else if (ev.target === box) done(false); };
      box.querySelector('[data-cf="0"]').focus();
    });
  }
  // the serial's label: "ספא מס'" for spa (Meir, 10/12/2026), "סידורי" for jacuzzi
  function serLbl(o) { return kindOf(o) === 'spa' ? 'ספא מס\'' : 'סידורי'; }
  function orderLine(o) { var ids = [o.tubNum ? serLbl(o) + ' ' + esc(o.tubNum) : '', o.num ? 'הזמנה ' + esc(o.num) : ''].filter(Boolean).join(' · '); return '<div><strong>' + esc(titleOf(o)) + '</strong>' + (ids ? '<div class="who">' + ids + '</div>' : '') + '</div>'; }
  function stepLine(from, to) { return '<div class="cf-step"><span>' + esc(from) + '</span><span aria-hidden="true">←</span><strong>' + esc(to) + '</strong></div>'; }
  function arm(key) { if (st.armed[key]) { st.armed[key] = false; return true; } st.armed[key] = true; setTimeout(function () { if (st.armed[key]) { st.armed[key] = false; st.usersDirty = true; render(); } }, 3500); st.usersDirty = true; render(); return false; }

  function openSketch(o) {
    var model = drawModel(o); if (!model) return;
    var edit = canDraw(o), spa = kindOf(o) === 'spa';
    st.sketchId = o.id;
    if (spa) {
      Sketch.open($('sketchView'), { kind: 'spa', model: model, data: o.sketch || null, readOnly: !edit, title: titleOf(o) + (o.equipName ? ' · ' + o.equipName : ''),
        onClose: function () { st.sketchId = null; },
        readOnlyNote: IDX[o.stage] > IDX.tech ? 'השרטוט ננעל אחרי הבדיקה הטכנית.' : 'תצוגה בלבד.',
        onSave: function (data) { return col.doc(o.id).update({ sketch: data, sketchAt: new Date().toISOString() }); } });
      return;
    }
    // repeating layouts: the jets saved as standard for this model + system (meta/tpl~model~system),
    // and earlier drawn orders of the same model to copy jets from
    var stdRef = db.collection('meta').doc('tpl~' + o.model + '~' + (o.system || '-'));
    var prev = !edit ? [] : st.all.filter(function (x) { return x.id !== o.id && x.model === o.model && kindOf(x) === 'jacuzzi' && x.sketch && (x.sketch.items || []).some(function (i) { return i.type === 'jet'; }); })
      .sort(function (a, b) { return (a.system === o.system ? 0 : 1) - (b.system === o.system ? 0 : 1) || String(b.sketchAt || '').localeCompare(String(a.sketchAt || '')); }).slice(0, 10)
      .map(function (x) { return { label: (x.tubNum || '') + ' · ' + (x.system || '') + ' · ' + titleOf(x), data: x.sketch }; });
    if (!edit) return openJ(null);
    var opened = false; function once(std) { if (opened) return; opened = true; openJ(std); }
    stdRef.get().then(function (d) { once(d.exists ? d.data() : null); }).catch(function () { once(null); });
    setTimeout(function () { once(null); }, 3000);
    function openJ(std) {
    if (st.sketchId !== o.id) return;
    Sketch.open($('sketchView'), {
      std: std, prev: prev,
      onSaveStd: isOffice() ? function (items) { var rec = { items: items, model: o.model, system: o.system || '', at: new Date().toISOString(), by: me.email, byName: me.name || me.email }; return stdRef.set(rec).then(function () { return rec; }); } : null,
      onClose: function () { st.sketchId = null; },
      model: model, system: o.system, data: o.sketch || null, readOnly: !edit || (!o.sketch && !edit),
      title: titleOf(o) + (o.num ? ' · הזמנה ' + o.num : ''),
      readOnlyNote: IDX[o.stage] > IDX.approval ? 'השרטוט אושר על ידי הלקוח ונעול לעריכה.' : 'תצוגה בלבד.',
      onSave: function (data, meta) {
        var token = o.approvalToken || newToken(), at = new Date().toISOString(), b = db.batch();
        b.update(col.doc(o.id), { sketch: data, sketchBlocking: !!meta.blocking, sketchAt: at, approvalToken: token, approvalSentAt: null });
        b.set(apCol.doc(token), { orderId: o.id, customer: o.customer || '', num: o.num || '', model: o.model, system: o.system || '', sketch: data, status: meta.blocking ? 'draft' : 'pending', updatedAt: at });
        o.approvalToken = token;
        if (!meta.blocking) st.scrollSend = true; // bring the send box into view once it appears
        return b.commit();
      }
    });
    refreshSketchSend();
    }
  }

  $('sketchView').addEventListener('click', function (ev) { if (ev.target.closest('#skExtra')) onAct(ev); });
  $('list').addEventListener('click', onAct); $('side').addEventListener('click', onAct); $('alerts').addEventListener('click', onAct);
  // spa kit: a quantity typed in, or another base template chosen
  function onKitChange(ev) {
    var t = ev.target, o;
    if (t.dataset.skq && (o = find(t.dataset.skq))) { var l = spaCurCopy(o), i = +t.dataset.i, v = Math.max(0, parseInt(t.value, 10) || 0); if (!l[i] || l[i].q === v) return; l[i].q = v; saveSpaKit(o, handLeds(spaCurCopy(o), l)); }
    else if (t.dataset.skbase && (o = find(t.dataset.skbase))) { var b = t.value, ser = o.spaKit ? o.spaKit.series : '';
      var go = function () { saveSpaKit(o, SpaKit.gen(o, b, ser), b, ser); };
      if (o.spaKit && o.spaKit.lines) ask('להחליף את קיט הבסיס?', orderLine(o) + '<p>הרשימה תיבנה מחדש לפי ' + esc(b ? SpaKit.baseLabel(b) : 'ריק') + '. השינויים הידניים יימחקו.</p>', 'כן, להחליף').then(function (ok) { if (ok) go(); else render(); });
      else go(); }
  }
  $('list').addEventListener('change', onKitChange); $('side').addEventListener('change', onKitChange);
  function onAct(ev) {
    var a = ev.target.closest('a[data-send]'), o;
    if (a && (o = find(a.dataset.send))) { // the link itself opens WhatsApp / SMS / mail; here we only record that it was sent
      var upd = { approvalSentAt: new Date().toISOString(), approvalVia: a.dataset.ch };
      if (o.stage === 'drawing') { var ev2 = event('approval', 'נשלח ללקוח ב-' + a.dataset.ch); upd.stage = 'approval'; upd.stageAt = ev2.at; upd.history = (o.history || []).concat([ev2]); }
      col.doc(o.id).update(upd).catch(function () {});
      return;
    }
    var b = ev.target.closest('button'); if (!b || b.disabled) return; var d = b.dataset;
    if (d.reload) { hardReload(); return; }
    if (d.apseen) { b.disabled = true; apCol.doc(d.apseen).update({ seenAt: new Date().toISOString(), seenBy: me.email, seenByName: me.name || me.email }).catch(function () { b.disabled = false; }); return; }
    if (d.savetub && (o = find(d.savetub))) { var tv = $('tn-' + o.id).value.trim(), spaSer = kindOf(o) === 'spa'; if (!(spaSer ? /^\d{1,8}$/ : /^\d{4}$/).test(tv)) { $('banner').hidden = false; $('banner').textContent = spaSer ? 'מספר הספא הוא ספרות בלבד.' : 'מספר סידורי הוא 4 ספרות.'; return; } document.activeElement && document.activeElement.blur(); write(o.id, function () { return col.doc(o.id).update({ tubNum: tv }); }); }
    else if (d.savecontact && (o = find(d.savecontact))) { var P = d.pfx || '', pv = cleanPhone($(P + 'ph-' + o.id).value), em = $(P + 'em-' + o.id).value.trim(); if (pv === null) { $('banner').hidden = false; $('banner').textContent = PHONE_ERR; return; } document.activeElement && document.activeElement.blur(); write(o.id, function () { return col.doc(o.id).update({ phone: pv, custEmail: em }); }); }
    else if (d.copy && (o = find(d.copy))) { var link = custLink(o); (navigator.clipboard ? navigator.clipboard.writeText(link) : Promise.reject()).then(function () { b.textContent = 'הקישור הועתק'; }, function () { b.outerHTML = '<input readonly dir="ltr" value="' + esc(link) + '" onfocus="this.select()">'; }); }
    else if (d.edit && (o = find(d.edit))) { st.editId = o.id; st.form = false; st.usersOpen = false; $('form').innerHTML = ''; render(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
    else if (d.open) { st.openId = st.openId === d.open ? null : d.open; st.holdFor = null; var oo = st.openId && find(st.openId); if (oo && oo.stage === 'delivered') st.tab = 'done'; render(); if (WIDE) $('side').scrollTop = 0; }
    else if (d.svcopen && (o = find(d.svcopen))) (function (o) {
      ask('פתיחת קריאת שירות', orderLine(o) + SH.serviceFields(), 'פתיחת קריאה').then(function (ok) {
        var vv = ask.vals || {}, note = (vv.svcNote || '').trim().slice(0, 300); if (!ok || !note) return;
        write(o.id, function () { var ev4 = event('delivered', 'נפתחה קריאת שירות: ' + note); return col.doc(o.id).update({ service: { open: true, note: note, date: vv.svcDate || '', time: vv.svcTime || '', at: ev4.at, by: me.email, byName: me.name || me.email }, history: (o.history || []).concat([ev4]) }); }); });
    })(o);
    else if (d.svcdone && (o = find(d.svcdone))) (function (o) {
      ask('השירות בוצע?', orderLine(o) + '<p>' + esc(o.service.note) + '</p>', 'כן, בוצע').then(function (ok) { if (!ok) return;
        write(o.id, function () { var ev5 = event('delivered', 'השירות בוצע: ' + o.service.note); return col.doc(o.id).update({ service: Object.assign({}, o.service, { open: false, doneAt: ev5.at, doneName: me.name || me.email }), history: (o.history || []).concat([ev5]) }); }); });
    })(o);
    else if (d.sketch && (o = find(d.sketch))) { if (o.sketch || canDraw(o)) openSketch(o); }
    else if (d.next && (o = find(d.next))) { var nx = nextStage(o), cur = STAGES[IDX[o.stage]]; if (nx && canAct(cur)) (function (o, nx, cur) {
      var reqStep = cur.wait, bkReq = reqStep && me.role === 'barkan', extra = bkReq ? '<div class="who">המשרד יקבל התראה להכין את הקיט. מהרגע הזה מתחילה שרשרת הייצור וספירת הזמן.</div>' : reqStep ? '<label class="f">תאריך שהלקוח ביקש לאספקה (לא חובה)<input type="date" id="reqDate"></label><div class="who">מהרגע הזה מתחילה שרשרת הייצור וספירת הזמן.</div>' : o.stage === TR.kitStage ? '<div class="who">' + (kindOf(o) === 'spa' ? 'רשימת הקיט תינעל ותעבור למחסן כמו שהיא עכשיו.' : 'רשימת הקיט תינעל כמו שהיא עכשיו.') + '</div>' : nx.k === 'delivered' ? '<div class="who">ההזמנה תעבור לרשימת "' + doneWord(kindOf(o)) + '" ולא תופיע יותר במעקב.</div>' : '';
      if (kindOf(o) === 'shower') extra = SH.stepFields(cur.k, o, st.orders) + extra;
      ask(doneTxt(cur) + '?', orderLine(o) + stepLine(cur.n, nx.n) + '<div class="who">מי ממשיך: ' + esc(nx.who || '—') + '</div>' + extra, 'כן, ' + doneTxt(cur)).then(function (ok) { if (!ok) return;
        // the return trip is marked by button for now (no sticker printer in Barkan): keep the "on the truck" list right too
        var ex = reqStep ? { deliveryReq: { at: new Date().toISOString(), date: ((ask.vals || {}).reqDate || ''), by: me.email, byName: me.name || me.email, fromBarkan: !!bkReq } } : o.stage === TR.kitStage ? { kitList: kitNow(o).map(function (x) { return { n: x.n, q: x.q, sku: x.sku || '', done: false }; }) } : null;
        if (kindOf(o) === 'jacuzzi' && nx.k === 'toAshdod') ex = { tubLoc: locMark('truckA') };
        if (kindOf(o) === 'jacuzzi' && o.stage === 'toAshdod') ex = { tubLoc: locMark('ashdod') };
        if (kindOf(o) === 'shower') ex = SH.stepSave(cur.k, ask.vals, o);
        if (ex && ex._stop) return; // a shower whose customer has not chosen everything yet does not move on
        var to = nx.k; if (ex && ex._to) { to = ex._to; delete ex._to; } // a shower measured but not closed goes to the office's follow-up list
        write(o.id, function () { return move(o, to, null, ex); });
        if (kindOf(o) === 'spa' && o.stage === TR.kitStage && ex && ex.kitList) learnSpaKit(o, ex.kitList); });
    })(o, nx, cur); }
    else if (d.kitadd && (o = find(d.kitadd))) { var kn = $('kn-' + o.id).value.trim().slice(0, 80), kq = parseInt($('kq-' + o.id).value, 10) || 1, ks = $('ks-' + o.id).value.trim().slice(0, 20); if (!kn) return; document.activeElement && document.activeElement.blur(); write(o.id, function () { return col.doc(o.id).update({ kitExtra: (o.kitExtra || []).concat([{ n: kn, q: kq, sku: ks }]) }); }); }
    else if (d.skdel && (o = find(d.skdel))) { var l1 = spaCurCopy(o); l1.splice(+d.i, 1); saveSpaKit(o, handLeds(spaCurCopy(o), l1)); }
    else if (d.skadd && (o = find(d.skadd))) { var raw = $('ska-' + o.id).value.trim(), aq = parseInt($('skaq-' + o.id).value, 10) || 1; if (!raw) return;
      var mm = /^(\d{4,6})\b/.exec(raw), sku = mm ? mm[1] : '', nm = sku ? (SpaKit.nameOf(sku) || raw.replace(/^\d+\s*·?\s*/, '') || sku) : raw.slice(0, 80);
      var l2 = spaCurCopy(o), ex = sku && l2.find(function (l) { return l.sku === sku; }); if (ex) ex.q += aq; else l2.push({ sku: sku, n: nm, q: aq }); document.activeElement && document.activeElement.blur(); saveSpaKit(o, handLeds(spaCurCopy(o), l2)); }
    else if (d.skser && (o = find(d.skser))) { saveSpaKit(o, SpaKit.swap(spaCurCopy(o), d.s).lines, null, d.s); }
    else if (d.skback && (o = find(d.skback))) { var pl = spaProposal(o).find(function (l) { return (l.sku || l.n) === d.k; }); if (!pl) return; var l3 = spaCurCopy(o); l3.push({ sku: pl.sku, n: pl.n, q: pl.q }); saveSpaKit(o, handLeds(spaCurCopy(o), l3)); }
    else if (d.later && (o = find(d.later)) && (d.f === 'equipLoc' || d.f === 'install')) { if (o[d.f] === d.v) return; var up = {}; up[d.f] = d.v; write(o.id, function () { return col.doc(o.id).update(up); }); }
    else if (d.skreset && (o = find(d.skreset))) { if (st.armReset !== o.id) { st.armReset = o.id; render(); setTimeout(function () { if (st.armReset === o.id) { st.armReset = null; render(); } }, 3500); return; }
      st.armReset = null; write(o.id, function () { return col.doc(o.id).update({ spaKit: null }); }); }
    else if (d.kitdel && (o = find(d.kitdel))) { var ke = (o.kitExtra || []).slice(); ke.splice(+d.i, 1); write(o.id, function () { return col.doc(o.id).update({ kitExtra: ke }); }); }
    else if (d.rcv && (o = find(d.rcv))) (function (o, part, stock) {
      var other = part === 'rcvTub' ? 'rcvKit' : 'rcvTub', what = part === 'rcvTub' ? 'האמבטיה' : 'הקיט', both = !!o[other] && o.stage === 'toBarkan';
      ask(stock ? 'לקחת אמבטיה מהמלאי בברקן?' : part === 'rcvTub' ? 'האמבטיה התקבלה מאשדוד?' : 'הקיט התקבל בברקן?', orderLine(o) + (both ? stepLine(STAGES[IDX.toBarkan].n, STAGES[IDX.fitting].n) + '<div class="who">גם ' + (part === 'rcvTub' ? 'הקיט' : 'האמבטיה') + ' כבר בברקן, אז ההזמנה עוברת לאיבזור.</div>' : '<div class="who">' + (o[other] ? '' : 'עדיין מחכים ל' + (part === 'rcvTub' ? 'קיט' : 'אמבטיה') + '.') + '</div>') + (stock ? '<div class="who">לא צריך לשלוח אמבטיה מאשדוד.</div>' : ''), stock ? 'כן, יש במלאי' : 'כן, התקבל').then(function (ok) {
        if (!ok) return; var x = {}; x[part] = rcvMark(); if (stock) x[part].stock = true; if (part === 'rcvTub') x.tubMissing = null;
        var lk = part === 'rcvTub' ? 'tubLoc' : 'kitLoc'; if (o[lk] && o[lk].at === 'truckB') x[lk] = locMark('barkan'); // received by the button: off the truck
        write(o.id, function () { return both ? move(o, 'fitting', (stock || (o.rcvTub && o.rcvTub.stock) ? 'אמבטיה מהמלאי בברקן, הקיט התקבל' : 'האמבטיה והקיט התקבלו בברקן'), x) : col.doc(o.id).update(x); }); });
    })(o, d.part, !!d.stock);
    else if (d.tubmiss && (o = find(d.tubmiss))) (function (o) {
      ask('האמבטיה לא התקבלה בברקן?', orderLine(o) + '<p>ההזמנה תופיע במשרד ובמחסן אשדוד ברשימת "צריך לשלוח אמבטיה לברקן", עד שתסמנו כאן שהאמבטיה התקבלה.</p>', 'כן, לא התקבלה', true).then(function (ok) {
        if (ok) write(o.id, function () { return col.doc(o.id).update({ tubMissing: rcvMark() }); }); });
    })(o);
    else if (d.tubsent && (o = find(d.tubsent))) (function (o) {
      ask('האמבטיה נשלחה לברקן?', orderLine(o) + '<p>ההזמנה תישאר ברשימת המעקב עד שבברקן יאשרו שהאמבטיה התקבלה.</p>', 'כן, נשלחה').then(function (ok) {
        if (ok) write(o.id, function () { var m = Object.assign({}, o.tubMissing, { sentAt: new Date().toISOString(), sentBy: me.email, sentName: me.name || me.email }); return col.doc(o.id).update({ tubMissing: m }); }); });
    })(o);
    else if (d.urg && (o = find(d.urg))) (function (o) {
      ask('דחוף לברקן', orderLine(o) + '<p>ההזמנה תופיע בראש הרשימה ובתיבה "דחוף לברקן", ושלומי יתבקש לעדכן מתי היא יוצאת מברקן.</p>', 'סימון כדחוף').then(function (ok) {
        if (!ok) return; var need = '';
        write(o.id, function () { return col.doc(o.id).update({ urgent: { need: need, at: new Date().toISOString(), by: me.email, byName: me.name || me.email } }); }); });
    })(o);
    else if (d.unurg && (o = find(d.unurg))) write(o.id, function () { return col.doc(o.id).update({ urgent: null }); });
    else if (d.eta && (o = find(d.eta))) { var ev3 = $('eta-' + o.id).value; if (!ev3) return; document.activeElement && document.activeElement.blur();
      write(o.id, function () { return col.doc(o.id).update({ bkEta: { date: ev3, at: new Date().toISOString(), by: me.email, byName: me.name || me.email } }); }); }
    else if (d.rcvundo && (o = find(d.rcvundo))) (function (o, part) {
      ask('ביטול הקבלה', orderLine(o) + '<p>' + (part === 'rcvTub' ? 'האמבטיה' : 'הקיט') + ' יסומן שוב כ"עוד לא התקבל".</p>', 'כן, לבטל').then(function (ok) { if (!ok) return; var x = {}; x[part] = null; write(o.id, function () { return col.doc(o.id).update(x); }); });
    })(o, d.part);
    else if (d.kitprint && (o = find(d.kitprint))) printKit(o);
    else if (d.erpgo && (o = find(d.erpgo))) { var old = (st.erp || {})[o.id] || {}, tc = $('erpTub-' + o.id), sd = o.sketch && o.sketch.side;
      var req = { orderId: o.id, serial: o.tubNum || '', model: o.model || '', side: MODEL[o.model] && MODEL[o.model].sides ? (sd === 'R' || sd === 'L' ? sd : '') : '', color: o.tubColor || 'לבן',
        noTub: !!(o.rcvTub && o.rcvTub.stock), tubCode: tc ? tc.value.replace(/\D/g, '').slice(0, 10) : (old.tubCode || ''), kit: erpKit(o), status: 'new', error: '', note: '',
        sent: old.sent || {}, at: new Date().toISOString(), by: me.email, byName: me.name || me.email };
      if (old.sent && old.sent.kit) req.kit = []; // the kit order is already in Integral: only the tub is left
      write(o.id, function () { return db.collection('erpOrders').doc(o.id).set(req); }); }
    else if (d.erpok && (o = find(d.erpok))) (function (o) { var r = (st.erp || {})[o.id]; if (!r || r.status !== 'draft') return; var dr = r.drafts || {};
      ask('לשלוח לאינטגרל?', orderLine(o) + '<p>' + [dr.kit ? 'הזמנת קיט · ' + dr.kit.totalInc + ' ₪ כולל מע"מ' : '', dr.tub ? 'הזמנת אמבטיה · ' + dr.tub.totalInc + ' ₪ כולל מע"מ' : ''].filter(Boolean).join('<br>') + '</p><p class="who">ההזמנות ייפתחו באינטגרל ללקוח 2992 (ברקן). אי אפשר לבטל אותן מכאן, רק באינטגרל.</p>', 'כן, לשלוח').then(function (ok) {
        if (ok) write(o.id, function () { return db.collection('erpOrders').doc(o.id).update({ status: 'approved', approvedTotals: { kit: dr.kit ? dr.kit.totalInc : 0, tub: dr.tub ? dr.tub.totalInc : 0 }, approvedBy: me.name || me.email, approvedAt: new Date().toISOString() }); }); }); })(o);
    else if (d.erpdel && (o = find(d.erpdel))) write(o.id, function () { return db.collection('erpOrders').doc(o.id).delete(); });
    else if (d.stk && (o = find(d.stk))) printStickers(o, d.parts.split(','));
    else if (d.skprint && (o = find(d.skprint))) printSketch(o);
    else if (d.skipappr && (o = find(d.skipappr))) (function (o) { ask('דילוג על אישור הלקוח', orderLine(o) + stepLine(STAGES[IDX[o.stage]].n, STAGES[IDX.kit].n) +
      '<p>משתמשים בזה רק כשהלקוח כבר אישר סקיצה עם ההזמנה. לא יישלח קישור לאישור, ובהיסטוריה יירשם שהאישור דולג.</p>' + (o.sketch ? '' : '<p class="who">אין שרטוט במערכת: את רשימת הקיט ממלאים ידנית.</p>'), 'כן, לדלג ולעבור להזמנת קיט').then(function (ok) {
      if (ok) write(o.id, function () { return move(o, 'kit', 'דילוג על אישור הלקוח: סקיצה מאושרת בהזמנה'); }); }); })(o);
    else if (d.fail && (o = find(d.fail))) (function (o) { ask('הבדיקה נכשלה?', orderLine(o) + stepLine(STAGES[IDX[o.stage]].n, STAGES[IDX.toBarkan].n) + '<p>הג\'קוזי חוזר לברקן לתיקון.</p>', 'כן, להחזיר לברקן', true).then(function (ok) {
      if (ok) write(o.id, function () { var k = rcvMark(); k.fix = true; return move(o, 'toBarkan', 'הבדיקה נכשלה, חוזר לברקן', { rcvTub: null, rcvKit: k }); }); }); })(o);
    else if (d.holdopen) { st.holdFor = d.holdopen; render(); }
    else if (d.hold && (o = find(d.hold))) {
      var reason = d.reason || (($('holdTxt') || {}).value || '').trim(); if (!reason) return;
      st.holdFor = null; write(o.id, function () { return col.doc(o.id).update({ hold: { reason: reason.slice(0, 80), at: new Date().toISOString(), by: me.email } }); });
    }
    else if (d.unhold && (o = find(d.unhold))) write(o.id, function () { return col.doc(o.id).update({ hold: null }); });
    else if (d.undo && (o = find(d.undo))) (function (o) { var hs = (o.history || []).slice(0, -1), last = hs[hs.length - 1]; if (!last) return;
      ask('חזרה שלב אחד', orderLine(o) + stepLine(STAGES[IDX[o.stage]] ? STAGES[IDX[o.stage]].n : o.stage, (STAGES[IDX[last.s]] || { n: last.s }).n) + '<p>העדכון האחרון בהיסטוריה יימחק.</p>', 'כן, לחזור שלב').then(function (ok) {
      if (ok) write(o.id, function () { var u = { stage: (kindOf(o) === 'jacuzzi' && J_OLD[last.s]) || last.s, stageAt: last.at, history: hs }; if (kindOf(o) === 'jacuzzi' && IDX[last.s] < IDX.toBarkan) { if (o.rcvKit) u.rcvKit = null; if (o.kitLoc) u.kitLoc = null; } return col.doc(o.id).update(u); }); }); })(o);
    else if (d.del && (o = find(d.del)) && canDelete(o)) (function (o) { var sh = kindOf(o) === 'shower'; ask('מחיקת ההזמנה', orderLine(o) + '<p>ההזמנה, ' + (sh ? 'טופס המדידה, התמונות' : 'השרטוט') + ' וההיסטוריה שלה יימחקו לגמרי. אי אפשר לשחזר.</p>', 'כן, למחוק לצמיתות', true).then(function (ok) {
      if (ok) { if (st.openId === o.id) st.openId = null; write(o.id, async function () {
        if (o.approvalToken) apCol.doc(o.approvalToken).delete().catch(function () {});
        if (sh) { // the measuring form's pictures and the customer's signing copy go with the order
          if (o.sign && o.sign.token) db.collection('wapprovals').doc(o.sign.token).delete().catch(function () {});
          try { var m = await col.doc(o.id).collection('media').get(); await Promise.all(m.docs.map(function (x) { return x.ref.delete(); })); } catch (e) {}
        }
        return col.doc(o.id).delete(); }); } }); })(o);
  }
  $('tiles').addEventListener('click', function (ev) { var b = ev.target.closest('[data-loc]'); if (!b) return; st.loc = st.loc === b.dataset.loc ? '' : b.dataset.loc; st.stageF = ''; st.tab = 'open'; render(); });
  $('tabs').addEventListener('click', function (ev) {
    var b = ev.target.closest('button'); if (!b) return;
    if (b.dataset.tab) { st.tab = b.dataset.tab; if (st.tab === 'done') st.loc = ''; } else if (b.dataset.locClear) { st.loc = ''; st.stageF = ''; }
    render();
  });
  $('q').addEventListener('input', function () { st.q = this.value; renderList(new Date()); });
  $('agentSel').addEventListener('change', function () { st.agent = this.value; render(); });
  $('stageSel').addEventListener('change', function () { var v = this.value; if (v.indexOf('loc:') === 0) { st.loc = v.slice(4); st.stageF = ''; } else { st.stageF = v; st.loc = ''; } if (v) st.tab = (STAGES[IDX[v]] || {}).wait ? 'wait' : 'open'; render(); });
  $('newBtn').addEventListener('click', function () { st.form = !st.form || !!st.editId; st.editId = null; st.usersOpen = false; $('form').innerHTML = ''; render(); if (st.form) $('nCust').focus(); });
  // the spa sketch templates (spa-tpl.js): Meir and Kobi arrange the drilling layout of each model + level once
  if (window.SpaTpl && $('tplBtn')) { SpaTpl.init({ db: db, esc: esc, fmt: fmt, ask: ask, user: function () { return me || {}; }, model: function (m) { return spaDrawModel(m) || {}; } });
    $('tplBtn').addEventListener('click', function () { if (canTpl()) SpaTpl.show(); }); }
  $('usersBtn').addEventListener('click', function () { st.usersOpen = !st.usersOpen; st.form = false; st.usersDirty = true; render(); });
  $('form').addEventListener('input', function (ev) {
    if (ev.target.id !== 'nTub' || st.kind !== 'jacuzzi' || st.editId) return;
    var auto = pad4(Math.max(st.nextSerial, serialFloor())), man = ev.target.value.trim() !== auto, w = $('nWarn');
    if (man) ev.target.dataset.manual = '1'; else delete ev.target.dataset.manual;
    w.hidden = !man; w.textContent = man ? 'מספר ידני (לג\'קוזי שכבר קיבל מספר). המספור האוטומטי ימשיך מ-' + auto + '.' : '';
  });
  $('form').addEventListener('change', function (ev) {
    if (ev.target.id === 'nTapFin') document.querySelectorAll('.pick[data-for="nTap"] button[data-val]').forEach(function (b) { var im = b.querySelector('img'); if (im) im.src = tapImg(b.dataset.val, ev.target.value); });
    var o = st.editId ? find(st.editId) : null;
    if (ev.target.id === 'nModel' && st.kind === 'spa') { $('nEquip').innerHTML = equipOpts(ev.target.value, ''); $('ozWrap').innerHTML = ozoneChk('', $('nOzone') && $('nOzone').checked); }
    if (ev.target.id === 'nEquip' && st.kind === 'spa') $('ozWrap').innerHTML = ozoneChk(ev.target.value, $('nOzone') && $('nOzone').checked);
    if (ev.target.id === 'nModel' && st.kind === 'jacuzzi' && o) { var w = $('nWarn'), ch = o.sketch && ev.target.value !== o.model; w.hidden = !ch; w.textContent = ch ? 'שינוי הדגם מוחק את השרטוט הקיים, וצריך לשרטט ולשלוח ללקוח מחדש.' : ''; }
  });
  function formValues() {
    var val = function (id) { var el = $(id); return el ? el.value.trim() : ''; }, on = function (id) { var el = $(id); return !!(el && el.checked); };
    var agentName = val('nAgent'), ag = users.find(function (u) { return u.role === 'agent' && u.name === agentName; });
    var d = { num: val('nNum'), customer: val('nCust'), store: val('nStore'), model: val('nModel'), phone: val('nPhone'), notes: val('nNotes'), agent: agentName, agentEmail: ag ? ag.email : '' };
    if (st.kind === 'shower') Object.assign(d, SH.formValues(val, st.editId ? find(st.editId) : null)), delete d.model;
    else if (st.kind === 'spa') {
      var m = SPA_MODEL[d.model], en = val('nEquip'), eq = m && m.equip.find(function (e) { return e[1] === en; });
      delete d.agent; delete d.agentEmail; // spa orders have no agent and no address: editing leaves any old values as they were
      Object.assign(d, { kind: 'spa', equipName: en, equip: eq ? eq[0] : '', acrylic: val('nAcrylic'), cabinet: val('nCabinet'), phase: val('nPhase'), 
        delivery: val('nDelivery'), controller: val('nController'), jetSeries: val('nJetSer'), lightSides: parseInt(val('nLights'), 10) || 0,
        touch4: on('nTouch4'), ozone: on('nOzone') || !!(window.SpaKit && SpaKit.ozoneStd({ equipName: en })), uv: on('nUv'), wifi: on('nWifi'), waterfall: on('nWaterfall'), blower: on('nBlower'),
        acc: SPA.accessories.filter(function (a, k) { return on('nAcc' + k); }).map(function (a) { return a[0]; }) });
    } else Object.assign(d, { system: val('nSys'), custEmail: val('nEmail'), panel: on('nPanel'), tubColor: val('nTubColor') || 'לבן',
      tap: val('nTap'), tapFin: val('nTapFin'), pillow: val('nPillow'), pillowColor: val('nPillowColor'), pillowQty: Math.max(1, Math.min(4, parseInt(val('nPillowQty'), 10) || 1)), waste: val('nWaste') });
    return d;
  }
  $('form').addEventListener('click', async function (ev) {
    var pb = ev.target.closest('.pick button[data-val]');
    if (SH && SH.rowsClick(ev)) return;
    if (pb) { var row = pb.closest('.pick'); $(row.dataset.for).value = pb.dataset.val; row.querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === pb); }); return; }
    if (ev.target.id === 'nCancel') { st.form = false; st.editId = null; render(); return; }
    if (ev.target.id !== 'nSave') return;
    var d = formValues(), o = st.editId ? find(st.editId) : null;
    // a shower goes out to be measured with whatever is known (Meir, 13/12/2026): any one detail is enough to find the card again
    if (!d.customer && !d.num && !d.store && !(st.kind === 'shower' && (d.phone || d.city || d.address))) { $('nErr').textContent = st.kind === 'shower' ? 'צריך לפחות פרט אחד: לקוח, חנות, טלפון או עיר.' : 'צריך לפחות לקוח או מספר הזמנה.'; return; }
    var mdl = MODEL[d.model]; if (st.kind === 'jacuzzi' && mdl && d.system === 'TITANIUM' && mdl.jb && !mdl.jt) { $('nErr').textContent = 'לפי הקטלוג אין ל-' + mdl.code + ' מערכת TITANIUM.'; return; }
    var tub = st.kind === 'spa' && !o ? ($('nTub').value || '').trim() : ''; if (tub && !/^\d{1,8}$/.test(tub)) { $('nErr').textContent = 'מספר הספא הוא ספרות בלבד.'; return; }
    if (d.phone) { var cp = cleanPhone(d.phone); if (cp === null) { $('nErr').textContent = PHONE_ERR; var pe = $('nPhone'); if (pe) pe.focus(); return; } d.phone = cp; }
    ev.target.disabled = true;
    try {
      if (o) { // a changed model makes the old drawing meaningless: drop it and its customer link
        if (st.kind === 'jacuzzi' && o.sketch && d.model !== o.model) { if (o.approvalToken) apCol.doc(o.approvalToken).delete().catch(function () {}); Object.assign(d, { sketch: null, sketchBlocking: false, approvalToken: newToken(), approvalSentAt: null }); }
        await col.doc(o.id).update(d);
      } else {
        var ev0 = event(st.kind === 'spa' ? 'draft' : st.kind === 'shower' ? STAGES[0].k : 'drawing');
        var order = Object.assign(d, { stage: ev0.s, stageAt: ev0.at, hold: null, history: [ev0], createdAt: ev0.at });
        if (st.kind === 'spa') { order.tubNum = tub; await col.add(order); }
        else if (st.kind === 'shower') await col.add(order); // no serial number: the order / purchase number identifies a shower
        else {
          order.approvalToken = newToken();
          var tn = $('nTub'), manual = tn && tn.dataset.manual ? tn.value.trim() : '';
          if (tn && tn.dataset.manual) {
            if (!/^\d{4}$/.test(manual)) { ev.target.disabled = false; $('nErr').textContent = 'מספר סידורי הוא 4 ספרות.'; return; }
            var dup = st.all.find(function (x) { return kindOf(x) === 'jacuzzi' && x.tubNum === manual; });
            if (dup) { ev.target.disabled = false; $('nErr').textContent = 'המספר ' + manual + ' כבר קיים בהזמנה של ' + titleOf(dup) + '.'; return; }
            order.tubNum = manual; await col.add(order);
          } else
          // take the next serial and save the order together, so two people opening orders at once never get the same number
          await db.runTransaction(async function (tx) {
            var s = await tx.get(counterRef), n = Math.max(s.exists && s.data().serial ? s.data().serial : FIRST_SERIAL, serialFloor());
            order.tubNum = pad4(n);
            tx.set(col.doc(), order); tx.set(counterRef, { serial: n + 1 });
          });
        }
      }
      st.form = false; st.editId = null; render();
    } catch (e) { ev.target.disabled = false; $('nErr').textContent = 'ההזמנה לא נשמרה. נסו שוב.'; }
  });
  $('usersPanel').addEventListener('click', async function (ev) {
    var b = ev.target.closest('button'); if (!b) return;
    if (b.id === 'uClose') { st.usersOpen = false; render(); return; }
    if (b.dataset.udel) { if (arm('u' + b.dataset.udel)) { try { await usersCol.doc(b.dataset.udel).delete(); } catch (e) {} } return; }
    if (b.id !== 'uAdd') return;
    var email = $('uEmail').value.trim().toLowerCase(), name = $('uName').value.trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { $('uErr').textContent = 'כתובת המייל לא תקינה.'; return; }
    try { await usersCol.doc(email).set({ role: $('uRole').value, name: name, createdAt: new Date().toISOString() }); $('uEmail').value = ''; $('uName').value = ''; $('uErr').textContent = ''; }
    catch (e) { $('uErr').textContent = 'המשתמש לא נשמר. נסו שוב.'; }
  });
  // shower.js gets what it needs from here (its own clicks, Eli's screen, the pickups list)
  if (SH) SH.attach({ me: function () { return me; }, st: st, col: col, db: db, write: write, ask: ask, askVals: function () { return ask.vals || {}; }, event: event, move: move, fmt: fmt,
    render: render, find: find, orderLine: orderLine, isOffice: isOffice, isAdmin: isAdmin, listen: function (u) { unsub.push(u); } });
  $('usersPanel').addEventListener('change', async function (ev) {
    var s = ev.target.closest('select[data-urole]'); if (!s) return;
    try { await usersCol.doc(s.dataset.urole).update({ role: s.value }); } catch (e) {}
  });
})();
