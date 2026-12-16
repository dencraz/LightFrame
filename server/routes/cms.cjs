const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const db = require('../db.cjs');
const jwt = require('jsonwebtoken');
const { requireAuth, requireAdmin, optionalAuth, JWT_SECRET } = require('../middleware/auth.cjs');
const { isSupportedImage } = require('../lib/imageFile.cjs');
const { buildZipBuffer } = require('../lib/zipBuilder.cjs');
const { processUploadedImage, resolveUploadPath, resolvePrivatePhotoPath, safeRemoveUpload, safeRemoveDir } = require('../lib/imageProcessor.cjs');
const { createRateLimiter } = require('../middleware/rateLimit.cjs');
const { isSafeUrl } = require('../lib/safeUrl.cjs');

const bookingLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 5,
  message: 'Слишком много заявок за короткое время. Попробуйте снова через 15 минут.',
});
const { createDatabaseBackup, createSiteBackup, createCompactSiteBackup, listBackups, resolveBackupPath } = require('../lib/backupDb.cjs');

const router = express.Router();
// Temporary uploads must live outside the public /uploads tree. Files are
// moved to their final (public or private) location after validation.
const uploadDir = path.join(__dirname, '..', '.tmp-uploads');
fs.mkdirSync(uploadDir, { recursive: true });
const imageExt = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/avif': '.avif' };
const upload = multer({
  storage: multer.diskStorage({
    destination: uploadDir,
    filename: (_req, file, cb) => cb(null, `${Date.now()}-${crypto.randomUUID()}${imageExt[file.mimetype] || '.img'}`),
  }),
  limits: { fileSize: 12 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => (imageExt[file.mimetype] ? cb(null, true) : cb(new Error('Можно загрузить JPG, PNG, WebP или AVIF.'))),
});

router.post('/site-images', requireAuth, requireAdmin, (req, res) =>
  upload.single('image')(req, res, async (error) => {
    if (error) return res.status(400).json({ message: error.code === 'LIMIT_FILE_SIZE' ? 'Размер файла не должен превышать 12 МБ.' : error.message });
    if (!req.file) return res.status(400).json({ message: 'Выберите файл изображения.' });
    if (!isSupportedImage(req.file.path)) {
      fs.unlink(req.file.path, () => {});
      return res.status(400).json({ message: 'Файл повреждён или не является изображением JPG, PNG, WebP или AVIF.' });
    }
    try {
      const { imageUrl } = await processUploadedImage(req.file.path, {
        subdir: 'site',
        maxWidth: 1920,
        quality: 82,
      });
      return res.status(201).json({ image_url: imageUrl });
    } catch (err) {
      console.error('site image process:', err.message);
      fs.unlink(req.file.path, () => {});
      return res.status(500).json({ message: 'Не удалось обработать изображение.' });
    }
  })
);

router.get('/site-content', async (_req, res) => {
  try {
    const [rows] = await db.query('SELECT content_key, content_value FROM site_content');
    const payload = Object.fromEntries(rows.map((row) => [row.content_key, row.content_value]));

    try {
      const [approvedReviews] = await db.query(
        `SELECT id, author_name, service_title, rating, comment_text, created_at
         FROM client_reviews
         WHERE status = 'approved'
         ORDER BY reviewed_at DESC, id DESC
         LIMIT 24`
      );
      const liveMapped = approvedReviews.map((r) => ({
        author: r.author_name,
        meta: [r.service_title, '★'.repeat(Math.min(5, Math.max(1, Number(r.rating) || 5)))].filter(Boolean).join(' · '),
        text: r.comment_text,
        isLive: true,
      }));
      if (liveMapped.length) payload.live_reviews_json = JSON.stringify(liveMapped);
    } catch {}

    return res.json(payload);
  } catch (error) {
    console.error('site content:', error.message);
    return res.status(500).json({ message: 'Не удалось загрузить содержимое сайта' });
  }
});

// Client submits a review for one of their completed bookings
router.post('/my-reviews', requireAuth, async (req, res) => {
  const bookingId = Number(req.body?.booking_id);
  const rating = Number(req.body?.rating);
  const commentText = String(req.body?.text || '').trim();

  if (!Number.isInteger(bookingId) || bookingId < 1) {
    return res.status(400).json({ message: 'Укажите корректную заявку.' });
  }
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return res.status(400).json({ message: 'Выберите оценку от 1 до 5.' });
  }
  if (commentText.length < 6 || commentText.length > 1000) {
    return res.status(400).json({ message: 'Текст отзыва должен содержать от 6 до 1000 символов.' });
  }

  try {
    const [[booking]] = await db.query(
      'SELECT id, user_id, name, first_name, service, status FROM site_bookings WHERE id = ?',
      [bookingId]
    );
    if (!booking) return res.status(404).json({ message: 'Заявка не найдена.' });
    if (Number(booking.user_id) !== Number(req.auth.id)) {
      return res.status(403).json({ message: 'Оставить отзыв можно только по своей заявке.' });
    }
    if (booking.status !== 'done') {
      return res.status(400).json({ message: 'Оставить отзыв можно только после завершения съёмки.' });
    }

    const [[existing]] = await db.query(
      'SELECT id, status FROM client_reviews WHERE booking_id = ?',
      [bookingId]
    );
    if (existing) {
      return res.status(409).json({ message: 'Вы уже оставили отзыв по этой заявке.' });
    }

    const [[account]] = await db.query(
      'SELECT name, first_name, surname, nickname FROM users WHERE user_id = ?',
      [req.auth.id]
    );
    const authorName =
      [account?.first_name, account?.surname].filter(Boolean).join(' ').trim() ||
      account?.name ||
      booking.first_name ||
      booking.name ||
      'Клиент';

    const [ins] = await db.query(
      `INSERT INTO client_reviews (booking_id, user_id, author_name, service_title, rating, comment_text, status)
       VALUES (?, ?, ?, ?, ?, ?, 'pending')`,
      [bookingId, req.auth.id, authorName, booking.service || 'Фотосъёмка', rating, commentText]
    );

    const [[created]] = await db.query(
      'SELECT id, booking_id, author_name, service_title, rating, comment_text, status, created_at FROM client_reviews WHERE id = ?',
      [ins.insertId]
    );

    return res.status(201).json({
      review: created,
      message: 'Спасибо за отзыв! Он отправлен на модерацию и появится на сайте после проверки.',
    });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ message: 'Вы уже оставили отзыв по этой заявке.' });
    }
    console.error('create client review:', err.message);
    return res.status(500).json({ message: 'Не удалось сохранить отзыв.' });
  }
});

