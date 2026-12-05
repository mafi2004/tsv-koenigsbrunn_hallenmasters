const crypto = require('crypto');
const express = require('express');

const COOKIE_NAME = 'hallenmasters_session';
const SESSION_MS = 8 * 60 * 60 * 1000;
const LOCK_MS = 15 * 60 * 1000;
const MAX_FAILURES = 5;

module.exports = function createAuth(password) {
  if (typeof password !== 'string' || !password.trim()) {
    throw new Error('ADMIN_PASSWORD muss gesetzt sein.');
  }
  const passwordHash = crypto.createHash('sha256').update(password).digest();
  const secret = crypto.randomBytes(32);
  const sessions = new Map();
  const attempts = new Map();
  const router = express.Router();
  const sign = id => crypto.createHmac('sha256', secret).update(id).digest('hex');

  function sessionId(req) {
    const cookie = (req.headers.cookie || '').split(';')
      .map(value => value.trim()).find(value => value.startsWith(COOKIE_NAME + '='));
    if (!cookie) return null;
    const [id, signature, extra] = cookie.slice(COOKIE_NAME.length + 1).split('.');
    if (extra !== undefined || !/^[a-f0-9]{64}$/.test(id || '') || !/^[a-f0-9]{64}$/.test(signature || '')) return null;
    const expected = Buffer.from(sign(id), 'hex');
    if (!crypto.timingSafeEqual(expected, Buffer.from(signature, 'hex'))) return null;
    const expires = sessions.get(id);
    if (!expires || expires <= Date.now()) {
      sessions.delete(id);
      return null;
    }
    return id;
  }

  function requireAuth(req, res, next) {
    if (!sessionId(req)) return res.status(401).json({ error: 'Anmeldung erforderlich.' });
    next();
  }

  router.post('/login', (req, res) => {
    const now = Date.now();
    for (const [ip, state] of attempts) if (state.until <= now) attempts.delete(ip);
    const ip = req.ip;
    const state = attempts.get(ip);
    if (state && state.count >= MAX_FAILURES) {
      return res.status(429).json({ error: 'Zu viele Anmeldeversuche. Bitte später erneut versuchen.' });
    }
    const candidate = typeof req.body?.password === 'string' ? req.body.password : '';
    const candidateHash = crypto.createHash('sha256').update(candidate.slice(0, 1024)).digest();
    if (candidate.length > 1024 || !crypto.timingSafeEqual(candidateHash, passwordHash)) {
      attempts.set(ip, { count: (state?.count || 0) + 1, until: state?.until || now + LOCK_MS });
      return res.status(401).json({ error: 'Anmeldung fehlgeschlagen.' });
    }
    attempts.delete(ip);
    for (const [id, expires] of sessions) if (expires <= now) sessions.delete(id);
    const id = crypto.randomBytes(32).toString('hex');
    sessions.set(id, now + SESSION_MS);
    res.cookie(COOKIE_NAME, `${id}.${sign(id)}`, {
      httpOnly: true, sameSite: 'lax', secure: req.secure, maxAge: SESSION_MS, path: '/'
    });
    return res.json({ ok: true });
  });

  router.get('/me', requireAuth, (req, res) => res.json({ ok: true }));
  router.post('/logout', (req, res) => {
    const id = sessionId(req);
    if (id) sessions.delete(id);
    res.clearCookie(COOKIE_NAME, { httpOnly: true, sameSite: 'lax', secure: req.secure, path: '/' });
    res.json({ ok: true });
  });

  return { router, requireAuth };
};
