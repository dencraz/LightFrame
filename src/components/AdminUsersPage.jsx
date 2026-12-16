import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../api.js';
import useModalBehavior from '../useModalBehavior.js';
import Header from './Header.jsx';
import AdminPortfolioManager from './AdminPortfolioManager.jsx';
import AdminSiteEditor from './AdminSiteEditor.jsx';
import AdminServicesManager from './AdminServicesManager.jsx';
import AdminBookingsManager from './AdminBookingsManager.jsx';
import AdminBackupsManager from './AdminBackupsManager.jsx';
import AdminReviewsManager from './AdminReviewsManager.jsx';
import { todayIsoLocal } from '../utils/formatDate.js';

const emptyForm = { name: '', email: '', phone: '', password: '', role: 'client', is_active: true };

const TAB_META = {
  users: { title: 'Пользователи', sub: 'Учётные записи, роли и доступ к сайту.' },
  photos: { title: 'Портфолио', sub: 'Управление фотосериями и карточками портфолио.' },
  site: { title: 'Редактор сайта', sub: 'Выбирайте область на схеме и редактируйте её содержимое.' },
  services: { title: 'Услуги', sub: 'Каталог съёмок и порядок их отображения на сайте.' },
  bookings: { title: 'Заявки на съёмку', sub: 'Все поступившие заявки с сайта, передача фото, архив и экспорт.' },
  reviews: { title: 'Отзывы клиентов', sub: 'Проверка и публикация отзывов после завершённых съёмок.' },
  backups: { title: 'Резервные копии', sub: 'Раздельные сжатые ZIP-архивы сайта (backups/site/) и базы данных (backups/db/).' },
};