// Client edits their own review (resets status back to 'pending' for re-moderation)
router.patch('/my-reviews/:id', requireAuth, async (req, res) => {
  const id = Number(req.params.id);
  const rating = Number(req.body?.rating);
  const commentText = String(req.body?.text || '').trim();

  if (!Number.isInteger(id) || id < 1) {
    return res.status(400).json({ message: 'Некорректный отзыв.' });
  }
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return res.status(400).json({ message: 'Выберите оценку от 1 до 5.' });
  }
  if (commentText.length < 6 || commentText.length > 1000) {
    return res.status(400).json({ message: 'Текст отзыва должен содержать от 6 до 1000 символов.' });
  }

  try {
    const [[existing]] = await db.query(
      'SELECT id, booking_id, user_id FROM client_reviews WHERE id = ?',
      [id]
    );
    if (!existing) return res.status(404).json({ message: 'Отзыв не найден.' });
    if (Number(existing.user_id) !== Number(req.auth.id)) {
      return res.status(403).json({ message: 'Можно редактировать только свой отзыв.' });
    }

    await db.query(
      `UPDATE client_reviews
       SET rating = ?, comment_text = ?, status = 'pending', reviewed_at = NULL
       WHERE id = ?`,
      [rating, commentText, id]
    );

    const [[updated]] = await db.query(
      'SELECT id, booking_id, author_name, service_title, rating, comment_text, status, created_at, reviewed_at FROM client_reviews WHERE id = ?',
      [id]
    );

    return res.json({
      review: updated,
      message: 'Отзыв обновлён и снова отправлен на проверку.',
    });
  } catch (err) {
    console.error('update client review:', err.message);
    return res.status(500).json({ message: 'Не удалось обновить отзыв.' });
  }
});

// Client fetches their submitted reviews
router.get('/my-reviews', requireAuth, async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT id, booking_id, author_name, service_title, rating, comment_text, status, created_at, reviewed_at
       FROM client_reviews
       WHERE user_id = ?
       ORDER BY created_at DESC, id DESC`,
      [req.auth.id]
    );
    return res.json(rows);
  } catch (err) {
    console.error('my reviews:', err.message);
    return res.status(500).json({ message: 'Не удалось загрузить ваши отзывы.' });
  }
});

// Admin lists all client reviews for moderation
router.get('/admin/reviews', requireAuth, requireAdmin, async (_req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT r.id, r.booking_id, r.user_id, r.author_name, r.service_title, r.rating, r.comment_text, r.status, r.created_at, r.reviewed_at, u.nickname, u.email
       FROM client_reviews r
       LEFT JOIN users u ON u.user_id = r.user_id
       ORDER BY FIELD(r.status, 'pending', 'approved', 'rejected'), r.created_at DESC, r.id DESC`
    );
    return res.json(rows);
  } catch (err) {
    console.error('admin list reviews:', err.message);
    return res.status(500).json({ message: 'Не удалось загрузить отзывы для модерации.' });
  }
});

// Admin approves or rejects a client review
router.patch('/admin/reviews/:id', requireAuth, requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  const nextStatus = String(req.body?.status || '').trim();
  if (!Number.isInteger(id) || id < 1) {
    return res.status(400).json({ message: 'Некорректный ID отзыва.' });
  }
  if (!['pending', 'approved', 'rejected'].includes(nextStatus)) {
    return res.status(400).json({ message: 'Некорректный статус модерации.' });
  }
  try {
    const [result] = await db.query(
      `UPDATE client_reviews
       SET status = ?, reviewed_at = ${nextStatus === 'pending' ? 'NULL' : 'NOW()'}
       WHERE id = ?`,
      [nextStatus, id]
    );
    if (!result.affectedRows) return res.status(404).json({ message: 'Отзыв не найден.' });
    const [[updated]] = await db.query(
      'SELECT id, booking_id, user_id, author_name, service_title, rating, comment_text, status, created_at, reviewed_at FROM client_reviews WHERE id = ?',
      [id]
    );
    return res.json({ review: updated, message: 'Статус отзыва обновлён.' });
  } catch (err) {
    console.error('moderate review:', err.message);
    return res.status(500).json({ message: 'Не удалось обновить статус отзыва.' });
  }
});

// Admin deletes a client review
router.delete('/admin/reviews/:id', requireAuth, requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) {
    return res.status(400).json({ message: 'Некорректный ID отзыва.' });
  }
  try {
    const [result] = await db.query('DELETE FROM client_reviews WHERE id = ?', [id]);
    if (!result.affectedRows) return res.status(404).json({ message: 'Отзыв не найден.' });
    return res.json({ message: 'Отзыв удалён.' });
  } catch (err) {
    console.error('delete review:', err.message);
    return res.status(500).json({ message: 'Не удалось удалить отзыв.' });
  }
});

router.put('/site-content', requireAuth, requireAdmin, async (req, res) => {
  const content = req.body?.content;
  if (!content || typeof content !== 'object' || Array.isArray(content)) return res.status(400).json({ message: 'Передайте объект с текстами разделов.' });
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [previousRows] = await connection.query('SELECT content_key, content_value FROM site_content');
    const previous = Object.fromEntries(previousRows.map((row) => [row.content_key, row.content_value]));
    for (const [key, value] of Object.entries(content)) {
      // live_reviews_json is generated from the reviews table on every GET and must never be persisted.
      if (key === 'live_reviews_json') continue;
      const maxLen = key.endsWith('_json') ? 60000 : 5000;
      if (!/^[a-z][a-z0-9_]{1,40}$/.test(key) || key.length > 40 || typeof value !== 'string' || value.length > maxLen) {
        throw new Error('Проверьте поля: название раздела или текст слишком длинный.');
      }
      if ((key.endsWith('_image') || key.endsWith('_url') || key.startsWith('social_')) && !isSafeUrl(value)) {
        throw new Error(`Недопустимая ссылка в поле "${key}". Разрешены только http(s):// или относительные пути /.`);
      }
      if (key === 'custom_blocks_json' && value) {
        let blocks = [];
        try { blocks = JSON.parse(value); } catch { throw new Error('Некорректный формат пользовательских блоков.'); }
        if (Array.isArray(blocks)) {
          for (const b of blocks) {
            if (b && b.button_url && !isSafeUrl(b.button_url)) {
              throw new Error(`Недопустимая ссылка в кнопке блока «${b.title || b.id}». Разрешены только http(s):// или пути /.`);
            }
            if (b && b.image_url && !isSafeUrl(b.image_url)) {
              throw new Error(`Недопустимая ссылка на изображение в блоке «${b.title || b.id}».`);
            }
          }
        }
      }
      await connection.query(
        'INSERT INTO site_content (content_key, content_value) VALUES (?, ?) ON DUPLICATE KEY UPDATE content_value = VALUES(content_value)',
        [key, value]
      );
    }
    await connection.commit();
    for (const [key, value] of Object.entries(content)) {
      if (previous[key] && previous[key] !== value) removeUpload(previous[key]);
    }
    return res.json({ message: 'Изменения сайта сохранены.' });
  } catch (error) {
    await connection.rollback();
    return res.status(400).json({ message: error.message });
  } finally {
    connection.release();
  }
});

