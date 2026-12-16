-- Практическая работа №4. База данных сайта фотографа LightFrame.
-- Структура БД (только таблицы и связи) — для импорта в дизайнер БД и для MySQL / MariaDB.
-- Тестовые данные — в отдельном файле data.sql.
--
-- Соглашения:
--   * первичный ключ каждой таблицы называется <сущность>_id (user_id, service_id, ...);
--   * внешний ключ называется так же, как первичный ключ, на который он ссылается;
--   * таблицы и поля — на английском, snake_case; русское описание — в COMMENT.
--
-- Практическая работа №10: регистрация и авторизация. Таблицы clients и admins
-- из работы №4 объединены в одну таблицу users с полем role — логиниться
-- может и клиент, и фотограф-администратор, но с разным набором прав.

CREATE TABLE users (
  user_id        INT                     NOT NULL AUTO_INCREMENT COMMENT 'Номер пользователя',
  name           VARCHAR(100)            NOT NULL COMMENT 'Имя пользователя',
  first_name     VARCHAR(80)             NULL COMMENT 'Имя',
  surname        VARCHAR(80)             NULL COMMENT 'Фамилия',
  nickname       VARCHAR(30)             NULL COMMENT 'Уникальный никнейм',
  email          VARCHAR(100)            NOT NULL COMMENT 'Email (логин)',
  password       VARCHAR(255)            NOT NULL COMMENT 'Хеш пароля (bcrypt)',
  role           ENUM('client', 'admin') NOT NULL DEFAULT 'client' COMMENT 'Роль: клиент или фотограф-администратор',
  phone          VARCHAR(20)             NULL     COMMENT 'Телефон в формате +7XXXXXXXXXX',
  avatar_url     VARCHAR(255)            NULL     COMMENT 'Аватар профиля',
  avatar_data    MEDIUMBLOB               NULL     COMMENT 'Изображение профиля в базе данных',
  avatar_mime    VARCHAR(40)             NULL     COMMENT 'Тип изображения профиля',
  is_active      BOOLEAN                 NOT NULL DEFAULT TRUE COMMENT 'Аккаунт не заблокирован',
  last_login_at  DATETIME                NULL     COMMENT 'Дата последнего входа',
  created_at     DATETIME                NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT 'Дата регистрации',
  updated_at     DATETIME                NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT 'Дата изменения',
  PRIMARY KEY (user_id),
  UNIQUE KEY uq_users_email (email),
  UNIQUE KEY uq_users_nickname (nickname)
) COMMENT = 'Пользователи (клиенты и администраторы)';

CREATE TABLE services (
  service_id    INT           NOT NULL AUTO_INCREMENT COMMENT 'Номер услуги',
  slug          VARCHAR(50)   NOT NULL COMMENT 'Латинское имя для адреса (portrait)',
  name          VARCHAR(100)  NOT NULL COMMENT 'Название услуги',
  description   TEXT          NOT NULL COMMENT 'Описание для карточки',
  price_from    DECIMAL(10,2) NOT NULL COMMENT 'Цена от',
  duration_min  INT           NOT NULL COMMENT 'Длительность, мин',
  image_url     VARCHAR(255)  NULL     COMMENT 'Картинка карточки',
  sort_order    INT           NOT NULL DEFAULT 0 COMMENT 'Порядок вывода',
  is_active     BOOLEAN       NOT NULL DEFAULT TRUE COMMENT 'Показывать на сайте',
  created_at    DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT 'Дата создания',
  updated_at    DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT 'Дата изменения',
  PRIMARY KEY (service_id),
  UNIQUE KEY uq_services_slug (slug),
  UNIQUE KEY uq_services_name (name)
) COMMENT = 'Услуги';

CREATE TABLE locations (
  location_id  INT                        NOT NULL AUTO_INCREMENT COMMENT 'Номер локации',
  name         VARCHAR(100)               NOT NULL COMMENT 'Название',
  address      VARCHAR(255)               NOT NULL COMMENT 'Адрес',
  type         ENUM('studio', 'outdoor')  NOT NULL COMMENT 'Студия или выездная съёмка',
  rent_price   DECIMAL(10,2)              NOT NULL DEFAULT 0 COMMENT 'Стоимость аренды',
  is_active    BOOLEAN                    NOT NULL DEFAULT TRUE COMMENT 'Доступна для записи',
  PRIMARY KEY (location_id)
) COMMENT = 'Локации';

