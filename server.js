'use strict';
require('dotenv').config();
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('./src/db');
const reports = require('./src/reports');
const mail = require('./src/mail');

/* on Vercel, lets the reset email finish sending after the response; locally it just runs the promise */
let waitUntil = p => p;
try { ({ waitUntil } = require('@vercel/functions')); } catch { /* optional locally */ }

const PROD = process.env.NODE_ENV === 'production';
const PORT = Number(process.env.PORT) || 3000;
const SESSION_MS = 8 * 3600e3;
const BCRYPT_COST = 12;
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', BCRYPT_COST); // used so unknown emails take as long as real ones
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHOTO_MAX = 150 * 1024, RESET_MIN = 15;
const TYPES = ['question', 'tip', 'experience'];
const ICONS = ['sprout', 'flask', 'bug', 'droplets', 'wheat', 'package', 'book', 'leaf', 'tractor'];

/* Vercel only ships files the code visibly reads. This line makes sure public/logo.png (used by the PDF report) is included. */
try { fs.readFileSync(path.join(__dirname, 'public', 'logo.png')); } catch { /* logo is optional */ }

const app = express();
app.disable('x-powered-by');
if (process.env.TRUST_PROXY === '1') app.set('trust proxy', 1);

/* ---------- security headers ---------- */
app.use((req, res, next) => {
  res.set({
    'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'same-origin',
  });
  if (PROD) res.set('Strict-Transport-Security', 'max-age=15552000');
  next();
});

