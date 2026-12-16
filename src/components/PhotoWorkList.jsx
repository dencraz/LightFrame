import { useEffect, useState } from 'react';
import SafeImage from './SafeImage.jsx';

export default function PhotoWorkList({ items = [], favorites = new Set(), onToggleFavorite }) {
  const [viewMode, setViewMode] = useState('masonry'); // 'masonry' | 'coverflow' | 'panels'
  const [cfIndex, setCfIndex] = useState(0);
  const [activePanelIdx, setActivePanelIdx] = useState(0);

  useEffect(() => {
    setCfIndex(0);
    setActivePanelIdx(0);
  }, [items.length, viewMode]);

  if (!items.length) {
    return (
      <div className="lf-empty-state">
        <p className="lf-empty">По выбранному фильтру или запросу серии не найдены.</p>
      </div>
    );
  }

  const safeCfIdx = ((cfIndex % items.length) + items.length) % items.length;
  const currentWork = items[safeCfIdx];
  const prevWork = items[(safeCfIdx - 1 + items.length) % items.length];
  const nextWork = items[(safeCfIdx + 1) % items.length];

  const safePanelIdx = ((activePanelIdx % items.length) + items.length) % items.length;

  return (
    <div className="lf-portfolio-view-wrap">
      <div className="lf-portfolio-mode-bar">
        <span className="lf-portfolio-mode-label">Раскладка портфолио</span>
        <div className="lf-view-switch" role="tablist" aria-label="Вид портфолио">
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'masonry'}
            className={viewMode === 'masonry' ? 'active' : ''}
            onClick={() => setViewMode('masonry')}
          >
            Кладка
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'coverflow'}
            className={viewMode === 'coverflow' ? 'active' : ''}
            onClick={() => setViewMode('coverflow')}
          >
            Карусель
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'panels'}
            className={viewMode === 'panels' ? 'active' : ''}
            onClick={() => setViewMode('panels')}
          >
            Панели альбома
          </button>
        </div>
      </div>

      {viewMode === 'masonry' && (
        <div className="lf-masonry-cols">
          {items.map((work) => {
            const galleryCount = Array.isArray(work.gallery) && work.gallery.length ? work.gallery.length : 1;
            const isFav = favorites.has(work.id);
            return (
              <article className="lf-masonry-item" key={work.id}>
                <div className="lf-masonry-item__media">
                  <a href={`/portfolio/${work.id}`}>
                    <SafeImage src={work.image} alt={work.title} />
                  </a>
                  {galleryCount > 1 && <span className="lf-series-badge">{galleryCount} фото</span>}
                  <button
                    className={`lf-heart-btn${isFav ? ' lf-heart-btn--active' : ''}`}
                    type="button"
                    aria-label={isFav ? 'Убрать серию из избранного' : 'Добавить серию в избранное'}
                    aria-pressed={isFav}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      onToggleFavorite?.(work.id);
                    }}
                  >
                    {isFav ? '♥' : '♡'}
                  </button>
                </div>
                <div className="lf-masonry-item__cap">
                  <h3><a href={`/portfolio/${work.id}`}>{work.title}</a></h3>
                  <span>{work.category}</span>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {viewMode === 'coverflow' && (
        <div className="lf-cf-wrap">
          <div className="lf-cf-track">
            {items.length > 1 && (
              <button
                type="button"
                className="lf-cf-slide lf-cf-slide--side"
                onClick={() => setCfIndex((i) => i - 1)}
                title={`Предыдущая: ${prevWork.title}`}
                aria-label={`Предыдущая серия: ${prevWork.title}`}
              >
                <SafeImage src={prevWork.image} alt={prevWork.title} />
              </button>
            )}

            <div className="lf-cf-slide lf-cf-slide--center">
              <a href={`/portfolio/${currentWork.id}`} className="lf-cf-slide__link">
                <SafeImage src={currentWork.image} alt={currentWork.title} />
              </a>
              <span className="lf-series-badge">
                {currentWork.category} · {(currentWork.gallery?.length || 1)} фото
              </span>
              <button
                className={`lf-heart-btn${favorites.has(currentWork.id) ? ' lf-heart-btn--active' : ''}`}
                type="button"
                aria-label={favorites.has(currentWork.id) ? 'Убрать серию из избранного' : 'Добавить серию в избранное'}
                aria-pressed={favorites.has(currentWork.id)}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onToggleFavorite?.(currentWork.id);
                }}
              >
                {favorites.has(currentWork.id) ? '♥' : '♡'}
              </button>
            </div>

            {items.length > 1 && (
              <button
                type="button"
                className="lf-cf-slide lf-cf-slide--side"
                onClick={() => setCfIndex((i) => i + 1)}
                title={`Следующая: ${nextWork.title}`}
                aria-label={`Следующая серия: ${nextWork.title}`}
              >
                <SafeImage src={nextWork.image} alt={nextWork.title} />
              </button>
            )}
          </div>

          <div className="lf-cf-caption">
            <div>
              <p className="lf-eyebrow">{currentWork.category}</p>
              <h3>{currentWork.title}</h3>
              {currentWork.description && <p>{currentWork.description}</p>}
            </div>
            <div className="lf-cf-caption__actions">
              {items.length > 1 && (
                <>
                  <button
                    className="lf-btn lf-btn--outline lf-btn--sm"
                    type="button"
                    aria-label="Предыдущая серия"
                    onClick={() => setCfIndex((i) => i - 1)}
                  >
                    ←
                  </button>
                  <button
                    className="lf-btn lf-btn--outline lf-btn--sm"
                    type="button"
                    aria-label="Следующая серия"
                    onClick={() => setCfIndex((i) => i + 1)}
                  >
                    →
                  </button>
                </>
              )}
              <a className="lf-btn lf-btn--primary lf-btn--sm" href={`/portfolio/${currentWork.id}`}>
                Открыть серию ↗
              </a>
            </div>
          </div>
        </div>
      )}

      {viewMode === 'panels' && (
        <div className="lf-panels-strip" role="region" aria-label="Раскрывающиеся панели альбома">
          {items.map((work, idx) => {
            const isExpanded = idx === safePanelIdx;
            const galleryCount = Array.isArray(work.gallery) && work.gallery.length ? work.gallery.length : 1;
            const isFav = favorites.has(work.id);
            return (
              <article
                key={work.id}
                className={`lf-album-panel${isExpanded ? ' lf-album-panel--expanded' : ''}`}
                onMouseEnter={() => setActivePanelIdx(idx)}
                onClick={() => setActivePanelIdx(idx)}
              >
                <SafeImage src={work.image} alt={work.title} />
                <div className="lf-album-panel__scrim">
                  <div className="lf-album-panel__top">
                    <span className="lf-album-panel__spine-num">0{idx + 1}</span>
                    {isExpanded && (
                      <button
                        className={`lf-heart-btn${isFav ? ' lf-heart-btn--active' : ''}`}
                        type="button"
                        aria-label={isFav ? 'Убрать серию из избранного' : 'Добавить серию в избранное'}
                        aria-pressed={isFav}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          onToggleFavorite?.(work.id);
                        }}
                      >
                        {isFav ? '♥' : '♡'}
                      </button>
                    )}
                  </div>

                  {isExpanded ? (
                    <div className="lf-album-panel__body">
                      <span className="lf-album-panel__cat">{work.category} · {galleryCount} фото</span>
                      <h3>{work.title}</h3>
                      {work.description && <p>{work.description}</p>}
                      <a
                        className="lf-btn lf-btn--primary lf-btn--sm"
                        href={`/portfolio/${work.id}`}
                        onClick={(e) => e.stopPropagation()}
                      >
                        Открыть серию ↗
                      </a>
                    </div>
                  ) : (
                    <div className="lf-album-panel__spine-label">
                      <span>{work.title}</span>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
