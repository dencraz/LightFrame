function isSafeUrl(raw) {
  if (!raw) return true;
  const val = String(raw).trim();
  if (!val) return true;
  // Allow relative paths starting with / (but not //protocol-relative)
  if (val.startsWith('/') && !val.startsWith('//')) return true;
  try {
    const parsed = new URL(val);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

module.exports = { isSafeUrl };
