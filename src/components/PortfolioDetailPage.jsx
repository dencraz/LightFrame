import { useEffect, useState } from 'react';
import { apiRequest } from '../api.js';
import Header from './Header.jsx';
import Footer from './Footer.jsx';
import PhotoLightbox from './PhotoLightbox.jsx';
import SafeImage from './SafeImage.jsx';
import { formatDateShort } from '../utils/formatDate.js';

export default function PortfolioDetailPage({ user, theme, onThemeToggle, onBooking, onLogin, onRegister }) {
  const id = Number(window.location.pathname.split('/').filter(Boolean).at(-1));
  const [work, setWork] = useState(null);
  const [otherWorks, setOtherWorks] = useState([]);
  const [isFavorite, setIsFavorite] = useState(false);
  const [message, setMessage] = useState('Загружаем фотосерию…');
  const [selectedImage, setSelectedImage] = useState('');
  const [lightboxIndex, setLightboxIndex] = useState(-1);

  useEffect(() => {
    let cancelled = false;
    apiRequest(`/portfolio-items/${id}`)
      .then(({ response, data }) => {
        if (cancelled) return;
        if (!response.ok) { setMessage(data.message || 'Не удалось загрузить фотосерию.'); return; }
        let tags = [];
        let gallery = [];
        try { tags = Array.isArray(data.tags) ? data.tags : JSON.parse(data.tags || '[]'); } catch { tags = []; }
        try { gallery = Array.isArray(data.gallery_images) ? data.gallery_images : JSON.parse(data.gallery_images || '[]'); } catch { gallery = []; }
        const images = gallery.length ? gallery : [data.image_url];
        setWork({ ...data, tags, gallery: images });
        setSelectedImage(data.image_url || images[0] || '');
        setMessage('');
      })
      .catch(() => { if (!cancelled) setMessage('Сервер недоступен. Проверьте API и MySQL.'); });

    apiRequest('/portfolio-items')
      .then(({ response, data }) => {
        if (!cancelled && response.ok && Array.isArray(data)) {
          setOtherWorks(data.filter((item) => Number(item.id) !== id).slice(0, 3));
        }
      })
      .catch(() => {});

    return () => { cancelled = true; };
  }, [id]);

  useEffect(() => {
    if (!user) { setIsFavorite(false); return; }
    apiRequest('/favorites')
      .then(({ response, data }) => {
        if (response.ok) {
          setIsFavorite(data.some((f) => f.item_type === 'portfolio' && Number(f.item_id) === id));
        }
      })
      .catch(() => {});
  }, [user?.id, id]);

  const toggleFavorite = async () => {
    if (!user) { onLogin?.(); return; }
    const { response } = await apiRequest(
      isFavorite ? `/favorites/portfolio/${id}` : '/favorites',
      isFavorite
        ? { method: 'DELETE' }
        : { method: 'POST', body: JSON.stringify({ type: 'portfolio', id }) }
    );
    if (response.ok) setIsFavorite((prev) => !prev);
  };

  const activeIndex = work ? Math.max(1, work.gallery.indexOf(selectedImage) + 1) : 1;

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

      {!work ? (
        <main className="lf-container lf-detail-main">
          <p className="lf-empty">{message}</p>
        </main>
      ) : (
        <main className="lf-container lf-detail-main">
          <a className="lf-back-link" href="/#portfolio">← Назад в портфолио</a>

          <section className="lf-work-hero">
            <div className="lf-work-hero__media">
              <figure
                className="lf-work-hero__figure lf-work-hero__figure--zoomable"
                onClick={() => setLightboxIndex(Math.max(0, work.gallery.indexOf(selectedImage)))}
                title="Нажмите, чтобы открыть на весь экран"
              >
                <SafeImage src={selectedImage || work.image_url} alt={work.title} fallbackText="Кадр не найден или был удалён" />
                <img
                  className="lf-work-watermark"
                  src={theme === 'light' ? '/brand/watermark-lf-black.svg' : '/brand/watermark-lf-white.svg'}
                  alt=""
                  aria-hidden="true"
                  decoding="async"
                />
                <span className="lf-zoom-hint">⤢ На весь экран</span>
              </figure>
              <p className="lf-work-hero__caption">
                {String(activeIndex).padStart(2, '0')} / {String(work.gallery.length).padStart(2, '0')} · {work.title}
              </p>
              {work.gallery.length > 1 && (
                <div className="lf-work-thumbs">
                  {work.gallery.map((img, idx) => (
                    <button
                      key={`${img}-${idx}`}
                      type="button"
                      className={`lf-work-thumb${selectedImage === img ? ' lf-work-thumb--active' : ''}`}
                      onClick={() => setSelectedImage(img)}
                    >
                      <SafeImage src={img} alt={`${work.title} — кадр ${idx + 1}`} compact />
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="lf-work-hero__info">
              <p className="lf-eyebrow">
                {work.category}{work.tags[0] ? ` / ${work.tags[0].toUpperCase()}` : ''}
              </p>
              <h1 className="lf-detail-title">{work.title}</h1>
              <p className="lf-detail-lead">{work.description}</p>

              {!!work.tags.length && (
                <div className="lf-tag-list">
                  {work.tags.map((tag) => <span className="lf-tag" key={tag}>#{tag}</span>)}
                </div>
              )}

              <div className="lf-work-meta-grid">
                <div>
                  <span>В СЕРИИ</span>
                  <strong>{work.gallery.length} {framesLabel(work.gallery.length)}</strong>
                </div>
                <div>
                  <span>ДОБАВЛЕНО</span>
                  <strong>{formatDateShort(work.created_at)}</strong>
                </div>
              </div>

              <button
                className={`lf-btn lf-btn--outline lf-fav-btn${isFavorite ? ' lf-fav-btn--active' : ''}`}
                type="button"
                onClick={toggleFavorite}
              >
                {isFavorite ? '♥ В избранном' : '♡ В избранное'}
              </button>
            </div>
          </section>

          <section className="lf-work-story">
            <div>
              <p className="lf-eyebrow">О РАБОТЕ</p>
              <h2 className="lf-story-title">Когда свет и композиция складываются в историю</h2>
            </div>
            <div className="lf-work-story__text">
              {storyFor(work).split('\n\n').map((paragraph, i) => (
                <p key={i}>{paragraph}</p>
              ))}
            </div>
          </section>

          {!!otherWorks.length && (
            <section className="lf-other-works">
              <div className="lf-section-head">
                <h2 className="lf-section-title">Другие истории</h2>
                <a className="lf-btn lf-btn--outline lf-btn--sm" href="/#portfolio">Всё портфолио ↗</a>
              </div>
              <div className="lf-other-works__grid">
                {otherWorks.map((item) => (
                  <article className="lf-mini-work" key={item.id}>
                    <a className="lf-mini-work__img" href={`/portfolio/${item.id}`}>
                      <SafeImage src={item.image_url} alt={item.title} fallbackText="Обложка недоступна" />
                    </a>
                    <p className="lf-eyebrow">{item.category}</p>
                    <h3><a href={`/portfolio/${item.id}`}>{item.title}</a></h3>
                    <a className="lf-link-arrow" href={`/portfolio/${item.id}`}>Смотреть работу <span>↗</span></a>
                  </article>
                ))}
              </div>
            </section>
          )}

          <section className="lf-cta-banner">
            <div>
              <h2>У каждой истории может быть продолжение.</h2>
              <p>Обсудим вашу идею и найдём для неё подходящий формат съёмки.</p>
            </div>
            <div className="lf-cta-banner__actions">
              <button className="lf-btn lf-btn--primary" type="button" onClick={() => onBooking?.(work.category)}>
                Обсудить съёмку →
              </button>
              <a className="lf-btn lf-btn--outline" href="/#services">Смотреть услуги</a>
            </div>
          </section>
        </main>
      )}

      <Footer isHome={false} />
      <PhotoLightbox
        items={(work?.gallery || []).map((url, idx) => ({ image_url: url, title: `${work?.title || ''} · кадр ${idx + 1}` }))}
        index={lightboxIndex}
        onClose={() => setLightboxIndex(-1)}
        onChangeIndex={setLightboxIndex}
      />
    </div>
  );
}

function storyFor(work) {
  const long = (work.long_description || '').trim();
  if (long && long !== work.description.trim()) return long;
  return `Серия «${work.title}» относится к категории «${work.category}» и включает ${work.gallery.length} ${framesLabel(work.gallery.length)}. Работа добавлена в портфолио ${formatDateShort(work.created_at)}.\n\nВ кадре важны естественный свет, глубина оттенков и спокойная композиция без лишней обработки.`;
}

function framesLabel(count) {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return 'кадр';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'кадра';
  return 'кадров';
}

function formatDate(value) {
  return value ? new Date(value).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }) : '—';
}
