const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const express = require('express');
const authRouter = require('./routes/auth.cjs');
const usersRouter = require('./routes/users.cjs');
const portfolioRouter = require('./routes/portfolio.cjs');
const cmsRouter = require('./routes/cms.cjs');
const db = require('./db.cjs');
const { ensureBackupsDir } = require('./lib/backupDb.cjs');

const app = express();
app.disable('x-powered-by');
// Trust proxy is opt-in. Without it Express uses the socket address, which
// prevents clients from spoofing their IP through X-Forwarded-For.
if (process.env.TRUST_PROXY) {
  const raw = process.env.TRUST_PROXY;
  app.set('trust proxy', raw === 'true' ? true : (Number(raw) || raw));
} else {
  app.set('trust proxy', false);
}
app.use((_req, res, next) => {
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "base-uri 'self'",
      "frame-ancestors 'none'",
      "form-action 'self'",
      "img-src 'self' data: blob: https:",
      "font-src 'self' https://fonts.gstatic.com",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "script-src 'self'",
      "connect-src 'self'",
      "object-src 'none'",
    ].join('; ')
  );
  if (process.env.NODE_ENV === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});

// Basic CSRF hardening for cookie-authenticated state-changing requests.
// Browsers send Origin on fetch/XHR; reject cross-site origins.
app.use((req, res, next) => {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return next();
  const origin = req.headers.origin;
  if (!origin) return next();
  try {
    const parsed = new URL(origin);
    if (parsed.host === req.headers.host) return next();
  } catch { /* fall through to rejection */ }
  return res.status(403).json({ message: 'Запрос с недопустимого источника отклонён.' });
});

const PORT = process.env.PORT || 3000;
app.use(express.json({ limit: '250kb' }));

app.get('/health', async (_req, res) => {
  try { await db.query('SELECT 1'); return res.json({ ok: true, database: 'connected' }); }
  catch (error) { return res.status(503).json({ ok: false, database: 'unavailable', message: error.message }); }
});

app.use(authRouter);
app.use(usersRouter);
app.use(portfolioRouter);
app.use(cmsRouter);

const distPath = path.join(__dirname, '..', 'dist');
const fs = require('fs');
// Automatically migrate legacy client photos out of public /uploads/clients into /private-uploads/clients
(function migrateLegacyClientPhotos() {
  const legacyDir = path.join(__dirname, 'uploads', 'clients');
  const privateDir = path.join(__dirname, 'private-uploads', 'clients');
  if (!fs.existsSync(legacyDir)) return;
  try {
    fs.mkdirSync(privateDir, { recursive: true });
    fs.cpSync(legacyDir, privateDir, { recursive: true, force: false });
    fs.rmSync(legacyDir, { recursive: true, force: true });
    console.log('Приватные фото клиентов перенесены в server/private-uploads/clients');
  } catch (err) {
    console.error('Не удалось перенести старые фото клиентов:', err.message);
  }
})();

// Remove abandoned temporary uploads from previous runs. Multer writes here
// before validation, and this directory is never exposed by express.static.
(function cleanupTempUploads() {
  const tempDir = path.join(__dirname, '.tmp-uploads');
  try {
    fs.rmSync(tempDir, { recursive: true, force: true });
    fs.mkdirSync(tempDir, { recursive: true });
  } catch (err) {
    console.error('Не удалось очистить временные загрузки:', err.message);
  }
})();

// Never serve private client photos as public static files
app.use('/uploads/clients', (_req, res) => {
  return res.status(403).json({ message: 'Прямой доступ к приватным фотографиям клиентов запрещён.' });
});
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
app.use(express.static(distPath));
app.get('/{*splat}', (_req, res) => res.sendFile(path.join(distPath, 'index.html')));

// Central error handler: never leak stack traces or driver details to clients.
app.use((err, _req, res, next) => {
  if (res.headersSent) return next(err);
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({ message: 'Слишком большой запрос. Уменьшите размер данных.' });
  }
  console.error('unhandled error:', err?.message || err);
  return res.status(500).json({ message: 'Внутренняя ошибка сервера. Попробуйте позже.' });
});

