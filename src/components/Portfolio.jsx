import { useEffect, useState } from 'react';
import { apiRequest } from '../api.js';
import { photoWorks } from '../data.js';
import ItemStats from './ItemStats.jsx';
import PhotoWorkList from './PhotoWorkList.jsx';

const fallbackWorks = photoWorks.filter((work) => work.isActive !== false).map((work) => ({
  ...work,
  longDescription: work.description,
  tags: [],
  gallery: [work.image],
}));

export default function Portfolio({ user, onLogin, content = {} }) {
  const [sortOrder, setSortOrder] = useState('default');
  const [selectedCategory, setSelectedCategory] = useState('Все');
  const [search, setSearch] = useState('');
  const [favorites, setFavorites] = useState(() => new Set());
  const [uploadedWorks, setUploadedWorks] = useState(fallbackWorks);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    let cancelled = false;
    apiRequest('/portfolio-items')
      .then(({ response, data }) => {
        if (cancelled) return;
        if (!response.ok) { setLoadError(data.message || 'Не удалось загрузить фотографии.'); return; }
        setLoadError('');
        setUploadedWorks(
          data
            .filter((item) => item.is_active !== false)
            .map((item) => ({
              id: Number(item.id),
              title: item.title,
              description: item.description,
              longDescription: item.long_description || item.description,
              category: item.category,
              image: item.image_url,
              isActive: Boolean(item.is_active),
              order: Number(item.display_order) || 0,
              createdAt: item.created_at || '',
              tags: Array.isArray(item.tags) ? item.tags : JSON.parse(item.tags || '[]'),
              gallery: Array.isArray(item.gallery_images) ? item.gallery_images : JSON.parse(item.gallery_images || '[]'),
            }))
        );
      })
      .catch(() => { if (!cancelled) setLoadError(''); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!user) { setFavorites(new Set()); return; }
    apiRequest('/favorites')
      .then(({ response, data }) => {
        if (response.ok) {
          setFavorites(new Set(data.filter((item) => item.item_type === 'portfolio').map((item) => Number(item.item_id))));
        }
      })
      .catch(() => {});
  }, [user?.id]);

  const allItems = uploadedWorks;
  const categories = ['Все', ...new Set(allItems.map((item) => item.category))];

  const compareItems = (a, b) => {
    if (sortOrder === 'newest') return b.id - a.id;
    if (sortOrder === 'oldest') return a.id - b.id;
    if (sortOrder === 'title') return String(a.title || '').localeCompare(String(b.title || ''), 'ru');
    return a.order - b.order || a.id - b.id;
  };

  const normalizedSearch = search.trim().toLocaleLowerCase('ru');
  const displayedItems = [...allItems]
    .filter((item) => selectedCategory === 'Все' || item.category === selectedCategory)
    .filter((item) => `${item.title} ${(item.tags || []).join(' ')}`.toLocaleLowerCase('ru').includes(normalizedSearch))
    .sort(compareItems);

  const toggleFavorite = (id) => {
    if (!user) { onLogin?.(); return; }
    const wasFavorite = favorites.has(id);
    apiRequest(wasFavorite ? `/favorites/portfolio/${id}` : '/favorites', wasFavorite
      ? { method: 'DELETE' }
      : { method: 'POST', body: JSON.stringify({ type: 'portfolio', id }) })
      .then(({ response, data }) => {
        if (!response.ok) { setLoadError(data.message || 'Не удалось изменить избранное.'); return; }
        setLoadError('');
        setFavorites((previous) => {
          const next = new Set(previous);
          wasFavorite ? next.delete(id) : next.add(id);
          return next;
        });
      })
      .catch(() => setLoadError('Не удалось изменить избранное. Проверьте подключение к API.'));
  };

  return (
    <section className="lf-section lf-portfolio" id="portfolio">
      <div className="lf-container">
        <div className="lf-section-head">
          <div>
            <p className="lf-eyebrow">{content.portfolio_eyebrow || 'ПОРТФОЛИО'}</p>
            <h2 className="lf-section-title">{content.portfolio_title || 'Истории, сохранённые в кадре'}</h2>
          </div>
          <div className="lf-portfolio-head-right">
            <p className="lf-section-note">Портреты, пейзажи и другие серии, собранные с вниманием к свету.</p>
            <ItemStats items={allItems} visibleCount={displayedItems.length} favoriteCount={favorites.size} />
          </div>
        </div>

        <div className="lf-portfolio-bar">
          <div className="lf-pills" role="tablist" aria-label="Категории портфолио">
            {categories.map((category) => (
              <button
                className={`lf-pill${selectedCategory === category ? ' lf-pill--active' : ''}`}
                type="button"
                key={category}
                aria-pressed={selectedCategory === category}
                onClick={() => setSelectedCategory(category)}
              >
                {category}
              </button>
            ))}
          </div>

          <div className="lf-portfolio-tools">
            <input
              className="lf-input lf-input--compact"
              id="portfolio-search"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Поиск по названию или тегу"
            />
            <select
              className="lf-select"
              aria-label="Сортировка кадров"
              value={sortOrder}
              onChange={(event) => setSortOrder(event.target.value)}
            >
              <option value="default">По умолчанию</option>
              <option value="newest">Сначала новые</option>
              <option value="oldest">Сначала старые</option>
              <option value="title">По названию (А–Я)</option>
            </select>
          </div>
        </div>

        {loadError && <p className="lf-alert lf-alert--error" role="status">{loadError}</p>}
        <PhotoWorkList items={displayedItems} favorites={favorites} onToggleFavorite={toggleFavorite} />
      </div>
    </section>
  );
}
