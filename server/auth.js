'use strict';
/**
 * Mock authentication. Real password hashing (scrypt) + signed, expiring cookie tokens,
 * so the flow is realistic for a demo but needs no external service.
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const store = require('./store');
const { can } = require('./domain');

const SECRET_FILE = path.join(store.DATA_DIR, '.secret');
let SECRET = process.env.APP_SECRET;
if (!SECRET) {
  try { SECRET = fs.readFileSync(SECRET_FILE, 'utf8'); }
  catch (_) { SECRET = crypto.randomBytes(32).toString('hex'); fs.writeFileSync(SECRET_FILE, SECRET); }
}
const COOKIE = 'tp_session';
const TTL_MS = 1000 * 60 * 60 * 12;

function hashPassword(pw, salt = crypto.randomBytes(8).toString('hex')) {
  return salt + ':' + crypto.scryptSync(pw, salt, 32).toString('hex');
}
function verifyPassword(pw, stored) {
  const [salt, hash] = String(stored).split(':');
  if (!salt || !hash) return false;
  const a = Buffer.from(hash, 'hex'); const b = crypto.scryptSync(pw, salt, 32);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

const sign = payload => {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  return body + '.' + sig;
};
function readToken(tok) {
  if (!tok || !tok.includes('.')) return null;
  const [body, sig] = tok.split('.');
  const exp = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  if (sig.length !== exp.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(exp))) return null;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString());
    return p.exp > Date.now() ? p : null;
  } catch (_) { return null; }
}

function parseCookies(req) {
  const out = {};
  String(req.headers.cookie || '').split(';').forEach(c => {
    const i = c.indexOf('='); if (i > 0) out[c.slice(0, i).trim()] = decodeURIComponent(c.slice(i + 1).trim());
  });
  return out;
}

const attempts = new Map(); // naive login throttle: ip -> {n, until}
function throttled(ip) {
  const a = attempts.get(ip); return a && a.n >= 8 && a.until > Date.now();
}
function noteFail(ip) {
  const a = attempts.get(ip) || { n: 0, until: 0 }; a.n++; a.until = Date.now() + 5 * 60 * 1000; attempts.set(ip, a);
}

function login(req, res) {
  const ip = req.ip || 'x';
  if (throttled(ip)) return res.status(429).json({ error: 'Too many attempts. Try again in a few minutes.' });
  const { username, password } = req.body || {};
  const db = store.get();
  const u = db.users.find(x => x.username === String(username || '').trim().toLowerCase());
  if (!u || !u.active || !verifyPassword(String(password || ''), u.password)) {
    noteFail(ip);
    return res.status(401).json({ error: 'Incorrect username or password.' });
  }
  attempts.delete(ip);
  u.lastLogin = new Date().toISOString(); store.save();
  const token = sign({ uid: u.id, exp: Date.now() + TTL_MS });
  res.setHeader('Set-Cookie', `${COOKIE}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${TTL_MS / 1000}`);
  res.json({ user: publicUser(u) });
}
function logout(req, res) {
  res.setHeader('Set-Cookie', `${COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`);
  res.json({ ok: true });
}

const publicUser = u => ({ id: u.id, name: u.name, username: u.username, role: u.role, title: u.title, phone: u.phone, active: u.active, color: u.color, lastLogin: u.lastLogin });

/** Resolve session cookie OR X-API-Key header into req.user */
function attachUser(req, res, next) {
  const db = store.get();
  const tok = readToken(parseCookies(req)[COOKIE]);
  if (tok) {
    const u = db.users.find(x => x.id === tok.uid && x.active);
    if (u) req.user = u;
  }
  const key = req.headers['x-api-key'];
  if (!req.user && key && db.settings.apiKey && key === db.settings.apiKey) {
    req.user = { id: 'api', name: 'API integration', role: 'integration', active: true };
  }
  next();
}
const requireAuth = (req, res, next) => req.user ? next() : res.status(401).json({ error: 'Please sign in.' });
const requirePerm = perm => (req, res, next) => can(req.user, perm) ? next() : res.status(403).json({ error: 'Your role does not allow this action.' });

module.exports = { login, logout, attachUser, requireAuth, requirePerm, hashPassword, publicUser };
