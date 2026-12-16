-- ДЕМО-ДАННЫЕ: адреса, имена и контакты в этом файле вымышленные.
-- Пароли демо-аккаунтов (client123 / admin123) предназначены только для локального запуска.

-- Практическая работа №4 (обновлено в работе №10). Тестовые данные для БД сайта LightFrame.
-- Выполнять ПОСЛЕ schema.sql. Синтаксис MySQL / MariaDB.
-- Номера (user_id, service_id, ...) не указываются — их присваивает AUTO_INCREMENT,
-- поэтому ссылки ниже рассчитаны на пустую базу, где нумерация начинается с 1.

INSERT INTO services (slug, name, description, price_from, duration_min, image_url, sort_order) VALUES
  ('portrait',  'Портретная съёмка', 'Естественный свет и живые эмоции в кадре.',            5000, 90,  'https://picsum.photos/seed/portrait1/500/380',  1),
  ('product',   'Предметная съёмка', 'Товары и мелкие детали для каталогов и соцсетей.',     3000, 120, 'https://picsum.photos/seed/product1/500/380',   2),
  ('cosplay',   'Косплей-съёмка',    'Образы из любимых вселенных, продуманные до мелочей.', 6000, 120, 'https://picsum.photos/seed/cosplay1/500/380',   3),
  ('macro',     'Макросъёмка',       'Крупный план того, что обычно ускользает от взгляда.', 4000, 60,  'https://picsum.photos/seed/macro1/500/380',     4),
  ('landscape', 'Пейзажная съёмка',  'Природа и городские виды в разное время суток.',       4500, 180, 'https://picsum.photos/seed/landscape1/500/380', 5),
  ('astro',     'Астрофотография',   'Звёздное небо и долгие выдержки вдали от города.',     7000, 240, 'https://picsum.photos/seed/astro1/500/380',     6);

INSERT INTO locations (name, address, type, rent_price) VALUES
  ('Студия «Демо»',   'г. Москва, ул. Примерная, 1',        'studio',  1500),
  ('Лофт «Демо»',     'г. Москва, ул. Примерная, 2',        'studio',  2500),
  ('Парк «Демо»',     'г. Москва, ул. Примерная, 3',        'outdoor', 0),
  ('Поле за городом', 'Московская область, 5 км от города', 'outdoor', 0);

-- Пароли уже захешированы bcrypt (10 раундов): у клиентов — "client123", у админа — "admin123".
INSERT INTO users (name, email, password, role, phone) VALUES
  ('Ирина К.',  'irina@example.com',  '$2b$10$4KLgQRnsPGJ3wFereMIKAe8GMOkumuTMWCTfLVYBqZkJqWNAW7kxK', 'client', '+79001112233'),
  ('Максим Р.', 'maksim@example.com', '$2b$10$4KLgQRnsPGJ3wFereMIKAe8GMOkumuTMWCTfLVYBqZkJqWNAW7kxK', 'client', '+79004445566'),
  ('Алина В.',  'alina@example.com',  '$2b$10$4KLgQRnsPGJ3wFereMIKAe8GMOkumuTMWCTfLVYBqZkJqWNAW7kxK', 'client', '+79007778899'),
  ('Фотограф',  'admin@lightframe.local', '$2b$10$Bq7du0KEIA4TOYRco0hyb.oAgugI28uPe7QzkxuB8bP7WQERH/Aue', 'admin', NULL);

INSERT INTO bookings (user_id, service_id, location_id, shoot_at, status, price, comment, admin_note) VALUES
  (1, 1, 1,    '2026-05-14 11:00:00', 'done',      6500, 'Хочу фото у окна',        NULL),
  (2, 2, 2,    '2026-06-02 10:00:00', 'done',      9000, '20 товаров для магазина', 'Взять белый фон'),
  (3, 3, 3,    '2026-07-20 18:30:00', 'done',      6000, NULL,                      NULL),
  (1, 6, 4,    '2026-10-10 22:00:00', 'confirmed', 7000, 'Если будет ясно',         'Проверить прогноз за день'),
  (2, 4, NULL, NULL,                  'new',       NULL, 'Позвоните после 18:00',   NULL);

INSERT INTO reviews (booking_id, rating, text, is_published) VALUES
  (1, 5, 'Атмосфера на съёмке была очень комфортной, а фотографии превзошли ожидания.', TRUE),
  (2, 5, 'Заказывал предметную съёмку для интернет-магазина — сроки и качество на высоте.', TRUE),
  (3, 5, 'Косплей-съёмка получилась именно такой, какой я её представляла.', TRUE);