async function ensureColumn(table, column, definition) {
  const [[found]] = await db.query(
    'SELECT COUNT(*) AS total FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?',
    [table, column]
  );
  if (!Number(found.total)) {
    await db.query(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

async function startServer() {
  try {
    await db.query('SELECT 1');
    await db.query(`CREATE TABLE IF NOT EXISTS users (
      user_id INT NOT NULL AUTO_INCREMENT,
      name VARCHAR(100) NOT NULL,
      first_name VARCHAR(80) NULL,
      surname VARCHAR(80) NULL,
      nickname VARCHAR(30) NULL,
      email VARCHAR(100) NOT NULL,
      password VARCHAR(255) NOT NULL,
      role ENUM('client','admin') NOT NULL DEFAULT 'client',
      phone VARCHAR(20) NULL,
      avatar_url VARCHAR(255) NULL,
      avatar_data MEDIUMBLOB NULL,
      avatar_mime VARCHAR(40) NULL,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      last_login_at DATETIME NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (user_id),
      UNIQUE KEY uq_users_email (email)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);

    await ensureColumn('users', 'first_name', 'VARCHAR(80) NULL');
    await ensureColumn('users', 'surname', 'VARCHAR(80) NULL');
    await ensureColumn('users', 'nickname', 'VARCHAR(30) NULL');
    await ensureColumn('users', 'avatar_data', 'MEDIUMBLOB NULL');
    await ensureColumn('users', 'avatar_mime', 'VARCHAR(40) NULL');

    await db.query("UPDATE users SET first_name = SUBSTRING_INDEX(name, ' ', 1) WHERE first_name IS NULL");
    await db.query("UPDATE users SET surname = TRIM(SUBSTRING(name, LENGTH(SUBSTRING_INDEX(name, ' ', 1)) + 1)) WHERE surname IS NULL");
    await db.query("UPDATE users SET nickname = CONCAT('user', user_id) WHERE nickname IS NULL OR nickname = ''");
    const [[nicknameIndex]] = await db.query(
      "SELECT COUNT(*) AS total FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND INDEX_NAME = 'uq_users_nickname'"
    );
    if (!Number(nicknameIndex.total)) await db.query('ALTER TABLE users ADD UNIQUE KEY uq_users_nickname (nickname)');

    await db.query(`CREATE TABLE IF NOT EXISTS portfolio_items (
      id INT NOT NULL AUTO_INCREMENT,
      title VARCHAR(120) NOT NULL,
      description VARCHAR(1000) NOT NULL,
      long_description TEXT NULL,
      category VARCHAR(80) NOT NULL,
      image_url VARCHAR(255) NOT NULL,
      gallery_images JSON NULL,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      display_order INT NOT NULL DEFAULT 0,
      tags JSON NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      KEY idx_portfolio_items_order (display_order)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);

    await ensureColumn('portfolio_items', 'tags', 'JSON NULL');
    await ensureColumn('portfolio_items', 'long_description', 'TEXT NULL');
    await ensureColumn('portfolio_items', 'gallery_images', 'JSON NULL');
    await db.query('UPDATE portfolio_items SET tags = JSON_ARRAY() WHERE tags IS NULL');
    await db.query('UPDATE portfolio_items SET gallery_images = JSON_ARRAY(image_url) WHERE gallery_images IS NULL');

    const baseWorks = [
      ['Старая мельница', 'Старинная мельница почти скрыта за густой зеленью и залита мягким дневным светом.', 'Деревья образуют естественную рамку вокруг мельницы. Тёплая черепица и деревянные крылья выделяются на фоне густой листвы, а мягкий дневной свет объединяет архитектуру и пейзаж.\n\nВ этой работе важны не только детали старого здания, но и пространство вокруг него: глубина зелени, рисунок ветвей и небольшой просвет неба. В серии опубликован один кадр — обложка работы.', 'Архитектура', '/images/portfolio/windmill.webp', true, 1, ['архитектура', 'пейзаж']],
      ['Образ в вечернем свете', 'Косплей-портрет: белый парик, тёмный костюм и тёплый боковой свет на бордовом фоне.', 'Косплей-портрет с акцентом на фактуру костюма и мягкий боковой свет, подчёркивающий линии образа и глубину бордового фона.', 'Косплей', '/images/portfolio/cosplay-portrait.webp', true, 2, ['косплей', 'портрет']],
      ['Силуэт на закате', 'Тёмные линии лестницы и перил очерчены ярким золотым светом уходящего солнца.', 'Геометрия ступеней и металлических перил на фоне насыщенного закатного неба — игра тёплого контрового света и глубоких теней.', 'Пейзаж', '/images/portfolio/sunset-silhouette.webp', true, 3, ['закат', 'силуэт']],
      ['Тишина под соснами', 'Портрет со спины под ветвями сосен: силуэт человека контрастирует с открытым небом.', 'Спокойный атмосферный портрет среди хвойного леса с мягким рассеянным светом и естественной цветовой палитрой.', 'Портрет', '/images/portfolio/pine-portrait.webp', true, 4, ['портрет', 'природа']],
      ['Цветочная корона', 'Портрет в венке из полевых цветов, снятый в тёплом вечернем свете.', 'Нежный портрет на закате с живыми полевыми цветами и мягкими золотистыми бликами на коже.', 'Портрет', '/images/portfolio/flower-crown-portrait.webp', true, 5, ['портрет', 'цветы']],
      ['Среди деревьев', 'Портрет в парке у старого дерева, в мягком свете и глубоких зелёных оттенках.', 'Естественный портрет в тени парковых деревьев с акцентом на взгляд и спокойное настроение кадра.', 'Портрет', '/images/portfolio/forest-portrait.webp', true, 6, ['портрет', 'лес']],
    ];
    const [[portfolioCount]] = await db.query('SELECT COUNT(*) AS total FROM portfolio_items');
    if (Number(portfolioCount.total) === 0) {
      for (const [title, description, longDesc, category, image, active, order, tags] of baseWorks) {
        await db.query(
          'INSERT INTO portfolio_items (title,description,long_description,category,image_url,gallery_images,is_active,display_order,tags) VALUES (?,?,?,?,?,?,?,?,?)',
          [title, description, longDesc, category, image, JSON.stringify([image]), active, order, JSON.stringify(tags)]
        );
      }
    }

    await db.query(`CREATE TABLE IF NOT EXISTS service_items (
      id INT NOT NULL AUTO_INCREMENT,
      title VARCHAR(120) NOT NULL,
      subtitle VARCHAR(255) NULL,
      description VARCHAR(1000) NOT NULL,
      long_description TEXT NULL,
      image_url VARCHAR(500) NOT NULL DEFAULT '',
      tags JSON NOT NULL,
      formats_json JSON NULL,
      steps_json JSON NULL,
      faq_json JSON NULL,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      display_order INT NOT NULL DEFAULT 0,
      PRIMARY KEY (id),
      KEY idx_service_items_order (display_order)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);

    await ensureColumn('service_items', 'subtitle', 'VARCHAR(255) NULL');
    await ensureColumn('service_items', 'long_description', 'TEXT NULL');
    await ensureColumn('service_items', 'formats_json', 'JSON NULL');
    await ensureColumn('service_items', 'steps_json', 'JSON NULL');
    await ensureColumn('service_items', 'faq_json', 'JSON NULL');
    await ensureColumn('service_items', 'price_label', 'VARCHAR(80) NULL');
    await ensureColumn('service_items', 'duration_label', 'VARCHAR(80) NULL');
    await ensureColumn('service_items', 'photos_label', 'VARCHAR(80) NULL');

    await db.query(`CREATE TABLE IF NOT EXISTS site_content (
      content_key VARCHAR(40) NOT NULL PRIMARY KEY,
      content_value TEXT NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);

    await db.query(`CREATE TABLE IF NOT EXISTS user_favorites (
      user_id INT NOT NULL,
      item_type ENUM('service','portfolio') NOT NULL,
      item_id INT NOT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (user_id,item_type,item_id),
      CONSTRAINT fk_favorites_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);

    await db.query(`CREATE TABLE IF NOT EXISTS site_bookings (
      id INT NOT NULL AUTO_INCREMENT,
      user_id INT NULL,
      name VARCHAR(120) NOT NULL,
      phone VARCHAR(40) NOT NULL,
      service VARCHAR(120) NULL,
      comment TEXT NULL,
      status ENUM('new','in_progress','done','cancelled') NOT NULL DEFAULT 'new',
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
    await ensureColumn('site_bookings', 'status', "ENUM('new','in_progress','done','cancelled') NOT NULL DEFAULT 'new'");
    await ensureColumn('site_bookings', 'first_name', 'VARCHAR(80) NULL');
    await ensureColumn('site_bookings', 'surname', 'VARCHAR(80) NULL');
    await ensureColumn('site_bookings', 'nickname', 'VARCHAR(60) NULL');
    await ensureColumn('site_bookings', 'email', 'VARCHAR(120) NULL');
    await ensureColumn('site_bookings', 'social_contact', 'VARCHAR(200) NULL');
    await ensureColumn('site_bookings', 'preferred_date', 'VARCHAR(20) NULL');
    await ensureColumn('site_bookings', 'preferred_time', 'VARCHAR(30) NULL');
    await ensureColumn('site_bookings', 'is_archived', 'BOOLEAN NOT NULL DEFAULT FALSE');

    await db.query(`CREATE TABLE IF NOT EXISTS booking_photos (
      id INT NOT NULL AUTO_INCREMENT,
      booking_id INT NOT NULL,
      image_url VARCHAR(500) NOT NULL,
      thumb_url VARCHAR(500) NULL,
      original_name VARCHAR(255) NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      KEY idx_booking_photos_booking (booking_id),
      CONSTRAINT fk_booking_photos_booking FOREIGN KEY (booking_id) REFERENCES site_bookings(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);

    await db.query(`CREATE TABLE IF NOT EXISTS password_resets (
      id INT NOT NULL AUTO_INCREMENT,
      user_id INT NOT NULL,
      code_hash VARCHAR(255) NOT NULL,
      expires_at DATETIME NOT NULL,
      used_at DATETIME NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      KEY idx_password_resets_user (user_id),
      CONSTRAINT fk_password_resets_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);

    await db.query(`CREATE TABLE IF NOT EXISTS client_reviews (
      id INT NOT NULL AUTO_INCREMENT,
      booking_id INT NOT NULL,
      user_id INT NOT NULL,
      author_name VARCHAR(120) NOT NULL,
      service_title VARCHAR(120) NULL,
      rating TINYINT NOT NULL DEFAULT 5,
      comment_text TEXT NOT NULL,
      status ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      reviewed_at DATETIME NULL,
      PRIMARY KEY (id),
      UNIQUE KEY uq_client_reviews_booking (booking_id),
      KEY idx_client_reviews_status (status),
      CONSTRAINT fk_client_reviews_booking FOREIGN KEY (booking_id) REFERENCES site_bookings(id) ON DELETE CASCADE,
      CONSTRAINT fk_client_reviews_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
    await ensureColumn('booking_photos', 'thumb_url', 'VARCHAR(500) NULL');
    await ensureColumn('booking_photos', 'is_selected', 'BOOLEAN NOT NULL DEFAULT FALSE');
    ensureBackupsDir();

    const [services] = await db.query('SELECT COUNT(*) AS total FROM service_items');
    if (Number(services[0].total) === 0) {
      const defaults = [
        ['Индивидуальный портрет', 'Живые портреты в студии или на улице для себя и соцсетей.', 'Спокойная портретная съёмка с естественным светом, помощью в позировании и бережной цветокоррекцией.', '', ['портрет', 'индивидуальная'], 1, 'от 4 500 ₽', '1,5 часа', '30–40 фото'],
        ['Личный бренд и эксперты', 'Кадры в рабочем пространстве, кафе или студии для блога и сайта.', 'Продуманная визуальная история для специалистов, мастеров и предпринимателей: портреты, детали процесса и атмосфера.', '', ['личный бренд', 'бизнес'], 2, 'от 6 000 ₽', '2 часа', '40–50 фото'],
        ['Love story и пары', 'Тёплая прогулка или студийная съёмка вдвоём без лишней постановки.', 'Съёмка про ваши отношения, свидание или годовщину — естественные эмоции, движение и мягкий свет.', '', ['love story', 'пара'], 3, 'от 5 500 ₽', '1,5–2 часа', '40–50 фото'],
        ['Семейная съёмка', 'Живые кадры с близкими и детьми дома, в парке или студии.', 'Комфортный темп для всей семьи, искренние объятия и кадры, которые хочется пересматривать спустя годы.', '', ['семья', 'дети'], 4, 'от 6 000 ₽', '1,5–2 часа', '40–60 фото'],
        ['Съёмка для брендов и товаров', 'Предметная и имиджевая съёмка для каталогов, маркетплейсов и соцсетей.', 'От чистого каталожного кадра до атмосферной композиции — покажем фактуру, форму и характер продукта.', '', ['товары', 'каталог'], 5, 'от 3 500 ₽', '1–2 часа', '25–40 фото'],
        ['Образная и творческая съёмка', 'Стилизованные образы, косплей и художественные идеи под ваш замысел.', 'Работа со светом, цветом, реквизитом и характером персонажа — от идеи до готовой серии.', '', ['творческая', 'образ'], 6, 'от 5 500 ₽', '2 часа', '30–40 фото'],
      ];
      for (const [title, subtitle, description, image, tags, order, price, duration, photos] of defaults) {
        await db.query(
          'INSERT INTO service_items (title,subtitle,description,long_description,image_url,tags,display_order,price_label,duration_label,photos_label) VALUES (?,?,?,?,?,?,?,?,?,?)',
          [title, subtitle, description, description, image, JSON.stringify(tags), order, price, duration, photos]
        );
      }
    }

    await db.query(`INSERT IGNORE INTO site_content (content_key,content_value) VALUES
      ('hero_eyebrow','ФОТОГРАФИЯ С ХАРАКТЕРОМ'),
      ('hero_title','Фотографии, которые остаются с вами надолго'),
      ('hero_text','Снимаю портреты, предметы и атмосферные пейзажи. Довожу каждый кадр вручную — без шаблонных фильтров и спешки.'),
      ('hero_image','/images/portfolio/windmill.webp'),
      ('about_eyebrow','ОБО МНЕ'),
      ('about_title','Естественные цвета. Настоящие эмоции.'),
      ('about_text','Провожу студийные и выездные съёмки: портреты, предметная фотография, косплей. Обрабатываю кадры в Lightroom и стараюсь сохранять естественные цвета, не перегружая снимки лишними эффектами.'),
      ('about_image','/images/portfolio/pine-portrait.webp'),
      ('contacts_eyebrow','КОНТАКТЫ'),
      ('contacts_title','Давайте сохраним вашу историю.'),
      ('contacts_text','Свяжитесь удобным способом, чтобы обсудить дату, локацию и детали съёмки.'),
      ('services_eyebrow','НАПРАВЛЕНИЯ СЪЁМКИ'),
      ('services_title','Для каждой истории — свой взгляд'),
      ('portfolio_eyebrow','ПОРТФОЛИО'),
      ('portfolio_title','Истории, сохранённые в кадре'),
      ('benefits_eyebrow','ПРЕИМУЩЕСТВА'),
      ('benefits_title','Почему выбирают LightFrame'),
      ('reviews_eyebrow','ОТЗЫВЫ'),
      ('reviews_title','После съёмки'),
      ('faq_eyebrow','ВОПРОСЫ'),
      ('faq_title','Перед съёмкой'),
      ('section_order','["services","portfolio","benefits","about","reviews","faq","contacts"]'),
      ('benefits_json','[{"title":"Помощь с идеей и образом","text":"Подскажу, как выбрать локацию, одежду и свободно чувствовать себя перед камерой."},{"title":"Естественные и живые кадры","text":"Бережная цветокоррекция без лишних фильтров — вы остаётесь собой на каждом снимке."},{"title":"Гибкий график","text":"Съёмки в будни и выходные, по предварительной договорённости."}]'),
      ('reviews_json','[{"text":"Атмосфера на съёмке была очень комфортной, а фотографии превзошли ожидания.","author":"Ирина К.","meta":"Портретная съёмка"},{"text":"Заказывал предметную съёмку для интернет-магазина — сроки и качество на высоте.","author":"Максим Р.","meta":"Предметная съёмка"},{"text":"Косплей-съёмка получилась именно такой, какой я её представляла.","author":"Алина В.","meta":"Косплей-съёмка"}]'),
      ('questions_json','[{"question":"Сколько длится фотосессия?","answer":"Обычно от одного до двух часов. Предметная съёмка зависит от количества товаров — точное время обсуждаем заранее."},{"question":"Когда я получу готовые фотографии?","answer":"Первые превью присылаю через 2–3 дня, полностью обработанные кадры — в течение 7–10 дней."},{"question":"Как забронировать дату?","answer":"Оставьте заявку на сайте — я перезвоню, мы обсудим детали, и дата будет закреплена за вами."}]')`);

        await db.query(
      "UPDATE site_content SET content_value = ? WHERE content_key = 'benefits_json' AND content_value LIKE '%Съёмка в RAW%'",
      ['[{"title":"Помощь с идеей и образом","text":"Подскажу, как выбрать локацию, одежду и свободно чувствовать себя перед камерой."},{"title":"Естественные и живые кадры","text":"Бережная цветокоррекция без лишних фильтров — вы остаётесь собой на каждом снимке."},{"title":"Гибкий график","text":"Съёмки в будни и выходные, по предварительной договорённости."}]']
    );
    await db.query("UPDATE service_items SET image_url = '' WHERE image_url LIKE 'https://picsum.photos/%'");
    await db.query(
      "UPDATE site_content SET content_value = ? WHERE content_key = 'hero_text' AND content_value LIKE '%RAW%'",
      ['Снимаю портреты, предметы и атмосферные пейзажи. Довожу каждый кадр вручную — без шаблонных фильтров и спешки.']
    );
    const legacyToModernServices = [
      ['Прогулка по городу', 'Индивидуальный портрет', 'Живые портреты в студии или на улице для себя и соцсетей.', 'Спокойная портретная съёмка с естественным светом, помощью в позировании и бережной цветокоррекцией.', ['портрет', 'индивидуальная'], 'от 4 500 ₽', '1,5 часа', '30–40 фото', 1],
      ['Предметная съёмка', 'Съёмка для брендов и товаров', 'Предметная и имиджевая съёмка для каталогов, маркетплейсов и соцсетей.', 'От чистого каталожного кадра до атмосферной композиции — покажем фактуру, форму и характер продукта.', ['товары', 'каталог'], 'от 3 500 ₽', '1–2 часа', '25–40 фото', 5],
      ['Косплей-съёмка', 'Образная и творческая съёмка', 'Стилизованные образы, косплей и художественные идеи под ваш замысел.', 'Работа со светом, цветом, реквизитом и характером персонажа — от идеи до готовой серии.', ['творческая', 'образ'], 'от 5 500 ₽', '2 часа', '30–40 фото', 6],
      ['Макросъёмка', 'Личный бренд и эксперты', 'Кадры в рабочем пространстве, кафе или студии для блога и сайта.', 'Продуманная визуальная история для специалистов, мастеров и предпринимателей: портреты, детали процесса и атмосфера.', ['личный бренд', 'бизнес'], 'от 6 000 ₽', '2 часа', '40–50 фото', 2],
      ['Пейзажная съёмка', 'Love story и пары', 'Тёплая прогулка или студийная съёмка вдвоём без лишней постановки.', 'Съёмка про ваши отношения, свидание или годовщину — естественные эмоции, движение и мягкий свет.', ['love story', 'пара'], 'от 5 500 ₽', '1,5–2 часа', '40–50 фото', 3],
      ['Астрофотография', 'Семейная съёмка', 'Живые кадры с близкими и детьми дома, в парке или студии.', 'Комфортный темп для всей семьи, искренние объятия и кадры, которые хочется пересматривать спустя годы.', ['семья', 'дети'], 'от 6 000 ₽', '1,5–2 часа', '40–60 фото', 4],
    ];
    for (let idx = 0; idx < legacyToModernServices.length; idx++) {
      const [oldTitle, newTitle, subtitle, desc, tags, price, duration, photos, order] = legacyToModernServices[idx];
      const slotId = idx + 1;
      await db.query(
        "UPDATE service_items SET title = ?, subtitle = ?, description = ?, long_description = ?, tags = ?, price_label = ?, duration_label = ?, photos_label = ?, display_order = ?, image_url = '' WHERE title = ? OR (id = ? AND title IN ('Прогулка по городу','Предметная съёмка','Косплей-съёмка','Макросъёмка','Пейзажная съёмка','Астрофотография'))",
        [newTitle, subtitle, desc, desc, JSON.stringify(tags), price, duration, photos, order, oldTitle, slotId]
      );
    }
    await db.query(
      "UPDATE service_items SET price_label = COALESCE(NULLIF(price_label, ''), 'от 4 000 ₽'), duration_label = COALESCE(NULLIF(duration_label, ''), '1–2 часа'), photos_label = COALESCE(NULLIF(photos_label, ''), '30+ фото')"
    );
    console.log('Подключение к MySQL установлено');
  } catch (error) {
    console.error('Инициализация MySQL не выполнена:', error.message);
  }
  app.listen(PORT, () => console.log(`LightFrame API запущен: http://localhost:${PORT}`));
}

startServer();
