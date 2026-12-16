import { useEffect, useRef, useState } from 'react';
import { apiRequest } from '../api.js';
import SafeImage from './SafeImage.jsx';

const blank = {
  title: '',
  subtitle: '',
  description: '',
  long_description: '',
  image_url: '',
  tags: '',
  price_label: '',
  duration_label: '',
  photos_label: '',
  formats_json: [],
  steps_json: [],
  faq_json: [],
  is_active: true,
  display_order: 0,
};

function normalizeServiceFromJson(raw) {
  const src = raw && typeof raw === 'object' && raw.service && typeof raw.service === 'object'
    ? raw.service
    : raw;
  if (!src || typeof src !== 'object') {
    throw new Error('JSON-файл должен содержать объект карточки услуги.');
  }

  const tagsRaw = src.tags;
  const tagsString = Array.isArray(tagsRaw)
    ? tagsRaw.map((t) => String(t || '').trim()).filter(Boolean).join(', ')
    : String(tagsRaw || '');

  const formats = Array.isArray(src.formats_json)
    ? src.formats_json
    : Array.isArray(src.formats)
      ? src.formats
      : [];

  const steps = Array.isArray(src.steps_json)
    ? src.steps_json
    : Array.isArray(src.steps)
      ? src.steps
      : [];

  const faq = Array.isArray(src.faq_json)
    ? src.faq_json
    : Array.isArray(src.faq)
      ? src.faq
      : [];

  return {
    title: String(src.title || '').trim(),
    subtitle: String(src.subtitle || '').trim(),
    description: String(src.description || '').trim(),
    long_description: String(src.long_description || src.description || '').trim(),
    image_url: String(src.image_url || src.image || '').trim(),
    tags: tagsString,
    price_label: String(src.price_label || src.price || '').trim(),
    duration_label: String(src.duration_label || src.duration || '').trim(),
    photos_label: String(src.photos_label || src.photos || '').trim(),
    formats_json: formats.map((f, i) => ({
      num: String(f?.num || `0${i + 1}`),
      title: String(f?.title || ''),
      text: String(f?.text || ''),
      footer: String(f?.footer || ''),
    })),
    steps_json: steps.map((s, i) => ({
      num: String(s?.num || `0${i + 1}`),
      title: String(s?.title || ''),
      text: String(s?.text || ''),
    })),
    faq_json: faq.map((q) => ({
      question: String(q?.question || ''),
      answer: String(q?.answer || ''),
    })),
    is_active: src.is_active !== undefined ? Boolean(src.is_active) : true,
    display_order: Number(src.display_order ?? src.order ?? 0) || 0,
  };
}