router.get('/services', optionalAuth, async (req, res) => {
  try {
    const includeInactive = req.auth?.role === 'admin';
    const [rows] = await db.query(
      `SELECT id, title, subtitle, description, long_description, image_url, tags, formats_json, steps_json, faq_json, price_label, duration_label, photos_label, is_active, display_order FROM service_items ${includeInactive ? '' : 'WHERE is_active = 1'} ORDER BY display_order, id`
    );
    return res.json(rows.map(parseService));
  } catch (error) {
    console.error('services:', error.message);
    return res.status(500).json({ message: 'Не удалось загрузить услуги' });
  }
});

router.get('/services/:id', optionalAuth, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) return res.status(400).json({ message: 'Некорректный номер услуги.' });
  try {
    const [[row]] = await db.query(
      'SELECT id, title, subtitle, description, long_description, image_url, tags, formats_json, steps_json, faq_json, price_label, duration_label, photos_label, is_active, display_order FROM service_items WHERE id = ?',
      [id]
    );
    if (!row || (!row.is_active && req.auth?.role !== 'admin')) return res.status(404).json({ message: 'Услуга не найдена.' });
    return res.json(parseService(row));
  } catch (error) {
    console.error('service detail:', error.message);
    return res.status(500).json({ message: 'Не удалось загрузить услугу.' });
  }
});

router.post('/services', requireAuth, requireAdmin, async (req, res) => saveService(req, res));
router.put('/services/:id', requireAuth, requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) return res.status(400).json({ message: 'Некорректный номер услуги.' });
  return saveService(req, res, id);
});
router.delete('/services/:id', requireAuth, requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) return res.status(400).json({ message: 'Некорректный номер услуги.' });
  try {
    const [[existing]] = await db.query('SELECT image_url FROM service_items WHERE id = ?', [id]);
    if (!existing) return res.status(404).json({ message: 'Услуга не найдена.' });
    await db.query("DELETE FROM user_favorites WHERE item_type = 'service' AND item_id = ?", [id]);
    await db.query('DELETE FROM service_items WHERE id = ?', [id]);
    removeUpload(existing.image_url);
    return res.json({ message: 'Услуга удалена.' });
  } catch (error) {
    console.error('delete service:', error.message);
    return res.status(500).json({ message: 'Не удалось удалить услугу.' });
  }
});

router.get('/favorites', requireAuth, async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT f.item_type, f.item_id, f.created_at,
      CASE WHEN f.item_type = 'service' THEN s.title ELSE p.title END AS title,
      CASE WHEN f.item_type = 'service' THEN s.description ELSE p.description END AS description,
      CASE WHEN f.item_type = 'service' THEN 'Услуга' ELSE p.category END AS category,
      CASE WHEN f.item_type = 'service' THEN s.tags ELSE p.tags END AS tags,
      CASE WHEN f.item_type = 'service' THEN s.image_url ELSE p.image_url END AS image_url
      FROM user_favorites f LEFT JOIN service_items s ON f.item_type = 'service' AND s.id = f.item_id
      LEFT JOIN portfolio_items p ON f.item_type = 'portfolio' AND p.id = f.item_id WHERE f.user_id = ? ORDER BY f.created_at DESC`,
      [req.auth.id]
    );
    return res.json(rows.filter((row) => row.title));
  } catch (error) {
    console.error('favorites:', error.message);
    return res.status(500).json({ message: 'Не удалось загрузить избранное.' });
  }
});

router.post('/favorites', requireAuth, async (req, res) => {
  const { type, id } = req.body || {};
  if (!['service', 'portfolio'].includes(type) || !Number.isInteger(Number(id)) || Number(id) < 1) {
    return res.status(400).json({ message: 'Некорректный элемент избранного.' });
  }
  try {
    await db.query('INSERT IGNORE INTO user_favorites (user_id, item_type, item_id) VALUES (?, ?, ?)', [req.auth.id, type, Number(id)]);
    return res.json({ message: 'Добавлено в избранное.' });
  } catch (error) {
    console.error('add favorite:', error.message);
    return res.status(500).json({ message: 'Не удалось сохранить избранное.' });
  }
});

router.delete('/favorites/:type/:id', requireAuth, async (req, res) => {
  if (!['service', 'portfolio'].includes(req.params.type)) return res.status(400).json({ message: 'Некорректный тип избранного.' });
  try {
    await db.query('DELETE FROM user_favorites WHERE user_id = ? AND item_type = ? AND item_id = ?', [req.auth.id, req.params.type, Number(req.params.id)]);
    return res.json({ message: 'Удалено из избранного.' });
  } catch (error) {
    console.error('remove favorite:', error.message);
    return res.status(500).json({ message: 'Не удалось удалить избранное.' });
  }
});

const VALID_BOOKING_STATUSES = ['new', 'in_progress', 'done', 'cancelled'];

async function attachBookingPhotos(rows) {
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const [photoRows] = await db.query(
    'SELECT id, booking_id, image_url, thumb_url, original_name, is_selected, created_at FROM booking_photos WHERE booking_id IN (?) ORDER BY id ASC',
    [ids]
  );
  const byBooking = new Map();
  for (const p of photoRows) {
    if (!byBooking.has(p.booking_id)) byBooking.set(p.booking_id, []);
    byBooking.get(p.booking_id).push({
      id: p.id,
      booking_id: p.booking_id,
      image_url: `/bookings/${p.booking_id}/photos/${p.id}/file`,
      thumb_url: `/bookings/${p.booking_id}/photos/${p.id}/file?variant=thumb`,
      original_name: p.original_name,
      is_selected: Boolean(p.is_selected),
      created_at: p.created_at,
    });
  }
  return rows.map((row) => ({ ...row, photos: byBooking.get(row.id) || [] }));
}

router.get('/bookings', requireAuth, requireAdmin, async (_req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT b.id, b.user_id,
        COALESCE(NULLIF(b.first_name, ''), u.first_name, b.name) AS first_name,
        COALESCE(NULLIF(b.surname, ''), u.surname, '') AS surname,
        b.name,
        COALESCE(NULLIF(b.nickname, ''), u.nickname, '') AS nickname,
        COALESCE(NULLIF(b.email, ''), u.email, '') AS email,
        COALESCE(NULLIF(b.phone, ''), u.phone, '') AS phone,
        b.social_contact, b.preferred_date, b.preferred_time, b.service, b.comment, b.status, b.is_archived, b.created_at
      FROM site_bookings b
      LEFT JOIN users u ON u.user_id = b.user_id
      ORDER BY b.created_at DESC, b.id DESC`
    );
    return res.json(await attachBookingPhotos(rows));
  } catch (error) {
    console.error('list bookings:', error.message);
    return res.status(500).json({ message: 'Не удалось загрузить заявки из базы данных.' });
  }
});

