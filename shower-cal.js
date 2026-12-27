// MTI showers ⇄ Google Calendar "יומן מדידות ומרכיב מקלחונים" (mti.revital@gmail.com).
// Measurements, service calls and pickups set in the system are written to the calendar; a time moved in the calendar comes
// back to the order; "מדידה" meetings already in the calendar can be imported as orders.
// Runs on office screens only, after "חיבור ליומן": Google gives the page a calendar permission for about an hour.
(function () {
  var SH = window.MTI_SHOWER; if (!SH) return;
  var CAL = 'mti.revital@gmail.com', SCOPE = 'https://www.googleapis.com/auth/calendar.events', TZ = 'Asia/Jerusalem';
  var state = { msg: '', busy: false, last: null, err: '' }, timer = null;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function c() { return SH.ctx(); }
  function office() { var x = c(); return x && x.isOffice(); }

  // ---------- permission ----------
  function token() { try { var t = JSON.parse(sessionStorage.getItem('mtiCal') || 'null'); return t && t.exp > Date.now() + 60000 ? t.t : null; } catch (e) { return null; } }
  async function connect() {
    if (window.MTIApp) { state.err = 'את היומן מחברים מהמחשב, לא מהאפליקציה בטלפון.'; c().render(); return; }
    var p = new firebase.auth.GoogleAuthProvider(); p.addScope(SCOPE); p.setCustomParameters({ login_hint: c().me().email });
    try {
      var r = await firebase.auth().currentUser.reauthenticateWithPopup(p), t = r.credential && r.credential.accessToken;
      if (!t) throw new Error('no token');
      sessionStorage.setItem('mtiCal', JSON.stringify({ t: t, exp: Date.now() + 55 * 60000 })); state.err = '';
      sync(true);
    } catch (e) { state.err = 'החיבור ליומן לא הצליח. אם הופיע "Google hasn\'t verified this app": לוחצים Advanced ואז Go to. נסו שוב.'; c().render(); }
  }
  async function api(method, path, body, q) {
    var t = token(); if (!t) throw { code: 401 };
    var url = 'https://www.googleapis.com/calendar/v3/calendars/' + encodeURIComponent(CAL) + '/events' + path + (q ? '?' + q : '');
    var r = await fetch(url, { method: method, headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    if (r.status === 401) { sessionStorage.removeItem('mtiCal'); throw { code: 401 }; }
    if (!r.ok) throw { code: r.status };
    return r.status === 204 ? null : r.json();
  }

  // ---------- what goes to the calendar ----------
  function link(o) { return location.origin + location.pathname.replace(/[^\/]*$/, ''); }
  function title(kind, o) { var who = [o.store, o.customer, o.city].filter(Boolean).join(' - '); return (kind === 'measure' ? 'מדידה- ' : 'שירות- ') + who; }
  var DEFAULT_TIME = '08:00';
  function when(date, time) {
    if (!date) return null;
    // no time set: the measurer fixes the hour with the customer, so the event goes in at 08:00 (Meir, 13/12/2026)
    if (!time) time = DEFAULT_TIME;
    var h = +time.slice(0, 2) + 1, end = (h > 23 ? '23:59' : pad(h) + time.slice(2, 5));
    return { start: { dateTime: date + 'T' + time + ':00', timeZone: TZ }, end: { dateTime: date + 'T' + end + ':00', timeZone: TZ } };
  }
  // each thing that should be in the calendar: { key, kind, ev (the event body), cal (what we stored), save(cal) }
  function items() {
    var out = [], x = c();
    x.st.all.forEach(function (o) {
      if (o.kind !== 'shower') return;
      var m = o.measure || {};
      if (o.stage === 'wMeasure' && m.date) {
        var desc = [o.phone, (o.showers || []).map(function (s) { return SH.shText(s); }).filter(Boolean).join('\n'), m.notes,
          m.collect === 'none' ? 'בלי דמי מדידה' : m.fee ? 'דמי מדידה ' + m.fee + ' ש"ח (המודד גובה)' : '', o.num ? 'רכש ' + o.num : '', 'נקבע במערכת המעקב: ' + link(o)].filter(Boolean).join('\n');
        out.push({ key: o.id + ':m', kind: 'measure', o: o, ev: Object.assign({ summary: title('measure', o), location: [o.address, o.city].filter(Boolean).join(', '), description: desc }, when(m.date, m.time)), cal: m.cal,
          save: function (cal) { return x.col.doc(o.id).update({ measure: Object.assign({}, o.measure, { cal: cal }) }); },
          moved: function (d, t, cal) { return x.col.doc(o.id).update({ measure: Object.assign({}, o.measure, { date: d, time: t, cal: cal }) }); }, date: m.date, time: m.time || '' });
      }
      var sv = o.service;
      if (sv && sv.open && sv.date) out.push({ key: o.id + ':s', kind: 'service', o: o, ev: Object.assign({ summary: title('service', o), location: [o.address, o.city].filter(Boolean).join(', '), description: [o.phone, sv.note, link(o)].filter(Boolean).join('\n') }, when(sv.date, sv.time)), cal: sv.cal,
        save: function (cal) { return x.col.doc(o.id).update({ service: Object.assign({}, o.service, { cal: cal }) }); },
        moved: function (d, t, cal) { return x.col.doc(o.id).update({ service: Object.assign({}, o.service, { date: d, time: t, cal: cal }) }); }, date: sv.date, time: sv.time || '' });
    });
    (SH.tasks ? SH.tasks() : []).forEach(function (t) {
      if (!t.date) return;
      out.push({ key: t.id + ':t', kind: 'pickup', ev: Object.assign({ summary: 'איסוף מ' + (t.from || ''), description: t.items || '' }, when(t.date, t.time)), cal: t.cal,
        save: function (cal) { return x.db.collection('wtasks').doc(t.id).update({ cal: cal }); },
        moved: function (d, tm, cal) { return x.db.collection('wtasks').doc(t.id).update({ date: d, time: tm, cal: cal }); }, date: t.date, time: t.time || '' });
    });
    return out;
  }
  function sig(ev) { return JSON.stringify([ev.summary, ev.location || '', ev.description || '', ev.start, ev.end]); }
  function evWhen(e) { var s = e.start || {}; if (s.date) return { d: s.date, t: '' }; var dt = s.dateTime || ''; var d = new Date(dt); if (isNaN(d)) return null;
    var f = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(d), g = {}; f.forEach(function (p) { g[p.type] = p.value; });
    return { d: g.year + '-' + g.month + '-' + g.day, t: (g.hour === '24' ? '00' : g.hour) + ':' + g.minute }; }

  // ---------- sync: system → calendar, and times moved in the calendar → system ----------
  // full: also look in the calendar for times moved there (every few minutes); otherwise only push what changed here
  async function sync(full) {
    if (!office() || !token() || state.busy) return;
    state.busy = true; var n = 0, back = 0;
    try {
      var list = items();
      for (var i = 0; i < list.length; i++) {
        var it = list[i], s = sig(it.ev), cal = it.cal || {};
        if (!full && cal.id && cal.sig === s) continue;
        if (cal.id) {
          // first look whether someone moved it in the calendar since we last wrote it
          var e = null; try { e = await api('GET', '/' + encodeURIComponent(cal.id)); } catch (er) { if (er.code !== 404 && er.code !== 410) throw er; }
          if (e && e.status !== 'cancelled') {
            var w = evWhen(e);
            if (w && e.updated && cal.at && e.updated > cal.at && (w.d !== it.date || w.t !== it.time)) { await it.moved(w.d, w.t, { id: cal.id, sig: '', at: e.updated }); back++; continue; }
            if (cal.sig === s) continue;
            var pe = await api('PATCH', '/' + encodeURIComponent(cal.id), it.ev); await it.save({ id: cal.id, sig: s, at: pe.updated || new Date().toISOString() }); n++; continue;
          }
        }
        var body = Object.assign({ extendedProperties: { private: { mti: it.key } } }, it.ev), ne = await api('POST', '', body);
        await it.save({ id: ne.id, sig: s, at: ne.updated || new Date().toISOString() }); n++;
      }
      state.last = new Date(); state.err = ''; state.msg = n || back ? 'עודכנו ' + n + ' ביומן' + (back ? ', ' + back + ' עודכנו מהיומן' : '') : '';
    } catch (er) {
      state.err = er.code === 401 ? '' : er.code === 403 || er.code === 404 ? 'לחשבון הזה אין הרשאת כתיבה ליומן המדידות. צריך לשתף אותו מהיומן.' : 'הסנכרון עם היומן לא הצליח (' + (er.code || 'שגיאה') + '). ננסה שוב.';
    }
    state.busy = false; c().render();
  }

  // ---------- import "מדידה" meetings that are in the calendar but not in the system ----------
  function clean(s) { return String(s || '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|li)>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').trim(); }
  function parse(e) {
    var t = (e.summary || '').replace(/^\s*מדידה\s*-?\s*/, ''), parts = t.split(/\s+-\s+|-\s+|\s+-|-(?=[^\d])/).map(function (s) { return s.trim(); }).filter(Boolean);
    parts = parts.map(function (p) { return p.replace(/\s*\d{1,2}(:\d{2})?\s*-\s*\d{1,2}(:\d{2})?\s*$/, '').replace(/\s*(בוקר|סוף יום|בשעות הבוקר|אחרי \d+)\s*$/, '').trim(); }).filter(Boolean);
    var store = '', customer = '', city = '';
    if (parts.length >= 3) { store = parts[0]; customer = parts[1]; city = parts[2]; } else if (parts.length === 2) { store = parts[0]; city = parts[1]; } else customer = parts[0] || '';
    var d = clean(e.description), phone = (d.match(/0\d{1,2}-?\d{3}-?\d{4}|0\d{8,9}/) || [''])[0], num = (d.match(/(?:רכש|PO)\s*:?\s*([A-Z0-9]{3,})/i) || ['', ''])[1];
    var none = /אין צורך (בתשלום|לגבות)|לא צריכה? לשלם|שולמה מדידה|אין תשלום/.test(d), fee = (d.match(/(\d{3})\s*(?:ש"ח|ש״ח|₪|מזומן)?/) || ['', ''])[1];
    var w = evWhen(e) || {};
    return { store: store, customer: customer, city: city, phone: phone, num: num, address: e.location || '', notes: d.slice(0, 500), fee: none ? '' : (+fee >= 100 && +fee <= 1000 ? +fee : 150), collect: none ? 'none' : 'eli', date: w.d || '', time: w.t || '' };
  }
  async function importCal() {
    if (!token()) { connect(); return; }
    state.busy = true; state.msg = 'קורא את היומן…'; c().render();
    try {
      var now = new Date(), until = new Date(); until.setDate(until.getDate() + 60);
      var r = await api('GET', '', null, 'singleEvents=true&orderBy=startTime&maxResults=250&q=' + encodeURIComponent('מדידה') + '&timeMin=' + encodeURIComponent(new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString()) + '&timeMax=' + encodeURIComponent(until.toISOString()));
      var have = {}; c().st.all.forEach(function (o) { var cal = o.measure && o.measure.cal; if (cal && cal.id) have[cal.id] = 1; });
      var todo = (r.items || []).filter(function (e) { return /^\s*מדידה/.test(e.summary || '') && !have[e.id] && !(e.extendedProperties && e.extendedProperties.private && e.extendedProperties.private.mti); });
      state.busy = false; state.msg = '';
      if (!todo.length) { c().ask('ייבוא מהיומן', '<p>אין ביומן פגישות "מדידה" מהיום והלאה שעוד לא במערכת.</p>', 'סגירה'); c().render(); return; }
      var rows = todo.map(function (e) { var p = parse(e); return '<li><b>' + esc((p.date ? p.date.split('-').reverse().slice(0, 2).join('/') : '') + ' ' + p.time) + '</b> ' + esc(e.summary) + '</li>'; }).join('');
      var ok = await c().ask('ייבוא ' + todo.length + ' מדידות מהיומן', '<p>כל פגישה תיפתח כהזמנת מקלחון בשלב "ממתין למדידה", ותופיע אצל המודד. בפגישה ביומן לא ישתנה דבר.</p><ul class="ship-sum">' + rows + '</ul>', 'ייבוא');
      if (!ok) return;
      state.busy = true; var x = c(), me = x.me(), n = 0;
      for (var i = 0; i < todo.length; i++) {
        var e = todo[i], p = parse(e), at = new Date().toISOString(), ev = { s: 'wMeasure', at: at, by: me.email, byName: me.name || me.email, note: 'יובא מהיומן' };
        var m = { date: p.date, time: p.time, fee: p.fee, collect: p.collect, notes: p.notes }, o = { kind: 'shower', store: p.store, customer: p.customer, city: p.city, address: p.address, phone: p.phone, num: p.num, measurer: 'אלי', thick: '8', showers: [],
          stage: 'wMeasure', stageAt: at, createdAt: at, hold: null, history: [ev], agent: '', agentEmail: '', notes: '' };
        // remember the event, with the signature of what we would write, so the office's own text in the calendar is left as it is
        var tmp = Object.assign({ id: 'x' }, o, { measure: m }), it = null; x.st.all.push(tmp); it = items().filter(function (q) { return q.o === tmp; })[0]; x.st.all.pop();
        m.cal = { id: e.id, sig: it ? sig(it.ev) : '', at: e.updated || at }; o.measure = m;
        var ref = await x.col.add(o);
        try { await api('PATCH', '/' + encodeURIComponent(e.id), { extendedProperties: { private: { mti: ref.id + ':m' } } }); } catch (er) {}
        n++;
      }
      state.msg = 'יובאו ' + n + ' מדידות מהיומן';
    } catch (er) { state.err = er.code === 401 ? '' : 'הייבוא לא הצליח (' + (er.code || 'שגיאה') + ').'; }
    state.busy = false; c().render();
  }

  // ---------- the bar on top of the office's shower board ----------
  function barHtml() {
    if (!office() || c().st.kind !== 'shower') return '';
    var on = !!token();
    return '<div class="alert truck wcal"><strong>יומן המדידות</strong> ' +
      (on ? '<span class="chip ok">מחובר</span>' + (state.busy ? ' <span class="who">מסנכרן…</span>' : state.last ? ' <span class="who">סונכרן ' + pad(state.last.getHours()) + ':' + pad(state.last.getMinutes()) + '</span>' : '')
        : '<button class="btn small primary" type="button" data-wcal="connect">חיבור ליומן</button> <span class="who">כדי שמדידות, שירות ואיסופים ייכנסו ליומן ויתעדכנו ממנו</span>') +
      ' <button class="btn small" type="button" data-wcal="import">ייבוא מדידות מהיומן</button>' +
      (state.msg ? ' <span class="who">' + esc(state.msg) + '</span>' : '') + (state.err ? '<div class="tubmiss">' + esc(state.err) + '</div>' : '') + '</div>';
  }
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-wcal]'); if (!b || !c()) return;
    if (b.dataset.wcal === 'connect') connect(); else importCal();
  });
  // keep the calendar in step while an office screen is open: shortly after changes, and every few minutes
  var due = null;
  function poke() { if (!office() || !token()) return; clearTimeout(due); due = setTimeout(function () { sync(); }, 4000); }
  setInterval(function () { if (office() && token()) sync(true); }, 3 * 60000);
  SH.calBar = barHtml; SH.calPoke = poke; SH.calSync = sync;
})();
