import { useEffect, useState } from 'react';
import { apiRequest } from '../api.js';
import useModalBehavior from '../useModalBehavior.js';

const categories = ['Портрет', 'Пейзаж', 'Архитектура', 'Косплей', 'Макро', 'Предметная съёмка'];

export default function AdminPortfolioManager() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [preview, setPreview] = useState('');
  const [selectedFilesCount, setSelectedFilesCount] = useState(0);
  const [editing, setEditing] = useState(null);
  const [editPreview, setEditPreview] = useState('');

  const loadItems = async () => {
    setLoading(true);
    setError('');
    try {
      const { response, data } = await apiRequest('/portfolio-items');
      if (!response.ok) setError(data.message || 'Не удалось загрузить фотографии');
      else setItems(data);
    } catch {
      setError('API недоступен. Запустите MySQL и npm run start:dev.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadItems(); }, []);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  useEffect(() => () => { if (editPreview.startsWith('blob:')) URL.revokeObjectURL(editPreview); }, [editPreview]);

  const onFileChange = (event) => {
    const files = [...(event.target.files || [])];
    if (files.length > 12) {
      event.target.value = '';
      setError('Для одной фотосерии можно выбрать не больше 12 фотографий.');
      setPreview('');
      setSelectedFilesCount(0);
      return;
    }
    setError('');
    setSelectedFilesCount(files.length);
    const file = files[0];
    setPreview((current) => {
      if (current) URL.revokeObjectURL(current);
      return file ? URL.createObjectURL(file) : '';
    });
  };

  const onEditFilesChange = (event) => {
    const files = [...(event.target.files || [])];
    if (files.length > 12) {
      event.target.value = '';
      setError('Для одной фотосерии можно выбрать не больше 12 фотографий.');
      return;
    }
    setError('');
    const file = files[0];
    setEditPreview((current) => {
      if (current.startsWith('blob:')) URL.revokeObjectURL(current);
      return file ? URL.createObjectURL(file) : editing?.image_url || '';
    });
  };

  const addItem = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    const formElement = event.currentTarget;
    const formData = new FormData(formElement);
    formData.set('is_active', formData.get('is_active') === 'on' ? 'true' : 'false');
    try {
      const { response, data } = await apiRequest('/portfolio-items', { method: 'POST', body: formData });
      if (!response.ok) { setError(data.message || 'Не удалось добавить фотографию'); return; }
      setItems((current) => [...current, data].sort((a, b) => a.display_order - b.display_order || a.id - b.id));
      formElement.reset();
      setPreview('');
      setSelectedFilesCount(0);
      setNotice('Фотосерия добавлена в портфолио.');
    } catch {
      setError('API недоступен. Запустите MySQL и npm run start:dev.');
    } finally {
      setSaving(false);
    }
  };

  const editPhoto = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    const form = new FormData(event.currentTarget);
    form.set('is_active', form.get('is_active') === 'on' ? 'true' : 'false');
    try {
      const { response, data } = await apiRequest(`/portfolio-items/${editing.id}`, { method: 'PUT', body: form });
      if (!response.ok) { setError(data.message || 'Не удалось изменить карточку'); return; }
      setItems((rows) => rows.map((row) => (row.id === editing.id ? data : row)));
      setEditing(null);
      setEditPreview('');
      setNotice('Карточка обновлена.');
    } catch {
      setError('API недоступен.');
    } finally {
      setSaving(false);
    }
  };

  const removeItem = async (item) => {
    if (!window.confirm(`Удалить фотосерию «${item.title}»?`)) return;
    setError('');
    setNotice('');
    try {
      const { response, data } = await apiRequest(`/portfolio-items/${item.id}`, { method: 'DELETE' });
      if (!response.ok) { setError(data.message || 'Не удалось удалить фотографию'); return; }
      setItems((current) => current.filter((photo) => photo.id !== item.id));
      setNotice('Фотосерия удалена.');
    } catch {
      setError('API недоступен.');
    }
  };

  const beginEdit = (item) => { setEditing(item); setEditPreview(item.image_url); };
  useModalBehavior(Boolean(editing), () => { setEditing(null); setEditPreview(''); });

  return (
    <section className="lf-admin-split">
      <div className="lf-admin-split__list">
        <div className="lf-admin-subhead">
          <div>
            <h2>Фотосерии</h2>
            <p className="lf-muted">{loading ? 'Загрузка…' : `Всего: ${items.length}`}</p>
          </div>
          <button className="lf-btn lf-btn--outline lf-btn--sm" type="button" onClick={loadItems}>Обновить</button>
        </div>

        {error && <p className="lf-alert lf-alert--error" role="alert">{error}</p>}
        {notice && <p className="lf-alert lf-alert--success" role="status">{notice}</p>}

        {loading ? (
          <p className="lf-empty">Загрузка фотографий…</p>
        ) : items.length === 0 ? (
          <p className="lf-empty">Пока нет добавленных фотосерий.</p>
        ) : (
          <div className="lf-admin-items">
            {items.map((item) => {
              let gallery = [];
              let tags = [];
              try { gallery = Array.isArray(item.gallery_images) ? item.gallery_images : JSON.parse(item.gallery_images || '[]'); } catch {}
              try { tags = Array.isArray(item.tags) ? item.tags : JSON.parse(item.tags || '[]'); } catch {}
              return (
                <article className="lf-admin-item" key={item.id}>
                  <img className="lf-admin-item__thumb" src={item.image_url} alt={item.title} loading="lazy" />
                  <div className="lf-admin-item__info">
                    <h3>{item.title}</h3>
                    <p className="lf-admin-item__meta">{item.category} · {gallery.length || 1} фото</p>
                    {!!tags.length && <p className="lf-admin-item__tags">{tags.join(' · ')}</p>}
                  </div>
                  <div className="lf-admin-item__actions">
                    <button className="lf-inline-link" type="button" onClick={() => beginEdit(item)}>Изменить</button>
                    <button className="lf-inline-link lf-inline-link--danger" type="button" onClick={() => removeItem(item)}>Удалить</button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      <aside className="lf-card lf-admin-split__form">
        <h2 className="lf-card__title">Новая фотосерия</h2>
        <form className="lf-form lf-form--spaced" onSubmit={addItem}>
          <label className="lf-dropzone">
            <input type="file" name="images" accept="image/jpeg,image/png,image/webp,image/avif" onChange={onFileChange} multiple required />
            <span className="lf-dropzone__title">
              ↑ {selectedFilesCount ? `Выбрано файлов: ${selectedFilesCount}` : 'Выберите фотографии'}
            </span>
            <span className="lf-dropzone__hint">Первая фотография станет обложкой серии.</span>
          </label>
          {preview && <img className="lf-preview-img" src={preview} alt="Предпросмотр обложки" />}

          <label className="lf-field">
            <span>Название</span>
            <input className="lf-input" name="title" minLength="2" maxLength="120" placeholder="Например, Цветочная корона" required />
          </label>

          <label className="lf-field">
            <span>Категория</span>
            <input className="lf-input" name="category" list="portfolio-categories" minLength="2" maxLength="80" placeholder="Портрет" required />
            <datalist id="portfolio-categories">{categories.map((c) => <option value={c} key={c} />)}</datalist>
          </label>

          <label className="lf-field">
            <span>Короткое описание</span>
            <textarea className="lf-textarea" name="description" maxLength="1000" rows="3" placeholder="Коротко опишите кадр" required />
          </label>

          <label className="lf-field">
            <span>Подробное описание</span>
            <textarea className="lf-textarea" name="long_description" maxLength="5000" rows="4" placeholder="История съёмки, место, идея и другие подробности" required />
          </label>

          <label className="lf-field">
            <span>Теги</span>
            <input className="lf-input" name="tags" placeholder="портрет, природа, закат" />
          </label>

          <label className="lf-check">
            <input type="checkbox" name="is_active" defaultChecked />
            <span>Показывать в актуальных работах</span>
          </label>

          <button className="lf-btn lf-btn--primary lf-btn--full" type="submit" disabled={saving}>
            {saving ? 'Загрузка…' : 'Добавить фотографию'}
          </button>
          <p className="lf-field-hint">До 12 фотографий: JPG, PNG, WebP или AVIF. Размер каждого файла — до 12 МБ.</p>
        </form>
      </aside>

      {editing && (
        <div className="lf-modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) { setEditing(null); setEditPreview(''); } }}>
          <div className="lf-dialog lf-dialog--wide" role="dialog" aria-modal="true">
            <button className="lf-modal-close" type="button" aria-label="Закрыть" onClick={() => { setEditing(null); setEditPreview(''); }}>×</button>
            <h2 className="lf-auth-modal__title">Изменить фотосерию</h2>
            <form className="lf-form lf-form--spaced" onSubmit={editPhoto}>
              <label className="lf-dropzone">
                <input type="file" name="images" accept="image/jpeg,image/png,image/webp,image/avif" multiple onChange={onEditFilesChange} />
                <span className="lf-dropzone__title">↑ Заменить фотографии серии</span>
                <span className="lf-dropzone__hint">Оставьте пустым, чтобы сохранить текущие кадры.</span>
              </label>
              {editPreview && <img className="lf-preview-img" src={editPreview} alt="Предпросмотр" />}
              <div className="lf-form-grid-2">
                <label className="lf-field">
                  <span>Название</span>
                  <input className="lf-input" name="title" defaultValue={editing.title} required minLength="2" maxLength="120" />
                </label>
                <label className="lf-field">
                  <span>Категория</span>
                  <input className="lf-input" name="category" defaultValue={editing.category} required minLength="2" maxLength="80" />
                </label>
              </div>
              <label className="lf-field">
                <span>Короткое описание</span>
                <textarea className="lf-textarea" name="description" defaultValue={editing.description} required maxLength="1000" rows="3" />
              </label>
              <label className="lf-field">
                <span>Подробное описание</span>
                <textarea className="lf-textarea" name="long_description" defaultValue={editing.long_description || editing.description} required maxLength="5000" rows="4" />
              </label>
              <label className="lf-field">
                <span>Теги</span>
                <input className="lf-input" name="tags" defaultValue={(Array.isArray(editing.tags) ? editing.tags : JSON.parse(editing.tags || '[]')).join(', ')} />
              </label>
              <input type="hidden" name="display_order" value={editing.display_order} />
              <label className="lf-check">
                <input type="checkbox" name="is_active" defaultChecked={Boolean(editing.is_active)} />
                <span>Показывать в актуальных работах</span>
              </label>
              <div className="lf-form-actions">
                <button className="lf-btn lf-btn--primary" type="submit" disabled={saving}>Сохранить</button>
                <button className="lf-btn lf-btn--outline" type="button" onClick={() => { setEditing(null); setEditPreview(''); }}>Отмена</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
