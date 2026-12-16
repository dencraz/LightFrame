const express = require('express');
const bcrypt = require('bcrypt');
const multer = require('multer');
const db = require('../db.cjs');
const { requireAuth, requireAdmin } = require('../middleware/auth.cjs');
const { isSupportedImageBuffer } = require('../lib/imageFile.cjs');

const router = express.Router();
const SAFE_FIELDS = "user_id, name, first_name, surname, nickname, email, role, phone, CASE WHEN avatar_data IS NOT NULL THEN CONCAT('/users/', user_id, '/avatar') ELSE avatar_url END AS avatar_url, is_active, last_login_at, created_at, updated_at";
const uploadAvatar = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024 }, fileFilter: (_req, file, callback) => {
  if (!['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(file.mimetype)) return callback(new Error('Фото должно быть JPG, PNG, WebP или AVIF.'));
  callback(null, true);
} });

router.get('/users/:id/avatar', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) return res.sendStatus(404);
  try {
    const [[user]] = await db.query('SELECT avatar_data, avatar_mime FROM users WHERE user_id = ?', [id]);
    if (!user?.avatar_data) return res.sendStatus(404);
    res.set('Content-Type', user.avatar_mime || 'image/jpeg');
    res.set('Cache-Control', 'private, max-age=3600');
    return res.send(user.avatar_data);
  } catch (error) {
    console.error('user avatar:', error.message);
    return res.sendStatus(500);
  }
});

router.get('/users', requireAuth, requireAdmin, async (_req, res) => {
  try {
    const [users] = await db.query(`SELECT ${SAFE_FIELDS} FROM users ORDER BY user_id`);
    return res.json(users);
  } catch (error) {
    console.error('users list:', error.message);
    return res.status(500).json({ message: 'Ошибка сервера' });
  }
});

router.post('/users', requireAuth, requireAdmin, async (req, res) => {
  const { name, email, phone, password, role = 'client', is_active = true } = req.body || {};
  const cleanName = String(name || '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (cleanName.length < 2 || cleanName.length > 100) return res.status(400).json({ message: 'Имя должно содержать от 2 до 100 символов' });
  if (cleanEmail.length > 100) return res.status(400).json({ message: 'Email не должен быть длиннее 100 символов' });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) return res.status(400).json({ message: 'Введите корректный email' });
  if (phone && String(phone).length > 20) return res.status(400).json({ message: 'Телефон не должен быть длиннее 20 символов' });
  if (String(password || '').length < 6) return res.status(400).json({ message: 'Пароль должен быть не короче 6 символов' });
  if (!['client', 'admin'].includes(role)) return res.status(400).json({ message: 'Неизвестная роль пользователя' });
  try {
    const passwordHash = await bcrypt.hash(password, 10);
    const [result] = await db.query(
      'INSERT INTO users (name, email, phone, password, role, is_active) VALUES (?, ?, ?, ?, ?, ?)',
      [cleanName, cleanEmail, phone || null, passwordHash, role, is_active === true || is_active === 'true']
    );
    const [rows] = await db.query(`SELECT ${SAFE_FIELDS} FROM users WHERE user_id = ?`, [result.insertId]);
    return res.status(201).json(rows[0]);
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ message: 'Пользователь с таким email уже существует' });
    console.error('create user:', error.message);
    return res.status(500).json({ message: 'Ошибка сервера' });
  }
});

router.get('/users/:id', requireAuth, async (req, res) => {
  const requestedId = Number(req.params.id);
  if (!Number.isInteger(requestedId) || requestedId < 1) return res.status(400).json({ message: 'Некорректный номер пользователя' });
  if (req.auth.role !== 'admin' && req.auth.id !== requestedId) return res.status(403).json({ message: 'Нет доступа к этому профилю' });
  try {
    const [users] = await db.query(`SELECT ${SAFE_FIELDS} FROM users WHERE user_id = ?`, [requestedId]);
    if (!users.length) return res.status(404).json({ message: 'Пользователь не найден' });
    return res.json(users[0]);
  } catch (error) {
    console.error('user details:', error.message);
    return res.status(500).json({ message: 'Ошибка сервера' });
  }
});

router.put('/users/:id/profile', requireAuth, (req, res, next) => {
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
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id !== Number(req.auth.id)) return res.status(403).json({ message: 'Можно редактировать только свой профиль.' });
  const firstName = String(req.body.first_name || '').trim();
  const surname = String(req.body.surname || '').trim();
  const nickname = String(req.body.nickname || '').trim().replace(/^@/, '').toLowerCase();
  const phone = String(req.body.phone || '').trim();
  if (firstName.length < 2 || firstName.length > 80 || surname.length < 2 || surname.length > 80) return res.status(400).json({ message: 'Имя и фамилия должны содержать от 2 до 80 символов.' });
  if (!/^[a-zA-Z0-9_.]{3,30}$/.test(nickname)) return res.status(400).json({ message: 'Никнейм: 3–30 символов, латинские буквы, цифры, точка или подчёркивание.' });
  if (phone && !/^\+7\d{10}$/.test(phone)) return res.status(400).json({ message: 'Телефон должен быть в формате +7XXXXXXXXXX.' });
  if (req.file && !isSupportedImageBuffer(req.file.buffer)) {
    return res.status(400).json({ message: 'Загруженный файл аватара повреждён или не является изображением (JPG, PNG, WebP, AVIF).' });
  }
  try {
    const [result] = await db.query('UPDATE users SET name = ?, first_name = ?, surname = ?, nickname = ?, phone = ?, avatar_data = COALESCE(?, avatar_data), avatar_mime = COALESCE(?, avatar_mime), updated_at = NOW() WHERE user_id = ?', [`${firstName} ${surname}`, firstName, surname, nickname, phone || null, req.file?.buffer || null, req.file?.mimetype || null, id]);
    if (!result.affectedRows) return res.status(404).json({ message: 'Пользователь не найден.' });
    const [[user]] = await db.query(`SELECT ${SAFE_FIELDS} FROM users WHERE user_id = ?`, [id]);
    return res.json(user);
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ message: 'Такой никнейм уже занят.' });
    console.error('update own profile:', error.message);
    return res.status(500).json({ message: 'Не удалось сохранить профиль.' });
  }
});

