/**
 * Transformation Challenge backend: Google Apps Script bound to a private Google Sheet.
 * No names, numbers, passwords or keys belong in this file. Keys go in Script Properties.
 *
 * Script Properties used:
 *   TEXTING       OFF (default), TEST or ON
 *   TEST_NUMBERS  comma-separated numbers that may receive texts in TEST mode
 *   DB            id of the TC database sheet, filled in by makeSignups
 *   SIGNUPS       id of the sign-up sheet, filled in by makeSignups
 *   RC_CLIENT_ID, RC_CLIENT_SECRET, RC_JWT, RC_NUMBER   RingCentral app and studio number
 */
var TZ = 'America/New_York', START = '2027-01-25', DAYS = 56, SESSION_DAYS = 90, CODE_MIN = 10;
var STUDIO = 'OTF Swampscott', SITE = 'https://otf-tc.github.io/Swampscott/';
var TABS = {
  Teams: ['id', 'name', 'keyword', 'color'],
  Staff: ['id', 'email', 'name', 'role', 'team', 'phone', 'active', 'invited'],
  Members: ['id', 'email', 'name', 'phone', 'team', 'texts', 'joined', 'scan1', 'scan2', 'flag', 'consentAt', 'invited'],
  States: ['id', 'json', 'updated'],
  Posts: ['id', 'team', 'authorId', 'author', 'staff', 'at', 'text', 'photo', 'pinned', 'texted'],
  Comments: ['id', 'post', 'authorId', 'author', 'at', 'text'],
  Cheers: ['id', 'post', 'who'],
  Photos: ['id', 'a', 'b', 'c', 'd'],
  Outreach: ['id', 'member', 'by', 'at', 'how', 'result', 'note', 'next', 'follow', 'done'],
  Outbox: ['id', 'to', 'text', 'status', 'at', 'tries', 'batch'],
  Texts: ['id', 'team', 'by', 'at', 'text', 'count'],
  Replies: ['id', 'member', 'at', 'text'],
  Sessions: ['hash', 'kind', 'person', 'expires']
};

/* ---------- sheet helpers ---------- */
var memo_ = {}, book_ = null, fast_ = null, dirty_ = {};
function sh_(n) { return (book_ = book_ || SpreadsheetApp.getActive()).getSheetByName(n); }
/**
 * Reading every tab takes seconds, so pages are drawn from a short-lived copy. Each tab has a version that
 * changes after every write, and a copy only counts if its version matches. Changes never use the copies.
 */
var QUICK = ['Teams', 'Staff', 'Members', 'States', 'Posts', 'Comments', 'Cheers', 'Outreach', 'Outbox', 'Texts', 'Replies', 'Sessions'];
function quick_() { memo_ = {}; fast_ = CacheService.getScriptCache().getAll(QUICK.map(function (n) { return 'v:' + n; }).concat(QUICK.map(function (n) { return 'd:' + n; }))); }
/** Runs every 10 minutes in the daytime to refresh the copies, so nobody waits for them after a quiet spell. Also picks up changes typed into the database by hand. */
function warm() {
  if (Number(Utilities.formatDate(new Date(), TZ, 'H')) < 4) return;
  memo_ = {}; fast_ = CacheService.getScriptCache().getAll(QUICK.map(function (n) { return 'v:' + n; })); QUICK.forEach(rows_);
}
function commit_() {
  SpreadsheetApp.flush(); var v = {}; Object.keys(dirty_).forEach(function (n) { v['v:' + n] = Utilities.getUuid(); });
  if (Object.keys(v).length) CacheService.getScriptCache().putAll(v, 21600); dirty_ = {};
}
function rows_(n) {
  if (memo_[n]) return memo_[n];
  var ver = fast_ && (fast_['v:' + n] || '0');
  if (fast_ && fast_['d:' + n]) { var d = JSON.parse(fast_['d:' + n]); if (d.v === ver) return (memo_[n] = d.r); }
  var r = read_(n);
  if (fast_ && QUICK.indexOf(n) >= 0) try { CacheService.getScriptCache().put('d:' + n, JSON.stringify({ v: ver, r: r }), 900); } catch (e) { /* too big to copy, which is fine */ }
  return r;
}
function read_(n) {
  var v = sh_(n).getDataRange().getValues(), h = TABS[n];
  return (memo_[n] = v.slice(1).map(function (r, i) {
    var o = { _r: i + 2 };
    h.forEach(function (k, j) { o[k] = r[j] instanceof Date ? Utilities.formatDate(r[j], TZ, 'yyyy-MM-dd') : r[j]; });
    return o;
  }).filter(function (o) { return o[h[0]] !== ''; }));
}
// A leading apostrophe keeps typed text as text: no formulas, no date conversion.
function cell_(v) { return typeof v === 'string' && v !== '' ? "'" + v : v === undefined || v === null ? '' : v; }
function line_(n, o) { return TABS[n].map(function (k) { return cell_(o[k]); }); }
function add_(n, list) {
  list = [].concat(list); if (!list.length) return;
  var s = sh_(n), at = s.getLastRow() + 1;
  s.getRange(at, 1, list.length, TABS[n].length).setValues(list.map(function (o) { return line_(n, o); }));
  delete memo_[n]; dirty_[n] = 1;
}
function put_(n, o) { dirty_[n] = 1; sh_(n).getRange(o._r, 1, 1, TABS[n].length).setValues([line_(n, o)]); }
function drop_(n, test) {
  var s = sh_(n);
  rows_(n).filter(test).map(function (o) { return o._r; }).sort(function (a, b) { return b - a; }).forEach(function (r) { s.deleteRow(r); });
  delete memo_[n]; dirty_[n] = 1;
}
function find_(n, k, v) { return rows_(n).filter(function (o) { return String(o[k]) === String(v); })[0]; }
function id_() { return Utilities.getUuid().replace(/-/g, '').slice(0, 16); }
function on_(v) { return v === true || String(v).toLowerCase() === 'true' || v === 1 || v === '1'; }
function now_() { return new Date().toISOString(); }
function today_() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'); }
function dayNo_() { return Math.round((Date.parse(today_()) - Date.parse(START)) / 864e5); }
function prop_(k) { return PropertiesService.getScriptProperties().getProperty(k) || ''; }
function hash_(s) { return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s).map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join(''); }
function str_(v, max) { return String(v === undefined || v === null ? '' : v).trim().slice(0, max); }
function phone_(v) { var d = String(v || '').replace(/\D/g, '').replace(/^1(?=\d{10}$)/, ''); return d.length === 10 ? d : ''; }
function email_(v) { return str_(v, 120).toLowerCase(); }
function fail_(m) { var e = new Error(m); e.shown = true; throw e; }

