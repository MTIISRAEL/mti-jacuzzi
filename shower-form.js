// MTI showers: Eli's measuring form on the tablet, the customer's signing page (link sent by WhatsApp), and the printed / PDF form.
// Replaces Eli's Apps Script tool. Loaded after shower.js; uses what app.js lent it (MTI_SHOWER.ctx()).
// Pictures (sketches, photos, signatures) are kept as small JPEGs in orders/{id}/media/{mid}, one document each.
(function () {
  var SH = window.MTI_SHOWER; if (!SH) return;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function $(id) { return document.getElementById(id); }
  function today() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function dmy(d) { if (!d) return ''; var p = String(d).slice(0, 10).split('-'); return p.length === 3 ? +p[2] + '/' + +p[1] + '/' + p[0] : d; }
  function newToken() { var a = new Uint8Array(16); crypto.getRandomValues(a); return Array.prototype.map.call(a, function (b) { return (b < 16 ? '0' : '') + b.toString(16); }).join(''); }

  // The contract terms the customer signs on. A first draft from the points in Eli's form (sealing, drilling, site readiness,
  // 21 working days, 250 NIS cancellation): Meir to go over the wording.
  var TERMS = [
    'אטימות: מקלחון זכוכית אינו אטום הרמטית. ייתכנו התזות מים מחוץ לתא, ואין אחריות על נזקי מים שנגרמים מכך.',
    'קידוח: ההתקנה כוללת קידוח בקירות ובריצוף. החברה אינה אחראית לנזק לצנרת, לחשמל או לחיפוי שמיקומם לא נמסר מראש, ולסדקים באריחים בעת קידוח.',
    'מוכנות השטח: המדידה נעשית בשטח גמור (ריצוף, חיפוי ואינסטלציה). שינוי בשטח אחרי המדידה באחריות הלקוח, ועלול לחייב מדידה חוזרת בתשלום.',
    'אספקה: עד 21 ימי עסקים ממועד אישור המדידה.',
    'ביטול: ביטול ההזמנה אחרי אישור המדידה כרוך בדמי ביטול של 250 ₪.'
  ];
  var DECLARE = 'אני מאשר/ת שבדקתי את המידות, סוג הזכוכית, גימור הפרזול וכיוון פתיחת הדלתות כפי שמופיעים כאן, וקראתי את התנאים ואני מסכים/ה להם.';
  var SIGNERS = [['customer', 'הלקוח'], ['contractor', 'קבלן'], ['designer', 'מעצב / אדריכל'], ['other', 'אחר']];
  var MAX_PHOTOS = 8;

  // ---------- pictures ----------
  function media(o) { return SH.ctx().col.doc(o.id).collection('media'); }
  function shrink(file, max, q) {
    return new Promise(function (res, rej) {
      var img = new Image(), url = URL.createObjectURL(file);
      img.onload = function () { var s = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
        var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', q)); };
      img.onerror = function () { URL.revokeObjectURL(url); rej(new Error('img')); }; img.src = url;
    });
  }
  // a drawing pad: draw with a finger or a pen; undo and clear; the saved picture is a JPEG on white.
  // opts.grid: squared paper under the drawing (the measuring sketch, Meir 28/12/2026); the squares are not saved in the picture.
  // An eraser rubs out what it passes over (pad.mode = 'erase'); undo takes back the last line or rub.
  function Pad(canvas, base, opts) {
    opts = opts || {};
    var g = canvas.getContext('2d'), ink = document.createElement('canvas'), ig, strokes = [], cur = null, bg = null, pend = base || null, self = this; // pend: the earlier picture, until it has loaded
    ink.width = canvas.width; ink.height = canvas.height; ig = ink.getContext('2d');
    this.dirty = false; this.mode = 'pen';
    var pw = canvas.width / (opts.grid ? 330 : 220), ew = pw * 9;
    function grid(c) { var st = canvas.width / 40; c.strokeStyle = '#dbe5ef'; c.lineWidth = 1;
      for (var x = st; x < canvas.width; x += st) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, canvas.height); c.stroke(); }
      for (var y = st; y < canvas.height; y += st) { c.beginPath(); c.moveTo(0, y); c.lineTo(canvas.width, y); c.stroke(); }
      c.strokeStyle = '#c3d1df'; c.lineWidth = 1.5;
      for (x = st * 5; x < canvas.width; x += st * 5) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, canvas.height); c.stroke(); }
      for (y = st * 5; y < canvas.height; y += st * 5) { c.beginPath(); c.moveTo(0, y); c.lineTo(canvas.width, y); c.stroke(); } }
    function drawInk() {
      ig.clearRect(0, 0, ink.width, ink.height);
      if (bg) ig.drawImage(bg, 0, 0, ink.width, ink.height);
      ig.lineCap = 'round'; ig.lineJoin = 'round';
      strokes.forEach(function (st) {
        ig.globalCompositeOperation = st.erase ? 'destination-out' : 'source-over'; ig.strokeStyle = '#111'; ig.lineWidth = st.erase ? ew : pw;
        ig.beginPath(); st.pts.forEach(function (p, i) { if (i) ig.lineTo(p[0], p[1]); else ig.moveTo(p[0], p[1]); }); if (st.pts.length === 1) ig.lineTo(st.pts[0][0] + 0.1, st.pts[0][1]); ig.stroke(); });
      ig.globalCompositeOperation = 'source-over';
    }
    function paint() { drawInk(); g.fillStyle = '#fff'; g.fillRect(0, 0, canvas.width, canvas.height); if (opts.grid) grid(g); g.drawImage(ink, 0, 0); }
    function pt(e) { var r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) * canvas.width / r.width, (e.clientY - r.top) * canvas.height / r.height]; }
    canvas.addEventListener('pointerdown', function (e) { e.preventDefault(); canvas.setPointerCapture(e.pointerId); cur = { pts: [pt(e)], erase: self.mode === 'erase' }; strokes.push(cur); self.dirty = true; paint(); });
    canvas.addEventListener('pointermove', function (e) { if (!cur) return; e.preventDefault(); cur.pts.push(pt(e)); paint(); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (n) { canvas.addEventListener(n, function () { cur = null; }); });
    this.undo = function () { strokes.pop(); self.dirty = true; paint(); };
    this.clear = function () { strokes = []; bg = null; self.dirty = true; paint(); };
    this.empty = function () { return !bg && !pend && !strokes.some(function (s) { return !s.erase; }); };
    // the saved picture: the drawing on white, without the squares
    this.data = function () { if (pend && !strokes.length) return pend; drawInk(); var c = document.createElement('canvas'); c.width = canvas.width; c.height = canvas.height; var x = c.getContext('2d');
      x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(ink, 0, 0); return c.toDataURL('image/jpeg', 0.8); };
    // an earlier picture comes back as ink: its white becomes see-through, so the squares show and the eraser can rub it out
    if (base) { var im = new Image(); im.onload = function () {
      var c = document.createElement('canvas'); c.width = ink.width; c.height = ink.height; var x = c.getContext('2d');
      // as drawn, not stretched: a sketch from the smaller pad (before 28/12/2026) stays at the top, the same size
      var k = Math.min(c.width / im.width, c.height / im.height); x.drawImage(im, 0, 0, im.width * k, im.height * k);
      try { var d = x.getImageData(0, 0, c.width, c.height), a = d.data; for (var i = 0; i < a.length; i += 4) if (a[i] > 225 && a[i + 1] > 225 && a[i + 2] > 225) a[i + 3] = 0; x.putImageData(d, 0, 0); } catch (e) {}
      bg = c; pend = null; paint(); }; im.src = base; }
    paint();
  }

  // ---------- autosave (Meir, 28/12/2026) ----------
  // Nothing the measurer typed may be lost to no signal, a dead battery or a refresh. Every change is kept on the tablet itself
  // (IndexedDB, with the photos and the sketches) within a second; while the order waits for measuring it is also saved to the
  // cloud as a draft every half minute when there is a connection. Opening the form again brings back what was kept on the
  // tablet when it is newer than the cloud; a refresh with the form open reopens it by itself.
  var LS_OPEN = 'mtiWfOpen', idb = null;
  function db() { if (idb) return idb; idb = new Promise(function (res, rej) { try { var q = indexedDB.open('mti-wform', 1); q.onupgradeneeded = function () { q.result.createObjectStore('f'); };
    q.onsuccess = function () { res(q.result); }; q.onerror = function () { rej(q.error); }; } catch (e) { rej(e); } }); return idb; }
  function lget(id) { return db().then(function (d) { return new Promise(function (res) { var r = d.transaction('f').objectStore('f').get(id); r.onsuccess = function () { res(r.result || null); }; r.onerror = function () { res(null); }; }); }).catch(function () { return null; }); }
  function lput(id, v) { return db().then(function (d) { return new Promise(function (res) { var tx = d.transaction('f', 'readwrite'); tx.objectStore('f').put(v, id); tx.oncomplete = tx.onerror = function () { res(); }; }); }).catch(function () {}); }
  function ldel(id) { return db().then(function (d) { return new Promise(function (res) { var tx = d.transaction('f', 'readwrite'); tx.objectStore('f').delete(id); tx.oncomplete = tx.onerror = function () { res(); }; }); }).catch(function () {}); }
  function setOpen(id) { try { if (id) localStorage.setItem(LS_OPEN, id); else localStorage.removeItem(LS_OPEN); } catch (e) {} }
  var A = { tLocal: null, tCloud: null, busy: false, dirty: false, local: '', cloud: '' };
  function hm(d) { d = d || new Date(); return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }
  function autoStat() { var el = $('wfAuto'); if (el) el.textContent = [A.local ? 'נשמר בטאבלט ' + A.local : '', A.cloud].filter(Boolean).join(' · '); }
  function snapshot() {
    readFields();
    return { at: Date.now(), v: F.v, sig: F.sig && !F.sig.empty() ? F.sig.data() : F.sigData || null,
      showers: F.showers.map(function (x) {
        var sk = x.pad && !x.pad.empty() && (x.pad.dirty || x.padDirty) ? { id: null, data: x.pad.data() } : x.sketch;
        return { oi: x.oi != null ? x.oi : null, s: x.s, open: !!x.open, adv: x.adv || {}, padOn: !!x.padOn, sketch: sk, padDirty: !!(sk && !sk.id), photos: x.photos }; }) };
  }
  function changed() { if (!F) return; A.dirty = true;
    clearTimeout(A.tLocal); A.tLocal = setTimeout(saveLocal, 800);
    if (!A.tCloud) A.tCloud = setTimeout(function () { A.tCloud = null; saveCloud(); }, 30000); }
  function saveLocal() { if (!F) return; var id = F.o.id, snap = snapshot(); return lput(id, snap).then(function () { A.local = hm(); autoStat(); }); }
  function saveCloud() {
    if (!F || !A.dirty || F.o.stage !== 'wMeasure') return; // only while the order waits for measuring: a finished form is not turned back into a draft
    if (A.busy || (navigator.onLine === false)) { if (!A.tCloud) A.tCloud = setTimeout(function () { A.tCloud = null; saveCloud(); }, 30000); return; }
    save('auto');
  }
  // the moment the tablet goes to sleep, the app is left or the page is closed: keep it on the tablet right away
  document.addEventListener('visibilitychange', function () { if (document.hidden && F) { clearTimeout(A.tLocal); saveLocal(); } });
  window.addEventListener('pagehide', function () { if (F) { clearTimeout(A.tLocal); saveLocal(); } });
  window.addEventListener('online', function () { if (F && A.dirty) saveCloud(); });
  // after a refresh with the form open: open it again once the orders have loaded
  (function reopen() { var id; try { id = localStorage.getItem(LS_OPEN); } catch (e) {} if (!id) return; var n = 0;
    var iv = setInterval(function () { var c = SH.ctx(), o = c && c.st && c.st.loaded && c.find(id); if (o && !F) { clearInterval(iv); open(o); } else if (++n > 80 || F) clearInterval(iv); }, 1500); })();

  // ---------- the form ----------
  var F = null; // the open form: { o, showers: [{ s, sketch: {id, data}, pad, photos: [{id, data, isNew}] }], sig: Pad, mediaById }
  function opts(list, cur, empty) { return (empty ? '<option value="">' + empty + '</option>' : '') + list.map(function (x) { var v = Array.isArray(x) ? x[0] : x, n = Array.isArray(x) ? x[1] : x; return '<option value="' + esc(v) + '"' + (v === cur ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join(''); }
  function showerBlock(i) {
    var x = F.showers[i], s = x.s, sp = SH.isSpecial(s);
    // folded by default (Meir, 14/12/2026): the measurer first sees the customer and how many showers there are, and opens one to measure it
    return '<section class="wf-sh' + (x.open ? ' open' : '') + '" data-i="' + i + '"><div class="wf-sh-head"><button class="wf-tog" type="button" data-wftoggle="' + i + '" aria-expanded="' + !!x.open + '">' + headHtml(i) + '</button>' +
      '<button class="btn small danger" type="button" data-wfdel="' + i + '">הסרת המקלחון</button></div><div class="wf-sh-body"' + (x.open ? '' : ' hidden') + '>' +
      '<div class="wf-grid">' +
      '<label>חדר<input data-k="room" value="' + esc(s.room) + '" placeholder="למשל: הורים"></label>' +
      SH.sizeFields(s, 'data-k') +
      (sp ? '</div>' : choiceHtml(s, 'finish', 'צבע פרזול', SH.FINISH) + choiceHtml(s, 'glass', 'סוג זכוכית', SH.GLASS) +
      '<label>עובי זכוכית<select data-k="thick">' + opts(SH.THICK, s.thick || F.o.thick || '8') + '</select></label>' +
      '<label>ציפוי ננו<select data-k="nano">' + SH.pairOpts(SH.NANO, SH.nanoOf(s)) + '</select></label></div>') +
      sketchHtml(i) + (sp ? checkHtml(i) : '') +
      (sp ? '' : '<div class="wf-unit" data-unit="' + i + '"' + (SH.unitWarn(s) ? '' : ' hidden') + '>' + esc(SH.unitWarn(s)) + '</div>' +
      // the top view and the elevation side by side: the tablet is used in landscape (Meir, 14/12/2026)
      '<div class="wf-views"><div><div class="wf-lbl">מבט על</div><div class="wf-plan" data-plan="' + i + '">' + (SH.planSvg(withAuto(s), true) || '<p class="who">בוחרים דגם מהרשימה, והמבט ייבנה כאן.</p>') + '</div></div>' +
      '<div><div class="wf-lbl">היטל</div><div class="wf-plan" data-elev="' + i + '">' + SH.elevSvg(withAuto(s), true) + '</div></div></div>' +
      // the order on the tablet (Meir, 14/12/2026): the drawings, then the red dot, then the panels A B C
      dotHtml(i) + partsHtml(i)) +
      '<div class="wf-lbl">תמונות מהשטח (עד ' + MAX_PHOTOS + ')</div><div class="wf-photos" data-photos="' + i + '">' + photosHtml(i) + '</div>' +
      // two buttons: on the tablet "capture" opens the camera only, so the gallery needs its own (Meir, 30/12/2026)
      '<div class="row"><label class="wf-file btn">📷 צילום<input type="file" accept="image/*" capture="environment" data-wfphoto="' + i + '" hidden></label>' +
      '<label class="wf-file btn">🖼️ הוספה מהגלריה<input type="file" accept="image/*" multiple data-wfphoto="' + i + '" hidden></label></div>' +
      orderedHtml(i) + '</div></section>';
  }
  // the hand sketch on squared paper, big for the tablet (Galaxy Tab S9), with a pen and an eraser; the notes under it, and
  // "המרה" when it is done (Meir, 28/12/2026). Until the conversion runs in the field, it marks the sketch as waiting to be converted.
  function sketchHtml(i) {
    var x = F.showers[i], s = x.s, tool = x.tool || 'pen', cv = s.conv || null;
    // the squared pad opens only when the measurer asks for it (Meir, 30/12/2026); a shower with a sketch already shows it
    // and closes again with its own button, keeping what was drawn (Meir, 30/12/2026)
    var on = x.padOn != null ? x.padOn : !!(x.sketch || cv || (x.pad && !x.pad.empty()) || SH.isSpecial(s));
    // one button opens and closes it (Meir, 30/12/2026)
    var tog = '<div class="row"><button class="btn' + (on ? ' primary' : '') + '" type="button" ' + (on ? 'data-wfpadoff' : 'data-wfpadon') + '="' + i + '" aria-expanded="' + on + '">✏️ שרטוט ידני' +
      (!on && x.sketch ? ' (יש שרטוט)' : '') + (on ? ' ▴' : ' ▾') + '</button></div>';
    if (!on) return '<div class="wf-sketch">' + tog +
      '<label class="wf-wide">הערות למתקין<textarea data-k="notes" rows="2">' + esc(s.notes || '') + '</textarea></label></div>';
    return '<div class="wf-sketch">' + tog + '<div class="wf-pad big"><canvas width="1600" height="1280" data-pad="' + i + '"></canvas></div>' +
      '<div class="row wf-padtools"><button class="btn small' + (tool === 'pen' ? ' primary' : '') + '" type="button" data-wftool="pen" data-i="' + i + '">✏️ עט</button>' +
      '<button class="btn small' + (tool === 'erase' ? ' primary' : '') + '" type="button" data-wftool="erase" data-i="' + i + '">מחק</button>' +
      '<button class="btn small" type="button" data-wfundo="' + i + '">ביטול קו אחרון</button><button class="btn small" type="button" data-wfclear="' + i + '">ניקוי השרטוט</button></div>' +
      '<label class="wf-wide">הערות למתקין<textarea data-k="notes" rows="2">' + esc(s.notes || '') + '</textarea></label>' +
      (SH.isSpecial(s) ? '' : '<div class="row"><button class="btn primary" type="button" data-wfconv="' + i + '"' + (x.converting ? ' disabled' : '') + '>' + (x.converting ? 'ממיר…' : cv && cv.status === 'done' ? 'המרה מחדש' : 'המרה') + '</button>' +
      (x.converting ? '<span class="who">ממיר את השרטוט… עד חצי דקה</span>' : x.convErr ? '' : cv && cv.status === 'pending' ? '<span class="chip">נשלח להמרה · ממתין</span>' : '') + '</div>') +
      // why the last try failed, by the button (the line at the bottom of the form is out of sight here)
      (x.convErr && !x.converting ? '<div class="wf-converr">ההמרה לא הצליחה: ' + esc(x.convErr) + '</div>' : '') +
      // what was read, and what the measurer has to answer before finishing (yellow)
      (cv && cv.status === 'done' ? '<div class="wf-conv">' + (cv.read ? '<div><b>מה זוהה:</b> ' + esc(cv.read) + '</div>' : '') +
        (cv.questions && cv.questions.length ? '<div class="wf-convq"><b>לבדוק ולהשלים:</b><ul>' + cv.questions.map(function (q) { return '<li>' + esc(q) + '</li>'; }).join('') + '</ul></div>' : '<div>✓ אין שאלות. בודקים את המבט על וההיטל ואת המידות למטה.</div>') + '</div>' : '') + '</div>';
  }
  // a special model: everything is on the sketch, so the measurer goes over what the form would have asked, and ticks each
  // (Meir, 30/12/2026): the measurement cannot be finished until all are ticked
  var CHECK = [['h', 'גובה הזכוכיות (H) כתוב בשרטוט'], ['w', 'רוחב כל זכוכית, ומידה כללית לכל צד'], ['sl', 'שיפוע לכל זכוכית שצמודה לקיר (0 אם פלס)'],
    ['hw', 'צירים, זוויות ומוט תמיכה מסומנים'], ['door', 'כיוון פתיחה לכל דלת, וידיות'], ['cut', 'חיתוכים: רוחב, גובה ומרחק מהרצפה (אם יש)'],
    ['glass', 'סוג זכוכית, עובי וציפוי ננו כתובים'], ['fin', 'צבע פרזול כתוב'], ['fx', 'אסלה / ארון / אמבטיה: מרחק מהזכוכית ועומק (אם יש)']];
  function checkHtml(i) {
    var c = F.showers[i].s.chk || {};
    return '<div class="wf-check"><div class="wf-lbl">רשימת בדיקה: לסמן כל שורה אחרי שבדקת שהיא בשרטוט</div>' + CHECK.map(function (k) {
      return '<label class="wf-chk"><input type="checkbox" data-chk="' + k[0] + '"' + (c[k[0]] ? ' checked' : '') + '><span>' + esc(k[1]) + '</span></label>'; }).join('') + '</div>';
  }
  // the folded line: "מקלחון 1 · בנות · MTI-724 שני קבועים ודלת" and what is left to measure
  function headHtml(i) {
    var x = F.showers[i], s = x.s, t = SH.tplOf(s), m = missingOne(x);
    return '<span class="wf-chev" aria-hidden="true">' + (x.open ? '▾' : '◂') + '</span><span class="wf-hname"><b>מקלחון ' + (i + 1) + '</b>' + (s.room ? ' · ' + esc(s.room) : '') +
      (t ? ' · ' + esc(t.special ? 'דגם מיוחד' : /^\d+$/.test(t.k) ? 'MTI-' + t.k + ' ' + t.n : t.n) : '') + '</span>' +
      '<span class="wf-hstat' + (m.length ? '' : ' ok') + '">' + (m.length ? (t ? (t.special ? 'חסרים ' + m.length + ' סימונים' : 'חסרות ' + m.length + ' מידות') : 'עוד לא נבחר דגם') : (t && t.special ? '✓ הכול סומן' : '✓ כל המידות מולאו')) + '</span>';
  }
  // glass type and hardware colour: the customer may not have decided on the spot, or is weighing two (or three) up. The measurer
  // finishes anyway; the office closes it with the customer, then sends the whole order for approval by WhatsApp (Meir, 28/12/2026)
  var UNDECIDED = '?', WEIGHING = '?2';
  function choiceHtml(s, k, label, list) {
    var v = s[k], opts = function (cur) { return SH.keepOpts(list, cur, 'בחירה'); };
    var h = '<label>' + label + '<select data-k="' + k + '">' + opts(v === UNDECIDED || v === WEIGHING ? '' : v) +
      '<option value="' + WEIGHING + '"' + (v === WEIGHING ? ' selected' : '') + '>הלקוח מתלבט…</option><option value="' + UNDECIDED + '"' + (v === UNDECIDED ? ' selected' : '') + '>הלקוח עוד לא החליט</option></select></label>';
    if (v === WEIGHING) h += ['A', 'B', 'C'].map(function (n, i) { return '<label>' + (i === 0 ? 'מתלבט בין' : i === 1 ? 'לבין' : 'או (לא חובה)') + '<select data-k="' + k + n + '">' + opts(s[k + n]) + '</select></label>'; }).join('');
    return h;
  }
  function openIn(s) { return [s.glass, s.finish].some(function (v) { return v === UNDECIDED || v === WEIGHING; }); }
  function anyOpen() { return F.showers.some(function (x) { return openIn(x.s); }); }
  // into the order: glass '' and glassOpen { opts: [...] } (empty: not decided); back into the form when it is opened again
  function packChoice(s) { ['glass', 'finish'].forEach(function (k) {
    var v = s[k], o = null;
    if (v === WEIGHING) o = { opts: ['A', 'B', 'C'].map(function (n) { return s[k + n]; }).filter(Boolean) }; else if (v === UNDECIDED) o = { opts: [] };
    if (o) s[k] = ''; s[k + 'Open'] = o; ['A', 'B', 'C'].forEach(function (n) { delete s[k + n]; }); }); }
  function unpackChoice(s) { ['glass', 'finish'].forEach(function (k) { var o = s[k + 'Open']; if (!o || s[k]) return;
    s[k] = o.opts && o.opts.length ? WEIGHING : UNDECIDED; (o.opts || []).forEach(function (v, i) { s[k + 'ABC'[i]] = v; }); }); }
  // the panels, lettered as in the Designer: the width (empty = the side shared equally, as the Designer's "auto"),
  // and, only when needed, a slope or a cut (notch) as in the Designer's advanced panel options
  function partsHtml(i) {
    var x = F.showers[i], s = x.s, ps = SH.panels(s);
    if (!SH.tplOf(s)) return '<p class="who">בוחרים דגם מהרשימה. החלקים, הדלתות וכיוון הידיות נקבעים לפי הדגם.</p>';
    x.adv = x.adv || {};
    var sl = ps.filter(function (p) { return p.t === 'L'; }).length, aw = autoWidths(s);
    return '<div class="wf-parts"><div class="wf-lbl">חלקים</div>' +
      (sl ? '<div class="who">חפיפה ' + SH.SLIDE_OVERLAP + ' מ"מ לכל דלת נגררת</div>' : '') + '<div class="wf-prow3">' + ps.map(function (p) {
      // a glass against a wall must have its wall's slope, 0 when the wall is level (Meir, 30/12/2026): the field is out in its row,
      // its direction is the wall's side (asked only when both edges are against a wall)
      var we = p.le === 'wall' ? 'L' : p.re === 'wall' ? 'R' : '', w2 = p.le === 'wall' && p.re === 'wall';
      var pv = (s.pv || [])[p.i] || {}, open = x.adv[p.i] || (!we && pv.sl) || pv.cw || pv.ch || pv.cs || pv.cn || pv.ft || pv.fb || pv.hh;
      return '<div class="wf-panel' + (p.t !== 'S' ? ' door' : '') + '"><div class="wf-prow"><b class="wf-let">' + p.letter + '</b><span>' + SH.sideName(p.side) + ' · ' + SH.PART[p.t] + (p.t !== 'S' ? ' · ' + SH.handleText(p) : '') + '</span>' +
        // every size is typed by the measurer: nothing is filled in or suggested (Meir, 14/12/2026)
        (p.i in aw ? '<label>רוחב (מ"מ)<input data-pv="' + p.i + ':w" data-auto="1" class="wf-auto' + (aw[p.i] < 0 ? ' bad' : '') + '" dir="ltr" readonly tabindex="-1" value="' + (aw[p.i] > 0 ? aw[p.i] : '') + '"></label>'
          : '<label>רוחב (מ"מ)<input data-pv="' + p.i + ':w" dir="ltr" inputmode="numeric" required value="' + esc(pv.w || '') + '"></label>') +
        (!pv.h && hAuto(s, p) ? '<label>גובה (מ"מ)<input data-pv="' + p.i + ':h" data-auto="1" class="wf-hauto" dir="ltr" inputmode="numeric" required value="' + hAuto(s, p) + '"></label>'
          : '<label>גובה (מ"מ)<input data-pv="' + p.i + ':h" dir="ltr" inputmode="numeric" required value="' + esc(pv.h || '') + '"></label>') +
        (we ? '<label>שיפוע הקיר (מ"מ, 0 = פלס)<input data-pv="' + p.i + ':sl" type="number" step="1" dir="ltr" required value="' + esc(pv.sl != null ? pv.sl : '') + '"></label>' +
          (w2 ? '<label>כיוון השיפוע<select data-pv="' + p.i + ':sd">' + SH.pairOpts(SH.DIRS, pv.sd || 'L') + '</select></label>' : '<select data-pv="' + p.i + ':sd" hidden><option value="' + we + '" selected></option></select>') : '') +
        '<button class="btn small" type="button" data-pvadv="' + p.i + '">' + (open ? 'הסתרה' : (we ? 'חיתוך / מיקום ' : 'שיפוע / חיתוך / מיקום ') + (p.t === 'S' ? 'זוויות' : p.t === 'D' ? 'צירים וידית' : 'ידית')) + '</button></div>' +
        // the hardware Shira adds by hand in the Designer
        (p.t === 'D' || p.t === 'L' ? '<div class="wf-prow wf-hw"><label>ידית<select data-pv="' + p.i + ':hd">' + SH.pairOpts(SH.HANDLES, pv.hd || 'b') + '</select></label>' +
            // the hinges on the other edge of the same model (Meir, 28/12/2026), e.g. the door of MTI-743 hung on the side glass at the corner
            (p.t === 'D' && !p.hm ? '<label>כיוון פתיחה<select data-pv="' + p.i + ':op">' + SH.pairOpts(SH.OPEN_LIST, pv.op || 'b90') + '</select></label>' : '') +
            '<label>' + (p.t === 'D' ? 'צד הצירים' : 'כיוון הגרירה') + '<select data-pv="' + p.i + ':hf"><option value="">כמו בדגם</option><option value="1"' + (pv.hf === '1' ? ' selected' : '') + '>' + (p.t === 'D' ? 'הפוך (צירים בצד השני)' : 'הפוך') + '</option></select></label></div>'
          : p.t === 'S' ? '<div class="wf-prow wf-hw"><label>זוויות<select data-pv="' + p.i + ':cl">' + SH.pairOpts(SH.CLAMPS, pv.cl || '') + '</select></label>' +
            '<label>מוט תמיכה<select data-pv="' + p.i + ':sb">' + SH.pairOpts(SH.BARS, pv.sb || 'w45') + '</select></label>' +
            '<label>מתלה מגבת<select data-pv="' + p.i + ':tw"><option value="">בלי</option><option value="1"' + (pv.tw === '1' ? ' selected' : '') + '>יש מתלה מגבת</option></select></label></div>' : '') +
        (open ? '<div class="wf-grid wf-adv">' +
          // the slope in one field, signed (-2): a number field, so the tablet opens its number pad with the minus key (Meir, 28/12/2026)
          (we ? '' : '<label>שיפוע הקיר (מ"מ, למשל 2 או -2)<input data-pv="' + p.i + ':sl" type="number" step="1" dir="ltr" value="' + esc(pv.sl || '') + '"></label>' +
          '<label>כיוון השיפוע<select data-pv="' + p.i + ':sd">' + SH.pairOpts(SH.DIRS, pv.sd || 'L') + '</select></label>') +
          '<label>חיתוך: רוחב (מ"מ, מתווסף לזכוכית)<input data-pv="' + p.i + ':cw" dir="ltr" inputmode="numeric" value="' + esc(pv.cw || '') + '"></label>' +
          '<label>חיתוך: גובה (מ"מ)<input data-pv="' + p.i + ':ch" dir="ltr" inputmode="numeric" value="' + esc(pv.ch || '') + '"></label>' +
          '<label>חיתוך: מרחק מלמטה (מ"מ)<input data-pv="' + p.i + ':cy" dir="ltr" inputmode="numeric" value="' + esc(pv.cy || '') + '"></label>' +
          '<label>כיוון החיתוך<select data-pv="' + p.i + ':cd">' + SH.pairOpts(SH.DIRS, pv.cd || 'L') + '</select></label>' +
          // a cut over a step can have its own slopes, besides the wall above it (Meir, 28/12/2026): + / − as written on the sketch
          '<label>שיפוע חזית הבמה (מ"מ, + רחב יותר בראש הבמה)<input data-pv="' + p.i + ':cs" type="number" step="1" dir="ltr" value="' + esc(pv.cs || '') + '"></label>' +
          '<label>שיפוע ראש הבמה (מ"מ, + גבוה יותר ליד הקיר)<input data-pv="' + p.i + ':cn" type="number" step="1" dir="ltr" value="' + esc(pv.cn || '') + '"></label>' +
          // a clamp or a hinge moved up or down when the wall needs it; empty = the standard place (Meir, 21/12/2026)
          (p.t === 'S' || p.t === 'D' ? '<label>' + (p.t === 'S' ? 'זווית עליונה' : 'ציר עליון') + ': מרחק מלמעלה (מ"מ)<input data-pv="' + p.i + ':ft" dir="ltr" inputmode="numeric" placeholder="200 (סטנדרט)" value="' + esc(pv.ft || '') + '"></label>' +
            '<label>' + (p.t === 'S' ? 'זווית תחתונה' : 'ציר תחתון') + ': מרחק מלמטה (מ"מ)<input data-pv="' + p.i + ':fb" dir="ltr" inputmode="numeric" placeholder="' + (p.t === 'S' ? 215 : 200) + ' (סטנדרט)" value="' + esc(pv.fb || '') + '"></label>' : '') +
          (p.t === 'D' || p.t === 'L' ? '<label>ידית: גובה מלמטה (מ"מ)<input data-pv="' + p.i + ':hh" dir="ltr" inputmode="numeric" placeholder="945 (סטנדרט)" value="' + esc(pv.hh || '') + '"></label>' : '') + '</div>' : '') + '</div>';
    }).join('') + '</div></div>';
  }
  // the red dot: the inner point the glass is planned from, so the measurer and the installer speak the same language
  function dotHtml(i) {
    // the general sizes: X, Y (the red dot) and H, and no explanations: the measurer knows his job (Meir, 14/12/2026)
    var s = F.showers[i].s; if (!SH.tplOf(s)) return '';
    function f(k, l) { return '<label>' + l + '<input data-k="' + k + '" dir="ltr" inputmode="numeric" required value="' + esc(s[k] || '') + '"></label>'; }
    return '<div class="wf-dot"><div class="wf-lbl"><span class="dotmark"></span> מידות כלליות</div><div class="wf-grid wf-xyh">' + f('dx', 'X רוחב') + f('dy', 'Y עומק') + f('h', 'H גובה') + '</div></div>';
  }

  function replan(sec) {
    var x = F.showers[+sec.dataset.i], el = sec.querySelector('[data-plan]'); if (!x) return;
    if (el) el.innerHTML = SH.planSvg(withAuto(x.s), true) || '';
    var ev = sec.querySelector('[data-elev]'); if (ev) ev.innerHTML = SH.elevSvg(withAuto(x.s), true);
    // the one glass left empty on a side fills in by itself; it is free again once another one is emptied
    var aw = autoWidths(x.s);
    SH.panels(x.s).forEach(function (p) { var f = sec.querySelector('[data-pv="' + p.i + ':w"]'); if (!f) return;
      if (p.i in aw) { f.readOnly = true; f.required = false; f.tabIndex = -1; f.dataset.auto = '1'; f.classList.add('wf-auto'); f.value = aw[p.i] > 0 ? aw[p.i] : ''; f.classList.toggle('bad', aw[p.i] < 0); }
      else if (f.dataset.auto) { f.readOnly = false; f.required = true; f.tabIndex = 0; delete f.dataset.auto; f.classList.remove('wf-auto', 'bad'); f.value = ''; } });
    SH.panels(x.s).forEach(function (p) { var f = sec.querySelector('[data-pv="' + p.i + ':h"]'); if (!f || (f.value && !f.dataset.auto) || f === document.activeElement) return;
      var v = hAuto(x.s, p); f.value = v || ''; if (v) { f.dataset.auto = '1'; f.classList.add('wf-hauto'); } else { delete f.dataset.auto; f.classList.remove('wf-hauto'); } });
    var uw = sec.querySelector('[data-unit]'); if (uw) { uw.textContent = SH.unitWarn(x.s); uw.hidden = !uw.textContent; }
  }
  // what the store ordered for this shower, so Eli sees what he is changing
  function orderedHtml(i) {
    // what the store sold, without its sizes: the measurer's sizes are the only sizes shown (Meir, 14/12/2026)
    var oi = F.showers[i].oi, a = oi != null ? F.ordered[oi] : null; if (!a) return '<div class="wf-ord">מקלחון שלא היה בהזמנה</div>';
    var t = [a.struct, a.sys ? 'מערכת ' + a.sys : '', SH.canon(a.glass), a.finish ? 'פרזול ' + SH.canon(a.finish) : '', SH.nanoName(a)].filter(Boolean).join(' · ');
    return t ? '<div class="wf-ord">מה החנות מכרה: ' + esc(t) + '</div>' : '';
  }

  function photosHtml(i) { return F.showers[i].photos.map(function (p, k) { return '<div class="wf-ph"><img src="' + p.data + '" alt=""><button type="button" class="btn small danger" data-wfphdel="' + i + '" data-k="' + k + '" aria-label="הסרת התמונה">✕</button></div>'; }).join(''); }
  function fv(id, d) { return F.v && F.v[id] != null ? F.v[id] : d; }
  function formHtml() {
    var o = F.o, m = o.measure || {}, sg = o.sign || {}, r = o.result || {};
    var h = '<div class="wrap wf' + (F.check ? ' check' : '') + '"><div class="wf-top"><h1>טופס מדידה</h1><span id="wfAuto" class="who wf-autosave"></span><button class="btn" type="button" data-wfclose="1">סגירה</button></div>' +
      '<div class="wf-card"><div class="wf-title">' + esc([o.store, o.customer].filter(Boolean).join(' - ')) + '</div><div class="wf-count">' + (F.showers.length === 1 ? 'מקלחון אחד למדידה' : F.showers.length + ' מקלחונים למדידה') + '</div><div class="who">' + esc([o.address, o.city].filter(Boolean).join(', ')) + (o.phone ? ' · ' + esc(o.phone) : '') + (o.num ? ' · הזמנה ' + esc(o.num) : '') + '</div>' +
      // the glass thickness is per shower, by its glass type (Meir, 30/12/2026), not for the whole order
      '<div class="wf-grid"><label>תאריך המדידה<input type="date" id="wfDate" value="' + esc(fv('wfDate', m.date || today())) + '"></label></div></div>';
    h += F.showers.map(function (x, i) { return showerBlock(i); }).join('') + '<div class="row"><button class="btn" type="button" data-wfadd="1">+ עוד מקלחון</button></div>';
    h += '<section class="wf-card"><h3>שינוי לעומת ההזמנה</h3><div class="wf-grid">' +
      '<label>יש שינוי לעומת ההזמנה?<select id="wfChg">' + opts([['no', 'לא, הכול כמו בהזמנה'], ['yes', 'כן, יש שינוי']], fv('wfChg', r.changes ? 'yes' : 'no')) + '</select></label>' +
      '<label class="wf-wide">מה השתנה?<input id="wfChgNote" value="' + esc(fv('wfChgNote', r.changesNote || '')) + '"></label></div></section>'; // "did the customer close?" was removed (Meir, 15/12/2026)
    if (m.collect !== 'none') h += '<section class="wf-card"><h3>דמי מדידה' + (m.fee ? ': ' + esc(m.fee) + ' ₪' : '') + '</h3><div class="wf-grid"><label>איך שולם?<select id="wfPayWay">' + opts(['מזומן', 'אשראי', 'העברה / ביט', 'לא שילם'], fv('wfPayWay', (m.paid || {}).way || 'מזומן')) + '</select></label>' +
      '<label>סכום שנגבה (₪)<input id="wfPaid" inputmode="numeric" value="' + esc(fv('wfPaid', (m.paid && m.paid.amount !== undefined && m.paid.amount !== '') ? m.paid.amount : (m.fee || ''))) + '"></label></div></section>';
    if (F.fix) return h + '<div class="wf-actions"><div id="wfMsg" class="who" role="status"></div>' +
      '<div class="wf-open">' + (SH.editable(o) ? 'תיקון אחרי המדידה: מה שהשתנה יירשם בכרטיס, והלקוח יאשר שוב את ההזמנה בקישור ב-WhatsApp.' : 'הזכוכית כבר הוזמנה: השינוי יירשם בכרטיס, וההזמנה נשארת בשלב שלה.') + '</div>' +
      '<button class="btn primary big" type="button" data-wfsave="fix">שמירת התיקון</button></div></div>';
    h += '<section class="wf-card"><h3>תנאים וחתימה</h3><ol class="wf-terms">' + TERMS.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ol><p class="wf-decl">' + esc(DECLARE) + '</p>' +
      '<div class="wf-grid"><label>מי חותם<select id="wfSigner">' + opts(SIGNERS, fv('wfSigner', sg.signer || 'customer')) + '</select></label><label class="wf-wide">שם החותם<input id="wfSignName" value="' + esc(fv('wfSignName', sg.name || o.customer || '')) + '"></label></div>' +
      (sg.at ? '<div class="stamp">נחתם ' + (sg.mode === 'link' ? 'בקישור' : 'בטאבלט') + ' · ' + esc(sg.name || '') + '</div>' : '<div class="wf-lbl">חתימה</div><div class="wf-pad sig"><canvas width="900" height="300" id="wfSig"></canvas></div><div class="row"><button class="btn small" type="button" data-wfsigclear="1">ניקוי החתימה</button></div>') +
      '<p class="who">הלקוח לא נמצא? "שליחה ללקוח לחתימה" שומר את הטופס ופותח WhatsApp עם קישור שבו הלקוח קורא ומאשר מהטלפון.</p></section>';
    h += '<div class="wf-actions"><div id="wfMsg" class="who" role="status"></div>' +
      (anyOpen() ? '<div class="wf-open">הלקוח עוד לא בחר הכול. המשרד יסגור איתו את הבחירה וישלח לו את ההזמנה לאישור ב-WhatsApp.</div>' +
        '<button class="btn primary big" type="button" data-wfsave="sign">סיום המדידה (הבחירות עוברות למשרד)</button>'
      : '<button class="btn primary big" type="button" data-wfsave="sign">' + (sg.at ? 'שמירה וסיום המדידה' : 'הלקוח חתם, שמירה וסיום') + '</button>' +
      (sg.at ? '' : '<button class="btn big" type="button" data-wfsave="link">שליחה ללקוח לחתימה ב-WhatsApp</button>')) +
      '<button class="btn" type="button" data-wfsave="draft">שמירת טיוטה (בלי לסיים)</button></div>' +
      '</div>';
    return h;
  }
  function box() { var b = $('wForm'); if (!b) { b = document.createElement('div'); b.id = 'wForm'; b.className = 'overlay'; b.hidden = true; document.body.appendChild(b);
    b.addEventListener('click', onFormClick); b.addEventListener('change', onFormChange);
    b.addEventListener('input', changed); b.addEventListener('change', changed); b.addEventListener('pointerup', function (ev) { if (ev.target.tagName === 'CANVAS') changed(); });
    // the top view follows the typing; choosing wall / glass for a side redraws the form (the panels appear for glass)
    b.addEventListener('input', function (ev) { var sec = ev.target.closest('.wf-sh'); if (!sec || !F) return;
      if (ev.target.dataset.auto && !ev.target.readOnly) { delete ev.target.dataset.auto; ev.target.classList.remove('wf-hauto'); } // he changed this height: now his
      readFields(); replan(sec);
      var hd = sec.querySelector('[data-wftoggle]'); if (hd) hd.innerHTML = headHtml(+sec.dataset.i); }); } return b; }
  // fresh: the list of showers changed (one removed), so the screen no longer matches it and must not be read back into it
  // (that read put the removed shower's details into the next one: Meir, 28/12/2026)
  function draw(fresh) {
    if (!fresh) readFields();
    var b = box(), y = b.scrollTop; b.innerHTML = formHtml(); b.hidden = false; b.scrollTop = y;
    F.showers.forEach(function (x, i) { x.drawn = { tpl: x.s.tpl, mir: x.s.mir }; var c = b.querySelector('[data-pad="' + i + '"]'); if (!c) { x.pad = null; return; } var base = x.pad && !x.pad.empty() && x.pad.dirty ? x.pad.data() : x.sketch && x.sketch.data; x.pad = new Pad(c, base, { grid: true }); x.pad.mode = x.tool || 'pen'; if (x.padDirty) x.pad.dirty = true; });
    var sc = $('wfSig'); if (sc) { F.sig = new Pad(sc, F.sig && !F.sig.empty() ? F.sig.data() : F.sigData || null); F.sigData = null; }
    autoStat(); // a redraw keeps the signature
  }
  function readFields() {
    var b = $('wForm'); if (!b || b.hidden || !F) return;
    b.querySelectorAll('.wf-sh').forEach(function (sec) { var x = F.showers[+sec.dataset.i]; if (!x) return; sec.querySelectorAll('[data-k]').forEach(function (el) { x.s[el.dataset.k] = el.value.trim().slice(0, 300); });
      sec.querySelectorAll('[data-pv]').forEach(function (el) { var a = el.dataset.pv.split(':'), j = +a[0]; if (!Array.isArray(x.s.pv)) x.s.pv = [];
        while (x.s.pv.length <= j) x.s.pv.push({}); var v = el.tagName === 'SELECT' ? el.value : el.dataset.auto ? '' : el.value.replace(/[^\d-]/g, '').slice(0, 5); x.s.pv[j][a[1]] = v; });
      sec.querySelectorAll('[data-chk]').forEach(function (el) { x.s.chk = x.s.chk || {}; x.s.chk[el.dataset.chk] = el.checked ? '1' : ''; });
      if (x.pad && x.pad.dirty) x.padDirty = true; });
    ['wfThick', 'wfDate', 'wfDoor', 'wfDoorNote', 'wfChg', 'wfChgNote', 'wfClosed', 'wfNcNote', 'wfPayWay', 'wfPaid', 'wfSigner', 'wfSignName'].forEach(function (id) { var el = $(id); if (el) F.v[id] = el.value.trim(); });
  }
  // On each side the measurer types every glass but one, whichever he likes (the fixed one or the door: Meir, 15/12/2026); the one
  // left empty is worked out as the rest of X (front) or Y (side), with 30 mm per sliding door.
  // out[i] = its width, 0 = not known yet (no X / Y, or more than one left), -1 = what was typed is more than X / Y.
  function sideLen(s, k, list) { var len = parseInt(String((k === 'b' ? s.dx : s.dy) || '').replace(/\D/g, ''), 10) || 0; return len ? len + list.filter(function (p) { return p.t === 'L'; }).length * SH.SLIDE_OVERLAP : 0; }
  function typedW(s, p) { return parseInt(String(((s.pv || [])[p.i] || {}).w || '').replace(/\D/g, ''), 10) || 0; }
  function sidesOfPanels(s) { var by = {}; SH.panels(s).forEach(function (p) { (by[p.side] = by[p.side] || []).push(p); }); return by; }
  // Another model chosen after measuring or converting (the customer changed his mind: Meir, 28/12/2026): every glass of the same
  // kind on the same side keeps what was typed for it (cut, slope, clamps, bar, handle, sizes), the first of its kind on that side
  // matched to the first. Only the mirror switched: the same glasses, so each keeps its own details on the other side.
  function keepPanels(was, s) {
    var pv = s.pv || [], out = [], olds = SH.tplOf(was) ? SH.panels({ tpl: was.tpl, mir: was.mir }) : [], news = SH.tplOf(s) ? SH.panels({ tpl: s.tpl, mir: s.mir }) : [];
    if (!olds.length || !news.length) return [];
    var flip = was.tpl === s.tpl && !was.mir !== !s.mir, side = function (k) { return flip ? ({ l: 'r', r: 'l' })[k] || k : k; };
    function key(p, list, sd, rev) { var same = list.filter(function (q) { return sd(q.side) === sd(p.side) && q.t === p.t; });
      if (rev && p.side === 'b') same = same.slice().reverse(); return sd(p.side) + p.t + same.indexOf(p); }
    var by = {}; olds.forEach(function (p) { by[key(p, olds, side, flip)] = pv[p.i]; });
    news.forEach(function (p) { var v = by[key(p, news, function (k) { return k; }, false)]; out[p.i] = v ? Object.assign({}, v) : {}; if (v && p.t !== 'D' && p.t !== 'L') { delete out[p.i].hd; delete out[p.i].hf; }
      if (v && flip) ['sd', 'cd'].forEach(function (k) { if (out[p.i][k]) out[p.i][k] = out[p.i][k] === 'L' ? 'R' : 'L'; }); }); // in the mirror, a slope or cut on the left is on the right
    return out;
  }
  // A harmonica pair (hinges on the wall, harmonica hinges between the two leaves) is always split half and half (Meir, 28/12/2026):
  // its leaves are never typed; they share what is left of the side once every other glass on it is typed.
  function autoWidths(s) {
    var out = {}; if (!s) return out; var by = sidesOfPanels(s);
    Object.keys(by).forEach(function (k) {
      var list = by[k], pair = list.filter(function (p) { return p.hm; });
      if (pair.length === 2) {
        var rest = list.filter(function (p) { return !p.hm; }), len2 = sideLen(s, k, list);
        if (!len2 || rest.some(function (p) { return !typedW(s, p); })) { pair.forEach(function (p) { out[p.i] = 0; }); return; }
        var rem2 = len2 - rest.reduce(function (a, p) { return a + typedW(s, p); }, 0), half = Math.floor(rem2 / 2);
        if (rem2 <= 1) { pair.forEach(function (p) { out[p.i] = -1; }); return; }
        out[pair[0].i] = half; out[pair[1].i] = rem2 - half; return;
      }
      var open = list.filter(function (p) { return !typedW(s, p); }); if (open.length !== 1) return;
      var len = sideLen(s, k, list); if (!len) { out[open[0].i] = 0; return; }
      var rem = len - list.reduce(function (a, p) { return a + typedW(s, p); }, 0);
      out[open[0].i] = rem > 0 ? rem : -1;
    });
    return out;
  }
  // a side where every glass was typed and they do not add up to X / Y
  function sideBad(s) {
    var out = [], by = sidesOfPanels(s);
    Object.keys(by).forEach(function (k) { var list = by[k], len = sideLen(s, k, list);
      if (len && !list.some(function (p) { return p.hm; }) && list.every(function (p) { return typedW(s, p); }) && list.reduce(function (a, p) { return a + typedW(s, p); }, 0) !== len) out.push(k); });
    return out;
  }
  // a panel's height from the general H until the measurer changes it: a fixed glass H, a door H − 15 (as the Designer)
  function hAuto(s, p) { var h = parseInt(String(s.h || '').replace(/\D/g, ''), 10); return h ? (p.t === 'S' ? h : h - 15) : 0; }
  function withAuto(s) {
    var a = autoWidths(s), ks = Object.keys(a), ps = SH.panels(s);
    var c = Object.assign({}, s), pv = (s.pv || []).map(function (o) { return Object.assign({}, o); });
    ks.forEach(function (i) { while (pv.length <= i) pv.push({}); pv[i].w = a[i] > 0 ? String(a[i]) : ''; pv[i].wa = '1'; }); // wa: worked out, not typed
    ps.forEach(function (p) { while (pv.length <= p.i) pv.push({}); if (!pv[p.i].h && hAuto(s, p)) pv[p.i].h = String(hAuto(s, p)); });
    c.pv = pv; c.fl = 1; return c; // fl: the widths are the floor, a bottom cut is added to the glass
  }
  function missingOne(x) {
    var s = x.s, m = [];
    if (!SH.tplOf(s)) return ['דגם'];
    if (SH.isSpecial(s)) { // only the sketch, and every line of the checklist ticked
      if (!((x.pad && !x.pad.empty()) || (x.sketch && x.sketch.data))) m.push('שרטוט ידני');
      CHECK.forEach(function (k) { if (!(s.chk || {})[k[0]]) m.push('לסמן: ' + k[1]); }); return m; }
    [['h', 'גובה'], ['dx', 'X של הנקודה'], ['dy', 'Y של הנקודה']].forEach(function (f) { if (!/\d/.test(s[f[0]] || '')) m.push(f[1]); });
    var aw = autoWidths(s);
    var by = sidesOfPanels(s);
    Object.keys(by).forEach(function (k) { var hp = by[k].filter(function (p) { return p.hm; }).length === 2, open = by[k].filter(function (p) { return !typedW(s, p) && !(hp && p.hm); });
      if (hp) { if (open.length) m.push('רוחב ' + open.map(function (p) { return p.letter; }).join(', ')); return; } // the harmonica leaves split the rest
      if (open.length > 1) m.push('רוחב ' + open.slice(0, -1).map(function (p) { return p.letter; }).join(', ') + ' (חסרות ' + (open.length - 1) + ' מתוך ' + open.map(function (p) { return p.letter; }).join('/') + ')'); });
    sideBad(s).forEach(function (k) { m.push('הרוחבים ב' + SH.sideName(k) + ' לא מסתכמים למידה הכללית'); });
    SH.panels(s).forEach(function (p) { var v = (s.pv || [])[p.i] || {}; if (aw[p.i] < 0) m.push('הרוחבים ב' + SH.sideName(p.side) + ' גדולים מהמידה הכללית'); if (!/\d/.test(v.h || '') && !hAuto(s, p)) m.push('גובה ' + p.letter);
      if ((p.le === 'wall' || p.re === 'wall') && !/\d/.test(v.sl || '')) m.push('שיפוע הקיר ' + p.letter + ' (0 אם פלס)');
      if (/\d/.test(v.cw || '') !== /\d/.test(v.ch || '')) m.push('חיתוך ' + p.letter + ': ' + (/\d/.test(v.cw || '') ? 'גובה' : 'רוחב')); }); // half a cut
    return m;
  }
  function missing() {
    var out = [];
    F.showers.forEach(function (x, i) { var m = missingOne(x); if (m.length) { x.open = true; out.push('מקלחון ' + (i + 1) + ': ' + m.join(', ')); } });
    return out;
  }
  function msg(s) { var m = $('wfMsg'); if (m) m.textContent = s; }
  async function open(o) {
    var c = SH.ctx(); if (!c) return;
    if (c.me() && c.me().role === 'measurer' && SH.measured(o) && !SH.editable(o)) {
      c.ask('הזכוכית כבר הוזמנה', '<p>את המדידה אי אפשר לשנות עכשיו. אם הלקוח מבקש שינוי, לוחצים "הלקוח מבקש שינוי" והמשרד יחליט.</p>', 'הבנתי'); return; }
    F = { o: o, fix: SH.measured(o), showers: [], v: {}, byId: {}, ordered: (o.ordered && o.ordered.showers) || o.showers || [] };
    var b = box(); b.hidden = false; b.innerHTML = '<div class="wrap"><div class="state">טוען את טופס המדידה…</div></div>';
    try { var snap = await media(o).get(); snap.docs.forEach(function (d) { F.byId[d.id] = d.data().data; }); } catch (e) {}
    var list = (o.showers && o.showers.length ? o.showers : [{}]);
    var nMeas = o.form && o.form.n != null ? o.form.n : (o.form ? list.length : 0);
    F.showers = list.map(function (s, si) { s = Object.assign({}, s); if (Array.isArray(s.pv)) s.pv = s.pv.map(function (v) { v = Object.assign({}, v); if (v.wa) { delete v.w; delete v.wa; }
        // a shower measured before 28/12/2026: its width with a bottom cut was the whole glass, the form now takes the floor
        if (!s.fl && v.w && +v.cw && +v.ch && !+v.cy) v.w = String(Math.max(0, parseInt(v.w, 10) - parseInt(v.cw, 10))); return v; }); if (si >= nMeas) ['bw', 'd', 'h', 'dx', 'dy', 'w', 'lw', 'rw', 'pv'].forEach(function (k) { delete s[k]; });
      unpackChoice(s); if (!s.thick) s.thick = o.thick || '8'; // an order from before: its one thickness
      return { oi: o.showers && o.showers.length ? si : null, s: s, sketch: s.sketch ? { id: s.sketch, data: F.byId[s.sketch] } : null, photos: (s.photos || []).filter(function (id) { return F.byId[id]; }).map(function (id) { return { id: id, data: F.byId[id] }; }) }; });
    F.v = {}; A = { tLocal: null, tCloud: null, busy: false, dirty: false, local: '', cloud: '' };
    var kept = await lget(o.id), cloudAt = o.form && o.form.at ? new Date(o.form.at).getTime() : 0;
    if (kept && kept.at > cloudAt && kept.showers && kept.showers.length) {
      F.showers = kept.showers.map(function (x) { return { oi: x.oi != null ? x.oi : null, s: x.s, open: x.open, adv: x.adv, padOn: x.padOn, sketch: x.sketch, padDirty: x.padDirty, photos: x.photos || [] }; });
      F.v = kept.v || {}; F.sigData = kept.sig || null; F.restored = hm(new Date(kept.at)); A.dirty = true;
    } else if (kept) ldel(o.id);
    setOpen(o.id); b.innerHTML = ''; draw(); b.scrollTop = 0;
    if (F.restored) msg('הוחזרו השינויים שנשמרו בטאבלט (' + F.restored + ').');
  }
  // A photo taken from the form is also kept on the tablet, as the camera took it (Meir, 30/12/2026). A web page cannot write to the
  // gallery itself, so the photo is downloaded: Android files it in Downloads, which the gallery shows as its own album.
  function keepCopy(file, s) {
    try {
      var d = new Date(), t = d.getFullYear() + ('0' + (d.getMonth() + 1)).slice(-2) + ('0' + d.getDate()).slice(-2) + '-' + ('0' + d.getHours()).slice(-2) + ('0' + d.getMinutes()).slice(-2) + ('0' + d.getSeconds()).slice(-2);
      var who = [F && F.o && F.o.customer, s && s.room].filter(Boolean).join(' ').replace(/[^\p{L}\p{N} ._-]/gu, '').trim().slice(0, 40);
      var a = document.createElement('a'), u = URL.createObjectURL(file);
      a.href = u; a.download = 'MTI ' + (who ? who + ' ' : '') + t + '.jpg'; a.hidden = true; document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(u); a.remove(); }, 4000);
    } catch (e) {}
  }
  function onFormChange(ev) {
    if (ev.target.closest('[data-k="glass"],[data-k="finish"],[data-pv$=":hf"]')) { readFields(); draw(); return; } // weighing up: show the choices
    var st = ev.target.closest('[data-k="tpl"],[data-k="mir"]');
    if (st) { var sx = F.showers[+st.closest('.wf-sh').dataset.i]; if (!sx) return;
      // as drawn: the typing already read the new choice into s
      var was = sx.drawn || { tpl: sx.s.tpl, mir: sx.s.mir }; readFields(); sx.s.pv = keepPanels(was, sx.s); sx.adv = {}; draw(true); changed(); return; } // fresh: the screen still shows the old glasses
    var inp = ev.target.closest('[data-wfphoto]'); if (!inp) return;
    var i = +inp.dataset.wfphoto, x = F.showers[i], files = Array.prototype.slice.call(inp.files || [], 0, MAX_PHOTOS - x.photos.length);
    if (!files.length) { msg('אפשר עד ' + MAX_PHOTOS + ' תמונות למקלחון.'); return; }
    msg('מכין תמונות…');
    if (inp.hasAttribute('capture')) files.forEach(function (f) { keepCopy(f, x.s); }); // a photo taken here goes to the tablet's gallery too
    Promise.all(files.map(function (f) { return shrink(f, 1280, 0.7); })).then(function (ds) { readFields(); ds.forEach(function (d) { x.photos.push({ data: d, isNew: true }); }); draw(); msg(''); }, function () { msg('תמונה לא נטענה. נסו שוב.'); });
  }
  function onFormClick(ev) {
    var b = ev.target.closest('button'); if (!b || !F) return; var d = b.dataset;
    // closing loses nothing: the tablet keeps it, and while waiting for measuring it goes to the cloud too (Meir, 28/12/2026)
    if (d.wfclose) { var fo = F.o; clearTimeout(A.tLocal); Promise.resolve(saveLocal()).then(function () { if (fo.stage === 'wMeasure' && A.dirty) return save('auto'); }).then(close, close); return; }
    if (d.wftoggle) { var tx = F.showers[+d.wftoggle], sec2 = b.closest('.wf-sh'); readFields(); tx.open = !tx.open;
      sec2.classList.toggle('open', tx.open); sec2.querySelector('.wf-sh-body').hidden = !tx.open; b.setAttribute('aria-expanded', tx.open); b.innerHTML = headHtml(+d.wftoggle);
      if (tx.open) replan(sec2); return; }
    if (d.wfadd) { readFields(); F.showers.push({ s: {}, sketch: null, photos: [], open: true }); draw(); box().lastElementChild && setTimeout(function () { var secs = box().querySelectorAll('.wf-sh'); secs[secs.length - 1].scrollIntoView({ behavior: 'smooth' }); }, 50); return; }
    if (d.wfdel) { var i = +d.wfdel; SH.ctx().ask('להסיר את מקלחון ' + (i + 1) + '?', '', 'כן, להסיר', true).then(function (ok) { if (!ok) return; readFields(); F.showers.splice(i, 1); if (!F.showers.length) F.showers.push({ s: {}, sketch: null, photos: [] }); draw(true); changed(); }); return; }
    if (d.pvadv) { readFields(); var xs = F.showers[+b.closest('.wf-sh').dataset.i]; xs.adv = xs.adv || {}; var pv0 = (xs.s.pv || [])[+d.pvadv] || {};
      var pp0 = SH.panels(xs.s)[+d.pvadv] || {}, wl0 = pp0.le === 'wall' || pp0.re === 'wall'; // the wall's slope is out in the row: kept
      xs.adv[+d.pvadv] = !(xs.adv[+d.pvadv] || (!wl0 && pv0.sl) || pv0.cw || pv0.ch || pv0.cs || pv0.cn || pv0.ft || pv0.fb || pv0.hh); if (!xs.adv[+d.pvadv] && pv0) { if (!wl0) delete pv0.sl; delete pv0.cw; delete pv0.ch; delete pv0.cy; delete pv0.cs; delete pv0.cn; delete pv0.ft; delete pv0.fb; delete pv0.hh; } draw(); return; }
    if (d.wfpadon) { readFields(); F.showers[+d.wfpadon].padOn = true; draw(); return; }
    if (d.wfpadoff) { readFields(); var xo = F.showers[+d.wfpadoff];
      if (xo.pad && !xo.pad.empty() && (xo.pad.dirty || xo.padDirty)) { xo.sketch = { id: null, data: xo.pad.data() }; xo.padDirty = true; } // kept, saved with the form
      else if (xo.pad && xo.pad.empty()) { xo.sketch = null; xo.padDirty = false; }
      xo.padOn = false; draw(); changed(); return; }
    if (d.wftool) { var xt = F.showers[+d.i]; xt.tool = d.wftool; if (xt.pad) xt.pad.mode = d.wftool;
      b.parentNode.querySelectorAll('[data-wftool]').forEach(function (q) { q.classList.toggle('primary', q.dataset.wftool === d.wftool); }); return; }
    if (d.wfconv) { var xc = F.showers[+d.wfconv]; readFields();
      if (!xc.pad || xc.pad.empty()) { msg('קודם משרטטים, ואז לוחצים המרה.'); return; }
      if (!(SH.ai && SH.ai.url())) { // not connected yet: mark it for the office
        xc.s.conv = { status: 'pending', at: new Date().toISOString() }; draw(); changed(); A.dirty = true;
        if (F.o.stage === 'wMeasure') save('auto'); msg('השרטוט נשלח להמרה.'); return; }
      var fo = F, img = xc.pad.data(); xc.converting = true; xc.convErr = ''; draw(); msg('ממיר את השרטוט… (כמה שניות)');
      SH.ai.convert(img, xc.s).then(function (a) {
        if (F !== fo) return; xc.converting = false; xc.convErr = ''; readFields(); SH.ai.apply(xc.s, a); xc.open = true; draw(true); changed(); // fresh: the screen no longer matches
        msg((xc.s.conv.questions || []).length ? 'הומר. יש דברים לבדוק (בצהוב).' : 'הומר. בודקים את המבט על וההיטל.');
        var sec = box().querySelectorAll('.wf-sh')[+d.wfconv]; if (sec) { var cvb = sec.querySelector('.wf-conv'); if (cvb) cvb.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
      }, function (e) { if (F !== fo) return; xc.converting = false; xc.convErr = String(e && e.message || e); if (window.console) console.warn('shower conversion', e); draw(); msg('ההמרה לא הצליחה: ' + (e && e.message || e) + '. השרטוט נשמר; אפשר לנסות שוב או להקליד את המידות.'); });
      return; }
    if (d.wfundo) { F.showers[+d.wfundo].pad.undo(); return; }
    if (d.wfclear) { F.showers[+d.wfclear].pad.clear(); return; }
    if (d.wfsigclear) { F.sig && F.sig.clear(); return; }
    if (d.wfphdel) { readFields(); F.showers[+d.wfphdel].photos.splice(+d.k, 1); draw(); return; }
    if (d.wfsave) save(d.wfsave, b);
  }
  function close() { var b = $('wForm'); if (b) { b.hidden = true; b.innerHTML = ''; } clearTimeout(A.tLocal); clearTimeout(A.tCloud); A.tCloud = null; F = null; setOpen(null); }

  // mode: 'draft' (keep the order where it is), 'sign' (signed on the tablet: measuring done), 'link' (send the customer a link to sign)
  async function save(mode, btn) {
    var c = SH.ctx(), o = F.o, me = c.me(), by = me.name || me.email, now = new Date().toISOString(), auto = mode === 'auto'; readFields();
    if (auto) { if (A.busy) return; mode = 'draft'; } else if (A.busy) { msg('רגע, שומר…'); return; }
    var v = F.v, signed = !!(o.sign && o.sign.at), nc = v.wfClosed === 'no';
    // nothing is taken as given: every size of every shower must be typed before the measurement is finished (Meir, 14/12/2026)
    var miss = mode === 'draft' || nc ? [] : missing();
    if (miss.length) { F.check = true; draw();
      msg('חסר למלא: ' + miss.join(' · ')); var bad = box().querySelector('.wf :invalid'); if (bad) bad.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    var open = anyOpen();
    if (mode === 'sign' && !signed && !nc && !open && (!F.sig || F.sig.empty())) { msg('חסרה חתימה. מחתימים את הלקוח, או שולחים לו קישור לחתימה.'); return; }
    if (mode === 'sign' && !signed && !nc && !open && !v.wfSignName) { msg('חסר שם החותם.'); return; }
    if (mode === 'link' && !o.phone) { msg('אין טלפון ללקוח בהזמנה. אפשר להוסיף אותו במשרד, או להחתים בטאבלט.'); }
    if (!auto) box().querySelectorAll('[data-wfsave]').forEach(function (x) { x.disabled = true; });
    A.busy = true; A.dirty = false; var keepF = F;
    try {
      if (!auto) msg('שומר תמונות…');
      var col = media(o), showers = [], sketches = [];
      function put(ref, data) { var w = ref.set(data); if (!auto) return w.then(function () { return true; });
        if (navigator.onLine === false) return Promise.resolve(false);
        return Promise.race([w.then(function () { return true; }), new Promise(function (r) { setTimeout(function () { r(false); }, 15000); })]); }
      for (var i = 0; i < F.showers.length; i++) {
        var x = F.showers[i], s = Object.assign({}, withAuto(x.s)); delete s.sketch; delete s.photos; packChoice(s); s.fl = 1; if (mode !== 'draft') s.conv = null; // measured in full: nothing left to convert // widths are the floor; bottom cuts are added
        s.mir = !!s.mir; if (s.tpl) { s.bw = s.dx || ''; s.d = s.dy || ''; SH.syncSides(s); } else delete s.mir; // the red dot is the width and the depth
        // a picture counts as saved only once the cloud confirms it; the autosave waits at most 15 seconds for it, and without a
        // connection leaves it on the tablet for the next round
        if (x.pad && x.pad.dirty && !x.pad.empty()) { var sd = x.pad.data(), sref = col.doc();
          if (await put(sref, { type: 'sketch', data: sd, at: now, by: me.email })) { x.sketch = { id: sref.id, data: sd }; x.pad.dirty = false; x.padDirty = false; } }
        else if (!x.pad && x.sketch && !x.sketch.id && x.sketch.data) { var cref = col.doc(); // drawn, then the pad was closed
          if (await put(cref, { type: 'sketch', data: x.sketch.data, at: now, by: me.email })) { x.sketch = { id: cref.id, data: x.sketch.data }; x.padDirty = false; } else x.sketch = Object.assign({}, x.sketch); }
        else if (x.pad && x.pad.empty()) x.sketch = null;
        if (x.sketch) { s.sketch = x.sketch.id || (x.oi != null && (o.showers || [])[x.oi] ? o.showers[x.oi].sketch || null : null); sketches.push({ i: i, data: x.sketch.data }); } // not uploaded yet: the cloud keeps the last one
        s.photos = [];
        for (var k = 0; k < x.photos.length; k++) { var p = x.photos[k]; if (p.isNew) { var pref = col.doc(); if (!(await put(pref, { type: 'photo', data: p.data, at: now, by: me.email }))) continue; p.id = pref.id; p.isNew = false; } s.photos.push(p.id); }
        showers.push(s);
      }
      if (!auto) msg('שומר את הטופס…');
      var m = Object.assign({}, o.measure || {}, { date: v.wfDate || (o.measure || {}).date || today() });
      if (m.collect !== 'none' && v.wfPayWay) { var amt = parseInt(v.wfPaid, 10); m.paid = { way: v.wfPayWay, amount: v.wfPayWay === 'לא שילם' || isNaN(amt) ? '' : amt, at: now, byName: by }; }
      // the order as it was before Eli's first save stays in o.ordered; what changed in a way that matters goes into the change note
      var ordered = (o.ordered && o.ordered.showers) || (o.showers || []).map(function (s) { var x = Object.assign({}, s); delete x.sketch; delete x.photos; return x; });
      var ois = F.showers.map(function (x) { return x.oi; }), gone = [];
      ordered.forEach(function (a, k) { if (ois.indexOf(k) < 0 && a) gone.push('מקלחון ' + (k + 1) + (a.room ? ' (' + a.room + ')' : '') + ' ירד'); });
      var moved = gone.length || ois.some(function (k, i) { return k != null && k !== i; });
      if (moved) ordered = ois.map(function (k) { return k != null ? ordered[k] || null : null; });
      var df = SH.diffShowers(ordered, showers, o.thick || '8');
      if (gone.length) { df.material = true; df.lines = gone.concat(df.lines); }
      var chg = v.wfChg === 'yes' || df.material, note = [v.wfChg === 'yes' ? (v.wfChgNote || '') : '', df.material ? 'מול מה שהחנות מכרה: ' + df.lines.join('; ') : ''].filter(Boolean).join(' · ').slice(0, 800);
      var u = { showers: showers, thick: (showers[0] || {}).thick || o.thick || '8', measure: m, // the order's: the first shower's, for older screens
        result: { at: now, byName: by, changes: chg, changesNote: chg ? note : '', notClosed: nc, notClosedNote: nc ? (v.wfNcNote || '').slice(0, 500) : '',
          changesAck: o.result && o.result.changesAck && o.result.changesNote === note ? o.result.changesAck : null },
        form: { at: now, by: me.email, byName: by, draft: mode === 'draft', n: showers.length } };
      if (!o.ordered || moved) u.ordered = { showers: ordered, at: (o.ordered && o.ordered.at) || now };
      if (mode === 'sign' && !signed && !open && F.sig && !F.sig.empty()) {
        var gref = col.doc(); await gref.set({ type: 'sig', data: F.sig.data(), at: now, by: me.email });
        u.sign = { mode: 'tablet', signer: v.wfSigner || 'customer', name: (v.wfSignName || '').slice(0, 80), at: now, media: gref.id };
      }
      var token = null;
      if (mode === 'link') {
        token = (o.wlink && o.wlink.token) || newToken();
        u.wlink = { token: token, at: now, byName: by, signer: v.wfSigner || 'customer' };
        await c.db.collection('wapprovals').doc(token).set(approvalDoc(o, u, sketches, now));
      }
      // where the order goes: draft stays; not closed → office follow-up; signed → glass order; link → waiting for the customer's signature
      var to = null, note = '';
      if (mode === 'sign' && u.sign && o.stage === 'wApprove') { to = 'wGlass'; note = 'נחתם בטאבלט · ' + u.sign.name; }
      // a correction after the measurement (Meir, 28/12/2026): what changed goes on the card; before the glass is ordered the
      // customer's signature falls and he approves again by WhatsApp; after it, the order stays where it is
      if (mode === 'fix') {
        var lines = SH.measDiff(o.showers || [], showers);
        if (!lines.length) { A.busy = false; msg('לא שונה כלום.'); box().querySelectorAll('[data-wfsave]').forEach(function (x) { x.disabled = false; }); return; }
        u.measChg = { at: now, by: me.email, byName: by, lines: lines.slice(0, 40), seen: null };
        note = ('שונה אחרי המדידה: ' + lines.join('; ')).slice(0, 400);
        if (SH.editable(o)) { to = 'wApprove'; if (o.sign && o.sign.at) { u.signs = (o.signs || []).concat([o.sign]); u.sign = null; } u.wlink = null; }
        else u.history = (o.history || []).concat([c.event(o.stage, note)]);
      }
      if (mode !== 'draft' && o.stage === 'wMeasure') {
        if (nc) { to = 'wNotClosed'; note = 'נמדד, הלקוח לא סגר'; }
        else if (open) { to = 'wApprove'; note = 'נמדד; הלקוח עוד לא בחר הכול, המשרד סוגר איתו'; }
        else if (mode === 'sign' || signed) { to = 'wGlass'; note = 'נמדד ונחתם בטאבלט' + (u.sign ? ' · ' + u.sign.name : ''); }
        else { to = 'wApprove'; note = 'נמדד, נשלח ללקוח לחתימה'; }
      }
      // no connection: the write waits in the browser and goes out by itself when the line is back; the tablet copy is kept meanwhile
      var w = to ? c.move(o, to, note, u) : c.col.doc(o.id).update(u);
      if (auto) { await Promise.race([w, new Promise(function (r, j) { setTimeout(function () { j(new Error('slow')); }, 20000); })]);
        A.busy = false; if (F === keepF) { F.o = Object.assign({}, F.o, u); A.cloud = 'נשמר בענן ' + hm(); autoStat(); } return; }
      await w; A.busy = false;
      if (mode !== 'draft') ldel(o.id); // finished: the tablet copy is no longer needed
      msg('נשמר.');
      if (mode === 'link') { var ph = intl(o.phone), text = 'שלום' + (o.customer ? ' ' + o.customer : '') + ', כאן MTI. מצורף טופס המדידה של המקלחון. נא לעבור על הפרטים ולחתום בקישור:\n' + custLink(token);
        if (ph) window.open('https://wa.me/' + ph + '?text=' + encodeURIComponent(text), '_blank'); else prompt('העתיקו ושלחו ללקוח:', custLink(token)); }
      close();
    } catch (e) { A.busy = false; A.dirty = true;
      if (auto) { if (F === keepF) { A.cloud = 'אין חיבור: נשמר בטאבלט בלבד'; autoStat(); if (!A.tCloud) A.tCloud = setTimeout(function () { A.tCloud = null; saveCloud(); }, 30000); } return; }
      msg('השמירה לא הצליחה. בדקו שיש אינטרנט ונסו שוב. אם אין קליטה, השאירו את הטופס פתוח ונסו שוב כשיש.'); box().querySelectorAll('[data-wfsave]').forEach(function (x) { x.disabled = false; }); }
  }
  function intl(p) { var d = String(p || '').replace(/\D/g, ''); if (d.indexOf('972') === 0) return d; if (d.charAt(0) === '0') return '972' + d.slice(1); return d; }
  function custLink(token) { return location.origin + location.pathname.replace(/[^\/]*$/, '') + '?w=' + token; }
  // the customer's copy: what was measured, the sketches (the first ones that fit), the terms. The token in the link is the only key.
  function approvalDoc(o, u, sketches, now) {
    var room = 800000, pics = []; sketches.forEach(function (x) { if (x.data && x.data.length < room) { pics.push(x); room -= x.data.length; } });
    return { orderId: o.id, status: 'pending', customer: o.customer || '', store: o.store || '', address: [o.address, o.city].filter(Boolean).join(', '), thick: u.thick, date: u.measure.date,
      showers: u.showers.map(function (s) { var c = { nano: SH.nanoOf(s) }; ['room', 'thick', 'struct', 'tpl', 'sys', 'lt', 'lw', 'bt', 'bw', 'rt', 'rw', 'd', 'w', 'h', 'dx', 'dy', 'dd', 'glass', 'finish', 'notes'].forEach(function (k) { c[k] = s[k] || ''; }); c.mir = !!s.mir; if (Array.isArray(s.pv) && s.pv.length) c.pv = s.pv; return c; }),
      sketches: pics, terms: TERMS, declare: DECLARE, signer: u.wlink.signer, createdAt: now };
  }

  // ---------- the customer's page: index.html?w=<token> ----------
  async function customerPage(token, db) {
    ['loginView', 'noAccessView', 'appView', 'scanView'].forEach(function (v) { if ($(v)) $(v).hidden = true; });
    var view = $('custView'); view.hidden = false; document.title = 'MTI · אישור מדידת מקלחון';
    $('custTitle').textContent = 'MTI · אישור מדידת מקלחון';
    function msg2(s) { $('custMsg').hidden = false; $('custMsg').textContent = s; }
    if (!/^[a-f0-9]{32}$/.test(token)) { msg2('הקישור אינו תקף. אפשר לבקש מ-MTI קישור חדש.'); return; }
    var ref = db.collection('wapprovals').doc(token), d;
    try { var s = await ref.get(); d = s.exists ? s.data() : null; } catch (e) { msg2('לא הצלחנו לטעון את הטופס. בדקו את החיבור ונסו שוב.'); return; }
    if (!d) { msg2('הקישור אינו תקף. אפשר לבקש מ-MTI קישור חדש.'); return; }
    $('custSub').textContent = [d.customer, d.address, d.date ? 'נמדד ב-' + dmy(d.date) : ''].filter(Boolean).join(' · ');
    var sk = {}; (d.sketches || []).forEach(function (x) { sk[x.i] = x.data; });
    $('custSketch').innerHTML = '<div class="wrap">' + (d.showers || []).map(function (s, i) {
      return '<div class="wf-card"><h3>' + esc(s.room || 'מקלחון ' + (i + 1)) + '</h3><dl class="spec">' + [['מבנה', s.struct], ['מידות', SH.dimsText(s)], ['זכוכית', s.glass ? SH.canon(s.glass) + ((s.thick || d.thick) ? ' · ' + (s.thick || d.thick) + ' מ"מ' : '') : ''], ['פרזול', SH.canon(s.finish)], ['ציפוי ננו', SH.nanoName(s)], ['הערות למתקין', s.notes]].filter(function (r) { return r[1]; }).map(function (r) { return '<dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd>'; }).join('') + '</dl>' +
        (SH.planSvg(s) ? '<div class="wf-plan">' + SH.planSvg(s) + '</div>' + SH.PLAN_LEGEND + '<div class="wf-plan">' + SH.elevSvg(s) + '</div>' : '') + (sk[i] ? '<img class="wf-skimg" src="' + sk[i] + '" alt="שרטוט">' : '') + '</div>';
    }).join('') + '<div class="wf-card"><h3>תנאים</h3><ol class="wf-terms">' + (d.terms || []).map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ol><p class="wf-decl">' + esc(d.declare || '') + '</p></div></div>';
    var bx = $('custApprove'); bx.hidden = false;
    if (d.status !== 'pending') { bx.innerHTML = '<div class="stamp">הטופס אושר ונחתם' + (d.answeredName ? ' על ידי ' + esc(d.answeredName) : '') + '. תודה!</div>'; return; }
    bx.innerHTML = '<h2 style="margin:0">אישור וחתימה</h2><label class="f">שם החותם/ת<input id="cwName" autocomplete="name" value="' + esc(d.customer || '') + '"></label>' +
      '<div class="wf-lbl">חתימה (עם האצבע)</div><div class="wf-pad sig"><canvas width="900" height="300" id="cwSig"></canvas></div><div class="row"><button class="btn small" type="button" id="cwClear">ניקוי</button></div>' +
      '<button class="btn primary big" type="button" id="cwOk">קראתי, אני מאשר/ת וחותם/ת</button><div id="cwErr" style="color:var(--bad)"></div>';
    var pad = new Pad($('cwSig'));
    $('cwClear').onclick = function () { pad.clear(); };
    $('cwOk').onclick = async function () {
      var name = $('cwName').value.trim().slice(0, 80);
      if (!name) { $('cwErr').textContent = 'נא לכתוב שם.'; return; }
      if (pad.empty()) { $('cwErr').textContent = 'נא לחתום במסגרת.'; return; }
      $('cwOk').disabled = true;
      try { var c2 = document.createElement('canvas'); c2.width = 450; c2.height = 150; c2.getContext('2d').drawImage($('cwSig'), 0, 0, 450, 150);
        await ref.update({ status: 'approved', answeredName: name, answeredAt: new Date().toISOString(), signature: c2.toDataURL('image/jpeg', 0.7) });
        bx.innerHTML = '<div class="stamp">תודה! הטופס נחתם ונשלח ל-MTI.</div>'; }
      catch (e) { $('cwOk').disabled = false; $('cwErr').textContent = 'השליחה לא הצליחה. ייתכן שהטופס כבר נחתם. רעננו ונסו שוב.'; }
    };
  }

  // signed through the link: move the order on, once, from whichever office / measurer screen sees it first
  function watchSigned() {
    var c = SH.ctx(); if (!c) return; var r = c.me() && c.me().role; if (!(c.isOffice() || r === 'measurer')) return;
    c.listen(c.db.collection('wapprovals').where('status', '==', 'approved').onSnapshot(function (s) {
      s.docs.forEach(function (d) { var a = d.data(); if (a.done || !a.orderId) return; var ref = c.col.doc(a.orderId);
        c.db.runTransaction(async function (tx) {
          var os = await tx.get(ref); if (!os.exists) return; var o = os.data(); if (!o.wlink || o.wlink.token !== d.id) return;
          var at = a.answeredAt || new Date().toISOString(), u = { sign: { mode: 'link', signer: o.wlink.signer || 'customer', name: a.answeredName || '', at: at, token: d.id } };
          if (o.stage === 'wApprove') { var ev = { s: 'wGlass', at: at, byName: 'הלקוח', note: 'נחתם בקישור' + (a.answeredName ? ' על ידי ' + a.answeredName : '') }; u.stage = 'wGlass'; u.stageAt = at; u.hold = null; u.history = (o.history || []).concat([ev]); }
          tx.update(ref, u); tx.update(d.ref, { done: true });
        }).catch(function () {});
      });
    }, function () {}));
  }

  // ---------- the printed form (PDF from the print dialog) ----------
  async function printForm(o) {
    var c = SH.ctx(), by = {}, a = null;
    try { (await media(o).get()).docs.forEach(function (d) { by[d.id] = d.data().data; }); } catch (e) {}
    if (o.sign && o.sign.mode === 'link' && o.sign.token) { try { var s = await c.db.collection('wapprovals').doc(o.sign.token).get(); a = s.exists ? s.data() : null; } catch (e) {} }
    var m = o.measure || {}, sg = o.sign || {}, signer = (SIGNERS.find(function (x) { return x[0] === sg.signer; }) || [0, ''])[1];
    var facts = [['לקוח', o.customer], ['חנות', o.store], ['הזמנה', o.num], ['טלפון', o.phone], ['כתובת', [o.address, o.city].filter(Boolean).join(', ')], ['תאריך מדידה', dmy(m.date)], ['מודד', (o.form && o.form.byName) || o.measurer]].filter(function (f) { return f[1]; });
    var h = '<div class="p-head"><div><div class="p-brand">MTI</div><h1>טופס מדידה · מקלחונים</h1></div><div class="p-date">' + dmy(today()) + '</div></div>' +
      '<div class="p-facts">' + facts.map(function (f) { return '<div><span>' + esc(f[0]) + '</span><b>' + esc(f[1]) + '</b></div>'; }).join('') + '</div>';
    var ord = (o.ordered && o.ordered.showers) || [], dfp = SH.diffShowers(o.ordered ? ord : null, o.showers || [], o.thick);
    h += (o.showers || []).map(function (s, i) {
      // the measurement only (Meir, 14/12/2026): what the store sold is not on the production form; rows in the Designer's order
      function row(lbl, mv) { return mv ? '<tr><th>' + esc(lbl) + '</th><td>' + esc(mv) + '</td></tr>' : ''; }
      function side(x, k) { return [x[k + 't'], x[k + 'w']].filter(Boolean).join(' '); }
      var sizes = s.tpl ? row('רוחב חזית (מ"מ)', s.bw || '') + row('עומק (מ"מ)', s.d || '') + row('גובה (מ"מ)', s.h || '') + row('הנקודה האדומה', SH.dotText(s))
        : SH.hasSides(s) ? row('שמאל (מ"מ)', side(s, 'l')) + row('חזית (מ"מ)', side(s, 'b')) + row('ימין (מ"מ)', side(s, 'r')) + row('גובה (מ"מ)', s.h || '')
        : row('מידות', SH.dimsText(s));
      return '<div class="p-sh"><h2 class="p-sec">' + esc(s.room || 'מקלחון ' + (i + 1)) + ((dfp.rows[i] || {}).added ? ' · נוסף במדידה' : '') + '</h2><table class="p-kit"><tbody>' +
        row('דגם', s.struct || '') + row('צבע פרזול', SH.openTxt(s, 'finish') || SH.canon(s.finish)) + row('סוג זכוכית', SH.openTxt(s, 'glass') || SH.canon(s.glass)) +
        (SH.isSpecial(s) ? row('', 'כל המידות והפרטים בשרטוט הידני') : row('עובי זכוכית', (s.thick || o.thick || '8') + ' מ"מ') + row('ציפוי ננו', SH.nanoName(s) || 'ללא')) + sizes + row('מערכת הזזה', s.sys || '') + row('הערות למתקין', s.notes || '') + '</tbody></table>' +
        // the parts table: no side names (Meir, 21/12/2026), the hardware one item to a line in a wide column
        (SH.panels(s).length ? '<table class="p-kit p-parts"><colgroup><col style="width:6%"><col style="width:9%"><col style="width:9%"><col style="width:9%"><col style="width:11%"><col style="width:9%"><col style="width:14%"><col style="width:33%"></colgroup>' +
          '<thead><tr><th>חלק</th><th>סוג</th><th>רוחב</th><th>גובה</th><th>ידית / כיוון</th><th>שיפוע</th><th>חיתוך</th><th>פרזול</th></tr></thead><tbody>' + SH.panels(s).map(function (p) {
          return '<tr><th>' + p.letter + '</th><td>' + SH.PART[p.t] + '</td><td>' + (p.w || '') + '</td><td>' + (p.h || '') + '</td><td>' + esc(SH.handleText(p)) + '</td><td>' + (p.sl ? (p.sl > 0 ? '+' : '') + p.sl + ' ' + (p.sd === 'R' ? 'ימין' : 'שמאל') : '') + '</td><td>' + (p.cw || p.ch ? (p.cw || '?') + '×' + (p.ch || '?') + (p.cy ? ' מלמטה ' + p.cy : '') + ' ' + (p.cd === 'R' ? 'ימין' : 'שמאל') + esc(SH.cutSlopes(p)) : '') + '</td><td class="p-hw">' + SH.hwText(p).split(' · ').filter(Boolean).map(esc).join('<br>') + '</td></tr>'; }).join('') + '</tbody></table>' : '') +
        (SH.planSvg(s) ? '<div class="p-views"><div class="p-plan">' + SH.planSvg(s) + '</div><div class="p-plan">' + SH.elevSvg(s) + '</div></div>' : '') + (s.sketch && by[s.sketch] ? '<img class="p-skimg" src="' + by[s.sketch] + '" alt="">' : '') +
        ((s.photos || []).length ? '<div class="p-photos">' + s.photos.filter(function (id) { return by[id]; }).map(function (id) { return '<img src="' + by[id] + '" alt="">'; }).join('') + '</div>' : '') + '</div>';
    }).join('');
    h += '<div class="p-sh">' +
      '<h2 class="p-sec">תנאים</h2><ol class="p-terms">' + TERMS.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ol><p>' + esc(DECLARE) + '</p>' +
      '<div class="p-sign"><div>החותם: <b>' + esc(sg.name || (a && a.answeredName) || '') + '</b>' + (signer ? ' (' + esc(signer) + ')' : '') + '</div><div>' + (sg.at ? (sg.mode === 'link' ? 'נחתם בקישור · ' : 'נחתם בטאבלט · ') + esc(c.fmt(sg.at)) : 'לא נחתם') + '</div>' +
      ((sg.media && by[sg.media]) || (a && a.signature) ? '<img class="p-sig" src="' + ((sg.media && by[sg.media]) || a.signature) + '" alt="">' : '') + '</div>' +
      (m.collect !== 'none' && m.paid ? '<p>דמי מדידה: ' + esc(m.paid.way === 'לא שילם' ? 'לא שולם' : (m.paid.amount || '') + ' ₪ · ' + m.paid.way) + '</p>' : '') + '</div>';
    $('printArea').innerHTML = h;
    var t = document.title; document.title = 'מדידה ' + [o.customer || o.store, o.city].filter(Boolean).join(' - '); window.print(); document.title = t;
  }

  // the office sends the whole order to the customer for approval by WhatsApp, once every choice is made (Meir, 28/12/2026)
  async function sendLink(o, btn) {
    var c = SH.ctx(); if (!c) return;
    if (SH.openList(o).length) { c.ask('הלקוח עוד לא בחר הכול', '<ul>' + SH.openList(o).map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>', 'סגירה'); return; }
    if (btn) btn.disabled = true;
    try {
      var by = {}, sketches = [], now = new Date().toISOString(), me = c.me();
      try { (await media(o).get()).docs.forEach(function (d) { by[d.id] = d.data().data; }); } catch (e) {}
      (o.showers || []).forEach(function (s, i) { if (s.sketch && by[s.sketch]) sketches.push({ i: i, data: by[s.sketch] }); });
      var token = (o.wlink && o.wlink.token) || newToken(), u = { thick: o.thick || '8', measure: o.measure || {}, showers: o.showers || [], wlink: { token: token, at: now, byName: me.name || me.email, signer: 'customer' } };
      await c.db.collection('wapprovals').doc(token).set(approvalDoc(o, u, sketches, now));
      await c.col.doc(o.id).update({ wlink: u.wlink });
      var ph = intl(o.phone), text = 'שלום' + (o.customer ? ' ' + o.customer : '') + ', כאן MTI. מצורפת הזמנת המקלחון אחרי המדידה. נא לעבור על הפרטים ולאשר בקישור:\n' + custLink(token);
      if (ph) window.open('https://wa.me/' + ph + '?text=' + encodeURIComponent(text), '_blank'); else prompt('העתיקו ושלחו ללקוח:', custLink(token));
    } catch (e) { c.ask('השליחה לא הצליחה', '<p>נסו שוב.</p>', 'סגירה'); }
    if (btn) btn.disabled = false;
  }
  document.addEventListener('click', function (ev) {
    var sb = ev.target.closest('[data-wsend]'); if (sb && SH.ctx()) { var so = SH.ctx().find(sb.dataset.wsend); if (so) sendLink(so, sb); return; }
    var b = ev.target.closest('[data-wform],[data-wprint]'); if (!b || !SH.ctx()) return; var o = SH.ctx().find(b.dataset.wform || b.dataset.wprint); if (!o) return;
    if (b.dataset.wform) open(o); else printForm(o);
  });
  SH.TERMS = TERMS; SH.openForm = open; SH.printForm = printForm; SH.customerPage = customerPage; SH.watchSigned = watchSigned;
})();