router.get('/my-bookings', requireAuth, async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT id, user_id, first_name, surname, name, nickname, email, phone,
        social_contact, preferred_date, preferred_time, service, comment, status, created_at
      FROM site_bookings
      WHERE user_id = ?
      ORDER BY created_at DESC, id DESC`,
      [req.auth.id]
    );
    return res.json(await attachBookingPhotos(rows));
  } catch (error) {
    console.error('my bookings:', error.message);
    return res.status(500).json({ message: 'Не удалось загрузить ваши заявки.' });
  }
});

const CONCRETE_TIME_SLOTS = [
  'Утро (10:00–13:00)',
  'День (13:00–17:00)',
  'Вечер (17:00–20:00)',
];

function getTodayIsoServer() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function isRealIsoDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

// Public endpoint: returns only busy dates & time slots (no personal client data)
router.get('/bookings/busy-slots', async (req, res) => {
  try {
    const requestedDate = String(req.query.date || '').trim();
    let rows;
    if (requestedDate && /^\d{4}-\d{2}-\d{2}$/.test(requestedDate)) {
      [rows] = await db.query(
        `SELECT preferred_date, preferred_time
         FROM site_bookings
         WHERE preferred_date = ? AND status != 'cancelled'`,
        [requestedDate]
      );
    } else {
      const today = getTodayIsoServer();
      [rows] = await db.query(
        `SELECT preferred_date, preferred_time
         FROM site_bookings
         WHERE preferred_date IS NOT NULL AND preferred_date >= ? AND status != 'cancelled'
         ORDER BY preferred_date ASC`,
        [today]
      );
    }

    const byDate = {};
    const countByDate = {};
    for (const r of rows) {
      if (!r.preferred_date) continue;
      countByDate[r.preferred_date] = (countByDate[r.preferred_date] || 0) + 1;
      if (!r.preferred_time) continue;
      if (!byDate[r.preferred_date]) byDate[r.preferred_date] = [];
      if (!byDate[r.preferred_date].includes(r.preferred_time)) {
        byDate[r.preferred_date].push(r.preferred_time);
      }
    }

    return res.json({ byDate, countByDate, maxPerDay: 4 });
  } catch (error) {
    console.error('busy slots:', error.message);
    return res.status(500).json({ message: 'Не удалось проверить занятые даты.' });
  }
});

// Client self-cancel for a 'new' booking (frees the slot immediately)
router.patch('/my-bookings/:id/cancel', requireAuth, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) {
    return res.status(400).json({ message: 'Некорректный номер заявки.' });
  }
  try {
    const [[booking]] = await db.query(
      'SELECT id, user_id, status FROM site_bookings WHERE id = ?',
      [id]
    );
    if (!booking) return res.status(404).json({ message: 'Заявка не найдена.' });
    if (Number(booking.user_id) !== Number(req.auth.id)) {
      return res.status(403).json({ message: 'Можно отменить только свою заявку.' });
    }
    if (booking.status !== 'new') {
      return res.status(400).json({
        message: 'Отменить самостоятельно можно только новую заявку. Если съёмка уже в работе, свяжитесь с фотографом.',
      });
    }
    await db.query("UPDATE site_bookings SET status = 'cancelled' WHERE id = ?", [id]);
    return res.json({ id, status: 'cancelled', message: `Заявка #${id} отменена, выбранное время освобождено.` });
  } catch (error) {
    console.error('cancel own booking:', error.message);
    return res.status(500).json({ message: 'Не удалось отменить заявку.' });
  }
});

router.post('/bookings', requireAuth, bookingLimiter, async (req, res) => {
  const {
    phone = '',
    social_contact = '',
    preferred_date = '',
    preferred_time = '',
    service = '',
    comment = '',
    consent = false,
  } = req.body || {};
  const cleanSocial = String(social_contact || '').trim();
  const cleanDate = String(preferred_date || '').trim().slice(0, 20) || null;
  const cleanTime = String(preferred_time || '').trim().slice(0, 30) || null;
  const cleanService = String(service || '').trim() || null;
  const cleanComment = String(comment || '').trim() || null;

  if (!consent) {
    return res.status(400).json({ message: 'Необходимо согласие на обработку персональных данных.' });
  }
  if (cleanSocial.length < 2 || cleanSocial.length > 200) {
    return res.status(400).json({ message: 'Укажите социальную сеть или мессенджер для связи (например, @username в Telegram или ссылку на VK).' });
  }
  if (!cleanDate || !isRealIsoDate(cleanDate)) {
    return res.status(400).json({ message: 'Выберите корректную дату съёмки.' });
  }
  if (cleanDate < getTodayIsoServer()) {
    return res.status(400).json({ message: 'Нельзя выбрать прошедшую дату.' });
  }
  if (cleanTime && cleanTime !== 'Любое время' && !CONCRETE_TIME_SLOTS.includes(cleanTime)) {
    return res.status(400).json({ message: 'Выберите время из предложенных вариантов.' });
  }

  try {
    const [[account]] = await db.query(
      'SELECT user_id, name, first_name, surname, nickname, email, phone, is_active FROM users WHERE user_id = ?',
      [req.auth.id]
    );
    if (!account) {
      return res.status(404).json({ message: 'Аккаунт пользователя не найден. Войдите заново.' });
    }
    if (!account.is_active) {
      return res.status(403).json({ message: 'Ваш аккаунт заблокирован.' });
    }

    const firstName = String(account.first_name || '').trim() || String(account.name || '').split(' ')[0] || 'Клиент';
    const surname = String(account.surname || '').trim();
    const fullName = `${firstName} ${surname}`.trim() || account.name;
    const finalPhone = String(phone || account.phone || '').trim();

    if (finalPhone.replace(/\D/g, '').length < 10) {
      return res.status(400).json({ message: 'Укажите корректный номер телефона (не меньше 10 цифр).' });
    }

    // Prevent double-booking on the same date & time slot (max 4 active bookings per day)
    const [existingOnDate] = await db.query(
      `SELECT preferred_time FROM site_bookings WHERE preferred_date = ? AND status != 'cancelled'`,
      [cleanDate]
    );
    const MAX_BOOKINGS_PER_DAY = 4;
    if (existingOnDate.length >= MAX_BOOKINGS_PER_DAY) {
      return res.status(409).json({
        code: 'DATE_FULL',
        message: `На ${cleanDate} достигнут лимит записей (${MAX_BOOKINGS_PER_DAY} съёмки в день). Пожалуйста, выберите другую дату.`,
      });
    }
    const takenTimes = new Set(existingOnDate.map((r) => r.preferred_time).filter(Boolean));
    const allConcreteTaken = CONCRETE_TIME_SLOTS.every((slot) => takenTimes.has(slot));

    if (cleanTime && CONCRETE_TIME_SLOTS.includes(cleanTime) && takenTimes.has(cleanTime)) {
      return res.status(409).json({
        code: 'SLOT_BUSY',
        message: `Слот «${cleanTime}» на ${cleanDate} уже занят. Пожалуйста, выберите другое время или другую дату.`,
      });
    }
    if ((!cleanTime || cleanTime === 'Любое время') && allConcreteTaken) {
      return res.status(409).json({
        code: 'DATE_FULL',
        message: `На ${cleanDate} все временные слоты уже заняты. Пожалуйста, выберите другую дату.`,
      });
    }

    const [result] = await db.query(
      `INSERT INTO site_bookings
        (user_id, first_name, surname, name, nickname, email, phone, social_contact, preferred_date, preferred_time, service, comment, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        account.user_id,
        firstName,
        surname || null,
        fullName,
        account.nickname || null,
        account.email || null,
        finalPhone,
        cleanSocial,
        cleanDate,
        cleanTime,
        cleanService,
        cleanComment,
        'new',
      ]
    );
    const insertedId = result?.insertId;
    if (!insertedId) {
      return res.status(500).json({ message: 'Не удалось сохранить заявку. Попробуйте ещё раз.' });
    }

    const [[verified]] = await db.query(
      'SELECT id, user_id, first_name, surname, name, nickname, email, phone, social_contact, preferred_date, preferred_time, service, comment, status, created_at FROM site_bookings WHERE id = ?',
      [insertedId]
    );
    if (!verified) {
      return res.status(500).json({ message: 'Заявка не прошла проверку сохранения в базе данных. Попробуйте ещё раз.' });
    }

    return res.status(201).json({
      booking: { ...verified, photos: [] },
      message: `Заявка #${verified.id} сохранена! Я свяжусь с вами в ближайшее время.`,
    });
  } catch (error) {
    console.error('create booking:', error.message);
    return res.status(500).json({ message: 'Не удалось сохранить заявку в базу данных. Проверьте подключение и попробуйте ещё раз.' });
  }
});