export default function AdminServicesManager() {
  const [services, setServices] = useState([]);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(blank);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const jsonInputRef = useRef(null);

  const loadServices = async () => {
    setLoading(true);
    setError('');
    try {
      const { response, data } = await apiRequest('/services');
      if (!response.ok) throw new Error(data.message || 'Не удалось загрузить услуги.');
      setServices(data);
    } catch (e) {
      setError(e.message || 'API недоступен.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadServices(); }, []);

  const uploadServiceImage = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const body = new FormData();
    body.set('image', file);
    setSaving(true);
    setError('');
    try {
      const { response, data } = await apiRequest('/site-images', { method: 'POST', body });
      if (!response.ok) throw new Error(data.message || 'Не удалось загрузить фото.');
      setForm((old) => ({ ...old, image_url: data.image_url }));
    } catch (cause) {
      setError(cause.message);
    } finally {
      setSaving(false);
    }
  };

  const handleJsonFileChange = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setError('');
    setNotice('');
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const normalized = normalizeServiceFromJson(parsed);
      setForm(normalized);
      setNotice(`Данные загружены из JSON-файла «${file.name}». Проверьте поля и нажмите «Сохранить услугу».`);
    } catch (cause) {
      setError(cause.message || 'Не удалось прочитать JSON-файл.');
    }
  };

  const updateListItem = (key, index, field, value) => {
    setForm((old) => ({
      ...old,
      [key]: old[key].map((item, i) => (i === index ? { ...item, [field]: value } : item)),
    }));
  };

  const addListItem = (key, template) => {
    setForm((old) => ({ ...old, [key]: [...old[key], template] }));
  };

  const removeListItem = (key, index) => {
    setForm((old) => ({ ...old, [key]: old[key].filter((_, i) => i !== index) }));
  };

  const saveService = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    const cleanFormats = form.formats_json.filter((f) => f.title?.trim() || f.text?.trim());
    const cleanSteps = form.steps_json.filter((s) => s.title?.trim() || s.text?.trim());
    const cleanFaq = form.faq_json.filter((q) => q.question?.trim() || q.answer?.trim());
    const payload = {
      title: form.title,
      subtitle: form.subtitle,
      description: form.description,
      long_description: form.long_description || form.description,
      image_url: form.image_url,
      tags: String(form.tags || '').split(',').map((t) => t.trim()).filter(Boolean),
      price_label: form.price_label,
      duration_label: form.duration_label,
      photos_label: form.photos_label,
      formats_json: cleanFormats.length ? cleanFormats : null,
      steps_json: cleanSteps.length ? cleanSteps : null,
      faq_json: cleanFaq.length ? cleanFaq : null,
      is_active: form.is_active,
      display_order: Number(form.display_order) || 0,
    };
    try {
      const { response, data } = await apiRequest(editing ? `/services/${editing}` : '/services', {
        method: editing ? 'PUT' : 'POST',
        body: JSON.stringify(payload),
      });
      if (!response.ok) throw new Error(data.message || 'Не удалось сохранить услугу.');
      setNotice(editing ? 'Услуга обновлена.' : 'Услуга добавлена.');
      setEditing(null);
      setForm(blank);
      await loadServices();
    } catch (cause) {
      setError(cause.message);
    } finally {
      setSaving(false);
    }
  };

  const remove = async (item) => {
    if (!window.confirm(`Удалить услугу «${item.title}»?`)) return;
    setError('');
    setNotice('');
    const { response, data } = await apiRequest(`/services/${item.id}`, { method: 'DELETE' });
    if (!response.ok) setError(data.message || 'Не удалось удалить услугу.');
    else {
      setServices((rows) => rows.filter((row) => row.id !== item.id));
      setNotice('Услуга удалена.');
      if (editing === item.id) { setEditing(null); setForm(blank); }
    }
  };

  return (
    <section className="lf-admin-split">
      <div className="lf-admin-split__list">
        <div className="lf-admin-subhead">
          <div>
            <h2>Каталог услуг</h2>
            <p className="lf-muted">{loading ? 'Загрузка…' : `${services.length} услуг · порядок соответствует сайту`}</p>
          </div>
          <button className="lf-btn lf-btn--outline lf-btn--sm" type="button" onClick={loadServices}>Обновить</button>
        </div>

        {error && <p className="lf-alert lf-alert--error" role="alert">{error}</p>}
        {notice && <p className="lf-alert lf-alert--success" role="status">{notice}</p>}

        <div className="lf-admin-items">
          {services.map((item) => (
            <article className="lf-admin-item" key={item.id}>
              <SafeImage className="lf-admin-item__thumb" src={item.image_url} alt={item.title} />
              <div className="lf-admin-item__info">
                <h3>{item.title}</h3>
                <p className="lf-admin-item__meta">{item.subtitle || item.description}</p>
                <p className="lf-admin-item__tags">{[item.price_label, item.duration_label, item.photos_label].filter(Boolean).join(' · ') || (item.tags || []).join(' · ') || 'Без тегов'}</p>
              </div>
              <div className="lf-admin-item__actions">
                <button
                  className="lf-inline-link"
                  type="button"
                  onClick={() => {
                    setEditing(item.id);
                    setForm({
                      title: item.title || '',
                      subtitle: item.subtitle || '',
                      description: item.description || '',
                      long_description: item.long_description || item.description || '',
                      image_url: item.image_url || '',
                      tags: (item.tags || []).join(', '),
                      price_label: item.price_label || '',
                      duration_label: item.duration_label || '',
                      photos_label: item.photos_label || '',
                      formats_json: Array.isArray(item.formats) ? item.formats : [],
                      steps_json: Array.isArray(item.steps) ? item.steps : [],
                      faq_json: Array.isArray(item.faq) ? item.faq : [],
                      is_active: Boolean(item.is_active),
                      display_order: item.display_order || 0,
                    });
                  }}
                >
                  Изменить
                </button>
                <button className="lf-inline-link lf-inline-link--danger" type="button" onClick={() => remove(item)}>
                  Удалить
                </button>
              </div>
            </article>
          ))}
        </div>
      </div>

      <aside className="lf-card lf-admin-split__form">
        <div className="lf-card__head">
          <h2 className="lf-card__title">{editing ? 'Изменить услугу' : 'Новая услуга'}</h2>
          <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
            <input
              ref={jsonInputRef}
              type="file"
              accept="application/json,.json"
              style={{ display: 'none' }}
              onChange={handleJsonFileChange}
            />
            <button
              className="lf-btn lf-btn--outline lf-btn--sm"
              type="button"
              onClick={() => jsonInputRef.current?.click()}
            >
              Загрузка из JSON файла
            </button>
            {editing && (
              <button className="lf-inline-link" type="button" onClick={() => { setEditing(null); setForm(blank); }}>
                Сбросить
              </button>
            )}
          </div>
        </div>

        <form className="lf-form lf-form--spaced" onSubmit={saveService}>
          <label className="lf-field">
            <span>Название</span>
            <input className="lf-input" required placeholder="Название услуги" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </label>

          <label className="lf-field">
            <span>Подзаголовок (на карточке и в шапке страницы)</span>
            <input className="lf-input" placeholder="Короткое описание услуги" value={form.subtitle} onChange={(e) => setForm({ ...form, subtitle: e.target.value })} />
          </label>

          <div className="lf-form-grid-3">
            <label className="lf-field">
              <span>Стоимость</span>
              <input className="lf-input" placeholder="от 4 500 ₽" value={form.price_label} onChange={(e) => setForm({ ...form, price_label: e.target.value })} />
            </label>
            <label className="lf-field">
              <span>Длительность</span>
              <input className="lf-input" placeholder="1,5–2 часа" value={form.duration_label} onChange={(e) => setForm({ ...form, duration_label: e.target.value })} />
            </label>
            <label className="lf-field">
              <span>Кол-во фото</span>
              <input className="lf-input" placeholder="35–45 фото" value={form.photos_label} onChange={(e) => setForm({ ...form, photos_label: e.target.value })} />
            </label>
          </div>

          <label className="lf-field">
            <span>Краткое описание</span>
            <textarea className="lf-textarea" required rows="2" placeholder="Коротко об услуге" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </label>

          <label className="lf-field">
            <span>Подробное описание (на странице услуги)</span>
            <textarea className="lf-textarea" rows="3" placeholder="Детальное описание съёмки" value={form.long_description} onChange={(e) => setForm({ ...form, long_description: e.target.value })} />
          </label>

          <label className="lf-field">
            <span>Изображение — URL или путь</span>
            <input className="lf-input" placeholder="/uploads/photo.jpg" value={form.image_url} onChange={(e) => setForm({ ...form, image_url: e.target.value })} />
          </label>

          <label className="lf-dropzone">
            <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={uploadServiceImage} />
            <span className="lf-dropzone__title">↑ Загрузить фото для услуги</span>
            <span className="lf-dropzone__hint">Или укажите путь в поле выше.</span>
          </label>
          {form.image_url && <SafeImage className="lf-preview-img" src={form.image_url} alt="Предпросмотр услуги" />}

          <div className="lf-form-grid-2">
            <label className="lf-field">
              <span>Теги</span>
              <input className="lf-input" placeholder="портрет, студия" value={form.tags} onChange={(e) => setForm({ ...form, tags: e.target.value })} />
            </label>
            <label className="lf-field">
              <span>Порядок</span>
              <input className="lf-input" type="number" value={form.display_order} onChange={(e) => setForm({ ...form, display_order: e.target.value })} />
            </label>
          </div>

          {/* Форматы съёмки */}
          <div className="lf-admin-subeditor">
            <div className="lf-admin-subeditor__head">
              <span>Форматы съёмки ({form.formats_json.length})</span>
              <button
                className="lf-inline-link"
                type="button"
                onClick={() => addListItem('formats_json', { num: `0${form.formats_json.length + 1}`, title: '', text: '', footer: '' })}
              >
                + Добавить формат
              </button>
            </div>
            {form.formats_json.map((f, idx) => (
              <div className="lf-admin-subeditor__row" key={idx}>
                <input className="lf-input" placeholder="Метка (напр. 01 · КАТАЛОГ)" value={f.num || ''} onChange={(e) => updateListItem('formats_json', idx, 'num', e.target.value)} />
                <input className="lf-input" placeholder="Заголовок формата" value={f.title || ''} onChange={(e) => updateListItem('formats_json', idx, 'title', e.target.value)} />
                <textarea className="lf-textarea" rows="2" placeholder="Описание формата" value={f.text || ''} onChange={(e) => updateListItem('formats_json', idx, 'text', e.target.value)} />
                <input className="lf-input" placeholder="Нижняя подпись (необязательно)" value={f.footer || ''} onChange={(e) => updateListItem('formats_json', idx, 'footer', e.target.value)} />
                <button className="lf-inline-link lf-inline-link--danger" type="button" onClick={() => removeListItem('formats_json', idx)}>Удалить формат</button>
              </div>
            ))}
          </div>

          {/* Этапы работы */}
          <div className="lf-admin-subeditor">
            <div className="lf-admin-subeditor__head">
              <span>Этапы работы ({form.steps_json.length})</span>
              <button
                className="lf-inline-link"
                type="button"
                onClick={() => addListItem('steps_json', { num: `0${form.steps_json.length + 1}`, title: '', text: '' })}
              >
                + Добавить этап
              </button>
            </div>
            {form.steps_json.map((s, idx) => (
              <div className="lf-admin-subeditor__row" key={idx}>
                <input className="lf-input" placeholder="Заголовок этапа" value={s.title || ''} onChange={(e) => updateListItem('steps_json', idx, 'title', e.target.value)} />
                <textarea className="lf-textarea" rows="2" placeholder="Описание этапа" value={s.text || ''} onChange={(e) => updateListItem('steps_json', idx, 'text', e.target.value)} />
                <button className="lf-inline-link lf-inline-link--danger" type="button" onClick={() => removeListItem('steps_json', idx)}>Удалить этап</button>
              </div>
            ))}
          </div>

          {/* Вопросы FAQ */}
          <div className="lf-admin-subeditor">
            <div className="lf-admin-subeditor__head">
              <span>Вопросы по услуге ({form.faq_json.length})</span>
              <button
                className="lf-inline-link"
                type="button"
                onClick={() => addListItem('faq_json', { question: '', answer: '' })}
              >
                + Добавить вопрос
              </button>
            </div>
            {form.faq_json.map((q, idx) => (
              <div className="lf-admin-subeditor__row" key={idx}>
                <input className="lf-input" placeholder="Вопрос" value={q.question || ''} onChange={(e) => updateListItem('faq_json', idx, 'question', e.target.value)} />
                <textarea className="lf-textarea" rows="2" placeholder="Ответ" value={q.answer || ''} onChange={(e) => updateListItem('faq_json', idx, 'answer', e.target.value)} />
                <button className="lf-inline-link lf-inline-link--danger" type="button" onClick={() => removeListItem('faq_json', idx)}>Удалить вопрос</button>
              </div>
            ))}
          </div>

          <label className="lf-check">
            <input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} />
            <span>Показывать на сайте</span>
          </label>

          <button className="lf-btn lf-btn--primary lf-btn--full" type="submit" disabled={saving}>
            {saving ? 'Сохранение…' : 'Сохранить услугу'}
          </button>
        </form>
      </aside>
    </section>
  );
}
