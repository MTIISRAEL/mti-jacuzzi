// MTI shower enclosures (מקלחונים): the third tracker, next to the jacuzzi and the spa.
// Everything particular to showers lives here; app.js runs the board, the stages and the saving, and calls in.
// Kept in its own file so the jacuzzi and spa work can change app.js without touching showers, and the other way round.
(function () {
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function dmy(d) { if (!d) return ''; var p = String(d).slice(0, 10).split('-'); return p.length === 3 ? +p[2] + '/' + +p[1] : d; }
  function today() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function http(u) { u = String(u || '').trim(); return /^https?:\/\/\S+$/.test(u) ? u.slice(0, 500) : ''; }

  // the choices in Eli's measuring form (Apps Script "MTI – שמירת מדידות", checked 10/12/2026)
  var GLASS = ['שקופה', 'אקסטרה קליר', 'אסיד', 'אסיד אקסטרה קליר', 'התזת חול', 'גרניט', 'פיפיטה', 'אנטי סאן אפור', 'אנטי סאן חום', 'גלינה', 'גלינה אקסטרה קליר', 'גלינה אפור', 'גלינה חום'];
  var FINISH = ['ניקל מבריק', 'ניקל מט', 'ניקל מוברש', 'שחור', 'גרפיט', 'לבן', 'זהב מוברש', 'ברונזה אדומה', 'קפה'];
  // structures as the office writes them in the measuring calendar; free text is allowed too
  var STRUCT = ['חזית קבוע ודלת', 'חזית 2 קבועים ודלת', 'חזית קבוע ו-2 דלתות', 'חזית הזזה', 'חזית הזזה מסילה מוסתרת', 'פינתי קבוע ודלת', 'פינתי 2 קבועים 2 דלתות',
    'פינתי 2 דלתות הרמוניקה', 'פינתי קבוע ודלת מתקפלת', 'אמבטיון קבוע ודלת', 'אמבטיון 2 קבועים 2 דלתות', 'דופן קבועה', 'דלת הרמוניקה'];

  // The stages Meir approved on 10/12/2026. t = target in working days (a first guess; the contract promises 21 working days).
  // roles = who presses the button that closes the stage (an admin always may). 'measurer' is Eli.
  var STAGES = [
    { k: 'wSched',     n: 'תיאום מדידה',      loc: 'm', who: 'משרד',          roles: ['office'],                t: 3, done: 'המדידה נקבעה' },
    // only Eli closes this stage, from the measuring form on the tablet (Meir, 10/12/2026): the office has no button here
    { k: 'wMeasure',   n: 'ממתין למדידה',     loc: 'm', who: 'אלי (מודד)',     roles: [],                        t: 2, done: 'המדידה בוצעה',
      hint: 'ממתין לאלי. ההזמנה חוזרת למשרד רק כשאלי ממלא את טופס המדידה בטאבלט ושומר.' },
    // measured, but the customer did not close the deal: the office follows up. Skipped unless the measurer said so.
    { k: 'wNotClosed', n: 'נמדד ולא נסגר',    loc: 'm', who: 'משרד',          roles: ['office'],                t: 0, wait: true, done: 'הלקוח סגר, ממשיכים' },
    // measured, sent to the customer to sign by link (signed on the tablet goes straight on to the glass order)
    { k: 'wApprove',   n: 'ממתין לחתימת הלקוח', loc: 'm', who: 'הלקוח (קישור)', roles: ['office'],               t: 3, done: 'הלקוח אישר את המדידה' },
    { k: 'wGlass',     n: 'הזמנת זכוכית',     loc: 'p', who: 'משרד',          roles: ['office'],                t: 1, done: 'הזכוכית הוזמנה ממפעל החיסום' },
    { k: 'wHw',        n: 'פרזול מהמחסן',     loc: 'p', who: 'מחסן אשדוד',     roles: ['warehouse', 'office'],   t: 2, done: 'הפרזול מוכן' },
    { k: 'wGlassIn',   n: 'ממתין לזכוכית',    loc: 'p', who: 'משרד',          roles: ['office', 'warehouse'],   t: 7, done: 'הזכוכית התקבלה' },
    { k: 'wInstSched', n: 'תיאום הרכבה',      loc: 'i', who: 'משרד',          roles: ['office'],                t: 2, done: 'נקבע מועד הרכבה' },
    { k: 'wInstall',   n: 'ממתין להרכבה',     loc: 'i', who: 'מרכיב',          roles: ['office', 'measurer'],    t: 3, done: 'המקלחון הורכב' },
    // after the installation the order is done; a service call can still be opened on it
    { k: 'delivered',  n: 'הורכב',            loc: 'done', who: '',            roles: [],                        t: 0, done: '' }
  ];
  var LOCS = [
    { k: 'm', n: 'מדידה ואישור',   c: 'var(--ashdod)' },
    { k: 'p', n: 'זכוכית ופרזול',  c: 'var(--barkan)' },
    { k: 'i', n: 'הרכבה',          c: 'var(--back)' }
  ];
  var LOCC = { m: 'var(--ashdod)', p: 'var(--barkan)', i: 'var(--back)' };
  var HOLDS = ['השטח לא מוכן', 'ממתין ללקוח', 'חסר פרזול', 'זכוכית פגומה'];

  // ---------- the list of showers in one order ----------
  function opt(list, cur, empty) { return '<option value="">' + empty + '</option>' + list.map(function (v) { return '<option' + (v === cur ? ' selected' : '') + '>' + esc(v) + '</option>'; }).join(''); }
  function rowHtml(s) {
    s = s || {};
    return '<div class="shrow">' +
      '<label>חדר<input data-f="room" autocomplete="off" placeholder="למשל: הורים" value="' + esc(s.room) + '"></label>' +
      '<label class="sh-struct">מבנה<input data-f="struct" list="shStructs" autocomplete="off" placeholder="למשל: פינתי 2 קבועים 2 דלתות" value="' + esc(s.struct) + '"></label>' +
      '<label>רוחב (ס"מ)<input data-f="w" autocomplete="off" inputmode="decimal" placeholder="80/90" dir="ltr" value="' + esc(s.w) + '"></label>' +
      '<label>גובה (ס"מ)<input data-f="h" autocomplete="off" inputmode="numeric" placeholder="190" dir="ltr" value="' + esc(s.h) + '"></label>' +
      '<label>זכוכית<select data-f="glass">' + opt(GLASS, s.glass, 'בחירה') + '</select></label>' +
      '<label>פרזול<select data-f="finish">' + opt(FINISH, s.finish, 'בחירה') + '</select></label>' +
      '<label class="chk"><input type="checkbox" data-f="nano"' + (s.nano ? ' checked' : '') + '>ציפוי ננו</label>' +
      '<button class="btn small danger" type="button" data-shdel="1">הסרה</button></div>';
  }
  function rowsHtml(list) {
    list = list && list.length ? list : [{}];
    return '<div class="shbox"><h3>המקלחונים בהזמנה</h3><div id="shRows">' + list.map(rowHtml).join('') + '</div>' +
      '<div class="row"><button class="btn small" type="button" data-shadd="1">+ עוד מקלחון</button><span class="who">מה שידוע עכשיו. את המידות המדויקות אלי מוסיף אחרי המדידה.</span></div>' +
      '<datalist id="shStructs">' + STRUCT.map(function (v) { return '<option value="' + esc(v) + '">'; }).join('') + '</datalist></div>';
  }
  function readRows(box) {
    var out = [];
    (box ? box.querySelectorAll('.shrow') : []).forEach(function (r) {
      var s = {}; r.querySelectorAll('[data-f]').forEach(function (el) { s[el.dataset.f] = el.type === 'checkbox' ? el.checked : el.value.trim().slice(0, 80); });
      if (s.room || s.struct || s.w || s.h || s.glass || s.finish || s.nano) out.push(s);
    });
    return out.slice(0, 30);
  }
  // the form's click handler calls this for "+ עוד מקלחון" and "הסרה"; returns true when it handled the click
  function rowsClick(ev) {
    var add = ev.target.closest('[data-shadd]'), del = ev.target.closest('[data-shdel]'), box = document.getElementById('shRows');
    if (!box || (!add && !del)) return false;
    if (add && box.children.length < 30) { box.insertAdjacentHTML('beforeend', rowHtml({})); var f = box.lastElementChild.querySelector('input'); if (f) f.focus(); }
    if (del) { var r = del.closest('.shrow'); if (box.children.length > 1) r.remove(); else r.querySelectorAll('input, select').forEach(function (el) { if (el.type === 'checkbox') el.checked = false; else el.value = ''; }); }
    return true;
  }

  // ---------- the order form (new and edit) ----------
  // h: the form helpers of app.js (fInp, fSel); v(k): the order's current value; agentSel: the agent field, ready made
  var COLLECT = [['eli', 'אלי גובה מהלקוח'], ['none', 'בלי תשלום']];
  var PAYWAY = ['מזומן', 'אשראי', 'העברה / ביט', 'לא שילם'];
  function formHtml(o, v, h, agentSel) {
    var m = v('measure') || {}, g = v('glass') || {}, ins = v('inst') || {};
    var x = h.fInp('nNum', 'מס\' הזמנה / רכש', v('num')) +
      h.fInp('nStore', 'חנות (לא חובה)', v('store')) + h.fInp('nCust', 'לקוח', v('customer')) +
      h.fInp('nPhone', 'טלפון הלקוח', v('phone'), ' inputmode="tel" dir="ltr"') +
      h.fInp('nCity', 'עיר', v('city')) + h.fInp('nAddr', 'כתובת (רחוב, קומה, דירה)', v('address')) + agentSel +
      h.fSel('nThick', 'עובי זכוכית', [['8', '8 מ"מ'], ['10', '10 מ"מ']], v('thick') || '8') +
      '<div class="shbox"><h3>המדידה</h3><div class="grid">' +
      h.fInp('nMDate', 'תאריך', m.date, ' type="date"') + h.fInp('nMTime', 'שעה', m.time, ' type="time"') +
      h.fInp('nMeasurer', 'מודד', v('measurer') || 'אלי') +
      h.fInp('nFee', 'דמי מדידה (₪)', m.fee != null && m.fee !== '' ? String(m.fee) : '150', ' inputmode="numeric"') + h.fSel('nCollect', 'גבייה', COLLECT, m.collect || 'eli') +
      '<label class="wide" for="nMNotes">הערות לאלי (חניה, כניסה, מה לבדוק)<textarea id="nMNotes" rows="2">' + esc(m.notes || '') + '</textarea></label></div></div>' +
      rowsHtml(v('showers'));
    // details that are filled in along the way; in a new order they come later, from the stage buttons
    if (o) x += '<div class="shbox"><h3>בהמשך הדרך</h3><div class="grid">' +
      h.fInp('nPdf', 'קישור לטופס המדידה (PDF)', v('measurePdf'), ' type="url" dir="ltr"') +
      h.fInp('nGSup', 'מפעל החיסום', g.supplier) + h.fInp('nGRef', 'מס\' הזמנה אצל המפעל', g.ref) + h.fInp('nGEta', 'זכוכית צפויה', g.eta, ' type="date"') +
      h.fInp('nIDate', 'מועד הרכבה', ins.date, ' type="date"') + h.fInp('nIWho', 'מרכיב', ins.who) + '</div></div>';
    return x;
  }
  function formValues(val, o) {
    var fee = parseInt(val('nFee'), 10);
    var d = { kind: 'shower', city: val('nCity'), address: val('nAddr'), thick: val('nThick'), measurer: val('nMeasurer'),
      measure: Object.assign({}, (o && o.measure) || {}, { date: val('nMDate'), time: val('nMTime'), fee: isNaN(fee) ? '' : fee, collect: val('nCollect') || 'eli', notes: val('nMNotes').slice(0, 500) }),
      showers: readRows(document.getElementById('shRows')) };
    if (o) {
      d.measurePdf = http(val('nPdf'));
      d.glass = Object.assign({}, o.glass || {}, { supplier: val('nGSup'), ref: val('nGRef'), eta: val('nGEta') });
      d.inst = Object.assign({}, o.inst || {}, { date: val('nIDate'), who: val('nIWho') });
    }
    return d;
  }

  // ---------- ordered vs measured ----------
  // o.ordered: a copy of the showers as ordered, kept when Eli first saves the measuring form.
  // A change in structure, glass, finish, nano or the number of showers is a change from the order; so is a size off by
  // 5 cm or more (2-3 cm makes no difference to the price, 5 cm costs extra: Meir, 10/12/2026). Smaller differences are only shown.
  var SIZE_LIMIT = 5, DLBL = { struct: 'מבנה', w: 'רוחב', h: 'גובה', glass: 'זכוכית', finish: 'פרזול', nano: 'ננו' };
  function nums(v) { return (String(v || '').match(/\d+(\.\d+)?/g) || []).map(Number); }
  function diffShowers(ordered, measured) {
    var out = { rows: [], material: false, lines: [] }; if (!ordered) return out;
    var n = Math.max(ordered.length, measured.length);
    for (var i = 0; i < n; i++) {
      var a = ordered[i], b = measured[i], row = { i: i, fields: {} };
      if (!a) { row.added = true; out.material = true; out.lines.push('מקלחון ' + (i + 1) + ' נוסף במדידה'); out.rows.push(row); continue; }
      if (!b) { row.removed = true; out.material = true; out.lines.push('מקלחון ' + (i + 1) + ' (' + (a.room || a.struct || '') + ') ירד'); out.rows.push(row); continue; }
      ['struct', 'glass', 'finish', 'nano'].forEach(function (k) {
        var x = k === 'nano' ? !!a[k] : String(a[k] || '').trim(), y = k === 'nano' ? !!b[k] : String(b[k] || '').trim();
        if (k !== 'nano' && !x) return; // nothing was ordered for this field: whatever Eli writes is not a change
        if (x !== y) { row.fields[k] = { from: k === 'nano' ? (x ? 'כן' : 'לא') : x, to: k === 'nano' ? (y ? 'כן' : 'לא') : y, material: true }; out.material = true; out.lines.push('מקלחון ' + (i + 1) + ' · ' + DLBL[k] + ': ' + row.fields[k].from + ' ← ' + (row.fields[k].to || 'ריק')); }
      });
      ['w', 'h'].forEach(function (k) {
        var x = nums(a[k]), y = nums(b[k]); if (!x.length || !y.length) return;
        var big = x.length !== y.length, max = 0; for (var j = 0; j < Math.min(x.length, y.length); j++) max = Math.max(max, Math.abs(x[j] - y[j]));
        if (!big && max === 0) return;
        var mat = big || max >= SIZE_LIMIT; row.fields[k] = { from: a[k], to: b[k], material: mat, by: max };
        if (mat) { out.material = true; out.lines.push('מקלחון ' + (i + 1) + ' · ' + DLBL[k] + ': ' + a[k] + ' ← ' + b[k] + (big ? '' : ' (' + max + ' ס"מ)')); }
      });
      out.rows.push(row);
    }
    return out;
  }
  // one shower's line on the card / print: measured values, with what was ordered next to whatever differs
  function shLine(s, row) {
    var f = (row && row.fields) || {};
    function val(k, v) { var d = f[k]; if (!d) return esc(v); return '<span class="wchg' + (d.material ? ' big' : '') + '">' + esc(v || 'ריק') + ' <s>' + esc(d.from) + '</s></span>'; }
    var dims = s.w || s.h ? val('w', s.w) + ' × ' + val('h', s.h) + ' ס"מ' : '';
    return [s.struct ? val('struct', s.struct) : '', dims, s.glass ? val('glass', s.glass) : '', s.finish ? 'פרזול ' + val('finish', s.finish) : '', s.nano || f.nano ? val('nano', s.nano ? 'ננו' : 'בלי ננו') : ''].filter(Boolean).join(' · ');
  }

  // ---------- the card ----------
  function count(o) { var n = (o.showers || []).length; return !n ? '' : n === 1 ? 'מקלחון אחד' : n + ' מקלחונים'; }
  function metaOf(o) {
    var sh = o.showers || [], one = sh.length === 1 ? [sh[0].struct, sh[0].finish].filter(Boolean).join(' · ') : '';
    return [o.legacy ? 'מקלחון ישן (שירות)' : '', count(o), one, o.city, o.agent ? 'סוכן: ' + o.agent : ''].filter(Boolean);
  }
  function late(d) { return d && d < today(); }
  function when(m) { return m && m.date ? dmy(m.date) + (m.time ? ' ' + m.time : '') : ''; }
  function chips(o) {
    var h = '', s = o.stage, g = o.glass || {}, ins = o.inst || {}, m = o.measure || {}, r = o.result || {};
    if (o.cancelled) h += '<span class="chip ex">בוטל: הלקוח לא הזמין</span>';
    if (m.date && (s === 'wSched' || s === 'wMeasure')) h += '<span class="chip' + (s === 'wMeasure' && late(m.date) ? ' late' : '') + '">מדידה: ' + when(m) + '</span>';
    if (r.changes && !r.changesAck && s !== 'delivered') h += '<span class="chip hold">יש שינוי מההזמנה</span>';
    if (g.eta && (s === 'wHw' || s === 'wGlassIn')) h += '<span class="chip' + (late(g.eta) ? ' late' : '') + '">זכוכית צפויה: ' + dmy(g.eta) + '</span>';
    if (ins.date && (s === 'wInstSched' || s === 'wInstall')) h += '<span class="chip">הרכבה: ' + dmy(ins.date) + (ins.who ? ' · ' + esc(ins.who) : '') + '</span>';
    if (o.service && o.service.open) h += '<span class="chip hold">קריאת שירות' + (o.service.date ? ' · ' + when(o.service) : '') + '</span>';
    return h;
  }
  function feeTxt(m) {
    if (!m) return '';
    if (m.collect === 'none') return 'בלי תשלום';
    var base = m.fee !== '' && m.fee != null ? m.fee + ' ₪, אלי גובה' : '';
    var p = m.paid; if (!p) return base;
    return base + ' · ' + (p.way === 'לא שילם' ? 'לא שולם' : 'נגבה ' + (p.amount != null && p.amount !== '' ? p.amount + ' ₪ ' : '') + p.way);
  }
  function specHtml(o) {
    var g = o.glass || {}, ins = o.inst || {}, m = o.measure || {}, r = o.result || {};
    var rows = [['לקוח', o.customer], ['חנות', o.store], ['טלפון', o.phone], ['כתובת', [o.address, o.city].filter(Boolean).join(', ')],
      ['מדידה', [when(m), o.measurer].filter(Boolean).join(' · ')], ['דמי מדידה', feeTxt(m)], ['הערות לאלי', m.notes],
      ['עובי זכוכית', o.thick ? o.thick + ' מ"מ' : ''],
      ['זכוכית', [g.supplier, g.ref ? 'הזמנה ' + g.ref : '', g.eta ? 'צפויה ' + dmy(g.eta) : '', g.inAt ? 'התקבלה ' + dmy(g.inAt) : ''].filter(Boolean).join(' · ')],
      ['הרכבה', [ins.date ? dmy(ins.date) : '', ins.who].filter(Boolean).join(' · ')]];
    var h = '<dl class="spec">' + rows.filter(function (x) { return x[1]; }).map(function (x) { return '<dt>' + esc(x[0]) + '</dt><dd>' + esc(x[1]) + '</dd>'; }).join('') + '</dl>';
    if (r.notClosed) h += '<div class="alert"><strong>נמדד ולא נסגר</strong>' + (r.notClosedNote ? '<div>' + esc(r.notClosedNote) + '</div>' : '') + '</div>';
    if (r.changes) h += '<div class="alert' + (r.changesAck ? ' ap-ok' : '') + '"><strong>שינוי מההזמנה (לפי אלי)</strong><div>' + esc(r.changesNote || '') + '</div>' +
      (r.changesAck ? '<div class="who">המשרד עדכן את החנות · ' + esc(r.changesAck.byName || '') + '</div>'
        : (ctx && ctx.isOffice() ? '<div class="row"><button class="btn small primary" type="button" data-wack="' + esc(o.id) + '">עדכנתי את החנות</button></div>' : '')) + '</div>';
    if (http(o.measurePdf)) h += '<a class="btn small" target="_blank" rel="noopener" href="' + esc(http(o.measurePdf)) + '">טופס המדידה הישן (PDF)</a>';
    if (o.form) h += '<div class="row"><button class="btn small" type="button" data-wprint="' + esc(o.id) + '">טופס המדידה (הדפסה / PDF)</button>' +
      (ctx && ctx.isOffice() && o.stage !== 'delivered' && o.stage !== 'wMeasure' ? '<button class="btn small" type="button" data-wform="' + esc(o.id) + '">פתיחת טופס המדידה</button>' : '') + '</div>';
    if (o.sign && o.sign.at) h += '<div class="who">נחתם ' + (o.sign.mode === 'link' ? 'בקישור' : 'בטאבלט') + ' · ' + esc(o.sign.name || '') + ' · ' + (ctx ? ctx.fmt(o.sign.at) : '') + '</div>';
    else if (o.wlink && o.wlink.token && ctx && ctx.isOffice()) { var wl = location.origin + location.pathname.replace(/[^\/]*$/, '') + '?w=' + o.wlink.token, ph = String(o.phone || '').replace(/\D/g, '').replace(/^0/, '972');
      h += '<div class="sendbox"><strong>נשלח ללקוח לחתימה · ' + (ctx ? ctx.fmt(o.wlink.at) : '') + '</strong><div class="row">' + (ph ? '<a class="btn small primary" target="_blank" rel="noopener" href="https://wa.me/' + ph + '?text=' + encodeURIComponent('שלום, כאן MTI. תזכורת: נא לחתום על טופס המדידה של המקלחון בקישור:\n' + wl) + '">שליחה שוב ב-WhatsApp</a>' : '') +
        '<input readonly dir="ltr" value="' + esc(wl) + '" onfocus="this.select()" aria-label="הקישור ללקוח"></div></div>'; }
    var sh = o.showers || [], df = diffShowers(o.ordered && o.ordered.showers, sh);
    if (sh.length) h += (o.ordered ? '<div class="who">מה שנמדד. ליד כל שינוי מופיע מה שהוזמן (מחוק); בצבע חזק: שינוי שמשפיע על המחיר.</div>' : '') + '<ol class="shlist">' + sh.map(function (s, i) {
      return '<li><b>' + esc(s.room || 'מקלחון ' + (i + 1)) + '</b>' + (df.rows[i] && df.rows[i].added ? ' <span class="wchg big">נוסף במדידה</span>' : '') + '<span>' + shLine(s, df.rows[i]) + '</span></li>';
    }).join('') + '</ol>' + df.rows.filter(function (r) { return r.removed; }).map(function (r) { return '<div class="wchg big">מקלחון ' + (r.i + 1) + ' שהוזמן ירד במדידה</div>'; }).join('');
    else if (!o.legacy) h += '<div class="who">עוד לא נרשמו מקלחונים בהזמנה.</div>';
    if (o.stage === 'wNotClosed' && ctx && ctx.isOffice()) h += '<button class="btn danger" type="button" data-wcancel="' + esc(o.id) + '">הלקוח ויתר, סוגרים את ההזמנה</button>';
    return h;
  }
  // the line under the card: when it is expected, or how it ended
  function etaText(o, f, eta) {
    if (o.stage === 'delivered') return (o.cancelled ? 'בוטל ב-' : o.legacy ? 'מקלחון ישן, נפתח לשירות ב-' : 'הורכב ב-') + ctx.fmt(o.stageAt);
    if (f.hold) return 'הרכבה צפויה: לא ידוע עד שהעיכוב יוסר';
    if (f.wait) return 'נמדד ולא נסגר · ממתין כבר ' + f.days;
    return 'בשלב הזה ' + f.days + ' · הרכבה צפויה ' + eta;
  }
  // the not-closed stage is only for orders the measurer marked so
  function skips(s, o) { return s.k === 'wNotClosed' && !(o.result && o.result.notClosed); }

  // ---------- what a stage button asks for, and saves ----------
  // all: every order on the board, for the suppliers and installers already used (offered as suggestions)
  function used(all, f) { var seen = {}; all.forEach(function (o) { var v = o[f[0]] && o[f[0]][f[1]]; if (v) seen[v] = 1; }); return Object.keys(seen).sort(); }
  function dlist(id, list) { return '<datalist id="' + id + '">' + list.map(function (v) { return '<option value="' + esc(v) + '">'; }).join('') + '</datalist>'; }
  function lbl(text, input) { return '<label class="f">' + text + input + '</label>'; }
  function sel(id, list, cur) { return '<select id="' + id + '">' + list.map(function (x) { var v = Array.isArray(x) ? x[0] : x, n = Array.isArray(x) ? x[1] : x; return '<option value="' + esc(v) + '"' + (v === cur ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join('') + '</select>'; }
  function stepFields(k, o, all) {
    var g = o.glass || {}, ins = o.inst || {}, m = o.measure || {};
    if (k === 'wSched') return lbl('תאריך המדידה', '<input type="date" id="xMDate" value="' + esc(m.date || '') + '">') +
      lbl('שעה', '<input type="time" id="xMTime" value="' + esc(m.time || '') + '">') +
      lbl('דמי מדידה (₪)', '<input inputmode="numeric" id="xFee" value="' + esc(m.fee != null && m.fee !== '' ? m.fee : 150) + '">') +
      lbl('גבייה', sel('xCollect', COLLECT, m.collect || 'eli')) +
      lbl('הערות לאלי (חניה, כניסה, מה לבדוק)', '<textarea id="xMNotes" rows="2">' + esc(m.notes || '') + '</textarea>');
    if (k === 'wMeasure') return (m.collect !== 'none' ? lbl('דמי מדידה' + (m.fee ? ' (' + esc(m.fee) + ' ₪)' : '') + ': איך שולם?', sel('xPayWay', PAYWAY, 'מזומן')) +
        lbl('סכום שנגבה (₪)', '<input inputmode="numeric" id="xPaid" value="' + esc(m.fee || '') + '">') : '') +
      lbl('יש שינוי לעומת ההזמנה?', sel('xChg', [['no', 'לא, הכול כמו בהזמנה'], ['yes', 'כן, יש שינוי']], 'no')) +
      lbl('אם יש שינוי: מה השתנה?', '<textarea id="xChgNote" rows="2"></textarea>') +
      lbl('הלקוח סגר את ההזמנה?', sel('xClosed', [['yes', 'כן, סגר'], ['no', 'לא נסגר']], 'yes')) +
      lbl('אם לא נסגר: למה?', '<textarea id="xNcNote" rows="2"></textarea>') +
      lbl('קישור לטופס המדידה, PDF בדרייב (לא חובה)', '<input type="url" dir="ltr" id="xPdf" value="' + esc(o.measurePdf || '') + '">');
    if (k === 'wGlass') return lbl('מפעל החיסום', '<input id="xSup" list="xSups" autocomplete="off" value="' + esc(g.supplier || '') + '">') + dlist('xSups', used(all, ['glass', 'supplier'])) +
      lbl('מס\' הזמנה אצל המפעל (לא חובה)', '<input id="xRef" autocomplete="off" value="' + esc(g.ref || '') + '">') +
      lbl('מתי הזכוכית צפויה', '<input type="date" id="xEta" value="' + esc(g.eta || '') + '">');
    if (k === 'wInstSched') return lbl('מועד ההרכבה', '<input type="date" id="xIDate" value="' + esc(ins.date || '') + '">') +
      lbl('מרכיב', '<input id="xIWho" list="xInst" autocomplete="off" value="' + esc(ins.who || '') + '">') + dlist('xInst', used(all, ['inst', 'who']));
    return '';
  }
  // what to save with the stage change. _to sends the order somewhere other than the next stage (app.js takes it out).
  function stepSave(k, v, o) {
    v = v || {}; var me = ctx ? ctx.me() : {}, by = me ? me.name || me.email : '';
    if (k === 'wSched') { var fee = parseInt(v.xFee, 10); return { measure: Object.assign({}, o.measure || {}, { date: v.xMDate || '', time: v.xMTime || '', fee: isNaN(fee) ? '' : fee, collect: v.xCollect || 'eli', notes: (v.xMNotes || '').trim().slice(0, 500) }) }; }
    if (k === 'wMeasure') {
      var nc = v.xClosed === 'no', chg = v.xChg === 'yes', m = Object.assign({}, o.measure || {}), out = {};
      if (m.collect !== 'none' && v.xPayWay) { var amt = parseInt(v.xPaid, 10); m.paid = { way: v.xPayWay, amount: v.xPayWay === 'לא שילם' || isNaN(amt) ? '' : amt, at: new Date().toISOString(), byName: by }; }
      out.measure = m;
      out.result = { at: new Date().toISOString(), byName: by, changes: chg, changesNote: chg ? (v.xChgNote || '').trim().slice(0, 500) : '', notClosed: nc, notClosedNote: nc ? (v.xNcNote || '').trim().slice(0, 500) : '' };
      if (http(v.xPdf)) out.measurePdf = http(v.xPdf);
      if (nc) out._to = 'wNotClosed';
      return out;
    }
    if (k === 'wGlass') return { glass: Object.assign({}, o.glass || {}, { supplier: (v.xSup || '').trim().slice(0, 60), ref: (v.xRef || '').trim().slice(0, 40), eta: v.xEta || '', orderedAt: today() }) };
    if (k === 'wGlassIn') return { glass: Object.assign({}, o.glass || {}, { inAt: today() }) };
    if (k === 'wInstSched') return { inst: Object.assign({}, o.inst || {}, { date: v.xIDate || '', who: (v.xIWho || '').trim().slice(0, 60) }) };
    return null;
  }

  // ---------- connection to app.js ----------
  // ctx: what app.js lends: me(), st, col, db, write, ask, event, move, fmt, render, find, orderLine, isOffice, isAdmin, listen(unsubscribe)
  var ctx = null, tasks = [], view = { mine: false };
  function attach(c) {
    ctx = c;
    document.addEventListener('click', onClick);
  }
  var tasksCol = function () { return ctx.db.collection('wtasks'); };
  function role() { var m = ctx && ctx.me(); return m ? m.role : ''; }
  function onStart() {
    tasks = []; if (SHX.watchSigned) SHX.watchSigned();
    if (role() === 'measurer' || ctx.isOffice()) ctx.listen(tasksCol().where('done', '==', false).onSnapshot(function (s) { tasks = s.docs.map(function (d) { var x = d.data(); x.id = d.id; return x; }); ctx.render(); }, function () {}));
  }
  // Eli sees only his own screen; a manager can open it too, to see what Eli sees
  function mine() { return role() === 'measurer' || (view.mine && ctx.isAdmin() && ctx.st.kind === 'shower'); }

  // ---------- Eli's screen: his measurements, service calls and pickups, by day ----------
  function waze(o) { var a = [o.address, o.city].filter(Boolean).join(' '); return a ? 'https://waze.com/ul?q=' + encodeURIComponent(a) + '&navigate=yes' : ''; }
  function tel(p) { var d = String(p || '').replace(/[^\d+]/g, ''); return d ? 'tel:' + d : ''; }
  function dayName(d) { if (!d) return 'בלי תאריך'; if (d === today()) return 'היום'; var t = new Date(); t.setDate(t.getDate() + 1); var tm = t.getFullYear() + '-' + ('0' + (t.getMonth() + 1)).slice(-2) + '-' + ('0' + t.getDate()).slice(-2);
    if (d === tm) return 'מחר'; var w = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'][new Date(d + 'T12:00').getDay()]; return (d < today() ? 'באיחור · ' : '') + 'יום ' + w + ' ' + dmy(d); }
  function jobs() {
    var out = [];
    ctx.st.orders.forEach(function (o) {
      if (o.stage === 'wMeasure') out.push({ type: 'measure', date: (o.measure || {}).date || '', time: (o.measure || {}).time || '', o: o });
      if (o.service && o.service.open) out.push({ type: 'service', date: o.service.date || '', time: o.service.time || '', o: o });
    });
    tasks.forEach(function (x) { out.push({ type: 'pickup', date: x.date || '', time: x.time || '', t: x }); });
    return out.sort(function (a, b) { return (a.date || '9999').localeCompare(b.date || '9999') || (a.time || '99').localeCompare(b.time || '99'); });
  }
  function jobHtml(j) {
    var busy = '', h = '';
    if (j.type === 'pickup') {
      var x = j.t;
      return '<div class="wjob pickup"><div class="wj-top"><span class="wj-type">איסוף</span><span class="wj-time">' + esc(j.time || '') + '</span></div>' +
        '<div class="wj-title">' + esc(x.from || 'איסוף') + '</div>' + (x.items ? '<div class="wj-notes">' + esc(x.items).replace(/\n/g, '<br>') + '</div>' : '') +
        '<div class="row"><button class="btn primary" type="button" data-wtaskdone="' + esc(x.id) + '">נאסף</button></div></div>';
    }
    var o = j.o, m = o.measure || {}, id = esc(o.id), w = waze(o), ph = tel(o.phone), title = [o.store, o.customer].filter(Boolean).join(' - ') || 'ללא שם';
    h += '<div class="wjob ' + j.type + (o.hold && o.hold.reason ? ' held' : '') + '"><div class="wj-top"><span class="wj-type">' + (j.type === 'measure' ? 'מדידה' : 'שירות') + '</span><span class="wj-time">' + esc(j.time || '') + '</span>' +
      (o.num ? '<span class="who">הזמנה ' + esc(o.num) + '</span>' : '') + '</div>' +
      '<div class="wj-title">' + esc(title) + '</div>' +
      '<div class="wj-addr">' + esc([o.address, o.city].filter(Boolean).join(', ') || 'אין כתובת') + '</div>' +
      '<div class="row">' + (w ? '<a class="btn" target="_blank" rel="noopener" href="' + esc(w) + '">ניווט ב-Waze</a>' : '') + (ph ? '<a class="btn" href="' + esc(ph) + '">חיוג ' + esc(o.phone) + '</a>' : '') + '</div>';
    if (j.type === 'measure') {
      if (m.collect !== 'none' && m.fee) h += '<div class="wj-fee">לגבות דמי מדידה: <b>' + esc(m.fee) + ' ₪</b></div>';
      else if (m.collect === 'none') h += '<div class="who">בלי דמי מדידה</div>';
      if (m.notes) h += '<div class="wj-notes">' + esc(m.notes) + '</div>';
      var sh = o.showers || [];
      if (sh.length) h += '<ol class="shlist">' + sh.map(function (s, i) { return '<li><b>' + esc(s.room || 'מקלחון ' + (i + 1)) + '</b><span>' + [s.struct, [s.w, s.h].filter(Boolean).join(' × '), s.glass, s.finish ? 'פרזול ' + s.finish : '', s.nano ? 'ננו' : ''].filter(Boolean).map(esc).join(' · ') + '</span></li>'; }).join('') + '</ol>';
      if (o.notes) h += '<div class="wj-notes">' + esc(o.notes) + '</div>';
      if (o.hold && o.hold.reason) h += '<div class="chip hold">דווח: ' + esc(o.hold.reason) + '</div>';
      h += '<div class="row"><button class="btn primary big" type="button" data-wform="' + id + '">' + (o.form ? 'המשך טופס המדידה (נשמרה טיוטה)' : 'פתיחת טופס מדידה') + '</button></div>' +
        '<div class="row"><button class="btn" type="button" data-wproblem="' + id + '">יש בעיה (לא הגעתי, השטח לא מוכן…)</button></div>';
    } else {
      h += '<div class="wj-notes"><b>מה לתקן:</b> ' + esc(o.service.note || '') + '</div>' +
        '<div class="row"><button class="btn primary big" type="button" data-svcdone="' + id + '">השירות בוצע</button></div>';
    }
    return h + '</div>';
  }
  function mineHtml() {
    var list = jobs(), groups = [], cur = null;
    list.forEach(function (j) { var k = j.date || ''; if (!cur || cur.k !== k) { cur = { k: k, items: [] }; groups.push(cur); } cur.items.push(j); });
    var head = view.mine && role() !== 'measurer' ? '<div class="banner">כך אלי רואה את המסך שלו. <button class="btn small" type="button" data-wview="board">חזרה ללוח</button></div>' : '';
    if (!groups.length) return head + '<div class="state">אין כרגע מדידות, שירות או איסופים שמחכים לך.</div>';
    return head + groups.map(function (g) { return '<h2 class="wday' + (g.k && g.k < today() ? ' late' : g.k === today() ? ' today' : '') + '">' + esc(dayName(g.k)) + ' (' + g.items.length + ')</h2>' + g.items.map(jobHtml).join(''); }).join('');
  }
  // app.js calls this from render(): returns true when it drew Eli's screen (and the board must not be drawn)
  var BOARD = ['tiles', 'alerts', 'tabs', 'side', 'foot', 'newBtn', 'scanBtn', 'loadListBtn', 'shipBtn', 'form'];
  function renderMine() {
    var on = mine(), $ = function (i) { return document.getElementById(i); };
    var flt = document.querySelector('.filters'); if (flt) flt.hidden = on;
    extras(on);
    if (!on) { ['tiles', 'tabs', 'foot'].forEach(function (i) { if ($(i)) $(i).hidden = false; }); return false; }
    BOARD.forEach(function (i) { if ($(i)) $(i).hidden = true; });
    document.body.classList.add('wmine');
    $('list').innerHTML = mineHtml();
    return true;
  }
  // header buttons in the shower tab (office): a service call for an old shower, a pickup, and Eli's screen for a manager
  function extras(mineOn) {
    document.body.classList.toggle('wmine', !!mineOn);
    var row = document.querySelector('.head .row'); if (!row) return;
    var box = document.getElementById('wBtns');
    if (!box) { box = document.createElement('span'); box.id = 'wBtns'; box.className = 'row'; row.insertBefore(box, row.firstChild.nextSibling); }
    var show = !mineOn && ctx.st.kind === 'shower' && ctx.isOffice();
    box.hidden = !show;
    if (show && !box.innerHTML) box.innerHTML = '<button class="btn small" type="button" data-wnewsvc="1">+ שירות למקלחון ישן</button><button class="btn small" type="button" data-wnewtask="1">+ איסוף</button>' +
      '<button class="btn small" type="button" data-wview="mine" data-adminonly="1">המסך של אלי</button>';
    var a = box.querySelector('[data-adminonly]'); if (a) a.hidden = !ctx.isAdmin();
  }
  // open pickups, and measurements with a change the store has not heard about yet, on top of the office's shower board
  function alertsHtml() {
    if (!ctx || !ctx.isOffice()) return '';
    if (SHX.calPoke) SHX.calPoke();
    if (ctx.st.kind !== 'shower') return '';
    var h = SHX.calBar ? SHX.calBar() : '', chg = ctx.st.orders.filter(function (o) { return o.result && o.result.changes && !o.result.changesAck && o.stage !== 'delivered'; });
    if (chg.length) h += '<div class="alert"><strong>מדידות עם שינוי מההזמנה: לעדכן את החנות (' + chg.length + ')</strong><ul>' + chg.map(function (o) {
      return '<li><button type="button" class="alink" data-open="' + esc(o.id) + '">' + esc([o.store, o.customer].filter(Boolean).join(' - ')) + '</button> <span class="who">' + esc(o.result.changesNote || '') + '</span></li>'; }).join('') + '</ul></div>';
    if (tasks.length) h += '<div class="alert truck"><strong>איסופים פתוחים (' + tasks.length + ')</strong><ul>' + tasks.map(function (x) {
      return '<li><span>' + esc(x.from || '') + (x.date ? ' · ' + esc(dayName(x.date)) : '') + '</span> <span class="who">' + esc((x.items || '').replace(/\n/g, ', ')) + '</span> <button class="btn small" type="button" data-wtaskdel="' + esc(x.id) + '">ביטול</button></li>'; }).join('') + '</ul></div>';
    return h;
  }
  function serviceFields(sv) { sv = sv || {}; return lbl('מה צריך לתקן?', '<textarea id="svcNote" rows="3">' + esc(sv.note || '') + '</textarea>') +
    lbl('תאריך לאלי (לא חובה)', '<input type="date" id="svcDate" value="' + esc(sv.date || '') + '">') + lbl('שעה', '<input type="time" id="svcTime" value="' + esc(sv.time || '') + '">'); }

  function onClick(ev) {
    var b = ev.target.closest('[data-wview],[data-wnewsvc],[data-wnewtask],[data-wtaskdone],[data-wtaskdel],[data-wproblem],[data-wack],[data-wcancel]');
    if (!b || !ctx || b.disabled) return; var d = b.dataset, o, me = ctx.me(), by = me.name || me.email, now = new Date().toISOString();
    if (d.wview) { view.mine = d.wview === 'mine'; ctx.render(); window.scrollTo({ top: 0 }); return; }
    if (d.wnewsvc) {
      ctx.ask('שירות למקלחון ישן', '<p class="who">למקלחון שהותקן לפני המערכת. נפתח כרטיס עם קריאת שירות.</p>' +
        lbl('חנות (לא חובה)', '<input id="nsStore">') + lbl('לקוח', '<input id="nsCust">') + lbl('טלפון', '<input id="nsPhone" inputmode="tel" dir="ltr">') +
        lbl('עיר', '<input id="nsCity">') + lbl('כתובת', '<input id="nsAddr">') + serviceFields(), 'פתיחת קריאה').then(function (ok) {
        var v = ctx.askVals(); if (!ok) return;
        var note = (v.svcNote || '').trim().slice(0, 300); if (!note || !(v.nsCust || v.nsStore)) { alertMsg('צריך לקוח ותיאור התקלה.'); return; }
        var ev0 = ctx.event('delivered', 'נפתח לשירות (מקלחון ישן): ' + note);
        ctx.col.add({ kind: 'shower', legacy: true, store: (v.nsStore || '').trim(), customer: (v.nsCust || '').trim(), phone: (v.nsPhone || '').trim(), city: (v.nsCity || '').trim(), address: (v.nsAddr || '').trim(),
          showers: [], stage: 'delivered', stageAt: ev0.at, createdAt: ev0.at, hold: null, history: [ev0],
          service: { open: true, note: note, date: v.svcDate || '', time: v.svcTime || '', at: ev0.at, by: me.email, byName: by } }).catch(function () { alertMsg('הקריאה לא נשמרה. נסו שוב.'); });
      });
      return;
    }
    if (d.wnewtask) {
      ctx.ask('איסוף לאלי', lbl('מאיפה', '<input id="ntFrom" value="גל מערכות">') + lbl('תאריך', '<input type="date" id="ntDate" value="' + today() + '">') + lbl('שעה (לא חובה)', '<input type="time" id="ntTime">') +
        lbl('מה לאסוף', '<textarea id="ntItems" rows="4" placeholder="מגנט פינתי קפה&#10;2 בלון קפה"></textarea>'), 'שמירה').then(function (ok) {
        var v = ctx.askVals(); if (!ok) return;
        tasksCol().add({ type: 'pickup', from: (v.ntFrom || '').trim().slice(0, 80), date: v.ntDate || '', time: v.ntTime || '', items: (v.ntItems || '').trim().slice(0, 1000), done: false, at: now, by: me.email, byName: by }).catch(function () { alertMsg('האיסוף לא נשמר. נסו שוב.'); });
      });
      return;
    }
    if (d.wtaskdone) { b.disabled = true; tasksCol().doc(d.wtaskdone).update({ done: true, doneAt: now, doneBy: me.email, doneName: by }).catch(function () { b.disabled = false; alertMsg('לא נשמר. נסו שוב.'); }); return; }
    if (d.wtaskdel) { ctx.ask('לבטל את האיסוף?', '', 'כן, לבטל', true).then(function (ok) { if (ok) tasksCol().doc(d.wtaskdel).update({ done: true, cancelled: true, doneAt: now, doneName: by }); }); return; }
    if (d.wproblem && (o = ctx.find(d.wproblem))) {
      ctx.ask('מה הבעיה?', ctx.orderLine(o) + lbl('הבעיה', sel('pbWhy', ['לא הגעתי, צריך לקבוע מחדש', 'הלקוח לא היה בבית', 'השטח לא מוכן', 'אחר'], 'לא הגעתי, צריך לקבוע מחדש')) + lbl('פירוט (לא חובה)', '<textarea id="pbNote" rows="2"></textarea>'), 'שליחה למשרד').then(function (ok) {
        var v = ctx.askVals(); if (!ok) return; var r = (v.pbWhy || '') + (v.pbNote ? ': ' + v.pbNote.trim() : '');
        ctx.write(o.id, function () { return ctx.col.doc(o.id).update({ hold: { reason: r.slice(0, 80), at: now, by: me.email } }); });
      });
      return;
    }
    if (d.wack && (o = ctx.find(d.wack))) { ctx.write(o.id, function () { return ctx.col.doc(o.id).update({ result: Object.assign({}, o.result, { changesAck: { at: now, byName: by } }) }); }); return; }
    if (d.wcancel && (o = ctx.find(d.wcancel))) {
      ctx.ask('הלקוח ויתר?', ctx.orderLine(o) + '<p>ההזמנה תיסגר ותעבור לרשימת "הורכבו" עם הסימון "בוטל".</p>', 'כן, לסגור', true).then(function (ok) {
        if (ok) ctx.write(o.id, function () { return ctx.move(o, 'delivered', 'הלקוח לא הזמין, ההזמנה בוטלה', { cancelled: true }); }); });
    }
  }
  function alertMsg(s) { var b = document.getElementById('banner'); if (b) { b.hidden = false; b.textContent = s; } }

  var SHX = window.MTI_SHOWER = { stages: STAGES, locs: LOCS, locc: LOCC, holds: HOLDS, GLASS: GLASS, FINISH: FINISH, waitWord: 'נמדדו ולא נסגרו',
    formHtml: formHtml, formValues: formValues, rowsClick: rowsClick, metaOf: metaOf, chips: chips, specHtml: specHtml, etaText: etaText, skips: skips,
    stepFields: stepFields, stepSave: stepSave, serviceFields: serviceFields,
    attach: attach, onStart: onStart, renderMine: renderMine, alertsHtml: alertsHtml,
    ctx: function () { return ctx; }, tasks: function () { return tasks; }, diffShowers: diffShowers, shLine: shLine };
})();
