const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const multer = require('multer');
const db = require('../db.cjs');
const { JWT_SECRET, AUTH_COOKIE_NAME, getCookieOptions } = require('../middleware/auth.cjs');
const { createRateLimiter } = require('../middleware/rateLimit.cjs');
const { isSupportedImageBuffer } = require('../lib/imageFile.cjs');

const loginLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: 'Слишком много попыток входа. Подождите 15 минут и попробуйте снова.',
});
const registerLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 5,
  message: 'Слишком много попыток регистрации. Попробуйте позже.',
});
const resetLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 5,
  message: 'Слишком много запросов на восстановление пароля. Попробуйте позже.',
});

const router = express.Router();
const uploadAvatar = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024 }, fileFilter: (_req, file, callback) => {
  if (!['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(file.mimetype)) return callback(new Error('Фото должно быть JPG, PNG, WebP или AVIF.'));
  callback(null, true);
} });
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^\+7\d{10}$/;
const NICKNAME_PATTERN = /^[a-zA-Z0-9_.]{3,30}$/;

router.post('/register', registerLimiter, (req, res, next) => {
  uploadAvatar.single('avatar')(req, res, (err) => {
    if (err) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ message: 'Фото профиля слишком большое (максимум 15 МБ).' });
      }
      return res.status(400).json({ message: err.message || 'Ошибка загрузки фото профиля.' });
    }
    return next();
  });
}, async (req, res) => {
  const { first_name, surname, nickname, email, phone, password } = req.body || {};
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const cleanFirstName = String(first_name || '').trim();
  const cleanSurname = String(surname || '').trim();
  const cleanNickname = String(nickname || '').trim().replace(/^@/, '').toLowerCase();
  const cleanName = `${cleanFirstName} ${cleanSurname}`.trim();
  if (!cleanName || !normalizedEmail || !password) return res.status(400).json({ message: 'Заполните имя, фамилию, email и пароль' });
  if (cleanFirstName.length < 2 || cleanFirstName.length > 80 || cleanSurname.length < 2 || cleanSurname.length > 80) return res.status(400).json({ message: 'Имя и фамилия должны содержать от 2 до 80 символов' });
  if (!NICKNAME_PATTERN.test(cleanNickname)) return res.status(400).json({ message: 'Никнейм: 3–30 символов, латинские буквы, цифры, точка или подчёркивание' });
  if (normalizedEmail.length > 100) return res.status(400).json({ message: 'Email не должен быть длиннее 100 символов' });
  if (!EMAIL_PATTERN.test(normalizedEmail)) return res.status(400).json({ message: 'Введите корректный email, например ivan@mail.ru' });
  if (phone && !PHONE_PATTERN.test(String(phone))) return res.status(400).json({ message: 'Введите телефон в формате +7XXXXXXXXXX' });
  if (String(password).length < 6) return res.status(400).json({ message: 'Пароль должен быть не короче 6 символов' });
  if (req.file && !isSupportedImageBuffer(req.file.buffer)) {
    return res.status(400).json({ message: 'Загруженный файл аватара повреждён или не является изображением (JPG, PNG, WebP, AVIF).' });
  }

  try {
    const [existing] = await db.query('SELECT user_id FROM users WHERE email = ? OR nickname = ?', [normalizedEmail, cleanNickname]);
    if (existing.length) return res.status(409).json({ message: 'Этот email или никнейм уже занят' });
    const passwordHash = await bcrypt.hash(password, 10);
    await db.query('INSERT INTO users (name, first_name, surname, nickname, email, phone, password, avatar_data, avatar_mime) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', [cleanName, cleanFirstName, cleanSurname, cleanNickname, normalizedEmail, phone || null, passwordHash, req.file?.buffer || null, req.file?.mimetype || null]);
    return res.status(201).json({ message: 'Пользователь зарегистрирован' });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ message: 'Этот email или никнейм уже занят' });
    console.error('register:', error.message);
    return res.status(500).json({ message: 'Ошибка сервера. Проверьте подключение к базе данных' });
  }
});

router.post('/login', loginLimiter, async (req, res) => {
  const { email, password } = req.body || {};
  const login = String(email || '').trim().toLowerCase().replace(/^@/, '');
  if (!login || !password) return res.status(400).json({ message: 'Заполните все поля' });

  try {
    const [users] = await db.query('SELECT * FROM users WHERE email = ? OR nickname = ?', [login, login]);
    const user = users[0];
    // Compare against a dummy hash when the account does not exist so that the
    // response does not reveal whether an email/nickname is registered.
    const dummyHash = '$2b$10$4KLgQRnsPGJ3wFereMIKAe8GMOkumuTMWCTfLVYBqZkJqWNAW7kxK';
    const passwordMatches = await bcrypt.compare(password, user?.password || dummyHash);
    if (!user || !passwordMatches) {
      return res.status(401).json({ message: 'Неверный email/никнейм или пароль' });
    }
    if (!user.is_active) return res.status(403).json({ message: 'Аккаунт заблокирован' });
    await db.query('UPDATE users SET last_login_at = NOW() WHERE user_id = ?', [user.user_id]);
    const token = jwt.sign({ id: user.user_id, role: user.role }, JWT_SECRET, { expiresIn: '1h' });
    res.cookie(AUTH_COOKIE_NAME, token, getCookieOptions());
    return res.json({
      message: 'Авторизация успешна',
      user: { id: user.user_id, name: user.name, first_name: user.first_name, surname: user.surname, nickname: user.nickname, avatar_url: user.avatar_data ? `/users/${user.user_id}/avatar` : user.avatar_url, email: user.email, role: user.role },
    });
  } catch (error) {
    console.error('login:', error.message);
    return res.status(500).json({ message: 'Ошибка сервера. Проверьте подключение к базе данных' });
  }
});