INSERT INTO photos (service_id, title, image_url, thumb_url, shot_date, sort_order) VALUES
  (1, 'Кадр 1 из 6', 'https://picsum.photos/seed/gal1/1200/800', 'https://picsum.photos/seed/gal1/300/200', '2026-05-14', 1),
  (5, 'Кадр 2 из 6', 'https://picsum.photos/seed/gal2/1200/800', 'https://picsum.photos/seed/gal2/300/200', '2026-04-03', 2),
  (2, 'Кадр 3 из 6', 'https://picsum.photos/seed/gal3/1200/800', 'https://picsum.photos/seed/gal3/300/200', '2026-06-02', 3),
  (5, 'Кадр 4 из 6', 'https://picsum.photos/seed/gal4/1200/800', 'https://picsum.photos/seed/gal4/300/200', '2026-03-21', 4),
  (4, 'Кадр 5 из 6', 'https://picsum.photos/seed/gal5/1200/800', 'https://picsum.photos/seed/gal5/300/200', '2026-05-30', 5),
  (6, 'Кадр 6 из 6', 'https://picsum.photos/seed/gal6/1200/800', 'https://picsum.photos/seed/gal6/300/200', '2026-08-12', 6);

INSERT INTO tags (name) VALUES ('природа'), ('город'), ('ночь'), ('студия'), ('люди');

INSERT INTO photo_tags (photo_id, tag_id) VALUES
  (1, 4), (1, 5),
  (2, 1),
  (3, 4),
  (4, 2), (4, 3),
  (5, 1),
  (6, 1), (6, 3);

INSERT INTO faq (question, answer, sort_order) VALUES
  ('Сколько длится фотосессия?', 'Обычно от одного до двух часов. Предметная съёмка зависит от количества товаров — точное время обсуждаем заранее.', 1),
  ('Когда я получу готовые фотографии?', 'Первые превью присылаю через 2–3 дня, полностью обработанные кадры — в течение 7–10 дней.', 2),
  ('Нужно ли арендовать студию?', 'Нет, я помогу подобрать студию или локацию под ваш образ. Аренда оплачивается отдельно.', 3),
  ('Можно ли получить исходники в RAW?', 'Исходники не передаю: итоговый результат — это обработанные кадры в едином стиле.', 4),
  ('Как забронировать дату?', 'Оставьте заявку на сайте — я перезвоню, мы обсудим детали, и дата будет закреплена за вами.', 5);

-- Готовые фото, уже выданные клиентам после съёмки.
INSERT INTO user_photos (user_id, photo_id) VALUES
  (1, 1),
  (2, 3),
  (3, 6);

-- Личная галерея фотографа (user_id=4 — admin) в его профиле.
INSERT INTO profile_photos (user_id, image_url, caption, sort_order) VALUES
  (4, '/uploads/profile/photographer-1.jpg', 'На съёмке в студии «Свет»', 1),
  (4, '/uploads/profile/photographer-2.jpg', 'Выездная съёмка, парк «Демо»', 2);


-- ===== Примеры запросов будущего API =====

-- GET /api/reviews — блок «Отзывы клиентов»: текст + имя автора (через заявку к клиенту)
-- SELECT r.review_id, r.rating, r.text, u.name AS author
-- FROM reviews r
-- JOIN bookings b ON b.booking_id = r.booking_id
-- JOIN users    u ON u.user_id    = b.user_id
-- WHERE r.is_published = TRUE
-- ORDER BY r.created_at DESC;

-- GET /api/photos — галерея «Портфолио» с тегами каждого фото
-- SELECT p.photo_id, p.title, p.image_url, p.thumb_url, GROUP_CONCAT(t.name SEPARATOR ', ') AS tags
-- FROM photos p
-- LEFT JOIN photo_tags pt ON pt.photo_id = p.photo_id
-- LEFT JOIN tags t        ON t.tag_id    = pt.tag_id
-- WHERE p.is_published = TRUE
-- GROUP BY p.photo_id
-- ORDER BY p.sort_order;

-- POST /api/bookings — отправка формы: запись может оставить только авторизованный пользователь
-- INSERT INTO bookings (user_id, service_id, comment)
--   VALUES (3, (SELECT service_id FROM services WHERE slug = 'macro'), 'Хочу снять цветы');

-- GET /my/bookings — «Мои записи» в личном кабинете клиента
-- SELECT b.booking_id, s.name AS service, b.shoot_at, b.status, b.price
-- FROM bookings b
-- JOIN services s ON s.service_id = b.service_id
-- WHERE b.user_id = ?
-- ORDER BY b.created_at DESC;

-- GET /my/photos — «Мои фото» в личном кабинете клиента
-- SELECT p.photo_id, p.title, p.image_url, up.received_at
-- FROM user_photos up
-- JOIN photos p ON p.photo_id = up.photo_id
-- WHERE up.user_id = ?
-- ORDER BY up.received_at DESC;

-- GET /api/admin/bookings?status=new — новые заявки для фотографа
-- SELECT b.booking_id, u.name, u.phone, s.name AS service, b.comment, b.created_at
-- FROM bookings b
-- JOIN users    u ON u.user_id    = b.user_id
-- JOIN services s ON s.service_id = b.service_id
-- WHERE b.status = 'new'
-- ORDER BY b.created_at;
