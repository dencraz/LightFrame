import { useEffect, useState } from 'react';
import { apiRequest } from '../api.js';
import { formatDateShort, formatIsoDateShort } from '../utils/formatDate.js';
import PhotoLightbox from './PhotoLightbox.jsx';
import ProtectedImage from './ProtectedImage.jsx';

const STATUS_LABELS = {
  new: 'Новая',
  in_progress: 'В работе',
  done: 'Выполнена',
  cancelled: 'Отменена',
};

export default function AdminBookingsManager() {
  const [bookings, setBookings] = useState([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [photoModalId, setPhotoModalId] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [busyBookingId, setBusyBookingId] = useState(null);
  const [uploadProgress, setUploadProgress] = useState(null);
  const [photoSort, setPhotoSort] = useState('name-asc'); // 'name-asc' | 'name-desc' | 'retouch-first' | 'no-retouch-first'
  const [onlyRetouch, setOnlyRetouch] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState(-1);
  const [lightboxItems, setLightboxItems] = useState([]);

  const loadBookings = async () => {
    setLoading(true);
    setError('');
    try {
      const { response, data } = await apiRequest('/bookings');
      if (!response.ok) throw new Error(data.message || 'Не удалось загрузить заявки.');
      setBookings(Array.isArray(data) ? data : []);
    } catch (cause) {
      setError(cause.message || 'API недоступен.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadBookings(); }, []);

  const changeStatus = async (id, nextStatus) => {
    if (busyBookingId === id) return;
    setBusyBookingId(id);
    setError('');
    setNotice('');
    try {
      const { response, data } = await apiRequest(`/bookings/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      if (!response.ok) throw new Error(data.message || 'Не удалось обновить статус.');
      setBookings((rows) => rows.map((row) => (row.id === id ? { ...row, status: data.status } : row)));
      if (nextStatus === 'done') {
        setNotice(`Заявка #${id} отмечена как выполненная. Теперь вы можете загрузить готовые фотографии для клиента.`);
      } else {
        setNotice(`Статус заявки #${id} обновлён.`);
      }
    } catch (cause) {
      setError(cause.message);
    } finally {
      setBusyBookingId(null);
    }
  };

  const removeBooking = async (item) => {
    if (!window.confirm(`Удалить заявку #${item.id} от «${item.first_name || item.name}»?`)) return;
    setError('');
    setNotice('');
    try {
      const { response, data } = await apiRequest(`/bookings/${item.id}`, { method: 'DELETE' });
      if (!response.ok) throw new Error(data.message || 'Не удалось удалить заявку.');
      setBookings((rows) => rows.filter((row) => row.id !== item.id));
      if (photoModalId === item.id) setPhotoModalId(null);
      setNotice(`Заявка #${item.id} удалена.`);
    } catch (cause) {
      setError(cause.message);
    }
  };

  const uploadBatchWithProgress = (bookingId, batchFiles, onBatchProgress) =>
    new Promise((resolve, reject) => {
      const body = new FormData();
      batchFiles.forEach((file) => body.append('photos', file));
      const xhr = new XMLHttpRequest();
      xhr.open('POST', `/bookings/${bookingId}/photos`);
      xhr.withCredentials = true;

      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && event.total > 0) {
          onBatchProgress(event.loaded / event.total);
        }
      };

      xhr.onload = () => {
        let data = {};
        try { data = JSON.parse(xhr.responseText || '{}'); } catch {}
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(data);
        } else if (xhr.status === 401) {
          window.dispatchEvent(new CustomEvent('lf:unauthorized', { detail: { reason: 'expired' } }));
          reject(new Error('Сессия истекла. Войдите в аккаунт администратора заново.'));
        } else if (xhr.status === 413) {
          reject(new Error('Слишком большой размер файлов. Попробуйте загрузить меньше кадров за раз.'));
        } else {
          reject(new Error(data.message || `Ошибка загрузки (${xhr.status}).`));
        }
      };
      xhr.onerror = () => reject(new Error('Ошибка сети при загрузке фотографий.'));
      xhr.send(body);
    });

  const uploadPhotos = async (bookingId, fileList) => {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    const BATCH_SIZE = 4;
    setUploading(true);
    setUploadProgress({ percent: 0, done: 0, total: files.length });
    setError('');
    setNotice('');
    let totalAdded = 0;
    let totalOrig = 0;
    let totalComp = 0;

    try {
      for (let i = 0; i < files.length; i += BATCH_SIZE) {
        const batch = files.slice(i, i + BATCH_SIZE);
        const data = await uploadBatchWithProgress(bookingId, batch, (ratio) => {
          const completed = i + ratio * batch.length;
          const percent = Math.min(99, Math.round((completed / files.length) * 100));
          setUploadProgress({ percent, done: Math.min(files.length, Math.floor(completed)), total: files.length });
        });
        const added = Array.isArray(data.photos) ? data.photos : [];
        totalAdded += added.length;
        if (data.stats) {
          totalOrig += Number(data.stats.original_bytes || 0);
          totalComp += Number(data.stats.compressed_bytes || 0);
        }
        if (added.length) {
          setBookings((rows) =>
            rows.map((row) =>
              row.id === bookingId ? { ...row, photos: [...(row.photos || []), ...added] } : row
            )
          );
        }
        setUploadProgress({
          percent: Math.round(((i + batch.length) / files.length) * 100),
          done: Math.min(files.length, i + batch.length),
          total: files.length,
        });
      }
      if (totalOrig > 0 && totalComp > 0 && totalComp < totalOrig) {
        const origMb = (totalOrig / (1024 * 1024)).toFixed(1);
        const compMb = (totalComp / (1024 * 1024)).toFixed(1);
        const pct = Math.round((1 - totalComp / totalOrig) * 100);
        setNotice(`Загружено фото для заявки #${bookingId}: ${totalAdded} · Сжато WebP: ${origMb} МБ → ${compMb} МБ (−${pct}%)`);
      } else {
        setNotice(`Загружено фотографий для заявки #${bookingId}: ${totalAdded}`);
      }
    } catch (cause) {
      setError(cause.message);
    } finally {
      setUploading(false);
      setTimeout(() => setUploadProgress(null), 1200);
    }
  };

  const deletePhoto = async (bookingId, photoId) => {
    if (!window.confirm('Удалить эту фотографию из галереи клиента?')) return;
    setError('');
    try {
      const { response, data } = await apiRequest(`/bookings/${bookingId}/photos/${photoId}`, {
        method: 'DELETE',
      });
      if (!response.ok) throw new Error(data.message || 'Не удалось удалить фото.');
      setBookings((rows) =>
        rows.map((row) =>
          row.id === bookingId
            ? { ...row, photos: (row.photos || []).filter((p) => p.id !== photoId) }
            : row
        )
      );
    } catch (cause) {
      setError(cause.message);
    }
  };

  const query = search.trim().toLowerCase();
  const filtered = bookings.filter((item) => {
    const currentStatus = item.status || 'new';
    if (statusFilter !== 'all' && currentStatus !== statusFilter) return false;
    if (!query) return true;
    return [
      item.first_name,
      item.surname,
      item.name,
      item.nickname,
      item.email,
      item.phone,
      item.social_contact,
      item.preferred_date,
      item.preferred_time,
      item.service,
      item.comment,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
      .includes(query);
  });

  const activeBooking = bookings.find((b) => b.id === photoModalId) || null;

  return (
    <section>
      {error && <p className="lf-alert lf-alert--error" role="alert">{error}</p>}
      {notice && <p className="lf-alert lf-alert--success" role="status">{notice}</p>}

      <div className="lf-admin-toolbar">
        <div className="lf-admin-toolbar__filters">
          <input
            className="lf-input lf-input--compact"
            type="search"
            placeholder="Поиск по имени, фамилии, email, нику, соцсети или услуге"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            className="lf-select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Фильтр по статусу заявки"
          >
            <option value="all">Все статусы</option>
            <option value="new">Новые</option>
            <option value="in_progress">В работе</option>
            <option value="done">Выполненные</option>
            <option value="cancelled">Отменённые</option>
          </select>
        </div>
        <div className="lf-admin-toolbar__right">
          <span className="lf-muted">{loading ? 'Загрузка…' : `${filtered.length} заявок`}</span>
          <button className="lf-btn lf-btn--outline lf-btn--sm" type="button" onClick={loadBookings}>Обновить</button>
        </div>
      </div>

      <div className="lf-table-wrap">
        <table className="lf-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>КЛИЕНТ</th>
              <th>КОНТАКТЫ И СОЦСЕТЬ</th>
              <th>УСЛУГА И ЖЕЛАЕМАЯ ДАТА</th>
              <th>СТАТУС</th>
              <th>ФОТО КЛИЕНТУ</th>
              <th>ДЕЙСТВИЯ</th>
            </tr>
          </thead>
          <tbody>
            {!loading && filtered.length === 0 ? (
              <tr><td colSpan="7" className="lf-table__empty">Заявок пока нет.</td></tr>
            ) : (
              filtered.map((item) => {
                const fullName = `${item.first_name || ''} ${item.surname || ''}`.trim() || item.name || '—';
                const photoList = item.photos || [];
                const photoCount = photoList.length;
                const selectedCount = photoList.filter((p) => p.is_selected).length;
                return (
                  <tr key={item.id}>
                    <td data-label="ID" className="lf-muted">
                      #{item.id}
                      <span className="lf-table__email">{formatDateShort(item.created_at)}</span>
                    </td>
                    <td data-label="Клиент">
                      <strong className="lf-table__name">{fullName}</strong>
                      <span className="lf-table__email">
                        {item.nickname ? `@${item.nickname}` : 'Без никнейма'}
                      </span>
                    </td>
                    <td data-label="Контакты">
                      <div className="lf-booking-contacts">
                        <span><strong>Тел:</strong> {item.phone || '—'}</span>
                        <span><strong>Email:</strong> {item.email || '—'}</span>
                        {item.social_contact && (
                          <span className="lf-social-badge">
                            <strong>Соцсеть:</strong> {item.social_contact}
                          </span>
                        )}
                      </div>
                    </td>
                    <td data-label="Услуга">
                      <strong className="lf-table__name">{item.service || 'Не выбрана'}</strong>
                      {(item.preferred_date || item.preferred_time) && (
                        <span className="lf-booking-when">
                          Дата: {formatIsoDateShort(item.preferred_date)}{item.preferred_time ? ` · ${item.preferred_time}` : ''}
                        </span>
                      )}
                      {item.comment && <span className="lf-booking-comment">{item.comment}</span>}
                    </td>
                    <td data-label="Статус">
                      <select
                        className={`lf-select lf-booking-status lf-booking-status--${item.status || 'new'}`}
                        value={item.status || 'new'}
                        onChange={(e) => changeStatus(item.id, e.target.value)}
                        aria-label={`Статус заявки #${item.id}`}
                      >
                        {Object.entries(STATUS_LABELS).map(([val, label]) => (
                          <option key={val} value={val}>{label}</option>
                        ))}
                      </select>
                    </td>
                    <td data-label="Фото клиенту">
                      <button
                        className={`lf-btn lf-btn--sm ${item.status === 'done' || photoCount > 0 ? 'lf-btn--primary' : 'lf-btn--outline'}`}
                        type="button"
                        onClick={() => setPhotoModalId(item.id)}
                      >
                        {photoCount > 0
                          ? `Фото (${photoCount})${selectedCount > 0 ? ` · ♥ ${selectedCount}` : ''}`
                          : '+ Загрузить фото'}
                      </button>
                    </td>
                    <td data-label="Действия">
                      <button
                        className="lf-inline-link lf-inline-link--danger"
                        type="button"
                        onClick={() => removeBooking(item)}
                      >
                        Удалить
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {activeBooking && (() => {
        const navList = filtered.some((b) => b.id === activeBooking.id) ? filtered : bookings;
        const currentModalIdx = navList.findIndex((b) => b.id === activeBooking.id);
        const prevBooking = currentModalIdx > 0 ? navList[currentModalIdx - 1] : null;
        const nextBooking = currentModalIdx >= 0 && currentModalIdx < navList.length - 1 ? navList[currentModalIdx + 1] : null;
        const rawPhotos = activeBooking.photos || [];
        const retouchCount = rawPhotos.filter((p) => p.is_selected).length;
        const visiblePhotos = onlyRetouch ? rawPhotos.filter((p) => p.is_selected) : rawPhotos;
        const sortedPhotos = [...visiblePhotos].sort((a, b) => {
          const nameA = String(a.original_name || '').toLowerCase();
          const nameB = String(b.original_name || '').toLowerCase();
          const selA = a.is_selected ? 1 : 0;
          const selB = b.is_selected ? 1 : 0;
          if (photoSort === 'name-desc') {
            return nameB.localeCompare(nameA, 'ru', { numeric: true, sensitivity: 'base' });
          }
          if (photoSort === 'retouch-first') {
            if (selB !== selA) return selB - selA;
            return nameA.localeCompare(nameB, 'ru', { numeric: true, sensitivity: 'base' });
          }
          if (photoSort === 'no-retouch-first') {
            if (selA !== selB) return selA - selB;
            return nameA.localeCompare(nameB, 'ru', { numeric: true, sensitivity: 'base' });
          }
          return nameA.localeCompare(nameB, 'ru', { numeric: true, sensitivity: 'base' });
        });

        return (
          <div
            className="lf-modal-backdrop"
            role="presentation"
            onMouseDown={(e) => { if (e.target === e.currentTarget) setPhotoModalId(null); }}
          >
            <div className="lf-dialog lf-delivery-modal" role="dialog" aria-modal="true" aria-labelledby="delivery-modal-title">
              <button className="lf-modal-close" type="button" aria-label="Закрыть" onClick={() => { setPhotoModalId(null); setOnlyRetouch(false); }}>×</button>
              <div className="lf-delivery-modal__nav">
                <p className="lf-eyebrow" style={{ marginBottom: 0 }}>
                  ПЕРЕДАЧА ГОТОВЫХ ФОТОГРАФИЙ{currentModalIdx >= 0 ? ` · ${currentModalIdx + 1} из ${navList.length}` : ''}
                </p>
                <div className="lf-delivery-modal__switcher">
                  <button
                    className="lf-btn lf-btn--outline lf-btn--sm"
                    type="button"
                    disabled={!prevBooking}
                    onClick={() => prevBooking && setPhotoModalId(prevBooking.id)}
                    title={prevBooking ? `Заявка #${prevBooking.id}` : 'Это первая заявка'}
                  >
                    ← Предыдущая
                  </button>
                  <button
                    className="lf-btn lf-btn--outline lf-btn--sm"
                    type="button"
                    disabled={!nextBooking}
                    onClick={() => nextBooking && setPhotoModalId(nextBooking.id)}
                    title={nextBooking ? `Заявка #${nextBooking.id}` : 'Это последняя заявка'}
                  >
                    Следующая →
                  </button>
                </div>
              </div>
              <h2 className="lf-auth-modal__title" id="delivery-modal-title">
                Заявка #{activeBooking.id} · {activeBooking.first_name || activeBooking.name}
              </h2>
              <p className="lf-auth-modal__sub">
                {activeBooking.service || 'Фотосъёмка'}
                {activeBooking.preferred_date ? ` · ${formatIsoDateShort(activeBooking.preferred_date)}` : ''}
                {' · '}На ретушь выбрано:{' '}
                <strong>{retouchCount}</strong> из {rawPhotos.length}
              </p>

              <label className="lf-dropzone" style={{ marginBottom: '18px' }}>
                <input
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,image/webp,image/avif"
                  disabled={uploading}
                  onChange={(e) => {
                    uploadPhotos(activeBooking.id, e.target.files);
                    e.target.value = '';
                  }}
                />
                <span className="lf-dropzone__title">
                  {uploading && uploadProgress
                    ? `Загружаем фотографии: ${uploadProgress.percent}% (${uploadProgress.done} из ${uploadProgress.total})`
                    : '↑ Выбрать фотографии для клиента (можно сразу много)'}
                </span>
                <span className="lf-dropzone__hint">JPG, PNG, WebP или AVIF · до 12 МБ на файл · загрузка пачками по 4 фото</span>
                {uploadProgress && (
                  <div className="lf-upload-progress" role="progressbar" aria-valuenow={uploadProgress.percent} aria-valuemin={0} aria-valuemax={100}>
                    <div className="lf-upload-progress__fill" style={{ width: `${uploadProgress.percent}%` }} />
                  </div>
                )}
              </label>

              {rawPhotos.length > 0 && (
                <div className="lf-delivery-toolbar">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                    <span className="lf-muted">Всего кадров: {rawPhotos.length}</span>
                    {retouchCount > 0 && (
                      <button
                        type="button"
                        className={`lf-btn lf-btn--sm ${onlyRetouch ? 'lf-btn--primary' : 'lf-btn--outline'}`}
                        onClick={() => setOnlyRetouch((v) => !v)}
                      >
                        {onlyRetouch ? `♥ Показаны на ретушь (${retouchCount})` : `♥ Только на ретушь (${retouchCount})`}
                      </button>
                    )}
                  </div>
                  <label className="lf-delivery-sort">
                    <span>Сортировка:</span>
                    <select
                      className="lf-select lf-select--sm"
                      value={photoSort}
                      onChange={(e) => setPhotoSort(e.target.value)}
                      aria-label="Сортировка фотографий"
                    >
                      <option value="name-asc">По названию (А → Я)</option>
                      <option value="name-desc">По названию (Я → А)</option>
                      <option value="retouch-first">Сначала на ретушь</option>
                      <option value="no-retouch-first">Сначала без ретуши</option>
                    </select>
                  </label>
                </div>
              )}

              {!sortedPhotos.length ? (
                <p className="lf-empty">
                  {onlyRetouch
                    ? 'Клиент пока не отметил кадры на ретушь.'
                    : 'К этой заявке ещё не загружено ни одной фотографии.'}
                </p>
              ) : (
                <div className="lf-delivery-grid">
                  {sortedPhotos.map((photo, idx) => {
                    const fileLabel = photo.original_name || `photo-${idx + 1}.webp`;
                    return (
                      <div
                        className={`lf-delivery-card${photo.is_selected ? ' lf-delivery-card--selected' : ''}`}
                        key={photo.id}
                      >
                        <div className="lf-delivery-thumb">
                          <button
                            type="button"
                            className="lf-delivery-thumb__open"
                            onClick={() => {
                              setLightboxItems(sortedPhotos);
                              setLightboxIndex(idx);
                            }}
                            aria-label={`Открыть ${fileLabel} на весь экран`}
                          >
                            <ProtectedImage
                              src={photo.thumb_url || `/bookings/${activeBooking.id}/photos/${photo.id}/file?variant=thumb`}
                              alt={fileLabel}
                              loading="lazy"
                            />
                          </button>
                          {photo.is_selected && (
                            <span className="lf-delivery-thumb__picked" title="Выбрано клиентом на ретушь">♥ На ретуши</span>
                          )}
                          <button
                            type="button"
                            className="lf-delivery-thumb__del"
                            aria-label="Удалить фото"
                            onClick={() => deletePhoto(activeBooking.id, photo.id)}
                          >
                            ×
                          </button>
                        </div>
                        <div className="lf-delivery-card__caption" title={fileLabel}>
                          <span className="lf-delivery-card__name">{fileLabel}</span>
                          <span className={`lf-delivery-card__badge${photo.is_selected ? ' lf-delivery-card__badge--retouch' : ''}`}>
                            {photo.is_selected ? 'Ретушь' : 'Без ретуши'}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        );
      })()}

      <PhotoLightbox
        items={lightboxItems}
        index={lightboxIndex}
        onClose={() => { setLightboxIndex(-1); setLightboxItems([]); }}
        onChangeIndex={setLightboxIndex}
      />
    </section>
  );
}
