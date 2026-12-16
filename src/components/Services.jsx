import { useEffect, useState } from 'react';
import { services as defaults } from '../data/content.js';
import { apiRequest } from '../api.js';
import { navigate } from '../router.js';
import SafeImage from './SafeImage.jsx';

export default function Services({ onBooking, user, onLogin, content = {} }) {
  const [items, setItems] = useState(
    defaults.map((item, index) => ({
      ...item,
      id: item.id || index + 1,
      image_url: item.image_url || '',
      is_active: true,
      tags: item.tags || [],
    }))
  );
  const [favorites, setFavorites] = useState(new Set());
  const [error, setError] = useState('');

  useEffect(() => {
    apiRequest('/services')
      .then(({ response, data }) => {
        if (response.ok && Array.isArray(data) && data.length) setItems(data);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!user) { setFavorites(new Set()); return; }
    apiRequest('/favorites')
      .then(({ response, data }) => {
        if (response.ok) {
          setFavorites(new Set(data.filter((item) => item.item_type === 'service').map((item) => Number(item.item_id))));
        }
      })
      .catch(() => {});
  }, [user?.id]);

  const toggleFavorite = async (event, id) => {
    event.preventDefault();
    event.stopPropagation();
    if (!user) { onLogin?.(); return; }
    const removing = favorites.has(id);
    try {
      const { response, data } = await apiRequest(removing ? `/favorites/service/${id}` : '/favorites', removing
        ? { method: 'DELETE' }
        : { method: 'POST', body: JSON.stringify({ type: 'service', id }) });
      if (!response.ok) { setError(data.message || 'Не удалось изменить избранное.'); return; }
      setError('');
      setFavorites((old) => {
        const next = new Set(old);
        removing ? next.delete(id) : next.add(id);
        return next;
      });
    } catch {
      setError('Не удалось изменить избранное. Проверьте подключение к API.');
    }
  };

  const activeItems = items.filter((item) => item.is_active !== false);

  return (
    <section className="lf-section lf-services" id="services">
      <div className="lf-container">
        <div className="lf-section-head">
          <div>
            <p className="lf-eyebrow">{content.services_eyebrow || 'НАПРАВЛЕНИЯ СЪЁМКИ'}</p>
            <h2 className="lf-section-title">{content.services_title || 'Для каждой истории — свой взгляд'}</h2>
          </div>
          <p className="lf-section-note">
            Прозрачная стоимость, длительность и ориентировочное количество готовых кадров в серии.
          </p>
        </div>

        {error && <p className="lf-alert lf-alert--error" role="status">{error}</p>}

        <div className="lf-services-mosaic">
          {activeItems.map((service, index) => {
            const isFav = favorites.has(service.id);
            const detailHref = `/services/${service.id}`;
            return (
              <article
                className={`lf-service-card lf-service-card--clickable lf-service-card--slot-${(index % 6) + 1}`}
                key={service.id}
                onClick={(e) => {
                  if (e.target.closest('button, a')) return;
                  navigate(detailHref);
                }}
              >
                {service.image_url ? (
                  <SafeImage className="lf-service-card__bg" src={service.image_url} alt={service.title} />
                ) : (
                  <div className="lf-service-card__empty-bg" aria-hidden="true" />
                )}

                <button
                  className={`lf-heart-btn${isFav ? ' lf-heart-btn--active' : ''}`}
                  type="button"
                  aria-label={isFav ? 'Убрать услугу из избранного' : 'Добавить услугу в избранное'}
                  aria-pressed={isFav}
                  onClick={(e) => toggleFavorite(e, service.id)}
                >
                  {isFav ? '♥' : '♡'}
                </button>

                <div className="lf-service-card__scrim">
                  <div className="lf-service-card__top-bar">
                    {service.price_label && <strong className="lf-service-card__price">{service.price_label}</strong>}
                  </div>

                  <div className="lf-service-card__bottom">
                    <h3 className="lf-service-card__title">{service.title}</h3>

                    {(service.duration_label || service.photos_label) && (
                      <div className="lf-service-card__meta">
                        {service.duration_label && <span>{service.duration_label}</span>}
                        {service.duration_label && service.photos_label && <span>·</span>}
                        {service.photos_label && <span>{service.photos_label}</span>}
                      </div>
                    )}

                    <div className="lf-service-card__footer">
                      <a
                        className="lf-service-card__link"
                        href={detailHref}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          navigate(detailHref);
                        }}
                      >
                        Подробнее <span>→</span>
                      </a>
                      <button
                        className="lf-service-card__book"
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          onBooking?.(service.title);
                        }}
                      >
                        Записаться
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
