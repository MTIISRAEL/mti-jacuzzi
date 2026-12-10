// MTI shower enclosures (מקלחונים): the third tracker, next to the jacuzzi and the spa.
// Everything particular to showers lives here; app.js runs the board, the stages and the saving, and calls in.
// Kept in its own file so the jacuzzi and spa work can change app.js without touching showers, and the other way round.
(function () {
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function dmy(d) { if (!d) return ''; var p = String(d).slice(0, 10).split('-'); return p.length === 3 ? +p[2] + '/' + +p[1] : d; }
  function today() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function http(u) { u = String(u || '').trim(); return /^https?:\/\/\S+$/.test(u) ? u.slice(0, 500) : ''; }

  // ---------- the same words as MTI Glass Designer ----------
  // Shira and Revital plan the glass for production in MTI Glass Designer; the form speaks its language (Meir, 10/12/2026):
  // its lists (its Hebrew names, read 10/12/2026), sizes in mm, per side as in the Designer: left, front, right, and the height.
  // We only read the Designer's lists; nothing here writes to it.
  var GLASS = ['שקוף', 'אקסטרא קליר', 'אסיד', 'אסיד אקסטרא קליר', 'אנטיסאן שחור', 'פסים בהתזת חול', 'גרניט', 'פפיטה', 'גלינה', 'גלינה אקסטרה קליר', 'גלינה חומה', 'גלינה אפורה',
    // not in the Designer, kept at Meir's request (10/12/2026)
    'אנטי סאן אפור', 'אנטי סאן חום'];
  var FINISH = ['ניקל', 'ניקל מוברש', 'שחור', 'גרפיט', 'זהב מוברש', 'ברונזה אדומה', 'קפה', 'ניקל מט', 'לבן']; // the last two: not in the Designer, kept at Meir's request
  var THICK = [['8', '8 מ"מ'], ['10', '10 מ"מ'], ['6', '6 מ"מ']];
  var NANO = [['', 'ללא ציפוי ננו'], ['1', 'ננו חד צדדי'], ['2', 'ננו דו צדדי']];
  var SIDES = [['l', 'שמאל'], ['b', 'חזית'], ['r', 'ימין']], STYPES = ['קיר', 'זכוכית'];
  // names in Eli's old tool that mean the same as a Designer name (an old order keeps its value; it is compared by this)
  var ALIAS = { 'שקופה': 'שקוף', 'אקסטרה קליר': 'אקסטרא קליר', 'אסיד אקסטרה קליר': 'אסיד אקסטרא קליר', 'התזת חול': 'פסים בהתזת חול', 'פיפיטה': 'פפיטה', 'גלינה אפור': 'גלינה אפורה', 'גלינה חום': 'גלינה חומה', 'ניקל מבריק': 'ניקל' };
  function canon(v) { v = String(v || '').trim(); return ALIAS[v] || v; }
  function nanoOf(s) { var n = s && s.nano; return n === true ? '1' : n === '1' || n === '2' ? n : ''; }
  function nanoName(s) { var n = nanoOf(s); return n === '1' ? 'ננו חד צדדי' : n === '2' ? 'ננו דו צדדי' : ''; }
  // a select that keeps an old value that is no longer in the list, so editing an old order does not lose it
  function keepOpts(list, cur, empty) { cur = canon(cur); var l = list.slice(); if (cur && l.indexOf(cur) < 0) l.push(cur); return '<option value="">' + empty + '</option>' + l.map(function (v) { return '<option' + (v === cur ? ' selected' : '') + '>' + esc(v) + '</option>'; }).join(''); }
  function pairOpts(list, cur) { return list.map(function (x) { return '<option value="' + esc(x[0]) + '"' + (x[0] === cur ? ' selected' : '') + '>' + esc(x[1]) + '</option>'; }).join(''); }
  function hasSides(s) { return !!(s && (s.lw || s.bw || s.rw || s.lt || s.bt || s.rt)); }
  // the size fields of one shower; attr is data-f (the order form) or data-k (Eli's form)
  function sizeFields(s, attr) {
    s = s || {};
    return '<div class="shsides">' + SIDES.map(function (x) {
      return '<div class="shside"><span>' + x[1] + '</span><select ' + attr + '="' + x[0] + 't" aria-label="' + x[1] + ': קיר או זכוכית"><option value="">—</option>' +
        STYPES.map(function (t) { return '<option' + (s[x[0] + 't'] === t ? ' selected' : '') + '>' + t + '</option>'; }).join('') + '</select>' +
        '<input ' + attr + '="' + x[0] + 'w" dir="ltr" inputmode="numeric" autocomplete="off" placeholder="מ&quot;מ" aria-label="' + x[1] + ': אורך במ&quot;מ" value="' + esc(s[x[0] + 'w']) + '"></div>';
    }).join('') + '<div class="shside hgt"><span>גובה</span><input ' + attr + '="h" dir="ltr" inputmode="numeric" autocomplete="off" placeholder="מ&quot;מ" aria-label="גובה במ&quot;מ" value="' + esc(s.h) + '"></div>' +
      (s.w && !hasSides(s) ? '<input type="hidden" ' + attr + '="w" value="' + esc(s.w) + '"><div class="who shold">מההזמנה (ס"מ): ' + esc([s.w, s.h].filter(Boolean).join(' × ')) + '</div>' : '') + '</div>';
  }
  function nums(v) { return (String(v || '').match(/\d+(\.\d+)?/g) || []).map(Number); }
  function toMM(n) { return n > 0 && n <= 300 ? n * 10 : n; } // an old size written in cm (up to 300) is that × 10 in mm
  // "שמאל קיר 900 | חזית זכוכית 1200 | ימין קיר 900 | גובה 1900 מ"מ"; an old order without sides: "80/90 × 190 ס"מ"
  function dimsText(s) {
    if (!s) return '';
    if (hasSides(s)) {
      var p = SIDES.map(function (x) { var t = s[x[0] + 't'], w = s[x[0] + 'w']; return t || w ? x[1] + ' ' + [t, w].filter(Boolean).join(' ') : ''; }).filter(Boolean);
      if (s.h) p.push('גובה ' + s.h);
      return p.join(' | ') + (s.lw || s.bw || s.rw || s.h ? ' מ"מ' : '');
    }
    return s.w || s.h ? [s.w, s.h].filter(Boolean).join(' × ') + (hasSides(s) ? '' : ' ס"מ') : '';
  }
  // one shower as plain text, in the Designer's order of things
  function shText(s) { return [s.struct, dimsText(s), canon(s.glass), s.finish ? 'פרזול ' + canon(s.finish) : '', nanoName(s)].filter(Boolean).join(' · '); }

  // ---------- the top view (מבט על), drawn from what Eli chose, not drawn by hand (Meir, 10/12/2026) ----------
  // Like the Designer's plan: the back wall at the top, the front at the bottom, left and right as seen standing in front.
  // A glass side is split into panels, listed left to right as seen from outside facing that side:
  //   s.lp / s.bp / s.rp = [{ t: 'S' fixed | 'D' hinged door | 'L' sliding door | 'H' folding (harmonica), w: mm ('' = shares what is left,
  //   as in the Designer), hr: the door's handle on the right / the sliding door opens to the right / the harmonica folds to the right }]
  // The rain head / mixer (the Designer's red dot): s.hx mm from the left wall, s.hy mm from the back wall.
  var PART = { S: 'קבוע', D: 'דלת', L: 'דלת הזזה', H: 'הרמוניקה' };
  // what the right/left choice means for each kind of door
  var HAND = { D: ['ידית ימין', 'ידית שמאל'], L: ['נפתחת ימינה', 'נפתחת שמאלה'], H: ['נאספת לימין', 'נאספת לשמאל'] };
  function partsOf(s, k) { return Array.isArray(s && s[k + 'p']) ? s[k + 'p'] : []; }
  function partLens(parts, L) {
    var fixed = 0, auto = 0; parts.forEach(function (p) { var w = nums(p.w)[0]; if (w) fixed += w; else auto++; });
    var each = auto ? Math.max(0, (L - fixed) / auto) : 0;
    return parts.map(function (p) { return nums(p.w)[0] || each; });
  }
  function partsText(s, k) { return partsOf(s, k).map(function (p) { return PART[p.t] + (nums(p.w)[0] ? ' ' + nums(p.w)[0] : '') + (HAND[p.t] ? ' (' + HAND[p.t][p.hr ? 0 : 1] + ')' : ''); }).join(' + '); }
  function planSvg(s) {
    s = s || {};
    var lw = nums(s.lw)[0], bw = nums(s.bw)[0], rw = nums(s.rw)[0];
    if (!hasSides(s) && !s.hx && !s.hy) return '';
    var W = bw || 1000, D = Math.max(lw || 0, rw || 0) || 900, S = Math.max(W, D);
    var gl = S * 0.014, wl = S * 0.03, fs = S / 20, out = [], box = [0, 0, W, D];
    function grow(x, y) { box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y); }
    function line(x1, y1, x2, y2, cls, sw, dash) { grow(x1, y1); grow(x2, y2); out.push('<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" class="' + cls + '" stroke-width="' + sw + '"' + (dash ? ' stroke-dasharray="' + dash + '"' : '') + '/>'); }
    function text(x, y, t, cls) { grow(x - fs * 2, y - fs); grow(x + fs * 2, y + fs * 0.4); out.push('<text x="' + x + '" y="' + y + '" font-size="' + (cls === 'sm' ? fs * 0.8 : fs) + '" text-anchor="middle" class="' + (cls || '') + '">' + esc(t) + '</text>'); }
    function wall(x1, y1, x2, y2, nx, ny) {
      line(x1, y1, x2, y2, 'pw', wl);
      var n = 8, o = wl * 1.6; for (var i = 0; i <= n; i++) { var x = x1 + (x2 - x1) * i / n, y = y1 + (y2 - y1) * i / n; line(x + nx * wl / 2, y + ny * wl / 2, x + nx * o + (x2 - x1) / n * 0.5, y + ny * o + (y2 - y1) / n * 0.5, 'ph', S * 0.004); }
    }
    // a side: start = the outside viewer's left end, end = his right end, (nx, ny) points out of the shower
    var SD = { b: [0, D, W, D, 0, 1, bw], l: [0, 0, 0, D, -1, 0, lw], r: [W, D, W, 0, 1, 0, rw] };
    wall(0, 0, W, 0, 0, -1);
    SIDES.forEach(function (x) {
      var k = x[0], g = SD[k], t = s[k + 't'], x1 = g[0], y1 = g[1], x2 = g[2], y2 = g[3], nx = g[4], ny = g[5], len = Math.hypot(x2 - x1, y2 - y1);
      if (t === 'קיר') wall(x1, y1, x2, y2, nx, ny);
      else if (t === 'זכוכית') {
        var parts = partsOf(s, k); if (!parts.length) parts = [{ t: 'S' }];
        var real = g[6] || len, lens = partLens(parts, real), at = 0;
        parts.forEach(function (p, j) {
          var f0 = at / real, f1 = Math.min(1, (at + lens[j]) / real); at += lens[j];
          var ax = x1 + (x2 - x1) * f0, ay = y1 + (y2 - y1) * f0, bx = x1 + (x2 - x1) * f1, by = y1 + (y2 - y1) * f1;
          if (p.t === 'S' || !PART[p.t]) { line(ax, ay, bx, by, 'pg', gl); return; }
          var sl = Math.hypot(bx - ax, by - ay) || 1, ux = (bx - ax) / sl, uy = (by - ay) / sl;
          if (p.t === 'L') {
            // a sliding door: its glass runs outside the opening and past it; the arrow shows which way it opens
            var o1 = gl * 2.4, sx = p.hr ? -1 : 1, ov = sl * 0.15;
            line(ax, ay, bx, by, 'pg', gl * 0.35, S * 0.012 + ',' + S * 0.012);
            line(ax + nx * o1 - ux * ov * (sx < 0 ? 0 : 1), ay + ny * o1 - uy * ov * (sx < 0 ? 0 : 1), bx + nx * o1 + ux * ov * (sx < 0 ? 1 : 0), by + ny * o1 + uy * ov * (sx < 0 ? 1 : 0), 'pd', gl);
            var d = p.hr ? 1 : -1, mx = (ax + bx) / 2 + nx * o1 * 2.6, my = (ay + by) / 2 + ny * o1 * 2.6, al = sl * 0.22, tx = mx + ux * al * d, ty = my + uy * al * d, hs = S * 0.025;
            line(mx - ux * al * d, my - uy * al * d, tx, ty, 'pd', S * 0.006);
            grow(tx, ty); out.push('<path d="M' + tx + ' ' + ty + ' L' + (tx - ux * hs * d + nx * hs * 0.6) + ' ' + (ty - uy * hs * d + ny * hs * 0.6) + ' L' + (tx - ux * hs * d - nx * hs * 0.6) + ' ' + (ty - uy * hs * d - ny * hs * 0.6) + 'Z" class="pd"/>');
            return;
          }
          if (p.t === 'H') {
            // a harmonica: leaves folding outwards in a zigzag; the dot is where it folds to
            var n = 4, amp = Math.min(sl * 0.14, S * 0.08), pts = [];
            for (var q = 0; q <= n; q++) { var f = q / n, a2 = q % 2 ? amp : 0; pts.push((ax + (bx - ax) * f + nx * a2) + ',' + (ay + (by - ay) * f + ny * a2)); grow(ax + (bx - ax) * f + nx * amp, ay + (by - ay) * f + ny * amp); }
            line(ax, ay, bx, by, 'pg', gl * 0.35, S * 0.012 + ',' + S * 0.012);
            out.push('<polyline points="' + pts.join(' ') + '" class="pz" stroke-width="' + gl * 0.7 + '"/>');
            out.push('<circle cx="' + (p.hr ? bx : ax) + '" cy="' + (p.hr ? by : ay) + '" r="' + gl * 1.1 + '" class="pd"/>');
            return;
          }
          // a door: hinge at the left end when the handle is on the right; drawn open outwards, with its swing
          var hx = p.hr ? ax : bx, hy = p.hr ? ay : by, ex = p.hr ? bx : ax, ey = p.hr ? by : ay, r = Math.hypot(ex - hx, ey - hy), ox = hx + nx * r, oy = hy + ny * r;
          line(ax, ay, bx, by, 'pg', gl * 0.35, S * 0.012 + ',' + S * 0.012);
          line(hx, hy, ox, oy, 'pd', gl);
          grow(ox, oy); out.push('<path d="M' + ex + ' ' + ey + ' A' + r + ' ' + r + ' 0 0 ' + ((ex - hx) * ny - (ey - hy) * nx > 0 ? 1 : 0) + ' ' + ox + ' ' + oy + '" class="pa" stroke-width="' + S * 0.005 + '" stroke-dasharray="' + S * 0.015 + ',' + S * 0.01 + '"/>');
          out.push('<circle cx="' + hx + '" cy="' + hy + '" r="' + gl * 0.9 + '" class="pd"/>');
        });
      } else line(x1, y1, x2, y2, 'po', S * 0.004, S * 0.02 + ',' + S * 0.02);
      var lbl = x[1] + (g[6] ? ' ' + g[6] : ''), m = fs * 1.6 + (t === 'קיר' ? wl * 1.6 : 0);
      if (k === 'b') text(W / 2, Math.max(D + m + fs * 0.4, box[3] + fs * 1.6), lbl);
      else { var lx = k === 'l' ? Math.min(-m, box[0] - fs * 0.8) : Math.max(W + m, box[2] + fs * 0.8), ly = D / 2; out.push('<text x="' + lx + '" y="' + ly + '" font-size="' + fs + '" text-anchor="middle" transform="rotate(' + (k === 'l' ? -90 : 90) + ' ' + lx + ' ' + ly + ')">' + esc(lbl) + '</text>'); grow(lx - fs, ly - fs * 3); grow(lx + fs, ly + fs * 3); }
    });
    text(W / 2, -wl * 1.6 - fs * 0.5, 'קיר אחורי' + (s.h ? ' · גובה ' + s.h : ''), 'sm');
    var hx = nums(s.hx)[0], hy = nums(s.hy)[0];
    if (hx != null || hy != null) {
      var cx = hx != null ? hx : W / 2, cy = hy != null ? hy : fs * 2;
      if (hx != null) { line(0, cy, cx, cy, 'pr', S * 0.004, S * 0.012 + ',' + S * 0.01); text(cx / 2, cy - fs * 0.4, String(hx), 'sm red'); }
      if (hy != null) { line(cx, 0, cx, cy, 'pr', S * 0.004, S * 0.012 + ',' + S * 0.01); out.push('<text x="' + (cx + fs * 0.4) + '" y="' + (cy / 2 + fs * 0.3) + '" font-size="' + fs * 0.8 + '" class="red">' + esc(String(hy)) + '</text>'); }
      out.push('<circle cx="' + cx + '" cy="' + cy + '" r="' + S * 0.022 + '" class="pr"/>');
    }
    var pad = fs * 0.6, vb = [box[0] - pad, box[1] - pad, box[2] - box[0] + pad * 2, box[3] - box[1] + pad * 2].map(function (n) { return Math.round(n * 10) / 10; });
    return '<svg class="shplan" xmlns="http://www.w3.org/2000/svg" viewBox="' + vb.join(' ') + '" role="img" aria-label="מבט על של המקלחון">' + out.join('') + '</svg>';
  }
  var PLAN_LEGEND = '<div class="shlegend"><span class="lw">קיר</span><span class="lg">זכוכית קבועה</span><span class="ld">דלת: ציר (נפתחת החוצה) / הזזה (החץ: לאן נפתחת) / הרמוניקה (הנקודה: לאן נאספת)</span><span class="lr">ראש גשם / סוללה</span></div>';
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
      '<label>צבע פרזול<select data-f="finish">' + keepOpts(FINISH, s.finish, 'בחירה') + '</select></label>' +
      '<label>סוג זכוכית<select data-f="glass">' + keepOpts(GLASS, s.glass, 'בחירה') + '</select></label>' +
      '<label>ציפוי ננו<select data-f="nano">' + pairOpts(NANO, nanoOf(s)) + '</select></label>' +
      sizeFields(s, 'data-f') +
      '<button class="btn small danger" type="button" data-shdel="1">הסרה</button></div>';
  }
  function rowsHtml(list) {
    list = list && list.length ? list : [{}];
    return '<div class="shbox"><h3>המקלחונים בהזמנה</h3><div id="shRows">' + list.map(rowHtml).join('') + '</div>' +
      '<div class="row"><button class="btn small" type="button" data-shadd="1">+ עוד מקלחון</button><span class="who">מה שידוע עכשיו, במ"מ ולפי צדדים כמו ב-Designer. את המידות המדויקות אלי מוסיף במדידה.</span></div>' +
      '<datalist id="shStructs">' + STRUCT.map(function (v) { return '<option value="' + esc(v) + '">'; }).join('') + '</datalist></div>';
  }
  function readRows(box) {
    var out = [];
    (box ? box.querySelectorAll('.shrow') : []).forEach(function (r) {
      var s = {}; r.querySelectorAll('[data-f]').forEach(function (el) { var v = el.value.trim().slice(0, 80); if (v) s[el.dataset.f] = v; });
      if (Object.keys(s).length) out.push(s);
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
      h.fSel('nThick', 'עובי זכוכית', THICK, v('thick') || '8') +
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
  // 5 cm (50 mm) or more (2-3 cm makes no difference to the price, 5 cm costs extra: Meir, 10/12/2026). Smaller differences are only shown.
  // Sizes are compared in mm, side by side; an old order written in cm is turned into mm first.
  var SIZE_LIMIT = 50, DLBL = { struct: 'מבנה', w: 'רוחב', h: 'גובה', glass: 'סוג זכוכית', finish: 'צבע פרזול', nano: 'ננו',
    lt: 'צד שמאל', bt: 'חזית', rt: 'צד ימין', lw: 'אורך שמאל', bw: 'אורך חזית', rw: 'אורך ימין' };
  function widths(s) { return hasSides(s) ? SIDES.map(function (x) { return nums(s[x[0] + 'w'])[0]; }).filter(function (n) { return n != null; }).map(toMM) : nums(s.w).map(toMM); }
  function diffShowers(ordered, measured) {
    var out = { rows: [], material: false, lines: [] }; if (!ordered) return out;
    var n = Math.max(ordered.length, measured.length);
    for (var i = 0; i < n; i++) {
      var a = ordered[i], b = measured[i], row = { i: i, fields: {}, a: a };
      if (!a) { row.added = true; out.material = true; out.lines.push('מקלחון ' + (i + 1) + ' נוסף במדידה'); out.rows.push(row); continue; }
      if (!b) { row.removed = true; out.material = true; out.lines.push('מקלחון ' + (i + 1) + ' (' + (a.room || a.struct || '') + ') ירד'); out.rows.push(row); continue; }
      function flag(k, from, to, mat, by) {
        row.fields[k] = { from: from, to: to, material: mat, by: by };
        if (mat) { out.material = true; out.lines.push('מקלחון ' + (i + 1) + ' · ' + DLBL[k] + ': ' + (from || 'ריק') + ' ← ' + (to || 'ריק') + (by ? ' (' + by + ' מ"מ)' : '')); }
      }
      ['struct', 'glass', 'finish'].forEach(function (k) {
        var x = k === 'struct' ? String(a[k] || '').trim() : canon(a[k]), y = k === 'struct' ? String(b[k] || '').trim() : canon(b[k]);
        if (x && x !== y) flag(k, x, y, true); // nothing ordered for this field: whatever Eli writes is not a change
      });
      if (nanoOf(a) !== nanoOf(b)) flag('nano', nanoName(a) || 'ללא', nanoName(b) || 'ללא', true);
      if (hasSides(a) && hasSides(b)) {
        SIDES.forEach(function (x) {
          var t = x[0] + 't', w = x[0] + 'w';
          if (a[t] && a[t] !== b[t]) flag(t, a[t], b[t], true);
          var p = nums(a[w])[0], q = nums(b[w])[0];
          if (p != null && q != null && toMM(p) !== toMM(q)) { var d = Math.abs(toMM(p) - toMM(q)); flag(w, a[w], b[w], d >= SIZE_LIMIT, d); }
        });
      } else {
        // an old order (width as "80/90" in cm) against sides: compare the widths as a set
        var x = widths(a).sort(function (m, n) { return m - n; }), y = widths(b).sort(function (m, n) { return m - n; });
        if (x.length && y.length) {
          var big = x.length !== y.length, max = 0; for (var j = 0; j < Math.min(x.length, y.length); j++) max = Math.max(max, Math.abs(x[j] - y[j]));
          if (big || max) flag('w', x.join('/'), y.join('/'), big || max >= SIZE_LIMIT, big ? 0 : max);
        }
      }
      var ph = nums(a.h)[0], qh = nums(b.h)[0];
      if (ph != null && qh != null && toMM(ph) !== toMM(qh)) { var dh = Math.abs(toMM(ph) - toMM(qh)); flag('h', a.h, b.h, dh >= SIZE_LIMIT, dh); }
      out.rows.push(row);
    }
    return out;
  }
  // one shower's line on the card / print: measured values, with what was ordered next to whatever differs
  function shLine(s, row) {
    var f = (row && row.fields) || {};
    function val(k, v) { var d = f[k]; if (!d) return esc(v); return '<span class="wchg' + (d.material ? ' big' : '') + '">' + esc(v || 'ריק') + ' <s>' + esc(d.from) + '</s></span>'; }
    var dk = ['lt', 'bt', 'rt', 'lw', 'bw', 'rw', 'h', 'w'].filter(function (k) { return f[k]; }), dims = dimsText(s);
    if (dk.length) dims = '<span class="wchg' + (dk.some(function (k) { return f[k].material; }) ? ' big' : '') + '">' + esc(dims || 'ריק') + ' <s>' + esc(dimsText(row.a)) + '</s></span>';
    else dims = esc(dims);
    return [s.struct ? val('struct', s.struct) : '', dims, s.glass ? val('glass', canon(s.glass)) : '', s.finish ? 'פרזול ' + val('finish', canon(s.finish)) : '', nanoOf(s) || f.nano ? val('nano', nanoName(s) || 'ללא ננו') : ''].filter(Boolean).join(' · ');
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
      return '<li><b>' + esc(s.room || 'מקלחון ' + (i + 1)) + '</b>' + (df.rows[i] && df.rows[i].added ? ' <span class="wchg big">נוסף במדידה</span>' : '') + '<span>' + shLine(s, df.rows[i]) + '</span>' + (planSvg(s) ? '<details class="shpl"><summary>מבט על</summary>' + planSvg(s) + PLAN_LEGEND + '</details>' : '') + '</li>';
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
      if (sh.length) h += '<ol class="shlist">' + sh.map(function (s, i) { return '<li><b>' + esc(s.room || 'מקלחון ' + (i + 1)) + '</b><span>' + esc(shText(s)) + '</span></li>'; }).join('') + '</ol>';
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

  var SHX = window.MTI_SHOWER = { stages: STAGES, locs: LOCS, locc: LOCC, holds: HOLDS, GLASS: GLASS, FINISH: FINISH, THICK: THICK, NANO: NANO, canon: canon, nanoOf: nanoOf, nanoName: nanoName, keepOpts: keepOpts, pairOpts: pairOpts,
    sizeFields: sizeFields, hasSides: hasSides, dimsText: dimsText, shText: shText, planSvg: planSvg, partsOf: partsOf, partsText: partsText, PART: PART, HAND: HAND, SIDES: SIDES, PLAN_LEGEND: PLAN_LEGEND, waitWord: 'נמדדו ולא נסגרו',
    formHtml: formHtml, formValues: formValues, rowsClick: rowsClick, metaOf: metaOf, chips: chips, specHtml: specHtml, etaText: etaText, skips: skips,
    stepFields: stepFields, stepSave: stepSave, serviceFields: serviceFields,
    attach: attach, onStart: onStart, renderMine: renderMine, alertsHtml: alertsHtml,
    ctx: function () { return ctx; }, tasks: function () { return tasks; }, diffShowers: diffShowers, shLine: shLine };
})();