CREATE TABLE bookings (
  booking_id   INT            NOT NULL AUTO_INCREMENT COMMENT 'Номер заявки',
  user_id      INT            NOT NULL COMMENT 'Клиент (регистрация обязательна для записи)',
  service_id   INT            NOT NULL COMMENT 'Услуга',
  location_id  INT            NULL     COMMENT 'Локация (пусто, пока не выбрана)',
  shoot_at     DATETIME       NULL     COMMENT 'Дата и время съёмки',
  status       ENUM('new', 'confirmed', 'done', 'cancelled') NOT NULL DEFAULT 'new' COMMENT 'Статус заявки',
  price        DECIMAL(10,2)  NULL     COMMENT 'Итоговая цена съёмки',
  comment      TEXT           NULL     COMMENT 'Пожелания клиента',
  admin_note   TEXT           NULL     COMMENT 'Заметка фотографа',
  created_at   DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT 'Дата создания',
  updated_at   DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT 'Дата изменения',
  PRIMARY KEY (booking_id),
  KEY idx_bookings_status (status),
  KEY idx_bookings_shoot_at (shoot_at),
  CONSTRAINT fk_bookings_user     FOREIGN KEY (user_id)     REFERENCES users (user_id)         ON DELETE RESTRICT,
  CONSTRAINT fk_bookings_service  FOREIGN KEY (service_id)  REFERENCES services (service_id)   ON DELETE RESTRICT,
  CONSTRAINT fk_bookings_location FOREIGN KEY (location_id) REFERENCES locations (location_id) ON DELETE SET NULL
) COMMENT = 'Заявки';

CREATE TABLE reviews (
  review_id     INT       NOT NULL AUTO_INCREMENT COMMENT 'Номер отзыва',
  booking_id    INT       NOT NULL UNIQUE COMMENT 'Заявка (одна заявка — один отзыв)',
  rating        TINYINT   NOT NULL COMMENT 'Оценка от 1 до 5',
  text          TEXT      NOT NULL COMMENT 'Текст отзыва',
  is_published  BOOLEAN   NOT NULL DEFAULT FALSE COMMENT 'Опубликован на сайте',
  created_at    DATETIME  NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT 'Дата создания',
  PRIMARY KEY (review_id),
  CONSTRAINT fk_reviews_booking FOREIGN KEY (booking_id) REFERENCES bookings (booking_id) ON DELETE CASCADE
) COMMENT = 'Отзывы';

CREATE TABLE photos (
  photo_id      INT           NOT NULL AUTO_INCREMENT COMMENT 'Номер фотографии',
  service_id    INT           NOT NULL COMMENT 'Услуга (категория)',
  title         VARCHAR(100)  NOT NULL COMMENT 'Подпись',
  image_url     VARCHAR(255)  NOT NULL COMMENT 'Большое изображение',
  thumb_url     VARCHAR(255)  NOT NULL COMMENT 'Миниатюра',
  shot_date     DATE          NULL     COMMENT 'Дата съёмки',
  sort_order    INT           NOT NULL DEFAULT 0 COMMENT 'Порядок в галерее',
  is_published  BOOLEAN       NOT NULL DEFAULT TRUE COMMENT 'Показывать в галерее',
  created_at    DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT 'Дата добавления',
  PRIMARY KEY (photo_id),
  CONSTRAINT fk_photos_service FOREIGN KEY (service_id) REFERENCES services (service_id) ON DELETE RESTRICT
) COMMENT = 'Фотографии';

CREATE TABLE tags (
  tag_id  INT          NOT NULL AUTO_INCREMENT COMMENT 'Номер тега',
  name    VARCHAR(50)  NOT NULL COMMENT 'Название тега',
  PRIMARY KEY (tag_id),
  UNIQUE KEY uq_tags_name (name)
) COMMENT = 'Теги';

CREATE TABLE photo_tags (
  photo_id  INT NOT NULL COMMENT 'Фотография',
  tag_id    INT NOT NULL COMMENT 'Тег',
  PRIMARY KEY (photo_id, tag_id),
  CONSTRAINT fk_photo_tags_photo FOREIGN KEY (photo_id) REFERENCES photos (photo_id) ON DELETE CASCADE,
  CONSTRAINT fk_photo_tags_tag   FOREIGN KEY (tag_id)   REFERENCES tags (tag_id)     ON DELETE CASCADE
) COMMENT = 'Фото-теги (связь M:M)';

