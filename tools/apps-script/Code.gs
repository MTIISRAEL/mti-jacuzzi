// MTI · המרת שרטוט ידני של מקלחון (Google Apps Script)
// A thin, signed-in-only bridge between the shower measuring form and Claude: it holds the Anthropic key, checks that the caller
// is a user of the MTI system, and passes the request on. Everything about how a sketch is read lives in the site (shower-ai.js),
// so it can change without touching this script.
//
// Setup (once): Project Settings → Script Properties → add ANTHROPIC_API_KEY (the key from console.anthropic.com).
// Optional properties: MODEL (default below), MAX_TOKENS (default 4000).
// Deploy → New deployment → Web app → Execute as: Me · Who has access: Anyone → copy the URL ending in /exec.

var FIREBASE_API_KEY = 'AIzaSyCzf-vyfiBTWGgRFUpKOSLjv3EAmWR9i7w'; // the public web key of the mti-orders project
var PROJECT = 'mti-orders';
var ROLES = ['admin', 'office', 'measurer'];

function doPost(e) {
  try {
    var req = JSON.parse(e.postData.contents);
    var who = checkUser(req.idToken);
    if (!who) return out({ error: 'אין הרשאה. צריך להיות מחובר למערכת כמודד או כמשרד.' });
    var props = PropertiesService.getScriptProperties(), key = props.getProperty('ANTHROPIC_API_KEY');
    if (!key) return out({ error: 'המפתח של Anthropic עוד לא הוגדר בסקריפט.' });
    var body = {
      model: props.getProperty('MODEL') || 'claude-opus-5-5',
      max_tokens: Math.min(+req.max_tokens || 4000, +(props.getProperty('MAX_TOKENS') || 4000)),
      system: String(req.system || '').slice(0, 60000),
      messages: req.messages || [],
      tools: req.tools || undefined,
      tool_choice: req.tool_choice || undefined
    };
    var r = UrlFetchApp.fetch('https://api.anthropic.com/v1/messages', {
      method: 'post', contentType: 'application/json', muteHttpExceptions: true,
      headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      payload: JSON.stringify(body)
    });
    var code = r.getResponseCode(), res = JSON.parse(r.getContentText() || '{}');
    if (code !== 200) return out({ error: 'שגיאה מ-Anthropic (' + code + '): ' + ((res.error && res.error.message) || '') });
    return out({ ok: true, by: who, content: res.content, usage: res.usage });
  } catch (err) {
    return out({ error: 'שגיאה בשרת: ' + err });
  }
}

// the caller's Firebase sign-in, and their user record in the system (read with their own sign-in, as the rules allow)
function checkUser(idToken) {
  if (!idToken) return null;
  var r = UrlFetchApp.fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + FIREBASE_API_KEY, {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true, payload: JSON.stringify({ idToken: idToken }) });
  if (r.getResponseCode() !== 200) return null;
  var u = (JSON.parse(r.getContentText()).users || [])[0];
  if (!u || !u.email || !u.emailVerified) return null;
  var email = String(u.email).toLowerCase();
  var d = UrlFetchApp.fetch('https://firestore.googleapis.com/v1/projects/' + PROJECT + '/databases/(default)/documents/users/' + encodeURIComponent(email), {
    muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + idToken } });
  if (d.getResponseCode() !== 200) return null;
  var f = JSON.parse(d.getContentText()).fields || {}, role = f.role && f.role.stringValue;
  return ROLES.indexOf(role) > -1 ? email : null;
}

function out(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

// a quick check from the editor (Run → test): the key is there and Claude answers
function test() {
  var key = PropertiesService.getScriptProperties().getProperty('ANTHROPIC_API_KEY');
  var r = UrlFetchApp.fetch('https://api.anthropic.com/v1/messages', { method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    payload: JSON.stringify({ model: PropertiesService.getScriptProperties().getProperty('MODEL') || 'claude-opus-5-5', max_tokens: 50, messages: [{ role: 'user', content: 'ענה במילה אחת: עובד?' }] }) });
  Logger.log(r.getResponseCode() + ' ' + r.getContentText());
}
