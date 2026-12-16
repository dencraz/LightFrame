const fs = require('fs');
const path = require('path');
const db = require('../db.cjs');
const { buildZipBuffer } = require('./zipBuilder.cjs');

const PROJECT_ROOT = path.resolve(__dirname, '..', '..');
const BACKUPS_DIR = path.join(PROJECT_ROOT, 'backups');
const SITE_BACKUPS_DIR = path.join(BACKUPS_DIR, 'site');
const DB_BACKUPS_DIR = path.join(BACKUPS_DIR, 'db');

const EXCLUDED_DIRS = new Set(['node_modules', '.git', 'backups', 'dist', '.vite', '.cache', 'mysql-local', '.tmp-uploads']);
const EXCLUDED_FILES = new Set(['.env']);

function ensureBackupsDir() {
  fs.mkdirSync(SITE_BACKUPS_DIR, { recursive: true });
  fs.mkdirSync(DB_BACKUPS_DIR, { recursive: true });
  return BACKUPS_DIR;
}

function formatStamp(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}_${pad(date.getHours())}-${pad(date.getMinutes())}-${pad(date.getSeconds())}`;
}

async function collectDatabasePayload() {
  const tables = [
    { name: 'users', query: 'SELECT user_id, name, first_name, surname, nickname, email, role, phone, avatar_url, is_active, last_login_at, created_at, updated_at FROM users ORDER BY user_id' },
    { name: 'portfolio_items', query: 'SELECT * FROM portfolio_items ORDER BY display_order, id' },
    { name: 'service_items', query: 'SELECT * FROM service_items ORDER BY display_order, id' },
    { name: 'site_content', query: 'SELECT * FROM site_content ORDER BY content_key' },
    { name: 'user_favorites', query: 'SELECT * FROM user_favorites ORDER BY created_at DESC' },
    { name: 'site_bookings', query: 'SELECT * FROM site_bookings ORDER BY id DESC' },
    { name: 'booking_photos', query: 'SELECT * FROM booking_photos ORDER BY id ASC' },
    { name: 'client_reviews', query: 'SELECT * FROM client_reviews ORDER BY id ASC' },
  ];

  const payload = {
    app: 'LightFrame',
    created_at: new Date().toISOString(),
    tables: {},
    counts: {},
  };

  for (const t of tables) {
    try {
      const [rows] = await db.query(t.query);
      payload.tables[t.name] = rows;
      payload.counts[t.name] = rows.length;
    } catch {
      payload.tables[t.name] = [];
      payload.counts[t.name] = 0;
    }
  }

  return payload;
}

function collectProjectEntries(dir, relBase, entries) {
  let list = [];
  try {
    list = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }

  for (const dirent of list) {
    const name = dirent.name;
    if (dirent.isDirectory()) {
      if (EXCLUDED_DIRS.has(name)) continue;
      // Client originals are private and must never end up in a downloadable site backup.
      if (relBase === 'server' && name === 'private-uploads') continue;
      collectProjectEntries(path.join(dir, name), relBase ? `${relBase}/${name}` : name, entries);
    } else if (dirent.isFile()) {
      if (EXCLUDED_FILES.has(name) || name.endsWith('.zip')) continue;
      const fullPath = path.join(dir, name);
      const zipPath = relBase ? `${relBase}/${name}` : name;
      try {
        const data = fs.readFileSync(fullPath);
        entries.push({ name: zipPath, data });
      } catch {}
    }
  }
}

async function createDatabaseBackup() {
  ensureBackupsDir();
  const payload = await collectDatabasePayload();
  const stamp = formatStamp();
  const zipEntries = [
    {
      name: `lightframe-db-${stamp}.json`,
      data: Buffer.from(JSON.stringify(payload, null, 2), 'utf8'),
    },
  ];
  const zipBuf = buildZipBuffer(zipEntries);
  const filename = `lightframe-db-${stamp}.zip`;
  const fullPath = path.join(DB_BACKUPS_DIR, filename);
  fs.writeFileSync(fullPath, zipBuf);
  const stat = fs.statSync(fullPath);

  return {
    filename,
    scope: 'db',
    folder: 'backups/db',
    size: stat.size,
    created_at: stat.mtime.toISOString(),
    counts: payload.counts,
  };
}

async function createSiteBackup() {
  ensureBackupsDir();
  const stamp = formatStamp();
  const entries = [];
  collectProjectEntries(PROJECT_ROOT, 'lightframe-site', entries);

  const zipBuf = buildZipBuffer(entries);
  const filename = `lightframe-site-${stamp}.zip`;
  const fullPath = path.join(SITE_BACKUPS_DIR, filename);
  fs.writeFileSync(fullPath, zipBuf);
  const stat = fs.statSync(fullPath);

  return {
    filename,
    scope: 'site',
    folder: 'backups/site',
    size: stat.size,
    filesCount: entries.length,
    created_at: stat.mtime.toISOString(),
  };
}

function readBackupFolder(folderPath, scope, relFolder) {
  if (!fs.existsSync(folderPath)) return [];
  return fs.readdirSync(folderPath)
    .filter((name) => name.endsWith('.zip') || name.endsWith('.json') || name.endsWith('.sql'))
    .map((filename) => {
      const stat = fs.statSync(path.join(folderPath, filename));
      return {
        filename,
        scope,
        folder: relFolder,
        size: stat.size,
        created_at: stat.mtime.toISOString(),
      };
    })
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
}

function listBackups() {
  ensureBackupsDir();
  const siteFiles = readBackupFolder(SITE_BACKUPS_DIR, 'site', 'backups/site');
  const dbFiles = readBackupFolder(DB_BACKUPS_DIR, 'db', 'backups/db');

  // Also check legacy files in root backups/ if any existed from earlier versions
  const legacyFiles = readBackupFolder(BACKUPS_DIR, 'legacy', 'backups');
  for (const item of legacyFiles) {
    if (item.filename.startsWith('lightframe-full-site-') || item.filename.startsWith('lightframe-site-')) {
      siteFiles.push(item);
    } else {
      dbFiles.push(item);
    }
  }

  siteFiles.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  dbFiles.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

  return {
    directory: BACKUPS_DIR,
    siteDirectory: SITE_BACKUPS_DIR,
    dbDirectory: DB_BACKUPS_DIR,
    siteFiles,
    dbFiles,
    files: [...siteFiles, ...dbFiles].sort((a, b) => new Date(b.created_at) - new Date(a.created_at)),
  };
}

function resolveBackupPath(scope, filename) {
  const safeName = path.basename(String(filename || ''));
  if (!safeName || (!safeName.endsWith('.zip') && !safeName.endsWith('.json') && !safeName.endsWith('.sql'))) return null;

  const baseDir =
    scope === 'site' ? SITE_BACKUPS_DIR :
    scope === 'db' ? DB_BACKUPS_DIR :
    BACKUPS_DIR;

  const full = path.resolve(baseDir, safeName);
  if (!full.startsWith(baseDir + path.sep)) return null;
  if (fs.existsSync(full)) return full;

  // Fallback to legacy root backups/ if requested from old listing
  const legacyFull = path.resolve(BACKUPS_DIR, safeName);
  if (legacyFull.startsWith(BACKUPS_DIR + path.sep) && fs.existsSync(legacyFull)) return legacyFull;

  return null;
}

function collectCompactProjectEntries(dir, relBase, entries) {
  let list = [];
  try {
    list = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }

  const compactExcludedDirs = new Set(['node_modules', '.git', 'backups', 'dist', '.vite', '.cache', 'mysql-local', '.tmp-uploads']);

  for (const dirent of list) {
    const name = dirent.name;
    if (dirent.isDirectory()) {
      if (compactExcludedDirs.has(name)) continue;
      if (relBase === 'server' && (name === 'uploads' || name === 'private-uploads')) continue;
      collectCompactProjectEntries(path.join(dir, name), relBase ? `${relBase}/${name}` : name, entries);
    } else if (dirent.isFile()) {
      if (EXCLUDED_FILES.has(name) || name.endsWith('.zip')) continue;
      const fullPath = path.join(dir, name);
      const zipPath = relBase ? `${relBase}/${name}` : name;
      try {
        const data = fs.readFileSync(fullPath);
        entries.push({ name: zipPath, data });
      } catch {}
    }
  }
}

async function createCompactSiteBackup() {
  const stamp = formatStamp();
  const entries = [];
  collectCompactProjectEntries(PROJECT_ROOT, '', entries);

  const zipBuf = buildZipBuffer(entries);
  const filename = `lightframe-compact-${stamp}.zip`;
  ensureBackupsDir();
  const fullPath = path.join(SITE_BACKUPS_DIR, filename);
  fs.writeFileSync(fullPath, zipBuf);
  const stat = fs.statSync(fullPath);

  return {
    filename,
    scope: 'site',
    folder: 'backups/site',
    fullPath,
    size: stat.size,
    filesCount: entries.length,
    created_at: stat.mtime.toISOString(),
  };
}

module.exports = {
  BACKUPS_DIR,
  SITE_BACKUPS_DIR,
  DB_BACKUPS_DIR,
  ensureBackupsDir,
  createDatabaseBackup,
  createSiteBackup,
  createCompactSiteBackup,
  listBackups,
  resolveBackupPath,
};
