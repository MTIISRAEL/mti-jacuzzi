// MTI showers: turning the measurer's hand sketch into the measured shower (Meir, 28/12/2026).
// The tablet sends the sketch to a small Google Apps Script (tools/apps-script/Code.gs), which checks the sign-in, holds the
// Anthropic key and passes the request to Claude. Everything about how a sketch is read is here, so it can be taught more
// without touching the script: the legend (claude/showers/sketch-legend.md), the catalog models, and the shape of the answer.
(function () {
  var SH = window.MTI_SHOWER; if (!SH) return;
  // the web app URL of the Apps Script (Deploy → Web app), ending in /exec. Empty = not connected yet.
  var URL = window.MTI_AI_URL || 'https://script.google.com/macros/s/AKfycbw2tsEDBx8I6j88Y9WPShSS3i4Ue4g0aEK6b8zi0BbZro48ulWhxoal6D04GQoIECrVtA/exec';

  var LEGEND = [
    'אתה ממיר סקיצה ידנית של מקלחון זכוכית, שמודד צייר בטאבלט על נייר משבצות, לנתוני מדידה מדויקים של MTI.',
    'בסקיצה יכולים להיות: היטל (המקלחון מבחוץ, עומדים מולו) ו/או מבט על (מלמעלה). תמיד ענה דרך הכלי fill_shower.',
    '',
    'כללים:',
    '- המספרים בסקיצה בס"מ (190, 152.5, 0.8). הפלט במ"מ: כפול 10 (1900, 1525, 8).',
    '- אל תנחש. ספרה לא ברורה (8/00, 1/7, 5/6), סימן לא מוכר או מידה חסרה: כתוב שאלה קצרה בעברית ב-questions, והשאר את השדה ריק.',
    '- בכל צד שיש בו יותר מזכוכית אחת חייבים רוחב לכל הזכוכיות חוץ מאחת. אם חסר, שאל.',
    '- דלת הרמוניקה (שתי כנפיים, צירים לקיר/לזכוכית וצירי הרמוניקה ביניהן): הכנפיים מתחלקות אוטומטית חצי-חצי. לא ממלאים להן רוחב ולא שואלים עליו.',
    '',
    'היטל:',
    '- פינתי מצויר מקופל כמו ספר פתוח (הפינה קרובה, כל צד הולך אחורה). חזיתי מצויר שטוח.',
    '- מספר מתחת לצד = רוחב הרצפה של כל הצד (X בחזית, Y בצד). מספר מתחת לזכוכית אחת = רוחב אותה זכוכית. גובה כתוב ליד הקצה השמאלי.',
    '- ריבוע בקצה = ציר רגיל (על הקיר: דלת תלויה על הקיר; משני צדי חיבור: דלת תלויה על זכוכית).',
    '- שני עיגולים קטנים זה מעל זה (":") = ציר הרמוניקה, תמיד. דלת שתלויה על קבוע בצירי הרמוניקה (נפתחת 180°) עוד אין לה דגם: שאל.',
    '- חצי עיגול בקצה = זווית 90° לקיר. אליפסה = זווית 180°. בפינה בין קבוע לדלת אין זוויות.',
    '- עיגול קטן על הזכוכית = ידית כפתור (hd=b). קו אופקי עם עיגול בכל קצה = ידית מתלה מגבת (hd=h). מוט אנכי עם עיגולים = ידית ישרה (hd=s).',
    '- קו אלכסוני קצר שעולה מראש קבוע = מוט תמיכה אלכסוני (sb=w45). קו ארוך מהפינה של זכוכית, מעל הצד השני ועד הקיר הנגדי, עם עיגול בכל קצה = מוט מאונך מהפינה (sb=c90). קבוע בלי מוט מצויר: sb=none.',
    '- שקע בתחתית הזכוכית עם רוחב וגובה = חיתוך מעל אסלה/מדרגה (cw, ch, cy=0, cd לפי הצד). המודד מודד רצפה: w הוא רוחב הרצפה בלי החיתוך.',
    '- שקע גבוה יותר בקצה = חיתוך לנישת סבונים: cw, ch, cy = המרחק מהרצפה.',
    '- מידות של שקע: מספר לאורך הקו האופקי שלו = הרוחב (cw); מספר לאורך הקו האנכי שלו = הגובה (ch), גם כשהוא כתוב מסובב לאורך הקו. כשרק ספרה אחת לא ברורה, מלא את מה שבטוח ושאל רק עליה.',
    '- לחיתוך מעל במה (ניאגרה סמויה, מדרגה) יכולים להיות עד שלושה שיפועים, כל אחד, שניים, אחד או אף אחד, כל אחד כתוב במקום שלו:',
    '  · מספר עם סימן ליד הקצה האנכי של החיתוך (חזית הבמה) = cs. + = הזכוכית שליד הבמה רחבה יותר בראש הבמה מאשר ברצפה. מספר מקווקו בגובה ראש הבמה (למשל 675 כשברצפה 680) הוא אותו דבר: cs = ההפרש.',
    '  · מספר עם סימן על הקו העליון של החיתוך (ראש הבמה) = cn. + = הבמה גבוהה יותר ליד הקיר.',
    '  · מספר עם סימן בפינה העליונה בצד הקיר = sl (הקיר מעל הבמה), נמדד מראש הבמה. cw = עומק הבמה, נמדד בראש הבמה.',
    '- +0.8 / -0.5 ליד פינה עליונה = שיפוע sl במ"מ עם סימן (+ למעלה רחב יותר, - למעלה צר יותר), sd = הצד (L/R).',
    '- דלת שתלויה בצד השני מזה שבדגם (למשל ב-743 דלת שתלויה בפינה על זכוכית הצד): hf=true.',
    '',
    '- כיוון פתיחה של דלת (op), במבט על: קשת שחוצה את קו הזכוכית עם חץ למטה (החוצה) = o90, חץ למעלה (פנימה) = i90, חץ בשני הקצוות = b90; חצי עיגול מתחת לקו שהחץ שלו חוזר אל הקו = o180, חצי עיגול מעל הקו = i180. אם לא סומן: אל תמלא.',
    'מבט על:',
    '- הקיר האחורי למעלה, הקו המנוקד הוא קו הזכוכית. המספר בין הקיר האחורי לקו המנוקד = Y.',
    '- מתחת לקו הזכוכית מצויר שאר חדר הרחצה, הקירות מסומנים בקווים קטנים. כל פריט: t, wall (l קיר שמאל, r קיר ימין, f הקיר שמול המקלחון), pos = איפה לאורך הקיר כפי שצויר (0 עד 1).',
    '- אסלה (toilet) = חצי אליפסה / עיגול עם מיכל צמוד לקיר. ארון אמבטיה עם כיור (sink, פריט אחד) = מלבן עם אליפסה בתוכו. אמבטיה (bath) = מלבן ארוך עם אליפסה ונקודה (הניקוז).',
    '- דלת כניסה לחדר (door) = פתח בקיר עם רבע עיגול. hinge = הצד של הציר (בקיר צד: near הקצה שליד המקלחון, far הקצה הרחוק; בקיר שמול המקלחון: l או r), swing = in נפתחת לתוך החדר, out החוצה.',
    '- ראש גשם (rain) = עיגול עם קרניים (כמו שמש) בתוך המקלחון, עם קו (המוט) אל הקיר שממנו הוא יוצא: arm = הקיר הזה (l, r, או b האחורי). px, py = איפה בתוך המקלחון (0 עד 1: px משמאל לימין, py מהקיר האחורי לקו הזכוכית).',
    '- המודד כותב תמיד כך שני מספרים ליד אסלה או ארון: מספר ברווח שבין הזכוכית לפריט, צמוד לקיר = dist, המרחק מהזכוכית. מספר בצד השני של הפריט, בקצה הרחוק מהמקלחון = depth, העומק שלו (כמה הוא בולט מהקיר). אם יש רק מספר אחד, לפי המקום שלו. מה שלא כתוב לו מספר: בלי מספר.',
    '- במקלחון פינתי, פריט על הקיר האחורי שמעבר לזכוכית הצד: wall = bl (מעבר לזכוכית שבצד שמאל) או br (מעבר לזכוכית שבצד ימין); dist נמדד מזכוכית הצד לאורך הקיר האחורי.',
    '',
    'אותיות הזכוכיות: לפי הסדר משמאל לימין כפי שהן מצוירות בהיטל, A השמאלית ביותר. גם בדגם הפוך (mir): הסדר הוא כמו בציור, לא כמו ברשימה. לכל זכוכית כתוב גם t: S קבוע, D דלת, L נגררת.',
    'הדגמים (חלקים לפי הסדר: צד שמאל מהקיר האחורי קדימה, החזית משמאל לימין, צד ימין מקדימה אחורה, כפי שרואים מבחוץ; בדגם הפוך הסדר מתהפך):',
    'mir=true הופך את הדגם (ימין↔שמאל, וכל ידית לצד השני). בחר את הדגם הקרוב ביותר שמתאים בדיוק למבנה; אם אף דגם לא מתאים, שאל.'
  ].join('\n');

  function catalog() {
    var P = { S: 'קבוע', D: 'דלת', L: 'נגררת' };
    function part(p) { return P[p.t] + (p.t === 'D' ? (p.hm ? ' הרמוניקה' : '') + ' ידית ' + (p.hr ? 'ימין' : 'שמאל') : p.t === 'L' ? ' ' + (p.hr ? 'ימינה' : 'שמאלה') : ''); }
    return SH.TPL.filter(function (t) { return !t.special; }).map(function (t) {
      return 'MTI-' + t.k + ' · ' + t.g + ' · ' + t.n + ' · ' + [t.l ? 'צד שמאל: ' + t.l.map(part).join(', ') : '', 'חזית: ' + t.b.map(part).join(', '), t.r ? 'צד ימין: ' + t.r.map(part).join(', ') : ''].filter(Boolean).join(' | ');
    }).join('\n');
  }

  var INT = { type: 'integer' };
  var TOOL = { name: 'fill_shower', description: 'נתוני המקלחון כפי שנקראו מהסקיצה, במ"מ.', input_schema: { type: 'object', properties: {
    read: { type: 'string', description: 'סיכום קצר בעברית של מה שזוהה בסקיצה' },
    tpl: { type: 'string', description: 'מספר הדגם בלי MTI-, למשל 743' },
    mir: { type: 'boolean' },
    dx: INT, dy: INT, h: INT,
    panels: { type: 'array', description: 'לפי סדר האותיות של הדגם', items: { type: 'object', properties: {
      letter: { type: 'string' }, t: { type: 'string', enum: ['S', 'D', 'L'] }, w: INT, h: INT,
      hd: { type: 'string', enum: ['b', 's', 'h'] }, hf: { type: 'boolean' }, op: { type: 'string', enum: ['o90', 'i90', 'b90', 'o180', 'i180'] },
      sl: INT, sd: { type: 'string', enum: ['L', 'R'] },
      cw: INT, ch: INT, cy: INT, cd: { type: 'string', enum: ['L', 'R'] }, cs: INT, cn: INT,
      cl: { type: 'string', enum: ['', '180', '180t', '180b', 'none'] },
      sb: { type: 'string', enum: ['w45', 'w90', 'c90', 'g', 'gu', 'none'] },
      tw: { type: 'boolean' }, ft: INT, fb: INT, hh: INT }, required: ['letter'] } },
    fixtures: { type: 'array', items: { type: 'object', properties: {
      t: { type: 'string', enum: ['toilet', 'sink', 'bath', 'door', 'rain'] }, wall: { type: 'string', enum: ['l', 'r', 'f', 'bl', 'br', 'b'] }, depth: INT, dist: INT, w: INT,
      pos: { type: 'number', description: 'איפה לאורך הקיר כפי שצויר, 0 עד 1: בקיר צד מהמקלחון והלאה, בקיר שמול המקלחון משמאל לימין' },
      hinge: { type: 'string', enum: ['near', 'far', 'l', 'r'] }, swing: { type: 'string', enum: ['in', 'out'] },
      px: { type: 'number' }, py: { type: 'number' }, arm: { type: 'string', enum: ['l', 'r', 'b'] } }, required: ['t'] } },
    questions: { type: 'array', items: { type: 'string' }, description: 'שאלות למודד על מה שלא ברור או חסר' }
  }, required: ['read', 'questions'] } };

  async function convert(img, s) {
    if (!URL) throw new Error('nourl');
    var u = firebase.auth().currentUser; if (!u) throw new Error('נדרשת התחברות');
    var token = await u.getIdToken();
    // the measurer's notes are for the installer only and never change the measurement (Meir, 30/12/2026): they are not sent
    var hint = [s.tpl ? 'המודד כבר בחר דגם MTI-' + s.tpl + (s.mir ? ' הפוך' : '') + ' (אפשר לתקן אם הסקיצה מראה אחרת).' : '', s.room ? 'חדר: ' + s.room : ''].filter(Boolean).join('\n');
    var body = { idToken: token, max_tokens: 4000, system: LEGEND + '\n' + catalog(), tools: [TOOL], tool_choice: { type: 'auto' },
      messages: [{ role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: img.replace(/^data:image\/\w+;base64,/, '') } },
        { type: 'text', text: 'המר את הסקיצה. התשובה רק דרך הכלי fill_shower.' + (hint ? '\n' + hint : '') }] }] };
    // text/plain: no preflight, as Apps Script needs
    var r; try { r = await fetch(URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) }); }
    catch (e) { throw new Error('אין חיבור לשרת ההמרה (' + (e && e.message || e) + ')'); }
    var t = await r.text(), j; try { j = JSON.parse(t); } catch (e) { throw new Error('השרת החזיר תשובה לא צפויה (' + r.status + '): ' + t.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120)); }
    if (j.error) throw new Error(j.error);
    var use = (j.content || []).filter(function (c) { return c.type === 'tool_use'; })[0];
    if (!use) throw new Error(j.stop_reason === 'max_tokens' ? 'התשובה נקטעה. לנסות שוב' : 'לא התקבלה תשובה מסודרת');
    return use.input;
  }

  // the answer into the shower's form fields (what the measurer would have typed), and what is left to ask
  function apply(s, a) {
    var qs = (a.questions || []).slice();
    if (a.tpl && SH.TPL.some(function (t) { return t.k === String(a.tpl).replace(/\D/g, ''); })) { s.tpl = String(a.tpl).replace(/\D/g, ''); s.mir = !!a.mir; }
    else if (a.tpl) qs.unshift('הדגם MTI-' + a.tpl + ' לא ברשימה: לבחור דגם.');
    ['dx', 'dy', 'h'].forEach(function (k) { if (a[k]) s[k] = String(a[k]); });
    if (s.tpl) {
      var ps = SH.panels({ tpl: s.tpl, mir: s.mir }), pv = [], pick = [];
      // which answer goes to which glass: by the kind of glass, left to right. Lettered as the catalog list instead of as the drawing
      // (a mirrored model, 28/12/2026), the kinds come out reversed: then the answer is read backwards.
      var ai = (a.panels || []).slice().sort(function (x, y) { return String(x.letter || '').localeCompare(String(y.letter || '')); }),
        kinds = ps.map(function (p) { return p.t; }).join(''), got = ai.map(function (x) { return x.t || '?'; }).join('');
      if (ai.length === ps.length && got === kinds) pick = ai;
      else if (ai.length === ps.length && got.split('').reverse().join('') === kinds && got !== kinds) pick = ai.slice().reverse();
      ps.forEach(function (p, i) {
        var q = (pick[i] || (a.panels || []).filter(function (x) { return String(x.letter || '').toUpperCase() === p.letter; })[0]) || {}, v = {};
        ['w', 'h', 'sl', 'cw', 'ch', 'cy', 'cs', 'cn', 'ft', 'fb', 'hh'].forEach(function (k) { if (q[k] != null && q[k] !== 0) v[k] = String(q[k]); });
        if (q.cw && !q.cy) v.cy = '';
        ['hd', 'sd', 'cd', 'cl', 'sb', 'op'].forEach(function (k) { if (q[k] != null) v[k] = q[k]; });
        if (q.hf) v.hf = '1'; if (q.tw) v.tw = '1';
        pv[i] = v;
      });
      s.pv = pv;
    }
    if (Array.isArray(a.fixtures)) s.fx = a.fixtures.map(function (f) { var x = { t: f.t, wall: f.wall || 'l', depth: f.depth ? String(f.depth) : '', dist: f.dist ? String(f.dist) : '', w: f.w ? String(f.w) : '' };
      if (f.pos != null) x.pos = Math.max(0, Math.min(1, +f.pos || 0)); if (f.t === 'door') { x.hinge = f.hinge || 'far'; x.swing = f.swing || 'in'; }
      if (f.t === 'rain' && /^[lrb]$/.test(f.arm || '')) x.arm = f.arm;
      if (f.t === 'rain') { x.px = f.px != null ? Math.max(0, Math.min(1, +f.px)) : 0.5; x.py = f.py != null ? Math.max(0, Math.min(1, +f.py)) : 0.5; }
      return x; });
    s.conv = { status: 'done', at: new Date().toISOString(), read: String(a.read || '').slice(0, 600), questions: qs.slice(0, 12) };
    return s;
  }

  SH.ai = { url: function () { return URL; }, convert: convert, apply: apply, LEGEND: LEGEND, TOOL: TOOL, catalog: catalog };
})();
