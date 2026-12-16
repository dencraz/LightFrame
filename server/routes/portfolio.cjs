const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const db = require('../db.cjs');
const { requireAuth, requireAdmin, optionalAuth } = require('../middleware/auth.cjs');
const { isSupportedImage } = require('../lib/imageFile.cjs');
const { processUploadedImage, safeRemoveUpload } = require('../lib/imageProcessor.cjs');
const { isSafeUrl } = require('../lib/safeUrl.cjs');

const router = express.Router();
// Temporary uploads are kept outside the public /uploads tree.
const uploadDir = path.join(__dirname, '..', '.tmp-uploads');
fs.mkdirSync(uploadDir, { recursive: true });

const extensionByMime = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/avif': '.avif',
};

const storage = multer.diskStorage({
  destination: (_req, _file, callback) => callback(null, uploadDir),
  filename: (_req, file, callback) => callback(null, `${Date.now()}-${crypto.randomUUID()}${extensionByMime[file.mimetype] || '.img'}`),
});

const uploadImage = (req, res, next) => {
  multer({
    storage,
    limits: { fileSize: 12 * 1024 * 1024 },
    fileFilter: (_req, file, callback) => {
      if (!extensionByMime[file.mimetype]) return callback(new Error('Можно загрузить JPG, PNG, WebP или AVIF.'));
      callback(null, true);
    },
  }).array('images', 12)(req, res, (error) => {
    if (error) return res.status(400).json({ message: error.code === 'LIMIT_FILE_SIZE' ? 'Размер файла не должен превышать 12 МБ.' : error.message });
    const invalid = (req.files || []).find((file) => !isSupportedImage(file.path));
    if (invalid) {
      removeFiles(req.files);
      return res.status(400).json({ message: 'Файл повреждён или не является изображением JPG, PNG, WebP или AVIF.' });
    }
    next();
  });
};

router.get('/portfolio-items', optionalAuth, async (req, res) => {
  try {
    const includeInactive = req.auth?.role === 'admin';
    const [items] = await db.query(
      `SELECT id, title, description, long_description, category, image_url, gallery_images, is_active, display_order, tags, created_at FROM portfolio_items ${includeInactive ? '' : 'WHERE is_active = 1'} ORDER BY display_order, id`
    );
    return res.json(items);
  } catch (error) {
    console.error('portfolio list:', error.message);
    return res.status(500).json({ message: 'Не удалось загрузить дополнительные фотографии' });
  }
});

router.get('/portfolio-items/:id', optionalAuth, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) return res.status(400).json({ message: 'Некорректный номер фотографии.' });
  try {
    const [rows] = await db.query(
      'SELECT id, title, description, long_description, category, image_url, gallery_images, is_active, display_order, tags, created_at FROM portfolio_items WHERE id = ?',
      [id]
    );
    if (!rows.length || (!rows[0].is_active && req.auth?.role !== 'admin')) return res.status(404).json({ message: 'Фотосерия не найдена.' });
    return res.json(rows[0]);
  } catch (error) {
    console.error('portfolio item:', error.message);
    return res.status(500).json({ message: 'Не удалось загрузить фотосерию' });
  }
});

router.post('/portfolio-items', requireAuth, requireAdmin, uploadImage, async (req, res) => {
  const { title, description, category, is_active = 'true' } = req.body || {};
  const cleanTitle = String(title || '').trim();
  const cleanDescription = String(description || '').trim();
  const cleanCategory = String(category || '').trim();
  const longDescription = String(req.body.long_description || cleanDescription).trim();
  if (!req.files?.length) return res.status(400).json({ message: 'Выберите хотя бы одну фотографию серии.' });
  if (cleanTitle.length < 2 || cleanTitle.length > 120) return removeUploadedFiles(req.files, res, 'Название должно содержать от 2 до 120 символов.');
  if (!cleanDescription || cleanDescription.length > 1000) return removeUploadedFiles(req.files, res, 'Добавьте краткое описание до 1000 символов.');
  if (cleanCategory.length < 2 || cleanCategory.length > 80) return removeUploadedFiles(req.files, res, 'Категория должна содержать от 2 до 80 символов.');
  if (longDescription.length > 5000) return removeUploadedFiles(req.files, res, 'Подробное описание не должно превышать 5000 символов.');

  try {
    const [[row]] = await db.query('SELECT COALESCE(MAX(display_order), 0) + 1 AS next_order FROM portfolio_items');
    const displayOrder = Number.parseInt(req.body.display_order, 10) || Number(row.next_order);
    const gallery = [];
    for (const file of req.files) {
      const { imageUrl } = await processUploadedImage(file.path, {
        subdir: 'portfolio',
        maxWidth: 1920,
        quality: 82,
      });
      gallery.push(imageUrl);
    }
    const imageUrl = gallery[0];
    const isActive = is_active === 'true';
    const [result] = await db.query(
      'INSERT INTO portfolio_items (title, description, long_description, category, image_url, gallery_images, is_active, display_order, tags) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [cleanTitle, cleanDescription, longDescription, cleanCategory, imageUrl, JSON.stringify(gallery), isActive, displayOrder, JSON.stringify(parseTagsField(req.body.tags))]
    );
    return res.status(201).json({ id: result.insertId, title: cleanTitle, description: cleanDescription, long_description: longDescription, category: cleanCategory, image_url: imageUrl, gallery_images: gallery, is_active: isActive, display_order: displayOrder, tags: parseTagsField(req.body.tags) });
  } catch (error) {
    removeFiles(req.files);
    console.error('create portfolio item:', error.message);
    return res.status(500).json({ message: 'Не удалось сохранить фотографию в базе данных' });
  }
});