const STATUS_LABELS_RU = {
  new: 'Новая',
  in_progress: 'В работе',
  done: 'Выполнена',
  cancelled: 'Отменена',
};

router.get('/bookings/export', requireAuth, requireAdmin, async (req, res) => {
  const format = String(req.query.format || 'json').toLowerCase();
  const scope = String(req.query.scope || 'all').toLowerCase();
  if (!['json', 'md', 'txt', 'csv'].includes(format)) {
    return res.status(400).json({ message: 'Поддерживаются форматы: json, md, txt, csv.' });
  }
  try {
    const whereClause = scope === 'active'
      ? 'WHERE COALESCE(b.is_archived, 0) = 0'
      : scope === 'archived'
        ? 'WHERE COALESCE(b.is_archived, 0) = 1'
        : '';
    const [rows] = await db.query(
      `SELECT b.id,
        COALESCE(NULLIF(b.first_name, ''), u.first_name, b.name) AS first_name,
        COALESCE(NULLIF(b.surname, ''), u.surname, '') AS surname,
        COALESCE(NULLIF(b.nickname, ''), u.nickname, '') AS nickname,
        COALESCE(NULLIF(b.email, ''), u.email, '') AS email,
        COALESCE(NULLIF(b.phone, ''), u.phone, '') AS phone,
        b.social_contact, b.preferred_date, b.preferred_time, b.service, b.comment, b.status, b.is_archived, b.created_at
      FROM site_bookings b
      LEFT JOIN users u ON u.user_id = b.user_id
      ${whereClause}
      ORDER BY b.created_at DESC, b.id DESC`
    );

    const dateTag = new Date().toISOString().slice(0, 10);
    if (format === 'json') {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="lightframe-bookings-${dateTag}.json"`);
      return res.send(JSON.stringify(rows, null, 2));
    }

    if (format === 'csv') {
      const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const header = ['ID', 'Имя', 'Фамилия', 'Никнейм', 'Email', 'Телефон', 'Соцсеть', 'Услуга', 'Желаемая дата', 'Время', 'Статус', 'Архив', 'Комментарий', 'Создана'].join(';');
      const lines = rows.map((r) => [
        r.id, r.first_name, r.surname, r.nickname, r.email, r.phone, r.social_contact,
        r.service, r.preferred_date, r.preferred_time, STATUS_LABELS_RU[r.status] || r.status,
        r.is_archived ? 'Да' : 'Нет', r.comment, r.created_at ? new Date(r.created_at).toLocaleString('ru-RU') : '',
      ].map(esc).join(';'));
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="lightframe-bookings-${dateTag}.csv"`);
      return res.send('\uFEFF' + [header, ...lines].join('\r\n'));
    }

    if (format === 'md') {
      const mdLines = [`# Заявки LightFrame (${dateTag})`, '', `Всего заявок: ${rows.length}`, ''];
      for (const r of rows) {
        const fullName = `${r.first_name || ''} ${r.surname || ''}`.trim() || '—';
        mdLines.push(`## Заявка #${r.id} — ${fullName}${r.is_archived ? ' *(в архиве)*' : ''}`);
        mdLines.push(`- **Статус:** ${STATUS_LABELS_RU[r.status] || r.status}`);
        mdLines.push(`- **Услуга:** ${r.service || 'Не выбрана'}`);
        mdLines.push(`- **Желаемая дата:** ${r.preferred_date || '—'} ${r.preferred_time ? `(${r.preferred_time})` : ''}`);
        mdLines.push(`- **Контакты:** тел. ${r.phone || '—'}, email ${r.email || '—'}, ник ${r.nickname ? `@${r.nickname}` : '—'}, соцсеть ${r.social_contact || '—'}`);
        if (r.comment) mdLines.push(`- **Комментарий:** ${r.comment}`);
        mdLines.push(`- **Создана:** ${r.created_at ? new Date(r.created_at).toLocaleString('ru-RU') : '—'}`);
        mdLines.push('');
      }
      res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="lightframe-bookings-${dateTag}.md"`);
      return res.send(mdLines.join('\n'));
    }

    // txt
    const txtLines = [`ЗАЯВКИ LIGHTFRAME (${dateTag})`, `Всего: ${rows.length}`, '========================================', ''];
    for (const r of rows) {
      const fullName = `${r.first_name || ''} ${r.surname || ''}`.trim() || '—';
      txtLines.push(`Заявка #${r.id} | ${STATUS_LABELS_RU[r.status] || r.status}${r.is_archived ? ' [АРХИВ]' : ''}`);
      txtLines.push(`Клиент: ${fullName} (${r.nickname ? `@${r.nickname}` : 'без ника'})`);
      txtLines.push(`Контакты: ${r.phone || '—'} | ${r.email || '—'} | Соцсеть: ${r.social_contact || '—'}`);
      txtLines.push(`Услуга: ${r.service || 'Не выбрана'} | Дата: ${r.preferred_date || '—'} ${r.preferred_time || ''}`);
      if (r.comment) txtLines.push(`Комментарий: ${r.comment}`);
      txtLines.push('----------------------------------------');
    }
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="lightframe-bookings-${dateTag}.txt"`);
    return res.send(txtLines.join('\r\n'));
  } catch (err) {
    console.error('export bookings:', err.message);
    return res.status(500).json({ message: 'Не удалось экспортировать заявки.' });
  }
});

router.patch('/bookings/:id/archive', requireAuth, requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  const archived = Boolean(req.body?.is_archived);
  if (!Number.isInteger(id) || id < 1) return res.status(400).json({ message: 'Некорректный номер заявки.' });
  try {
    const [result] = await db.query('UPDATE site_bookings SET is_archived = ? WHERE id = ?', [archived, id]);
    if (!result.affectedRows) return res.status(404).json({ message: 'Заявка не найдена.' });
    return res.json({
      id,
      is_archived: archived,
      message: archived
        ? `Заявка #${id} убрана в архив. У клиента история и фотографии полностью сохранены.`
        : `Заявка #${id} возвращена в активный список.`,
    });
  } catch (err) {
    console.error('archive booking:', err.message);
    return res.status(500).json({ message: 'Не удалось изменить статус архива.' });
  }
});

