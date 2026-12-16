#!/usr/bin/env node
'use strict';

/**
 * Проверка публичного репозитория LightFrame.
 *
 * Запуск в публичном репозитории:
 *   npm run check:repo
 *
 * Что проверяется:
 *   - в репозитории нет .env, дампов, архивов, резервных копий и приватных загрузок;
 *   - нет реальных фотографий (в public/images/portfolio допускаются только лёгкие заглушки);
 *   - нет слишком больших файлов;
 *   - в текстовых файлах нет секретов (JWT_SECRET, пароль БД, приватные ключи, токены).
 */

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');

const MAX_TRACKED_FILE_BYTES = 1.5 * 1024 * 1024;
const MAX_DEMO_IMAGE_BYTES = 120 * 1024;

const FORBIDDEN_PREFIXES = [
  'node_modules/',
  'dist/',
  'mysql-local/',
  'backups/',
  'server/uploads/',
  'server/private-uploads/',
  'server/.tmp-uploads/',
  '.vite/',
];

const FORBIDDEN_EXTENSIONS = new Set([
  '.zip', '.rar', '.7z', '.tar', '.gz', '.tgz',
  '.log', '.pem', '.key', '.p12', '.pfx', '.crt',
]);

const MEDIA_EXTENSIONS = new Set([
  '.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif', '.bmp', '.tif', '.tiff', '.heic',
  '.mp4', '.mov', '.avi', '.mkv', '.psd',
]);

const TEXT_EXTENSIONS = new Set([
  '.js', '.jsx', '.cjs', '.mjs', '.json', '.md', '.html', '.htm', '.css',
  '.sql', '.xml', '.txt', '.yml', '.yaml', '.ps1', '.sh', '.svg',
  '.example', '.gitignore', '.gitattributes', '.editorconfig',
]);

const SECRET_CHECKS = [
  {
    message: 'задан реальный JWT_SECRET (в репозитории допустим только placeholder)',
    test: (text) => {
      const match = text.match(/^[ \t]*JWT_SECRET[ \t]*=[ \t]*(\S+)/m);
      if (!match) return false;
      return !/^(replace-this|<.*>)/i.test(match[1]);
    },
  },
  {
    message: 'задан пароль БД (DB_PASSWORD)',
    test: (text) => {
      const match = text.match(/^[ \t]*DB_PASSWORD[ \t]*=[ \t]*(\S+)/m);
      if (!match) return false;
      return !/^(change-me|replace-this|<.*>)$/i.test(match[1]);
    },
  },
  {
    message: 'похоже на приватный ключ',
    test: (text) => /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/.test(text),
  },
  {
    message: 'похоже на GitHub-токен',
    test: (text) => /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{40,})\b/.test(text),
  },
  {
    message: 'похоже на AWS access key',
    test: (text) => /\bAKIA[0-9A-Z]{16}\b/.test(text),
  },
  {
    message: 'похоже на API-ключ (sk-...)',
    test: (text) => /\bsk-[A-Za-z0-9_-]{32,}\b/.test(text),
  },
];

function toPosix(filePath) {
  return filePath.split(path.sep).join('/');
}

