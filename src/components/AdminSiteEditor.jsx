import { useEffect, useState } from 'react';
import { apiRequest } from '../api.js';
import SafeImage from './SafeImage.jsx';

const BUILTIN_SECTIONS = [
  { id: 'hero', label: 'Первый экран', fixed: true, titleKey: 'hero_title', textKey: 'hero_text' },
  { id: 'services', label: 'Услуги', titleKey: 'services_title' },
  { id: 'portfolio', label: 'Портфолио', titleKey: 'portfolio_title' },
  { id: 'benefits', label: 'Преимущества', titleKey: 'benefits_title', jsonKey: 'benefits_json' },
  { id: 'about', label: 'Обо мне', titleKey: 'about_title', textKey: 'about_text', imageKey: 'about_image' },
  { id: 'reviews', label: 'Отзывы', titleKey: 'reviews_title', jsonKey: 'reviews_json' },
  { id: 'faq', label: 'Вопросы', titleKey: 'faq_title', jsonKey: 'questions_json' },
  { id: 'contacts', label: 'Контакты', titleKey: 'contacts_title', textKey: 'contacts_text' },
];

const DEFAULT_ORDER = ['services', 'portfolio', 'benefits', 'about', 'reviews', 'faq', 'contacts'];

const BLOCK_TYPE_LABELS = {
  text_image: 'Текст и фото',
  cards: 'Сетка карточек',
  banner: 'Баннер с кнопкой',
  text: 'Текстовый блок',
};

function parseCustomBlocks(raw) {
  try {
    const parsed = JSON.parse(raw || '[]');
    return Array.isArray(parsed) ? parsed.filter((b) => b && b.id) : [];
  } catch {
    return [];
  }
}

