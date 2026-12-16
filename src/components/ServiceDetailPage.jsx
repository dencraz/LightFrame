import { useEffect, useState } from 'react';
import { apiRequest } from '../api.js';
import { services as fallbackServices } from '../data/content.js';
import Header from './Header.jsx';
import Footer from './Footer.jsx';
import SafeImage from './SafeImage.jsx';

const FORMAT_PRESETS = {
  product: [
    {
      num: '01 · КАТАЛОГ',
      title: 'Чистый акцент',
      text: 'Предмет на спокойном фоне, акцент на форме и аккуратный свет. Для каталогов и карточек товаров, где важно ясно рассмотреть объект.',
      footer: 'Фон · свет · акцент на деталях',
    },
    {
      num: '02 · ИМИДЖ',
      title: 'История вокруг вещи',
      text: 'Предмет в окружении деталей, которые поддерживают идею и настроение. Для публикаций, презентаций и визуальной истории бренда.',
      footer: 'Композиция · фактуры · атмосфера',
    },
    {
      num: '03 · ДЕТАЛИ',
      title: 'Тактильные детали',
      text: 'Крупные планы поверхности, гравировки и небольших элементов. Когда фактура и особенности предмета важны не меньше его общего вида.',
      footer: 'Крупный план · материалы · блики',
    },
  ],
  portrait: [
    {
      num: '01 · ПОРТРЕТ',
      title: 'Естественный свет',
      text: 'Живые эмоции, спокойный темп и естественный свет на улице или у окна без тяжёлой ретуши.',
      footer: 'Свет · эмоция · естественность',
    },
    {
      num: '02 · ОБРАЗ',
      title: 'Атмосферный кадр',
      text: 'Продуманный свет, цвет и композиция под настроение героя, локации или творческого проекта.',
      footer: 'Цвет · локация · характер',
    },
    {
      num: '03 · ДЕТАЛИ',
      title: 'Крупные планы',
      text: 'Выразительные ракурсы, взгляд, фактура одежды и тонкие акценты в кадре.',
      footer: 'Ракурс · ритм · глубина',
    },
  ],
};

const defaultSteps = [
  {
    num: '01',
    title: 'Задача и референсы',
    text: 'Обсуждаем формат, назначение фотографий и желаемое настроение. Выбираем подходящий вариант и список ракурсов.',
  },
  {
    num: '02',
    title: 'Свет и композиция',
    text: 'Подбираем фон и окружение, выставляем свет. Показываем ключевые ракурсы и уделяем внимание чистоте кадра и деталям.',
  },
  {
    num: '03',
    title: 'Обработка и результат',
    text: 'Довожу каждый кадр вручную и готовлю материал под согласованные задачи: каталог, публикации или презентации.',
  },
];

const defaultFaq = [
  {
    question: 'Что влияет на стоимость?',
    answer: 'Количество ракурсов, сложность подготовки и объём обработки. Обсудим задачу и согласуем стоимость до съёмки.',
  },
  {
    question: 'Как подготовиться к съёмке?',
    answer: 'Подготовьте список пожеланий и примеры кадров, которые нравятся. Я помогу с подбором фона, локации и деталей.',
  },
  {
    question: 'Когда будут готовы фотографии?',
    answer: 'Срок зависит от объёма и сложности обработки. Точные сроки обсуждаем заранее, до начала работы.',
  },
];