export default function AdminUsersPage({ user, onLogout, theme, onThemeToggle }) {
  const [activeTab, setActiveTab] = useState('users');
  const [users, setUsers] = useState([]);
  const [bookingsSummary, setBookingsSummary] = useState([]);
  const [reviewsSummary, setReviewsSummary] = useState([]);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

  const loadSummaryCounts = useCallback(async () => {
    try {
      const [bookingsRes, reviewsRes] = await Promise.all([
        apiRequest('/bookings'),
        apiRequest('/admin/reviews'),
      ]);
      if (bookingsRes.response.ok && Array.isArray(bookingsRes.data)) {
        setBookingsSummary(bookingsRes.data);
      }
      if (reviewsRes.response.ok && Array.isArray(reviewsRes.data)) {
        setReviewsSummary(reviewsRes.data);
      }
    } catch {
      // Summary counters are non-blocking
    }
  }, []);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { response, data } = await apiRequest('/users');
      if (!response.ok) setError(data.message || 'Не удалось загрузить пользователей');
      else setUsers(data);
    } catch {
      setError('API недоступен. Запустите MySQL и npm run start:dev.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user?.role === 'admin') {
      loadUsers();
      loadSummaryCounts();
    } else {
      setLoading(false);
    }
  }, [user?.role, loadUsers, loadSummaryCounts]);

  // Refresh counters when switching tabs so badges reflect changes made in Bookings/Reviews managers
  useEffect(() => {
    if (user?.role === 'admin') {
      loadSummaryCounts();
    }
  }, [activeTab, user?.role, loadSummaryCounts]);

  const beginCreate = () => { setEditing(null); setCreating(true); setForm({ ...emptyForm }); setError(''); };
  const beginEdit = (item) => {
    setCreating(false);
    setEditing(item.user_id);
    setForm({
      name: item.name || '',
      email: item.email || '',
      phone: item.phone || '',
      password: '',
      role: item.role,
      is_active: Boolean(item.is_active),
    });
    setError('');
  };
  const closeEditor = () => { setEditing(null); setCreating(false); setForm({ ...emptyForm }); };
  useModalBehavior(editing !== null || creating, closeEditor);

  const updateField = (event) => {
    const { name, value, type, checked } = event.target;
    setForm((current) => ({ ...current, [name]: type === 'checkbox' ? checked : value }));
  };

  const saveUser = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    const payload = { ...form };
    if (editing && !payload.password) delete payload.password;
    try {
      const { response, data } = await apiRequest(editing ? `/users/${editing}` : '/users', {
        method: editing ? 'PUT' : 'POST',
        body: JSON.stringify(payload),
      });
      if (!response.ok) { setError(data.message || 'Не удалось сохранить пользователя'); return; }
      if (editing) setUsers((items) => items.map((item) => (item.user_id === editing ? data : item)));
      else setUsers((items) => [...items, data].sort((a, b) => a.user_id - b.user_id));
      closeEditor();
    } catch {
      setError('API недоступен. Запустите MySQL и npm run start:dev.');
    } finally {
      setSaving(false);
    }
  };

  const removeUser = async (item) => {
    if (!window.confirm(`Удалить пользователя «${item.name}» (#${item.user_id})?`)) return;
    setError('');
    try {
      const { response, data } = await apiRequest(`/users/${item.user_id}`, { method: 'DELETE' });
      if (!response.ok) { setError(data.message || 'Не удалось удалить пользователя'); return; }
      setUsers((items) => items.filter((userItem) => userItem.user_id !== item.user_id));
    } catch {
      setError('API недоступен.');
    }
  };

  const query = search.trim().toLowerCase();
  const filteredUsers = users.filter((item) => {
    if (roleFilter !== 'all' && item.role !== roleFilter) return false;
    if (!query) return true;
    return `${item.name || ''} ${item.email || ''} ${item.phone || ''}`.toLowerCase().includes(query);
  });

  // Summary metrics
  const newBookingsCount = bookingsSummary.filter((b) => b.status === 'new').length;
  const todayIso = todayIsoLocal();
  const upcomingShootsCount = bookingsSummary.filter(
    (b) => (b.status === 'new' || b.status === 'in_progress') && b.preferred_date && b.preferred_date >= todayIso
  ).length;
  const pendingReviewsCount = reviewsSummary.filter((r) => r.status === 'pending').length;
  const clientsCount = users.filter((u) => u.role === 'client').length;

  const tabBadges = {
    bookings: newBookingsCount,
    reviews: pendingReviewsCount,
  };

  const meta = TAB_META[activeTab];

  return (
    <div className="lf-page">
      <Header theme={theme} onThemeToggle={onThemeToggle} user={user} isHome={false} />

      <main className="lf-container lf-admin">
        <div className="lf-admin__head">
          <div>
            <p className="lf-eyebrow">ПАНЕЛЬ АДМИНИСТРАТОРА</p>
            <h1 className="lf-admin__title">{meta.title}</h1>
            <p className="lf-admin__sub">{meta.sub}</p>
          </div>
          {user?.role === 'admin' && activeTab === 'users' && (
            <button className="lf-btn lf-btn--primary" type="button" onClick={beginCreate}>
              + Добавить пользователя
            </button>
          )}
        </div>

        {user?.role === 'admin' && (
          <>
            <section className="lf-admin-summary" aria-label="Сводка по сайту">
              <button
                type="button"
                className={`lf-admin-stat${newBookingsCount > 0 ? ' lf-admin-stat--alert' : ''}`}
                onClick={() => setActiveTab('bookings')}
              >
                <span className="lf-admin-stat__label">Новые заявки</span>
                <strong className="lf-admin-stat__value">{newBookingsCount}</strong>
                <span className="lf-admin-stat__hint">
                  {newBookingsCount > 0 ? 'Ожидают ответа →' : 'Необработанных нет'}
                </span>
              </button>

              <button
                type="button"
                className="lf-admin-stat"
                onClick={() => setActiveTab('bookings')}
              >
                <span className="lf-admin-stat__label">Ближайшие съёмки</span>
                <strong className="lf-admin-stat__value">{upcomingShootsCount}</strong>
                <span className="lf-admin-stat__hint">Запланировано с датой</span>
              </button>

              <button
                type="button"
                className={`lf-admin-stat${pendingReviewsCount > 0 ? ' lf-admin-stat--alert' : ''}`}
                onClick={() => setActiveTab('reviews')}
              >
                <span className="lf-admin-stat__label">Отзывы на модерации</span>
                <strong className="lf-admin-stat__value">{pendingReviewsCount}</strong>
                <span className="lf-admin-stat__hint">
                  {pendingReviewsCount > 0 ? 'Проверить отзывы →' : 'Все проверены'}
                </span>
              </button>

              <button
                type="button"
                className="lf-admin-stat"
                onClick={() => { setActiveTab('users'); setRoleFilter('client'); }}
              >
                <span className="lf-admin-stat__label">Всего клиентов</span>
                <strong className="lf-admin-stat__value">{clientsCount}</strong>
                <span className="lf-admin-stat__hint">Всего аккаунтов: {users.length}</span>
              </button>
            </section>

            <nav className="lf-admin-tabs" aria-label="Разделы админ-панели">
              {[
                ['users', 'Пользователи'],
                ['photos', 'Портфолио'],
                ['site', 'Редактор сайта'],
                ['services', 'Услуги'],
                ['bookings', 'Заявки'],
                ['reviews', 'Отзывы'],
                ['backups', 'Бэкапы'],
              ].map(([id, label]) => {
                const badgeCount = tabBadges[id] || 0;
                return (
                  <button
                    key={id}
                    type="button"
                    className={`lf-admin-tab${activeTab === id ? ' lf-admin-tab--active' : ''}`}
                    onClick={() => setActiveTab(id)}
                  >
                    <span>{label}</span>
                    {badgeCount > 0 && (
                      <span className="lf-admin-tab__badge" aria-label={`Необработанных: ${badgeCount}`}>
                        {badgeCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </>
        )}

        {user?.role !== 'admin' ? (
          <section className="lf-card">
            <h2 className="lf-card__title">Доступ ограничен</h2>
            <p className="lf-card__sub">
              {user ? 'Эта страница доступна только администратору.' : 'Войдите в аккаунт администратора на главной странице.'}
            </p>
          </section>
        ) : activeTab === 'photos' ? (
          <AdminPortfolioManager />
        ) : activeTab === 'site' ? (
          <AdminSiteEditor />
        ) : activeTab === 'services' ? (
          <AdminServicesManager />
        ) : activeTab === 'bookings' ? (
          <AdminBookingsManager />
        ) : activeTab === 'reviews' ? (
          <AdminReviewsManager />
        ) : activeTab === 'backups' ? (
          <AdminBackupsManager />
        ) : (
          <>
            {error && <p className="lf-alert lf-alert--error" role="alert">{error}</p>}

            <div className="lf-admin-toolbar">
              <div className="lf-admin-toolbar__filters">
                <input
                  className="lf-input lf-input--compact"
                  type="search"
                  placeholder="Поиск по имени, email или телефону"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                <select className="lf-select" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} aria-label="Фильтр по роли">
                  <option value="all">Все роли</option>
                  <option value="client">Клиенты</option>
                  <option value="admin">Администраторы</option>
                </select>
              </div>
              <div className="lf-admin-toolbar__right">
                <span className="lf-muted">{loading ? 'Загрузка…' : `${filteredUsers.length} пользователей`}</span>
                <button className="lf-btn lf-btn--outline lf-btn--sm" type="button" onClick={loadUsers}>Обновить</button>
              </div>
            </div>

            <div className="lf-table-wrap">
              <table className="lf-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>ПОЛЬЗОВАТЕЛЬ</th>
                    <th>ТЕЛЕФОН</th>
                    <th>РОЛЬ</th>
                    <th>СТАТУС</th>
                    <th>РЕГИСТРАЦИЯ</th>
                    <th>ДЕЙСТВИЯ</th>
                  </tr>
                </thead>
                <tbody>
                  {!loading && filteredUsers.length === 0 ? (
                    <tr><td colSpan="7" className="lf-table__empty">Пользователи не найдены.</td></tr>
                  ) : (
                    filteredUsers.map((item) => (
                      <tr key={item.user_id}>
                        <td data-label="ID" className="lf-muted">#{item.user_id}</td>
                        <td data-label="Пользователь">
                          <strong className="lf-table__name">{item.name}</strong>
                          <span className="lf-table__email">{item.email}</span>
                        </td>
                        <td data-label="Телефон">{item.phone || '—'}</td>
                        <td data-label="Роль">{item.role === 'admin' ? 'Администратор' : 'Клиент'}</td>
                        <td data-label="Статус">
                          <span className={`lf-status${item.is_active ? '' : ' lf-status--inactive'}`}>
                            {item.is_active ? 'Активен' : 'Заблокирован'}
                          </span>
                        </td>
                        <td data-label="Регистрация">{formatDate(item.created_at)}</td>
                        <td data-label="Действия">
                          <div className="lf-table__actions">
                            <button className="lf-inline-link" type="button" onClick={() => beginEdit(item)}>Изменить</button>
                            <button className="lf-inline-link lf-inline-link--danger" type="button" onClick={() => removeUser(item)}>Удалить</button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <p className="lf-admin__footer-note">
              Показаны {filteredUsers.length} из {users.length} пользователей
            </p>
          </>
        )}
      </main>

      {(editing !== null || creating) && (
        <div className="lf-modal-backdrop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) closeEditor(); }}>
          <div className="lf-dialog" role="dialog" aria-modal="true" aria-labelledby="admin-user-form-title">
            <button className="lf-modal-close" type="button" aria-label="Закрыть" onClick={closeEditor}>×</button>
            <form className="lf-form" onSubmit={saveUser}>
              <h2 className="lf-auth-modal__title" id="admin-user-form-title">
                {editing ? 'Изменить пользователя' : 'Новый пользователь'}
              </h2>
              <label className="lf-field">
                <span>Имя</span>
                <input className="lf-input" name="name" value={form.name} onChange={updateField} minLength="2" maxLength="100" required />
              </label>
              <label className="lf-field">
                <span>Email</span>
                <input className="lf-input" name="email" type="email" value={form.email} onChange={updateField} required />
              </label>
              <label className="lf-field">
                <span>Телефон</span>
                <input className="lf-input" name="phone" type="tel" value={form.phone} onChange={updateField} maxLength="20" />
              </label>
              <label className="lf-field">
                <span>{editing ? 'Новый пароль (оставьте пустым, чтобы не менять)' : 'Пароль'}</span>
                <input className="lf-input" name="password" type="password" value={form.password} onChange={updateField} minLength="6" required={!editing} autoComplete="new-password" />
              </label>
              <label className="lf-field">
                <span>Роль</span>
                <select className="lf-select lf-select--full" name="role" value={form.role} onChange={updateField}>
                  <option value="client">Клиент</option>
                  <option value="admin">Администратор</option>
                </select>
              </label>
              <label className="lf-check">
                <input type="checkbox" name="is_active" checked={form.is_active} onChange={updateField} />
                <span>Аккаунт активен</span>
              </label>
              {error && <p className="lf-alert lf-alert--error" role="alert">{error}</p>}
              <div className="lf-form-actions">
                <button className="lf-btn lf-btn--primary" type="submit" disabled={saving}>
                  {saving ? 'Сохранение…' : 'Сохранить'}
                </button>
                <button className="lf-btn lf-btn--outline" type="button" onClick={closeEditor}>Отмена</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function formatDate(value) {
  return value ? new Date(value).toLocaleDateString('ru-RU') : '—';
}