router.put('/users/:id/password', requireAuth, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id !== Number(req.auth.id)) return res.status(403).json({ message: 'Можно менять только свой пароль.' });
  const { current_password, password, repeat_password } = req.body || {};
  if (String(password || '').length < 8) return res.status(400).json({ message: 'Новый пароль должен содержать не менее 8 символов.' });
  if (password !== repeat_password) return res.status(400).json({ message: 'Новые пароли не совпадают.' });
  try {
    const [[user]] = await db.query('SELECT password FROM users WHERE user_id = ?', [id]);
    if (!user || !(await bcrypt.compare(String(current_password || ''), user.password))) return res.status(400).json({ message: 'Текущий пароль указан неверно.' });
    await db.query('UPDATE users SET password = ?, updated_at = NOW() WHERE user_id = ?', [await bcrypt.hash(password, 10), id]);
    return res.json({ message: 'Пароль изменён.' });
  } catch (error) {
    console.error('change password:', error.message);
    return res.status(500).json({ message: 'Не удалось изменить пароль.' });
  }
});

router.put('/users/:id', requireAuth, requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) return res.status(400).json({ message: 'Некорректный номер пользователя' });
  const { name, email, phone, password, role, is_active } = req.body || {};
  const fields = [];
  const values = [];
  if (name !== undefined) {
    const cleanName = String(name).trim();
    if (cleanName.length < 2 || cleanName.length > 100) return res.status(400).json({ message: 'Имя должно содержать от 2 до 100 символов' });
    fields.push('name = ?'); values.push(cleanName);
  }
  if (email !== undefined) {
    const cleanEmail = String(email).trim().toLowerCase();
    if (cleanEmail.length > 100) return res.status(400).json({ message: 'Email не должен быть длиннее 100 символов' });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) return res.status(400).json({ message: 'Введите корректный email' });
    fields.push('email = ?'); values.push(cleanEmail);
  }
  if (phone !== undefined) {
    if (phone && String(phone).length > 20) return res.status(400).json({ message: 'Телефон не должен быть длиннее 20 символов' });
    fields.push('phone = ?'); values.push(phone || null);
  }
  if (role !== undefined) {
    if (!['client', 'admin'].includes(role)) return res.status(400).json({ message: 'Неизвестная роль пользователя' });
    if (Number(req.auth.id) === id && role !== 'admin') return res.status(400).json({ message: 'Нельзя изменить роль своей учётной записи' });
    fields.push('role = ?'); values.push(role);
  }
  if (is_active !== undefined) {
    const active = is_active === true || is_active === 'true';
    if (Number(req.auth.id) === id && !active) return res.status(400).json({ message: 'Нельзя заблокировать свою учётную запись' });
    fields.push('is_active = ?'); values.push(active);
  }
  if (password) {
    if (String(password).length < 6) return res.status(400).json({ message: 'Пароль должен быть не короче 6 символов' });
    fields.push('password = ?'); values.push(await bcrypt.hash(password, 10));
  }
  if (!fields.length) return res.status(400).json({ message: 'Нет данных для изменения' });
  fields.push('updated_at = NOW()');
  values.push(id);
  try {
    const [existing] = await db.query('SELECT user_id FROM users WHERE user_id = ?', [id]);
    if (!existing.length) return res.status(404).json({ message: 'Пользователь не найден' });
    const [result] = await db.query(`UPDATE users SET ${fields.join(', ')} WHERE user_id = ?`, values);
    const [rows] = await db.query(`SELECT ${SAFE_FIELDS} FROM users WHERE user_id = ?`, [id]);
    return res.json(rows[0]);
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ message: 'Пользователь с таким email уже существует' });
    console.error('update user:', error.message);
    return res.status(500).json({ message: 'Ошибка сервера' });
  }
});

router.delete('/users/:id', requireAuth, requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) return res.status(400).json({ message: 'Некорректный номер пользователя' });
  if (id === Number(req.auth.id)) return res.status(400).json({ message: 'Нельзя удалить пользователя, под которым выполнен вход' });
  try {
    const [result] = await db.query('DELETE FROM users WHERE user_id = ?', [id]);
    if (!result.affectedRows) return res.status(404).json({ message: 'Пользователь не найден' });
    return res.json({ message: 'Пользователь удалён' });
  } catch (error) {
    if (error.code === 'ER_ROW_IS_REFERENCED_2' || error.errno === 1451) return res.status(409).json({ message: 'Нельзя удалить пользователя: у него есть заявки в системе' });
    console.error('delete user:', error.message);
    return res.status(500).json({ message: 'Ошибка сервера' });
  }
});

module.exports = router;
