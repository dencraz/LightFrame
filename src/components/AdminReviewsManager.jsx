import { useEffect, useState } from 'react';
import { apiRequest } from '../api.js';
import { formatDateShort } from '../utils/formatDate.js';

const REVIEW_STATUS_LABELS = {
  pending: 'На проверке',
  approved: 'Опубликован',
  rejected: 'Отклонён',
};

export default function AdminReviewsManager() {
  const [reviews, setReviews] = useState([]);
  const [filter, setFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busyId, setBusyId] = useState(null);

  const loadReviews = async () => {
    setLoading(true);
    setError('');
    try {
      const { response, data } = await apiRequest('/admin/reviews');
      if (!response.ok) throw new Error(data.message || 'Не удалось загрузить отзывы.');
      setReviews(Array.isArray(data) ? data : []);
    } catch (cause) {
      setError(cause.message || 'Ошибка загрузки отзывов.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadReviews(); }, []);

  const setReviewStatus = async (id, nextStatus) => {
    if (busyId === id) return;
    setBusyId(id);
    setError('');
    setNotice('');
    try {
      const { response, data } = await apiRequest(`/admin/reviews/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      if (!response.ok) throw new Error(data.message || 'Не удалось обновить статус отзыва.');
      setReviews((prev) => prev.map((r) => (r.id === id ? { ...r, ...data.review } : r)));
      setNotice(
        nextStatus === 'approved'
          ? `Отзыв #${id} одобрен и появится в блоке «Отзывы» на главной.`
          : nextStatus === 'rejected'
          ? `Отзыв #${id} отклонён.`
          : `Отзыв #${id} возвращён на проверку.`
      );
    } catch (cause) {
      setError(cause.message);
    } finally {
      setBusyId(null);
    }
  };

  const deleteReview = async (item) => {
    if (busyId === item.id) return;
    if (!window.confirm(`Удалить отзыв #${item.id} от «${item.author_name}»?`)) return;
    setBusyId(item.id);
    setError('');
    setNotice('');
    try {
      const { response, data } = await apiRequest(`/admin/reviews/${item.id}`, { method: 'DELETE' });
      if (!response.ok) throw new Error(data.message || 'Не удалось удалить отзыв.');
      setReviews((prev) => prev.filter((r) => r.id !== item.id));
      setNotice(`Отзыв #${item.id} удалён.`);
    } catch (cause) {
      setError(cause.message);
    } finally {
      setBusyId(null);
    }
  };

  const pendingCount = reviews.filter((r) => r.status === 'pending').length;
  const filtered = reviews.filter((r) => (filter === 'all' ? true : r.status === filter));

  return (
    <section>
      {error && <p className="lf-alert lf-alert--error" role="alert">{error}</p>}
      {notice && <p className="lf-alert lf-alert--success" role="status">{notice}</p>}

      <div className="lf-admin-toolbar">
        <div className="lf-admin-toolbar__filters">
          <select
            className="lf-select"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            aria-label="Фильтр отзывов по статусу"
          >
            <option value="all">Все отзывы ({reviews.length})</option>
            <option value="pending">На проверке ({pendingCount})</option>
            <option value="approved">Опубликованные</option>
            <option value="rejected">Отклонённые</option>
          </select>
        </div>
        <div className="lf-admin-toolbar__right">
          <span className="lf-muted">{loading ? 'Загрузка…' : `${filtered.length} отзывов`}</span>
          <button className="lf-btn lf-btn--outline lf-btn--sm" type="button" onClick={loadReviews}>Обновить</button>
        </div>
      </div>

      <div className="lf-table-wrap">
        <table className="lf-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>КЛИЕНТ И СЪЁМКА</th>
              <th>ОЦЕНКА</th>
              <th>ТЕКСТ ОТЗЫВА</th>
              <th>СТАТУС</th>
              <th>МОДЕРАЦИЯ</th>
            </tr>
          </thead>
          <tbody>
            {!loading && filtered.length === 0 ? (
              <tr><td colSpan="6" className="lf-table__empty">Отзывов пока нет.</td></tr>
            ) : (
              filtered.map((item) => (
                <tr key={item.id}>
                  <td data-label="ID" className="lf-muted">
                    #{item.id}
                    <span className="lf-table__email">{formatDateShort(item.created_at)}</span>
                  </td>
                  <td data-label="Клиент">
                    <strong className="lf-table__name">{item.author_name}</strong>
                    <span className="lf-table__email">
                      Заявка #{item.booking_id}{item.service_title ? ` · ${item.service_title}` : ''}
                    </span>
                  </td>
                  <td data-label="Оценка">
                    <span className="lf-review-stars">{'★'.repeat(item.rating)}{'☆'.repeat(5 - item.rating)}</span>
                  </td>
                  <td data-label="Отзыв">
                    <p className="lf-admin-review-text">{item.comment_text}</p>
                  </td>
                  <td data-label="Статус">
                    <span className={`lf-rbadge lf-rbadge--${item.status}`}>
                      {REVIEW_STATUS_LABELS[item.status] || item.status}
                    </span>
                  </td>
                  <td data-label="Модерация">
                    <div className="lf-admin-review-actions">
                      {item.status !== 'approved' && (
                        <button
                          className="lf-btn lf-btn--primary lf-btn--sm"
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() => setReviewStatus(item.id, 'approved')}
                        >
                          Одобрить
                        </button>
                      )}
                      {item.status !== 'rejected' && (
                        <button
                          className="lf-btn lf-btn--outline lf-btn--sm"
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() => setReviewStatus(item.id, 'rejected')}
                        >
                          Отклонить
                        </button>
                      )}
                      <button
                        className="lf-inline-link lf-inline-link--danger"
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => deleteReview(item)}
                      >
                        Удалить
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
