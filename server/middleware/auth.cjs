const jwt = require('jsonwebtoken');
const db = require('../db.cjs');

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET || JWT_SECRET.length < 32) {
  throw new Error('JWT_SECRET не задан. Добавьте в .env длинную случайную строку (не короче 32 символов).');
}

const AUTH_COOKIE_NAME = 'lf_session';

function getCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 1000, // 1 hour (matches JWT expiresIn)
  };
}

function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader || typeof cookieHeader !== 'string') return cookies;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try { cookies[key] = decodeURIComponent(val); }
      catch { cookies[key] = val; }
    }
  }
  return cookies;
}

async function requireAuth(req, res, next) {
  const cookies = parseCookies(req.headers.cookie);
  const header = req.headers.authorization || '';
  const bearerToken = header.startsWith('Bearer ') ? header.slice(7) : '';
  const token = cookies[AUTH_COOKIE_NAME] || bearerToken;

  if (!token) return res.status(401).json({ message: 'Войдите в аккаунт' });

  let payload;
  try {
    payload = jwt.verify(token, JWT_SECRET);
  } catch {
    return res.status(401).json({ message: 'Сессия истекла. Войдите снова' });
  }

  try {
    const [rows] = await db.query('SELECT role, is_active FROM users WHERE user_id = ?', [payload.id]);
    if (!rows.length) return res.status(401).json({ message: 'Сессия истекла. Войдите снова' });
    if (!rows[0].is_active) return res.status(403).json({ message: 'Аккаунт заблокирован' });
    req.auth = { ...payload, role: rows[0].role };
    return next();
  } catch (error) {
    console.error('auth check:', error.message);
    return res.status(503).json({ message: 'Не удалось проверить сессию. Проверьте подключение к базе данных' });
  }
}

function requireAdmin(req, res, next) {
  if (req.auth?.role !== 'admin') return res.status(403).json({ message: 'Доступ только для администратора' });
  next();
}

// Same as requireAuth, but never rejects the request. Used by public GET
// endpoints that show extra (inactive) records to administrators.
async function optionalAuth(req, _res, next) {
  const cookies = parseCookies(req.headers.cookie);
  const header = req.headers.authorization || '';
  const bearerToken = header.startsWith('Bearer ') ? header.slice(7) : '';
  const token = cookies[AUTH_COOKIE_NAME] || bearerToken;
  if (!token) return next();

  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const [rows] = await db.query('SELECT role, is_active FROM users WHERE user_id = ?', [payload.id]);
    if (rows.length && rows[0].is_active) {
      req.auth = { ...payload, role: rows[0].role };
    }
  } catch { /* ignore invalid token for optional auth */ }
  return next();
}

module.exports = {
  JWT_SECRET,
  AUTH_COOKIE_NAME,
  getCookieOptions,
  requireAuth,
  requireAdmin,
  optionalAuth,
};
