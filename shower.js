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
    { k: 'wMeasure',   n: 'מדידה וחוזה',      loc: 'm', who: 'אלי (מודד)',     roles: ['office', 'measurer'],    t: 2, done: 'נמדד והחוזה נחתם' },
    { k: 'wApprove',   n: 'אישור לקוח',       loc: 'm', who: 'משרד',          roles: ['office'],                t: 3, done: 'הלקוח אישר את המדידה' },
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
  function formHtml(o, v, h, agentSel) {
    var m = v('measure') || {}, g = v('glass') || {}, ins = v('inst') || {};
    var x = h.fInp('nNum', 'מס\' הזמנה / רכש', v('num')) +
      h.fInp('nStore', 'חנות (לא חובה)', v('store')) + h.fInp('nCust', 'לקוח', v('customer')) +
      h.fInp('nPhone', 'טלפון הלקוח', v('phone'), ' inputmode="tel" dir="ltr"') +
      h.fInp('nCity', 'עיר', v('city')) + h.fInp('nAddr', 'כתובת (רחוב, קומה, דירה)', v('address')) + agentSel +
      h.fSel('nThick', 'עובי זכוכית', [['8', '8 מ"מ'], ['10', '10 מ"מ']], v('thick') || '8') +
      h.fInp('nMeasurer', 'מודד', v('measurer') || 'אלי') +
      h.fInp('nMDate', 'מועד המדידה', m.date, ' type="date"') + rowsHtml(v('showers'));
    // details that are filled in along the way; in a new order they come later, from the stage buttons
    if (o) x += '<div class="shbox"><h3>בהמשך הדרך</h3><div class="grid">' +
      h.fInp('nPdf', 'קישור לטופס המדידה (PDF)', v('measurePdf'), ' type="url" dir="ltr"') +
      h.fInp('nGSup', 'מפעל החיסום', g.supplier) + h.fInp('nGRef', 'מס\' הזמנה אצל המפעל', g.ref) + h.fInp('nGEta', 'זכוכית צפויה', g.eta, ' type="date"') +
      h.fInp('nIDate', 'מועד הרכבה', ins.date, ' type="date"') + h.fInp('nIWho', 'מרכיב', ins.who) + '</div></div>';
    return x;
  }
  function formValues(val, o) {
    var d = { kind: 'shower', city: val('nCity'), address: val('nAddr'), thick: val('nThick'), measurer: val('nMeasurer'),
      measure: Object.assign({}, (o && o.measure) || {}, { date: val('nMDate') }), showers: readRows(document.getElementById('shRows')) };
    if (o) {
      d.measurePdf = http(val('nPdf'));
      d.glass = Object.assign({}, o.glass || {}, { supplier: val('nGSup'), ref: val('nGRef'), eta: val('nGEta') });
      d.inst = Object.assign({}, o.inst || {}, { date: val('nIDate'), who: val('nIWho') });
    }
    delete d.model;
    return d;
  }

  // ---------- the card ----------
  function count(o) { var n = (o.showers || []).length; return !n ? '' : n === 1 ? 'מקלחון אחד' : n + ' מקלחונים'; }
  function metaOf(o) {
    var sh = o.showers || [], one = sh.length === 1 ? [sh[0].struct, sh[0].finish].filter(Boolean).join(' · ') : '';
    return [count(o), one, o.city, o.agent ? 'סוכן: ' + o.agent : ''].filter(Boolean);
  }
  function late(d) { return d && d < today(); }
  function chips(o) {
    var h = '', s = o.stage, g = o.glass || {}, ins = o.inst || {}, m = o.measure || {};
    if (m.date && (s === 'wSched' || s === 'wMeasure')) h += '<span class="chip">מדידה: ' + dmy(m.date) + '</span>';
    if (g.eta && (s === 'wHw' || s === 'wGlassIn')) h += '<span class="chip' + (late(g.eta) ? ' late' : '') + '">זכוכית צפויה: ' + dmy(g.eta) + '</span>';
    if (ins.date && (s === 'wInstSched' || s === 'wInstall')) h += '<span class="chip">הרכבה: ' + dmy(ins.date) + (ins.who ? ' · ' + esc(ins.who) : '') + '</span>';
    if (o.service && o.service.open) h += '<span class="chip hold">קריאת שירות פתוחה</span>';
    return h;
  }
  function specHtml(o) {
    var g = o.glass || {}, ins = o.inst || {}, m = o.measure || {};
    var rows = [['לקוח', o.customer], ['חנות', o.store], ['טלפון', o.phone], ['כתובת', [o.address, o.city].filter(Boolean).join(', ')],
      ['מודד', [o.measurer, m.date ? 'מדידה ב-' + dmy(m.date) : ''].filter(Boolean).join(' · ')], ['עובי זכוכית', o.thick ? o.thick + ' מ"מ' : ''],
      ['זכוכית', [g.supplier, g.ref ? 'הזמנה ' + g.ref : '', g.eta ? 'צפויה ' + dmy(g.eta) : '', g.inAt ? 'התקבלה ' + dmy(g.inAt) : ''].filter(Boolean).join(' · ')],
      ['הרכבה', [ins.date ? dmy(ins.date) : '', ins.who].filter(Boolean).join(' · ')]];
    var h = '<dl class="spec">' + rows.filter(function (r) { return r[1]; }).map(function (r) { return '<dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd>'; }).join('') + '</dl>';
    if (http(o.measurePdf)) h += '<a class="btn small" target="_blank" rel="noopener" href="' + esc(http(o.measurePdf)) + '">טופס המדידה (PDF)</a>';
    var sh = o.showers || [];
    if (sh.length) h += '<ol class="shlist">' + sh.map(function (s, i) {
      var dims = s.w || s.h ? [s.w, s.h].filter(Boolean).join(' × ') + ' ס"מ' : '';
      return '<li><b>' + esc(s.room || 'מקלחון ' + (i + 1)) + '</b><span>' + [s.struct, dims, s.glass, s.finish ? 'פרזול ' + s.finish : '', s.nano ? 'ציפוי ננו' : ''].filter(Boolean).map(esc).join(' · ') + '</span></li>';
    }).join('') + '</ol>';
    else h += '<div class="who">עוד לא נרשמו מקלחונים בהזמנה.</div>';
    return h;
  }

  // ---------- what a stage button asks for, and saves ----------
  // all: every order on the board, for the suppliers and installers already used (offered as suggestions)
  function used(all, f) { var seen = {}; all.forEach(function (o) { var v = o[f[0]] && o[f[0]][f[1]]; if (v) seen[v] = 1; }); return Object.keys(seen).sort(); }
  function dlist(id, list) { return '<datalist id="' + id + '">' + list.map(function (v) { return '<option value="' + esc(v) + '">'; }).join('') + '</datalist>'; }
  function lbl(text, input) { return '<label class="f">' + text + input + '</label>'; }
  function stepFields(k, o, all) {
    var g = o.glass || {}, ins = o.inst || {}, m = o.measure || {};
    if (k === 'wSched') return lbl('מועד המדידה (לא חובה)', '<input type="date" id="xMDate" value="' + esc(m.date || '') + '">');
    if (k === 'wMeasure') return lbl('קישור לטופס המדידה, PDF בדרייב (לא חובה)', '<input type="url" dir="ltr" id="xPdf" value="' + esc(o.measurePdf || '') + '">') +
      '<div class="who">אם המידות או סוג הזכוכית השתנו במדידה, מעדכנים אותם ב"עריכת פרטי ההזמנה".</div>';
    if (k === 'wGlass') return lbl('מפעל החיסום', '<input id="xSup" list="xSups" autocomplete="off" value="' + esc(g.supplier || '') + '">') + dlist('xSups', used(all, ['glass', 'supplier'])) +
      lbl('מס\' הזמנה אצל המפעל (לא חובה)', '<input id="xRef" autocomplete="off" value="' + esc(g.ref || '') + '">') +
      lbl('מתי הזכוכית צפויה', '<input type="date" id="xEta" value="' + esc(g.eta || '') + '">');
    if (k === 'wInstSched') return lbl('מועד ההרכבה', '<input type="date" id="xIDate" value="' + esc(ins.date || '') + '">') +
      lbl('מרכיב', '<input id="xIWho" list="xInst" autocomplete="off" value="' + esc(ins.who || '') + '">') + dlist('xInst', used(all, ['inst', 'who']));
    return '';
  }
  function stepSave(k, v, o) {
    v = v || {};
    if (k === 'wSched' && v.xMDate) return { measure: Object.assign({}, o.measure || {}, { date: v.xMDate }) };
    if (k === 'wMeasure' && http(v.xPdf)) return { measurePdf: http(v.xPdf) };
    if (k === 'wGlass') return { glass: Object.assign({}, o.glass || {}, { supplier: (v.xSup || '').trim().slice(0, 60), ref: (v.xRef || '').trim().slice(0, 40), eta: v.xEta || '', orderedAt: today() }) };
    if (k === 'wGlassIn') return { glass: Object.assign({}, o.glass || {}, { inAt: today() }) };
    if (k === 'wInstSched') return { inst: Object.assign({}, o.inst || {}, { date: v.xIDate || '', who: (v.xIWho || '').trim().slice(0, 60) }) };
    return null;
  }

  window.MTI_SHOWER = { stages: STAGES, locs: LOCS, locc: LOCC, holds: HOLDS, GLASS: GLASS, FINISH: FINISH,
    formHtml: formHtml, formValues: formValues, rowsClick: rowsClick, metaOf: metaOf, chips: chips, specHtml: specHtml,
    stepFields: stepFields, stepSave: stepSave };
})();