/* ---------- entry points ---------- */
function doGet() { return ContentService.createTextOutput('Transformation Challenge backend is running.'); }
function doPost(e) {
  var out;
  try { out = handle_(JSON.parse(e.postData.contents)); }
  catch (err) {
    if (!err.shown) console.error(err && err.stack || err);
    out = { error: err.shown ? err.message : 'Something went wrong. Try again in a minute.', signin: !!err.signin };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}
function handle_(q) {
  memo_ = {}; fast_ = null; dirty_ = {};
  if (q.a === 'start') return start_(q);
  if (q.a === 'verify') { var v = verify_(q); quick_(); return Object.assign(load_(who_(v.token, q.app), q), v); }
  if (q.a === 'load') { quick_(); return load_(who_(q.t, q.app), q); }
  quick_(); var me = who_(q.t, q.app); // checked again below, inside the lock, without the copies
  if (me.kind === 'kiosk' && q.a !== 'register' && q.a !== 'signout') fail_('Not allowed.');
  if (q.a === 'photo') return photo_(me, q);
  var f = Object.prototype.hasOwnProperty.call(DO, q.a) && DO[q.a];
  if (!f) fail_('Unknown request.');
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try { memo_ = {}; fast_ = null; me = who_(q.t, q.app); var r = f(me, q) || {}; commit_(); }
  finally { if (Object.keys(dirty_).length) commit_(); lock.releaseLock(); }
  if (q.a === 'signout') return { ok: true };
  if (me.kind === 'kiosk') return { ok: true, result: r };
  quick_(); var s = load_(who_(q.t, q.app), q); s.result = r; return s;
}

/* ---------- sign-in: email plus a one-time code, no passwords ---------- */
// The sign-up iPad has its own kind of session. It can add people and nothing else, so it never shows anyone's information.
function kind_(app) { return app === 'member' || app === 'kiosk' ? app : 'staff'; }
function mgrApp_(app) { return app === 'manage' || app === 'kiosk'; }
function person_(app, email) {
  if (app === 'member') return find_('Members', 'email', email);
  var p = rows_('Staff').filter(function (s) { return email_(s.email) === email && on_(s.active); })[0];
  return p && mgrApp_(app) === (p.role === 'manager') ? p : null;
}
function start_(q) {
  var em = email_(q.email), c = CacheService.getScriptCache(), k = 'n' + hash_(q.app + em), n = Number(c.get(k) || 0);
  if (!/^\S+@\S+\.\S+$/.test(em)) fail_('Enter a full email address.');
  if (n >= 4) fail_('Too many tries. Wait 10 minutes, then ask for a new code.');
  c.put(k, String(n + 1), 600);
  if (person_(q.app, em)) {
    var code = String(parseInt(hash_(Utilities.getUuid() + Utilities.getUuid()).slice(0, 10), 16) % 1000000); code = ('000000' + code).slice(-6);
    c.put('c' + hash_(q.app + em), JSON.stringify({ h: hash_(em + code), n: 0 }), CODE_MIN * 60);
    MailApp.sendEmail({ to: em, name: STUDIO, subject: 'Your sign-in code: ' + code, body: 'Your Transformation Challenge sign-in code is ' + code + '.\n\nIt works for ' + CODE_MIN + ' minutes. If you did not ask for it, you can ignore this email.\n\n' + STUDIO });
  }
  return { ok: true }; // the same answer either way, so nobody can test who is on the list
}
function verify_(q) {
  var em = email_(q.email), c = CacheService.getScriptCache(), k = 'c' + hash_(q.app + em), lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var v = JSON.parse(c.get(k) || 'null');
    if (!v || v.n >= 5) fail_('That code has expired. Ask for a new one.');
    if (hash_(em + str_(q.code, 6)) !== v.h) { v.n++; c.put(k, JSON.stringify(v), CODE_MIN * 60); fail_('That code does not match. Check it and try again.'); }
    c.remove(k);
    var p = person_(q.app, em); if (!p) fail_('Ask the front desk to add you.');
    var t = hash_(Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid());
    drop_('Sessions', function (s) { return s.expires < today_(); });
    add_('Sessions', { hash: hash_(t), kind: kind_(q.app), person: p.id, expires: new Date(Date.now() + SESSION_DAYS * 864e5).toISOString().slice(0, 10) });
    return { token: t };
  } finally { commit_(); lock.releaseLock(); }
}
function who_(t, app) {
  var s = t && find_('Sessions', 'hash', hash_(String(t))), p;
  if (s && s.expires >= today_() && s.kind === kind_(app)) p = find_(s.kind === 'member' ? 'Members' : 'Staff', 'id', s.person);
  if (p && s.kind !== 'member' && (!on_(p.active) || mgrApp_(app) !== (p.role === 'manager'))) p = null;
  if (!p) { var e = new Error('Please sign in again.'); e.shown = e.signin = true; throw e; }
  p.kind = s.kind; p.role = p.kind === 'staff' ? p.role : p.kind; p._s = s.hash; return p;
}

/** Emails a staff member the link to their app. Returns false if Google could not send it. */
function invite_(p) {
  var m = p.role === 'manager', link = SITE + (m ? 'manage/' : 'staff/'), t = p.team ? find_('Teams', 'id', p.team) : null, what = m ? 'management app' : 'coach and SA app';
  try {
    MailApp.sendEmail({ to: p.email, name: STUDIO, subject: 'You have access to the Transformation Challenge ' + what, body: 'Hi ' + p.name.replace(/^Coach /, '') + ',\n\n' +
      'You have been added to the Transformation Challenge ' + what + ' for ' + STUDIO + (t ? ', on ' + t.name : '') + '. ' + (m ? 'Use it to see who needs outreach, follow member progress and set up teams.' : 'Use it to post to your team, log check-ins and keep track of scans.') + '\n\n' +
      'To sign in:\n1. Open ' + link + '\n2. Enter this email address: ' + p.email + '\n3. Enter the 6-digit code we email you. There is no password.\n\n' +
      'If the code does not show up within a minute, check your spam folder, then ask a manager.\n\nThis app is for staff only, so please do not share the link with members.\n\n' + STUDIO });
    return true;
  } catch (e) { console.error(e && e.stack || e); return false; }
}

/** Emails a new member how to get into the app. Keeps some of the day's email allowance back for sign-in codes. */
function welcome_(m) {
  var t = m.team ? find_('Teams', 'id', m.team) : null, f = String(m.name || '').replace(/ \p{L}\.$/u, '');
  try {
    if (MailApp.getRemainingDailyQuota() <= 20) return false;
    MailApp.sendEmail({ to: m.email, name: STUDIO, subject: 'Get into your Transformation Challenge app', body: 'Hi' + (f ? ' ' + f : '') + ',\n\n' +
      'You are signed up for the Transformation Challenge at ' + STUDIO + (t ? ', and you are on ' + t.name : '') + '. The last step is to open the app and join your team.\n\n' +
      '1. On your phone, open ' + SITE + '\n2. Enter this email address: ' + m.email + '\n3. Enter the 6-digit code we email you. There is no password.\n\n' +
      'If the code does not show up within a minute, check your spam folder.\n\n' +
      'Dates to know:\n- First InBody scan: January 22 to 25\n- Challenge: January 25 to March 21\n- Final scan: March 19 to 21\n\nQuestions? Ask at the front desk.\n\n' + STUDIO });
    return true;
  } catch (e) { console.error(e && e.stack || e); return false; }
}