CREATE TABLE faq (
  faq_id        INT           NOT NULL AUTO_INCREMENT COMMENT 'Номер вопроса',
  question      VARCHAR(255)  NOT NULL COMMENT 'Вопрос',
  answer        TEXT          NOT NULL COMMENT 'Ответ',
  sort_order    INT           NOT NULL DEFAULT 0 COMMENT 'Порядок вывода',
  is_published  BOOLEAN       NOT NULL DEFAULT TRUE COMMENT 'Показывать на сайте',
  PRIMARY KEY (faq_id)
) COMMENT = 'Вопросы и ответы';

CREATE TABLE user_photos (
  user_id      INT       NOT NULL COMMENT 'Клиент, которому выданы фото',
  photo_id     INT       NOT NULL COMMENT 'Фотография из портфолио/съёмки',
  received_at  DATETIME  NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT 'Дата выдачи клиенту',
  PRIMARY KEY (user_id, photo_id),
  CONSTRAINT fk_user_photos_user  FOREIGN KEY (user_id)  REFERENCES users (user_id)   ON DELETE CASCADE,
  CONSTRAINT fk_user_photos_photo FOREIGN KEY (photo_id) REFERENCES photos (photo_id) ON DELETE CASCADE
) COMMENT = 'Готовые фото, выданные клиенту после съёмки (связь M:M)';

CREATE TABLE profile_photos (
  photo_id    INT          NOT NULL AUTO_INCREMENT COMMENT 'Номер фото профиля',
  user_id     INT          NOT NULL COMMENT 'Фотограф (админ), которому принадлежит фото',
  image_url   VARCHAR(255) NOT NULL COMMENT 'Путь к файлу на диске (загружен через multer)',
  caption     VARCHAR(150) NULL     COMMENT 'Короткая подпись',
  sort_order  INT          NOT NULL DEFAULT 0 COMMENT 'Порядок вывода в профиле',
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT 'Дата загрузки',
  PRIMARY KEY (photo_id),
  CONSTRAINT fk_profile_photos_user FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE
) COMMENT = 'Личная галерея фотографа в его профиле (не путать с photos и user_photos)';

CREATE TABLE portfolio_items (
  id            INT           NOT NULL AUTO_INCREMENT COMMENT 'Номер дополнительной карточки портфолио',
  title         VARCHAR(120)  NOT NULL COMMENT 'Название фотоработы',
  description   VARCHAR(1000) NOT NULL COMMENT 'Описание фотоработы',
  category      VARCHAR(80)   NOT NULL COMMENT 'Категория фотоработы',
  image_url     VARCHAR(255)  NOT NULL COMMENT 'Путь к загруженному изображению',
  is_active     BOOLEAN       NOT NULL DEFAULT TRUE COMMENT 'Показывать в актуальных работах',
  display_order INT           NOT NULL DEFAULT 0 COMMENT 'Порядок отображения',
  tags          JSON          NOT NULL,
  long_description TEXT       NULL,
  gallery_images JSON         NOT NULL,
  created_at    DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT 'Дата добавления',
  PRIMARY KEY (id),
  KEY idx_portfolio_items_order (display_order)
) COMMENT = 'Дополнительные работы портфолио, добавленные администратором';

CREATE TABLE service_items (
  id            INT           NOT NULL AUTO_INCREMENT,
  title         VARCHAR(120)  NOT NULL,
  description   VARCHAR(1000) NOT NULL,
  image_url     VARCHAR(500)  NOT NULL DEFAULT '',
  tags          JSON          NOT NULL,
  is_active     BOOLEAN       NOT NULL DEFAULT TRUE,
  display_order INT           NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  KEY idx_service_items_order (display_order)
) COMMENT = 'Услуги сайта, редактируемые администратором';

CREATE TABLE site_content (
  content_key   VARCHAR(40) NOT NULL,
  content_value TEXT        NOT NULL,
  PRIMARY KEY (content_key)
) COMMENT = 'Редактируемые тексты и настройки блоков сайта';

CREATE TABLE user_favorites (
  user_id    INT NOT NULL,
  item_type  ENUM('service','portfolio') NOT NULL,
  item_id    INT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, item_type, item_id),
  CONSTRAINT fk_favorites_user FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE
) COMMENT = 'Избранные услуги и работы портфолио пользователей';