function getServiceIdFromUrl() {
  try {
    const parts = window.location.pathname.split('/').filter(Boolean);
    const idx = parts.indexOf('services');
    const raw = idx !== -1 && parts[idx + 1] ? parts[idx + 1] : parts[parts.length - 1] || '';
    const parsed = Number(raw);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
}

function safeArray(val) {
  if (Array.isArray(val)) return val;
  if (typeof val === 'string' && val.trim()) {
    try {
      const parsed = JSON.parse(val);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

export default function ServiceDetailPage({ user, theme, onThemeToggle, onBooking, onLogin, onRegister }) {
  const id = getServiceIdFromUrl();
  const [service, setService] = useState(null);
  const [examples, setExamples] = useState([]);
  const [isFavorite, setIsFavorite] = useState(false);
  const [openFaq, setOpenFaq] = useState(0);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (!id) {
      setNotFound(true);
      setService(null);
      return undefined;
    }
    let cancelled = false;
    const localFallback = fallbackServices.find((s) => Number(s.id) === id) || null;
    setNotFound(false);

    apiRequest(`/services/${id}`, { headers: { Accept: 'application/json' } })
      .then(({ response, data }) => {
        if (cancelled) return;
        if (response.ok && data && typeof data === 'object' && data.title) {
          const parsedTags = safeArray(data.tags);
          const parsedFormats = safeArray(data.formats || data.formats_json);
          const parsedSteps = safeArray(data.steps || data.steps_json);
          const parsedFaq = safeArray(data.faq || data.faq_json);
          setService({
            ...(localFallback || {}),
            ...data,
            id: Number(data.id) || id,
            tags: parsedTags.length ? parsedTags : localFallback?.tags || [],
            formats: parsedFormats.length ? parsedFormats : null,
            steps: parsedSteps.length ? parsedSteps : null,
            faq: parsedFaq.length ? parsedFaq : null,
          });
          setNotFound(false);
        } else if (response.status === 404) {
          setService(null);
          setNotFound(true);
        } else if (localFallback) {
          setService(localFallback);
        } else {
          setNotFound(true);
        }
      })
      .catch(() => {
        if (cancelled) return;
        if (localFallback) setService(localFallback);
        else setNotFound(true);
      });

    apiRequest('/portfolio-items')
      .then(({ response, data }) => {
        if (!cancelled && response.ok && Array.isArray(data)) {
          setExamples(data.slice(0, 2));
        }
      })
      .catch(() => {});

    return () => { cancelled = true; };
  }, [id]);

  useEffect(() => {
    if (!user || !id) { setIsFavorite(false); return; }
    apiRequest('/favorites')
      .then(({ response, data }) => {
        if (response.ok && Array.isArray(data)) {
          setIsFavorite(data.some((f) => f.item_type === 'service' && Number(f.item_id) === id));
        }
      })
      .catch(() => {});
  }, [user?.id, id]);

  const toggleFavorite = async () => {
    if (!user) { onLogin?.(); return; }
    if (!id) return;
    const { response } = await apiRequest(
      isFavorite ? `/favorites/service/${id}` : '/favorites',
      isFavorite
        ? { method: 'DELETE' }
        : { method: 'POST', body: JSON.stringify({ type: 'service', id }) }
    );
    if (response.ok) setIsFavorite((prev) => !prev);
  };

  const currentService = service || fallbackServices.find((s) => Number(s.id) === id) || null;

  if (notFound || !currentService) {
    return (
      <div className="lf-page">
        <Header
          theme={theme}
          onThemeToggle={onThemeToggle}
          user={user}
          onLogin={onLogin}
          onRegister={onRegister}
          isHome={false}
        />
        <main className="lf-section">
          <div className="lf-container" style={{ paddingTop: '48px', paddingBottom: '64px' }}>
            <p className="lf-eyebrow">ОШИБКА 404</p>
            <h1 className="lf-section-title" style={{ marginBottom: '12px' }}>Услуга не найдена</h1>
            <p className="lf-section-note" style={{ marginBottom: '28px', maxWidth: '520px' }}>
              Возможно, ссылка устарела или услуга была удалена. Вернитесь к списку направлений и выберите подходящий формат съёмки.
            </p>
            <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
              <a className="lf-btn lf-btn--primary" href="/#services">Все услуги</a>
              <a className="lf-btn lf-btn--outline" href="/">На главную</a>
            </div>
          </div>
        </main>
        <Footer isHome={false} />
      </div>
    );
  }

  const isProduct = /предмет/i.test(currentService.title || '');
  const formats = Array.isArray(currentService.formats) ? currentService.formats : [];
  const steps = Array.isArray(currentService.steps) ? currentService.steps : [];
  const faqItems = Array.isArray(currentService.faq) ? currentService.faq : [];

  const heroImage = currentService.image_url || '';
  const subtitleText = currentService.subtitle || currentService.description || currentService.text || '';
  const descriptionText = currentService.long_description || currentService.description || currentService.text || '';
  const tagsList = safeArray(currentService.tags);

  return (
    <div className="lf-page">
      <Header
        theme={theme}
        onThemeToggle={onThemeToggle}
        user={user}
        onLogin={onLogin}
        onRegister={onRegister}
        isHome={false}
      />

      <main className="lf-container lf-detail-main">
        <a className="lf-back-link" href="/#services">← Все услуги</a>

        <section className="lf-service-hero">
          <div className="lf-service-hero__info">
            <p className="lf-eyebrow">УСЛУГА · {(currentService.title || '').toUpperCase()}</p>
            <h1 className="lf-detail-title">{currentService.title}</h1>
            {subtitleText && <p className="lf-detail-lead">{subtitleText}</p>}
            {descriptionText && descriptionText !== subtitleText && (
              <p className="lf-detail-desc">{descriptionText}</p>
            )}

            <div className="lf-service-specs">
              <div>
                <span>СТОИМОСТЬ</span>
                <strong>{currentService.price_label || 'от 4 000 ₽'}</strong>
              </div>
              <div>
                <span>ДЛИТЕЛЬНОСТЬ</span>
                <strong>{currentService.duration_label || '1,5–2 часа'}</strong>
              </div>
              <div>
                <span>РЕЗУЛЬТАТ</span>
                <strong>{currentService.photos_label || '30+ готовых фото'}</strong>
              </div>
            </div>

            <div className="lf-service-hero__actions">
              <button
                className="lf-btn lf-btn--primary"
                type="button"
                onClick={() => onBooking?.(currentService.title)}
              >
                Обсудить съёмку →
              </button>
              <button
                className={`lf-btn lf-btn--outline lf-fav-btn${isFavorite ? ' lf-fav-btn--active' : ''}`}
                type="button"
                onClick={toggleFavorite}
              >
                {isFavorite ? '♥ В избранном' : '♡ В избранное'}
              </button>
            </div>

            {!!tagsList.length && (
              <div className="lf-tag-list">
                {tagsList.map((tag) => <span className="lf-tag" key={tag}>{tag}</span>)}
              </div>
            )}
          </div>

          <figure className="lf-service-hero__media">
            <SafeImage src={heroImage} alt={currentService.title} />
          </figure>
        </section>

        {!!formats.length && (
        <section className="lf-detail-section">
          <div className="lf-section-head">
            <div>
              <p className="lf-eyebrow">ФОРМАТЫ СЪЁМКИ</p>
              <h2 className="lf-section-title">
                {isProduct ? 'Один предмет — разные задачи.' : 'Один формат — разные задачи.'}
              </h2>
            </div>
            <p className="lf-section-note">
              Выберите направление, которое ближе к вашей задаче. Визуальный стиль, фон и набор ракурсов обсудим до съёмки.
            </p>
          </div>
          <div className="lf-formats-grid">
            {formats.map((f, idx) => (
              <article className="lf-format-card" key={idx}>
                <p className="lf-eyebrow">{f.num}</p>
                <h3>{f.title}</h3>
                <p>{f.text}</p>
                {f.footer && <span className="lf-format-card__footer">{f.footer}</span>}
              </article>
            ))}
          </div>
        </section>
        )}

        {!!examples.length && (
          <section className="lf-detail-section">
            <div className="lf-section-head">
              <div>
                <h2 className="lf-section-title">
                  {isProduct ? 'Предметы в кадре' : 'Примеры в кадре'}
                </h2>
                <p className="lf-section-note">
                  Свет, фактура и композиция — от чистого акцента до атмосферной серии.
                </p>
              </div>
            </div>
            <div className="lf-examples-grid">
              {examples.map((ex) => (
                <a className="lf-example-card" href={`/portfolio/${ex.id}`} key={ex.id}>
                  <div className="lf-example-card__img">
                    <SafeImage src={ex.image_url} alt={ex.title} />
                  </div>
                  <p className="lf-eyebrow">{ex.category}</p>
                  <h3>{ex.title}</h3>
                </a>
              ))}
            </div>
          </section>
        )}

        {!!steps.length && (
        <section className="lf-detail-section">
          <h2 className="lf-section-title">От идеи до готовых кадров</h2>
          <div className="lf-benefits__grid lf-steps-grid">
            {steps.map((step, idx) => (
              <article className="lf-benefit-item" key={idx}>
                <span className="lf-benefit-item__num">{step.num || `0${idx + 1}`}</span>
                <h3 className="lf-benefit-item__title">{step.title}</h3>
                <p className="lf-benefit-item__text">{step.text}</p>
              </article>
            ))}
          </div>
        </section>
        )}

        <section className="lf-detail-section">
          <div className="lf-section-head">
            <div>
              <p className="lf-eyebrow">КАК ПОДГОТОВИТЬСЯ</p>
              <h2 className="lf-section-title">Никакого стресса перед камерой</h2>
            </div>
            <p className="lf-section-note">
              Большинство гостей приходят на съёмку впервые — я подскажу всё на каждом шаге.
            </p>
          </div>
          <div className="lf-prep-grid">
            <article className="lf-format-card">
              <p className="lf-eyebrow">01 · ОБРАЗ</p>
              <h3>Что надеть</h3>
              <p>Выбирайте удобную одежду спокойных оттенков без крупных логотипов. Если сомневаетесь — просто пришлите фото вещей, подберём вместе.</p>
            </article>
            <article className="lf-format-card">
              <p className="lf-eyebrow">02 · МЕСТО</p>
              <h3>Где снимать</h3>
              <p>Подберём локацию под ваше настроение: уютная студия, красивая городская улица или парк. Я заранее предложу проверенные варианты.</p>
            </article>
            <article className="lf-format-card">
              <p className="lf-eyebrow">03 · ПОЗИРОВАНИЕ</p>
              <h3>Не нужно уметь позировать</h3>
              <p>Я мягко подсказываю, куда встать, куда деть руки и как повернуться, чтобы вы чувствовали себя свободно и нравились себе на каждом фото.</p>
            </article>
          </div>
        </section>

        {!!faqItems.length && (
        <section className="lf-detail-section lf-faq__inner">
          <div className="lf-faq__lead">
            <h2 className="lf-section-title">До съёмки обычно спрашивают</h2>
            <p className="lf-section-note">
              Обсудим детали заранее, чтобы выбрать подходящий объём и формат работы.
            </p>
          </div>
          <div className="lf-faq__list">
            {faqItems.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <article className={`lf-faq-item${isOpen ? ' lf-faq-item--open' : ''}`} key={item.question}>
                  <button className="lf-faq-item__btn" type="button" onClick={() => setOpenFaq(isOpen ? null : idx)}>
                    <span>{item.question}</span>
                    <span className="lf-faq-item__icon">{isOpen ? '−' : '+'}</span>
                  </button>
                  {isOpen && <div className="lf-faq-item__body"><p>{item.answer}</p></div>}
                </article>
              );
            })}
          </div>
        </section>
        )}

        <section className="lf-cta-banner">
          <div>
            <h2>
              {isProduct ? 'Покажем характер вашего продукта.' : 'Покажем характер вашего проекта.'}
            </h2>
            <p>Расскажите о задаче — подберём формат и обсудим детали.</p>
          </div>
          <div className="lf-cta-banner__actions">
            <button
              className="lf-btn lf-btn--primary"
              type="button"
              onClick={() => onBooking?.(currentService.title)}
            >
              Обсудить съёмку →
            </button>
            <a className="lf-btn lf-btn--outline" href="/#services">Смотреть услуги</a>
          </div>
        </section>
      </main>

      <Footer isHome={false} />
    </div>
  );
}