router.get('/admin/backups', requireAuth, requireAdmin, (_req, res) => {
  try {
    return res.json(listBackups());
  } catch (err) {
    console.error('list backups:', err.message);
    return res.status(500).json({ message: 'Не удалось прочитать папку резервных копий.' });
  }
});

router.post('/admin/backups', requireAuth, requireAdmin, async (req, res) => {
  try {
    const scope = String(req.body?.scope || 'site').toLowerCase();
    if (scope === 'compact') {
      const created = await createCompactSiteBackup();
      return res.status(201).json({
        backup: created,
        message: `Краткий ZIP-архив (${created.filename}, ${created.filesCount} файлов) сохранён в корневую папку проекта.`,
      });
    }
    const created = scope === 'db' ? await createDatabaseBackup() : await createSiteBackup();
    const label = scope === 'db' ? 'базы данных (backups/db/)' : 'файлов сайта (backups/site/)';
    return res.status(201).json({ backup: created, message: `Сжатый ZIP-архив ${label}: ${created.filename} создан.` });
  } catch (err) {
    console.error('create backup:', err.message);
    return res.status(500).json({ message: 'Не удалось создать резервную копию.' });
  }
});

router.get('/admin/backups/:scope/:filename', requireAuth, requireAdmin, (req, res) => {
  const filePath = resolveBackupPath(req.params.scope, req.params.filename);
  if (!filePath) return res.status(404).json({ message: 'Файл резервной копии не найден.' });
  return res.download(filePath, path.basename(filePath));
});

router.get('/admin/backups/:filename', requireAuth, requireAdmin, (req, res) => {
  const filePath = resolveBackupPath('legacy', req.params.filename);
  if (!filePath) return res.status(404).json({ message: 'Файл резервной копии не найден.' });
  return res.download(filePath, path.basename(filePath));
});

router.patch('/bookings/:id', requireAuth, requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  const status = String(req.body?.status || '').trim();
  if (!Number.isInteger(id) || id < 1) return res.status(400).json({ message: 'Некорректный номер заявки.' });
  if (!VALID_BOOKING_STATUSES.includes(status)) return res.status(400).json({ message: 'Некорректный статус заявки.' });
  try {
    const [result] = await db.query('UPDATE site_bookings SET status = ? WHERE id = ?', [status, id]);
    if (!result.affectedRows) return res.status(404).json({ message: 'Заявка не найдена.' });
    const [[updated]] = await db.query(
      'SELECT id, user_id, first_name, surname, name, nickname, email, phone, social_contact, preferred_date, preferred_time, service, comment, status, created_at FROM site_bookings WHERE id = ?',
      [id]
    );
    return res.json(updated);
  } catch (error) {
    console.error('update booking:', error.message);
    return res.status(500).json({ message: 'Не удалось обновить статус заявки.' });
  }
});

router.delete('/bookings/:id', requireAuth, requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) return res.status(400).json({ message: 'Некорректный номер заявки.' });
  try {
    const [photos] = await db.query('SELECT image_url, thumb_url FROM booking_photos WHERE booking_id = ?', [id]);
    const [result] = await db.query('DELETE FROM site_bookings WHERE id = ?', [id]);
    if (!result.affectedRows) return res.status(404).json({ message: 'Заявка не найдена.' });
    for (const p of photos) { removeUpload(p.image_url); removeUpload(p.thumb_url); }
    safeRemoveDir(path.join('clients', `order-${id}`), { privateRoot: true });
    safeRemoveDir(path.join('clients', `order-${id}`));
    return res.json({ message: 'Заявка и все её фотографии полностью удалены из базы данных.' });
  } catch (error) {
    console.error('delete booking:', error.message);
    return res.status(500).json({ message: 'Не удалось удалить заявку.' });
  }
});

// Upload delivered client photos to a booking (Admin)
router.post('/bookings/:id/photos', requireAuth, requireAdmin, (req, res) => {
  const bookingId = Number(req.params.id);
  if (!Number.isInteger(bookingId) || bookingId < 1) {
    return res.status(400).json({ message: 'Некорректный номер заявки.' });
  }
  upload.array('photos', 50)(req, res, async (error) => {
    if (error) {
      return res.status(400).json({
        message: error.code === 'LIMIT_FILE_SIZE' ? 'Размер одного файла не должен превышать 12 МБ.' : error.message,
      });
    }
    const files = req.files || [];
    if (!files.length) return res.status(400).json({ message: 'Выберите хотя бы одну фотографию.' });

    try {
      const [[booking]] = await db.query('SELECT id FROM site_bookings WHERE id = ?', [bookingId]);
      if (!booking) {
        for (const f of files) removeUpload(`/uploads/${f.filename}`);
        return res.status(404).json({ message: 'Заявка не найдена.' });
      }

      const added = [];
      let totalOriginalBytes = 0;
      let totalCompressedBytes = 0;
      for (const file of files) {
        if (!isSupportedImage(file.path)) {
          fs.unlink(file.path, () => {});
          continue;
        }
        const { imageUrl, thumbUrl, originalBytes, compressedBytes } = await processUploadedImage(file.path, {
          subdir: path.join('clients', `order-${bookingId}`),
          maxWidth: 2200,
          quality: 82,
          createThumb: true,
          thumbWidth: 560,
          thumbQuality: 72,
          privateRoot: true,
        });
        totalOriginalBytes += originalBytes || 0;
        totalCompressedBytes += compressedBytes || 0;
        const rawOriginal = Buffer.from(file.originalname || file.filename, 'latin1').toString('utf8').slice(0, 255);
        const ext = path.extname(imageUrl) || '.webp';
        const safeOriginal = `${path.basename(rawOriginal, path.extname(rawOriginal))}${ext}`;
        const [ins] = await db.query(
          'INSERT INTO booking_photos (booking_id, image_url, thumb_url, original_name) VALUES (?, ?, ?, ?)',
          [bookingId, imageUrl, thumbUrl, safeOriginal]
        );
        added.push({
          id: ins.insertId,
          booking_id: bookingId,
          image_url: `/bookings/${bookingId}/photos/${ins.insertId}/file`,
          thumb_url: `/bookings/${bookingId}/photos/${ins.insertId}/file?variant=thumb`,
          original_name: safeOriginal,
          is_selected: false,
        });
      }
      if (!added.length) {
        return res.status(400).json({ message: 'Загруженные файлы повреждены или имеют неподдерживаемый формат.' });
      }
      const savedPercent = totalOriginalBytes > 0
        ? Math.max(0, Math.round((1 - totalCompressedBytes / totalOriginalBytes) * 100))
        : 0;
      return res.status(201).json({
        photos: added,
        stats: {
          original_bytes: totalOriginalBytes,
          compressed_bytes: totalCompressedBytes,
          saved_percent: savedPercent,
        },
        message: `Загружено фото: ${added.length}`,
      });
    } catch (err) {
      console.error('upload booking photos:', err.message);
      return res.status(500).json({ message: 'Не удалось сохранить фотографии.' });
    }
  });
});