app.get('/', (req, res) => res.redirect('/home.html'));
app.use(express.static(path.join(__dirname, 'public')));   // on Vercel the CDN serves /public; this is for local use
app.use('/api/me/photo', express.json({ limit: '220kb' }));   // only the photo upload may be this big
app.use('/api', express.json({ limit: '20kb' }));
app.use('/api', (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

/* ---------- helpers ---------- */
const h = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const clean = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const sha = t => crypto.createHash('sha256').update(t).digest('hex');
const fail = (res, code, msg) => res.status(code).json({ error: msg });
const bad = (code, msg) => Object.assign(new Error(msg), { http: code });   // thrown inside helpers, answered by the error handler
const idOf = v => { const n = Number(v); return Number.isInteger(n) && n > 0 && n < 2147483647 ? n : 0; };   // keeps ids inside Postgres' integer range
const DUP = '23505', NO_REF = '23503';   // Postgres error codes: unique violation, foreign-key violation
const COOKIE = { user: 'ak_sid', admin: 'ak_asid' };
const cookieStr = (n, v, age) => `${n}=${v}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${PROD ? '; Secure' : ''}`;
const parseCookies = req => {
  const o = {};
  (req.headers.cookie || '').split(';').forEach(p => { const i = p.indexOf('='); if (i > 0) o[p.slice(0, i).trim()] = p.slice(i + 1).trim(); });
  return o;
};

async function startSession(res, kind, id) {
  const token = crypto.randomBytes(32).toString('hex');
  await db.run('DELETE FROM sessions WHERE expires_at < now()');
  await db.run("DELETE FROM rate_limits WHERE t < now() - interval '1 hour'");
  await db.run(`INSERT INTO sessions (token_hash, ${kind === 'admin' ? 'admin_id' : 'user_id'}, expires_at) VALUES (?, ?, ?)`,
    [sha(token), id, new Date(Date.now() + SESSION_MS)]);
  res.append('Set-Cookie', cookieStr(COOKIE[kind], token, SESSION_MS / 1000));
}
async function endSession(req, res, kind) {
  const t = req.cookies[COOKIE[kind]];
  if (t) await db.run('DELETE FROM sessions WHERE token_hash = ?', [sha(t)]);
  res.append('Set-Cookie', cookieStr(COOKIE[kind], '', 0));
}

/* brute-force protection, kept in the database so it works on serverless:
   5 wrong tries per account+IP, 30 per IP, every 15 minutes (the window starts at the first miss) */
const limited = async (key, max) => {
  const [t] = await db.query("SELECT n FROM rate_limits WHERE k = ? AND t > now() - interval '15 minutes'", [key]);
  return !!t && t.n >= max;
};
const miss = key => db.run(`INSERT INTO rate_limits (k, n, t) VALUES (?, 1, now())
  ON CONFLICT (k) DO UPDATE SET
    n = CASE WHEN rate_limits.t <= now() - interval '15 minutes' THEN 1 ELSE rate_limits.n + 1 END,
    t = CASE WHEN rate_limits.t <= now() - interval '15 minutes' THEN now() ELSE rate_limits.t END`, [key]);
const clearTries = key => db.run('DELETE FROM rate_limits WHERE k = ?', [key]);

/* ---------- one-time startup work (runs on the first request, so it also works on serverless) ---------- */
async function ensureSuperAdmin() {
  try {
    const [s] = await db.query("SELECT COUNT(*) AS n FROM admins WHERE role = 'super_admin'");
    if (s.n) return;
    const [first] = await db.query('SELECT id, username FROM admins ORDER BY (username = ?) DESC, id LIMIT 1', [process.env.ADMIN_USERNAME || '']);
    if (!first) return;
    await db.run("UPDATE admins SET role = 'super_admin' WHERE id = ?", [first.id]);
    console.log(`No super admin existed, so "${first.username}" was made one.`);
  } catch (e) { console.warn('Could not check admin roles: ' + e.message + '\nRun schema.sql so the admins table has a role column.'); }
}
let ready;
const init = () => ready || (ready = ensureSuperAdmin());
app.use('/api', h(async (req, res, next) => { await init(); next(); }));

/* ---------- CSRF + who is logged in ---------- */
app.use('/api', (req, res, next) => {
  if (req.method === 'GET') return next();
  if (req.get('x-ak') !== '1') return fail(res, 403, 'Request blocked.');
  const o = req.get('origin');
  if (o) { try { if (new URL(o).host !== req.get('host')) return fail(res, 403, 'Request blocked.'); } catch { return fail(res, 403, 'Request blocked.'); } }
  next();
});
app.use('/api', h(async (req, res, next) => {
  req.cookies = parseCookies(req); req.user = null; req.admin = null;
  const ut = req.cookies[COOKIE.user], at = req.cookies[COOKIE.admin];
  if (/^[a-f0-9]{64}$/.test(ut || '')) {
    const [u] = await db.query(`SELECT u.id, u.name, u.email, u.location, u.bio, ph.version AS photo FROM sessions s JOIN users u ON u.id = s.user_id
      LEFT JOIN user_photos ph ON ph.user_id = u.id
      WHERE s.token_hash = ? AND s.expires_at > now() AND u.status = 'active'`, [sha(ut)]);
    req.user = u || null;
  }
  if (/^[a-f0-9]{64}$/.test(at || '')) {
    const [a] = await db.query(`SELECT a.id, a.username, COALESCE(a.display_name, a.username) AS name, a.role, a.email FROM sessions s JOIN admins a ON a.id = s.admin_id
      WHERE s.token_hash = ? AND s.expires_at > now()`, [sha(at)]);
    req.admin = a || null;
  }
  /* a logged-in farmer cannot use the admin panel at the same time: they must log out first */
  if (req.user) req.admin = null;
  next();
}));
const needUser = (req, res, next) => (req.user ? next() : fail(res, 401, 'Please log in first.'));
const needAdmin = (req, res, next) => (req.admin ? next() : fail(res, 401, 'Administrator login required.'));
const needSuper = (req, res, next) => (!req.admin ? fail(res, 401, 'Administrator login required.') : req.admin.role === 'super_admin' ? next() : fail(res, 403, 'Only a super admin can do that.'));
const pub = u => ({ id: u.id, name: u.name, email: u.email, location: u.location, bio: u.bio, photo: Number(u.photo) || 0 });

/* ---------- accounts ---------- */
app.get('/api/me', (req, res) => res.json({ user: req.user && pub(req.user), admin: req.admin ? { id: req.admin.id, username: req.admin.username, name: req.admin.name, role: req.admin.role, email: req.admin.email || '' } : false }));

app.post('/api/signup', h(async (req, res) => {
  const name = clean(req.body.name, 100), email = clean(req.body.email, 190).toLowerCase(), location = clean(req.body.location, 150);
  const pw = typeof req.body.password === 'string' ? req.body.password : '';
  if (!name) return fail(res, 400, 'Please enter your full name.');
  if (!EMAIL_RE.test(email)) return fail(res, 400, 'Please enter a valid email address.');
  if (pw.length < 8) return fail(res, 400, 'Use a password with at least 8 characters.');
  if (Buffer.byteLength(pw) > 72) return fail(res, 400, 'Password is too long (72 bytes max).');
  if (pw !== req.body.confirm) return fail(res, 400, 'Passwords do not match.');
  const hash = await bcrypt.hash(pw, BCRYPT_COST);
  let id;
  try { id = (await db.run('INSERT INTO users (name, email, password_hash, location) VALUES (?, ?, ?, ?) RETURNING id', [name, email, hash, location])).insertId; }
  catch (e) { if (e.code === DUP) return fail(res, 409, 'An account with this email already exists. Log in instead.'); throw e; }
  await endSession(req, res, 'admin');
  await startSession(res, 'user', id);
  res.json({ ok: true });
}));

app.post('/api/login', h(async (req, res) => {
  const email = clean(req.body.email, 190).toLowerCase(), pw = typeof req.body.password === 'string' ? req.body.password : '';
  const k1 = `u|${req.ip}|${email}`, k2 = `u|${req.ip}`;
  if (await limited(k1, 5) || await limited(k2, 30)) return fail(res, 429, 'Too many attempts. Please wait 15 minutes and try again.');
  const [u] = await db.query('SELECT id, password_hash, status FROM users WHERE email = ?', [email]);
  const ok = await bcrypt.compare(pw, u ? u.password_hash : DUMMY_HASH);
  if (!u || !ok) { await miss(k1); await miss(k2); return fail(res, 401, 'Email or password is incorrect.'); }
  if (u.status !== 'active') return fail(res, 403, 'This account is suspended. Contact the administrator.');
  await clearTries(k1);
  await db.run('UPDATE users SET last_login_at = now() WHERE id = ?', [u.id]);
  await endSession(req, res, 'admin');
  await startSession(res, 'user', u.id);
  res.json({ ok: true });
}));

app.post('/api/logout', h(async (req, res) => { await endSession(req, res, 'user'); res.json({ ok: true }); }));

app.put('/api/me', needUser, h(async (req, res) => {
  const name = clean(req.body.name, 100), location = clean(req.body.location, 150), bio = clean(req.body.bio, 500);
  if (!name) return fail(res, 400, 'Name cannot be empty.');
  await db.run('UPDATE users SET name = ?, location = ?, bio = ? WHERE id = ?', [name, location, bio, req.user.id]);
  res.json({ user: { ...pub(req.user), name, location, bio } });
}));

/* ---------- profile photo (the browser shrinks it to a small square JPEG before sending) ---------- */
app.put('/api/me/photo', needUser, h(async (req, res) => {
  const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/.exec(typeof req.body.image === 'string' ? req.body.image : '');
  const buf = m ? Buffer.from(m[1], 'base64') : null;
  if (!buf || buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8 || buf[2] !== 0xff) return fail(res, 400, 'Choose a valid picture.');
  if (buf.length > PHOTO_MAX) return fail(res, 400, 'That picture is too large.');
  const version = Date.now();
  await db.run('INSERT INTO user_photos (user_id, data, version) VALUES (?, ?, ?) ON CONFLICT (user_id) DO UPDATE SET data = EXCLUDED.data, version = EXCLUDED.version', [req.user.id, buf, version]);
  res.json({ photo: version });
}));
app.delete('/api/me/photo', needUser, h(async (req, res) => {
  await db.run('DELETE FROM user_photos WHERE user_id = ?', [req.user.id]);
  res.json({ photo: 0 });
}));
app.get('/api/avatar/:id', h(async (req, res) => {
  const [p] = await db.query('SELECT data FROM user_photos WHERE user_id = ?', [idOf(req.params.id)]);
  if (!p) return fail(res, 404, 'Not found.');
  res.set({ 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=86400' });   // the ?v= in the link changes with each new photo
  res.send(p.data);
}));

/* ---------- forgot password (farmers and admins): a 6-digit code is emailed, then used to set a new password ---------- */
const ACCOUNTS = {
  user: { table: 'users', fk: 'user_id', login: 'u.email AS login', key: 'u' },
  admin: { table: 'admins', fk: 'admin_id', login: 'u.username AS login', key: 'a' },
};
const findAccount = async (kind, email) => (await db.query(`SELECT u.id, u.email, ${ACCOUNTS[kind].login} FROM ${ACCOUNTS[kind].table} u WHERE u.email = ?`, [email]))[0];

async function sendResetCode(kind, email) {
  const a = await findAccount(kind, email);
  if (!a) return;
  const code = String(crypto.randomInt(0, 1e6)).padStart(6, '0');
  await db.run('DELETE FROM password_resets WHERE kind = ? AND account_id = ?', [kind, a.id]);
  await db.run('INSERT INTO password_resets (kind, account_id, code_hash, expires_at) VALUES (?, ?, ?, ?)',
    [kind, a.id, sha(`${kind}:${a.id}:${code}`), new Date(Date.now() + RESET_MIN * 60e3)]);
  await mail.sendResetCode(a.email, code, { minutes: RESET_MIN, username: kind === 'admin' ? a.login : '' });
}
app.post('/api/password/forgot', h(async (req, res) => {
  const kind = req.body.kind === 'admin' ? 'admin' : 'user', email = clean(req.body.email, 190).toLowerCase();
  if (!EMAIL_RE.test(email)) return fail(res, 400, 'Please enter a valid email address.');
  const k1 = `f|${kind}|${email}`, k2 = `f|${req.ip}`;
  if (await limited(k1, 3) || await limited(k2, 10)) return fail(res, 429, 'Too many attempts. Please wait 15 minutes and try again.');
  await miss(k1); await miss(k2);
  /* the email is sent before answering (serverless functions can be frozen once the response is sent).
     Errors are only logged, and the answer is always the same, so nobody can find out which emails have accounts */
  await sendResetCode(kind, email).catch(e => console.error('Could not send reset code: ' + e.message));
  res.json({ ok: true });
}));
app.post('/api/password/reset', h(async (req, res) => {
  const kind = req.body.kind === 'admin' ? 'admin' : 'user', email = clean(req.body.email, 190).toLowerCase();
  const code = clean(req.body.code, 6), pw = typeof req.body.password === 'string' ? req.body.password : '';
  if (pw.length < 8) return fail(res, 400, 'Use a password with at least 8 characters.');
  if (Buffer.byteLength(pw) > 72) return fail(res, 400, 'Password is too long (72 bytes max).');
  if (pw !== req.body.confirm) return fail(res, 400, 'Passwords do not match.');
  const k = `p|${req.ip}`;
  if (await limited(k, 20)) return fail(res, 429, 'Too many attempts. Please wait 15 minutes and try again.');
  const wrong = async () => { await miss(k); return fail(res, 400, 'That code is wrong or has expired. Request a new one.'); };
  const a = await findAccount(kind, email);
  if (!a) return wrong();
  /* count the attempt first: each code allows 5 guesses */
  const t = await db.run('UPDATE password_resets SET attempts = attempts + 1 WHERE kind = ? AND account_id = ? AND attempts < 5 AND expires_at > now()', [kind, a.id]);
  if (!t.affectedRows) return wrong();
  const used = await db.run('DELETE FROM password_resets WHERE kind = ? AND account_id = ? AND code_hash = ?', [kind, a.id, sha(`${kind}:${a.id}:${code}`)]);
  if (!used.affectedRows) return wrong();
  const { table, fk, key } = ACCOUNTS[kind];
  await db.run(`UPDATE ${table} SET password_hash = ? WHERE id = ?`, [await bcrypt.hash(pw, BCRYPT_COST), a.id]);
  await db.run(`DELETE FROM sessions WHERE ${fk} = ?`, [a.id]);   // sign out everywhere
  const login = String(a.login).toLowerCase().replace(/[\\%_]/g, '\\$&');
  await db.run("DELETE FROM rate_limits WHERE k LIKE ? ESCAPE '\\'", [`${key}|%|${login}`]);
  res.json({ ok: true });
}));

/* ---------- learn ---------- */
app.get('/api/info', h(async (req, res) => {
  const arts = await db.query('SELECT id, icon, title, summary FROM info_articles ORDER BY id');
  const pts = await db.query('SELECT article_id, text FROM info_points ORDER BY article_id, "position", id');
  res.json({ articles: arts.map(a => ({ ...a, points: pts.filter(p => p.article_id === a.id).map(p => p.text) })) });
}));

/* ---------- community ---------- */
async function fetchPosts({ userId = 0, viewerId = 0, limit = 200 } = {}) {
  const rows = await db.query(`SELECT p.id, p.user_id AS uid, u.name, p.type, p.title, p.body, p.created_at, ph.version AS photo,
      (SELECT COUNT(*) FROM post_helpful h WHERE h.post_id = p.id) AS helpful,
      EXISTS (SELECT 1 FROM post_helpful h WHERE h.post_id = p.id AND h.user_id = ?) AS mine
    FROM posts p JOIN users u ON u.id = p.user_id LEFT JOIN user_photos ph ON ph.user_id = u.id ${userId ? 'WHERE p.user_id = ?' : ''}
    ORDER BY p.created_at DESC, p.id DESC LIMIT ${Math.min(Number(limit) || 200, 1000)}`, userId ? [viewerId, userId] : [viewerId]);
  const ids = rows.map(r => r.id);
  const cs = ids.length ? await db.query(`SELECT c.post_id, c.user_id AS uid, u.name, c.body, c.created_at, ph.version AS photo FROM comments c JOIN users u ON u.id = c.user_id
      LEFT JOIN user_photos ph ON ph.user_id = u.id
      WHERE c.post_id IN (${ids.map(() => '?').join(',')}) ORDER BY c.created_at, c.id`, ids) : [];
  return rows.map(r => ({
    id: r.id, uid: r.uid, name: r.name, type: r.type, title: r.title, body: r.body, time: new Date(r.created_at).getTime(),
    helpful: r.helpful, mine: !!r.mine, photo: Number(r.photo) || 0,
    comments: cs.filter(c => c.post_id === r.id).map(c => ({ uid: c.uid, name: c.name, photo: Number(c.photo) || 0, text: c.body, time: new Date(c.created_at).getTime() })),
  }));
}
app.get('/api/posts', h(async (req, res) => res.json({ posts: await fetchPosts({ viewerId: req.user ? req.user.id : 0 }) })));
app.get('/api/me/posts', needUser, h(async (req, res) => res.json({ posts: await fetchPosts({ userId: req.user.id, viewerId: req.user.id }) })));

app.post('/api/posts', needUser, h(async (req, res) => {
  const type = req.body.type, title = clean(req.body.title, 100), body = clean(req.body.body, 5000);
  if (!TYPES.includes(type)) return fail(res, 400, 'Choose a post type.');
  if (!title || !body) return fail(res, 400, 'Add a title and a message first.');
  const r = await db.run('INSERT INTO posts (user_id, type, title, body) VALUES (?, ?, ?, ?) RETURNING id', [req.user.id, type, title, body]);
  res.status(201).json({ id: r.insertId });
}));
app.delete('/api/posts/:id', needUser, h(async (req, res) => {
  const r = await db.run('DELETE FROM posts WHERE id = ? AND user_id = ?', [idOf(req.params.id), req.user.id]);
  r.affectedRows ? res.json({ ok: true }) : fail(res, 404, 'Post not found.');
}));
app.post('/api/posts/:id/helpful', needUser, h(async (req, res) => {
  const id = idOf(req.params.id);
  const del = await db.run('DELETE FROM post_helpful WHERE post_id = ? AND user_id = ?', [id, req.user.id]);
  if (!del.affectedRows) {
    try { await db.run('INSERT INTO post_helpful (post_id, user_id) VALUES (?, ?) ON CONFLICT DO NOTHING', [id, req.user.id]); }
    catch (e) { if (e.code === NO_REF) return fail(res, 404, 'Post not found.'); throw e; }
  }
  res.json({ ok: true });
}));
app.post('/api/posts/:id/comments', needUser, h(async (req, res) => {
  const text = clean(req.body.text, 300);
  if (!text) return fail(res, 400, 'Write a comment first.');
  try { await db.run('INSERT INTO comments (post_id, user_id, body) VALUES (?, ?, ?)', [idOf(req.params.id), req.user.id, text]); }
  catch (e) { if (e.code === NO_REF) return fail(res, 404, 'Post not found.'); throw e; }
  res.status(201).json({ ok: true });
}));

/* ---------- admin ---------- */
app.post('/api/admin/login', h(async (req, res) => {
  if (req.user) return fail(res, 403, 'You are logged in as a farmer. Log out first to use the admin panel.');
  const username = clean(req.body.username, 60), pw = typeof req.body.password === 'string' ? req.body.password : '';
  const k1 = `a|${req.ip}|${username.toLowerCase()}`, k2 = `a|${req.ip}`;
  if (await limited(k1, 5) || await limited(k2, 15)) return fail(res, 429, 'Too many attempts. Please wait 15 minutes and try again.');
  const [a] = await db.query('SELECT id, password_hash FROM admins WHERE username = ?', [username]);
  const ok = await bcrypt.compare(pw, a ? a.password_hash : DUMMY_HASH);
  if (!a || !ok) { await miss(k1); await miss(k2); return fail(res, 401, 'Incorrect username or password.'); }
  await clearTries(k1);
  await startSession(res, 'admin', a.id);
  res.json({ ok: true });
}));
app.post('/api/admin/logout', h(async (req, res) => { await endSession(req, res, 'admin'); res.json({ ok: true }); }));

/* ---------- admin applications (a visitor applies, or an admin adds someone; an admin must approve) ---------- */
const USER_RE = /^[A-Za-z0-9_.-]{3,30}$/, MAX_PENDING_ADMINS = 50;
async function createAdminRequest(b, byAdminId) {
  const name = clean(b.name, 100), username = clean(b.username, 60), reason = clean(b.reason, 300);
  const email = clean(b.email, 190).toLowerCase();
  const pw = typeof b.password === 'string' ? b.password : '';
  if (!name) throw bad(400, 'Please enter your full name.');
  if (!USER_RE.test(username)) throw bad(400, 'Username: 3-30 letters, numbers, dot, dash or underscore.');
  if (!EMAIL_RE.test(email)) throw bad(400, 'Please enter a valid email address.');
  if (pw.length < 8) throw bad(400, 'Use a password with at least 8 characters.');
  if (Buffer.byteLength(pw) > 72) throw bad(400, 'Password is too long (72 bytes max).');
  if (pw !== b.confirm) throw bad(400, 'Passwords do not match.');
  /* one generic message, so the public form cannot be used to discover which admin usernames exist */
  const taken = () => bad(409, 'That username or email cannot be used. Please choose another.');
  const [a] = await db.query('SELECT COUNT(*) AS n FROM admins WHERE username = ? OR email = ?', [username, email]);
  if (a.n) throw taken();
  const [p] = await db.query("SELECT COUNT(*) AS n, COALESCE(SUM(((username = ? OR email = ?))::int), 0) AS dup FROM admin_requests WHERE status = 'pending'", [username, email]);
  if (Number(p.dup)) throw taken();
  if (p.n >= MAX_PENDING_ADMINS) throw bad(429, 'Too many requests are waiting. Please try again later.');
  const hash = await bcrypt.hash(pw, BCRYPT_COST);
  await db.run('INSERT INTO admin_requests (full_name, username, email, password_hash, reason, requested_by) VALUES (?, ?, ?, ?, ?, ?)',
    [name, username, email, hash, reason, byAdminId || null]);
}
app.post('/api/admin/apply', h(async (req, res) => {
  const k = `r|${req.ip}`;
  if (await limited(k, 5)) return fail(res, 429, 'Too many attempts. Please wait 15 minutes and try again.');
  await miss(k);
  await createAdminRequest(req.body, null);
  res.status(201).json({ ok: true });
}));
app.post('/api/admin/add', needSuper, h(async (req, res) => {
  await createAdminRequest(req.body, req.admin.id);
  res.status(201).json({ ok: true });
}));
app.get('/api/admin/requests', needSuper, h(async (req, res) => {
  const rows = await db.query(`SELECT r.id, r.full_name, r.username, r.email, r.reason, r.status, r.created_at, COALESCE(a.display_name, a.username) AS by_admin
    FROM admin_requests r LEFT JOIN admins a ON a.id = r.requested_by
    ORDER BY (r.status = 'pending') DESC, r.created_at DESC LIMIT 100`);
  res.json({ requests: rows.map(r => ({ id: r.id, name: r.full_name, username: r.username, email: r.email, reason: r.reason, status: r.status, by: r.by_admin, time: new Date(r.created_at).getTime() })) });
}));
app.post('/api/admin/requests/:id/approve', needSuper, h(async (req, res) => {
  const id = idOf(req.params.id), role = req.body.role === 'super_admin' ? 'super_admin' : 'admin';
  await db.tx(async t => {
    const [r] = await t.query("SELECT id, full_name, username, email, password_hash FROM admin_requests WHERE id = ? AND status = 'pending' FOR UPDATE", [id]);
    if (!r) throw bad(404, 'That request was already handled.');
    try { await t.run('INSERT INTO admins (username, email, password_hash, display_name, role) VALUES (?, ?, ?, ?, ?)', [r.username, r.email || null, r.password_hash, r.full_name, role]); }
    catch (e) { if (e.code === DUP) throw bad(409, 'That username or email already belongs to an administrator.'); throw e; }
    await t.run("UPDATE admin_requests SET status = 'approved', password_hash = '', reviewed_by = ?, reviewed_at = now() WHERE id = ?", [req.admin.id, id]);
  });
  res.json({ ok: true });
}));
app.post('/api/admin/requests/:id/reject', needSuper, h(async (req, res) => {
  const r = await db.run("UPDATE admin_requests SET status = 'rejected', password_hash = '', reviewed_by = ?, reviewed_at = now() WHERE id = ? AND status = 'pending'", [req.admin.id, idOf(req.params.id)]);
  r.affectedRows ? res.json({ ok: true }) : fail(res, 404, 'That request was already handled.');
}));

/* every admin sets the email that password reset codes are sent to (their current password is required) */
app.put('/api/admin/email', needAdmin, h(async (req, res) => {
  const email = clean(req.body.email, 190).toLowerCase(), pw = typeof req.body.password === 'string' ? req.body.password : '';
  if (!EMAIL_RE.test(email)) return fail(res, 400, 'Please enter a valid email address.');
  const k = `e|${req.admin.id}`;
  if (await limited(k, 5)) return fail(res, 429, 'Too many attempts. Please wait 15 minutes and try again.');
  const [a] = await db.query('SELECT password_hash FROM admins WHERE id = ?', [req.admin.id]);
  if (!(await bcrypt.compare(pw, a.password_hash))) { await miss(k); return fail(res, 403, 'Your password is incorrect.'); }
  try { await db.run('UPDATE admins SET email = ? WHERE id = ?', [email, req.admin.id]); }
  catch (e) { if (e.code === DUP) return fail(res, 409, 'Another administrator already uses that email.'); throw e; }
  await db.run("DELETE FROM password_resets WHERE kind = 'admin' AND account_id = ?", [req.admin.id]);
  res.json({ email });
}));

/* ---------- manage administrators (super admin only) ---------- */
app.get('/api/admin/admins', needSuper, h(async (req, res) => {
  const rows = await db.query("SELECT id, username, COALESCE(display_name, username) AS name, role, created_at FROM admins ORDER BY (role = 'super_admin') DESC, id");
  res.json({ admins: rows.map(a => ({ id: a.id, username: a.username, name: a.name, role: a.role, created: new Date(a.created_at).getTime(), me: a.id === req.admin.id })) });
}));
app.patch('/api/admin/admins/:id', needSuper, h(async (req, res) => {
  const id = idOf(req.params.id), role = req.body.role;
  if (!['super_admin', 'admin'].includes(role)) return fail(res, 400, 'Invalid role.');
  if (id === req.admin.id) return fail(res, 400, 'You cannot change your own role.');
  await db.tx(async t => {
    await t.query("SELECT id FROM admins WHERE role = 'super_admin' FOR UPDATE");
    const [target] = await t.query('SELECT id FROM admins WHERE id = ? FOR UPDATE', [id]);
    if (!target) throw bad(404, 'Administrator not found.');
    await t.run('UPDATE admins SET role = ? WHERE id = ?', [role, id]);
    const [s] = await t.query("SELECT COUNT(*) AS n FROM admins WHERE role = 'super_admin'");
    if (!s.n) throw bad(409, 'There must always be at least one super admin.');
  });
  res.json({ ok: true });
}));
app.delete('/api/admin/admins/:id', needSuper, h(async (req, res) => {
  const id = idOf(req.params.id);
  if (id === req.admin.id) return fail(res, 400, 'You cannot remove your own account.');
  await db.tx(async t => {
    await t.query("SELECT id FROM admins WHERE role = 'super_admin' FOR UPDATE");
    const [target] = await t.query('SELECT id FROM admins WHERE id = ? FOR UPDATE', [id]);
    if (!target) throw bad(404, 'Administrator not found.');
    await t.run('DELETE FROM sessions WHERE admin_id = ?', [id]);
    await t.run('DELETE FROM admins WHERE id = ?', [id]);
    const [s] = await t.query("SELECT COUNT(*) AS n FROM admins WHERE role = 'super_admin'");
    if (!s.n) throw bad(409, 'There must always be at least one super admin.');
  });
  res.json({ ok: true });
}));

app.get('/api/admin/overview', needAdmin, h(async (req, res) => {
  const r = await reports.getReport();
  const farmers = r.farmers.map(f => ({ id: f.id, name: f.name, email: f.email, location: f.location, status: f.status, joined: new Date(f.joined_at).getTime(), posts: f.post_count }));
  const photos = new Map((await db.query('SELECT user_id, version FROM user_photos')).map(p => [p.user_id, Number(p.version)]));
  farmers.forEach(f => { f.photo = photos.get(f.id) || 0; });
  const posts = await fetchPosts({ limit: 500 });
  const s = r.summary;
  res.json({ stats: { farmers: s.farmers, posts: s.posts, questions: s.questions, tips: s.tips }, farmers, posts });
}));
app.patch('/api/admin/farmers/:id', needAdmin, h(async (req, res) => {
  const id = idOf(req.params.id), status = req.body.status;
  if (!['active', 'suspended'].includes(status)) return fail(res, 400, 'Invalid status.');
  await db.run('UPDATE users SET status = ? WHERE id = ?', [status, id]);
  if (status === 'suspended') await db.run('DELETE FROM sessions WHERE user_id = ?', [id]);
  res.json({ ok: true });
}));
app.delete('/api/admin/farmers/:id', needAdmin, h(async (req, res) => {
  await db.run('DELETE FROM users WHERE id = ?', [idOf(req.params.id)]);   // posts, comments, votes and sessions cascade
  res.json({ ok: true });
}));
app.delete('/api/admin/posts/:id', needAdmin, h(async (req, res) => {
  await db.run('DELETE FROM posts WHERE id = ?', [idOf(req.params.id)]);
  res.json({ ok: true });
}));
app.post('/api/admin/info', needAdmin, h(async (req, res) => {
  const title = clean(req.body.title, 120), summary = clean(req.body.summary, 300);
  const icon = ICONS.includes(req.body.icon) ? req.body.icon : 'book';
  const points = (Array.isArray(req.body.points) ? req.body.points : []).map(p => clean(p, 500)).filter(Boolean).slice(0, 30);
  if (!title || !summary || !points.length) return fail(res, 400, 'Title, summary and at least one detail are required.');
  await db.tx(async t => {
    const a = await t.run('INSERT INTO info_articles (icon, title, summary, admin_id) VALUES (?, ?, ?, ?) RETURNING id', [icon, title, summary, req.admin.id]);
    for (let i = 0; i < points.length; i++) await t.run('INSERT INTO info_points (article_id, "position", text) VALUES (?, ?, ?)', [a.insertId, i, points[i]]);
  });
  res.status(201).json({ ok: true });
}));

/* ---------- reports (JSON preview + file exports) ---------- */
app.get('/api/admin/report', needAdmin, h(async (req, res) => {
  const { generatedAt, summary } = await reports.getReport();
  res.json({ generatedAt, summary });
}));
const stamp = () => new Date().toISOString().slice(0, 10);
app.get('/api/admin/report.xlsx', needAdmin, h(async (req, res) => {
  const buf = await reports.toXlsx(await reports.getReport());
  await db.run("INSERT INTO report_exports (admin_id, format) VALUES (?, 'xlsx')", [req.admin.id]);
  res.set({ 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': `attachment; filename="AgriKnow_Report_${stamp()}.xlsx"` });
  res.send(Buffer.from(buf));
}));
app.get('/api/admin/report.pdf', needAdmin, h(async (req, res) => {
  const data = await reports.getReport();
  await db.run("INSERT INTO report_exports (admin_id, format) VALUES (?, 'pdf')", [req.admin.id]);
  res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="AgriKnow_Report_${stamp()}.pdf"` });
  reports.toPdf(data, res);
}));

/* ---------- errors ---------- */
app.use('/api', (req, res) => fail(res, 404, 'Not found.'));
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') return fail(res, 400, 'Bad request.');
  if (err.http) return fail(res, err.http, err.message);
  console.error(err);
  if (res.headersSent) return res.end();
  fail(res, 500, 'Something went wrong on the server. Please try again.');
});

/* Vercel imports the app; "node server.js" starts it locally */
module.exports = app;
if (require.main === module) {
  db.pool.query('SELECT 1').then(async () => {
    await init();
    app.listen(PORT, () => console.log(`AgriKnow running at http://localhost:${PORT}  (database connected)`));
  }).catch(e => { console.error('\nCould not connect to the database: ' + e.message + '\nCheck DATABASE_URL in your .env file and that you ran schema.sql.\n'); process.exit(1); });
}