function listFilesFromGit(dir) {
  try {
    const output = execFileSync('git', ['-C', dir, 'ls-files', '-z'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return output.split('\0').filter(Boolean).map(toPosix);
  } catch {
    return null;
  }
}

function listFilesFromDisk(dir, rel = '') {
  const result = [];
  const abs = rel ? path.join(dir, rel) : dir;
  let entries;
  try {
    entries = fs.readdirSync(abs, { withFileTypes: true });
  } catch {
    return result;
  }
  for (const entry of entries) {
    const childRel = rel ? `${rel}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      if (entry.name === '.git' || entry.name === 'node_modules') continue;
      result.push(...listFilesFromDisk(dir, childRel));
    } else if (entry.isFile()) {
      result.push(childRel);
    }
  }
  return result;
}

function isForbiddenEnvFile(baseName) {
  if (baseName === '.env.example') return false;
  return baseName === '.env' || baseName.startsWith('.env.');
}

function auditPublicDir(dir, options = {}) {
  const onlyTracked = options.onlyTracked !== undefined
    ? options.onlyTracked
    : fs.existsSync(path.join(dir, '.git'));

  let files = onlyTracked ? listFilesFromGit(dir) : null;
  const source = files ? 'git ls-files (отслеживаемые файлы)' : 'файловая система';
  if (!files) files = listFilesFromDisk(dir);
  files = files.filter((rel) => rel !== '.lightframe-export');

  const violations = [];
  const mediaCounts = {};
  let totalBytes = 0;

  for (const rel of files) {
    const abs = path.join(dir, rel);
    const base = path.basename(rel);
    const ext = path.extname(base).toLowerCase();

    if (!fs.existsSync(abs)) {
      violations.push({ file: rel, message: 'файл указан в git, но отсутствует на диске' });
      continue;
    }

    const stat = fs.statSync(abs);
    if (!stat.isFile()) continue;
    totalBytes += stat.size;

    if (isForbiddenEnvFile(base)) {
      violations.push({ file: rel, message: 'файл окружения с секретами не должен попадать в репозиторий' });
    }

    const forbiddenPrefix = FORBIDDEN_PREFIXES.find((prefix) => rel.startsWith(prefix));
    if (forbiddenPrefix) {
      violations.push({ file: rel, message: `запрещённая папка в репозитории: ${forbiddenPrefix}` });
    }

    if (FORBIDDEN_EXTENSIONS.has(ext)) {
      violations.push({ file: rel, message: `запрещённое расширение файла: ${ext}` });
    }

    if (stat.size > MAX_TRACKED_FILE_BYTES) {
      violations.push({
        file: rel,
        message: `слишком большой файл: ${(stat.size / 1024 / 1024).toFixed(2)} МБ (лимит ${(MAX_TRACKED_FILE_BYTES / 1024 / 1024).toFixed(1)} МБ)`,
      });
    }

    if (MEDIA_EXTENSIONS.has(ext)) {
      mediaCounts[ext] = (mediaCounts[ext] || 0) + 1;
      const isBrandAsset = rel.startsWith('public/brand/');
      const isDemoImage = /^public\/images\/portfolio\/[^/]+\.webp$/.test(rel);

      if (!isBrandAsset && !isDemoImage) {
        violations.push({
          file: rel,
          message: 'медиафайл вне разрешённых мест: реальные фото и видео не должны попадать в репозиторий',
        });
      } else if (isDemoImage && stat.size > MAX_DEMO_IMAGE_BYTES) {
        violations.push({
          file: rel,
          message: `изображение весит ${(stat.size / 1024).toFixed(0)} КБ — похоже на настоящее фото, а не на заглушку (лимит ${MAX_DEMO_IMAGE_BYTES / 1024} КБ)`,
        });
      }
    }

    const isText = TEXT_EXTENSIONS.has(ext) || base === '.gitignore' || base === '.gitattributes' || base === '.env.example';
    if (isText && stat.size <= 2 * 1024 * 1024) {
      const text = fs.readFileSync(abs, 'utf8');
      for (const check of SECRET_CHECKS) {
        if (check.test(text)) {
          violations.push({ file: rel, message: check.message });
        }
      }
    }
  }

  return {
    dir,
    source,
    filesCount: files.length,
    totalBytes,
    mediaCounts,
    violations,
  };
}

function main() {
  const args = process.argv.slice(2);
  const dirIndex = args.indexOf('--dir');
  const dir = dirIndex >= 0 && args[dirIndex + 1] ? path.resolve(args[dirIndex + 1]) : ROOT;
  const onlyTracked = args.includes('--all') ? false : undefined;
  const result = auditPublicDir(dir, { onlyTracked });

  if (result.violations.length) {
    console.error(`Проверка НЕ пройдена: нарушений — ${result.violations.length} (файлов проверено: ${result.filesCount}, источник: ${result.source})`);
    for (const violation of result.violations) {
      console.error(`  [x] ${violation.file}: ${violation.message}`);
    }
    process.exit(1);
  }

  const mediaSummary = Object.entries(result.mediaCounts)
    .map(([extension, count]) => `${extension}: ${count}`)
    .join(', ');
  console.log(`Проверка пройдена: файлов — ${result.filesCount}, объём — ${(result.totalBytes / 1024).toFixed(0)} КБ, нарушений нет.`);
  if (mediaSummary) console.log(`Медиафайлы: ${mediaSummary}`);
}

module.exports = { auditPublicDir };

if (require.main === module) main();
