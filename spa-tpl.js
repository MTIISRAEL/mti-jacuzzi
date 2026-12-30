/* Spa sketch templates ("תבניות סקיצה", Meir 22/12/2026): the drilling layout of every spa model + level, arranged once by Meir and Kobi.
   Right: the items with their quantities. Left: the top view. The two always match: a change on one side shows on the other.
   Quantities start from the newest kit of the model + level (SpaKit.BASE); positions start from spa-layouts.js (the old drawings).
   Saved in meta/spask~<model|level>; the mini LEDs are one layout per model, in meta/spask~<model|*>. Nothing here changes a kit or an order. */
window.SpaTpl = (function () {
  'use strict';
  // type: name, radius in cm, colour. The order is the order of the list.
  var T = {
    j2: ['ג\'ט 2"', 2.5, '#facc15'], j3: ['ג\'ט 3"', 3.8, '#84cc16'], j4: ['ג\'ט 4"', 5.1, '#ec4899'], j5: ['ג\'ט 5"', 6.4, '#1e3a8a'],
    blow: ['ג\'ט בלאוור', 1.9, '#0ea5e9'], swim: ['ג\'ט שחייה 5"', 6.4, '#0f766e'], bell: ['ג\'ט מפוחית', 6.4, '#134e4a'], sweep: ['ג\'ט סרקולציה', 2.5, '#a16207'],
    lam: ['ג\'ט מפל (למינר)', 2.5, '#f43f5e'], oz: ['ג\'ט אוזון', 2.2, '#7c3aed'], suc: ['יניקה 2"', 6.3, '#881337'], suc15: ['יניקה 1.5"', 4.3, '#2563eb'],
    drain: ['ניקוז', 3.5, '#6b21a8'], led: ['פנס 5"', 6.4, '#eab308'], air: ['וסת אוויר', 3.8, '#94a3b8'], valve: ['ברז מפל / מזרקה', 3.8, '#0c4a6e'],
    div: ['דיברטר', 3.8, '#475569'], ftn: ['מזרקה', 3.8, '#dc2626'], wf: ['מפל 6"', 4, '#db2777'], mush: ['פטרייה', 4, '#986a9e'], ball: ['כדור בדולח', 4, '#800040'],
    skim: ['סקימר', 8, '#0f172a'], hand: ['ידית', 3, '#f97316'], mini: ['מיני לד מסביב', 1.6, '#15803d']
  };
  var ORDER = Object.keys(T), JETS = ['j2', 'j3', 'j4', 'j5'], NUM = { j2: '2', j3: '3', j4: '4', j5: '5' };
  // ERP item number -> type; everything else in the kit is not drilled in the shell
  var SKU = {};
  function map(t, list) { list.forEach(function (s) { SKU[s] = t; }); }
  map('j2', ['90002', '90000', '90007', '90017', '49620', '49632', '41185', '41180', '90510', '90520']);
  map('j3', ['90103', '90100', '90008', '90011', '90018', '49630', '49622', '49634', '41186', '41181', '90560', '90570']);
  map('j4', ['90206', '90200', '49640', '49642', '41187', '41182']); map('j5', ['49650', '49652', '90016', '90024', '41188', '41183']);
  map('blow', ['49305', '49610']); map('swim', ['49413', '49408', '49600']); map('bell', ['49656']); map('sweep', ['49682']); map('lam', ['48524']);
  map('suc', ['49135', '49130', '49112']); map('suc15', ['49115', '49111']); map('drain', ['49410', '49415', '49416']); map('led', ['48670']);
  map('air', ['49660', '49510', '49775']); map('valve', ['48547', '48545']); map('div', ['49505', '49506']); map('ftn', ['48541']); map('wf', ['48530']); map('mush', ['48544']);
  map('skim', ['49000', '49001', '49012', '49015', '49016', '49017', '49018', '49020', '49021', '49022', '49105']); map('hand', ['46520', '46515']);
  // who works here; Kobi and Meir only
  var USERS = ['mti.israel.ltd@gmail.com', 'mti.kobi@gmail.com'];
  var BG = { '30540': 'img/spa/tpl-30540.jpg' }, FAINT = { '32100': 0.5, '31201': 0.6 };
  // printed on the fitter's sheet inside the mark, so it also reads in black and white; the jets show their size
  var CODE = { suc: 'י2', suc15: 'י1', led: 'פ', drain: 'נ', air: 'ו', valve: 'ב', div: 'ד', ftn: 'מז', wf: 'מפ', mush: 'פט', ball: 'כד', skim: 'ס', swim: 'ש5', sweep: 'סר', lam: 'ל', oz: 'או' };
  var ONLY = { led: '48670', oz: '49216', mini: '48665' }; // always these, also when the kit template does not list them
  var LEVELS = ['אורבן', 'איזי', 'בייסיק', 'סילבר', 'גולד', 'דוא"מ', 'מיוחד', 'טיטניום'], W = 1000;

  var api = null, saved = {}, off = {}, ats = {}, gone = null, drill = {}, scr = 'list', cur = null, host = null, seq = 0, view = { zoom: 1, free: true, hi: '' }, drag = null;
  function $(id) { return document.getElementById(id); }
  function seed() { return window.MTI_SPA_LAYOUTS || { s: {}, m: {}, l: {} }; }
  function esc(s) { return api.esc(s); }
  function canUse(email) { return USERS.indexOf(String(email || '').toLowerCase()) > -1; }
  function modelOf(key) { return key.split('|')[0]; }
  function levelOf(key) { return key.split('|').slice(1).join('|'); }
  function lvName(l) { return l === 'דוא"מ' ? 'דואל מוטור' : l; }
  function mName(m) { return String(api.model(m).name || m).replace(/\s*MTI-\d+$/, function (x) { return m === '34300' || m === '34500' || m === '34600' ? x : ''; }); }
  function widthCm(m) { return api.model(m).w || 200; }
  function docId(key) { return 'spask~' + key.replace(/\//g, '-'); }
  function r4(v) { return Math.round(v * 10000) / 10000; }

  // quantities of the newest kit, by type
  function kitCounts(key) {
    var b = window.SpaKit && SpaKit.BASE[key], c = {};
    if (b) b.lines.forEach(function (l) { var t = SKU[l[0]]; if (t) c[t] = (c[t] || 0) + (+l[1] || 0); });
    if (!c.led) c.led = 1; // always, in every kit
    var lv = levelOf(key); if (lv !== 'אורבן' && lv !== 'סילבר') c.oz = 1; // the ozone jet comes with every other level
    return c;
  }
  function keys() { // every model + level that has a kit and a picture
    var out = {}; Object.keys(seed().l).forEach(function (k) { out[k] = 1; });
    if (window.SpaKit) Object.keys(SpaKit.BASE).forEach(function (k) { if (seed().s[modelOf(k)]) out[k] = 1; });
    Object.keys(saved).forEach(function (k) { if (levelOf(k) !== '*' && seed().s[modelOf(k)]) out[k] = 1; });
    return Object.keys(out).filter(function (k) { return !off[k]; });
  }
  // the model's main sketch: a level that has no sketch of its own (deleted, or never had one) starts as a copy of it
  function mainOf(m, not) {
    return keys().filter(function (k) { return modelOf(k) === m && k !== not && !(not && !saved[k] && !seed().l[k]); }).sort(function (a, b) {
      var t = function (k) { return levelOf(k) === 'טיטניום' ? 1 : 0; }, n = function (k) { return ((saved[k] || {}).items || (seed().l[k] || {}).p || []).length; }; return t(b) - t(a) || n(b) - n(a); })[0] || '';
  }
  function isCopy(key) { return !!(off[key] || (saved[key] && saved[key].copy) || (!seed().l[key] && !saved[key])); }
  function hasKit(key) { return !!(window.SpaKit && SpaKit.BASE[key]); }
  function kitKey(key) { return hasKit(key) ? key : mainOf(modelOf(key), key) || key; }
  function item(t, x, y, c, dx, dy) { var o = { id: ++seq, t: t, x: x, y: y }; if (c) o.c = 1; if (dx != null) { o.dx = dx; o.dy = dy; } return o; } // dx, dy: a handle's half length, from its middle to a hole
  function minis(m) {
    var d = saved[m + '|*'], l = d ? d.items : (seed().m[m] || []).map(function (p) { return { x: p[0], y: p[1] }; });
    return l.map(function (p) { return item('mini', p.x, p.y); });
  }
  function count(list, t) { return list.reduce(function (n, i) { return n + (i.t === t ? 1 : 0); }, 0); }
  // a level nobody has saved yet: the old drawing's positions, matched to the quantities of the newest kit
  function fresh(key) {
    var s = seed().l[key], from = key, mn = isCopy(key) ? mainOf(modelOf(key), key) : '';
    if (mn) { var x = load(mn); return fit(x.items, x.free, hasKit(key) ? kitCounts(key) : x.cnt); }
    if (!s) { from = Object.keys(seed().l).find(function (k) { return modelOf(k) === modelOf(key); }); s = from ? seed().l[from] : { p: [], f: [] }; } // a level that is new in the system starts from another level of the model
    return fit(s.p.map(function (p) { return item(p[0], p[1], p[2], p[3], p[4], p[5]); }), s.f.map(function (p) { return item(p[0], p[1], p[2]); }), kitCounts(key));
  }
  function fit(items, free, cnt) {
    var out = [], spare = free.slice(), n = {};
    items.forEach(function (i) { n[i.t] = (n[i.t] || 0) + 1; if (n[i.t] <= (cnt[i.t] || 0)) out.push(i); else spare.push(i); });
    ORDER.forEach(function (t) { // still missing: free places of the same kind first
      var need = (cnt[t] || 0) - count(out, t);
      spare = spare.filter(function (f) { if (need > 0 && f.t === t) { out.push(f); need--; return false; } return true; });
    });
    JETS.forEach(function (t) { // then a free place of the nearest jet size, marked to be checked
      var need = (cnt[t] || 0) - count(out, t), k = JETS.indexOf(t);
      spare.filter(function (f) { return JETS.indexOf(f.t) > -1; }).sort(function (a, b) { return Math.abs(JETS.indexOf(a.t) - k) - Math.abs(JETS.indexOf(b.t) - k); }).slice(0, Math.max(0, need)).forEach(function (f) { spare.splice(spare.indexOf(f), 1); f.t = t; f.c = 1; out.push(f); });
    });
    return { items: out, free: spare, cnt: Object.assign({}, cnt) };
  }
  function load(key) {
    var d = saved[key], x;
    if (d) x = { items: d.items.map(function (i) { return item(i.t, i.x, i.y, i.c, i.dx, i.dy); }), free: (d.free || []).map(function (i) { return item(i.t, i.x, i.y, 0, i.dx, i.dy); }), cnt: Object.assign({}, d.cnt) };
    else x = fresh(key);
    return x;
  }
  function waiting(x) { var n = 0; ORDER.forEach(function (t) { if (t !== 'mini') n += Math.max(0, (x.cnt[t] || 0) - count(x.items, t)); }); return n; }
  function checks(x) { return x.items.reduce(function (n, i) { return n + (i.c ? 1 : 0); }, 0); }

  // ---------- the list of all templates ----------
  function listHtml() {
    var by = {}, all = keys(), done = 0;
    all.forEach(function (k) { (by[modelOf(k)] = by[modelOf(k)] || []).push(k); if (saved[k] && saved[k].done) done++; });
    var ms = Object.keys(by).sort(function (a, b) { return widthCm(a) - widthCm(b) || mName(a).localeCompare(mName(b)); });
    return '<div class="tp-head"><div><h1>תבניות סקיצה לספא</h1><div class="tp-sub">' + done + ' מתוך ' + all.length + ' גמורות. אפשר להשאיר לדגם סקיצה ראשית אחת ולמחוק את השאר. רמה בלי סקיצה מתחילה כהעתק מהראשית.</div></div>' +
      '<div class="row"><button class="btn" type="button" data-tp="drill">קוטרי קדיחה' + (noDrill() ? ' <span class="tp-miss">חסרים ' + noDrill() + '</span>' : '') + '</button><button class="btn" type="button" data-tp="close">סגירה</button></div></div>' +
      (gone ? '<div class="tp-gone" role="status">הסקיצה של ' + esc(mName(modelOf(gone.key)) + ' ' + lvName(levelOf(gone.key))) + ' נמחקה. <button class="btn small" type="button" data-tp="ungone">ביטול המחיקה</button></div>' : '') +
      '<div class="tp-list">' + ms.map(function (m) {
        var mn = mainOf(m), rest = LEVELS.filter(function (l) { return by[m].indexOf(m + '|' + l) < 0; });
        return '<section class="tp-model"><h2>' + esc(mName(m)) + ' <small>' + esc(api.model(m).dims || '') + '</small></h2><div class="tp-lv">' +
          by[m].sort(function (a, b) { return LEVELS.indexOf(levelOf(a)) - LEVELS.indexOf(levelOf(b)); }).map(function (k) {
            var d = saved[k], x = load(k), w = waiting(x), c = checks(x);
            return '<div class="tp-cw"><button type="button" class="tp-card' + (d && d.done ? ' done' : '') + '" data-open="' + esc(k) + '"><strong>' + esc(lvName(levelOf(k))) + '</strong>' +
              '<span>' + (d && d.done ? 'גמור' : w ? 'נשאר למקם ' + w : c ? c + ' לבדיקה' : 'הכול ממוקם') + '</span>' +
              '<small>' + (d ? 'נשמר ' + esc(api.fmt(d.at)) + (d.byName ? ' · ' + esc(d.byName) : '') : 'עוד לא נשמר') + '</small></button>' +
              (by[m].length > 1 ? '<button type="button" class="tp-x" data-rm="' + esc(k) + '" title="מחיקת הסקיצה" aria-label="מחיקת הסקיצה של ' + esc(mName(m) + ' ' + lvName(levelOf(k))) + '">×</button>' : '') + '</div>';
          }).join('') + '</div>' + (rest.length ? '<select class="tp-new" data-new="' + esc(m) + '" aria-label="סקיצה לרמה נוספת ב' + esc(mName(m)) + '"><option value="">+ סקיצה לרמה נוספת, העתק מ' + esc(lvName(levelOf(mn))) + '</option>' + rest.map(function (l) { return '<option value="' + esc(l) + '">' + esc(lvName(l)) + '</option>'; }).join('') + '</select>' : '') + '</section>';
      }).join('') + '</div><p class="tp-note">חסרים כאן ריביירה, הורייזן, סווים ופסיפיק, כי אין להם תמונה מלמעלה, ופרדייס ואינפיניטי MTI-341 ו-MTI-345, כי אין להם קיט.</p>';
  }

  // A deleted sketch is only marked (off), so it can be brought back; the record keeps what was saved in it.
  function mark0(key, d) { var u = api.user(); d = Object.assign({ type: 'spasketch', key: key, model: modelOf(key), level: levelOf(key) }, d, { at: new Date().toISOString(), by: u.email, byName: u.name || u.email }); return api.db.collection('meta').doc(docId(key)).set(d).then(function () { ats[key] = d.at; return d; }); }
  function failed() { api.ask('לא נשמר', '<p>בדקו את החיבור ונסו שוב.</p>', 'הבנתי'); }
  function remove(key) {
    var m = modelOf(key), mn = mainOf(m, key), nm = mName(m) + ' ' + lvName(levelOf(key));
    api.ask('למחוק את הסקיצה של ' + nm + '?', '<p>כשיצטרכו סקיצה ל' + esc(nm) + ', היא תתחיל כהעתק מ<strong>' + esc(lvName(levelOf(mn))) + '</strong>.</p><p>הקיט לא משתנה.</p>', 'למחוק', true).then(function (ok) {
      if (!ok) return; var was = saved[key] || null;
      mark0(key, Object.assign({}, was || {}, { off: true })).then(function (d) { off[key] = d; delete saved[key]; gone = { key: key, was: was }; render(); }, failed);
    });
  }
  function ungone() {
    var g = gone; if (!g) return;
    mark0(g.key, g.was || { off: false }).then(function (d) { delete off[g.key]; if (g.was) saved[g.key] = d; gone = null; render(); }, failed);
  }

  // ---------- drill diameters: once per ERP item number, in meta/spadrill ----------
  function names() { return (window.MTI_SPA_KITS || {}).items || {}; }
  function drillSkus(t) { return Object.keys(SKU).concat('48665', '49216').filter(function (k, i, a) { return a.indexOf(k) === i && names()[k] && (SKU[k] || (k === '48665' ? 'mini' : 'oz')) === t; }); }
  function noDrill() { return ORDER.reduce(function (n, t) { return n + drillSkus(t).filter(function (k) { return !drill[k]; }).length; }, 0); }
  function drillHtml() {
    return '<div class="tp-head"><div><h1>קוטרי קדיחה</h1><div class="tp-sub">ממלאים פעם אחת לכל מק"ט, במ"מ. בפתח מלבני רושמים אורך×רוחב, למשל 300×200. נשמר לבד.</div></div>' +
      '<div class="row"><span class="tp-dmsg" id="tpDmsg" role="status"></span><button class="btn" type="button" data-tp="list">חזרה לסקיצות</button></div></div><div class="tp-list">' +
      ORDER.map(function (t) { var l = drillSkus(t); return !l.length ? '' : '<section class="tp-model"><h2><i class="tp-dot k-' + t + '" style="background:' + T[t][2] + '"></i>' + esc(T[t][0]) + '</h2>' + l.map(function (k) {
        return '<label class="tp-dr"><span><b>' + k + '</b> ' + esc(names()[k]) + '</span><input data-sku="' + k + '" inputmode="text" dir="ltr" maxlength="12" autocomplete="off" class="' + (drill[k] ? '' : 'miss') + '" value="' + esc(drill[k] || '') + '" aria-label="קוטר קדיחה למק&quot;ט ' + k + '"></label>'; }).join('') + '</section>'; }).join('') + '</div>';
  }
  // "63", "63.5" or "300×200" (x, X and * are read as ×); null when it is neither
  function cleanDrill(v) { v = String(v || '').replace(/\s|מ"מ|mm/gi, '').replace(/[xX*]/g, '×').replace(',', '.'); return !v ? '' : /^\d{1,4}(\.\d{1,2})?(×\d{1,4}(\.\d{1,2})?)?$/.test(v) && parseFloat(v) > 0 ? v : null; }
  function saveDrill(inp) {
    var k = inp.dataset.sku, v = cleanDrill(inp.value), msg = $('tpDmsg'); if (v === (drill[k] || '')) { inp.value = v; inp.classList.toggle('miss', !v); return; }
    if (v == null) { inp.classList.add('miss'); msg.className = 'tp-dmsg bad'; msg.textContent = k + ': רושמים רק מספר, למשל 63, או 300×200.'; return; }
    var u = api.user(), d = {}; d[k] = v; inp.value = v; inp.classList.toggle('miss', !v);
    api.db.collection('meta').doc('spadrill').set({ type: 'spadrill', d: d, at: new Date().toISOString(), by: u.email, byName: u.name || u.email }, { merge: true })
      .then(function () { drill[k] = v; msg.className = 'tp-dmsg ok'; msg.textContent = 'נשמר: ' + k + (v ? ' · ' + v + ' מ"מ' : ' נמחק'); }, function () { inp.classList.add('miss'); msg.className = 'tp-dmsg bad'; msg.textContent = k + ' לא נשמר. בדקו את החיבור ונסו שוב.'; });
  }
  function setDrill(d) { drill = d || {}; if (host && !host.hidden && !cur && scr === 'list') render(); } // not while someone is typing in the list of diameters

  // ---------- the two printed sheets ----------
  // driller: the holes only, a letter for every diameter. fitter: the jets and the accessories, with item number and quantity.
  // The sketch holds general jets (3"); the item number comes from the kit, in the series that is chosen (ML, LW, Halo...).
  function kitLines(series) {
    var b = window.SpaKit && SpaKit.BASE[kitKey(cur.key)], l = (b ? b.lines : []).map(function (x) { return { sku: x[0], q: x[1], n: names()[x[0]] || x[2] || '' }; }), miss = [];
    if (series && l.length) { var w = SpaKit.swap(l, series); l = w.lines; miss = w.miss; }
    var by = {}; l.forEach(function (x) { var t = SKU[x.sku]; if (t && +x.q) (by[t] = by[t] || []).push({ sku: x.sku, q: +x.q, n: x.n || names()[x.sku] || '' }); });
    Object.keys(ONLY).forEach(function (t) { if (!by[t]) by[t] = [{ sku: ONLY[t], q: 0, n: names()[ONLY[t]] || T[t][0] }]; });
    return { by: by, miss: miss };
  }
  function placed() { return cur.items.concat(cur.mini); }
  function askPrint(kind) {
    var b = window.SpaKit && SpaKit.BASE[kitKey(cur.key)], now = b ? SpaKit.seriesOf(b.lines.map(function (x) { return { sku: x[0], q: x[1] }; })) : '';
    api.ask(kind === 'drill' ? 'דף לקודח' : 'דף למאבזר', '<label class="tp-f">ספא מס\' (אפשר להשאיר ריק ולמלא ביד)<input id="prNum" inputmode="numeric" maxlength="12" autocomplete="off"></label>' +
      '<label class="tp-f">סדרת הג\'טים<select id="prSer"><option value="">כמו בקיט האחרון' + (now ? ' (' + esc(SpaKit.SER[now].n) + ')' : '') + '</option>' + SpaKit.SER_ORDER.filter(function (k) { return k !== now; }).map(function (k) { return '<option value="' + k + '">' + esc(SpaKit.SER[k].n) + '</option>'; }).join('') + '</select></label>', 'הדפסה').then(function (ok) {
      if (ok && cur) print(kind, String(api.ask.vals.prNum || '').trim(), api.ask.vals.prSer || '');
    });
  }
  function holes(k) { // every placed item with its diameter, grouped: one letter per diameter
    var g = {}, un = {};
    placed().forEach(function (i) {
      var ds = [], l = k.by[i.t] || []; l.forEach(function (x) { var d = drill[x.sku] || ''; if (ds.indexOf(d) < 0) ds.push(d); });
      if (ds.length === 1 && ds[0]) { (g[ds[0]] = g[ds[0]] || { d: ds[0], n: 0, mini: true, of: [] }); g[ds[0]].n += i.t === 'hand' ? 2 : 1; g[ds[0]].of.push(i.id); if (i.t !== 'mini') g[ds[0]].mini = false; }
      else (un[i.t] = un[i.t] || { t: i.t, n: 0, of: [], skus: l.map(function (x) { return x.sku; }), two: ds.filter(Boolean).length > 1 }).n += i.t === 'hand' ? 2 : 1, un[i.t].of.push(i.id);
    });
    var out = Object.keys(g).map(function (d) { return g[d]; }).sort(function (a, b) { return parseFloat(b.d) - parseFloat(a.d); }), at = {};
    out.forEach(function (x, j) { x.c = 'ABCDEFGHJKLMNPQRSTUVWXYZ'[j] || '*'; x.of.forEach(function (id) { at[id] = x; }); });
    return { list: out, at: at, un: ORDER.filter(function (t) { return un[t]; }).map(function (t) { return un[t]; }) };
  }
  function mark(kind, i, k, hs, small) { // k: how much the picture is enlarged, so marks keep a readable size on paper
    var cm = W / widthCm(cur.m), t = T[i.t], h = kind === 'drill' ? hs.at[i.id] : null, r = kind === 'drill' && h && !/×/.test(h.d) ? parseFloat(h.d) / 20 * cm : t[1] * cm, min = (i.t === 'mini' ? 3.4 : i.t === 'bell' && kind !== 'drill' ? 7.5 : 10.5) * k;
    if (i.t === 'hand') { // both holes; between them a thin line on the driller's sheet, and the bar itself on the fitter's
      var hd = half(i), col = h ? '#000' : '#c00'; r = small ? 3 * k : Math.max(r, kind === 'drill' ? 10.5 * k : 7 * k);
      if (kind !== 'drill') return handle(hd, r, small ? '#fff' : '#000', +(.9 * k).toFixed(2));
      return bar(hd, 'stroke="' + col + '" stroke-width="' + (1.2 * k).toFixed(2) + '" stroke-dasharray="' + (5 * k).toFixed(1) + ' ' + (4 * k).toFixed(1) + '"') + two(hd, function (x, y) { return small ? dot(x, y, r, 'fill="#000" stroke="#fff"') : dot(x, y, r, 'fill="#fff" stroke="' + col + '" stroke-width="' + (1.9 * k).toFixed(2) + '"') + '<g transform="translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ')">' + label(h ? h.c : '?', Math.max(15 * k, r * .95), col) + '</g>'; });
    }
    if (small) return '<circle r="' + (3 * k).toFixed(2) + '" fill="' + (kind === 'drill' ? '#000' : t[2]) + '" stroke="#fff" stroke-width="' + (.8 * k).toFixed(2) + '"/>';
    r = Math.max(r, min);
    if (kind === 'drill') {
      if (i.t === 'mini') return '<circle r="' + r.toFixed(2) + '" fill="' + (h ? '#000' : '#fff') + '" stroke="' + (h ? '#fff' : '#c00') + '" stroke-width="' + (.9 * k).toFixed(2) + '"/>';
      return '<circle r="' + r.toFixed(2) + '" fill="#fff" stroke="' + (h ? '#000' : '#c00') + '" stroke-width="' + (1.9 * k).toFixed(2) + '"/>' + label(h ? h.c : '?', Math.max(15 * k, r * .95), h ? '#000' : '#c00');
    }
    if (i.t === 'bell') return harp(r, 'fill="' + t[2] + '" stroke="#000" stroke-width="' + (1 * k).toFixed(2) + '"', '#fff');
    return '<circle r="' + r.toFixed(2) + '" fill="' + t[2] + '" stroke="#000" stroke-width="' + (1 * k).toFixed(2) + '"/>' + (i.t === 'mini' || i.t === 'blow' ? '' : label(NUM[i.t] || CODE[i.t] || '', Math.max((NUM[i.t] ? 15 : 11.5) * k, r * .85), /^(j2|j3|led|air)$/.test(i.t) ? '#000' : '#fff'));
  }
  function label(s, f, c) { return '<text y="' + (f * .36).toFixed(2) + '" font-size="' + f.toFixed(2) + '" font-weight="700" text-anchor="middle" font-family="Arial, sans-serif" fill="' + c + '">' + esc(s) + '</text>'; }
  function sheetSvg(kind, hs, x0, x1, zone) { // x0..x1: the part of the picture shown; zone: the part drawn enlarged below
    var k = x1 - x0, h = H(), all = placed().slice().sort(function (a, b) { return T[b.t][1] - T[a.t][1]; });
    var vb = (x0 * W).toFixed(1) + ' 0 ' + (k * W).toFixed(1) + ' ' + h.toFixed(1); // the inner svg cuts what is outside the part
    return '<svg viewBox="' + vb + '" direction="ltr"><svg x="' + (x0 * W).toFixed(1) + '" y="0" width="' + (k * W).toFixed(1) + '" height="' + h.toFixed(1) + '" viewBox="' + vb + '" overflow="hidden"><image href="' + (BG[cur.m] || 'img/spa/' + cur.m + '.jpg') + '" x="0" y="0" width="' + W + '" height="' + h.toFixed(1) + '" preserveAspectRatio="none" opacity="' + (kind === 'drill' ? .45 : Math.min(.6, FAINT[cur.m] || 1)) + '"/>' +
      (zone ? '<rect x="' + (zone[0] * W).toFixed(1) + '" y="2" width="' + ((zone[1] - zone[0]) * W - 2).toFixed(1) + '" height="' + (h - 4).toFixed(1) + '" fill="none" stroke="#000" stroke-width="2.5" stroke-dasharray="9 6"/>' : '') +
      all.filter(function (i) { return i.x >= x0 && i.x <= x1; }).map(function (i) { return '<g transform="translate(' + (i.x * W).toFixed(1) + ' ' + (i.y * h).toFixed(1) + ')">' + mark(kind, i, k, hs, zone && i.x >= zone[0] && i.x <= zone[1]) + '</g>'; }).join('') + '</svg></svg>';
  }
  function sign(inner) { return '<svg class="tp-sg" viewBox="-13 -13 26 26">' + inner + '</svg>'; }
  function sheetHtml(kind, num, series) {
    var k = kitLines(series), hs = kind === 'drill' ? holes(k) : null, w = waiting(cur), warn = [], rows = [], a = W / H(), pics, zoomed = '';
    var nOf = function (t) { return placed().filter(function (i) { return i.t === t; }).length; };
    if (w) warn.push('עוד לא סומן מקום ל: ' + ORDER.filter(function (t) { return t !== 'mini' && (cur.cnt[t] || 0) > nOf(t); }).map(function (t) { var d = cur.cnt[t] - nOf(t); return T[t][0] + (d > 1 ? ' (' + d + ')' : ''); }).join(', ') + '.');
    if (k.miss.length) warn.push('אין בסדרה שנבחרה: ' + k.miss.join(', ') + '. נשאר הפריט המקורי.');
    if (kind === 'drill') {
      if (hs.un.length) warn.push('חסר קוטר לקדחים שמסומנים ב־? באדום.');
      rows = hs.list.map(function (x) { return '<tr><td class="s">' + sign(x.mini ? '<circle r="4" fill="#000"/>' : '<circle r="11" fill="#fff" stroke="#000" stroke-width="1.9"/>' + label(x.c, 15, '#000')) + '</td><td class="d"><bdi dir="ltr">' + esc(x.d) + '</bdi> מ"מ</td><td class="q">' + x.n + '</td></tr>'; });
      hs.un.forEach(function (u) { rows.push('<tr class="un"><td class="s">' + sign('<circle r="' + (u.t === 'mini' ? 4 : 11) + '" fill="#fff" stroke="#c00" stroke-width="1.9"/>' + (u.t === 'mini' ? '' : label('?', 15, '#c00'))) + '</td><td>' + esc(T[u.t][0]) + (u.t === 'hand' ? ' (2 חורים לכל אחת)' : '') + ' · ' + (u.two ? 'שני קטרים שונים בקיט' : u.skus.length ? 'חסר קוטר' : 'לא בקיט') + (u.skus.length ? ' (' + u.skus.map(esc).join(', ') + ')' : '') + '</td><td class="q">' + u.n + '</td></tr>'); });
    } else ORDER.forEach(function (t) {
      var hl = 2 * Math.max(cur.cnt.hand || 0, nOf('hand')), n = t === 'mini' ? nOf(t) + hl : Math.max(cur.cnt[t] || 0, nOf(t)), l = k.by[t] || []; if (!n) return;
      var sum = l.reduce(function (s, x) { return s + x.q; }, 0), sg = sign(t === 'hand' ? handle([8, 0], 4.4, '#000', .8) : t === 'bell' ? harp(7.6, 'fill="' + T[t][2] + '" stroke="#000"', '#fff') : t === 'mini' || t === 'blow' ? '<circle r="' + (t === 'mini' ? 4 : 7) + '" fill="' + T[t][2] + '" stroke="#000"/>' : '<circle r="11.5" fill="' + T[t][2] + '" stroke="#000"/>' + label(NUM[t] || CODE[t] || '', NUM[t] ? 15 : 11.5, /^(j2|j3|led|air)$/.test(t) ? '#000' : '#fff'));
      if (!l.length) l = [{ sku: '', q: n, n: T[t][0] }];
      l.forEach(function (x) { rows.push('<tr><td class="s">' + sg + '</td><td>' + esc(x.n || T[t][0]) + (t === 'mini' && hl ? '<br>' + nOf('mini') + ' מסביב, ' + hl + ' בידיות' : '') + '</td><td class="k">' + esc(x.sku || 'לא בקיט') + '</td><td class="q">' + (x.q || n) + '</td></tr>'); });
      if (t === 'mini') return; if (sum && sum !== n) warn.push(T[t][0] + ': בסקיצה ' + n + ', בקיט ' + sum + '.');
    });
    if (a > 1.7) { // a long swim spa: the whole on top, and the part with the seats enlarged below it
      var xs = placed().filter(function (i) { return JETS.indexOf(i.t) > -1 || i.t === 'blow'; }).map(function (i) { return i.x; }).sort(function (p, q) { return p - q; }), n = xs.length,
        z = n ? [Math.max(0, xs[Math.floor(n * .06)] - .04), Math.min(1, xs[Math.ceil(n * .97) - 1] + .05)] : [.5, 1];
      pics = '<div class="tp-pw" style="height:' + Math.min(kind === 'drill' ? 84 : 66, 182 / a).toFixed(1) + 'mm">' + sheetSvg(kind, hs, 0, 1, z) + '</div>'; zoomed = '<div class="tp-pz">' + sheetSvg(kind, hs, z[0], z[1]) + '</div>';
    } else pics = '<div class="tp-p1' + (a > 1.2 ? ' wide' : '') + '">' + sheetSvg(kind, hs, 0, 1) + '</div>';
    var head = kind === 'drill' ? '<tr><th class="s"></th><th>קוטר קדיחה</th><th>כמה קדחים</th></tr>' : '<tr><th class="s"></th><th>פריט</th><th>מק"ט</th><th>כמות</th></tr>', half = !zoomed && rows.length > 5 ? Math.ceil(rows.length / 2) : rows.length;
    return '<div class="tp-sheet"><div class="p-head"><div><div class="p-brand">MTI</div><h1>' + (kind === 'drill' ? 'שרטוט לקודח' : 'שרטוט למאבזר') + '</h1></div><div class="tp-md">' + esc(mName(cur.m)) + ' ' + esc(lvName(levelOf(cur.key))) + (series && kind !== 'drill' ? '<small>ג\'טים: ' + esc(SpaKit.SER[series].n) + '</small>' : '') + '</div><div class="p-serial"><span>ספא מס\'</span><b>' + (num ? esc(num) : '______') + '</b></div></div>' +
      (warn.length ? '<div class="tp-wn"><b>' + (kind === 'drill' ? 'לא לקדוח לפני שמשלימים:' : 'לבדוק:') + '</b> ' + warn.map(esc).join(' ') + '</div>' : '') + pics +
      (zoomed ? '<div class="tp-two">' + zoomed : '') + '<div class="tp-tb"><table>' + head + rows.slice(0, half).join('') + '</table>' + (rows.length > half ? '<table>' + head + rows.slice(half).join('') + '</table>' : '') + '</div>' + (zoomed ? '</div>' : '') + '</div>';
  }
  function print(kind, num, series) {
    var area = $('printArea'); area.innerHTML = sheetHtml(kind, num, series);
    var im = new Image(), done = false, go = function () { if (done) return; done = true; var t = document.title; document.title = (kind === 'drill' ? 'קודח ' : 'מאבזר ') + mName(cur.m) + ' ' + lvName(levelOf(cur.key)) + (num ? ' ' + num : ''); window.print(); document.title = t; };
    im.onload = im.onerror = function () { setTimeout(go, 60); }; im.src = BG[cur.m] || 'img/spa/' + cur.m + '.jpg'; setTimeout(go, 4000);
  }

  // ---------- the editor ----------
  function open(key) {
    var x = load(key), d = saved[key], md = saved[modelOf(key) + '|*'];
    cur = { key: key, m: modelOf(key), items: x.items, free: x.free, cnt: x.cnt, mini: minis(modelOf(key)), done: !!(d && d.done), copy: isCopy(key), at: ats[key] || '', miniAt: md ? md.at : '',
      dirty: false, miniDirty: false, sel: 0, arm: '', undo: [], redo: [], msg: '', busy: false };
    if (!d && cur.copy) { var mn = mainOf(cur.m, key); if (mn) cur.msg = 'הסקיצה התחילה כהעתק מ' + esc(lvName(levelOf(mn))) + '. ' + (hasKit(key) ? 'הכמויות לפי הקיט האחרון של ' + esc(lvName(levelOf(key))) + '. ' : '') + 'משנים מה שצריך ושומרים.'; }
    gone = null; view.zoom = 1; view.hi = ''; render(true);
  }
  function snap() { var c = function (l) { return l.map(function (i) { return Object.assign({}, i); }); }; return { items: c(cur.items), free: c(cur.free), mini: c(cur.mini), cnt: Object.assign({}, cur.cnt) }; }
  function keep(miniToo) { cur.undo.push(snap()); if (cur.undo.length > 80) cur.undo.shift(); cur.redo = []; cur.dirty = true; if (miniToo) cur.miniDirty = true; cur.msg = ''; }
  function back(s) { cur.items = s.items; cur.free = s.free; cur.mini = s.mini; cur.cnt = s.cnt; cur.dirty = true; cur.sel = 0; }
  function undo(from, to) { if (!cur[from].length) return; cur[to].push(snap()); var s = cur[from].pop(), was = JSON.stringify(plain(cur.mini)); back(s); if (JSON.stringify(plain(cur.mini)) !== was) cur.miniDirty = true; cur.msg = ''; render(); }
  function find(id) { return cur.items.concat(cur.mini, cur.free).find(function (i) { return i.id === id; }); }
  function isFree(i) { return cur.free.indexOf(i) > -1; }
  function left(t) { return (cur.cnt[t] || 0) - count(cur.items, t); }
  function H() { var s = seed().s[cur.m]; return W * s[1] / s[0]; }
  function rad(t) { return Math.max(T[t][1] * W / widthCm(cur.m), t === 'mini' ? 3.4 : 5.5); }

  // the wide swim jet that is called a harmonica (Meir, 22/12/2026): long across the current, about 20×9 cm, with two rows of openings
  function harp(r, attrs, holes) {
    var w = r * .7, h = r * 1.56, s = '<rect x="' + (-w).toFixed(2) + '" y="' + (-h).toFixed(2) + '" width="' + (2 * w).toFixed(2) + '" height="' + (2 * h).toFixed(2) + '" rx="' + (w * .42).toFixed(2) + '" ' + attrs + '/>';
    if (holes) for (var k = 0; k < 6; k++) [-1, 1].forEach(function (c) { s += '<rect x="' + (c * w * .37 - w * .24).toFixed(2) + '" y="' + (h * (-.76 + k * .26)).toFixed(2) + '" width="' + (w * .48).toFixed(2) + '" height="' + (h * .17).toFixed(2) + '" fill="' + holes + '"/>'; });
    return s;
  }
  function body(t, r, attrs, holes) { return t === 'bell' ? harp(r, attrs, holes) : '<circle r="' + r.toFixed(2) + '" ' + attrs + '/>'; }
  // a handle is one bar with two holes, and a mini LED goes into each hole (Meir, 22/12/2026)
  function half(i) { // until its ends are dragged: 95 cm (measured on the Endless photo), along the nearest wall
    if (i.dx != null) return [i.dx * W, i.dy * H()];
    var l = 47.5 * W / widthCm(cur.m); return Math.min(i.x, 1 - i.x) * W < Math.min(i.y, 1 - i.y) * H() ? [0, l] : [l, 0];
  }
  function two(d, f) { return f(-d[0], -d[1], -1) + f(d[0], d[1], 1); }
  function bar(d, attrs) { return '<line x1="' + (-d[0]).toFixed(1) + '" y1="' + (-d[1]).toFixed(1) + '" x2="' + d[0].toFixed(1) + '" y2="' + d[1].toFixed(1) + '" stroke-linecap="round" ' + attrs + '/>'; }
  function dot(x, y, r, attrs) { return '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + r.toFixed(2) + '" ' + attrs + '/>'; }
  function handle(d, r, edge, w) { return bar(d, 'stroke="' + edge + '" stroke-width="' + (r * .8 + 2 * w).toFixed(2) + '"') + bar(d, 'stroke="' + T.hand[2] + '" stroke-width="' + (r * .8).toFixed(2) + '"') + two(d, function (x, y) { return dot(x, y, r, 'fill="' + T.hand[2] + '" stroke="' + edge + '" stroke-width="' + w + '"') + dot(x, y, r * .5, 'fill="' + T.mini[2] + '" stroke="#fff" stroke-width="' + (w * .7).toFixed(2) + '"'); }); }
  function handSvg(i, free, r, on, hi) {
    var d = half(i), h = '';
    if (on || hi) h += bar(d, 'stroke="' + (on ? '#0284c7' : '#111') + '" stroke-width="' + (2 * r + 9).toFixed(1) + '"') + bar(d, 'stroke="#fff" stroke-width="' + (2 * r + 4).toFixed(1) + '"');
    h += bar(d, 'stroke="transparent" stroke-width="' + (2 * r + 6).toFixed(1) + '"');
    if (free) h += bar(d, 'stroke="#dc2626" stroke-width="1.6" stroke-dasharray="4 3"') + two(d, function (x, y) { return dot(x, y, r, 'fill="#fff" fill-opacity=".6" stroke="#dc2626" stroke-width="1.6" stroke-dasharray="4 3"'); });
    else h += handle(d, r, '#fff', 1.4) + (i.c ? two(d, function (x, y) { return dot(x, y, r + 2.6, 'fill="none" stroke="#ea580c" stroke-width="2.2" stroke-dasharray="5 3"'); }) : '') + two(d, function (x, y, e) { return dot(x, y, Math.max(r + 3, 11), 'fill="transparent" data-end="' + e + '"'); });
    return h;
  }
  function itemSvg(i, free) {
    var x = (i.x * W).toFixed(1), y = (i.y * H()).toFixed(1), r = rad(i.t), on = cur.sel === i.id, t = T[i.t], hi = view.hi === i.t;
    var h = '<g class="tp-it' + (free ? ' free' : '') + '" data-id="' + i.id + '" transform="translate(' + x + ' ' + y + ')"><title>' + esc(t[0]) + (free ? ': מקום פנוי' : '') + '</title>';
    if (i.t === 'hand') return h + handSvg(i, free, r, on, hi) + '</g>';
    h += body(i.t, r + 5, 'fill="transparent"');
    if (free) h += body(i.t, r, 'fill="#fff" fill-opacity=".6" stroke="#dc2626" stroke-width="1.6" stroke-dasharray="4 3"');
    else h += body(i.t, r, 'fill="' + t[2] + '" fill-opacity=".92" stroke="#fff" stroke-width="1.4"', '#fff');
    if (NUM[i.t]) h += '<text y="' + (Math.min(r, 13) * .36).toFixed(1) + '" font-size="' + Math.min(r * 1.15, 15).toFixed(1) + '" fill="' + (free ? '#dc2626' : i.t === 'j5' ? '#fff' : '#111') + '">' + NUM[i.t] + '</text>';
    if (i.c && !free) h += body(i.t, r + 2.6, 'fill="none" stroke="#ea580c" stroke-width="2.2" stroke-dasharray="5 3"');
    if (on || hi) h += body(i.t, r + 4.5, 'fill="none" stroke="' + (on ? '#0284c7' : '#111') + '" stroke-width="2.6"');
    return h + '</g>';
  }
  // free places of the kinds this spa has, and of jets; the others (a waterfall, a fountain) show while that kind is being placed
  function seen(i) { return !!cur.cnt[i.t] || JETS.indexOf(i.t) > -1 || cur.arm === i.t; }
  function svgInner() {
    var big = cur.items.slice().sort(function (a, b) { return T[b.t][1] - T[a.t][1]; });
    return '<image href="' + (BG[cur.m] || 'img/spa/' + cur.m + '.jpg') + '" x="0" y="0" width="' + W + '" height="' + H().toFixed(1) + '" preserveAspectRatio="none" opacity="' + (FAINT[cur.m] || .85) + '"/>' +
      (view.free ? cur.free.filter(seen).map(function (i) { return itemSvg(i, true); }).join('') : '') + big.filter(function (i) { return i.t !== 'hand'; }).concat(cur.mini, big.filter(function (i) { return i.t === 'hand'; })).map(function (i) { return itemSvg(i); }).join(''); // handles last, so that a mini LED beside them does not cover their ends
  }
  function rowHtml(t) {
    var kit = kitCounts(cur.key), n = cur.cnt[t] || 0, l = left(t), s = cur.sel && find(cur.sel), on = s && s.t === t && !isFree(s);
    if (t === 'mini') { n = cur.mini.length; l = 0; }
    return '<li class="tp-row' + (on ? ' on' : '') + (cur.arm === t ? ' arm' : '') + '"><button type="button" class="tp-name' + (view.hi === t ? ' hi' : '') + '" data-hi="' + t + '" title="הדגשה בשרטוט"><i class="k-' + t + '" style="background:' + T[t][2] + '"></i><span>' + esc(T[t][0]) +
      (t === 'hand' ? '<small>2 חורים לכל ידית, ומיני לד בכל חור</small>' : '') +
      (t === 'mini' ? '<small>אותו דבר בכל הרמות של ' + esc(mName(cur.m)) + (cur.cnt.hand ? '. ועוד ' + 2 * cur.cnt.hand + ' בידיות' : '') + '</small>' : (kit[t] || 0) !== n ? '<small>בקיט האחרון: ' + (kit[t] || 0) + '</small>' : '') + '</span></button>' +
      '<span class="tp-step"><button type="button" data-minus="' + t + '" aria-label="פחות ' + esc(T[t][0]) + '"' + (n ? '' : ' disabled') + '>−</button><b>' + n + '</b><button type="button" data-plus="' + t + '" aria-label="עוד ' + esc(T[t][0]) + '">+</button></span>' +
      '<span class="tp-put">' + (l > 0 || cur.arm === t ? '<button type="button" class="btn small' + (cur.arm === t ? ' primary' : '') + '" data-arm="' + t + '">' + (cur.arm === t ? (t === 'mini' ? 'סיום' : 'לחצו בשרטוט') : 'למקם ' + l) + '</button>' : t === 'mini' && !n ? '<small>אין עדיין</small>' : '<em>✓</em>') + '</span></li>';
  }
  function selHtml() {
    var i = cur.sel && find(cur.sel);
    if (cur.arm) return '<strong>' + esc(T[cur.arm][0]) + '</strong><span>לחצו בשרטוט במקום הנכון' + (cur.arm !== 'mini' ? ' (נשארו ' + Math.max(0, left(cur.arm)) + ')' : '') + '</span><button class="btn small" type="button" data-tp="disarm">ביטול</button>';
    if (!i) return '<span>גוררים פריט כדי להזיז. לוחצים על פריט כדי לשנות מידה או למחוק.</span>';
    if (isFree(i)) {
      var opts = (JETS.indexOf(i.t) > -1 ? JETS : [i.t]);
      return '<strong>מקום פנוי</strong><span>לשים כאן:</span>' + opts.map(function (t) { return '<button class="btn small' + (left(t) > 0 ? ' primary' : '') + '" type="button" data-fill="' + t + '">' + esc(T[t][0]) + '</button>'; }).join('') + '<button class="btn small danger" type="button" data-tp="del">להסיר את הסימון</button>';
    }
    return '<strong>' + esc(T[i.t][0]) + '</strong>' + (i.t === 'hand' ? '<span>גוררים את האמצע כדי להזיז, ואת החורים בקצוות כדי לשנות אורך וכיוון.</span>' : '') + (JETS.indexOf(i.t) > -1 ? '<span>להחליף ל:</span>' + JETS.filter(function (t) { return t !== i.t; }).map(function (t) { return '<button class="btn small" type="button" data-size="' + t + '">' + NUM[t] + '"</button>'; }).join('') : '') +
      (i.c ? '<button class="btn small" type="button" data-tp="okone">המיקום נכון</button>' : '') + '<button class="btn small danger" type="button" data-tp="del">מחיקה</button>';
  }
  function editHtml() {
    var w = waiting(cur), c = checks(cur), used = ORDER.filter(function (t) { return t === 'mini' || cur.cnt[t] || count(cur.items, t); }), rest = ORDER.filter(function (t) { return used.indexOf(t) < 0; });
    var sib = keys().filter(function (k) { return modelOf(k) === cur.m && k !== cur.key; }), b = window.SpaKit && SpaKit.BASE[cur.key], src = b ? String(b.src || '').replace(/^[\s·]+|[\s·]+$/g, '') : '';
    return '<div class="tp-head"><div><h1>' + esc(mName(cur.m) + ' ' + lvName(levelOf(cur.key))) + '</h1><div class="tp-sub">' + (src ? 'כמויות לפי הקיט האחרון: ' + esc(src) : '') + '</div></div>' +
      '<div class="row"><button class="btn small" type="button" data-tp="undo"' + (cur.undo.length ? '' : ' disabled') + '>ביטול פעולה</button><button class="btn small" type="button" data-tp="redo"' + (cur.redo.length ? '' : ' disabled') + '>החזרה</button>' +
      '<button class="btn" type="button" data-tp="list">כל הסקיצות</button><label class="tp-c tp-done"><input type="checkbox" id="tpDone"' + (cur.done ? ' checked' : '') + '> <strong>הסקיצה גמורה</strong></label><button class="btn primary" type="button" data-tp="save"' + (cur.busy ? ' disabled' : '') + '>' + (cur.busy ? 'שומר…' : 'שמור כתבנית') + '</button></div></div>' +
      '<div class="tp-msg" role="status">' + (cur.msg || (cur.dirty ? 'יש שינויים שעוד לא נשמרו.' : '')) + '</div>' +
      '<div class="tp-grid"><aside class="tp-side"><div class="tp-stat"><span class="chip ' + (w ? 'hold' : 'ok') + '">' + (w ? 'נשאר למקם ' + w : 'הכול ממוקם') + '</span>' + (c ? '<span class="chip hold">' + c + ' לבדיקה</span>' : '') + '</div>' +
      '<ul class="tp-items">' + used.map(rowHtml).join('') + '</ul>' +
      '<label class="tp-f">הוספת פריט<select id="tpAdd"><option value="">בחירה…</option>' + rest.map(function (t) { return '<option value="' + t + '">' + esc(T[t][0]) + '</option>'; }).join('') + '</select></label>' +
      (sib.length ? '<label class="tp-f">העתקת מיקומים מרמה אחרת<select id="tpCopy"><option value="">בחירה…</option>' + sib.map(function (k) { return '<option value="' + esc(k) + '">' + esc(lvName(levelOf(k))) + (saved[k] ? saved[k].done ? ' (גמור)' : ' (נשמר)' : '') + '</option>'; }).join('') + '</select></label>' : '') +
      '<label class="tp-c"><input type="checkbox" id="tpFree"' + (view.free ? ' checked' : '') + '> להציג מקומות פנויים (אדום מקווקו)</label>' +
      (c ? '<button class="btn small" type="button" data-tp="okall">כל המיקומים הכתומים נכונים</button>' : '') +
      '<div class="tp-pr"><button class="btn" type="button" data-tp="pdrill">דף לקודח</button><button class="btn" type="button" data-tp="pfit">דף למאבזר</button></div>' +
      '<button class="btn small" type="button" data-tp="reset">' + (cur.copy ? 'להתחיל מחדש מהסקיצה הראשית' : 'להתחיל מחדש מהסקיצה הישנה') + '</button></aside>' +
      '<div class="tp-main"><div class="tp-bar"><div class="tp-sel" id="tpSel">' + selHtml() + '</div><div class="tp-zoom"><button type="button" class="btn small" data-zoom="-1" aria-label="הקטנה">−</button><button type="button" class="btn small" data-zoom="0">התאמה</button><button type="button" class="btn small" data-zoom="1" aria-label="הגדלה">+</button></div></div>' +
      '<div class="tp-canvas" id="tpCanvas" dir="ltr"><svg id="tpSvg" viewBox="0 0 ' + W + ' ' + H().toFixed(1) + '" class="' + (cur.arm ? 'arm' : '') + '" role="img" aria-label="מבט על">' + svgInner() + '</svg></div></div></div>';
  }
  function size() {
    var c = $('tpCanvas'), s = $('tpSvg'); if (!c || !s) return;
    var free = Math.max(320, window.innerHeight - c.getBoundingClientRect().top - host.scrollTop - 14);
    if (window.innerWidth > 860) c.style.maxHeight = free + 'px'; else { c.style.maxHeight = ''; free = 1e5; }
    s.style.width = Math.floor(Math.min(c.clientWidth, free * W / H() - 2) * view.zoom) + 'px';
  }
  function render(top) {
    if (!host || host.hidden) return;
    var c = $('tpCanvas'), sx = c ? c.scrollLeft : 0, sy = c ? c.scrollTop : 0, hs = host.scrollTop, side = host.querySelector('.tp-side'), ss = side ? side.scrollTop : 0;
    host.innerHTML = '<div class="tp-wrap">' + (cur ? editHtml() : scr === 'drill' ? drillHtml() : listHtml()) + '</div>';
    if (cur) { size(); c = $('tpCanvas'); c.scrollLeft = sx; c.scrollTop = sy; side = host.querySelector('.tp-side'); side.scrollTop = ss; }
    host.scrollTop = top ? 0 : hs;
  }
  // where a pointer is, as fractions of the picture
  function pt(ev) { var r = $('tpSvg').getBoundingClientRect(); return { x: Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (ev.clientY - r.top) / r.height)) }; }

  // ---------- changes ----------
  function setArm(t) { cur.arm = t; cur.sel = 0; render(); }
  function place(t, x, y) {
    keep(t === 'mini'); var i = item(t, r4(x), r4(y));
    if (t === 'mini') cur.mini.push(i); else { if (left(t) <= 0) cur.cnt[t] = (cur.cnt[t] || 0) + 1; cur.items.push(i); if (left(t) <= 0) cur.arm = ''; }
    if (!cur.arm) cur.sel = i.id;
  }
  function plus(t) { if (t === 'mini') { setArm('mini'); return; } keep(); cur.cnt[t] = (cur.cnt[t] || 0) + 1; cur.arm = t; cur.sel = 0; render(); }
  function minus(t) { // an item still waiting goes first; then the selected one, else the last one placed (its place stays as a free one)
    if (t === 'mini') { if (!cur.mini.length) return; keep(true); var k = cur.mini.findIndex(function (i) { return i.id === cur.sel; }); cur.mini.splice(k < 0 ? cur.mini.length - 1 : k, 1); cur.sel = 0; render(); return; }
    if (!cur.cnt[t]) return; keep();
    if (left(t) <= 0) { var a = cur.items.findIndex(function (i) { return i.id === cur.sel && i.t === t; }); if (a < 0) for (var j = cur.items.length - 1; j >= 0; j--) if (cur.items[j].t === t) { a = j; break; }
      if (a > -1) { var o = cur.items.splice(a, 1)[0]; delete o.c; cur.free.push(o); } cur.sel = 0; }
    cur.cnt[t]--; if (!cur.cnt[t]) delete cur.cnt[t]; if (cur.arm === t && left(t) <= 0) cur.arm = ''; render();
  }
  function del() {
    var i = cur.sel && find(cur.sel); if (!i) return;
    if (i.t === 'mini' && cur.mini.indexOf(i) > -1) { keep(true); cur.mini.splice(cur.mini.indexOf(i), 1); }
    else if (isFree(i)) { keep(); cur.free.splice(cur.free.indexOf(i), 1); }
    else { keep(); cur.items.splice(cur.items.indexOf(i), 1); cur.cnt[i.t] = Math.max(0, (cur.cnt[i.t] || 0) - 1); if (!cur.cnt[i.t]) delete cur.cnt[i.t]; }
    cur.sel = 0; render();
  }
  function resize(t) { // another size in the same place: one less of the old size, one more of the new
    var i = cur.sel && find(cur.sel); if (!i || i.t === t) return; keep();
    cur.cnt[i.t] = Math.max(0, (cur.cnt[i.t] || 0) - 1); if (!cur.cnt[i.t]) delete cur.cnt[i.t]; cur.cnt[t] = (cur.cnt[t] || 0) + 1;
    i.t = t; delete i.c; render();
  }
  function fill(t) { var i = cur.sel && find(cur.sel); if (!i || !isFree(i)) return; keep(); cur.free.splice(cur.free.indexOf(i), 1); if (left(t) <= 0) cur.cnt[t] = (cur.cnt[t] || 0) + 1; i.t = t; cur.items.push(i); render(); }
  function copyFrom(key) {
    api.ask('העתקת מיקומים', '<p>המיקומים בסקיצה הזו יוחלפו במיקומים של <strong>' + esc(mName(cur.m) + ' ' + lvName(levelOf(key))) + '</strong>.</p><p>הכמויות לא משתנות. מה שאין לו מקום שם יחכה למיקום.</p>', 'להעתיק').then(function (ok) {
      if (!ok || !cur) { render(); return; }
      keep(); var s = load(key), f = fit(s.items, s.free, cur.cnt); cur.items = f.items; cur.free = f.free; cur.sel = 0; cur.arm = ''; cur.msg = 'המיקומים הועתקו. אפשר לבטל ב"ביטול פעולה".'; render();
    });
  }
  function reset() {
    api.ask('להתחיל מחדש', '<p>הסקיצה תחזור ' + (cur.copy ? 'להעתק מהסקיצה הראשית' : 'למיקומים מהסקיצה הישנה') + ' ולכמויות של הקיט האחרון. המיני לד לא משתנה.</p>', 'להתחיל מחדש', true).then(function (ok) {
      if (!ok || !cur) return; keep(); var f = fresh(cur.key); cur.items = f.items; cur.free = f.free; cur.cnt = f.cnt; cur.sel = 0; cur.arm = ''; cur.done = false; render();
    });
  }
  function leave(then) {
    if (!cur || !cur.dirty) { then(); return; }
    api.ask('יש שינויים שלא נשמרו', '<p>לצאת בלי לשמור?</p>', 'לצאת בלי לשמור', true).then(function (ok) { if (ok) then(); });
  }
  function plain(l) { return l.map(function (i) { var o = { t: i.t, x: r4(i.x), y: r4(i.y) }; if (i.c) o.c = 1; if (i.dx != null) { o.dx = r4(i.dx); o.dy = r4(i.dy); } return o; }); }
  async function save() {
    if (!cur || cur.busy) return; var e = cur, meta = api.db.collection('meta'), ref = meta.doc(docId(e.key)), mref = meta.doc(docId(e.m + '|*')), md = false;
    e.busy = true; e.arm = ''; render();
    try {
      var got = await Promise.all([ref.get(), mref.get()]), a = got[0].exists ? got[0].data() : null, b = got[1].exists ? got[1].data() : null;
      var other = a && a.at !== e.at ? a : e.miniDirty && b && b.at !== e.miniAt ? b : null;
      if (other && !(await api.ask('הסקיצה נשמרה בינתיים', '<p>' + esc(other.byName || 'מישהו') + ' שמר את הסקיצה הזו ב-' + esc(api.fmt(other.at)) + ', אחרי שפתחתם אותה.</p><p>אם תשמרו, השמירה שלכם תחליף את שלו.</p>', 'לשמור את שלי', true))) { e.busy = false; if (cur === e) render(); return; }
      var at = new Date().toISOString(), u = api.user(), by = { type: 'spasketch', at: at, by: u.email, byName: u.name || u.email }, bt = api.db.batch(); md = e.miniDirty;
      var rec = Object.assign({ key: e.key, model: e.m, level: levelOf(e.key), items: plain(e.items), free: plain(e.free), cnt: Object.assign({}, e.cnt), done: !!e.done }, e.copy ? { copy: true } : {}, by), mrec = Object.assign({ key: e.m + '|*', model: e.m, items: plain(e.mini) }, by);
      bt.set(ref, rec); if (md) bt.set(mref, mrec);
      e.dirty = false; e.miniDirty = false; // a change made while it is being saved turns this on again
      await bt.commit();
      saved[e.key] = rec; delete off[e.key]; ats[e.key] = at; e.at = at; if (md) { saved[e.m + '|*'] = mrec; e.miniAt = at; }
      e.msg = '<span class="ok">נשמר. זו התבנית של ' + esc(mName(e.m) + ' ' + lvName(levelOf(e.key))) + ' עד שתשנו אותה שוב.</span>';
    } catch (x) { e.dirty = true; e.miniDirty = e.miniDirty || md; e.msg = '<span class="bad">לא נשמר. בדקו את החיבור ונסו שוב.</span>'; }
    e.busy = false; if (cur === e) render();
  }

  // ---------- events ----------
  function onClick(ev) {
    var b = ev.target.closest('button');
    if (b) {
      var d = b.dataset;
      if (d.open) return open(d.open); if (d.rm) return remove(d.rm);
      if (d.hi) { view.hi = view.hi === d.hi ? '' : d.hi; return render(); }
      if (d.plus) return plus(d.plus); if (d.minus) return minus(d.minus);
      if (d.arm) return setArm(cur.arm === d.arm ? '' : d.arm);
      if (d.size) return resize(d.size); if (d.fill) return fill(d.fill);
      if (d.zoom) return zoom(+d.zoom);
      switch (d.tp) {
        case 'close': return hide(); case 'ungone': return ungone();
        case 'list': return leave(function () { cur = null; scr = 'list'; render(true); });
        case 'drill': scr = 'drill'; return render(true); case 'pdrill': return askPrint('drill'); case 'pfit': return askPrint('fit');
        case 'undo': return undo('undo', 'redo'); case 'redo': return undo('redo', 'undo');
        case 'save': return save(); case 'del': return del(); case 'disarm': return setArm(''); case 'reset': return reset();
        case 'okone': var i = find(cur.sel); if (i) { keep(); delete i.c; render(); } return;
        case 'okall': keep(); cur.items.forEach(function (i) { delete i.c; }); return render();
      }
      return;
    }
    if (!cur || !ev.target.closest('#tpSvg') || Date.now() - lastDrag < 250) return;
    var g = ev.target.closest('[data-id]'), it = g && find(+g.dataset.id);
    if (cur.arm) { // a free place that is pressed takes the new item exactly there
      var p = it && isFree(it) ? { x: it.x, y: it.y } : pt(ev), t = cur.arm;
      place(t, p.x, p.y); if (it && isFree(it)) cur.free.splice(cur.free.indexOf(it), 1); render(); return;
    }
    cur.sel = it ? it.id : 0; render();
  }
  var lastDrag = 0;
  function onDown(ev) {
    if (!cur || cur.arm || ev.button > 0) return; var g = ev.target.closest('#tpSvg [data-id]'), i = g && find(+g.dataset.id); if (!i || isFree(i)) return;
    var p = pt(ev); drag = { i: i, g: g, dx: i.x - p.x, dy: i.y - p.y, sx: ev.clientX, sy: ev.clientY, pid: ev.pointerId, ox: i.x, oy: i.y, odx: i.dx, ody: i.dy, end: 0, moved: false };
    var en = i.t === 'hand' && ev.target.closest('[data-end]'); if (en) { var hf = half(i), e = drag.end = +en.dataset.end; drag.fx = i.x - e * hf[0] / W; drag.fy = i.y - e * hf[1] / H(); } // one end is dragged, the other one stays
    try { $('tpSvg').setPointerCapture(ev.pointerId); } catch (e) {} ev.preventDefault();
  }
  function onMove(ev) {
    if (!drag || ev.pointerId !== drag.pid) return;
    if (!drag.moved && Math.hypot(ev.clientX - drag.sx, ev.clientY - drag.sy) < 4) return;
    if (!drag.moved) { drag.moved = true; keep(drag.i.t === 'mini'); }
    var p = pt(ev), it = drag.i;
    if (drag.end) { if (Math.hypot((p.x - drag.fx) * W, (p.y - drag.fy) * H()) < 12 * W / widthCm(cur.m)) return; it.x = (p.x + drag.fx) / 2; it.y = (p.y + drag.fy) / 2; it.dx = drag.end * (p.x - drag.fx) / 2; it.dy = drag.end * (p.y - drag.fy) / 2; }
    else { it.x = Math.min(1, Math.max(0, p.x + drag.dx)); it.y = Math.min(1, Math.max(0, p.y + drag.dy)); }
    if (it.t === 'hand') { var sv = itemSvg(it); drag.g.innerHTML = sv.slice(sv.indexOf('>') + 1, -4); }
    drag.g.setAttribute('transform', 'translate(' + (drag.i.x * W).toFixed(1) + ' ' + (drag.i.y * H()).toFixed(1) + ')');
  }
  function onUp(ev) {
    if (!drag || ev.pointerId !== drag.pid) return; var d = drag; drag = null;
    if (d.moved && ev.type === 'pointercancel') { d.i.x = d.ox; d.i.y = d.oy; if (d.odx == null) { delete d.i.dx; delete d.i.dy; } else { d.i.dx = d.odx; d.i.dy = d.ody; } cur.undo.pop(); }
    else if (d.moved) delete d.i.c; // moved by hand = checked
    cur.sel = d.i.id; lastDrag = Date.now(); render();
  }
  function onChange(ev) {
    var id = ev.target.id, v = ev.target.value;
    if (ev.target.dataset.sku) return saveDrill(ev.target); if (ev.target.dataset.new) { if (v) open(ev.target.dataset.new + '|' + v); return; }
    if (id === 'tpAdd' && v) plus(v); else if (id === 'tpCopy' && v) copyFrom(v);
    else if (id === 'tpFree') { view.free = ev.target.checked; render(); }
    else if (id === 'tpDone') { cur.done = ev.target.checked; cur.dirty = true; cur.msg = ''; render(); }
  }
  function onKey(ev) {
    if (ev.key === 'Enter' && ev.target.dataset && ev.target.dataset.sku) { var all = [].slice.call(host.querySelectorAll('[data-sku]')), nx = all[all.indexOf(ev.target) + 1]; ev.preventDefault(); if (nx) { nx.focus(); nx.select(); } else ev.target.blur(); return; }
    if (!host || host.hidden || !cur) return; var box = $('confirmBox'); if (box && !box.hidden) return;
    var tag = (document.activeElement || {}).tagName; if (tag === 'SELECT' || tag === 'TEXTAREA') return;
    if ((ev.ctrlKey || ev.metaKey) && ev.code === 'KeyZ') { ev.preventDefault(); return ev.shiftKey ? undo('redo', 'undo') : undo('undo', 'redo'); }
    if (ev.key === 'Escape') { if (cur.arm || cur.sel) { cur.arm = ''; cur.sel = 0; render(); } return; }
    var i = cur.sel && find(cur.sel); if (!i) return;
    if (ev.key === 'Delete' || ev.key === 'Backspace') { ev.preventDefault(); return del(); }
    var m = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key]; if (!m || isFree(i)) return;
    ev.preventDefault(); keep(i.t === 'mini'); var st = 1 / widthCm(cur.m); // 1 cm
    i.x = Math.min(1, Math.max(0, i.x + m[0] * st)); i.y = Math.min(1, Math.max(0, i.y + m[1] * st * W / H())); delete i.c; render();
  }
  function zoom(d) {
    var c = $('tpCanvas'), was = view.zoom, cx = (c.scrollLeft + c.clientWidth / 2) / was, cy = (c.scrollTop + c.clientHeight / 2) / was;
    view.zoom = d === 0 ? 1 : Math.min(6, Math.max(1, view.zoom * (d > 0 ? 1.4 : 1 / 1.4))); if (view.zoom < 1.05) view.zoom = 1;
    size(); c.scrollLeft = cx * view.zoom - c.clientWidth / 2; c.scrollTop = cy * view.zoom - c.clientHeight / 2;
  }

  function show() { host.hidden = false; document.body.style.overflow = 'hidden'; cur = null; scr = 'list'; render(true); }
  function hide() { leave(function () { cur = null; host.hidden = true; host.innerHTML = ''; document.body.style.overflow = ''; }); }
  function init(a) {
    api = a; if (host) return;
    host = document.createElement('div'); host.className = 'overlay tp'; host.id = 'tplView'; host.hidden = true; document.body.appendChild(host);
    host.addEventListener('click', onClick); host.addEventListener('change', onChange);
    host.addEventListener('pointerdown', onDown); host.addEventListener('pointermove', onMove); host.addEventListener('pointerup', onUp); host.addEventListener('pointercancel', onUp);
    document.addEventListener('keydown', onKey); window.addEventListener('resize', function () { if (cur && !host.hidden) size(); });
    window.addEventListener('beforeunload', function (ev) { if (cur && cur.dirty) { ev.preventDefault(); ev.returnValue = ''; } });
  }
  // the saved templates, from the database; an open one that was not touched here follows them
  function setSaved(list) {
    saved = {}; off = {}; ats = {}; list.forEach(function (d) { if (!d || !d.key) return; ats[d.key] = d.at; if (d.off) off[d.key] = d; else if (d.items) saved[d.key] = d; });
    if (!host || host.hidden) return;
    if (!cur) { if (scr === 'list') render(); return; }
    var d = saved[cur.key], m = saved[cur.m + '|*'];
    if (!cur.dirty && !cur.busy && !drag && ((d && d.at !== cur.at) || (m && m.at !== cur.miniAt))) { var z = view.zoom, k = cur.key, arm = cur.arm; open(k); view.zoom = z; cur.arm = arm; cur.msg = 'הסקיצה עודכנה עכשיו ממחשב אחר.'; render(); }
  }
  function kitsChanged() { if (host && !host.hidden && !cur && scr === 'list') render(); }
  function isOpen() { return !!host && !host.hidden; }
  return { init: init, show: show, isOpen: isOpen, setSaved: setSaved, setDrill: setDrill, kitsChanged: kitsChanged, canUse: canUse, kitCounts: kitCounts, load: load, fit: fit };
})();
