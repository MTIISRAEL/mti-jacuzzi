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
  // ---------- the structure: a closed list, in MTI Glass Designer's model (Meir, 10/12/2026) ----------
  // The Designer (read 10/12/2026, see claude/showers/glass-designer.md):
  // - the back wall is always a wall; left / front / right are each a wall or glass;
  // - ONE depth (left = right, the Designer forces it) and ONE height; a door is the height − 15;
  // - a glass side is split into panels, fixed or door (handle right / left), read left to right as seen from outside facing
  //   that side, and lettered A, B, C… over the left side, then the front, then the right side;
  // - the red dot is the inner point the glass is planned from, so the measurer and the installer speak the same language:
  //   X from the left wall ('R', the Designer's "Right") or from the right wall ('L'), Y from the back wall.
  // Eli picks a structure from this list (no free building: a structure that cannot exist cannot be measured), turns it the
  // other way round if needed (s.mir), and fills sizes. Sliding is ours: the Designer has none yet (Meir wants it there too).
  // Each template is written with its glass side / entrance on the LEFT; "mirror" gives the same on the right.
  // A side without panels is a wall. hr: the handle on the right; hm: a harmonica pair; t 'L': a sliding door (hr: opens right).
  // The structures are MTI's catalog models (Meir, 13/12/2026): the same numbers as the stores' calculator and the digital
  // catalog (mti-glass-configurator, shared/catalog-data.js). Each model's panels in the Designer's terms, read from its picture
  // (מקלחונים/2D). Written with the glass side / entrance on the LEFT; "הפוך" gives the same on the right.
  var S_ = { t: 'S' }, Dr = { t: 'D', hr: true }, Dl = { t: 'D', hr: false }, Hr = { t: 'D', hr: true, hm: 1 }, Hl = { t: 'D', hr: false, hm: 1 },
    Lr = { t: 'L', hr: true }, Ll = { t: 'L', hr: false };
  var TPL = [
    { k: '718', g: 'מקלחון חזיתי', n: 'דלת', b: [Dr] },
    { k: '719', g: 'מקלחון חזיתי', n: 'קבוע WALK-IN', b: [S_], fr: 'r' },
    { k: '720', g: 'מקלחון חזיתי', n: 'קבוע', b: [S_], fr: 'r' },
    { k: '721', g: 'מקלחון חזיתי', n: 'קבוע ודלת', b: [S_, Dl] },
    { k: '722', g: 'מקלחון חזיתי', n: 'שתי דלתות', b: [Dr, Dl] },
    { k: '723', g: 'מקלחון חזיתי', n: 'הרמוניקה שתי דלתות', b: [Hl, Hl] },
    { k: '724', g: 'מקלחון חזיתי', n: 'שני קבועים ודלת', b: [S_, Dr, S_] },
    { k: '725', g: 'מקלחון חזיתי', n: 'קבוע ושתי דלתות', b: [S_, Dr, Dl] },
    { k: '726', g: 'מקלחון חזיתי', n: 'קבוע והרמוניקה 2 דלתות', b: [S_, Hl, Hl] },
    { k: '727', g: 'מקלחון חזיתי', n: 'שני קבועים ושתי דלתות', b: [S_, Dr, Dl, S_] },
    { k: '728', g: 'מקלחון חזיתי', n: 'הרמוניקה ארבע דלתות', b: [Hr, Hr, Hl, Hl] },
    { k: '729', g: 'מקלחון חזיתי', n: 'קבוע דלת ודלת הרמוניקה', b: [S_, Dr, Hl, Hl] },
    { k: '730', g: 'מקלחון חזיתי', n: 'דלת ודלת הרמוניקה', b: [Dr, Hl, Hl] },
    { k: '740', g: 'מקלחון פינתי', n: 'שתי דלתות', l: [Dr], b: [Dl] },
    { k: '741', g: 'מקלחון פינתי', n: 'קבוע ודלת', l: [S_], b: [Dl] },
    { k: '742', g: 'מקלחון פינתי', n: 'קבוע ושתי דלתות', l: [Dr], b: [Dl, S_] },
    { k: '743', g: 'מקלחון פינתי', n: 'שני קבועים ודלת', l: [S_], b: [Dl, S_] },
    { k: '744', g: 'מקלחון פינתי', n: 'קבוע והרמוניקה 2 דלתות', l: [S_], b: [Hl, Hl] },
    { k: '745', g: 'מקלחון פינתי', n: 'דלת ודלת הרמוניקה', l: [Dr], b: [Hl, Hl] },
    { k: '746', g: 'מקלחון פינתי', n: 'שני קבועים ושתי דלתות', l: [S_, Dr], b: [Dl, S_] },
    { k: '747', g: 'מקלחון פינתי', n: 'שתי דלתות הרמוניקה מתקפלות', l: [Hr, Hr], b: [Hl, Hl] },
    { k: '748', g: 'מקלחון פינתי', n: 'קבוע ודלת ודלת הרמוניקה', l: [S_, Dr], b: [Hl, Hl] },
    { k: '749', g: 'מקלחון פינתי', n: 'קבוע ושתי דלתות בחזית', l: [S_], b: [Dr, Dl] },
    { k: '750', g: 'מקלחון פינתי', n: 'קבוע וקבוע ושתי דלתות בחזית', l: [S_], b: [Dr, Dl, S_] },
    { k: '760', g: 'אמבטיון סגירה חלקית', n: 'דלת', b: [Dr] },
    { k: '761', g: 'אמבטיון סגירה חלקית', n: 'קבוע', b: [S_], fr: 'r' },
    { k: '762', g: 'אמבטיון סגירה חלקית', n: 'קבוע ודלת', b: [Dl, S_] },
    { k: '764', g: 'אמבטיון סגירה חלקית', n: 'הרמוניקה שתי דלתות', b: [Hr, Hr] },
    { k: '763', g: 'אמבטיון סגירה מלאה חזיתי', n: 'שתי דלתות', b: [Dr, Dl] },
    { k: '765', g: 'אמבטיון סגירה מלאה חזיתי', n: 'שני קבועים ודלת', b: [S_, Dr, S_] },
    { k: '766', g: 'אמבטיון סגירה מלאה חזיתי', n: 'קבוע ושתי דלתות', b: [S_, Dr, Dl] },
    { k: '767', g: 'אמבטיון סגירה מלאה חזיתי', n: 'קבוע והרמוניקה 2 דלתות', b: [S_, Hl, Hl] },
    { k: '768', g: 'אמבטיון סגירה מלאה חזיתי', n: 'שני קבועים שתי דלתות', b: [S_, Dr, Dl, S_] },
    { k: '769', g: 'אמבטיון סגירה מלאה חזיתי', n: 'הרמוניקה ארבע דלתות', b: [Hr, Hr, Hl, Hl] },
    { k: '770', g: 'אמבטיון סגירה מלאה חזיתי', n: 'קבוע דלת ודלת הרמוניקה', b: [S_, Dr, Hl, Hl] },
    { k: '771', g: 'אמבטיון סגירה מלאה חזיתי', n: 'דלת ודלת הרמוניקה', b: [Dr, Hl, Hl] },
    { k: '772', g: 'אמבטיון סגירה מלאה חזיתי', n: 'קבוע ודלת', b: [S_, Dl] },
    { k: '781', g: 'אמבטיון סגירה מלאה פינתי', n: 'שני קבועים ודלת', l: [S_], b: [Dr, S_] },
    { k: '782', g: 'אמבטיון סגירה מלאה פינתי', n: 'שני קבועים ושתי דלתות', l: [S_], b: [Dr, Dl, S_] },
    { k: '800', g: 'מקלחון הזזה צינור חזיתי', n: 'קבוע ודלת', b: [S_, Ll], sys: 'צינור' },
    { k: '801', g: 'מקלחון הזזה צינור חזיתי', n: 'שני קבועים ודלת', b: [S_, Ll, S_], sys: 'צינור' },
    { k: '840', g: 'מקלחון הזזה צינור חזיתי', n: 'אמבטיון קבוע ודלת', b: [S_, Ll], sys: 'צינור' },
    { k: '841', g: 'מקלחון הזזה צינור חזיתי', n: 'אמבטיון 2 קבועים ודלת', b: [S_, Ll, S_], sys: 'צינור' },
    { k: '830', g: 'מקלחון הזזה CNC חזיתי', n: 'חזית קבוע ודלת', b: [S_, Ll], sys: 'CNC' },
    { k: '831', g: 'מקלחון הזזה CNC חזיתי', n: 'חזית 2 קבועים ו-2 דלתות', b: [S_, Ll, Lr, S_], sys: 'CNC' },
    { k: '833', g: 'מקלחון הזזה CNC חזיתי', n: 'אמבטיון חזית קבוע ודלת', b: [S_, Ll], sys: 'CNC' },
    { k: '834', g: 'מקלחון הזזה CNC חזיתי', n: 'אמבטיון 2 קבועים ו-2 דלתות', b: [S_, Ll, Lr, S_], sys: 'CNC' },
    { k: '832', g: 'מקלחון הזזה CNC פינתי', n: 'פינתי 2 קבועים ו-2 דלתות', l: [S_, Ll], b: [Lr, S_], sys: 'CNC' },
    { k: '880', g: 'מקלחון הזזה מסילה מוסתרת חזיתי', n: 'חזית קבוע ודלת', b: [S_, Ll], sys: 'מסילה מוסתרת' },
    { k: '881', g: 'מקלחון הזזה מסילה מוסתרת פינתי', n: 'פינתי 2 קבועים ודלת', l: [S_], b: [Lr, S_], sys: 'מסילה מוסתרת' },
    { k: '882', g: 'מקלחון הזזה מסילה מוסתרת פינתי', n: 'פינתי 2 קבועים ו-2 דלתות', l: [S_, Ll], b: [Lr, S_], sys: 'מסילה מוסתרת' },
    // a shower no model fits: only the hand sketch with every size on it, and the measurer's checklist (Meir, 30/12/2026)
    { k: 'special', g: 'דגם מיוחד', n: 'לפי שרטוט ידני', b: [], special: true }
  ];
  // the first list (10–13/12/2026), kept so orders saved with it still open and draw; not offered any more
  var OLD_TPL = [
    { k: 'f_ds', g: 'חזית', n: 'דלת על הקיר + קבוע', b: [Dr, S_] }, { k: 'f_sd', g: 'חזית', n: 'קבוע + דלת', b: [S_, Dr] }, { k: 'f_d', g: 'חזית', n: 'דלת בלבד', b: [Dr] },
    { k: 'f_sds', g: 'חזית', n: 'קבוע + דלת + קבוע', b: [S_, Dr, S_] }, { k: 'f_sdds', g: 'חזית', n: 'קבוע + 2 דלתות + קבוע', b: [S_, Dr, Dl, S_] },
    { k: 'f_dd', g: 'חזית', n: '2 דלתות (נפגשות באמצע)', b: [Dr, Dl] }, { k: 'f_h', g: 'חזית', n: 'הרמוניקה (2 דלתות)', b: [Hl, Hl] }, { k: 'f_s', g: 'חזית', n: 'אמבטיון / דופן קבועה', b: [S_] },
    { k: 'c_sdds', g: 'פינתי', n: 'קבוע + דלת בכל צד (כניסה בפינה)', l: [S_, Dr], b: [Dl, S_] }, { k: 'c_sds', g: 'פינתי', n: 'צד קבוע + דלת וקבוע (כניסה בפינה)', l: [S_], b: [Dl, S_] },
    { k: 'c_ssd', g: 'פינתי', n: 'צד קבוע + קבוע ודלת', l: [S_], b: [S_, Dr] }, { k: 'c_sd', g: 'פינתי', n: 'צד קבוע + דלת', l: [S_], b: [Dl] },
    { k: 'x_sl', g: 'הזזה', n: 'קבוע + דלת נגררת', b: [S_, Ll] }, { k: 'x_cl', g: 'הזזה', n: 'פינתי: צד קבוע + קבוע ודלת נגררת', l: [S_], b: [Lr, S_] }
  ];
  var SLIDE = ['צינור', 'CNC', 'מסילה מוסתרת'], SLIDE_OVERLAP = 30;
  var PART = { S: 'קבוע', D: 'דלת', L: 'דלת נגררת' };
  var DIRS = [['R', 'ימין'], ['L', 'שמאל']];
  function tplOf(s) { var k = s && s.tpl; if (!k) return null; for (var i = 0; i < TPL.length; i++) if (TPL[i].k === k) return TPL[i]; for (i = 0; i < OLD_TPL.length; i++) if (OLD_TPL[i].k === k) return OLD_TPL[i]; return null; }
  // "MTI-721 · קבוע ודלת (מקלחון חזיתי)"; an order from the first list keeps its old name
  function isSpecial(s) { var t = tplOf(s); return !!(t && t.special); }
  function tplName(s) { var t = tplOf(s); if (!t) return ''; if (t.special) return 'דגם מיוחד, לפי שרטוט ידני'; return (/^\d+$/.test(t.k) ? 'MTI-' + t.k + ' · ' + t.n + ' (' + t.g + ')' : t.g + ': ' + t.n) + (s.mir ? ' (הפוך)' : ''); }
  // the other way round: each side's panels reversed (left ↔ right), each handle / sliding direction the other way
  function flip(list) { return list ? list.slice().reverse().map(function (p) { var q = Object.assign({}, p); if (p.t !== 'S') q.hr = !p.hr; return q; }) : null; }
  // the panels of this shower, lettered as in the Designer, with their widths worked out:
  // [{ i, letter, side 'l'|'b'|'r', t, hr, hm, w (mm), manual, h (mm), sl, sd, cw, ch, cy, cd }]
  var LET = 'ABCDEFGHIJKLMNOP';
  function sidesOf(s) {
    var t = tplOf(s); if (!t) return null;
    var L = t.l ? t.l : null, B = t.b, R = t.r ? t.r : null;
    if (s.mir) { var nl = flip(R), nr = flip(L); L = nl; R = nr; B = flip(B); }
    // fr: a single glass held on one wall only, its other end free (MTI-719, 720, 761: Meir, 30/12/2026); the mirror swaps the wall
    var fr = t.fr ? (s.mir ? (t.fr === 'r' ? 'l' : 'r') : t.fr) : '';
    return { l: L, b: B, r: R, fr: fr };
  }
  function panels(s) {
    var sd = sidesOf(s); if (!sd) return [];
    // the glass lengths come from the red dot (Meir, 13/12/2026): the front is X long, a glass side is Y long;
    // without a dot they are the front width and the depth, as before
    var dt = dotOf(s), d = dt.y || 0, bw = dt.x || 0, h = nums(s.h)[0] || 0, pv = Array.isArray(s.pv) ? s.pv : [], out = [], i = 0;
    ['l', 'b', 'r'].forEach(function (k) {
      var list = sd[k]; if (!list) return;
      // sliding: each sliding door overlaps the glass next to it by 30 mm, so the glass adds up to the opening + 30 per sliding
      // door (an opening of 1800 takes 1830 of glass: Meir, 13/12/2026)
      var slides = list.filter(function (p) { return p.t === 'L'; }).length;
      var len = (k === 'b' ? bw : d), first = i, fixed = 0, auto = 0;
      if (len && slides) len += slides * SLIDE_OVERLAP;
      list.forEach(function (p, j) { var w = nums((pv[first + j] || {}).w)[0]; if (w) fixed += w; else auto++; });
      var each = auto && len ? Math.max(0, Math.round((len - fixed) / auto)) : 0;
      list.forEach(function (p, j) {
        var v = pv[i] || {}, w = nums(v.w)[0];
        // the panel's outer edges (left / right as seen from outside): a side's ends touch a wall or the glass of the next side
        // (the left side runs back → front, the front left → right, the right side front → back)
        var le = '', re = '';
        // at a corner a fixed glass is clamped to the other side's glass only when that one is fixed too; a door closing on it at the
        // corner is not joined to it, so no clamps there (Meir's sketches, 28/12/2026)
        var fx = function (q) { return q && q.t === 'S' ? 'glass' : ''; };
        if (j === 0) le = k === 'l' ? 'wall' : k === 'b' ? (sd.l ? fx(sd.l[sd.l.length - 1]) : sd.fr === 'l' ? '' : 'wall') : fx(sd.b[sd.b.length - 1]);
        if (j === list.length - 1) re = k === 'l' ? fx(sd.b[0]) : k === 'b' ? (sd.r ? fx(sd.r[0]) : sd.fr === 'r' ? '' : 'wall') : 'wall';
        // a fixed panel gets 2 clamps on each outer edge unless the measurer says otherwise (Meir, 13/12/2026)
        var clAuto = le === 'wall' || re === 'wall' ? 'w' : le === 'glass' || re === 'glass' ? 'g' : '';
        var cl = p.t !== 'S' ? '' : v.cl === 'none' ? '' : v.cl || clAuto;
        // the measurer measures the floor (Meir, 28/12/2026): a cut at the bottom (over a toilet, a step) is added to the glass by
        // the program, so a floor of 600 with a 200 cut is a glass of 800. Only showers saved by the new form (fl) mean that;
        // in older ones the typed width was already the whole glass.
        // a cut over a step (a concealed cistern's stage) can have three slopes (Meir, 28/12/2026): its front face (cs: + the glass beside
        // the stage is wider at the stage's top than on the floor), its top (cn: + the stage is higher at the wall) and the wall above it (sl)
        var bc = s.fl && nums(v.cw)[0] && !nums(v.cy)[0]; // its width is known: the glass reaches over it, its height may still be missing
        var fw = w || each, add = bc && fw ? nums(v.cw)[0] + (nums(v.cs)[0] || 0) : 0;
        // a door hung on the other side of the same model (Meir, 28/12/2026: e.g. MTI-743 with the door on the side glass at the
        // corner): the measurer turns its hinges over, and the handle goes to the other edge
        var hr = (p.t === 'D' || p.t === 'L') && v.hf === '1' ? !p.hr : !!p.hr;
        out.push({ i: i, letter: LET[i], side: k, t: p.t, hr: hr, hf: v.hf === '1', hm: !!p.hm, w: fw ? fw + add : 0, fw: fw, manual: !!w, h: nums(v.h)[0] || (h ? (p.t === 'S' ? h : h - 15) : 0), hManual: !!nums(v.h)[0],
          sl: nums(v.sl)[0] || 0, sd: v.sd || 'L', cw: nums(v.cw)[0] || 0, ch: nums(v.ch)[0] || 0, cy: nums(v.cy)[0] || 0, cd: v.cd || 'L', cs: nums(v.cy)[0] ? 0 : nums(v.cs)[0] || 0, cn: nums(v.cy)[0] ? 0 : nums(v.cn)[0] || 0,
          hd: p.t === 'D' || p.t === 'L' ? v.hd || 'b' : '', op: p.t === 'D' && !p.hm ? (OPENS[v.op] ? v.op : 'b90') : '', tw: p.t === 'S' && v.tw === '1', ft: nums(v.ft)[0] || 0, fb: nums(v.fb)[0] || 0, hh: p.t === 'D' || p.t === 'L' ? nums(v.hh)[0] || 0 : 0, cl: cl, ct: /^180[tb]?$/.test(v.cl || '') ? v.cl : '', le: le, re: re, sb: p.t === 'S' ? (v.sb === 'none' ? '' : v.sb || 'w45') : '' }); // every fixed glass gets a diagonal support bar unless the measurer changes it (Meir, 21/12/2026)
        i++;
      });
    });
    return out;
  }
  // which end of a panel is at the corner with the other side: 'a' (its left as seen from outside) or 'b'
  function cornerEnd(p) { return p.side === 'l' ? 'b' : p.side === 'r' ? 'a' : p.le === 'wall' ? 'b' : 'a'; }
  // how much the glass of a side reaches past the floor the measurer measured: the bottom cuts on it
  function cutAdd(s, k, ps) { return (ps || panels(s)).reduce(function (a, p) { return a + (p.side === k ? (p.w || 0) - (p.fw || 0) : 0); }, 0); }
  // the hardware Shira adds by hand in the Designer (Meir, 13/12/2026), so the measurer records it: the handle of a door,
  // and on a fixed panel its clamps (זוויות), a support bar with its bracket, and a towel bar (מתלה מגבת).
  // The Designer's names: buttonHandle / straightHandle / hanger, G_W_90_clamp / G_G_90_clamp, supportBar with support1–4.
  // how a hinged door opens (Meir, 30/12/2026), as drawn on the sketch and in the top view
  var OPENS = { o90: 'נפתחת החוצה 90°', i90: 'נפתחת פנימה 90°', b90: 'נפתחת החוצה ופנימה 90°', o180: 'נפתחת החוצה 180°', i180: 'נפתחת פנימה 180°' };
  var OPEN_LIST = [['b90', 'החוצה ופנימה 90°'], ['o90', 'רק החוצה 90°'], ['i90', 'רק פנימה 90°'], ['o180', 'החוצה 180°'], ['i180', 'פנימה 180°']];
  var HANDLES = [['b', 'ידית כפתור'], ['s', 'ידית ישרה'], ['h', 'מתלה מגבת (ידית)']];
  // '' = by the panel (2 clamps on each edge that touches a wall or glass); 'none' = no clamps
  // clamps to the wall: 90° (a half circle on the edge) unless the measurer changes one or both to 180° (a whole ellipse across the edge)
  // (Meir, 21/12/2026); a fixed glass meeting the other side's glass at a corner keeps its glass-to-glass clamps
  var CLAMPS = [['', '2 זוויות 90°'], ['180', '2 זוויות 180°'], ['180t', 'עליונה 180°, תחתונה 90°'], ['180b', 'עליונה 90°, תחתונה 180°'], ['none', 'בלי זוויות']];
  // c90: from the glass's corner straight across to the opposite wall, over the door of the other side (Meir, 28/12/2026)
  var BARS = [['w45', 'מוט תמיכה אלכסוני (45°)'], ['none', 'בלי מוט תמיכה'], ['w90', 'מוט תמיכה ישר (90°)'], ['c90', 'מוט תמיכה מאונך מהפינה לקיר הנגדי'], ['g', 'מוט תמיכה לזכוכית'], ['gu', 'מוט תמיכה לזכוכית, U מסתובב']];
  function pick(list, k) { for (var i = 0; i < list.length; i++) if (list[i][0] === k) return list[i][1]; return ''; }
  function hwText(p) { return [p.t === 'D' || p.t === 'L' ? pick(HANDLES, p.hd) : '', p.op ? OPENS[p.op] : '', p.hf ? (p.t === 'D' ? 'צירים בצד השני מהדגם' : 'נגררת הפוך מהדגם') : '', p.cl ? pick(CLAMPS, p.ct || '') + (p.le && p.re ? ' (בשני הצדדים)' : '') : '', p.sb ? pick(BARS, p.sb) : '', p.ft ? (p.t === 'S' ? 'זווית עליונה ' : 'ציר עליון ') + p.ft + ' מלמעלה' : '', p.hh ? 'ידית ' + p.hh + ' מלמטה' : '', p.fb ? (p.t === 'S' ? 'זווית תחתונה ' : 'ציר תחתון ') + p.fb + ' מלמטה' : '', p.tw ? 'מתלה מגבת' : ''].filter(Boolean).join(' · '); }
  function sideName(k) { return k === 'l' ? 'צד שמאל' : k === 'r' ? 'צד ימין' : 'חזית'; }
  function handleText(p) { return p.t === 'D' ? (p.hm ? 'הרמוניקה, ' : '') + 'ידית ' + (p.hr ? 'ימין' : 'שמאל') : p.t === 'L' ? 'נגררת ' + (p.hr ? 'ימינה' : 'שמאלה') : ''; }
  // one panel in a line: "B · דלת 296 × 1885 · ידית ימין · שיפוע 5 שמאל · חיתוך 326×461 מלמטה 0 שמאל"
  function sgn(n) { return (n > 0 ? '+' : '') + n; }
  function cutSlopes(p) { return (p.cs ? ' · שיפוע חזית הבמה ' + sgn(p.cs) : '') + (p.cn ? ' · שיפוע ראש הבמה ' + sgn(p.cn) : ''); }
  function panelText(p) {
    return [p.letter + ' · ' + PART[p.t] + (p.w ? ' ' + p.w + (p.manual ? '' : ' (אוטו׳)') : '') + (p.h ? ' × ' + p.h : ''), handleText(p),
      p.sl ? 'שיפוע ' + p.sl + ' ' + (p.sd === 'R' ? 'ימין' : 'שמאל') : '',
      p.cw || p.ch ? 'חיתוך ' + (p.cw || '?') + '×' + (p.ch || '?') + (p.cy ? ' מלמטה ' + p.cy : '') + ' ' + (p.cd === 'R' ? 'ימין' : 'שמאל') + cutSlopes(p) : '', hwText(p)].filter(Boolean).join(' · ');
  }
  // the red dot: what Eli wrote, or where it usually is: the inner front corner by the entrance (Meir, 10/12/2026)
  function dotOf(s) {
    var sd = sidesOf(s), bw = nums(s.bw)[0] || 0, d = nums(s.d)[0] || 0, dir = 'R';
    if (sd) {
      // corner sliding too (832, 881, 882; Meir, 14/12/2026): the dot is on the fixed glass line, the doors run outside it
      if (sd.l && !sd.r) dir = 'L';            // glass on the left: the corner is on the left, measured from the right wall
      else if (sd.r && !sd.l) dir = 'R';
      else if (sd.b.some(function (p) { return p.t === 'L'; })) {
        // sliding: the dot is on the fixed glass, not on the door (Meir, 13/12/2026): the inner corner on the first fixed panel's side
        var fi = -1; sd.b.forEach(function (p, j) { if (fi < 0 && p.t === 'S') fi = j; });
        dir = fi >= 0 && fi < (sd.b.length - 1) / 2 ? 'L' : 'R';
      }
      else { var b = sd.b, k = -1; b.forEach(function (p, j) { if (k < 0 && p.t !== 'S') k = j; }); var mid = (b.length - 1) / 2;
        // front only: the corner on the door's side (a door on the left half → the left corner, measured from the right wall)
        dir = k >= 0 && (k < mid || (k === mid && !b[k].hr)) ? 'L' : 'R'; }
    }
    if (sd && sd.fr) dir = sd.fr === 'r' ? 'R' : 'L'; // the free end, measured from the wall it is held on
    var x = nums(s.dx)[0], y = nums(s.dy)[0];
    return { dir: s.dd || dir, x: x != null ? x : bw, y: y != null ? y : d, auto: x == null && y == null && !s.dd };
  }
  function dotText(s) { var p = dotOf(s); return p.x || p.y ? 'X ' + p.x + ' מהקיר ה' + (p.dir === 'L' ? 'ימני' : 'שמאלי') + ' · Y ' + p.y + ' מהקיר האחורי' : ''; }
  // keeps the side fields of the earlier form (lt/lw…) in step, so the ordered-vs-measured check and old screens still work
  function syncSides(s) {
    var sd = sidesOf(s); if (!sd) return s;
    s.lt = sd.l ? 'זכוכית' : 'קיר'; s.bt = 'זכוכית'; s.rt = sd.r ? 'זכוכית' : 'קיר';
    s.lw = s.d || ''; s.rw = s.d || ''; s.struct = tplName(s);
    var t = tplOf(s); if (t && t.sys) s.sys = t.sys;
    return s;
  }
  function tplOpts(cur) {
    var h = '<option value="">בחירת דגם</option>', g = '', old = tplOf({ tpl: cur });
    // an order from the first list shows its structure until a model is chosen
    if (old && !/^\d+$/.test(old.k)) h += '<option value="' + old.k + '" selected>' + esc(old.g + ': ' + old.n) + ' (מהרשימה הקודמת)</option>';
    TPL.forEach(function (t) { if (t.g !== g) { h += (g ? '</optgroup>' : '') + '<optgroup label="' + esc(t.g + (t.sys ? ' (עוד לא ב-Designer)' : '')) + '">'; g = t.g; }
      h += '<option value="' + t.k + '"' + (t.k === cur ? ' selected' : '') + '>' + esc('MTI-' + t.k + ' · ' + t.n) + '</option>'; });
    return h + '</optgroup>';
  }
  function hasSides(s) { return !!(s && (s.tpl || s.lw || s.bw || s.rw || s.lt || s.bt || s.rt)); }
  // the structure and size fields of one shower; attr is data-f (the order form) or data-k (Eli's form)
  function sizeFields(s, attr) {
    s = s || {};
    var t = tplOf(s), inp = function (k, label, ph) { return '<label>' + label + '<input ' + attr + '="' + k + '" dir="ltr" inputmode="numeric" autocomplete="off"' + (attr === 'data-k' ? ' required' : '') + ' placeholder="' + (ph || 'מ&quot;מ') + '" value="' + esc(s[k]) + '"></label>'; };
    return '<label class="sh-struct">דגם<select ' + attr + '="tpl">' + tplOpts(s.tpl) + '</select></label>' +
      // the direction is the measurer's (his form, data-k); the office's order form does not ask it (Meir, 13/12/2026), it only keeps what Eli set
      (attr === 'data-k' && !(t && t.special) ? '<label>כיוון<select ' + attr + '="mir"><option value="">כמו בשם</option><option value="1"' + (s.mir ? ' selected' : '') + '>הפוך (מראה)</option></select></label>' : s.mir ? '<input type="hidden" ' + attr + '="mir" value="1">' : '') +
      (t && !t.sys && /הזזה/.test(t.g + t.n) ? '<label>מערכת הזזה<select ' + attr + '="sys">' + keepOpts(SLIDE, s.sys, 'בחירה') + '</select></label>' : '') +
      (attr === 'data-k' ? '' : inp('bw', 'רוחב חזית (מ"מ)') + inp('d', 'עומק (מ"מ)') + inp('h', 'גובה (מ"מ)')) + // the measurer's H is in his general sizes box
      (!t && s.struct ? '<input type="hidden" ' + attr + '="struct" value="' + esc(s.struct) + '"><div class="who shold">מבנה מההזמנה: ' + esc(s.struct) + '</div>' : '') +
      (s.w && !hasSides(s) ? '<input type="hidden" ' + attr + '="w" value="' + esc(s.w) + '"><div class="who shold">מההזמנה (ס"מ): ' + esc([s.w, s.h].filter(Boolean).join(' × ')) + '</div>' : '');
  }
  function nums(v) { return (String(v == null ? '' : v).match(/-?\d+(\.\d+)?/g) || []).map(Number); }
  function toMM(n) { return n > 0 && n <= 300 ? n * 10 : n; } // an old size written in cm (up to 300) is that × 10 in mm
  // "רוחב 913 · עומק 806 · גובה 1900 מ"מ"; the earlier side fields; an old order: "80/90 × 190 ס"מ"
  function dimsText(s) {
    if (!s) return '';
    if (s.tpl || s.d) { var g = s.tpl ? dotOf(s) : { x: nums(s.bw)[0], y: nums(s.d)[0] }, p = [g.x ? 'רוחב ' + g.x : '', g.y ? 'עומק ' + g.y : '', s.h ? 'גובה ' + s.h : ''].filter(Boolean); return p.length ? p.join(' · ') + ' מ"מ' : ''; }
    if (hasSides(s)) {
      var q = SIDES.map(function (x) { var t = s[x[0] + 't'], w = s[x[0] + 'w']; return t || w ? x[1] + ' ' + [t, w].filter(Boolean).join(' ') : ''; }).filter(Boolean);
      if (s.h) q.push('גובה ' + s.h);
      return q.join(' | ') + (s.lw || s.bw || s.rw || s.h ? ' מ"מ' : '');
    }
    return s.w || s.h ? [s.w, s.h].filter(Boolean).join(' × ') + ' ס"מ' : '';
  }
  // one shower as plain text, in the Designer's order of things
  // a choice the customer has not made yet (Meir, 28/12/2026): glassOpen / finishOpen = { opts: [...] }, empty when not decided
  function openTxt(s, k) { var o = s && s[k + 'Open']; if (!o || s[k]) return ''; var n = k === 'glass' ? 'זכוכית' : 'פרזול';
    return o.opts && o.opts.length ? n + ': מתלבט ' + o.opts.map(canon).join(' / ') : n + ': עוד לא נבחר'; }
  function openList(o) { var out = []; (o.showers || []).forEach(function (s, i) { ['glass', 'finish'].forEach(function (k) { var t = openTxt(s, k); if (t) out.push((s.room || 'מקלחון ' + (i + 1)) + ' · ' + t); }); }); return out; }
  function glassTxt(s) { return openTxt(s, 'glass') || canon(s.glass); }
  function finishTxt(s) { return openTxt(s, 'finish') || (s.finish ? 'פרזול ' + canon(s.finish) : ''); }
  function shText(s) { return [s.struct, s.sys ? 'מערכת ' + s.sys : '', dimsText(s), glassTxt(s), s.thick ? s.thick + ' מ"מ' : '', finishTxt(s), nanoName(s)].filter(Boolean).join(' · '); }

  // ---------- the top view, drawn like the Designer's (back wall on top, the front at the bottom) ----------
  // Hatched walls, glass panels with their letters, a door drawn open outwards with its swing, a sliding door with its arrow,
  // a harmonica as a zigzag, and the red dot with its two measures. The glass is drawn outside the line it is planned from.
  // ---------- the bathroom around the shower, in the top view (Meir, 28 and 30/12/2026) ----------
  // s.fx: [{ t: 'toilet' | 'sink' (a cabinet with its basin, one item) | 'bath' | 'door' (the room's entrance) | 'rain' (in the shower),
  //   wall: 'l' | 'r' (the side walls) | 'f' (the wall facing the shower) | 'b' (the back wall, inside the shower: an old bath),
  //   pos: 0–1, where along its wall as drawn (from the shower outward on a side wall, from the left on the front wall),
  //   depth: mm out from its wall (measured; empty = not measured), dist: mm from the glass line (measured), w: mm along the wall,
  //   door: hinge 'near' | 'far' (a side wall: the end towards the shower or away) or 'l' | 'r' (the front wall), swing 'in' | 'out',
  //   rain: px, py 0–1 inside the shower }].
  // Drawn as small plain symbols, no words, and smaller than life unless measured, so the shower stays the drawing (Meir, 30/12/2026).
  // A measured depth is drawn to scale with its number: it decides how wide the fixed glass must be for the door to open past it.
  var FX = { toilet: [380, 600], sink: [700, 480], bath: [1500, 700], door: [800, 0] }; // along the wall, out from it (mm, before shrinking)
  function fixtures(s, W, D, S, fs, sd, swings, out, line, text, grow, r, wall, wb) {
    var list = (Array.isArray(s.fx) ? s.fx : []).map(function (f) { return Object.assign({}, f, { t: f.t === 'vanity' ? 'sink' : f.t }); });
    if (!list.length) return [];
    var warn = [], q = 0.6, gap = S * 0.06, num = function (v) { var n = parseFloat(v); return isNaN(n) || n <= 0 ? 0 : n; };
    // the rain head: a circle with rays, inside the shower
    list.filter(function (f) { return f.t === 'rain'; }).forEach(function (f) {
      var cx = W * (f.px != null && f.px !== '' ? +f.px : 0.5), cy = D * (f.py != null && f.py !== '' ? +f.py : 0.5), rr = S * 0.035;
      // a sun on its arm: the arm goes straight to the wall it comes out of (Meir, 30/12/2026); not said, the nearest wall
      var walls = { b: cy, l: sd.l ? 1e9 : cx, r: sd.r ? 1e9 : W - cx }, arm = walls[f.arm] != null && walls[f.arm] < 1e9 ? f.arm : Object.keys(walls).sort(function (x, y) { return walls[x] - walls[y]; })[0];
      var ad = arm === 'b' ? [0, -1] : arm === 'l' ? [-1, 0] : [1, 0], aw = arm === 'b' ? [cx, 0] : arm === 'l' ? [0, cy] : [W, cy];
      line(cx + ad[0] * rr, cy + ad[1] * rr, aw[0], aw[1], 'pdl', S * 0.007);
      out.push('<circle cx="' + r(cx) + '" cy="' + r(cy) + '" r="' + r(rr) + '" class="pfx"/>');
      for (var a = 0; a < 8; a++) { var an = a * Math.PI / 4 + Math.PI / 8; line(cx + Math.cos(an) * rr * 1.3, cy + Math.sin(an) * rr * 1.3, cx + Math.cos(an) * rr * 1.95, cy + Math.sin(an) * rr * 1.95, 'pdl', S * 0.005); }
    });
    // an old bath against the back wall, inside
    list.filter(function (f) { return f.t === 'bath' && f.wall === 'b'; }).forEach(function (f) {
      var w = num(f.w) || 1500, dp = num(f.depth) || 700, x0 = num(f.x);
      out.push('<rect x="' + r(x0) + '" y="0" width="' + r(w) + '" height="' + r(dp) + '" rx="' + r(S * 0.03) + '" class="pfx"/>'); });
    var room = list.filter(function (f) { return f.t !== 'rain' && !(f.t === 'bath' && f.wall === 'b'); }); if (!room.length) return warn;
    // the room: beside a glass side there is room as well; the walls go on past the glass, and the wall facing the shower closes it
    var sizeOf = function (f) { var d0 = FX[f.t] || [500, 400]; return { L: num(f.w) || d0[0] * q, P: f.t === 'door' ? 0 : num(f.depth) || d0[1] * q }; };
    // bl / br: on the back wall, past the glass side of a corner shower (Meir, 30/12/2026); without that glass side it is the side wall
    var byWall = { l: [], r: [], f: [], bl: [], br: [] };
    room.forEach(function (f) { var k = f.wall === 'bl' && !sd.l ? 'l' : f.wall === 'br' && !sd.r ? 'r' : byWall[f.wall] ? f.wall : 'l'; byWall[k].push(f); });
    ['l', 'r', 'f', 'bl', 'br'].forEach(function (k) { byWall[k].sort(function (a, b) { return (num(a.dist) || (+a.pos || 0) * 1e4) - (num(b.dist) || (+b.pos || 0) * 1e4); }); });
    // along the side walls, one after another from the shower (or from the back wall beside a glass side); measured distances kept
    var place = [], sideEnd = D + S * 0.5, need = { bl: 0, br: 0 }, backDepth = 0;
    ['bl', 'br'].forEach(function (k) { var cur = gap;
      byWall[k].forEach(function (f) { var z = sizeOf(f), a0 = num(f.dist) || Math.max(cur, (+f.pos || 0) * S * 0.3);
        place.push({ f: f, k: k, a0: a0, L: z.L, P: z.P }); cur = a0 + z.L + gap; need[k] = Math.max(need[k], a0 + z.L + gap); backDepth = Math.max(backDepth, z.P); }); });
    var xl = sd.l ? -Math.max(S * 0.55, need.bl) : 0, xr = sd.r ? W + Math.max(S * 0.55, need.br) : W;
    ['l', 'r'].forEach(function (k) {
      var cur = sd[k] ? gap : D + fs * 1.6, items = byWall[k], tot = items.reduce(function (a, f) { return a + sizeOf(f).L + gap; }, 0), sh = tot > S * 1.6 ? S * 1.6 / tot : 1;
      items.forEach(function (f) { var z = sizeOf(f), L = num(f.w) ? z.L : z.L * sh, a0 = num(f.dist) ? D + num(f.dist) : Math.max(cur, (sd[k] ? 0 : D) + (+f.pos || 0) * S * 0.3);
        place.push({ f: f, k: k, a0: a0, L: L, P: z.P }); cur = a0 + L + gap; sideEnd = Math.max(sideEnd, a0 + L); });
    });
    var fDepth = byWall.f.reduce(function (a, f) { return Math.max(a, sizeOf(f).P); }, 0), Yb = Math.max(sideEnd, D + S * 0.35 + fDepth, backDepth + S * 0.5);
    (function () { var cur = xl + gap, items = byWall.f, span = xr - xl;
      items.forEach(function (f) { var z = sizeOf(f), a0 = Math.max(cur, xl + (+f.pos || 0) * span * 0.8); if (a0 + z.L > xr - gap) a0 = Math.max(xl + gap, xr - gap - z.L);
        place.push({ f: f, k: 'f', a0: a0, L: z.L, P: z.P }); cur = a0 + z.L + gap; }); })();
    // the walls: hatched as the others
    if (sd.l) { wall(xl - wb, 0, 0, 0, 0, -1); wall(xl, 0, xl, Yb, -1, 0); } else wall(0, D, 0, Yb, -1, 0);
    if (sd.r) { wall(W, 0, xr + wb, 0, 0, -1); wall(xr, Yb, xr, 0, 1, 0); } else wall(W, Yb, W, D, 1, 0);
    wall(xr + wb, Yb, xl - wb, Yb, 0, 1);
    // each item in its wall's own frame: a along the wall, b out from it into the room
    place.forEach(function (it) {
      var f = it.f, k = it.k, P = function (a, b) { return k === 'l' ? [xl + b, a] : k === 'r' ? [xr - b, a] : k === 'bl' ? [-a, b] : k === 'br' ? [W + a, b] : [a, Yb - b]; };
      var g0 = k === 'l' || k === 'r' ? D : 0; // where the glass is, along this wall: the distance is measured from it
      var rectL = function (a0, a1, b0, b1, cls, rx) { var p = P(a0, b0), o = P(a1, b1), x = Math.min(p[0], o[0]), y = Math.min(p[1], o[1]), w = Math.abs(o[0] - p[0]), h = Math.abs(o[1] - p[1]);
        out.push('<rect x="' + r(x) + '" y="' + r(y) + '" width="' + r(w) + '" height="' + r(h) + '"' + (rx ? ' rx="' + r(rx) + '"' : '') + ' class="' + cls + '"/>'); grow(x, y); grow(x + w, y + h); return [x, y, w, h]; };
      var ellL = function (ac, bc, ra, rb, cls) { var c = P(ac, bc), side = k === 'f' || k === 'bl' || k === 'br'; out.push('<ellipse cx="' + r(c[0]) + '" cy="' + r(c[1]) + '" rx="' + r(side ? ra : rb) + '" ry="' + r(side ? rb : ra) + '" class="' + cls + '"/>'); };
      var a0 = it.a0, a1 = it.a0 + it.L, am = (a0 + a1) / 2, bb = it.P;
      if (f.t === 'toilet') { var tk = Math.min(bb * 0.3, 180); rectL(a0 + it.L * 0.05, a1 - it.L * 0.05, 0, tk, 'pfx'); ellL(am, tk + (bb - tk) / 2, it.L * 0.42, (bb - tk) / 2, 'pfx'); } // the cistern on the wall, the bowl out from it
      if (f.t === 'sink') { rectL(a0, a1, 0, bb, 'pfx', S * 0.008); ellL(am, bb * 0.52, it.L * 0.32, bb * 0.3, 'pfxd'); }
      if (f.t === 'bath') { rectL(a0, a1, 0, bb, 'pfx', S * 0.02); ellL(am, bb / 2, it.L * 0.44, bb * 0.36, 'pfxd'); var dr = P(a0 + it.L * 0.16, bb / 2); out.push('<circle cx="' + r(dr[0]) + '" cy="' + r(dr[1]) + '" r="' + r(S * 0.008) + '" class="pd"/>'); }
      if (f.t === 'door') { // the opening in the wall, the leaf open at its hinge, its swing; drawn as the measurer drew it
        var g0 = P(a0, -wb), g1 = P(a1, 0.5); out.push('<rect x="' + r(Math.min(g0[0], g1[0])) + '" y="' + r(Math.min(g0[1], g1[1])) + '" width="' + r(Math.abs(g1[0] - g0[0])) + '" height="' + r(Math.abs(g1[1] - g0[1])) + '" class="pdg"/>');
        var hf = k === 'f' ? f.hinge === 'r' : f.hinge !== 'near', ha = hf ? a1 : a0, ea = hf ? a0 : a1, sw = f.swing === 'out' ? -1 : 1, hp = P(ha, 0), tp = P(ha, sw * it.L), ep = P(ea, 0);
        line(hp[0], hp[1], tp[0], tp[1], 'pdl', S * 0.008);
        var cw = ((ep[0] - hp[0]) * (tp[1] - hp[1]) - (ep[1] - hp[1]) * (tp[0] - hp[0])) > 0 ? 1 : 0;
        out.push('<path d="M' + r(ep[0]) + ' ' + r(ep[1]) + ' A' + r(it.L) + ' ' + r(it.L) + ' 0 0 ' + cw + ' ' + r(tp[0]) + ' ' + r(tp[1]) + '" class="pa" stroke-width="' + r(S * 0.004) + '" stroke-dasharray="' + r(S * 0.014) + ',' + r(S * 0.01) + '"/>'); grow(tp[0], tp[1]); }
      // a measured depth: its number by a short line out from the wall; a measured distance from the glass: its number by the wall
      if (num(f.depth) && f.t !== 'door') { var d0 = P(a1 + S * 0.03, 0), d1 = P(a1 + S * 0.03, bb), tp2 = P(a1 + S * 0.07, bb / 2);
        line(d0[0], d0[1], d1[0], d1[1], 'pdim', S * 0.003); text(tp2[0], tp2[1] + fs * 0.2, String(num(f.depth)), 'sm', fs * 0.55); }
      // the distance in the gap between the glass and the item, the depth past its far end, as the measurer writes them (Meir, 30/12/2026)
      if (num(f.dist) && k !== 'f') { var s0 = P(g0, S * 0.02), s1 = P(a0, S * 0.02); line(s0[0], s0[1], s1[0], s1[1], 'pdim', S * 0.003, S * 0.01 + ',' + S * 0.008); var tm = P((g0 + a0) / 2, S * 0.06); text(tm[0], tm[1], String(num(f.dist)), 'sm', fs * 0.5); }
      // a door whose swing reaches it
      if (f.t !== 'door') { var q0 = P(a0, 0), q1 = P(a1, bb), rect = [Math.min(q0[0], q1[0]), Math.min(q0[1], q1[1]), Math.abs(q1[0] - q0[0]), Math.abs(q1[1] - q0[1])];
        swings.forEach(function (sw2) {
          var hit = false;
          for (var i = 0; i <= 6 && !hit; i++) for (var j = 0; j <= 6 && !hit; j++) {
            var px = rect[0] + rect[2] * i / 6 - sw2.h[0], py = rect[1] + rect[3] * j / 6 - sw2.h[1];
            if (px * sw2.n[0] + py * sw2.n[1] > 0 && px * sw2.u[0] + py * sw2.u[1] >= 0 && Math.hypot(px, py) < sw2.r) hit = true; }
          var nm = { toilet: 'אסלה', sink: 'ארון האמבטיה', bath: 'אמבטיה' }[f.t] || '';
          if (hit) warn.push('הדלת ' + sw2.letter + ' נפתחת אל ה' + nm + (num(f.depth) ? '' : ' (לפי מיקום משוער, לא נמדד)'));
        }); }
    });
    return warn;
  }
  // strict (the measurer's form): a size he has not typed is drawn but labelled "?", so nothing is taken as given (Meir, 14/12/2026)
  function planSvg(s, strict) {
    s = s || {};
    var sd = sidesOf(s); if (!sd) return '';
    // the red dot sets where the glass stands (Meir, 13/12/2026): the front glass on its Y line, the glass side on its X line,
    // so when the installer moves the dot (Y 800 instead of the depth) the glass moves with it
    var dt = dotOf(s), ps = panels(s), cB = cutAdd(s, 'b', ps), cS = Math.max(cutAdd(s, 'l', ps), cutAdd(s, 'r', ps));
    // a bottom cut makes the glass longer than the floor: the room is drawn to the glass, the dot X/Y stay the floor
    dt = Object.assign({}, dt, { x: dt.x > 0 ? dt.x + cB : dt.x, y: dt.y > 0 ? dt.y + cS : dt.y });
    var W = dt.x > 0 ? dt.x : nums(s.bw)[0] || 1000, D = dt.y > 0 ? dt.y : nums(s.d)[0] || 900, S = Math.max(W, D);
    var gl = S * 0.016, wb = S * 0.05, fs = S / (strict ? 11 : 18), // bigger letters on the tablet (Meir, 14/12/2026)
      out = [], box = [0, 0, W, D];
    function grow(x, y) { box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y); }
    function line(x1, y1, x2, y2, cls, sw, dash) { grow(x1, y1); grow(x2, y2); out.push('<line x1="' + r(x1) + '" y1="' + r(y1) + '" x2="' + r(x2) + '" y2="' + r(y2) + '" class="' + cls + '" stroke-width="' + r(sw) + '"' + (dash ? ' stroke-dasharray="' + dash + '"' : '') + '/>'); }
    function text(x, y, t, cls, size, rot) { grow(x - (size || fs) * 1.5, y - (size || fs)); grow(x + (size || fs) * 1.5, y + (size || fs) * 0.4);
      out.push('<text x="' + r(x) + '" y="' + r(y) + '" font-size="' + r(size || fs) + '" text-anchor="middle"' + (cls ? ' class="' + cls + '"' : '') + (rot ? ' transform="rotate(' + rot + ' ' + r(x) + ' ' + r(y) + ')"' : '') + '>' + esc(t) + '</text>'); }
    function r(n) { return Math.round(n * 10) / 10; }
    // a wall band, outside the line (x1,y1)-(x2,y2), (nx,ny) pointing out of the shower
    function wall(x1, y1, x2, y2, nx, ny) {
      var a = [x1, y1], b = [x2, y2], c = [x2 + nx * wb, y2 + ny * wb], d = [x1 + nx * wb, y1 + ny * wb];
      grow(c[0], c[1]); grow(d[0], d[1]);
      out.push('<path d="M' + [a, b, c, d].map(function (p) { return r(p[0]) + ' ' + r(p[1]); }).join(' L') + 'Z" class="pwb"/>');
      var len = Math.hypot(x2 - x1, y2 - y1), n = Math.max(3, Math.round(len / (wb * 0.9)));
      for (var i = 0; i < n; i++) { var f = (i + 0.5) / n, x = x1 + (x2 - x1) * f, y = y1 + (y2 - y1) * f; line(x - (y2 - y1) / len * 0 + (x2 - x1) / len * wb * -0.35, y + (y2 - y1) / len * wb * -0.35, x + nx * wb + (x2 - x1) / len * wb * 0.35, y + ny * wb + (y2 - y1) / len * wb * 0.35, 'ph', S * 0.003); }
      line(x1, y1, x2, y2, 'pw', S * 0.006);
    }
    // the sides: start = the outside viewer's left end, end = his right end, (nx, ny) out of the shower
    var SD = { l: [0, 0, 0, D, -1, 0], b: [0, D, W, D, 0, 1], r: [W, D, W, 0, 1, 0] }, mids = {}, swings = [];
    wall(sd.fr === 'l' ? -S * 0.3 : -(sd.l ? 0 : wb), 0, sd.fr === 'r' ? W + S * 0.3 : W + (sd.r ? 0 : wb), 0, 0, -1);
    var under = out.length; // what stands around the shower is drawn under the glass and its letters
    ['l', 'b', 'r'].forEach(function (k) {
      var g = SD[k], x1 = g[0], y1 = g[1], x2 = g[2], y2 = g[3], nx = g[4], ny = g[5], len = k === 'b' ? W : D;
      if (!sd[k]) { if (sd.fr !== k) wall(x1, y1, x2, y2, nx, ny); return; } // the free end of a single glass: open
      var mine = ps.filter(function (p) { return p.side === k; }), at = 0, tot = mine.reduce(function (a, p) { return a + (p.w || 0); }, 0) || len;
      var ux = (x2 - x1) / len, uy = (y2 - y1) / len, o = gl * 0.5;
      mine.forEach(function (p, j) {
        var f0 = at / tot, f1 = Math.min(1, (at + (p.w || len / mine.length)) / tot); at += p.w || len / mine.length;
        var ax = x1 + (x2 - x1) * f0 + nx * o, ay = y1 + (y2 - y1) * f0 + ny * o, bx = x1 + (x2 - x1) * f1 + nx * o, by = y1 + (y2 - y1) * f1 + ny * o, sl = Math.hypot(bx - ax, by - ay) || 1;
        var gap = Math.min(sl * 0.04, S * 0.01), gx = ux * gap, gy = uy * gap;
        mids[p.i] = { x: (ax + bx) / 2, y: (ay + by) / 2, nx: nx, ny: ny, k: k, a: [ax, ay], b: [bx, by] };
        var lx = (ax + bx) / 2 + nx * (gl + fs * 0.9), ly = (ay + by) / 2 + ny * (gl + fs * 0.9) + (k === 'b' ? fs * 0.35 : fs * 0.35);
        if (p.t === 'S' && p.w > p.fw) { // the floor part solid, the part over the cut dashed, with its width (Meir, 28/12/2026)
          var cf = (p.w - p.fw) / p.w, cl0 = p.cd !== 'R', mx0 = cl0 ? ax + (bx - ax) * cf : bx - (bx - ax) * cf, my0 = cl0 ? ay + (by - ay) * cf : by - (by - ay) * cf;
          if (cl0) { line(ax + gx, ay + gy, mx0, my0, 'pg', gl * 0.45, S * 0.014 + ',' + S * 0.01); line(mx0, my0, bx - gx, by - gy, 'pg', gl); }
          else { line(ax + gx, ay + gy, mx0, my0, 'pg', gl); line(mx0, my0, bx - gx, by - gy, 'pg', gl * 0.45, S * 0.014 + ',' + S * 0.01); }
          var qx = cl0 ? (ax + mx0) / 2 : (mx0 + bx) / 2, qy = cl0 ? (ay + my0) / 2 : (my0 + by) / 2;
          text(qx + nx * (gl + fs * 0.9), qy + ny * (gl + fs * 0.9) + fs * 0.3, '+' + (p.w - p.fw), 'sm', fs * 0.7, k === 'b' ? 0 : (k === 'l' ? -90 : 90));
          text(k === 'b' ? (ax + bx) / 2 : lx, k === 'b' ? ly : (ay + by) / 2 + fs * 0.35, p.letter, 'plet'); return; }
        if (p.t === 'S') { line(ax + gx, ay + gy, bx - gx, by - gy, 'pg', gl); text(k === 'b' ? (ax + bx) / 2 : lx, k === 'b' ? ly : (ay + by) / 2 + fs * 0.35, p.letter, 'plet'); return; }
        if (p.t === 'L') {
          var oo = gl * 1.6, ov = sl * 0.18, sgn = p.hr ? 1 : -1;
          line(ax + gx, ay + gy, bx - gx, by - gy, 'pg', gl * 0.3, S * 0.012 + ',' + S * 0.012);
          var sx1 = ax + nx * oo - (sgn < 0 ? ux * ov : 0), sy1 = ay + ny * oo - (sgn < 0 ? uy * ov : 0), sx2 = bx + nx * oo + (sgn > 0 ? ux * ov : 0), sy2 = by + ny * oo + (sgn > 0 ? uy * ov : 0);
          line(sx1, sy1, sx2, sy2, 'pd', gl);
          var mx = (ax + bx) / 2 + nx * oo * 2.8, my = (ay + by) / 2 + ny * oo * 2.8, al = sl * 0.22, tx = mx + ux * al * sgn, ty = my + uy * al * sgn, hs = S * 0.025;
          line(mx - ux * al * sgn, my - uy * al * sgn, tx, ty, 'pd', S * 0.006);
          out.push('<path d="M' + r(tx) + ' ' + r(ty) + ' L' + r(tx - ux * hs * sgn + nx * hs * 0.6) + ' ' + r(ty - uy * hs * sgn + ny * hs * 0.6) + ' L' + r(tx - ux * hs * sgn - nx * hs * 0.6) + ' ' + r(ty - uy * hs * sgn - ny * hs * 0.6) + 'Z" class="pd"/>');
          text(k === 'b' ? (ax + bx) / 2 : lx + nx * oo * 2, k === 'b' ? ly + oo * 3 : (ay + by) / 2 + fs * 0.35, p.letter, 'plet');
          return;
        }
        // a hinged door: the hinge at the left end when the handle is on the right; drawn open outwards, with its swing
        var hx = p.hr ? ax + gx : bx - gx, hy = p.hr ? ay + gy : by - gy, ex = p.hr ? bx - gx : ax + gx, ey = p.hr ? by - gy : ay + gy, rr = Math.hypot(ex - hx, ey - hy);
        var open = p.hm ? 0.5 : 1, ox = hx + (nx * rr) * open + (ex - hx) * (1 - open), oy = hy + (ny * rr) * open + (ey - hy) * (1 - open);
        line(ax + gx, ay + gy, bx - gx, by - gy, 'pg', gl * 0.3, S * 0.012 + ',' + S * 0.012);
        if (p.hm) { // a harmonica leaf: half open, as a zigzag with its pair
          var mx2 = (hx + ex) / 2 + nx * rr * 0.35, my2 = (hy + ey) / 2 + ny * rr * 0.35;
          out.push('<polyline points="' + r(hx) + ',' + r(hy) + ' ' + r(mx2) + ',' + r(my2) + ' ' + r(ex) + ',' + r(ey) + '" class="pz" stroke-width="' + r(gl) + '"/>'); grow(mx2, my2);
          text(k === 'b' ? (hx + ex) / 2 : mx2 + nx * fs, k === 'b' ? my2 + fs * 1.2 : (hy + ey) / 2 + fs * 0.35, p.letter, 'plet');
          return;
        }
        // closed on its glass line, with a small mark of how it opens, as the measurer draws it (Meir, 30/12/2026): an arc across the
        // line with its arrow out, in, or both (90°), or a half circle out or in that comes back to the line (180°)
        var op = OPENS[p.op] ? p.op : 'b90', ux2 = (ex - hx) / (rr || 1), uy2 = (ey - hy) / (rr || 1), am = S * 0.06;
        var mc = [hx + (ex - hx) * 0.62, hy + (ey - hy) * 0.62];
        function head(tip, dx, dy) { var dl = Math.hypot(dx, dy) || 1, ex2 = dx / dl, ey2 = dy / dl, hh = am * 0.45;
          out.push('<path d="M' + r(tip[0]) + ' ' + r(tip[1]) + ' L' + r(tip[0] - ex2 * hh - ey2 * hh * 0.6) + ' ' + r(tip[1] - ey2 * hh + ex2 * hh * 0.6) + ' L' + r(tip[0] - ex2 * hh + ey2 * hh * 0.6) + ' ' + r(tip[1] - ey2 * hh - ex2 * hh * 0.6) + 'Z" class="pd"/>'); }
        if (op === 'o180' || op === 'i180') { var sg = op === 'o180' ? 1 : -1, q0 = [mc[0] - ux2 * am, mc[1] - uy2 * am], q1 = [mc[0] + ux2 * am, mc[1] + uy2 * am],
            c1 = [q0[0] + nx * sg * am * 1.5, q0[1] + ny * sg * am * 1.5], c2 = [q1[0] + nx * sg * am * 1.5, q1[1] + ny * sg * am * 1.5];
          out.push('<path d="M' + r(q0[0]) + ' ' + r(q0[1]) + ' C' + r(c1[0]) + ' ' + r(c1[1]) + ' ' + r(c2[0]) + ' ' + r(c2[1]) + ' ' + r(q1[0]) + ' ' + r(q1[1]) + '" class="pa" fill="none" stroke-width="' + r(S * 0.005) + '"/>');
          head(q1, q1[0] - c2[0], q1[1] - c2[1]); grow(c1[0], c1[1]); grow(c2[0], c2[1]);
        } else { var p0 = [mc[0] - nx * am, mc[1] - ny * am], p1 = [mc[0] + nx * am, mc[1] + ny * am], cq = [mc[0] - ux2 * am * 0.9, mc[1] - uy2 * am * 0.9];
          out.push('<path d="M' + r(p0[0]) + ' ' + r(p0[1]) + ' Q' + r(cq[0]) + ' ' + r(cq[1]) + ' ' + r(p1[0]) + ' ' + r(p1[1]) + '" class="pa" fill="none" stroke-width="' + r(S * 0.005) + '"/>');
          if (op !== 'i90') head(p1, p1[0] - cq[0], p1[1] - cq[1]); if (op !== 'o90') head(p0, p0[0] - cq[0], p0[1] - cq[1]); grow(p0[0], p0[1]); grow(p1[0], p1[1]); }
        // what it would reach when it opens outwards: kept for the warning on what stands outside, not drawn
        if (op !== 'i90' && op !== 'i180') swings.push({ h: [hx, hy], u: [ux2, uy2], n: [nx, ny], r: rr, letter: p.letter });
        var lp = [hx + (ex - hx) * 0.25, hy + (ey - hy) * 0.25];
        text(k === 'b' ? lp[0] : lp[0] + nx * (gl + fs * 0.9), k === 'b' ? lp[1] + ny * (gl + fs * 0.9) + fs * 0.35 : lp[1] + fs * 0.35, p.letter, 'plet');
      });
    });
    // support bars: from the middle of the panel into the shower, to the wall it is fixed to (90° straight, 45° slanted
    // towards the nearer side; to the glass: a short bar towards the other glass)
    ps.forEach(function (p) {
      var m = mids[p.i]; if (!p.sb || !m) return;
      var dx = -m.nx, dy = -m.ny;
      if (p.sb === 'c90') { // from the corner end of the glass, straight across to the opposite wall
        var ce0 = cornerEnd(p) === 'a' ? m.a : m.b, oe = ce0 === m.a ? m.b : m.a, ol = Math.hypot(oe[0] - ce0[0], oe[1] - ce0[1]) || 1, off = S * 0.035, tt = 1e9;
        // drawn just inside the glass line of the other side, so it is seen apart from that glass
        var ce = [ce0[0] + (oe[0] - ce0[0]) / ol * off, ce0[1] + (oe[1] - ce0[1]) / ol * off];
        if (dx > 0) tt = (W - ce[0]) / dx; if (dx < 0) tt = -ce[0] / dx; if (dy < 0) tt = Math.min(tt, -ce[1] / dy); if (dy > 0) tt = Math.min(tt, (D - ce[1]) / dy);
        line(ce[0], ce[1], ce[0] + dx * tt, ce[1] + dy * tt, 'psb', S * 0.008, S * 0.02 + ',' + S * 0.01); return; }
      if (p.sb === 'w45') { if (m.k === 'b') { dx = p.le === 'wall' && p.re !== 'wall' ? -1 : p.re === 'wall' && p.le !== 'wall' ? 1 : m.x < W / 2 ? -1 : 1; dy = -1; } else { dy = -1; } var nn = Math.hypot(dx, dy); dx /= nn; dy /= nn; }
      var t = 1e9; if (dx > 0) t = Math.min(t, (W - m.x) / dx); if (dx < 0) t = Math.min(t, -m.x / dx); if (dy < 0) t = Math.min(t, -m.y / dy); if (dy > 0) t = Math.min(t, (D - m.y) / dy);
      if (p.sb === 'g' || p.sb === 'gu') t = Math.min(t, S * 0.3);
      line(m.x, m.y, m.x + dx * t, m.y + dy * t, 'psb', S * 0.008, S * 0.02 + ',' + S * 0.01);
    });
    var mark = out.length, warns = fixtures(s, W, D, S, fs, sd, swings, out, line, text, grow, r, wall, wb);
    Array.prototype.splice.apply(out, [under, 0].concat(out.splice(mark)));
    (warns || []).forEach(function (w2, i) { text(W / 2, box[3] + fs * 1.1, '⚠ ' + w2, 'red', fs * 0.6); });
    // sizes: the front width under the front, the depth by a side, the height and thickness on top
    if (!strict) text(W / 2, box[3] + fs * 1.2, 'רוחב ' + (nums(s.bw)[0] || '?'), '');
    var dl = sd.l ? W + wb + fs * 1.1 : -wb - fs * 1.1;
    if (!strict) text(sd.l ? box[2] + fs * 0.9 : box[0] - fs * 0.9, D / 2, 'עומק ' + (nums(s.d)[0] || '?'), '', fs, sd.l ? 90 : -90); void dl;
    text(W / 2, -wb - fs * 0.5, 'קיר אחורי' + (s.h ? ' · גובה ' + s.h : ''), 'sm', fs * 0.8);
    // the red dot
    if (strict || dt.x || dt.y) { // the measurer always sees where X and Y are, with ? until he types them
      var cx = dt.dir === 'L' ? W - (dt.x || W) : (dt.x || W), cy = dt.y || D, wx = dt.dir === 'L' ? W : 0;
      line(wx, cy, cx, cy, 'pr', S * 0.004, S * 0.012 + ',' + S * 0.01);
      line(cx, 0, cx, cy, 'pr', S * 0.004, S * 0.012 + ',' + S * 0.01);
      var tx0 = strict ? nums(s.dx)[0] : dt.x - cB, ty0 = strict ? nums(s.dy)[0] : dt.y - cS;
      text((wx + cx) / 2, cy - fs * 0.45, 'X ' + (tx0 || '?') + (tx0 && cB ? ' +' + cB : ''), 'red', fs * 0.75);
      grow(cx + (dt.dir === 'L' ? fs * 3 : -fs * 3), cy / 2);
      // left to right whatever the page's direction: on a Hebrew page "start" flipped it onto the glass letter (Meir, 30/12/2026)
      out.push('<text x="' + r(cx + (dt.dir === 'L' ? fs * 0.3 : -fs * 0.3)) + '" y="' + r(cy / 2) + '" font-size="' + r(fs * 0.75) + '" text-anchor="' + (dt.dir === 'L' ? 'start' : 'end') + '" direction="ltr" class="red">Y ' + (ty0 || '?') + (ty0 && cS ? ' +' + cS : '') + '</text>');
      out.push('<circle cx="' + r(cx) + '" cy="' + r(cy) + '" r="' + r(S * 0.02) + '" class="pr"/>');
    }
    var pad = fs * 0.5, vb = [box[0] - pad, box[1] - pad, box[2] - box[0] + pad * 2, box[3] - box[1] + pad * 2].map(r);
    return '<svg class="shplan" xmlns="http://www.w3.org/2000/svg" viewBox="' + vb.join(' ') + '" role="img" aria-label="מבט על של המקלחון">' + out.join('') + '</svg>';
  }
  // ---------- the elevation (היטל), as the Designer's side view / manufacture report ----------
  // Every glass panel as seen from outside facing its side, unfolded in letter order: the left side, the front, the right side.
  // A panel shows its letter, width and height; a door its hinges and handle; a sliding door its arrow; a slope as the lowered
  // top corner on its side; a cut as the notch at the bottom. Drawn in mm (slopes are drawn larger so they can be seen).
  function elevSvg(s, strict) {
    s = s || {};
    var ps = panels(s); if (!ps.length) return '';
    var H = nums(s.h)[0] || 1900, tot = ps.reduce(function (a, p) { return a + (p.w || 500); }, 0), S = Math.max(H, tot);
    var fs = S / (strict ? 15 : 26), gapP = S * 0.012, out = [], cur = out, x = 0, groups = [], parts = [], geo = [], box = [0, -fs * 3, 0, H + fs * 1.3];
    function r(n) { return Math.round(n * 10) / 10; }
    function txt(x, y, t, cls, size, rot) { cur.push('<text x="' + r(x) + '" y="' + r(y) + '" font-size="' + r(size || fs) + '" text-anchor="middle"' + (cls ? ' class="' + cls + '"' : '') + (rot ? ' transform="rotate(' + rot + ' ' + r(x) + ' ' + r(y) + ')"' : '') + '>' + esc(t) + '</text>'); }
    function rect(x, y, w, h, cls) { cur.push('<rect x="' + r(x) + '" y="' + r(y) + '" width="' + r(w) + '" height="' + r(h) + '" class="' + cls + '"/>'); }
    function circ(x, y, rad, cls) { cur.push('<circle cx="' + r(x) + '" cy="' + r(y) + '" r="' + rad + '" class="' + cls + '"/>'); }
    // Seen from outside, standing in front of the shower (Meir, 21/12/2026). A corner shower is drawn folded at its corner, the corner
    // nearest, each side going back from it, as one looks at it; a front-only shower is flat.
    var side = null;
    ps.forEach(function (p, j) {
      if (p.side !== side) { side = p.side; groups.push({ k: side, x0: x, x1: x, js: [] }); }
      parts[j] = cur = []; groups[groups.length - 1].js.push(j);
      var w = p.w || 500, ph = p.h || (p.t === 'S' ? H : H - 15), x0 = x, x1 = x + w, top = 0, bot = ph;
      // a slope: the glass stays a rectangle; the typed width is the bottom, +2 makes the top wider (a triangle at the top corner),
      // −2 narrower (a triangle at the bottom corner) (Meir, 15 and 21/12/2026)
      if (p.sl) { var ta = fs * 0.8, tcx = p.sd === 'R' ? x1 : x0, tdx = p.sd === 'R' ? 1 : -1, ty = p.sl > 0 ? top : bot, tv = p.sl > 0 ? 1 : -1;
        cur.push('<path d="M' + r(tcx) + ' ' + r(ty) + ' L' + r(tcx + tdx * ta) + ' ' + r(ty) + ' L' + r(tcx) + ' ' + r(ty + tv * ta) + 'Z" class="eslope"/>'); }
      // a cut is a notch in the edge: at the bottom (over a toilet, a step) or higher up (into a soap niche: Meir, 28/12/2026)
      var qw = p.cw || (p.ch ? Math.min(w * 0.25, 250) : 0), qh = p.ch || (p.cw ? ph * 0.35 : 0); // a size not given: drawn at a guess, labelled "?"
      var pts = [[x0, top], [x1, top]], cut = qw && qh, cl = p.cd !== 'R', nt = bot - (p.cy || 0) - qh, nb = bot - (p.cy || 0);
      // the stage's slopes are a few mm: drawn larger so they show, the number beside them (as Meir writes them on the sketch)
      var ex = function (n) { return n ? (n > 0 ? 1 : -1) * fs * 0.7 : 0; }, en = ex(p.cn), es = ex(p.cs);
      if (cut && !cl) { pts.push([x1, nt - en], [x1 - qw, nt], [x1 - qw - es, nb]); if (p.cy) pts.push([x1, nb], [x1, bot]); } else pts.push([x1, bot]);
      if (cut && cl) { if (p.cy) pts.push([x0, bot], [x0, nb]); pts.push([x0 + qw + es, nb], [x0 + qw, nt], [x0, nt - en]); } else pts.push([x0, bot]);
      cur.push('<polygon points="' + pts.map(function (q) { return r(q[0]) + ',' + r(q[1]); }).join(' ') + '" class="' + (p.t === 'S' ? 'eg' : 'ed') + '"/>');
      // a cut, measured as in the Designer's manufacture report (Meir, 15/12/2026)
      if (cut) {
        var cf = fs * 0.72, cx0 = cl ? x0 : x1 - qw, cx1 = cl ? x0 + qw : x1, ctop = bot - (p.cy || 0) - qh, cbot = bot - (p.cy || 0);
        if (p.cy) { // a notch higher up: its width above it, its height beside its inner edge, its distance from the bottom under it
          txt((cx0 + cx1) / 2, ctop - cf * 0.35, String(p.cw || '?'), 'ew', cf);
          txt(cl ? cx1 + cf * 1.4 : cx0 - cf * 1.4, (ctop + cbot) / 2 + cf * 0.35, String(p.ch || '?'), 'ew', cf);
        } else {
          txt((cx0 + cx1) / 2, ctop + cf * 1.25, String(p.cw || '?'), 'ew', cf);
          txt(cl ? cx1 - cf * 0.55 : cx0 + cf * 1.05, (ctop + cbot) / 2, String(p.ch || '?'), 'ew', cf, -90);
        }
        if (p.cy) txt(cl ? x0 + cf * 1.0 : x1 - cf * 0.45, (cbot + bot) / 2, String(p.cy), 'ew', cf, -90); // from the bottom up to the notch
        if (p.cs) txt(cl ? cx1 + cf * 1.1 : cx0 - cf * 1.1, ctop + cf * 2.8, sgn(p.cs), 'ew', cf, 0); // the stage's front face
        if (p.cn) txt((cx0 + cx1) / 2, ctop - cf * 0.5 - Math.abs(en) / 2, sgn(p.cn), 'ew', cf); // the stage's top
        txt(cl ? x0 + cf * 1.0 : x1 - cf * 0.45, ctop / 2, p.ch ? String(Math.round(ctop)) : '?', 'ew', cf, -90);
      }
      var hgx = p.hr ? x0 : x1, hdx = p.hr ? x1 : x0, dir = p.hr ? 1 : -1;
      if (p.t === 'L') hdx = p.hr ? x0 : x1;
      if (p.t === 'L') {
        var ay = H * 0.12, al = w * 0.3, mx = (x0 + x1) / 2;
        cur.push('<line x1="' + r(mx - al * dir) + '" y1="' + r(ay) + '" x2="' + r(mx + al * dir) + '" y2="' + r(ay) + '" class="ear" stroke-width="' + r(S * 0.006) + '"/>');
        cur.push('<path d="M' + r(mx + al * dir) + ' ' + r(ay) + ' L' + r(mx + (al - fs * 0.7) * dir) + ' ' + r(ay - fs * 0.4) + ' L' + r(mx + (al - fs * 0.7) * dir) + ' ' + r(ay + fs * 0.4) + 'Z" class="ehd"/>');
      }
      txt((x0 + x1) / 2, -fs * 1.5, p.letter, 'plet', fs * 1.3);
      // the width under the glass (Meir, 21/12/2026); with a slope the top width (width + slope) above it as well
      var bw0 = strict && !p.manual ? 0 : p.w;
      if (cut && !p.cy) { // a cut at the bottom: the whole glass on top, the floor under the glass where it stands (Meir, 28/12/2026)
        txt((x0 + x1) / 2, -fs * 0.35, bw0 ? String(bw0 + (p.sl || 0)) : '?', 'ew', fs * 0.85);
        txt(cl ? (x0 + qw + x1) / 2 : (x0 + x1 - qw) / 2, bot + fs * 0.95, bw0 ? String(bw0 - p.cw - (p.cs || 0)) : '?', 'ew', fs * 0.85);
      } else {
        txt((x0 + x1) / 2, bot + fs * 0.95, String(bw0 || '?'), 'ew', fs * 0.85);
        if (p.sl && bw0) txt((x0 + x1) / 2, -fs * 0.35, String(bw0 + p.sl), 'ew', fs * 0.85);
      }
      var hx2 = (x0 + x1) / 2 + fs * 0.3; // the height in the middle, clear of the fittings on the edges
      txt(hx2, ph / 2, 'H ' + (strict && !p.hManual ? '?' : ph), 'ew', fs * 0.75, -90);
      geo[j] = { x0: x0, x1: x1, ph: ph, hgx: hgx, hdx: hdx, cut: cut, cw: qw, cl: cl, cTop: cut ? bot - (p.cy || 0) - qh : 0, cBot: cut ? bot - (p.cy || 0) : 0 };
      groups[groups.length - 1].x1 = x1;
      x = x1 + (j < ps.length - 1 && ps[j + 1].side === p.side ? gapP : 0); // at a corner the two sides meet: no gap
    });
    // ---- the fittings, as on Meir's sheet (21/12/2026), each drawn on the glass it is fixed to ----
    // hinge: a square at the edge, on both glasses it joins (on the door only when it hangs on a wall);
    // harmonica hinge: two small circles, one above the other, on both leaves; clamp to a wall: a half circle on the edge;
    // clamp glass to glass at a corner: a small circle on each glass; knob: a circle; long handle: a bar with a circle at each end;
    // towel bar: a line with a circle at each end; support bar: a short line up from the top (diagonal, or straight).
    function on(j) { cur = parts[j]; return geo[j]; }
    var dimsOut = false;
    function dash(pts) { cur.push('<polyline points="' + pts.map(function (q) { return r(q[0]) + ',' + r(q[1]); }).join(' ') + '" class="edash"/>'); }
    function sq(g, ex, y, inw) { rect(inw > 0 ? ex : ex - 50, y, 50, 60, 'ehq'); }
    function cmark(ex, y, inw) { cur.push('<path d="M' + r(ex) + ' ' + r(y) + ' A30 30 0 0 ' + (inw > 0 ? 1 : 0) + ' ' + r(ex) + ' ' + r(y + 60) + '" class="emk"/>'); }
    function hm2(ex, y, inw) { circ(ex + inw * 30, y + 8, 16, 'emk'); circ(ex + inw * 30, y + 52, 16, 'emk'); }
    function bar(cx, y, half) { cur.push('<line x1="' + r(cx - half) + '" y1="' + r(y) + '" x2="' + r(cx + half) + '" y2="' + r(y) + '" class="ebar"/>'); circ(cx - half, y, 18, 'emk'); circ(cx + half, y, 18, 'emk'); }
    // a clamp that falls in a cut on its side: with the cut at the bottom it stays at its height, on the cut's inner edge, as in the
    // Designer (Meir, 21/12/2026: 215 from the bottom, not from the cut); a cut higher up moves it just above the cut
    function onCutAt(g, y, ex) { return g.cut && (ex === g.x0) === g.cl && y + 60 > g.cTop && y < g.cBot; }
    function clampX(g, y, ex, p) { return onCutAt(g, y, ex) && !p.cy ? (g.cl ? g.x0 + g.cw : g.x1 - g.cw) : ex; }
    function clear(g, y, ex, p) { return onCutAt(g, y, ex) && p.cy ? Math.max(0, g.cTop - 160) : y; }
    ps.forEach(function (p, j) {
      // the standard places (hinges 200 / 200, clamps 200 / 215), or where the measurer moved them (Meir, 21/12/2026)
      // the handle 945 from the door's bottom, or where the measurer moved it (Meir, 21/12/2026)
      var g = on(j), ys = [p.ft || 200, g.ph - (p.fb || 200) - 60], hy = g.ph - (p.hh || 945);
      if (p.t === 'D') {
        var nj = p.hr ? j - 1 : j + 1, nb = ps[nj], pair = p.hm && nb && nb.hm, inw = p.hr ? 1 : -1;
        ys.forEach(function (y) {
          cur = parts[j]; if (pair) hm2(g.hgx, y, inw); else sq(g, g.hgx, y, inw);
          if (nb) { var ng = on(nj), ex = p.hr ? ng.x1 : ng.x0; if (pair) hm2(ex, y, -inw); else sq(ng, ex, y, -inw); }
        });
        cur = parts[j];
        if (p.hm) { if (pair) { circ(g.x0 + 60, hy, 30, 'ehd'); circ(g.x1 - 60, hy, 30, 'ehd'); } } // a harmonica: two knobs on the leaf that opens, none on the one on the wall
        else if (p.hd === 'h') bar((g.x0 + g.x1) / 2, hy, Math.min(255, (g.x1 - g.x0) / 2 - 60));
        else if (p.hd === 's') { var sx = g.hdx - (g.hdx === g.x1 ? 1 : -1) * 60; rect(sx - 10, hy - 115, 20, 230, 'ebarr'); circ(sx, hy - 115, 18, 'emk'); circ(sx, hy + 115, 18, 'emk'); }
        else circ(g.hdx - (g.hdx === g.x1 ? 1 : -1) * 60, hy, 30, 'ehd');
      }
      if (p.t === 'L') circ(g.hdx - (g.hdx === g.x1 ? 1 : -1) * 60, hy, 30, 'ehd');
      // a moved handle: a dashed line from it down to the bottom of the door, its height beside it
      if (p.hh) { cur = parts[j]; dimsOut = true; var hxs = g.hdx === g.x1 ? 1 : -1, kx = p.hm ? g.x0 + 60 : g.hdx - hxs * 60, lx2 = kx - hxs * fs * 0.9;
        dash([[kx, hy], [lx2, hy], [lx2, g.ph]]); txt(lx2 - hxs * fs * 0.9, (hy + g.ph) / 2 + fs * 0.25, String(p.hh), 'ew', fs * 0.7); }
      // a moved clamp or hinge: a dashed line from it out of the glass and along to the top or the bottom, its distance beside the line
      // (Meir, 21/12/2026: as he drew it), never a number on the glass
      if ((p.t === 'D' || p.t === 'S') && (p.ft || p.fb)) { cur = parts[j]; dimsOut = true;
        var ex2 = p.t === 'D' ? g.hgx : (p.re === 'wall' && p.le !== 'wall' ? g.x1 : g.x0), iw = ex2 === g.x0 ? 1 : -1;
        var dn = p.t === 'D' && ps[p.hr ? j - 1 : j + 1], ow = dn ? iw : -iw, lx = ex2 + ow * fs * 1.1;
        if (p.ft) { var yt = p.ft + 30; dash([[ex2, yt], [lx, yt], [lx, 0]]); txt(lx + ow * fs * 0.9, yt / 2 + fs * 0.25, String(p.ft), 'ew', fs * 0.7); }
        if (p.fb) { var yb = g.ph - p.fb - 30, xb = p.t === 'S' ? clampX(g, yb - 30, ex2, p) : ex2; dash([[xb, yb], [lx, yb], [lx, g.ph]]); txt(lx + ow * fs * 0.9, (yb + g.ph) / 2 + fs * 0.25, String(p.fb), 'ew', fs * 0.7); } }
      if (p.t === 'S') {
        if (p.cl) {
          var edges = [];
          if (p.le) edges.push([g.x0, p.le, 1]); if (p.re) edges.push([g.x1, p.re, -1]); if (!edges.length) edges.push([g.x0, p.cl === 'g' ? 'glass' : 'wall', 1]);
          edges.forEach(function (e) { [p.ft || 200, g.ph - (p.fb || 215) - 60].forEach(function (y, i) { var ex = clampX(g, y, e[0], p); y = clear(g, y, e[0], p);
            var c180 = p.ct === '180' || (p.ct === '180t' && i === 0) || (p.ct === '180b' && i === 1);
            if (e[1] === 'glass') circ(ex + e[2] * 40, y + 30, 18, 'emk');
            else if (c180) cur.push('<ellipse cx="' + r(ex) + '" cy="' + r(y + 30) + '" rx="42" ry="26" class="emk"/>'); // 180°: half on the glass, half outside
            else cmark(ex, y, e[2]); }); });
        }
        if (p.tw) bar((g.x0 + g.x1) / 2, hy, Math.min(255, (g.x1 - g.x0) / 2 - 60));
        if (p.sb === 'c90') { // over the side across the corner, along its top, from the corner to the wall, with its fixings at both ends
          var tk = p.side !== 'b' ? 'b' : cornerEnd(p) === 'a' ? 'l' : 'r', g2 = groups.filter(function (q) { return q.k === tk; })[0];
          if (g2) { cur = parts[g2.js[0]]; cur.push('<line x1="' + r(g2.x0) + '" y1="-90" x2="' + r(g2.x1) + '" y2="-90" class="esb2"/>'); circ(g2.x0, -90, 22, 'emk'); circ(g2.x1, -90, 22, 'emk'); cur = parts[j]; }
        } else if (p.sb) { // the support bar, shown on the elevation too, leaning towards the wall it goes to, never into the air (Meir, 21/12/2026)
          var wr = p.re === 'wall' && p.le !== 'wall', bx = wr ? g.x1 - (g.x1 - g.x0) * 0.25 : g.x0 + (g.x1 - g.x0) * 0.25, bl = 150;
          cur.push('<line x1="' + r(bx) + '" y1="0" x2="' + r(p.sb === 'w90' ? bx : bx + (wr ? bl : -bl)) + '" y2="' + r(-bl) + '" class="esb2"/>'); }
      }
    });
    cur = out;
    // ---- each side as a group; at a corner the side left of it goes back to the left, the one right of it back to the right ----
    var k = 0.18, xc = groups.length > 1 ? groups[1].x0 : null, rise = 0;
    groups.forEach(function (g, gi) {
      var inner = []; cur = inner;
      g.js.forEach(function (j) { inner.push(parts[j].join('')); });
      inner.push('<line x1="' + r(g.x0) + '" y1="' + r(H) + '" x2="' + r(g.x1) + '" y2="' + r(H) + '" class="efl" stroke-width="' + r(S * 0.004) + '"/>');
      // no side names under the drawing (Meir, 21/12/2026)
      var tr = '';
      if (xc != null) { var left = gi === 0, kk = left ? k : -k; tr = ' transform="matrix(1 ' + kk + ' 0 1 0 ' + r(-kk * xc) + ')"'; rise = Math.max(rise, k * (left ? xc - g.x0 : g.x1 - xc)); }
      out.push('<g' + tr + '>' + inner.join('') + '</g>');
    });
    cur = out;
    box[2] = x; box[1] -= rise;
    if (strict) { txt(x + fs * 1.1, H / 2 - (xc != null ? k * (x - xc) : 0), 'H ' + (nums(s.h)[0] || '?'), 'red', fs, -90); box[2] = x + fs * 1.5; }
    var pad = fs * 0.8 + (dimsOut ? fs * 2.2 : 0), vb = [box[0] - pad - fs, box[1] - pad, box[2] - box[0] + pad * 2 + fs * 2, box[3] - box[1] + pad * 2].map(r);
    return '<svg class="shelev" xmlns="http://www.w3.org/2000/svg" viewBox="' + vb.join(' ') + '" role="img" aria-label="היטל המקלחון מבחוץ">' + out.join('') + '</svg>';
  }
  // a size under 300 looks like cm: every size here is in mm (the elevation and the glass go wrong otherwise)
  function unitWarn(s) {
    var bad = ['bw', 'd', 'h', 'dx', 'dy'].filter(function (k) { var v = nums(s && s[k])[0]; return v > 0 && v < 300; });
    return bad.length ? 'נראה שחלק מהמידות בס"מ. כל המידות כאן במ"מ (למשל 1600 ולא 160, 1900 ולא 190).' : '';
  }
  var PLAN_LEGEND = ''; // the legend was removed (Meir, 14/12/2026: not needed)
  // structures as the office writes them in the measuring calendar; free text is allowed too
  var STRUCT = ['חזית קבוע ודלת', 'חזית 2 קבועים ודלת', 'חזית קבוע ו-2 דלתות', 'חזית הזזה', 'חזית הזזה מסילה מוסתרת', 'פינתי קבוע ודלת', 'פינתי 2 קבועים 2 דלתות',
    'פינתי 2 דלתות הרמוניקה', 'פינתי קבוע ודלת מתקפלת', 'אמבטיון קבוע ודלת', 'אמבטיון 2 קבועים 2 דלתות', 'דופן קבועה', 'דלת הרמוניקה'];

  // The stages Meir approved on 10/12/2026. t = target in working days (a first guess; the contract promises 21 working days).
  // roles = who presses the button that closes the stage (an admin always may). 'measurer' is Eli.
  var STAGES = [
    { k: 'wSched',     n: 'תיאום מדידה',      loc: 'm', who: 'משרד',          roles: ['office'],                t: 3, done: 'המדידה נקבעה' },
    // only Eli closes this stage, from the measuring form on the tablet (Meir, 10/12/2026): the office has no button here
    { k: 'wMeasure',   n: 'ממתין למדידה',     loc: 'm', who: 'המודד',           roles: [],                        t: 2, done: 'המדידה בוצעה',
      hint: 'ממתין למודד. ההזמנה חוזרת למשרד רק כשהמודד ממלא את טופס המדידה בטאבלט ושומר.' },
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
  // oi: the shower's place in the saved order, so editing keeps each row with its own measurement whatever is removed
  function rowHtml(s, oi) {
    s = s || {};
    return '<div class="shrow"' + (oi != null ? ' data-oi="' + oi + '"' : '') + '>' +
      '<label>חדר<input data-f="room" autocomplete="off" placeholder="למשל: הורים" value="' + esc(s.room) + '"></label>' +
      '<label>צבע פרזול' + (openTxt(s, 'finish') ? ' <b class="chip hold">' + esc(openTxt(s, 'finish').replace('פרזול: ', '')) + '</b>' : '') + '<select data-f="finish">' + keepOpts(FINISH, s.finish, 'בחירה') + '</select></label>' +
      '<label>סוג זכוכית' + (openTxt(s, 'glass') ? ' <b class="chip hold">' + esc(openTxt(s, 'glass').replace('זכוכית: ', '')) + '</b>' : '') + '<select data-f="glass">' + keepOpts(GLASS, s.glass, 'בחירה') + '</select></label>' +
      // the thickness per shower (Meir, 30/12/2026); an order from before shows its one thickness
      '<label>עובי זכוכית<select data-f="thick">' + pairOpts(THICK, s.thick || rowThick || '8') + '</select></label>' +
      '<label>ציפוי ננו<select data-f="nano">' + pairOpts(NANO, nanoOf(s)) + '</select></label>' +
      sizeFields(s, 'data-f') +
      '<button class="btn small danger" type="button" data-shdel="1">הסרה</button></div>';
  }
  var rowThick = '';
  function rowsHtml(list, thick) {
    rowThick = thick || '';
    var real = !!(list && list.length); list = real ? list : [{}];
    return '<div class="shbox"><h3>המקלחונים בהזמנה</h3><div id="shRows">' + list.map(function (s, i) { return rowHtml(s, real ? i : null); }).join('') + '</div>' +
      '<div class="row"><button class="btn small" type="button" data-shadd="1">+ עוד מקלחון</button><span class="who">מה שידוע עכשיו: מבנה ומידות במ"מ, כמו ב-Designer. את המידות המדויקות המודד מוסיף במדידה.</span></div>' +
      '</div>';
  }
  function readRows(box) {
    var out = [];
    (box ? box.querySelectorAll('.shrow') : []).forEach(function (r) {
      var s = {}; r.querySelectorAll('[data-f]').forEach(function (el) { var v = el.value.trim().slice(0, 80); if (v) s[el.dataset.f] = v; });
      if (s.mir) s.mir = true; if (s.tpl) syncSides(s);
      if (s.glass) s.glassOpen = null; if (s.finish) s.finishOpen = null; // the office closed the customer's choice
      if (Object.keys(s).length) { if (r.dataset.oi != null) Object.defineProperty(s, '_oi', { value: +r.dataset.oi }); out.push(s); }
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
  var DEFAULT_MEASURER = 'אלי';
  var COLLECT = [['eli', 'המודד גובה מהלקוח'], ['none', 'בלי תשלום']];
  var PAYWAY = ['מזומן', 'אשראי', 'העברה / ביט', 'לא שילם'];
  function formHtml(o, v, h, agentSel) {
    var m = v('measure') || {}, g = v('glass') || {}, ins = v('inst') || {};
    var x = h.fInp('nNum', 'מס\' הזמנה / רכש (לא חובה, אפשר להוסיף אחר כך)', v('num')) +
      h.fInp('nStore', 'חנות (לא חובה)', v('store')) + h.fInp('nCust', 'לקוח', v('customer')) +
      h.fInp('nPhone', 'טלפון הלקוח (נייד, 05XXXXXXXX)', v('phone'), ' inputmode="tel" dir="ltr" maxlength="16" placeholder="05XXXXXXXX"') +
      h.fInp('nCity', 'עיר', v('city')) + h.fInp('nAddr', 'כתובת (רחוב, קומה, דירה)', v('address')) + agentSel +
      
      '<div class="shbox"><h3>המדידה</h3><div class="grid">' +
      h.fInp('nMDate', 'תאריך', m.date, ' type="date"') + h.fInp('nMTime', 'שעה (לא חובה, המודד מתאם)', m.time, ' type="time"') +
      // Eli measures almost always (Meir, 21/12/2026): a new order starts with him; the office can write someone else
      h.fInp('nMeasurer', 'מודד', o ? v('measurer') || '' : v('measurer') || DEFAULT_MEASURER) +
      h.fInp('nFee', 'דמי מדידה (₪)', m.fee != null && m.fee !== '' ? String(m.fee) : '150', ' inputmode="numeric"') + h.fSel('nCollect', 'גבייה', COLLECT, m.collect || 'eli') +
      '<label class="wide" for="nMNotes">הערות למודד (חניה, כניסה, מה לבדוק)<textarea id="nMNotes" rows="2">' + esc(m.notes || '') + '</textarea></label></div></div>' +
      rowsHtml(v('showers'), v('thick'));
    // details that are filled in along the way; in a new order they come later, from the stage buttons
    if (o) x += '<div class="shbox"><h3>בהמשך הדרך</h3><div class="grid">' +
      h.fInp('nPdf', 'קישור לטופס המדידה (PDF)', v('measurePdf'), ' type="url" dir="ltr"') +
      h.fInp('nGSup', 'מפעל החיסום', g.supplier) + h.fInp('nGRef', 'מס\' הזמנה אצל המפעל', g.ref) + h.fInp('nGEta', 'זכוכית צפויה', g.eta, ' type="date"') +
      h.fInp('nIDate', 'מועד הרכבה', ins.date, ' type="date"') + h.fInp('nIWho', 'מרכיב', ins.who) + '</div></div>';
    return x;
  }
  function formValues(val, o) {
    var fee = parseInt(val('nFee'), 10);
    var d = { kind: 'shower', city: val('nCity'), address: val('nAddr'), measurer: val('nMeasurer'),
      measure: Object.assign({}, (o && o.measure) || {}, { date: val('nMDate'), time: val('nMTime'), fee: isNaN(fee) ? '' : fee, collect: val('nCollect') || 'eli', notes: val('nMNotes').slice(0, 500) }),
      showers: readRows(document.getElementById('shRows')) };
    d.thick = (d.showers[0] || {}).thick || '8';
    if (o) {
      // the office's rows hold only what the order form shows: keep everything the measurer recorded (panels, red dot, photos…)
      // each row with its own saved shower (by data-oi), not by position: removing the 2nd of 4 must not move the 3rd's measurement
      // onto it (Meir, 28/12/2026). A removed shower goes with what the store sold for it and with the measured count.
      var old0 = o.showers || [], ord0 = (o.ordered && o.ordered.showers) || null, n0 = o.form && o.form.n != null ? o.form.n : old0.length;
      var kept = d.showers.map(function (s) { return s._oi; }).filter(function (k) { return k != null && old0[k]; });
      var old = kept.map(function (k) { return old0[k]; });
      d.showers = d.showers.map(function (s) { return s._oi != null && old0[s._oi] ? Object.assign({}, old0[s._oi], s) : s; });
      if (kept.length < old0.length) {
        if (ord0) d.ordered = { showers: kept.map(function (k) { return ord0[k] || null; }), at: (o.ordered && o.ordered.at) || '' };
        if (o.form) d.form = Object.assign({}, o.form, { n: kept.filter(function (k) { return k < n0; }).length });
        o = Object.assign({}, o, { ordered: d.ordered || o.ordered, form: d.form || o.form });
      }
      // a shower added after the measurement: the whole order goes back to be measured (Meir, 21/12/2026); the new shower counts
      // as ordered (not "added in the measurement"), and the customer signs again for it
      var measured = o.form && !o.form.draft && ['wSched', 'wMeasure', 'delivered'].indexOf(o.stage) < 0, n = o.form && o.form.n != null ? o.form.n : old.length;
      if (measured && d.showers.length > n && ctx) {
        var ev = ctx.event('wSched', 'נוסף מקלחון אחרי המדידה: ההזמנה חוזרת למדידה');
        d.stage = 'wSched'; d.stageAt = ev.at; d.hold = null; d.history = (o.history || []).concat([ev]);
        var ord = ((o.ordered && o.ordered.showers) || []).slice(0, n); while (ord.length < n) ord.push(null);
        d.ordered = { showers: ord.concat(d.showers.slice(n).map(function (s) { var x = Object.assign({}, s); delete x.sketch; delete x.photos; return x; })), at: ev.at };
        if (o.sign) { d.signs = (o.signs || []).concat([o.sign]); d.sign = null; }
        d.wlink = null; d.measure.date = ''; d.measure.time = '';
        d.form = Object.assign({}, o.form, { n: n }); // the showers from here on are not measured yet
      }
      d.measurePdf = http(val('nPdf'));
      d.glass = Object.assign({}, o.glass || {}, { supplier: val('nGSup'), ref: val('nGRef'), eta: val('nGEta') });
      d.inst = Object.assign({}, o.inst || {}, { date: val('nIDate'), who: val('nIWho') });
    }
    return d;
  }

  // ---------- ordered vs measured: by what the store sells, not by every millimetre (Meir, 14/12/2026) ----------
  // What the store wrote is a general size; the measurement is the only truth. So the drawings, the card's lines and the PDF
  // show the measurement alone, and what the store sold is kept apart (o.ordered, shown in its own box on the card).
  // The order and the measurement are compared the way the store charges, by the digital catalog (catalog.mtibath.co.il,
  // shared/catalog-data.js): the model, the catalog size step (width, the depth in a corner model, the height; rounded down),
  // the glass, the hardware colour, nano, cuts and accessories. Only a change there is a change to tell the store about.
  // The catalog's own file is loaded, never copied: a price changed in the catalog is changed here too.
  var CAT_URL = 'https://catalog.mtibath.co.il/shared/catalog-data.js', catState = '';
  function cat() { try { return typeof CATALOG_DATA !== 'undefined' && typeof showerRetailPrice === 'function' ? CATALOG_DATA : null; } catch (e) { return null; } }
  function loadCatalog() {
    if (cat() || catState) return; catState = 'loading';
    var sc = document.createElement('script'); sc.src = CAT_URL + '?d=' + new Date().toISOString().slice(0, 10);
    sc.onload = function () { catState = 'ok'; if (ctx && ctx.render) ctx.render(); }; sc.onerror = function () { catState = 'err'; };
    document.head.appendChild(sc);
  }
  // a size in mm into the catalog's step (cm), rounded down; below the first step it is the first step
  function stepDown(list, mm) { if (!mm || !list || !list.length) return null; var cm = mm / 10, best = null; list.forEach(function (w) { if (w <= cm + 0.001) best = w; }); return best != null ? best : list[0]; }
  function stepOf(n, mm) { return mm ? Math.floor(mm / 10 / n) * n : null; } // without the catalog: 5 cm steps (10 for the height)
  // { model, w1, w2, h (cm, catalog steps), price, install, out: size outside the catalog's range } or null when it cannot be priced
  function priceOf(s, thick) {
    var t = tplOf(s); if (!t || !/^\d+$/.test(t.k)) return null;
    var dt = dotOf(s), ps0 = panels(s), wmm = (dt.x || nums(s.bw)[0]) + cutAdd(s, 'b', ps0), dmm = (dt.y || nums(s.d)[0]) + Math.max(cutAdd(s, 'l', ps0), cutAdd(s, 'r', ps0)), hmm = nums(s.h)[0], C = cat();
    var corner = !!(t.l || t.r), r = { k: t.k };
    if (!C) { r.w1 = stepOf(5, wmm); r.w2 = corner ? stepOf(5, dmm) : 0; r.h = stepOf(10, hmm); return r; }
    var model = null; C.models.forEach(function (m) { if (m.id === t.k) model = m; }); if (!model) return r;
    var cg = null; C.categories.forEach(function (c) { if (c.name === model.cat) cg = c; }); corner = !!(cg && cg.isCorner);
    var hl = typeof SHOWER_HEIGHTS !== 'undefined' ? SHOWER_HEIGHTS : [140, 150, 160, 170, 180, 190, 200, 210, 220, 230, 240, 250, 260];
    r.w1 = stepDown(model.widths, wmm); r.w2 = corner ? stepDown(model.depths || model.widths, dmm) : 0; r.h = stepDown(hl, hmm);
    var ws = model.widths, ds = model.depths || model.widths;
    r.out = (wmm && (wmm / 10 > ws[ws.length - 1] + 4.9 || wmm / 10 < ws[0])) || (corner && dmm && (dmm / 10 > ds[ds.length - 1] + 4.9 || dmm / 10 < ds[0])) ? true : false;
    var color = null, glass = null, gl = thick === '10' && typeof GLASSES_10MM !== 'undefined' ? GLASSES_10MM : C.glasses;
    C.colors.forEach(function (c) { if (canon(c.name) === canon(s.finish)) color = c; });
    gl.forEach(function (g) { if (canon(g.name) === canon(s.glass)) glass = g; });
    if (!r.w1 || !r.h || (corner && !r.w2) || !color || !glass) return r;
    var ps = panels(s), cuts = ps.filter(function (p) { return p.cw && p.ch; }).length;
    var acc = ps.filter(function (p) { return p.tw || p.hd === 'h' || p.hd === 's'; }).length; // towel bars and long handles, 50 each in the catalog
    r.cuts = Math.min(cuts, 2); r.acc = acc;
    r.price = showerRetailPrice({ model: model, width1: r.w1, width2: r.w2, height: r.h, color: color, glassCostPerM2: glass.cost,
      nano: nanoOf(s) ? 150 : 0, cut: Math.min(cuts, 2) * 50, accessory: acc * 50 * color.mult });
    r.install = typeof showerInstall === 'function' ? showerInstall(model, r.w1, r.w2, r.h).price : null;
    return r;
  }
  function sizeTxt(p) { return p ? [p.w1 ? 'רוחב ' + p.w1 : '', p.w2 ? 'עומק ' + p.w2 : '', p.h ? 'גובה ' + p.h : ''].filter(Boolean).join(' · ') + ' ס"מ' : ''; }
  function nis(n) { return Math.round(n).toLocaleString('he-IL') + ' ₪'; }
  // rows[i]: { i, a (ordered), b (measured), added, removed, why: [what changed for the store], pa, pb (priceOf), dp (price difference) }
  function diffShowers(ordered, measured, thick) {
    var out = { rows: [], material: false, lines: [] }; if (!ordered) return out;
    var n = Math.max(ordered.length, measured.length);
    for (var i = 0; i < n; i++) {
      var a = ordered[i], b = measured[i], row = { i: i, a: a, b: b, why: [] };
      if (!a) { row.added = true; out.material = true; out.lines.push('מקלחון ' + (i + 1) + ' נוסף במדידה'); out.rows.push(row); continue; }
      if (!b) { row.removed = true; out.material = true; out.lines.push('מקלחון ' + (i + 1) + ' (' + (a.room || a.struct || '') + ') ירד'); out.rows.push(row); continue; }
      var ta = tplOf(a), tb = tplOf(b);
      if (ta && tb && ta.k !== tb.k) row.why.push('דגם ' + (/^\d+$/.test(ta.k) ? 'MTI-' + ta.k : ta.n) + ' ← ' + (/^\d+$/.test(tb.k) ? 'MTI-' + tb.k : tb.n));
      else if (!ta && a.struct && String(a.struct).trim() !== String(b.struct || '').trim()) row.why.push('מבנה: ' + a.struct + ' ← ' + (b.struct || ''));
      if (a.glass && !b.glassOpen && canon(a.glass) !== canon(b.glass)) row.why.push('זכוכית ' + canon(a.glass) + ' ← ' + (canon(b.glass) || 'ריק'));
      if (a.finish && !b.finishOpen && canon(a.finish) !== canon(b.finish)) row.why.push('פרזול ' + canon(a.finish) + ' ← ' + (canon(b.finish) || 'ריק'));
      if (nanoOf(a) !== nanoOf(b)) row.why.push('ננו: ' + (nanoName(a) || 'ללא') + ' ← ' + (nanoName(b) || 'ללא'));
      var pa = priceOf(a, a.thick || thick), pb = priceOf(b, b.thick || thick); row.pa = pa; row.pb = pb;
      if (pa && pb) {
        if (pa.w1 && pb.w1 && pa.w1 !== pb.w1) row.why.push('רוחב בקטלוג ' + pa.w1 + ' ← ' + pb.w1);
        if (pa.w2 && pb.w2 && pa.w2 !== pb.w2) row.why.push('עומק בקטלוג ' + pa.w2 + ' ← ' + pb.w2);
        if (pa.h && pb.h && pa.h !== pb.h) row.why.push('גובה בקטלוג ' + pa.h + ' ← ' + pb.h);
        if (pb.out) row.why.push('מידה מחוץ לטווח הדגם בקטלוג');
        if (pa.cuts != null && pb.cuts != null && pa.cuts !== pb.cuts) row.why.push('חיתוכים ' + pa.cuts + ' ← ' + pb.cuts);
        if (pa.acc != null && pb.acc != null && pa.acc !== pb.acc) row.why.push('מתלה מגבת / ידית מוארכת ' + pa.acc + ' ← ' + pb.acc);
        if (pa.price != null && pb.price != null && pa.price !== pb.price) row.dp = pb.price - pa.price;
      }
      // the price decides what counts as a change, but no price is shown anywhere (Meir, 14/12/2026): only what changed
      if (row.dp && !row.why.length) row.why.push('שינוי בפרטים שקובעים מחיר');
      if (row.why.length) { out.material = true; out.lines.push('מקלחון ' + (i + 1) + ': ' + row.why.join(', ')); }
      out.rows.push(row);
    }
    return out;
  }
  // ---------- a measurement changed after it was finished (Meir, 28/12/2026) ----------
  // Before the glass is ordered the measurer may correct it himself: what changed is listed on the card, the customer's signature
  // falls and he approves again by WhatsApp. Once the glass is ordered the form is locked to him: he only passes on the request.
  var EDITABLE = ['wNotClosed', 'wApprove', 'wGlass'], AFTER = ['wNotClosed', 'wApprove', 'wGlass', 'wHw', 'wGlassIn', 'wInstSched', 'wInstall'];
  function measured(o) { return !!(o && o.form && !o.form.draft && AFTER.indexOf(o.stage) > -1); }
  function editable(o) { return measured(o) && EDITABLE.indexOf(o.stage) > -1; }
  function measDiff(a, b) {
    var out = [], n = Math.max(a.length, b.length);
    for (var i = 0; i < n; i++) {
      var x = a[i], y = b[i], name = ((y || x || {}).room || 'מקלחון ' + (i + 1));
      if (!x) { out.push(name + ': נוסף'); continue; } if (!y) { out.push(name + ': ירד'); continue; }
      var f = [];
      if (tplName(x) !== tplName(y)) f.push('דגם ' + (tplName(x) || '—') + ' ← ' + (tplName(y) || '—'));
      [['dx', 'X'], ['dy', 'Y'], ['h', 'H']].forEach(function (k) { if (String(x[k[0]] || '') !== String(y[k[0]] || '')) f.push(k[1] + ' ' + (x[k[0]] || '—') + ' ← ' + (y[k[0]] || '—')); });
      [['זכוכית', glassTxt], ['עובי', function (z) { return z.thick ? z.thick + ' מ"מ' : ''; }], ['פרזול', finishTxt], ['ננו', nanoName]].forEach(function (k) { var u = k[1](x) || '—', v = k[1](y) || '—'; if (u !== v) f.push(k[0] + ': ' + u.replace(/^פרזול /, '') + ' ← ' + v.replace(/^פרזול /, '')); });
      var pa = panels(x), pb = panels(y);
      pb.forEach(function (q, j) { var p = pa[j]; if (!p) return;
        var A = panelText(p).split(' · ').slice(1), B = panelText(q).split(' · ').slice(1);
        var rm = A.filter(function (s) { return B.indexOf(s) < 0; }), ad = B.filter(function (s) { return A.indexOf(s) < 0; });
        if (rm.length || ad.length) f.push(q.letter + ': ' + (rm.join(', ') || '—') + ' ← ' + (ad.join(', ') || '—')); });
      if ((x.sketch || '') !== (y.sketch || '')) f.push('השרטוט הידני עודכן');
      if ((x.notes || '') !== (y.notes || '')) f.push('הערות למתקין: ' + (y.notes || '—'));
      if (f.length) out.push(name + ': ' + f.join(' · '));
    }
    return out;
  }
  function measChgHtml(o) {
    var h = '', mc = o.measChg, isOff = ctx && ctx.isOffice();
    if (mc && mc.lines && mc.lines.length) h += '<div class="alert' + (mc.seen ? ' ap-ok' : '') + '"><strong>שונה אחרי המדידה · ' + esc(mc.byName || '') + (ctx ? ' · ' + ctx.fmt(mc.at) : '') + '</strong><ul>' +
      mc.lines.map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('') + '</ul>' +
      (mc.seen ? '<div class="who">המשרד ראה · ' + esc(mc.seen.byName || '') + '</div>' : isOff ? '<div class="row"><button class="btn small primary" type="button" data-wmcseen="' + esc(o.id) + '">ראיתי</button></div>' : '') + '</div>';
    (o.chgReqs || []).forEach(function (r, i) { if (r.done) return;
      h += '<div class="alert bad"><strong>הלקוח מבקש שינוי (אחרי הזמנת הזכוכית) · ' + esc(r.byName || '') + (ctx ? ' · ' + ctx.fmt(r.at) : '') + '</strong><div>' + esc(r.note) + '</div>' +
        (isOff ? '<div class="row"><button class="btn small primary" type="button" data-wcrdone="' + esc(o.id) + '" data-i="' + i + '">טופל</button></div>' : '') + '</div>'; });
    return h;
  }
  // a hand sketch the measurer sent to be converted (Meir, 28/12/2026), until the shower is measured in full
  function convWait(o) { return o.stage !== 'delivered' && (o.showers || []).some(function (s) { return s.conv && s.conv.status === 'pending'; }); }
  function openReqs(o) { return (o.chgReqs || []).filter(function (r) { return !r.done; }).length; }
  // one shower's line on the card: the measurement only
  function shLine(s) {
    return [s.struct, dimsText(s), s.tpl && (s.dx || s.dy) ? 'נקודה אדומה: ' + dotText(s) : '', glassTxt(s), s.thick ? s.thick + ' מ"מ' : '', finishTxt(s), nanoName(s)].filter(Boolean).map(esc).join(' · ');
  }
  // the card's separate box: what the store sold, and what it comes to by the catalog against the measurement
  function orderBox(o) {
    var ord = o.ordered && o.ordered.showers; if (!ord || !ord.length) return '';
    var df = diffShowers(ord, o.showers || [], o.thick);
    return '<details class="shord"' + (df.material && !(o.result && o.result.changesAck) ? ' open' : '') + '><summary>מה החנות מכרה' + (df.material ? ' · יש שינוי לעדכן את החנות' : ' · אין שינוי לעדכן') + '</summary><ol class="shlist">' +
      ord.map(function (a, i) {
        var r = df.rows[i] || {}, pa = r.pa, pb = r.pb;
        return '<li><b>' + esc(a.room || 'מקלחון ' + (i + 1)) + '</b><span>' + esc(shText(a)) + '</span>' +
          (pa && pa.w1 ? '<div class="who">במידות הקטלוג, לפי ההזמנה: ' + esc(sizeTxt(pa)) + '</div>' : '') +
          (pb && pb.w1 ? '<div class="who">במידות הקטלוג, לפי המדידה: ' + esc(sizeTxt(pb)) + '</div>' : '') +
          (r.why && r.why.length ? '<div class="wchg big">' + esc(r.why.join(', ')) + '</div>' : r.removed ? '<div class="wchg big">ירד במדידה</div>' : '') + '</li>';
      }).join('') + '</ol>' + '<div class="who">משווים לפי מדרגות הקטלוג הדיגיטלי (מידה בין מדרגות מעוגלת למטה). שינוי מסומן רק כשהוא משנה את מה שהחנות גובה.</div>' + '</details>';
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
    if (openList(o).length && s !== 'delivered') h += '<span class="chip hold">חסרה בחירה של הלקוח</span>';
    if (o.measChg && !o.measChg.seen && s !== 'delivered') h += '<span class="chip hold">שונה אחרי המדידה</span>';
    if (convWait(o)) h += '<span class="chip">שרטוט ממתין להמרה</span>';
    if (openReqs(o) && s !== 'delivered') h += '<span class="chip late">הלקוח מבקש שינוי</span>';
    if (g.eta && (s === 'wHw' || s === 'wGlassIn')) h += '<span class="chip' + (late(g.eta) ? ' late' : '') + '">זכוכית צפויה: ' + dmy(g.eta) + '</span>';
    if (ins.date && (s === 'wInstSched' || s === 'wInstall')) h += '<span class="chip">הרכבה: ' + dmy(ins.date) + (ins.who ? ' · ' + esc(ins.who) : '') + '</span>';
    if (o.service && o.service.open) h += '<span class="chip hold">קריאת שירות' + (o.service.date ? ' · ' + when(o.service) : '') + '</span>';
    return h;
  }
  function feeTxt(m) {
    if (!m) return '';
    if (m.collect === 'none') return 'בלי תשלום';
    var base = m.fee !== '' && m.fee != null ? m.fee + ' ₪, המודד גובה' : '';
    var p = m.paid; if (!p) return base;
    return base + ' · ' + (p.way === 'לא שילם' ? 'לא שולם' : 'נגבה ' + (p.amount != null && p.amount !== '' ? p.amount + ' ₪ ' : '') + p.way);
  }
  function specHtml(o) {
    var g = o.glass || {}, ins = o.inst || {}, m = o.measure || {}, r = o.result || {};
    var rows = [['לקוח', o.customer], ['חנות', o.store], ['טלפון', o.phone], ['כתובת', [o.address, o.city].filter(Boolean).join(', ')],
      ['מדידה', [when(m), o.measurer].filter(Boolean).join(' · ')], ['דמי מדידה', feeTxt(m)], ['הערות למודד', m.notes],
      ['עובי זכוכית', o.thick && !(o.showers || []).some(function (s) { return s.thick; }) ? o.thick + ' מ"מ' : ''],
      ['זכוכית', [g.supplier, g.ref ? 'הזמנה ' + g.ref : '', g.eta ? 'צפויה ' + dmy(g.eta) : '', g.inAt ? 'התקבלה ' + dmy(g.inAt) : ''].filter(Boolean).join(' · ')],
      ['הרכבה', [ins.date ? dmy(ins.date) : '', ins.who].filter(Boolean).join(' · ')]];
    var h = '<dl class="spec">' + rows.filter(function (x) { return x[1]; }).map(function (x) { return '<dt>' + esc(x[0]) + '</dt><dd>' + esc(x[1]) + '</dd>'; }).join('') + '</dl>';
    h += measChgHtml(o);
    if (r.notClosed) h += '<div class="alert"><strong>נמדד ולא נסגר</strong>' + (r.notClosedNote ? '<div>' + esc(r.notClosedNote) + '</div>' : '') + '</div>';
    if (r.changes) h += '<div class="alert' + (r.changesAck ? ' ap-ok' : '') + '"><strong>שינוי מההזמנה (לפי המודד)</strong><div>' + esc(r.changesNote || '') + '</div>' +
      (r.changesAck ? '<div class="who">המשרד עדכן את החנות · ' + esc(r.changesAck.byName || '') + '</div>'
        : (ctx && ctx.isOffice() ? '<div class="row"><button class="btn small primary" type="button" data-wack="' + esc(o.id) + '">עדכנתי את החנות</button></div>' : '')) + '</div>';
    if (http(o.measurePdf)) h += '<a class="btn small" target="_blank" rel="noopener" href="' + esc(http(o.measurePdf)) + '">טופס המדידה הישן (PDF)</a>';
    if (o.form) h += '<div class="row"><button class="btn small" type="button" data-wprint="' + esc(o.id) + '">טופס המדידה (הדפסה / PDF)</button>' +
      (ctx && ctx.isOffice() && o.stage !== 'delivered' && o.stage !== 'wMeasure' ? '<button class="btn small" type="button" data-wform="' + esc(o.id) + '">פתיחת טופס המדידה</button>' : '') + '</div>';
    if (o.sign && o.sign.at) h += '<div class="who">נחתם ' + (o.sign.mode === 'link' ? 'בקישור' : 'בטאבלט') + ' · ' + esc(o.sign.name || '') + ' · ' + (ctx ? ctx.fmt(o.sign.at) : '') + '</div>';
    else if (o.wlink && o.wlink.token && ctx && ctx.isOffice()) { var wl = location.origin + location.pathname.replace(/[^\/]*$/, '') + '?w=' + o.wlink.token, ph = String(o.phone || '').replace(/\D/g, '').replace(/^0/, '972');
      h += '<div class="sendbox"><strong>נשלח ללקוח לחתימה · ' + (ctx ? ctx.fmt(o.wlink.at) : '') + '</strong><div class="row">' + (ph ? '<a class="btn small primary" target="_blank" rel="noopener" href="https://wa.me/' + ph + '?text=' + encodeURIComponent('שלום, כאן MTI. תזכורת: נא לחתום על טופס המדידה של המקלחון בקישור:\n' + wl) + '">שליחה שוב ב-WhatsApp</a>' : '') +
        '<input readonly dir="ltr" value="' + esc(wl) + '" onfocus="this.select()" aria-label="הקישור ללקוח"></div></div>'; }
    var sh = o.showers || [], df = diffShowers(o.ordered && o.ordered.showers, sh, o.thick);
    var opn = openList(o);
    if (opn.length) h += '<div class="alert"><strong>לסגור עם הלקוח</strong><ul>' + opn.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>' +
      '<div class="who">בוחרים ב"עריכת פרטי ההזמנה". אחרי שהכול נסגר שולחים ללקוח את ההזמנה לאישור ב-WhatsApp.</div></div>';
    else if (o.stage === 'wApprove' && !(o.sign && o.sign.at) && !(o.wlink && o.wlink.token) && ctx && ctx.isOffice())
      h += '<div class="row"><button class="btn primary" type="button" data-wsend="' + esc(o.id) + '">שליחה ללקוח לאישור ב-WhatsApp</button></div>';
    if (sh.length) h += (o.ordered ? '<div class="who">מה שנמדד:</div>' : '') + '<ol class="shlist">' + sh.map(function (s, i) {
      return '<li><b>' + esc(s.room || 'מקלחון ' + (i + 1)) + '</b>' + (df.rows[i] && df.rows[i].added ? ' <span class="wchg big">נוסף במדידה</span>' : '') + '<span>' + shLine(s) + '</span>' + (planSvg(s) ? '<details class="shpl"><summary>מבט על והיטל</summary>' + planSvg(s) + PLAN_LEGEND + elevSvg(s) + '</details>' : '') + '</li>';
    }).join('') + '</ol>' + df.rows.filter(function (r) { return r.removed; }).map(function (r) { return '<div class="wchg big">מקלחון ' + (r.i + 1) + ' שהוזמן ירד במדידה</div>'; }).join('');
    else if (!o.legacy) h += '<div class="who">עוד לא נרשמו מקלחונים בהזמנה.</div>';
    if (ctx && ctx.isOffice()) h += orderBox(o);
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
    if ((k === 'wApprove' || k === 'wGlass') && openList(o).length) return '<div class="alert"><strong>אי אפשר להמשיך: הלקוח עוד לא בחר הכול</strong><ul>' + openList(o).map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul></div>';
    if (k === 'wSched') return lbl('תאריך המדידה', '<input type="date" id="xMDate" value="' + esc(m.date || '') + '">') +
      lbl('שעה (לא חובה, המודד מתאם)', '<input type="time" id="xMTime" value="' + esc(m.time || '') + '">') +
      lbl('דמי מדידה (₪)', '<input inputmode="numeric" id="xFee" value="' + esc(m.fee != null && m.fee !== '' ? m.fee : 150) + '">') +
      lbl('גבייה', sel('xCollect', COLLECT, m.collect || 'eli')) +
      lbl('הערות למודד (חניה, כניסה, מה לבדוק)', '<textarea id="xMNotes" rows="2">' + esc(m.notes || '') + '</textarea>');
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
    if ((k === 'wApprove' || k === 'wGlass') && openList(o).length) return { _stop: true };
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
    ctx = c; loadCatalog();
    document.addEventListener('click', onClick);
    // the order form: choosing a structure redraws its row (a sliding structure asks for its system)
    document.addEventListener('change', function (ev) {
      var el = ev.target.closest('.shrow [data-f="tpl"]'); if (!el) return;
      var row = el.closest('.shrow'), x = {}; row.querySelectorAll('[data-f]').forEach(function (f) { if (f.value) x[f.dataset.f] = f.value; });
      if (x.mir) x.mir = true; delete x.struct; row.outerHTML = rowHtml(x);
    });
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
    var head = view.mine && role() !== 'measurer' ? '<div class="banner">כך המודד רואה את המסך שלו. <button class="btn small" type="button" data-wview="board">חזרה ללוח</button></div>' : '';
    var rec = recentHtml();
    if (!groups.length) return head + '<div class="state">אין כרגע מדידות, שירות או איסופים שמחכים לך.</div>' + rec;
    return head + groups.map(function (g) { return '<h2 class="wday' + (g.k && g.k < today() ? ' late' : g.k === today() ? ' today' : '') + '">' + esc(dayName(g.k)) + ' (' + g.items.length + ')</h2>' + g.items.map(jobHtml).join(''); }).join('') + rec;
  }
  // the measurements he finished whose shower is not installed yet, newest first: a customer who calls to change something is found here
  function recentHtml() {
    var list = ctx.st.orders.filter(measured).sort(function (a, b) { return String(b.form.at || '').localeCompare(String(a.form.at || '')); });
    if (!list.length) return '';
    return '<h2 class="wday">מדידות אחרונות (' + list.length + ')</h2>' + list.map(function (o) {
      var st = STAGES.filter(function (s) { return s.k === o.stage; })[0] || {}, id = esc(o.id), title = [o.store, o.customer].filter(Boolean).join(' - ') || 'ללא שם';
      return '<div class="wjob recent"><div class="wj-top"><span class="wj-type">' + esc(st.n || '') + '</span>' + (o.form.at ? '<span class="who">נמדד ' + esc(dmy(o.form.at)) + '</span>' : '') + '</div>' +
        '<div class="wj-title">' + esc(title) + '</div><div class="wj-addr">' + esc([o.address, o.city].filter(Boolean).join(', ')) + '</div>' +
        (editable(o) ? '<div class="row"><button class="btn" type="button" data-wform="' + id + '">תיקון המדידה</button></div>'
          : '<div class="who">הזכוכית כבר הוזמנה: את המדידה אי אפשר לשנות.</div><div class="row"><button class="btn" type="button" data-wchgreq="' + id + '">הלקוח מבקש שינוי</button></div>') +
        (openReqs(o) ? '<div class="chip late">נשלחה בקשת שינוי למשרד</div>' : '') + '</div>';
    }).join('');
  }
  // app.js calls this from render(): returns true when it drew Eli's screen (and the board must not be drawn)
  var BOARD = ['tiles', 'alerts', 'tabs', 'side', 'foot', 'newBtn', 'scanBtn', 'loadListBtn', 'shipBtn', 'form'];
  function renderMine() {
    var on = mine(), $ = function (i) { return document.getElementById(i); };
    var flt = document.querySelector('.filters'); if (flt) flt.hidden = on;
    extras(on);
    if (!on) { ['tiles', 'tabs', 'foot'].forEach(function (i) { if ($(i)) $(i).hidden = false; }); return false; }
    BOARD.forEach(function (i) { if ($(i)) $(i).hidden = true; });
    // the measurer's screen shows the role, not a name: whoever measures uses it (Meir, 10/12/2026)
    if (role() === 'measurer' && $('whoami')) $('whoami').textContent = 'מודד מקלחונים';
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
      '<button class="btn small" type="button" data-wview="mine" data-adminonly="1">המסך של המודד</button>';
    var a = box.querySelector('[data-adminonly]'); if (a) a.hidden = !ctx.isAdmin();
  }
  // open pickups, and measurements with a change the store has not heard about yet, on top of the office's shower board
  function alertsHtml() {
    if (!ctx || !ctx.isOffice()) return '';
    if (SHX.calPoke) SHX.calPoke();
    if (ctx.st.kind !== 'shower') return '';
    var h = SHX.calBar ? SHX.calBar() : '', chg = ctx.st.orders.filter(function (o) { return o.result && o.result.changes && !o.result.changesAck && o.stage !== 'delivered'; });
    var opn = ctx.st.orders.filter(function (o) { return o.stage !== 'delivered' && !o.cancelled && openList(o).length; });
    var rq = ctx.st.orders.filter(function (o) { return o.stage !== 'delivered' && openReqs(o); }), mch = ctx.st.orders.filter(function (o) { return o.stage !== 'delivered' && o.measChg && !o.measChg.seen; });
    var cw = ctx.st.orders.filter(convWait);
    if (cw.length) h += '<div class="alert"><strong>שרטוטים ידניים שממתינים להמרה (' + cw.length + ')</strong><ul>' + cw.map(function (o) {
      return '<li><button type="button" class="alink" data-open="' + esc(o.id) + '">' + esc([o.store, o.customer].filter(Boolean).join(' - ')) + '</button> <span class="who">' + esc((o.showers || []).filter(function (s) { return s.conv && s.conv.status === 'pending'; }).map(function (s, i) { return s.room || 'מקלחון ' + (i + 1); }).join(' · ')) + '</span></li>'; }).join('') + '</ul></div>';
    if (rq.length) h += '<div class="alert bad"><strong>לקוחות שמבקשים שינוי אחרי הזמנת הזכוכית (' + rq.length + ')</strong><ul>' + rq.map(function (o) {
      return '<li><button type="button" class="alink" data-open="' + esc(o.id) + '">' + esc([o.store, o.customer].filter(Boolean).join(' - ')) + '</button> <span class="who">' + esc(o.chgReqs.filter(function (r) { return !r.done; }).map(function (r) { return r.note; }).join(' · ')) + '</span></li>'; }).join('') + '</ul></div>';
    if (mch.length) h += '<div class="alert"><strong>מדידות ששונו אחרי המדידה (' + mch.length + ')</strong><ul>' + mch.map(function (o) {
      return '<li><button type="button" class="alink" data-open="' + esc(o.id) + '">' + esc([o.store, o.customer].filter(Boolean).join(' - ')) + '</button> <span class="who">' + esc(o.measChg.lines.join(' · ')) + '</span></li>'; }).join('') + '</ul></div>';
    if (opn.length) h += '<div class="alert"><strong>לסגור עם הלקוח: סוג זכוכית / צבע פרזול (' + opn.length + ')</strong><ul>' + opn.map(function (o) {
      return '<li><button type="button" class="alink" data-open="' + esc(o.id) + '">' + esc([o.store, o.customer].filter(Boolean).join(' - ')) + '</button> <span class="who">' + esc(openList(o).join(' · ')) + '</span></li>'; }).join('') + '</ul></div>';
    if (chg.length) h += '<div class="alert"><strong>מדידות עם שינוי מההזמנה: לעדכן את החנות (' + chg.length + ')</strong><ul>' + chg.map(function (o) {
      return '<li><button type="button" class="alink" data-open="' + esc(o.id) + '">' + esc([o.store, o.customer].filter(Boolean).join(' - ')) + '</button> <span class="who">' + esc(o.result.changesNote || '') + '</span></li>'; }).join('') + '</ul></div>';
    if (tasks.length) h += '<div class="alert truck"><strong>איסופים פתוחים (' + tasks.length + ')</strong><ul>' + tasks.map(function (x) {
      return '<li><span>' + esc(x.from || '') + (x.date ? ' · ' + esc(dayName(x.date)) : '') + '</span> <span class="who">' + esc((x.items || '').replace(/\n/g, ', ')) + '</span> <button class="btn small" type="button" data-wtaskdel="' + esc(x.id) + '">ביטול</button></li>'; }).join('') + '</ul></div>';
    return h;
  }
  function serviceFields(sv) { sv = sv || {}; return lbl('מה צריך לתקן?', '<textarea id="svcNote" rows="3">' + esc(sv.note || '') + '</textarea>') +
    lbl('תאריך למודד (לא חובה)', '<input type="date" id="svcDate" value="' + esc(sv.date || '') + '">') + lbl('שעה', '<input type="time" id="svcTime" value="' + esc(sv.time || '') + '">'); }

  function onClick(ev) {
    var b = ev.target.closest('[data-wview],[data-wnewsvc],[data-wnewtask],[data-wtaskdone],[data-wtaskdel],[data-wproblem],[data-wack],[data-wcancel],[data-wchgreq],[data-wmcseen],[data-wcrdone]');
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
      ctx.ask('איסוף למודד', lbl('מאיפה', '<input id="ntFrom" value="גל מערכות">') + lbl('תאריך', '<input type="date" id="ntDate" value="' + today() + '">') + lbl('שעה (לא חובה)', '<input type="time" id="ntTime">') +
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
    if (d.wchgreq && (o = ctx.find(d.wchgreq))) {
      ctx.ask('הלקוח מבקש שינוי', ctx.orderLine(o) + '<p class="who">הזכוכית כבר הוזמנה, אז המשרד יחליט אם ואיך אפשר לשנות.</p>' + lbl('מה הלקוח ביקש?', '<textarea id="crNote" rows="3"></textarea>'), 'שליחה למשרד').then(function (ok) {
        var v = ctx.askVals(), note = (v.crNote || '').trim().slice(0, 500); if (!ok || !note) return;
        ctx.write(o.id, function () { var ev = ctx.event(o.stage, 'הלקוח מבקש שינוי: ' + note);
          return ctx.col.doc(o.id).update({ chgReqs: (o.chgReqs || []).concat([{ at: now, by: me.email, byName: by, note: note, done: null }]), history: (o.history || []).concat([ev]) }); });
      });
      return;
    }
    if (d.wmcseen && (o = ctx.find(d.wmcseen))) { ctx.write(o.id, function () { return ctx.col.doc(o.id).update({ measChg: Object.assign({}, o.measChg, { seen: { at: now, byName: by } }) }); }); return; }
    if (d.wcrdone && (o = ctx.find(d.wcrdone))) { var rs = (o.chgReqs || []).map(function (r, i) { return i === +d.i ? Object.assign({}, r, { done: { at: now, byName: by } }) : r; });
      ctx.write(o.id, function () { return ctx.col.doc(o.id).update({ chgReqs: rs }); }); return; }
    if (d.wack && (o = ctx.find(d.wack))) { ctx.write(o.id, function () { return ctx.col.doc(o.id).update({ result: Object.assign({}, o.result, { changesAck: { at: now, byName: by } }) }); }); return; }
    if (d.wcancel && (o = ctx.find(d.wcancel))) {
      ctx.ask('הלקוח ויתר?', ctx.orderLine(o) + '<p>ההזמנה תיסגר ותעבור לרשימת "הורכבו" עם הסימון "בוטל".</p>', 'כן, לסגור', true).then(function (ok) {
        if (ok) ctx.write(o.id, function () { return ctx.move(o, 'delivered', 'הלקוח לא הזמין, ההזמנה בוטלה', { cancelled: true }); }); });
    }
  }
  function alertMsg(s) { var b = document.getElementById('banner'); if (b) { b.hidden = false; b.textContent = s; } }

  var SHX = window.MTI_SHOWER = { cutSlopes: cutSlopes, isSpecial: isSpecial, OPENS: OPENS, OPEN_LIST: OPEN_LIST, stages: STAGES, locs: LOCS, locc: LOCC, holds: HOLDS, GLASS: GLASS, FINISH: FINISH, THICK: THICK, NANO: NANO, canon: canon, nanoOf: nanoOf, nanoName: nanoName, keepOpts: keepOpts, pairOpts: pairOpts,
    sizeFields: sizeFields, cornerEnd: cornerEnd, measDiff: measDiff, measured: measured, editable: editable, hasSides: hasSides, dimsText: dimsText, shText: shText, planSvg: planSvg, elevSvg: elevSvg, unitWarn: unitWarn, PART: PART, SIDES: SIDES, PLAN_LEGEND: PLAN_LEGEND,
    HANDLES: HANDLES, CLAMPS: CLAMPS, BARS: BARS, hwText: hwText, SLIDE_OVERLAP: SLIDE_OVERLAP, TPL: TPL, tplOf: tplOf, tplName: tplName, sideName: sideName, handleText: handleText, panels: panels, panelText: panelText, dotOf: dotOf, dotText: dotText, syncSides: syncSides, DIRS: DIRS, SLIDE: SLIDE, waitWord: 'נמדדו ולא נסגרו',
    formHtml: formHtml, formValues: formValues, rowsClick: rowsClick, metaOf: metaOf, chips: chips, specHtml: specHtml, etaText: etaText, skips: skips,
    stepFields: stepFields, stepSave: stepSave, serviceFields: serviceFields,
    attach: attach, onStart: onStart, renderMine: renderMine, alertsHtml: alertsHtml,
    ctx: function () { return ctx; }, tasks: function () { return tasks; }, diffShowers: diffShowers, shLine: shLine, openList: openList, openTxt: openTxt, glassTxt: glassTxt, finishTxt: finishTxt, priceOf: priceOf, orderBox: orderBox };
})();