router.put('/portfolio-items/:id', requireAuth, requireAdmin, uploadImage, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) { removeFiles(req.files); return res.status(400).json({ message: 'Некорректный номер фотографии.' }); }
  const body = req.body || {};
  try {
    const [[previous]] = await db.query(
      'SELECT title, description, long_description, category, image_url, gallery_images, is_active, display_order, tags FROM portfolio_items WHERE id = ?',
      [id]
    );
    if (!previous) { removeFiles(req.files); return res.status(404).json({ message: 'Фотография не найдена.' }); }

    const cleanTitle = body.title !== undefined ? String(body.title).trim() : previous.title;
    const cleanDescription = body.description !== undefined ? String(body.description).trim() : previous.description;
    const cleanCategory = body.category !== undefined ? String(body.category).trim() : previous.category;
    const cleanLongDescription = body.long_description !== undefined
      ? String(body.long_description).trim()
      : (previous.long_description || cleanDescription);
    if (cleanTitle.length < 2 || cleanTitle.length > 120 || !cleanDescription || cleanDescription.length > 1000 || cleanCategory.length < 2 || cleanCategory.length > 80 || cleanLongDescription.length > 5000) {
      removeFiles(req.files);
      return res.status(400).json({ message: 'Проверьте название, категорию и описание карточки (подробное описание — до 5000 символов).' });
    }

    const oldGallery = parseGallery(previous.gallery_images, previous.image_url);
    let gallery = oldGallery;
    if (req.files?.length) {
      gallery = [];
      for (const file of req.files) {
        const { imageUrl } = await processUploadedImage(file.path, {
          subdir: 'portfolio',
          maxWidth: 1920,
          quality: 82,
        });
        gallery.push(imageUrl);
      }
    }
    const finalImage = req.files?.length
      ? gallery[0]
      : (body.image_url ? String(body.image_url).trim() : previous.image_url);
    if (!isSafeUrl(finalImage)) { removeFiles(req.files); return res.status(400).json({ message: 'Недопустимая ссылка на изображение. Разрешены только http(s):// или относительные пути /.' }); }
    if (finalImage.length > 255) { removeFiles(req.files); return res.status(400).json({ message: 'Слишком длинный адрес изображения.' }); }
    const isActive = body.is_active === undefined
      ? Boolean(previous.is_active)
      : (body.is_active === 'true' || body.is_active === true);
    const displayOrder = body.display_order === undefined
      ? Number(previous.display_order)
      : (Number(body.display_order) || 0);
    const tags = body.tags === undefined ? parseJsonArray(previous.tags) : parseTagsField(body.tags);

    await db.query('UPDATE portfolio_items SET title=?, description=?, long_description=?, category=?, image_url=?, gallery_images=?, is_active=?, display_order=?, tags=? WHERE id=?', [cleanTitle, cleanDescription, cleanLongDescription, cleanCategory, finalImage, JSON.stringify(gallery), isActive, displayOrder, JSON.stringify(tags), id]);
    if (req.files?.length) oldGallery.filter((url) => url.startsWith('/uploads/')).forEach((url) => safeRemoveUpload(url));
    return res.json({ id, title: cleanTitle, description: cleanDescription, long_description: cleanLongDescription, category: cleanCategory, image_url: finalImage, gallery_images: gallery, is_active: isActive, display_order: displayOrder, tags });
  } catch (error) {
    removeFiles(req.files);
    console.error('update portfolio item:', error.message);
    return res.status(500).json({ message: 'Не удалось изменить карточку.' });
  }
});

router.delete('/portfolio-items/:id', requireAuth, requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) return res.status(400).json({ message: 'Некорректный номер фотографии.' });
  try {
    const [rows] = await db.query('SELECT image_url, gallery_images FROM portfolio_items WHERE id = ?', [id]);
    if (!rows.length) return res.status(404).json({ message: 'Фотография не найдена.' });
    await db.query("DELETE FROM user_favorites WHERE item_type = 'portfolio' AND item_id = ?", [id]);
    await db.query('DELETE FROM portfolio_items WHERE id = ?', [id]);
    parseGallery(rows[0].gallery_images, rows[0].image_url).filter((url) => url.startsWith('/uploads/')).forEach((url) => safeRemoveUpload(url));
    return res.json({ message: 'Фотография удалена.' });
  } catch (error) {
    console.error('delete portfolio item:', error.message);
    return res.status(500).json({ message: 'Не удалось удалить фотографию.' });
  }
});

function removeUploadedFiles(files, res, message) {
  removeFiles(files);
  return res.status(400).json({ message });
}

function removeFiles(files = []) { files.forEach((file) => fs.unlink(file.path, () => {})); }
function parseGallery(value, fallback) { try { const parsed = Array.isArray(value) ? value : JSON.parse(value || '[]'); return parsed.length ? parsed : [fallback]; } catch { return [fallback]; } }
function parseJsonArray(value) { try { const parsed = Array.isArray(value) ? value : JSON.parse(value || '[]'); return Array.isArray(parsed) ? parsed : []; } catch { return []; } }

function parseTagsField(value) {
  const values = Array.isArray(value) ? value : String(value || '').split(',');
  return [...new Set(values.map((tag) => String(tag).trim()).filter(Boolean))].slice(0, 20);
}

module.exports = router;