/* ---------- what each person is allowed to see ---------- */
function mgr_(me) { return me.role === 'manager'; }
function sees_(me, team) { return team === 'all' || mgr_(me) || team === me.team; }
function state_(id) { var r = find_('States', 'id', id); try { return r ? JSON.parse(r.json) : {}; } catch (e) { return {}; } }
function counts_(st) {
  var w = [0, 0, 0, 0, 0, 0, 0, 0]; Object.keys(st.log || {}).forEach(function (k) { if (st.log[k]) w[+k.split('-')[0] - 1]++; });
  return w;
}
function load_(me, q) {
  if (me.kind === 'kiosk') return { kiosk: true };
  if (me.kind === 'member' && !on_(me.joined)) { var nm = String(me.name || '').match(/^(.+?) (\p{L})\.?$/u) || []; return { join: true, pre: { f: nm[1] || '', l: nm[2] || '', ph: String(me.phone || ''), ok: on_(me.texts) } }; }
  var cw = Math.min(8, Math.max(1, Math.floor(dayNo_() / 7) + 1)), st = {}, staff = rows_('Staff').filter(function (s) { return on_(s.active); });
  rows_('States').forEach(function (r) { try { st[r.id] = JSON.parse(r.json); } catch (e) { st[r.id] = {}; } });
  var lead = function (t, role) { var p = staff.filter(function (s) { return s.team === t && s.role === role; })[0]; return p ? p.name : ''; };
  var all = rows_('Members');
  var teams = rows_('Teams').map(function (t) {
    var m = all.filter(function (x) { return x.team === t.id; });
    var n = m.reduce(function (s, x) { return s + counts_(st[x.id] || {})[cw - 1]; }, 0);
    return { id: t.id, n: t.name, w: String(t.keyword).toUpperCase(), c: /^#[0-9a-f]{6}$/i.test(t.color) ? t.color : '#8a7f78', coach: lead(t.id, 'coach'), sa: lead(t.id, 'sa'), avg: m.length ? n / m.length : 0, size: m.length, texts: me.kind === 'staff' ? m.filter(texts_).length : 0 };
  });
  var cheers = {}, mine = {}, com = {};
  rows_('Cheers').forEach(function (c) { cheers[c.post] = (cheers[c.post] || 0) + 1; if (c.who === me.id) mine[c.post] = 1; });
  rows_('Comments').forEach(function (c) { (com[c.post] = com[c.post] || []).push({ by: c.author, x: c.text }); });
  var posts = rows_('Posts').filter(function (p) { return sees_(me, p.team); }).slice(-150).reverse().map(function (p) {
    return { id: p.id, t: p.team, by: p.author, s: on_(p.staff) ? 1 : 0, ts: p.at, x: p.text, ph: p.photo, pin: on_(p.pinned) ? 1 : 0, txt: +p.texted || 0, ch: cheers[p.id] || 0, me: !!mine[p.id], cm: com[p.id] || [], own: p.authorId === me.id };
  });
  var out = { today: today_(), me: { id: me.id, n: me.name, team: me.team, role: me.role, sms: me.kind === 'member' ? on_(me.texts) : undefined }, teams: teams, posts: posts };
  if (me.kind === 'member') {
    out.st = st[me.id] || {};
    out.mem = all.filter(function (m) { return on_(m.joined) && m.team; }).map(function (m) { return { id: m.id, n: m.name, t: m.team, j: true }; });
    return out;
  }
  var see = all.filter(function (m) { return mgr_(me) || m.team; });
  out.mem = see.map(function (m) {
    var s = st[m.id] || {}, w = counts_(s), own = mgr_(me) || m.team === me.team;
    var o = { id: m.id, n: m.name || (mgr_(me) ? m.email : 'Not signed in yet'), t: m.team, j: on_(m.joined), sms: on_(m.texts), s1: on_(m.scan1), fs: on_(m.scan2), flag: m.flag, w: w };
    if (mgr_(me)) { o.em = m.email; o.inv = m.invited || ''; }
    if (own) o.five = s.five || {};
    if (me.role === 'coach' && m.team === me.team && s.goal) o.goal = s.goal;
    return o;
  });
  var ids = {}; see.forEach(function (m) { if (mgr_(me) || m.team === me.team) ids[m.id] = 1; });
  out.out = rows_('Outreach').filter(function (o) { return ids[o.member]; }).map(function (o) { return { id: o.id, m: o.member, by: o.by, d: o.at, h: o.how, r: o.result, n: o.note, x: o.next, f: o.follow, done: on_(o.done) }; });
  out.texts = rows_('Texts').filter(function (t) { return sees_(me, t.team); }).slice(-20).reverse().map(function (t) { return { id: t.id, t: t.team, by: t.by, ts: t.at, x: t.text, n: t.count }; });
  out.replies = rows_('Replies').filter(function (r) { return ids[r.member]; }).slice(-30).reverse().map(function (r) { return { m: r.member, ts: r.at, x: r.text }; });
  out.texting = (prop_('TEXTING') || 'OFF').toUpperCase(); out.number = prop_('RC_NUMBER');
  out.waiting = rows_('Outbox').filter(function (o) { return o.status === 'waiting'; }).length;
  if (mgr_(me)) { var seen = {}; rows_('Sessions').forEach(function (s) { if (s.kind === 'staff') seen[s.person] = 1; }); }
  if (mgr_(me) && prop_('SIGNUPS')) out.signups = 'https://docs.google.com/spreadsheets/d/' + prop_('SIGNUPS');
  if (mgr_(me)) out.staff = rows_('Staff').map(function (s) { return { inv: s.invited || '', seen: !!seen[s.id], id: s.id, em: s.email, n: s.name, role: s.role, t: s.team, ph: s.phone, on: on_(s.active) }; });
  if (!q.have && typeof CONTENT !== 'undefined') out.content = { CN: CONTENT.CN, FC: CONTENT.FC, EM: CONTENT.EM, SC: CONTENT.SC, ST: CONTENT.ST, XI: mgr_(me) ? CONTENT.XI : null };
  return out;
}
function photo_(me, q) {
  var p = find_('Posts', 'photo', str_(q.id, 40)); if (!p || !sees_(me, p.team)) fail_('Photo not found.');
  var f = find_('Photos', 'id', p.photo); return { data: 'data:image/jpeg;base64,' + f.a + f.b + f.c + f.d };
}

/* ---------- actions ---------- */
function staffOnly_(me) { if (me.kind !== 'staff') fail_('That is for staff.'); }
function mgrOnly_(me) { if (!mgr_(me)) fail_('That is for managers.'); }
function member_(me, id) { var m = find_('Members', 'id', id); if (!m || !(mgr_(me) || m.team === me.team)) fail_('Member not found on your team.'); return m; }
function team_(id) { var t = find_('Teams', 'id', id); if (!t) fail_('Choose a team.'); return t; }
function canPost_(me, t) { if (t !== 'all') team_(t); if (!(mgr_(me) || (t !== 'all' && t === me.team))) fail_('You can post to your own team.'); }
function postIn_(me, id) { var p = find_('Posts', 'id', id); if (!p || !sees_(me, p.team)) fail_('That post is gone.'); return p; }
var SAVE = { wk: 1, ww: 1, log: 1, goal: 1, hb: 1, bm: 1, five: 1 };

var DO = {
  signout: function (me) { drop_('Sessions', function (s) { return s.hash === me._s; }); },
  join: function (me, q) {
    if (me.kind !== 'member') fail_('That is for members.');
    var f = str_(q.first, 24).replace(/[^\p{L}\p{M}' -]/gu, ''), l = str_(q.last, 1).toUpperCase(), ph = phone_(q.phone);
    if (!f || !/^\p{L}$/u.test(l)) fail_('Enter your first name and last initial.');
    if (!ph) fail_('Enter a 10-digit mobile number.');
    var n = f[0].toUpperCase() + f.slice(1) + ' ' + l + '.', k = n, i = 2;
    while (rows_('Members').some(function (m) { return m.id !== me.id && m.name === k; })) k = n + ' ' + i++; // two people can share a name
    me.name = k; me.phone = ph; me.texts = q.ok === true; me.consentAt = q.ok === true ? now_() : ''; me.joined = true; put_('Members', me);
  },
  /** From the sign-up iPad. The answer never says whether an email was already on the list. */
  register: function (me, q) {
    if (me.kind !== 'kiosk') fail_('That is for the sign-up iPad.');
    var clean = function (v, n) { return str_(v, n).replace(/[^\p{L}\p{M}' -]/gu, ''); }, f = clean(q.first, 24), l = clean(q.last, 40), e = email_(q.email), ph = phone_(q.phone), yes = q.sms === true;
    if (!/\p{L}/u.test(f) || !/^\p{L}/u.test(l)) fail_('Enter your first and last name.');
    if (!/^\S+@\S+\.\S{2,}$/.test(e)) fail_('Enter a full email address.');
    if (yes && !ph) fail_('Enter a 10-digit mobile number for text check-ins.');
    if (!OPTIONS[q.option]) fail_('Choose the challenge or the bundle.');
    var s = list_(); if (!s) fail_('The sign-up sheet is not connected. Please tell the front desk.');
    var up = function (x) { return x[0].toUpperCase() + x.slice(1); }, m = find_('Members', 'email', e), nm = up(f) + ' ' + l[0].toUpperCase() + '.';
    if (!m) { m = { id: id_(), email: e, name: nm, phone: yes ? ph : '', team: balance_()(), texts: yes, joined: false, scan1: false, scan2: false, consentAt: yes ? now_() : '' }; add_('Members', m); }
    else if (!on_(m.joined)) { m.name = nm; if (yes) m.phone = ph; m.texts = yes; m.consentAt = yes ? now_() : ''; if (!m.team) m.team = balance_()(); put_('Members', m); }
    var st = state_(m.id), g = GOALS[q.goal];
    if (g && !st.goal) { st.goal = { p: q.goal }; var r = find_('States', 'id', m.id), o = { id: m.id, json: JSON.stringify(st), updated: now_() }; if (r) { o._r = r._r; put_('States', o); } else add_('States', o); }
    var sent = m.invited && m.invited !== 'wait' && Date.now() - Date.parse(m.invited) < 600000 ? true : hello_(m); put_('Members', m = Object.assign(find_('Members', 'id', m.id), { invited: m.invited }));
    var n = Math.max(1, s.getLastRow() - 1), ids = s.getRange(2, 7, n, 1).getValues().map(function (r) { return r[0]; }), at = ids.indexOf(m.id) + 2, day = Utilities.formatDate(new Date(), TZ, 'MMM d'), team = find_('Teams', 'id', m.team);
    if (at < 2) { at = s.getLastRow() + 1; s.getRange(at, 1, 1, 7).setValues([[up(f), up(l), e, yes ? ph : '', team ? team.name : '', on_(m.joined) ? 'Signed in' : 'Added. Can sign in now.', m.id].map(cell_)]); }
    s.getRange(at, 8, 1, 5).setValues([[yes ? 'Yes' : 'No', OPTIONS[q.option], g || 'Undecided', day, sent ? day : WAIT].map(cell_)]);
    return { team: team ? team.name : '', sent: sent };
  },
  sms: function (me, q) { if (me.kind !== 'member') fail_('Only the member can change this.'); me.texts = q.on === true; me.consentAt = q.on === true ? now_() : ''; put_('Members', me); },
  save: function (me, q) {
    var id = me.id;
    if (me.kind === 'staff') { if (q.k !== 'five') fail_('Not allowed.'); id = member_(me, q.m).id; }
    if (!SAVE[q.k]) fail_('Not allowed.');
    var s = state_(id), v = q.v || {};
    if (JSON.stringify(v).length > 6000) fail_('That is too long to save.');
    if (q.k === 'five' && me.kind === 'member') { v.m = v.m || {}; v.m[4] = s.five && s.five.m && s.five.m[4] ? 1 : 0; } // staff sign off the strength sheet
    if (q.k === 'log') Object.keys(v).forEach(function (k) { var p = k.split('-'), d = (p[0] - 1) * 7 + +p[1]; if (!/^[1-8]-[0-6]$/.test(k) || d > dayNo_()) delete v[k]; });
    s[q.k] = v; var r = find_('States', 'id', id), o = { id: id, json: JSON.stringify(s), updated: now_() };
    if (r) { o._r = r._r; put_('States', o); } else add_('States', o);
  },
  post: function (me, q) {
    canPost_(me, q.team); var x = str_(q.text, 1500), ph = '';
    if (q.photo) { var b = String(q.photo).replace(/^data:image\/jpeg;base64,/, ''); if (!/^[A-Za-z0-9+\/=]+$/.test(b) || b.length > 180000) fail_('That photo is too large.'); ph = id_(); add_('Photos', { id: ph, a: b.slice(0, 45000), b: b.slice(45000, 90000), c: b.slice(90000, 135000), d: b.slice(135000) }); }
    if (!x && !ph) fail_('Write something first.');
    var n = me.kind === 'staff' && q.also === true && x ? blast_(me, q.team, x) : 0;
    add_('Posts', { id: id_(), team: q.team, authorId: me.id, author: me.name, staff: me.kind === 'staff', at: now_(), text: x, photo: ph, pinned: false, texted: n });
    return { texted: n };
  },
  text: function (me, q) { staffOnly_(me); canPost_(me, q.team); var x = str_(q.text, 1000); if (!x) fail_('Write a message first.'); return { texted: send_(me, q.team, x) }; },
  comment: function (me, q) { var p = postIn_(me, q.id), x = str_(q.text, 600); if (!x) fail_('Write something first.'); add_('Comments', { id: id_(), post: p.id, authorId: me.id, author: me.name, at: now_(), text: x }); },
  cheer: function (me, q) { var p = postIn_(me, q.id), k = p.id + '|' + me.id; if (find_('Cheers', 'id', k)) drop_('Cheers', function (c) { return c.id === k; }); else add_('Cheers', { id: k, post: p.id, who: me.id }); },
  pin: function (me, q) { staffOnly_(me); var p = postIn_(me, q.id); canPost_(me, p.team); p.pinned = !on_(p.pinned); put_('Posts', p); },
  del: function (me, q) {
    var p = postIn_(me, q.id); if (p.authorId !== me.id) { staffOnly_(me); canPost_(me, p.team); }
    drop_('Comments', function (c) { return c.post === p.id; }); drop_('Cheers', function (c) { return c.post === p.id; }); if (p.photo) drop_('Photos', function (f) { return f.id === p.photo; }); drop_('Posts', function (o) { return o.id === p.id; });
  },
  outreach: function (me, q) {
    staffOnly_(me); var m = member_(me, q.m), r = str_(q.r, 30);
    rows_('Outreach').forEach(function (o) { if (o.member === m.id && !on_(o.done)) { o.done = true; put_('Outreach', o); } });
    add_('Outreach', { id: id_(), member: m.id, by: me.name, at: today_(), how: str_(q.h, 20), result: r, note: str_(q.n, 400), next: str_(q.x, 200), follow: /^\d{4}-\d\d-\d\d$/.test(q.f) ? q.f : '', done: false });
    if (r === 'Reached' && m.flag) { m.flag = ''; put_('Members', m); }
  },
  done: function (me, q) { staffOnly_(me); var o = find_('Outreach', 'id', q.id); if (!o) fail_('Not found.'); member_(me, o.member); o.done = true; put_('Outreach', o); },
  // The front desk marks scans and missed classes for every team.
  desk: function (me, q) { staffOnly_(me); var m = find_('Members', 'id', q.m); if (!m) fail_('Member not found.'); if (q.k === 'flag') m.flag = m.flag ? '' : 'Missed a planned class'; else if (q.k === 's1') m.scan1 = !on_(m.scan1); else if (q.k === 'fs') m.scan2 = !on_(m.scan2); else fail_('Not allowed.'); put_('Members', m); },
  assign: function (me, q) { mgrOnly_(me); var m = member_(me, q.m); if (q.team) team_(q.team); m.team = q.team || ''; put_('Members', m); },
  emails: function (me, q) {
    mgrOnly_(me); var have = {}, add = [], next = balance_(); rows_('Members').forEach(function (m) { have[m.email] = 1; });
    (q.list || []).slice(0, 500).forEach(function (e) { e = email_(e); if (/^\S+@\S+\.\S+$/.test(e) && !have[e]) { have[e] = 1; add.push({ id: id_(), email: e, team: next(), texts: false, joined: false, scan1: false, scan2: false }); } });
    // The first few go out now. The hourly check sends the rest, so a long list does not hold up the app.
    var sent = 0; add.forEach(function (m, i) { if (i < 15 && hello_(m)) sent++; else m.invited = 'wait'; });
    add_('Members', add); return { added: add.length, sent: sent };
  },
  member: function (me, q) {
    mgrOnly_(me); var e = email_(q.em); if (!/^\S+@\S+\.\S+$/.test(e)) fail_('Enter a full email address.');
    if (find_('Members', 'email', e)) fail_('That email is already on the list.');
    var t = q.team === 'auto' ? balance_()() : q.team || ''; if (t) team_(t);
    var m = { id: id_(), email: e, name: str_(q.n, 40), team: t, texts: false, joined: false, scan1: false, scan2: false }, sent = hello_(m);
    add_('Members', m); return { team: t ? team_(t).name : '', sent: sent };
  },
  /** Sends one member the app email, for anyone who was typed into the sheet or lost theirs. */
  welcome: function (me, q) {
    mgrOnly_(me); var m = member_(me, q.m); if (on_(m.joined)) fail_('They have already signed in.');
    if (m.invited && m.invited !== 'wait' && Date.now() - Date.parse(m.invited) < 600000) fail_('An email just went out. Wait 10 minutes to send another.');
    var sent = hello_(m); put_('Members', m); mailed_(m); return { sent: sent };
  },
  remove: function (me, q) { mgrOnly_(me); forget_([member_(me, q.m).id]); },
  staff: function (me, q) {
    mgrOnly_(me); var e = email_(q.em), n = str_(q.n, 40), role = q.role, p = q.id ? find_('Staff', 'id', q.id) : null;
    if (!/^\S+@\S+\.\S+$/.test(e) || !n || ['coach', 'sa', 'manager'].indexOf(role) < 0) fail_('Enter a name, email and role.');
    if (role !== 'manager') team_(q.team);
    if (q.ph && !phone_(q.ph)) fail_('Enter a 10-digit mobile number.');
    if (rows_('Staff').some(function (s) { return s.email === e && (!p || s.id !== p.id); })) fail_('That email is already on the staff list.');
    if (p && p.id === me.id && (role !== 'manager' || q.on === false)) fail_('You cannot remove your own access.');
    var o = { id: p ? p.id : id_(), email: e, name: n, role: role, team: role === 'manager' ? '' : q.team, phone: phone_(q.ph), active: q.on !== false, invited: p ? p.invited : '' }, r = {};
    if (o.active && (!p || p.email !== o.email)) { r.invited = invite_(o); o.invited = r.invited ? now_() : ''; }
    if (p) { o._r = p._r; put_('Staff', o); if (!o.active || o.email !== p.email) drop_('Sessions', function (s) { return s.person === o.id; }); } else add_('Staff', o);
    return r;
  },
  invite: function (me, q) {
    mgrOnly_(me); var p = find_('Staff', 'id', q.id); if (!p || !on_(p.active)) fail_('Turn on their access first.');
    if (p.invited && Date.now() - Date.parse(p.invited) < 600000) fail_('An invitation just went out. Wait 10 minutes to send another.');
    if (!invite_(p)) fail_('The email could not be sent. Try again tomorrow or share the link yourself.');
    p.invited = now_(); put_('Staff', p);
  },
  team: function (me, q) { mgrOnly_(me); var t = team_(q.id), n = str_(q.n, 30), w = str_(q.w, 12).toUpperCase().replace(/[^A-Z]/g, ''); if (!n || !w) fail_('Enter a team name and a one-word text keyword.'); if (['ALL', 'SEND', 'CANCEL', 'STOP', 'START', 'TEAMS', 'HELP', 'END', 'QUIT'].indexOf(w) >= 0 || rows_('Teams').some(function (o) { return o.id !== t.id && String(o.keyword).toUpperCase() === w; })) fail_('Choose a different keyword.'); t.name = n; t.keyword = w; put_('Teams', t); }
};
function forget_(ids) {
  unlist_(ids);
  var h = {}; ids.forEach(function (i) { h[i] = 1; }); var gone = {}, ph = {}, nums = {};
  rows_('Members').forEach(function (m) { if (h[m.id] && m.phone) nums[m.phone] = 1; });
  rows_('Posts').forEach(function (p) { if (h[p.authorId]) { gone[p.id] = 1; if (p.photo) ph[p.photo] = 1; } });
  drop_('Photos', function (f) { return ph[f.id]; }); drop_('Posts', function (p) { return gone[p.id]; });
  drop_('Comments', function (c) { return gone[c.post] || h[c.authorId]; }); drop_('Cheers', function (c) { return gone[c.post] || h[c.who]; });
  drop_('Outreach', function (o) { return h[o.member]; }); drop_('Replies', function (r) { return h[r.member]; }); drop_('States', function (s) { return h[s.id]; });
  drop_('Outbox', function (o) { return nums[o.to]; }); drop_('Sessions', function (s) { return s.kind === 'member' && h[s.person]; }); drop_('Members', function (m) { return h[m.id]; });
}

/* ---------- sign-up sheet: a separate Google Sheet that staff type into ---------- */
var SU = ['First name', 'Last name', 'Email', 'Mobile', 'Team', 'Status', 'ID', 'Text check-ins', 'Option', 'Goal', 'Signed up', 'App email sent'];
var OPTIONS = { tc: 'Challenge, $40', bundle: 'Bundle, $89' }, GOALS = { fat: 'Lose fat', muscle: 'Gain muscle' }, WAIT = 'Waiting';
/** Hands out teams one at a time, always the smallest, so the teams stay even. */
function balance_() {
  var T = rows_('Teams').map(function (t) { return t.id; }), n = {}; T.forEach(function (t) { n[t] = 0; });
  rows_('Members').forEach(function (m) { if (m.team in n) n[m.team]++; });
  return function () { var b = T.reduce(function (a, t) { return n[t] < n[a] ? t : a; }, T[0]); if (b) n[b]++; return b || ''; };
}
function list_() { var id = prop_('SIGNUPS'); if (!id) return null; try { return SpreadsheetApp.openById(id).getSheets()[0]; } catch (e) { console.error('Sign-up sheet: ' + e); return null; } }
function unlist_(ids) {
  var s = list_(); if (!s || s.getLastRow() < 2) return;
  s.getRange(2, 7, s.getLastRow() - 1, 1).getValues().map(function (r, i) { return ids.indexOf(r[0]) >= 0 ? i + 2 : 0; }).filter(Boolean).reverse().forEach(function (r) { s.deleteRow(r); });
}
/** Reads rows from the sign-up sheet into the app, then writes back each person's team and status. */
function signups_(s, from, n, teamEdited) {
  if (n < 1) return; var lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    memo_ = {}; var next = balance_(), M = rows_('Members'), T = rows_('Teams'), add = [], ids = {}, all = s.getRange(2, 7, Math.max(1, s.getLastRow() - 1), 1).getValues();
    all.forEach(function (r, i) { if (r[0]) ids[r[0]] = i + 2; });
    var name = function (id) { var t = T.filter(function (t) { return t.id === id; })[0]; return t ? t.name : ''; };
    var out = s.getRange(from, 1, n, 7).getValues().map(function (r, i) {
      var row = from + i, e = email_(r[2]), ph = phone_(r[3]), f = str_(r[0], 24), l = str_(r[1], 1).toUpperCase(), id = str_(r[6], 40), t = T.filter(function (t) { return t.name === r[4]; })[0], m;
      var nm = f ? f[0].toUpperCase() + f.slice(1) + (l ? ' ' + l + '.' : '') : '', bad = String(r[3]).trim() && !ph ? ' Check the mobile number.' : '';
      if (!e) return [r[4], id ? 'Email is missing. Still in the app.' : f || l || String(r[3]).trim() ? 'Add an email' : '', id];
      if (!/^\S+@\S+\.\S+$/.test(e)) return [r[4], 'Check the email', id];
      if (id) {
        m = M.filter(function (x) { return x.id === id; })[0]; if (!m) return [r[4], 'Removed from the app. Use a new row to add them again.', id];
        if (m.email !== e) { if (M.some(function (x) { return x.email === e; })) return [name(m.team), 'That email is already on the list', id]; m.email = e; m._x = 1; }
        if (!on_(m.joined)) { if (nm && m.name !== nm) { m.name = nm; m._x = 1; } if (ph && String(m.phone) !== ph) { m.phone = ph; m._x = 1; } }
        if (teamEdited && t && t.id !== m.team) { m.team = t.id; m._x = 1; }
        if (m._x && m._r) put_('Members', m);
      } else {
        m = M.filter(function (x) { return x.email === e; })[0];
        if (m && ids[m.id] && ids[m.id] !== row) return [name(m.team), 'Already on row ' + ids[m.id], ''];
        if (!m) { m = { id: id_(), email: e, name: nm, phone: ph, team: t ? t.id : next(), texts: false, joined: false, scan1: false, scan2: false }; M.push(m); add.push(m); }
        ids[m.id] = row;
      }
      return [name(m.team), (on_(m.joined) ? 'Signed in' : 'Added. Can sign in now.') + bad, m.id];
    });
    add_('Members', add); s.getRange(from, 5, n, 3).setValues(out.map(function (r) { return r.map(cell_); }));
  } finally { commit_(); lock.releaseLock(); }
}
function onSignup(e) { book_ = SpreadsheetApp.openById(prop_('DB')); var s = e.range.getSheet(), a = Math.max(2, e.range.getRow()), z = e.range.getLastRow(), c = e.range.getColumn(); if (s.getIndex() === 1) signups_(s, a, z - a + 1, c <= 5 && e.range.getLastColumn() >= 5); }
/** Once an hour: picks up anything missed and shows team changes made in the app. */
function syncSignups() { var s = list_(); if (s) { teamList_(s); signups_(s, 2, s.getLastRow() - 1, false); } resend_(); }
/** Sends the app emails still waiting, such as the rest of a long list or any held back by the daily limit. Locks for one person at a time so the apps stay usable. */
function resend_() {
  memo_ = {}; fast_ = null; var ids = rows_('Members').filter(function (m) { return m.invited === 'wait'; }).map(function (m) { return m.id; }), lock = LockService.getScriptLock(), stop = false;
  ids.slice(0, 80).forEach(function (id) {
    if (stop) return; lock.waitLock(30000);
    try { memo_ = {}; var m = find_('Members', 'id', id); if (!m || m.invited !== 'wait') return; if (on_(m.joined)) m.invited = ''; else if (!hello_(m)) { stop = true; return; } put_('Members', m); mailed_(m); }
    finally { commit_(); lock.releaseLock(); }
  });
}
/** Emails the app link and notes when, or marks it to be sent later. */
function hello_(m) { var ok = welcome_(m); m.invited = ok ? now_() : 'wait'; return ok; }
/** Shows the email date in the sign-up sheet if the person has a row there. */
function mailed_(m) {
  var s = list_(), n = s ? s.getLastRow() - 1 : 0; if (n < 1 || s.getMaxColumns() < SU.length || !m.invited) return;
  s.getRange(2, 7, n, 1).getValues().forEach(function (r, i) { if (r[0] === m.id) s.getRange(i + 2, 12, 1, 1).setValues([[cell_(m.invited === 'wait' ? WAIT : Utilities.formatDate(new Date(m.invited), TZ, 'MMM d'))]]); });
}
function teamList_(s) { memo_ = {}; s.getRange(2, 5, 999, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(rows_('Teams').map(function (t) { return t.name; }), true).setAllowInvalid(false).build()); }
/** Run once to create the sign-up sheet. */
function makeSignups() {
  PropertiesService.getScriptProperties().setProperty('DB', SpreadsheetApp.getActive().getId());
  if (!list_()) {
    var ss = SpreadsheetApp.create('TC sign-ups', 1000, 7), s = ss.getSheets()[0]; s.setName('Sign-ups');
    s.getRange(2, 1, 999, 4).setNumberFormat('@'); s.getRange(2, 5, 999, 2).setBackground('#f1e9da');
    s.setFrozenRows(1); [140, 100, 260, 140, 150, 300].forEach(function (w, i) { s.setColumnWidth(i + 1, w); }); s.hideColumns(7);
    s.getRange(1, 5).setNote('Fills in by itself with the smallest team. Choose another team to move someone.'); s.getRange(1, 6).setNote('Fills in by itself.');
    PropertiesService.getScriptProperties().setProperty('SIGNUPS', ss.getId()); teamList_(s);
  }
  var L = list_(), x = SU.length - L.getMaxColumns(); if (x > 0) L.insertColumnsAfter(L.getMaxColumns(), x); // the last five columns are filled in by the sign-up iPad
  L.getRange(1, 1, 1, SU.length).setValues([SU]).setFontWeight('bold').setBackground('#ff8633');
  ScriptApp.getProjectTriggers().forEach(function (t) { if (/^(onSignup|syncSignups|warm)$/.test(t.getHandlerFunction())) ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('onSignup').forSpreadsheet(prop_('SIGNUPS')).onEdit().create(); ScriptApp.newTrigger('syncSignups').timeBased().everyHours(1).create(); ScriptApp.newTrigger('warm').timeBased().everyMinutes(10).create();
  console.log('Sign-up sheet: https://docs.google.com/spreadsheets/d/' + prop_('SIGNUPS'));
}

/* ---------- team texts ---------- */
function texts_(m) { return on_(m.joined) && on_(m.texts) && !!m.phone; }
function group_(t) { return rows_('Members').filter(function (m) { return m.team && (t === 'all' || m.team === t) && texts_(m); }); }
function queue_(list) { add_('Outbox', list.map(function (o) { return { id: id_(), to: o.to, text: o.text, status: 'waiting', at: now_(), tries: 0, batch: o.batch || '' }; })); }
function blast_(me, t, x) {
  var g = group_(t), b = id_(), name = t === 'all' ? 'all teams' : team_(t).name;
  queue_(g.map(function (m) { return { to: m.phone, batch: b, text: STUDIO + ', ' + name + '. ' + me.name + ': ' + x + ' Reply STOP to opt out.' }; }));
  add_('Texts', { id: b, team: t, by: me.name, at: now_(), text: x, count: g.length }); return g.length;
}
function send_(me, t, x) { var n = blast_(me, t, x); add_('Posts', { id: id_(), team: t, authorId: me.id, author: me.name, staff: true, at: now_(), text: x, photo: '', pinned: false, texted: n }); return n; }

/** Runs every minute: reads new texts to the studio number, then sends what is waiting. */
function tick() {
  var lock = LockService.getScriptLock(); if (!lock.tryLock(5000)) return;
  try { memo_ = {}; if ((prop_('TEXTING') || 'OFF').toUpperCase() !== 'OFF') inbound_(); outbound_(); } finally { commit_(); lock.releaseLock(); }
}
function rc_(path, opt) {
  var c = CacheService.getScriptCache(), t = c.get('rc');
  if (!t) {
    var a = UrlFetchApp.fetch('https://platform.ringcentral.com/restapi/oauth/token', { method: 'post', muteHttpExceptions: true, headers: { Authorization: 'Basic ' + Utilities.base64Encode(prop_('RC_CLIENT_ID') + ':' + prop_('RC_CLIENT_SECRET')) }, payload: { grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: prop_('RC_JWT') } });
    if (a.getResponseCode() !== 200) throw new Error('RingCentral sign-in failed: ' + a.getResponseCode());
    var j = JSON.parse(a.getContentText()); t = j.access_token; c.put('rc', t, Math.max(60, Math.min(3000, j.expires_in - 120)));
  }
  var o = { method: 'get', muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + t } };
  if (opt) { o.method = 'post'; o.contentType = 'application/json'; o.payload = JSON.stringify(opt); }
  var r = UrlFetchApp.fetch('https://platform.ringcentral.com/restapi/v1.0/account/~/extension/~/' + path, o);
  if (r.getResponseCode() === 401) c.remove('rc');
  return { code: r.getResponseCode(), body: JSON.parse(r.getContentText() || '{}') };
}
function inbound_() {
  var P = PropertiesService.getScriptProperties(), since = P.getProperty('RC_SINCE'), t0 = now_();
  if (!since) { P.setProperty('RC_SINCE', t0); return; } // never act on old messages
  var from = new Date(Date.parse(since) - 120000).toISOString(), seen = JSON.parse(P.getProperty('RC_SEEN') || '[]');
  var r = rc_('message-store?messageType=SMS&direction=Inbound&perPage=100&dateFrom=' + encodeURIComponent(from));
  if (r.code !== 200) { console.error('RingCentral inbox: ' + r.code); return; }
  (r.body.records || []).slice().reverse().forEach(function (m) {
    if (seen.indexOf(String(m.id)) >= 0) return; seen.push(String(m.id));
    try { incoming_(phone_(m.from && m.from.phoneNumber), str_(m.subject, 1000)); } catch (e) { console.error(e && e.stack || e); }
  });
  P.setProperty('RC_SEEN', JSON.stringify(seen.slice(-200))); P.setProperty('RC_SINCE', t0);
}
/** The studio line also gets everyday texts, so anything that is not clearly ours is left alone. */
function incoming_(from, x) {
  if (!from || !x) return; var u = x.toUpperCase().trim();
  var s = rows_('Staff').filter(function (p) { return p.phone && String(p.phone) === from && on_(p.active); })[0];
  if (s) return command_(s, from, x, u);
  var ms = rows_('Members').filter(function (m) { return String(m.phone) === from; }); if (!ms.length) return;
  if (/^(STOP|STOPALL|UNSUBSCRIBE|CANCEL|END|QUIT)$/.test(u)) return ms.forEach(function (m) { m.texts = false; put_('Members', m); });
  if (/^(START|UNSTOP)$/.test(u)) return ms.forEach(function (m) { m.texts = true; m.consentAt = now_(); put_('Members', m); });
  var m = ms[0], two = new Date(Date.now() - 1728e5).toISOString();
  if (!m.team || !rows_('Texts').some(function (t) { return (t.team === 'all' || t.team === m.team) && t.at > two; })) return;
  add_('Replies', { id: id_(), member: m.id, at: now_(), text: x });
  queue_(rows_('Staff').filter(function (p) { return on_(p.active) && p.team === m.team && p.phone; }).map(function (p) { return { to: p.phone, text: m.name + ' replied: ' + x }; }));
}
function command_(s, from, x, u) {
  var P = PropertiesService.getScriptProperties(), k = 'PEND_' + s.id, p = JSON.parse(P.getProperty(k) || 'null'), say = function (t) { queue_([{ to: from, text: t }]); };
  if (p && Date.now() - p.at > 1800000) { P.deleteProperty(k); p = null; }
  if (u === 'SEND' && p) { P.deleteProperty(k); canPost_(s, p.t); return say('Sending to ' + send_(s, p.t, p.x) + ' members. It is on the board too.'); }
  if (u === 'CANCEL' && p) { P.deleteProperty(k); return say('Canceled. Nothing was sent.'); }
  if (u === 'SEND') return say('There is no message waiting. Start with your team word, then your message.');
  if (u === 'TEAMS') return say(rows_('Teams').filter(function (t) { return mgr_(s) || t.id === s.team; }).map(function (t) { return String(t.keyword).toUpperCase() + ': ' + t.name + ', ' + group_(t.id).length + ' get texts'; }).join('\n'));
  var w = u.split(/\s+/)[0].replace(/[^A-Z]/g, ''), body = x.trim().replace(/^\S+\s*/, ''), t = w === 'ALL' ? { id: 'all', name: 'all teams' } : rows_('Teams').filter(function (o) { return String(o.keyword).toUpperCase() === w; })[0];
  if (!t) return; // an ordinary text to the studio
  if (!(mgr_(s) || t.id === s.team)) { if (x.trim().split(/\s+/)[0] === w) say('You can text your own team. Ask a manager to message ' + t.name + '.'); return; }
  if (!body) return say('Add your message after ' + w + '.');
  P.setProperty(k, JSON.stringify({ t: t.id, x: body, at: Date.now() }));
  say('Ready to text ' + group_(t.id).length + ' members (' + t.name + '): "' + body.slice(0, 60) + (body.length > 60 ? '...' : '') + '" Reply SEND or CANCEL.');
}
function outbound_() {
  var mode = (prop_('TEXTING') || 'OFF').toUpperCase(), w = rows_('Outbox').filter(function (o) { return o.status === 'waiting'; }); if (!w.length) return;
  if (mode === 'OFF') { w.forEach(function (o) { o.status = 'not sent: texting is off'; put_('Outbox', o); }); return; }
  var hr = +Utilities.formatDate(new Date(), TZ, 'H'), ok = prop_('TEST_NUMBERS').split(',').map(phone_), staff = {}, off = {}, n = 0;
  rows_('Staff').forEach(function (s) { if (s.phone) staff[s.phone] = 1; }); rows_('Members').forEach(function (m) { if (m.phone && !on_(m.texts)) off[m.phone] = 1; });
  w.sort(function (a, b) { return !!staff[b.to] - !!staff[a.to]; });
  for (var i = 0; i < w.length && n < 30; i++) { // RingCentral allows about 40 a minute
    var o = w[i], f = '';
    if (mode !== 'ON' && ok.indexOf(String(o.to)) < 0) f = 'not sent: test mode';
    else if (!staff[o.to] && off[o.to]) f = 'not sent: opted out';
    else if (!staff[o.to] && (hr < 8 || hr >= 21)) continue; // members get texts from 8 AM to 9 PM only
    if (f) { o.status = f; put_('Outbox', o); continue; }
    var r = rc_('sms', { from: { phoneNumber: '+1' + phone_(prop_('RC_NUMBER')) }, to: [{ phoneNumber: '+1' + o.to }], text: o.text }); n++;
    if (r.code === 429) return;
    o.tries = +o.tries + 1; o.status = r.code < 300 ? 'sent' : o.tries >= 3 ? 'failed: ' + r.code : 'waiting'; put_('Outbox', o);
  }
}

/* ---------- setup, run from the sheet's TC menu ---------- */
function onOpen() { SpreadsheetApp.getUi().createMenu('TC app').addItem('1. Set up the sheet', 'setup').addItem('2. Start the text checker', 'startTimer').addItem('3. Make the sign-up sheet', 'makeSignups').addItem('Delete all member info', 'purge').addToUi(); }
function setup() {
  var ss = SpreadsheetApp.getActive();
  Object.keys(TABS).forEach(function (n) {
    var s = ss.getSheetByName(n) || ss.insertSheet(n);
    s.getRange(1, 1, 1, TABS[n].length).setValues([TABS[n]]); s.setFrozenRows(1);
  });
  memo_ = {};
  if (!rows_('Teams').length) add_('Teams', [['base', 'Team Base', 'BASE', '#2f9e44'], ['push', 'Team Push', 'PUSH', '#ff6a13'], ['allout', 'Team All Out', 'ALLOUT', '#d6242b'], ['tread', 'Team Tread', 'TREAD', '#2374c6'], ['row', 'Team Row', 'ROW', '#8b4fc2'], ['floor', 'Team Floor', 'FLOOR', '#b58a00']].map(function (t) { return { id: t[0], name: t[1], keyword: t[2], color: t[3] }; }));
  // The person who owns the Sheet is the first manager. They add everyone else in the management app.
  if (!rows_('Staff').length) add_('Staff', { id: id_(), email: email_(Session.getEffectiveUser().getEmail()), name: 'Studio owner', role: 'manager', team: '', phone: '', active: true });
  commit_();
}
function startTimer() { ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'tick') ScriptApp.deleteTrigger(t); }); ScriptApp.newTrigger('tick').timeBased().everyMinutes(1).create(); }
function purge() {
  var ui = SpreadsheetApp.getUi();
  if (ui.alert('Delete all member info?', 'This removes every member, post, text and note. It cannot be undone.', ui.ButtonSet.YES_NO) !== ui.Button.YES) return;
  var su = list_(); if (su && su.getLastRow() > 1) su.getRange(2, 1, su.getLastRow() - 1, SU.length).clearContent();
  ['Members', 'States', 'Posts', 'Comments', 'Cheers', 'Photos', 'Outreach', 'Outbox', 'Texts', 'Replies'].forEach(function (n) { memo_ = {}; drop_(n, function () { return true; }); });
  memo_ = {}; drop_('Sessions', function (s) { return s.kind === 'member'; }); commit_();
}
