const fs = require('fs');

// Проверяем реальную сигнатуру (magic bytes) изображения в буфере, а не только MIME из браузера.
function isSupportedImageBuffer(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 3) return false;
  const read = buffer.length;
  // JPEG
  if (read >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return true;
  // PNG
  if (read >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return true;
  // WebP
  if (read >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') return true;
  // AVIF
  if (read >= 12 && buffer.toString('ascii', 4, 8) === 'ftyp') {
    const brand = buffer.toString('ascii', 8, 12);
    if (brand === 'avif' || brand === 'avis') return true;
  }
  return false;
}

// Проверяем сигнатуру файла на диске.
function isSupportedImage(filePath) {
  let fd;
  try {
    fd = fs.openSync(filePath, 'r');
    const buffer = Buffer.alloc(16);
    const read = fs.readSync(fd, buffer, 0, buffer.length, 0);
    return isSupportedImageBuffer(buffer.subarray(0, read));
  } catch {
    return false;
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}

module.exports = { isSupportedImage, isSupportedImageBuffer };
