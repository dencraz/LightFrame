const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

let sharp = null;
try {
  sharp = require('sharp');
} catch {
  sharp = null;
}

const UPLOADS_ROOT = path.resolve(__dirname, '..', 'uploads');
const PRIVATE_UPLOADS_ROOT = path.resolve(__dirname, '..', 'private-uploads');

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function getFileSizeSafe(filePath) {
  try {
    return fs.statSync(filePath).size;
  } catch {
    return 0;
  }
}

function toUploadUrl(absPath, privateRoot = false) {
  const root = privateRoot ? PRIVATE_UPLOADS_ROOT : UPLOADS_ROOT;
  const rel = path.relative(root, absPath).split(path.sep).join('/');
  return privateRoot ? `private:${rel}` : `/uploads/${rel}`;
}

function resolveUploadPath(url) {
  if (typeof url !== 'string') return null;
  if (url.startsWith('private:')) {
    const rel = url.slice('private:'.length).replace(/^\/+/, '');
    const resolved = path.resolve(PRIVATE_UPLOADS_ROOT, rel);
    if (!resolved.startsWith(PRIVATE_UPLOADS_ROOT + path.sep) && resolved !== PRIVATE_UPLOADS_ROOT) return null;
    return resolved;
  }
  if (url.startsWith('/uploads/')) {
    const rel = url.slice('/uploads/'.length).replace(/^\/+/, '');
    const resolved = path.resolve(UPLOADS_ROOT, rel);
    if (!resolved.startsWith(UPLOADS_ROOT + path.sep) && resolved !== UPLOADS_ROOT) return null;
    return resolved;
  }
  return null;
}

function resolvePrivatePhotoPath(bookingId, rawPath, isThumb = false) {
  if (!rawPath || typeof rawPath !== 'string') return null;

  const direct = resolveUploadPath(rawPath);
  if (direct && fs.existsSync(direct)) {
    return direct;
  }

  const fileName = path.basename(rawPath);
  if (!fileName || fileName === '.' || fileName === '..') return null;
  const subPath = isThumb
    ? path.join('clients', `order-${bookingId}`, 'thumbs', fileName)
    : path.join('clients', `order-${bookingId}`, fileName);

  const privateCandidate = path.resolve(PRIVATE_UPLOADS_ROOT, subPath);
  if (privateCandidate.startsWith(PRIVATE_UPLOADS_ROOT + path.sep) && fs.existsSync(privateCandidate)) {
    return privateCandidate;
  }

  const legacyCandidate = path.resolve(UPLOADS_ROOT, subPath);
  if (legacyCandidate.startsWith(UPLOADS_ROOT + path.sep) && fs.existsSync(legacyCandidate)) {
    return legacyCandidate;
  }

  return null;
}

function safeRemoveUpload(url) {
  const target = resolveUploadPath(url);
  if (!target) return;
  fs.unlink(target, () => {});
}

function safeRemoveDir(relSubdir, { privateRoot = false } = {}) {
  const root = privateRoot ? PRIVATE_UPLOADS_ROOT : UPLOADS_ROOT;
  const resolved = path.resolve(root, relSubdir);
  if (!resolved.startsWith(root + path.sep)) return;
  fs.rm(resolved, { recursive: true, force: true }, () => {});
}

/**
 * Processes an uploaded file: converts to optimized WebP, auto-orients EXIF,
 * strips heavy metadata, resizes, and optionally creates a lightweight WebP thumbnail.
 * Returns URLs and byte-level compression statistics.
 */
async function processUploadedImage(tempFilePath, {
  subdir = 'site',
  maxWidth = 1920,
  quality = 82,
  createThumb = false,
  thumbWidth = 560,
  thumbQuality = 72,
  privateRoot = false,
} = {}) {
  const baseRoot = privateRoot ? PRIVATE_UPLOADS_ROOT : UPLOADS_ROOT;
  const targetDir = path.join(baseRoot, subdir);
  ensureDir(targetDir);
  const baseId = `${Date.now()}-${crypto.randomUUID()}`;
  const originalBytes = getFileSizeSafe(tempFilePath);

  if (!sharp) {
    const ext = path.extname(tempFilePath) || '.jpg';
    const destPath = path.join(targetDir, `${baseId}${ext}`);
    fs.renameSync(tempFilePath, destPath);
    const url = toUploadUrl(destPath, privateRoot);
    return {
      imageUrl: url,
      thumbUrl: createThumb ? url : null,
      originalBytes,
      compressedBytes: originalBytes,
      thumbBytes: 0,
    };
  }

  const destPath = path.join(targetDir, `${baseId}.webp`);
  await sharp(tempFilePath)
    .rotate()
    .resize({ width: maxWidth, height: maxWidth, fit: 'inside', withoutEnlargement: true })
    .webp({ quality, effort: 4, smartSubsample: true })
    .toFile(destPath);

  const compressedBytes = getFileSizeSafe(destPath);

  let thumbUrl = null;
  let thumbBytes = 0;
  if (createThumb) {
    const thumbDir = path.join(targetDir, 'thumbs');
    ensureDir(thumbDir);
    const thumbPath = path.join(thumbDir, `${baseId}.webp`);
    await sharp(tempFilePath)
      .rotate()
      .resize({ width: thumbWidth, height: thumbWidth, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: thumbQuality, effort: 4 })
      .toFile(thumbPath);
    thumbUrl = toUploadUrl(thumbPath, privateRoot);
    thumbBytes = getFileSizeSafe(thumbPath);
  }

  fs.unlink(tempFilePath, () => {});
  return {
    imageUrl: toUploadUrl(destPath, privateRoot),
    thumbUrl,
    originalBytes,
    compressedBytes,
    thumbBytes,
  };
}

module.exports = {
  UPLOADS_ROOT,
  PRIVATE_UPLOADS_ROOT,
  processUploadedImage,
  resolveUploadPath,
  resolvePrivatePhotoPath,
  safeRemoveUpload,
  safeRemoveDir,
  hasSharp: Boolean(sharp),
};