export default function AdminSiteEditor() {
  const [content, setContent] = useState({});
  const [originalContent, setOriginalContent] = useState({});
  const [selectedId, setSelectedId] = useState('hero');
  const [order, setOrder] = useState(DEFAULT_ORDER);
  const [dragId, setDragId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const customBlocks = parseCustomBlocks(content.custom_blocks_json);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const { response, data } = await apiRequest('/site-content');
      if (!response.ok) throw new Error('Не удалось загрузить содержимое сайта.');
      setContent(data);
      setOriginalContent(data);
      try {
        if (data.section_order) {
          const parsed = JSON.parse(data.section_order);
          if (Array.isArray(parsed) && parsed.length) setOrder(parsed);
        }
      } catch {}
    } catch (cause) {
      setError(cause.message || 'API недоступен.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const updateOrder = (nextOrder) => {
    setOrder(nextOrder);
    setContent((old) => ({ ...old, section_order: JSON.stringify(nextOrder) }));
  };

  const updateCustomBlocks = (nextBlocks) => {
    setContent((old) => ({ ...old, custom_blocks_json: JSON.stringify(nextBlocks) }));
  };

  const addCustomBlock = (type = 'text_image') => {
    const id = `custom_${Date.now().toString(36)}`;
    const newBlock = {
      id,
      type,
      eyebrow: 'НОВЫЙ РАЗДЕЛ',
      title: type === 'banner' ? 'Специальное предложение' : 'Новый блок',
      text: 'Расскажите здесь о важной детали, акции, локации или условиях работы.',
      image_url: '',
      button_text: type === 'banner' ? 'Оставить заявку →' : '',
      button_action: type === 'banner' ? 'booking' : 'none',
      button_url: '',
      items: type === 'cards'
        ? [
            { title: 'Пункт 1', text: 'Короткое описание первого пункта.' },
            { title: 'Пункт 2', text: 'Короткое описание второго пункта.' },
          ]
        : [],
    };
    const nextBlocks = [...customBlocks, newBlock];
    const nextOrder = [...order, id];
    setOrder(nextOrder);
    setContent((old) => ({
      ...old,
      custom_blocks_json: JSON.stringify(nextBlocks),
      section_order: JSON.stringify(nextOrder),
    }));
    setSelectedId(id);
    setNotice('Новый блок добавлен. Отредактируйте его справа и нажмите «Сохранить изменения».');
  };

  const updateSelectedCustomBlock = (patch) => {
    const nextBlocks = customBlocks.map((b) => (b.id === selectedId ? { ...b, ...patch } : b));
    updateCustomBlocks(nextBlocks);
  };

  const deleteCustomBlock = (blockId) => {
    if (!window.confirm('Удалить этот блок со страницы?')) return;
    const nextBlocks = customBlocks.filter((b) => b.id !== blockId);
    const nextOrder = order.filter((id) => id !== blockId);
    setOrder(nextOrder);
    setContent((old) => ({
      ...old,
      custom_blocks_json: JSON.stringify(nextBlocks),
      section_order: JSON.stringify(nextOrder),
    }));
    if (selectedId === blockId) setSelectedId('hero');
    setNotice('Блок удалён из черновика. Нажмите «Сохранить изменения», чтобы применить.');
  };

  const toggleVisibility = (sectionId) => {
    if (order.includes(sectionId)) {
      if (order.length <= 1) return;
      updateOrder(order.filter((id) => id !== sectionId));
    } else {
      updateOrder([...order, sectionId]);
    }
  };

  const handleDrop = (targetId) => {
    if (!dragId || dragId === targetId || targetId === 'hero') return;
    const current = [...order];
    const fromIdx = current.indexOf(dragId);
    const toIdx = current.indexOf(targetId);
    if (fromIdx === -1 || toIdx === -1) return;
    current.splice(fromIdx, 1);
    current.splice(toIdx, 0, dragId);
    updateOrder(current);
    setDragId(null);
  };

  const uploadImage = async (event, onUploaded) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const body = new FormData();
    body.set('image', file);
    setSaving(true);
    setError('');
    try {
      const { response, data } = await apiRequest('/site-images', { method: 'POST', body });
      if (!response.ok) throw new Error(data.message || 'Не удалось загрузить изображение.');
      onUploaded(data.image_url);
      setNotice('Изображение загружено и сжато в WebP. Нажмите «Сохранить изменения».');
    } catch (cause) {
      setError(cause.message);
    } finally {
      setSaving(false);
    }
  };

  const saveContent = async (event) => {
    event.preventDefault();
    setError('');
    setNotice('');
    try {
      ['benefits_json', 'reviews_json', 'questions_json', 'section_order', 'custom_blocks_json'].forEach((key) => {
        if (content[key]) {
          const parsed = JSON.parse(content[key]);
          if (!Array.isArray(parsed)) throw new Error(`Поле ${key} должно быть JSON-массивом.`);
        }
      });
    } catch (cause) {
      setError(`Ошибка данных: ${cause.message}`);
      return;
    }

    setSaving(true);
    try {
      const { response, data } = await apiRequest('/site-content', {
        method: 'PUT',
        body: JSON.stringify({ content }),
      });
      if (!response.ok) throw new Error(data.message || 'Не удалось сохранить изменения.');
      setOriginalContent(content);
      setNotice(data.message || 'Изменения сайта сохранены.');
    } catch (cause) {
      setError(cause.message);
    } finally {
      setSaving(false);
    }
  };

  const cancelChanges = () => {
    setContent(originalContent);
    try {
      if (originalContent.section_order) setOrder(JSON.parse(originalContent.section_order));
      else setOrder(DEFAULT_ORDER);
    } catch { setOrder(DEFAULT_ORDER); }
    setSelectedId('hero');
    setNotice('');
    setError('');
  };

  const allSectionItems = [
    ...BUILTIN_SECTIONS,
    ...customBlocks.map((b) => ({
      id: b.id,
      label: b.title || 'Новый блок',
      isCustom: true,
      block: b,
    })),
  ];

  const activeBuiltin = BUILTIN_SECTIONS.find((s) => s.id === selectedId) || null;
  const activeCustom = customBlocks.find((b) => b.id === selectedId) || null;

  const orderedDraggable = [
    ...order.map((id) => allSectionItems.find((s) => s.id === id)).filter(Boolean),
    ...allSectionItems.filter((s) => !s.fixed && !order.includes(s.id)),
  ];

  return (
    <section className="lf-visual-editor">
      {error && <p className="lf-alert lf-alert--error" role="alert">{error}</p>}
      {notice && <p className="lf-alert lf-alert--success" role="status">{notice}</p>}
      {loading && <p className="lf-empty">Загрузка редактора…</p>}

      <div className="lf-ve-grid">
        {/* Left column: Sections order, visibility & Add Custom Block */}
        <aside className="lf-card lf-ve-sidebar">
          <div className="lf-ve-sidebar__top">
            <div>
              <h3 className="lf-ve-panel-title">Разделы страницы</h3>
              <p className="lf-muted lf-ve-sub">Порядок, видимость и новые блоки</p>
            </div>
          </div>

          <button
            className="lf-btn lf-btn--primary lf-btn--full lf-btn--sm"
            type="button"
            style={{ marginBottom: '14px' }}
            onClick={() => addCustomBlock('text_image')}
          >
            + Добавить новый блок
          </button>

          <ul className="lf-ve-list">
            <li>
              <button
                type="button"
                className={`lf-ve-item${selectedId === 'hero' ? ' lf-ve-item--active' : ''}`}
                onClick={() => setSelectedId('hero')}
              >
                <span className="lf-ve-grip">≡</span>
                <span>Первый экран</span>
              </button>
            </li>
            {orderedDraggable.map((sec) => {
              const visible = order.includes(sec.id);
              return (
                <li
                  key={sec.id}
                  draggable={visible}
                  onDragStart={() => setDragId(sec.id)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => handleDrop(sec.id)}
                >
                  <div className={`lf-ve-item${selectedId === sec.id ? ' lf-ve-item--active' : ''}${!visible ? ' lf-ve-item--hidden' : ''}`}>
                    <button type="button" className="lf-ve-item__btn" onClick={() => setSelectedId(sec.id)}>
                      <span className="lf-ve-grip">≡</span>
                      <span className="lf-ve-item__label">
                        {sec.label}
                        {sec.isCustom && <em className="lf-ve-custom-tag">свой</em>}
                      </span>
                    </button>
                    <button
                      type="button"
                      className="lf-ve-eye"
                      title={visible ? 'Скрыть раздел' : 'Показать раздел'}
                      onClick={() => toggleVisibility(sec.id)}
                    >
                      {visible ? '●' : '○'}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>

          <p className="lf-field-hint">Перетаскивайте разделы, чтобы менять их порядок на главной странице.</p>
        </aside>

        {/* Center column: Interactive Desktop 1440px Wireframe */}
        <div className="lf-card lf-ve-canvas-wrap">
          <div className="lf-ve-canvas-head">
            <span>Схема страницы</span>
            <span className="lf-muted">Desktop · 1440 px</span>
          </div>
          <div className="lf-wireframe">
            <div className="lf-wf-header">
              <span /><span /><span /><span />
            </div>

            <button
              type="button"
              className={`lf-wf-block lf-wf-hero${selectedId === 'hero' ? ' lf-wf-block--selected' : ''}`}
              onClick={() => setSelectedId('hero')}
            >
              <div className="lf-wf-hero__text">
                <i className="w-80" /><i className="w-60" /><i className="w-90" />
                <span className="lf-wf-btn" />
              </div>
              <div className="lf-wf-hero__art" />
            </button>

            {order.map((secId) => {
              const sec = allSectionItems.find((s) => s.id === secId);
              if (!sec) return null;
              return (
                <button
                  key={secId}
                  type="button"
                  className={`lf-wf-block lf-wf-${sec.isCustom ? 'custom' : secId}${selectedId === secId ? ' lf-wf-block--selected' : ''}`}
                  onClick={() => setSelectedId(secId)}
                >
                  <span className="lf-wf-label">
                    {sec.label}{sec.isCustom ? ` · ${BLOCK_TYPE_LABELS[sec.block.type] || 'блок'}` : ''}
                  </span>
                  {secId === 'services' && <div className="lf-wf-cols-3"><span /><span /><span /></div>}
                  {secId === 'portfolio' && <div className="lf-wf-cols-2"><span /><span /></div>}
                  {secId === 'benefits' && <div className="lf-wf-cols-3 lf-wf-cols-3--sm"><span /><span /><span /></div>}
                  {secId === 'about' && <div className="lf-wf-split"><span className="lf-wf-img" /><span className="lf-wf-lines" /></div>}
                  {secId === 'reviews' && <div className="lf-wf-cols-3 lf-wf-cols-3--sm"><span /><span /><span /></div>}
                  {secId === 'faq' && <div className="lf-wf-rows"><span /><span /><span /></div>}
                  {secId === 'contacts' && <div className="lf-wf-bar" />}
                  {sec.isCustom && sec.block.type === 'text_image' && <div className="lf-wf-split"><span className="lf-wf-lines" /><span className="lf-wf-img" /></div>}
                  {sec.isCustom && sec.block.type === 'cards' && <div className="lf-wf-cols-3 lf-wf-cols-3--sm"><span /><span /><span /></div>}
                  {sec.isCustom && sec.block.type === 'banner' && <div className="lf-wf-bar" />}
                  {sec.isCustom && sec.block.type === 'text' && <div className="lf-wf-rows"><span /><span /></div>}
                </button>
              );
            })}
          </div>
        </div>

        {/* Right column: Inspector */}
        <aside className="lf-card lf-ve-inspector">
          <p className="lf-eyebrow">{activeCustom ? 'ПОЛЬЗОВАТЕЛЬСКИЙ БЛОК' : 'ПАРАМЕТРЫ ОБЛАСТИ'}</p>
          <h2 className="lf-card__title">{activeCustom ? (activeCustom.title || 'Новый блок') : (activeBuiltin?.label || 'Раздел')}</h2>

          <form className="lf-form lf-form--spaced" onSubmit={saveContent}>
            {activeCustom ? (
              <>
                <label className="lf-field">
                  <span>Тип блока</span>
                  <select
                    className="lf-select lf-select--full"
                    value={activeCustom.type || 'text_image'}
                    onChange={(e) => {
                      const nextType = e.target.value;
                      const patch = { type: nextType };
                      if (nextType === 'cards' && (!Array.isArray(activeCustom.items) || !activeCustom.items.length)) {
                        patch.items = [{ title: 'Карточка 1', text: 'Описание карточки' }];
                      }
                      updateSelectedCustomBlock(patch);
                    }}
                  >
                    {Object.entries(BLOCK_TYPE_LABELS).map(([val, label]) => (
                      <option key={val} value={val}>{label}</option>
                    ))}
                  </select>
                </label>

                <label className="lf-field">
                  <span>Надзаголовок (необязательно)</span>
                  <input
                    className="lf-input"
                    placeholder="НАПРИМЕР: ПОДАРОЧНЫЙ СЕРТИФИКАТ"
                    value={activeCustom.eyebrow || ''}
                    onChange={(e) => updateSelectedCustomBlock({ eyebrow: e.target.value })}
                  />
                </label>

                <label className="lf-field">
                  <span>Заголовок блока</span>
                  <textarea
                    className="lf-textarea"
                    rows="2"
                    value={activeCustom.title || ''}
                    onChange={(e) => updateSelectedCustomBlock({ title: e.target.value })}
                  />
                </label>

                <label className="lf-field">
                  <span>Текст / описание</span>
                  <textarea
                    className="lf-textarea"
                    rows="4"
                    value={activeCustom.text || ''}
                    onChange={(e) => updateSelectedCustomBlock({ text: e.target.value })}
                  />
                </label>

                {activeCustom.type === 'text_image' && (
                  <div className="lf-field">
                    <span>Изображение блока</span>
                    {activeCustom.image_url && (
                      <SafeImage className="lf-preview-img" src={activeCustom.image_url} alt={activeCustom.title || ''} />
                    )}
                    <div className="lf-form-grid-2">
                      <label className="lf-btn lf-btn--outline lf-btn--sm lf-upload-label">
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp,image/avif"
                          hidden
                          onChange={(e) => uploadImage(e, (url) => updateSelectedCustomBlock({ image_url: url }))}
                        />
                        {activeCustom.image_url ? 'Заменить фото' : 'Загрузить фото'}
                      </label>
                      {activeCustom.image_url && (
                        <button
                          className="lf-btn lf-btn--outline lf-btn--sm"
                          type="button"
                          onClick={() => updateSelectedCustomBlock({ image_url: '' })}
                        >
                          Убрать фото
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {activeCustom.type === 'cards' && (
                  <VisualJsonListEditor
                    jsonKey="benefits_json"
                    rawValue={JSON.stringify(activeCustom.items || [])}
                    customTitle="Карточки в блоке"
                    onChange={(nextJson) => {
                      try { updateSelectedCustomBlock({ items: JSON.parse(nextJson) }); } catch {}
                    }}
                  />
                )}

                <div className="lf-admin-subeditor">
                  <div className="lf-admin-subeditor__head">
                    <span>Кнопка действия</span>
                  </div>
                  <label className="lf-field">
                    <span>Действие кнопки</span>
                    <select
                      className="lf-select lf-select--full"
                      value={activeCustom.button_action || 'none'}
                      onChange={(e) => updateSelectedCustomBlock({ button_action: e.target.value })}
                    >
                      <option value="none">Без кнопки</option>
                      <option value="booking">Открыть форму заявки</option>
                      <option value="link">Перейти по ссылке</option>
                    </select>
                  </label>
                  {activeCustom.button_action && activeCustom.button_action !== 'none' && (
                    <label className="lf-field">
                      <span>Текст на кнопке</span>
                      <input
                        className="lf-input"
                        placeholder="Оставить заявку →"
                        value={activeCustom.button_text || ''}
                        onChange={(e) => updateSelectedCustomBlock({ button_text: e.target.value })}
                      />
                    </label>
                  )}
                  {activeCustom.button_action === 'link' && (
                    <label className="lf-field">
                      <span>Ссылка (URL или #раздел)</span>
                      <input
                        className="lf-input"
                        placeholder="/#services или https://t.me/..."
                        value={activeCustom.button_url || ''}
                        onChange={(e) => updateSelectedCustomBlock({ button_url: e.target.value })}
                      />
                    </label>
                  )}
                </div>

                <button
                  className="lf-inline-link lf-inline-link--danger"
                  type="button"
                  onClick={() => deleteCustomBlock(activeCustom.id)}
                >
                  Удалить этот блок
                </button>
              </>
            ) : activeBuiltin ? (
              <>
                {activeBuiltin.titleKey && (
                  <label className="lf-field">
                    <span>Заголовок</span>
                    <textarea
                      className="lf-textarea"
                      rows="2"
                      value={content[activeBuiltin.titleKey] || ''}
                      onChange={(e) => setContent((old) => ({ ...old, [activeBuiltin.titleKey]: e.target.value }))}
                    />
                  </label>
                )}

                {activeBuiltin.textKey && (
                  <label className="lf-field">
                    <span>Описание</span>
                    <textarea
                      className="lf-textarea"
                      rows="5"
                      value={content[activeBuiltin.textKey] || ''}
                      onChange={(e) => setContent((old) => ({ ...old, [activeBuiltin.textKey]: e.target.value }))}
                    />
                  </label>
                )}

                {activeBuiltin.imageKey && (
                  <div className="lf-field">
                    <span>Изображение блока</span>
                    <label className="lf-btn lf-btn--outline lf-btn--full lf-btn--sm lf-upload-label">
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/avif"
                        hidden
                        onChange={(e) => uploadImage(e, (url) => setContent((old) => ({ ...old, [activeBuiltin.imageKey]: url })))}
                      />
                      Заменить изображение
                    </label>
                  </div>
                )}

                {activeBuiltin.jsonKey && (
                  <VisualJsonListEditor
                    jsonKey={activeBuiltin.jsonKey}
                    rawValue={content[activeBuiltin.jsonKey] || '[]'}
                    onChange={(nextJson) => setContent((old) => ({ ...old, [activeBuiltin.jsonKey]: nextJson }))}
                  />
                )}
              </>
            ) : null}

            <button className="lf-btn lf-btn--primary lf-btn--full" type="submit" disabled={saving}>
              {saving ? 'Сохраняю…' : 'Сохранить изменения'}
            </button>
            <button className="lf-btn lf-btn--outline lf-btn--full" type="button" onClick={cancelChanges}>
              Отменить изменения
            </button>
          </form>
        </aside>
      </div>
    </section>
  );
}

const LIST_SCHEMAS = {
  benefits_json: {
    label: 'Карточки преимуществ',
    addLabel: '+ Добавить карточку',
    template: { title: '', text: '' },
    fields: [
      { key: 'title', label: 'Заголовок', type: 'input', placeholder: 'Например: Гибкий график' },
      { key: 'text', label: 'Описание', type: 'textarea', placeholder: 'Короткое пояснение для клиента' },
    ],
  },
  reviews_json: {
    label: 'Отзывы клиентов',
    addLabel: '+ Добавить отзыв',
    template: { author: '', meta: '', text: '' },
    fields: [
      { key: 'author', label: 'Имя клиента', type: 'input', placeholder: 'Ирина К.' },
      { key: 'meta', label: 'Направление съёмки', type: 'input', placeholder: 'Портретная съёмка' },
      { key: 'text', label: 'Текст отзыва', type: 'textarea', placeholder: 'Впечатления после съёмки' },
    ],
  },
  questions_json: {
    label: 'Вопросы и ответы (FAQ)',
    addLabel: '+ Добавить вопрос',
    template: { question: '', answer: '' },
    fields: [
      { key: 'question', label: 'Вопрос', type: 'input', placeholder: 'Сколько длится фотосессия?' },
      { key: 'answer', label: 'Ответ', type: 'textarea', placeholder: 'Подробный ответ для клиента' },
    ],
  },
};

function VisualJsonListEditor({ jsonKey, rawValue, onChange, customTitle }) {
  const schema = LIST_SCHEMAS[jsonKey];
  let items = [];
  try {
    const parsed = JSON.parse(rawValue || '[]');
    if (Array.isArray(parsed)) items = parsed;
  } catch {
    items = [];
  }

  if (!schema) return null;

  const commit = (nextItems) => onChange(JSON.stringify(nextItems));
  const updateItem = (idx, fieldKey, value) => {
    commit(items.map((item, i) => (i === idx ? { ...item, [fieldKey]: value } : item)));
  };
  const addItem = () => commit([...items, { ...schema.template }]);
  const removeItem = (idx) => commit(items.filter((_, i) => i !== idx));

  return (
    <div className="lf-admin-subeditor">
      <div className="lf-admin-subeditor__head">
        <span>{customTitle || schema.label} ({items.length})</span>
        <button className="lf-inline-link" type="button" onClick={addItem}>
          {schema.addLabel}
        </button>
      </div>

      {items.length === 0 && (
        <p className="lf-field-hint">Список пуст. Нажмите «{schema.addLabel}», чтобы создать карточку.</p>
      )}

      {items.map((item, idx) => (
        <div className="lf-admin-subeditor__row" key={idx}>
          {schema.fields.map((field) => (
            <label className="lf-field" key={field.key}>
              <span>{field.label}</span>
              {field.type === 'textarea' ? (
                <textarea
                  className="lf-textarea"
                  rows="2"
                  placeholder={field.placeholder}
                  value={item[field.key] || ''}
                  onChange={(e) => updateItem(idx, field.key, e.target.value)}
                />
              ) : (
                <input
                  className="lf-input"
                  placeholder={field.placeholder}
                  value={item[field.key] || ''}
                  onChange={(e) => updateItem(idx, field.key, e.target.value)}
                />
              )}
            </label>
          ))}
          <button
            className="lf-inline-link lf-inline-link--danger"
            type="button"
            onClick={() => removeItem(idx)}
          >
            Удалить карточку
          </button>
        </div>
      ))}
    </div>
  );
}
