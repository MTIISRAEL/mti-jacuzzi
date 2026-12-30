// Spa kit: the proposal for a spa order, built from the kit templates (spa-kits.js) and the order's choices,
// with the rules Meir and Kobi set (December 2026). The proposal is only a starting point: Kobi (technical check)
// and the office (kit stage) change it freely; the app keeps their list on the order.
window.SpaKit = (function () {
  var K = window.MTI_SPA_KITS || { items: {}, base: {} }, ITEMS = K.items, BASE = K.base;
  var SPA = window.MTI_SPA || { models: [] }, MODEL = {}; SPA.models.forEach(function (m) { MODEL[m.id] = m; });

  // jet series: slot → item number. j = adjustable, r = rotating; the number is the size in inches.
  var SER = {
    haloG: { n: 'Halo גרפיט', j2: '90002', j3: '90103', r3: '90011', j4: '90206', r5: '90016' },
    halo:  { n: 'Halo רגיל', j2: '90000', j3: '90100', r2: '90007', r3: '90008', j4: '90200' },
    leaf:  { n: 'LEAF', j2: '90017', j3: '90018', j5: '90024' },
    lw:    { n: 'LW', j2: '49620', j3: '49630', r2: '49632', r3: '49622', j4: '49640', r4: '49642', j5: '49650', r5: '49652' },
    ml:    { n: 'ML אפור בהיר', j2: '41185', j3: '41186', j4: '41187', j5: '41188' } // ML has no light grey 4": the 4" slot takes the 3.5" (41187)
  };
  var SER_ORDER = ['haloG', 'halo', 'leaf', 'lw', 'ml'];
  var SLOT = { '49634': ['lw', 'r3'] }; // LW 3" double rotating
  SER_ORDER.forEach(function (s) { Object.keys(SER[s]).forEach(function (k) { if (k !== 'n') SLOT[SER[s][k]] = [s, k]; }); });
  // light grey accessories that go with ML: dark item → light item (the double window skimmer 49016 replaces 49012 and its front 49014)
  var ML_ACC = { '49660': '49510', '48547': '48545', '49012': '49016', '49000': '49001', '49410': '49416', '49415': '49416' }; // + floating skimmer 49000 → 49001, 3/4" angled drain (stainless 49410 / dark grey 49415) → 49416; back from ML the drain returns to stainless
  var CIRC = ['40490', '40075', '40475'];            // filter (circulation) motors: WTC50, JA75, WPPE75
  var WP = ['40230', '40240', '40250', '40260', '40300', '40320', '40410']; // WP series pumps: each takes a 2" suction
  var TWO = ['40240', '40260', '40320'];             // two-speed pumps: the low speed circulates, so never with a filter motor or a 1.5" suction (Meir, 9/12/2026)
  var P15 = ['40120', '40480', '40485'];             // small pumps on a 1.5" suction (JA120, WPPE120, WPPE100)
  var FLOAT_SKIM = ['30101', '30250'];               // Polaris and Junior always get the floating skimmer

  function nameOf(sku) { return ITEMS[sku] || ''; }
  function size(o) { var m = MODEL[o.model], n = m ? (String(m.dims).match(/\d+/g) || []).map(Number) : []; return n.length ? Math.max.apply(null, n) : 0; }
  function level(o) {
    var e = String(o.equipName || '');
    return /טיטניום/.test(e) ? 'טיטניום' : /גולד/.test(e) ? 'גולד' : /דואל|דוא"מ/.test(e) ? 'דוא"מ' : /אורבן/.test(e) ? 'אורבן' : /סילבר/.test(e) ? 'סילבר' : /איזי/.test(e) ? 'איזי' : '';
  }
  // ozone comes with every spa except the Urban and Silver levels (Meir, 9/12/2026); there it is an upgrade ticked in the order
  function ozoneStd(o) { var l = level(o); return l !== 'אורבן' && l !== 'סילבר'; }
  // the template for this order: same model and level; a swim spa (one level) takes its model's most used template
  function defaultBase(o) {
    var k = o.model + '|' + level(o); if (BASE[k]) return k;
    var m = MODEL[o.model]; if (!m) return '';
    var own = Object.keys(BASE).filter(function (x) { return x.split('|')[0] === o.model; }).sort(function (a, b) { return BASE[b].n - BASE[a].n; });
    return m.swim && own.length ? own[0] : '';
  }
  function baseLabel(k) { var p = k.split('|'), m = MODEL[p[0]]; return (m ? m.name.split(' MTI')[0] : p[0]) + ' ' + p[1]; }
  // all templates, this model first
  function bases(o) {
    return Object.keys(BASE).sort(function (a, b) { var am = a.split('|')[0] === o.model, bm = b.split('|')[0] === o.model; return (bm - am) || baseLabel(a).localeCompare(baseLabel(b), 'he'); })
      .map(function (k) { return { k: k, n: baseLabel(k) + ' · ' + BASE[k].n + ' קיטים · אחרון ' + BASE[k].src.replace(/^ · /, '') }; });
  }
  function qty(lines, sku) { return lines.reduce(function (s, l) { return s + (l.sku === sku ? +l.q || 0 : 0); }, 0); }
  function has(lines, list) { return lines.some(function (l) { return list.indexOf(l.sku) > -1 && +l.q > 0; }); }
  function add(lines, sku, q, n) { var l = sku && lines.find(function (x) { return x.sku === sku; }); if (l) l.q = (+l.q || 0) + q; else lines.push({ sku: sku, q: q, n: n || nameOf(sku) }); }
  function seriesOf(lines) {
    var c = {}; lines.forEach(function (l) { var s = SLOT[l.sku]; if (s) c[s[0]] = (c[s[0]] || 0) + (+l.q || 0); });
    return Object.keys(c).sort(function (a, b) { return c[b] - c[a]; })[0] || '';
  }
  // swap the jets (and the colour of the matching accessories) to another series; slots the series lacks stay as they are
  function swap(lines, to) {
    var S = SER[to], out = [], miss = [];
    if (!S) return { lines: lines, miss: miss };
    lines.forEach(function (l) {
      var s = SLOT[l.sku], sku = l.sku, n = l.n;
      if (s && s[0] !== to) { if (S[s[1]]) { sku = S[s[1]]; n = nameOf(sku); } else miss.push(l.n); }
      if (to === 'ml' && ML_ACC[sku]) { sku = ML_ACC[sku]; n = nameOf(sku); }
      else if (to !== 'ml') Object.keys(ML_ACC).forEach(function (d) { if (ML_ACC[d] === sku) { sku = d; n = nameOf(d); } });
      if (to === 'ml' && sku === '49014') return; // the light skimmer comes with its own front
      add(out, sku, +l.q || 0, n);
    });
    if (to !== 'ml' && qty(out, '49012') && !qty(out, '49014')) add(out, '49014', qty(out, '49012'));
    return { lines: out, miss: miss };
  }
  // ---- learning (Meir, 13/12/2026): the kit that actually went out becomes the base for the next spa of the same model and level.
  // What Kobi or the office removed, added or changed stays; the items the order itself decides are taken out, since the
  // proposal adds them again from the order: ozone / UV / WIFI, the waterfall set, the cladding drain tap, the blower upgrade.
  function ownKey(o) { return o.model + '|' + level(o); }
  function toBase(o, lines) {
    var out = [];
    lines.forEach(function (l) { var q = +l.q || 0; if (q > 0 && (l.sku || l.n)) add(out, l.sku || '', q, l.n); });
    function cut(sku, q) { var l = out.find(function (x) { return x.sku === sku; }); if (!l) return; l.q = q == null ? 0 : Math.max(0, l.q - q); }
    ['49215', '49216', '43582', '49214', '60008', '49520'].forEach(function (s) { cut(s); });
    if (o.waterfall) { cut('48530', 1); cut('48546', 2); cut(qty(out, '48545') ? '48545' : '48547', 1); }
    if (o.blower) { cut('40400', 1); cut('49304', 1); cut('49305', 13); }
    return out.filter(function (l) { return l.q > 0; });
  }
  // a learned kit from the database replaces the delivery-note template for its model + level
  var ORIG = {}; Object.keys(BASE).forEach(function (k) { ORIG[k] = BASE[k]; }); // the delivery-note templates, kept to start over from
  // all learned kits at once: back to the templates, then the newest record per model + level wins
  function learnAll(recs) {
    Object.keys(BASE).forEach(function (k) { if (ORIG[k]) BASE[k] = ORIG[k]; else delete BASE[k]; });
    var best = {}; (recs || []).forEach(function (r) { if (r && r.key && r.lines && r.lines.length && (!best[r.key] || String(r.at || '') > String(best[r.key].at || ''))) best[r.key] = r; });
    Object.keys(best).forEach(function (k) { learn(best[k]); });
  }
  function learn(r) {
    if (!r || !r.key || !r.lines || !r.lines.length) return;
    var old = BASE[r.key];
    BASE[r.key] = { src: ' · ' + (r.label || ''), n: old ? old.n : 1, learned: true, lines: r.lines.map(function (l) { return [l.sku || '', +l.q || 0, l.n || '']; }) };
  }
  // the proposal: template + rules + what the order says
  function gen(o, key, series) {
    var b = BASE[key], lines = [];
    if (b) b.lines.forEach(function (l) { if (l[0]) add(lines, l[0], l[1], l[2]); else lines.push({ sku: '', q: l[1], n: l[2] }); });
    if (!lines.length) return lines;
    if (!qty(lines, '48670')) add(lines, '48670', 1);                                   // the 5" light, always
    if (FLOAT_SKIM.indexOf(o.model) > -1 && !qty(lines, '49000') && !qty(lines, '49001')) { add(lines, '49000', 1); if (!qty(lines, '49091')) add(lines, '49091', 1); } // the ML swap below makes it light grey
    if (has(lines, TWO)) { var p15 = has(lines, P15); lines = lines.filter(function (l) { return CIRC.indexOf(l.sku) < 0 && (p15 || (l.sku !== '49115' && l.sku !== '49111')); }); } // two-speed = it is the circulation
    else if (qty(lines, '49115') + qty(lines, '49111') && !has(lines, CIRC)) add(lines, size(o) && size(o) <= 230 ? '40490' : '40075', 1); // a 1.5" suction needs its filter motor
    if (o.ozone || ozoneStd(o)) { add(lines, '49215', 1); add(lines, '49216', 1); add(lines, '43582', 1); }
    if (o.uv) add(lines, '49214', 1);
    if (o.wifi) add(lines, '60008', 1);
    if (o.waterfall) { add(lines, '48530', 1); add(lines, '48546', 2); add(lines, qty(lines, '48545') ? '48545' : '48547', 1); } // its own ON/OFF tap, in the colour of the others
    if (o.blower && !qty(lines, '40400')) { add(lines, '40400', 1); add(lines, '49304', 1); add(lines, '49305', 13); }
    if (o.cabinet && o.cabinet !== 'none') add(lines, '49520', 1);                       // drain tap: only with cladding
    if (series) lines = swap(lines, series).lines;
    return lines;
  }
  // things to look at; none of them blocks: Kobi decides
  function warn(o, lines, key) {
    var w = [], jets = 0, rot = 0;
    if (!key) w.push('אין קיט בסיס לדגם וברמה האלה. בוחרים קיט בסיס מהרשימה, או בונים ידנית.');
    lines.forEach(function (l) { var s = SLOT[l.sku]; if (!s) return; jets += +l.q || 0; if (s[1][0] === 'r') rot += +l.q || 0; });
    if (jets && (rot / jets < 0.2 || rot / jets > 0.3)) w.push('ג\'טים מסתובבים: ' + rot + ' מתוך ' + jets + ' (' + Math.round(rot / jets * 100) + '%). הכלל: 20%–30%.');
    var circ = has(lines, CIRC), s15 = qty(lines, '49115') + qty(lines, '49111');
    if (has(lines, TWO) && (circ || (s15 && !has(lines, P15)))) w.push('יש מנוע 2 מהירויות יחד עם ' + (circ ? 'מנוע סינון' : 'יניקה 1.5"') + '. זה או זה: במנוע 2 מהירויות המהירות הנמוכה היא הסרקולציה.');
    else {
    if (s15 && !circ && !has(lines, P15)) w.push('יש יניקה 1.5" בלי מנוע סינון.');
    if (circ && !s15) w.push('יש מנוע סינון בלי יניקה 1.5".');
    }
    var wp = WP.reduce(function (s, k) { return s + qty(lines, k); }, 0), s2 = qty(lines, '49135') + qty(lines, '49130') + qty(lines, '49112');
    if (wp > s2) w.push(wp + ' מנועי WP אבל ' + s2 + ' יניקות 2". לכל מנוע WP צריך יניקה 2".');
    if (o.cabinet === 'none' && qty(lines, '49520')) w.push('ברז ניקוז בלי חיפוי.');
    if (o.cabinet && o.cabinet !== 'none' && !qty(lines, '49520')) w.push('יש חיפוי ואין ברז ניקוז.');
    if (FLOAT_SKIM.indexOf(o.model) > -1 && !qty(lines, '49000') && !qty(lines, '49001')) w.push('בדגם הזה צריך סקימר מצוף.');
    if (qty(lines, '48541') && !(qty(lines, '48547') + qty(lines, '48545'))) w.push('יש מזרקות ואין ברז ON/OFF.');
    if (!has(lines, ['49215', '49214'])) w.push('אין טיהור: לא אוזון ולא UV.');
    var ser = seriesOf(lines);
    if (ser) { var other = lines.filter(function (l) { return SLOT[l.sku] && SLOT[l.sku][0] !== ser; }); if (other.length) w.push('ג\'טים מסדרה אחרת מ-' + SER[ser].n + ': ' + other.map(function (l) { return l.n; }).join(', ') + '.'); }
    return w;
  }
  // kit groups, in the order the list is shown and printed (Meir, 9/12/2026): computer, motors, jets, lighting, everything else, and purification last
  var GROUPS = ['מחשב', 'מנועים', 'ג\'טים', 'תאורה', 'כל השאר', 'טיהור'];
  var G_PURE = ['49214', '49215', '49216', '43582']; // UV; ozone with its jet and venturi tee
  var G_PC = ['49143', '49147', '49169'], G_MOTOR = ['43085', '43086'], G_LIGHT = ['48548', '48556', '48660', '48665', '48666', '48667', '48670', '48671'];
  function groupOf(l) {
    var s = String(l.sku || ''), n = String(l.n || '');
    if (G_PURE.indexOf(s) > -1 || (!s && /אוזון|UV/i.test(n))) return 5;
    if (/^(59|60)\d{3}$/.test(s) || G_PC.indexOf(s) > -1 || (!s && /מחשב|פנל|WIFI/i.test(n))) return 0;
    if (/^40\d{3}$/.test(s) || G_MOTOR.indexOf(s) > -1 || (!s && /מנוע|בלאוור/.test(n))) return 1;
    if (SLOT[s] || (s !== '49216' && /ג'ט/.test(nameOf(s) || n))) return 2;
    if (G_LIGHT.indexOf(s) > -1 || (!s && /פנס|מיני לד|תאורה/.test(n))) return 3;
    return 4;
  }
  // [{ name, items: [{ l, i }] }]: i is the line's place in the list as saved, for editing
  function grouped(lines) {
    var out = GROUPS.map(function (g) { return { name: g, items: [] }; });
    lines.forEach(function (l, i) { out[groupOf(l)].items.push({ l: l, i: i }); });
    // in the motors group: the motors first, then the blower, then the rest (vibration pads) — Meir, 16/12/2026; a motor added later still sits with the motors
    function mrank(l) { var s = String(l.sku || ''), n = String(l.n || nameOf(s) || ''); return s === '40400' || /בלאוור|מפוח/.test(n) ? 1 : /^40\d{3}$/.test(s) || /מנוע/.test(n) && !/פד/.test(n) ? 0 : 2; }
    out[1].items.sort(function (a, b) { return mrank(a.l) - mrank(b.l) || a.i - b.i; });
    return out.filter(function (g) { return g.items.length; });
  }
  // the item list for the "add" field: "12345 · name"
  function catalog() { return Object.keys(ITEMS).sort().map(function (k) { return k + ' · ' + ITEMS[k]; }); }
  return { ownKey: ownKey, toBase: toBase, learn: learn, learnAll: learnAll, gen: gen, grouped: grouped, groupOf: groupOf, ozoneStd: ozoneStd, swap: swap, warn: warn, defaultBase: defaultBase, bases: bases, baseLabel: baseLabel, seriesOf: seriesOf, catalog: catalog, nameOf: nameOf,
    SER: SER, SER_ORDER: SER_ORDER, BASE: BASE };
})();