// Delete a delivered photo from a booking (Admin)
router.delete('/bookings/:id/photos/:photoId', requireAuth, requireAdmin, async (req, res) => {
  const bookingId = Number(req.params.id);
  const photoId = Number(req.params.photoId);
  if (!Number.isInteger(bookingId) || !Number.isInteger(photoId)) {
    return res.status(400).json({ message: 'Некорректные параметры.' });
  }
  try {
    const [[photo]] = await db.query(
      'SELECT id, image_url, thumb_url FROM booking_photos WHERE id = ? AND booking_id = ?',
      [photoId, bookingId]
    );
    if (!photo) return res.status(404).json({ message: 'Фотография не найдена.' });
    await db.query('DELETE FROM booking_photos WHERE id = ?', [photoId]);
    removeUpload(photo.image_url);
    removeUpload(photo.thumb_url);
    return res.json({ message: 'Фотография удалена.' });
  } catch (err) {
    console.error('delete booking photo:', err.message);
    return res.status(500).json({ message: 'Не удалось удалить фотографию.' });
  }
});

// Toggle photo selection for retouch / print (Owner or Admin)
router.patch('/bookings/:id/photos/:photoId/select', requireAuth, async (req, res) => {
  const bookingId = Number(req.params.id);
  const photoId = Number(req.params.photoId);
  if (!Number.isInteger(bookingId) || bookingId < 1 || !Number.isInteger(photoId) || photoId < 1) {
    return res.status(400).json({ message: 'Некорректные параметры.' });
  }
  try {
    const [[booking]] = await db.query('SELECT id, user_id FROM site_bookings WHERE id = ?', [bookingId]);
    if (!booking) return res.status(404).json({ message: 'Заявка не найдена.' });
    if (req.auth.role !== 'admin' && Number(booking.user_id) !== Number(req.auth.id)) {
      return res.status(403).json({ message: 'Нет доступа к фотографиям этой заявки.' });
    }
    const [[photo]] = await db.query(
      'SELECT id, is_selected FROM booking_photos WHERE id = ? AND booking_id = ?',
      [photoId, bookingId]
    );
    if (!photo) return res.status(404).json({ message: 'Фотография не найдена.' });

    const nextSelected = req.body && typeof req.body.is_selected === 'boolean'
      ? req.body.is_selected
      : !Boolean(photo.is_selected);

    await db.query(
      'UPDATE booking_photos SET is_selected = ? WHERE id = ? AND booking_id = ?',
      [nextSelected ? 1 : 0, photoId, bookingId]
    );
    return res.json({ id: photoId, booking_id: bookingId, is_selected: nextSelected });
  } catch (err) {
    console.error('toggle photo selection:', err.message);
    return res.status(500).json({ message: 'Не удалось обновить отбор фотографии.' });
  }
});