router.post('/password-reset/request', resetLimiter, async (req, res) => {
  const login = String(req.body?.login || req.body?.email || '').trim().toLowerCase().replace(/^@/, '');
  if (!login) return res.status(400).json({ message: 'Введите email или никнейм аккаунта.' });

  try {
    const [users] = await db.query(
      'SELECT user_id, email, nickname, is_active FROM users WHERE email = ? OR nickname = ?',
      [login, login]
    );
    if (!users.length) {
      // Do not reveal whether the account exists.
      return res.json({
        message: 'Если аккаунт с таким email или никнеймом существует, код восстановления создан и действует 15 минут.',
      });
    }
    const user = users[0];
    if (!user.is_active) {
      return res.status(403).json({ message: 'Аккаунт заблокирован.' });
    }

    const code = String(crypto.randomInt(100000, 1000000));
    const codeHash = await bcrypt.hash(code, 10);

    await db.query('UPDATE password_resets SET used_at = NOW() WHERE user_id = ? AND used_at IS NULL', [user.user_id]);
    await db.query(
      'INSERT INTO password_resets (user_id, code_hash, expires_at) VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 15 MINUTE))',
      [user.user_id, codeHash]
    );

    return res.json({
      message: 'Код восстановления создан и действует 15 минут.',
      dev_code: process.env.NODE_ENV === 'production' ? undefined : code,
    });
  } catch (error) {
    console.error('password reset request:', error.message);
    return res.status(500).json({ message: 'Не удалось создать код восстановления. Проверьте подключение к базе данных.' });
  }
});

router.post('/password-reset/confirm', resetLimiter, async (req, res) => {
  const login = String(req.body?.login || req.body?.email || '').trim().toLowerCase().replace(/^@/, '');
  const code = String(req.body?.code || '').trim();
  const newPassword = String(req.body?.new_password || '');

  if (!login || !code || !newPassword) {
    return res.status(400).json({ message: 'Заполните email/никнейм, код и новый пароль.' });
  }
  if (!/^\d{6}$/.test(code)) {
    return res.status(400).json({ message: 'Код восстановления должен состоять из 6 цифр.' });
  }
  if (newPassword.length < 8) {
    return res.status(400).json({ message: 'Новый пароль должен быть не короче 8 символов.' });
  }

  try {
    const [users] = await db.query(
      'SELECT user_id, email, is_active FROM users WHERE email = ? OR nickname = ?',
      [login, login]
    );
    if (!users.length) return res.status(404).json({ message: 'Аккаунт не найден.' });
    const user = users[0];
    if (!user.is_active) return res.status(403).json({ message: 'Аккаунт заблокирован.' });

    const [resets] = await db.query(
      'SELECT id, code_hash FROM password_resets WHERE user_id = ? AND used_at IS NULL AND expires_at > NOW() ORDER BY id DESC LIMIT 1',
      [user.user_id]
    );
    if (!resets.length) {
      return res.status(400).json({ message: 'Код истёк или не запрашивался. Запросите новый код.' });
    }

    const valid = await bcrypt.compare(code, resets[0].code_hash);
    if (!valid) {
      return res.status(400).json({ message: 'Неверный код восстановления.' });
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await db.query('UPDATE users SET password = ?, updated_at = NOW() WHERE user_id = ?', [passwordHash, user.user_id]);
    await db.query('UPDATE password_resets SET used_at = NOW() WHERE user_id = ? AND used_at IS NULL', [user.user_id]);

    return res.json({ message: 'Пароль успешно обновлён. Теперь можно войти с новым паролем.', email: user.email });
  } catch (error) {
    console.error('password reset confirm:', error.message);
    return res.status(500).json({ message: 'Не удалось обновить пароль. Попробуйте ещё раз.' });
  }
});


router.post('/logout', (_req, res) => {
  const opts = getCookieOptions();
  res.clearCookie(AUTH_COOKIE_NAME, {
    httpOnly: opts.httpOnly,
    sameSite: opts.sameSite,
    secure: opts.secure,
    path: opts.path,
  });
  return res.json({ message: 'Вы вышли из аккаунта' });
});

module.exports = router;