// Download all photos for a booking as ZIP (Owner or Admin)
router.get('/bookings/:id/photos/download-all', requireAuth, async (req, res) => {
  const bookingId = Number(req.params.id);
  if (!Number.isInteger(bookingId) || bookingId < 1) {
    return res.status(400).json({ message: 'Некорректный номер заявки.' });
  }
  try {
    const [[booking]] = await db.query('SELECT id, user_id FROM site_bookings WHERE id = ?', [bookingId]);
    if (!booking) return res.status(404).json({ message: 'Заявка не найдена.' });
    if (req.auth.role !== 'admin' && Number(booking.user_id) !== Number(req.auth.id)) {
      return res.status(403).json({ message: 'Нет доступа к фотографиям этой заявки.' });
    }

    const [photos] = await db.query(
      'SELECT id, image_url, original_name FROM booking_photos WHERE booking_id = ? ORDER BY id ASC',
      [bookingId]
    );
    if (!photos.length) return res.status(404).json({ message: 'К этой заявке ещё не загружены фотографии.' });

    const entries = [];
    const usedNames = new Set();
    photos.forEach((p, idx) => {
      const diskPath = resolvePrivatePhotoPath(bookingId, p.image_url, false);
      if (!diskPath || !fs.existsSync(diskPath)) return;
      const ext = path.extname(diskPath) || '.jpg';
      let baseName = String(p.original_name || `photo-${String(idx + 1).padStart(2, '0')}${ext}`)
        .replace(/[\\/:*?"<>|]/g, '_')
        .trim();
      if (!path.extname(baseName)) baseName += ext;
      while (usedNames.has(baseName)) {
        baseName = `${path.basename(baseName, path.extname(baseName))}_${idx + 1}${path.extname(baseName)}`;
      }
      usedNames.add(baseName);
      entries.push({ name: baseName, data: fs.readFileSync(diskPath) });
    });

    if (!entries.length) {
      return res.status(404).json({ message: 'Файлы фотографий не найдены на сервере.' });
    }

    const zipBuf = buildZipBuffer(entries);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="LightFrame-order-${bookingId}.zip"`);
    return res.send(zipBuf);
  } catch (err) {
    console.error('download zip:', err.message);
    return res.status(500).json({ message: 'Не удалось сформировать архив фотографий.' });
  }
});

// Download single photo for a booking (Owner or Admin)
router.get('/bookings/:id/photos/:photoId/download', requireAuth, async (req, res) => {
  const bookingId = Number(req.params.id);
  const photoId = Number(req.params.photoId);
  try {
    const [[booking]] = await db.query('SELECT id, user_id FROM site_bookings WHERE id = ?', [bookingId]);
    if (!booking) return res.status(404).json({ message: 'Заявка не найдена.' });
    if (req.auth.role !== 'admin' && Number(booking.user_id) !== Number(req.auth.id)) {
      return res.status(403).json({ message: 'Нет доступа.' });
    }
    const [[photo]] = await db.query(
      'SELECT id, image_url, original_name FROM booking_photos WHERE id = ? AND booking_id = ?',
      [photoId, bookingId]
    );
    if (!photo) return res.status(404).json({ message: 'Фотография не найдена.' });
    const diskPath = resolvePrivatePhotoPath(bookingId, photo.image_url, false);
    if (!diskPath || !fs.existsSync(diskPath)) return res.status(404).json({ message: 'Файл не найден на сервере.' });
    return res.download(diskPath, photo.original_name || path.basename(diskPath));
  } catch (err) {
    console.error('download single photo:', err.message);
    return res.status(500).json({ message: 'Не удалось скачать фотографию.' });
  }
});

// Serve private booking photo or thumbnail (Owner or Admin only)
router.get('/bookings/:id/photos/:photoId/file', requireAuth, async (req, res) => {
  const bookingId = Number(req.params.id);
  const photoId = Number(req.params.photoId);
  if (!Number.isInteger(bookingId) || bookingId < 1 || !Number.isInteger(photoId) || photoId < 1) {
    return res.status(400).json({ message: 'Некорректные параметры.' });
  }
  const isThumb = req.query.variant === 'thumb';
  try {
    const [[booking]] = await db.query('SELECT id, user_id FROM site_bookings WHERE id = ?', [bookingId]);
    if (!booking) return res.status(404).json({ message: 'Заявка не найдена.' });
    if (req.auth.role !== 'admin' && Number(booking.user_id) !== Number(req.auth.id)) {
      return res.status(403).json({ message: 'Нет доступа к фотографиям этой заявки.' });
    }
    const [[photo]] = await db.query(
      'SELECT id, image_url, thumb_url FROM booking_photos WHERE id = ? AND booking_id = ?',
      [photoId, bookingId]
    );
    if (!photo) return res.status(404).json({ message: 'Фотография не найдена.' });

    const diskPath =
      (isThumb && resolvePrivatePhotoPath(bookingId, photo.thumb_url || photo.image_url, true)) ||
      resolvePrivatePhotoPath(bookingId, photo.image_url, false);

    if (!diskPath || !fs.existsSync(diskPath)) {
      return res.status(404).json({ message: 'Файл фотографии не найден на сервере.' });
    }

    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.sendFile(diskPath);
  } catch (err) {
    console.error('serve private booking photo:', err.message);
    return res.status(500).json({ message: 'Не удалось загрузить фотографию.' });
  }
});

async function saveService(req, res, id = null) {
  const {
    title,
    subtitle = '',
    description,
    long_description = '',
    image_url = '',
    tags = [],
    formats_json = null,
    steps_json = null,
    faq_json = null,
    price_label = '',
    duration_label = '',
    photos_label = '',
    is_active = true,
    display_order = 0,
  } = req.body || {};
  const cleanTitle = String(title || '').trim();
  const cleanSubtitle = String(subtitle || '').trim();
  const cleanDescription = String(description || '').trim();
  const cleanLong = String(long_description || cleanDescription).trim();
  const cleanImage = String(image_url || '').trim();
  if (cleanImage && !isSafeUrl(cleanImage)) {
    return res.status(400).json({ message: 'Недопустимая ссылка на изображение. Разрешены только http(s):// или относительные пути /.' });
  }
  const cleanPrice = String(price_label || '').trim().slice(0, 80);
  const cleanDuration = String(duration_label || '').trim().slice(0, 80);
  const cleanPhotos = String(photos_label || '').trim().slice(0, 80);
  const tagValues = Array.isArray(tags) ? tags : String(tags || '').split(',');
  const cleanTags = [...new Set(tagValues.map((tag) => String(tag).trim()).filter(Boolean))].slice(0, 20);
  const active = is_active === true || is_active === 'true';

  if (cleanTitle.length < 2 || cleanTitle.length > 120 || !cleanDescription || cleanDescription.length > 1000) {
    return res.status(400).json({ message: 'Укажите название (2–120 символов) и описание (до 1000 символов).' });
  }
  if (cleanImage.length > 500) return res.status(400).json({ message: 'Слишком длинный адрес изображения (до 500 символов).' });

  try {
    let previousImage = '';
    if (id) {
      const [[existing]] = await db.query('SELECT image_url FROM service_items WHERE id = ?', [id]);
      if (!existing) return res.status(404).json({ message: 'Услуга не найдена.' });
      previousImage = existing.image_url;
      await db.query(
        'UPDATE service_items SET title=?, subtitle=?, description=?, long_description=?, image_url=?, tags=?, formats_json=?, steps_json=?, faq_json=?, price_label=?, duration_label=?, photos_label=?, is_active=?, display_order=? WHERE id=?',
        [
          cleanTitle,
          cleanSubtitle || null,
          cleanDescription,
          cleanLong || null,
          cleanImage,
          JSON.stringify(cleanTags),
          serializeOptionalJson(formats_json),
          serializeOptionalJson(steps_json),
          serializeOptionalJson(faq_json),
          cleanPrice || null,
          cleanDuration || null,
          cleanPhotos || null,
          active,
          Number(display_order) || 0,
          id,
        ]
      );
      if (previousImage && previousImage !== cleanImage) removeUpload(previousImage);
    } else {
      const [result] = await db.query(
        'INSERT INTO service_items (title, subtitle, description, long_description, image_url, tags, formats_json, steps_json, faq_json, price_label, duration_label, photos_label, is_active, display_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [
          cleanTitle,
          cleanSubtitle || null,
          cleanDescription,
          cleanLong || null,
          cleanImage,
          JSON.stringify(cleanTags),
          serializeOptionalJson(formats_json),
          serializeOptionalJson(steps_json),
          serializeOptionalJson(faq_json),
          cleanPrice || null,
          cleanDuration || null,
          cleanPhotos || null,
          active,
          Number(display_order) || 0,
        ]
      );
      id = result.insertId;
    }
    const [[item]] = await db.query(
      'SELECT id, title, subtitle, description, long_description, image_url, tags, formats_json, steps_json, faq_json, price_label, duration_label, photos_label, is_active, display_order FROM service_items WHERE id = ?',
      [id]
    );
    return res.status(200).json(parseService(item));
  } catch (error) {
    console.error('save service:', error.message);
    return res.status(500).json({ message: 'Не удалось сохранить услугу.' });
  }
}

function serializeOptionalJson(val) {
  if (val === null || val === undefined || val === '') return null;
  if (Array.isArray(val)) return val.length ? JSON.stringify(val) : null;
  if (typeof val === 'string') {
    try {
      const parsed = JSON.parse(val);
      return Array.isArray(parsed) && parsed.length ? JSON.stringify(parsed) : null;
    } catch {
      return null;
    }
  }
  return JSON.stringify(val);
}

function parseJsonSafe(val) {
  if (!val) return null;
  if (typeof val === 'object') return val;
  try { return JSON.parse(val); } catch { return null; }
}

function parseService(item) {
  return {
    ...item,
    tags: Array.isArray(item.tags) ? item.tags : parseJsonSafe(item.tags) || [],
    formats: parseJsonSafe(item.formats_json),
    steps: parseJsonSafe(item.steps_json),
    faq: parseJsonSafe(item.faq_json),
    is_active: Boolean(item.is_active),
  };
}

function removeUpload(url) {
  safeRemoveUpload(url);
}

module.exports = router;
