import { useEffect, useRef, useState } from 'react';
import { apiRequest } from '../api.js';
import Header from './Header.jsx';
import PhotoLightbox from './PhotoLightbox.jsx';
import ProtectedImage from './ProtectedImage.jsx';
import { formatDateShort, formatIsoDateLong } from '../utils/formatDate.js';

const tabs = [
  ['profile', '01', 'Мой профиль', 'Личные данные и настройки вашего аккаунта.'],
  ['security', '02', 'Безопасность', 'Управляйте паролем и защитой аккаунта.'],
  ['favorites', '03', 'Избранное', 'Любимые фотографии и услуги в одном месте.'],
  ['bookings', '04', 'Мои заявки и фото', 'Статус ваших съёмок и готовые фотографии для скачивания.'],
];

export default function ProfilePage({ user, onUserUpdated, onLogout, theme, onThemeToggle }) {
  const [profile, setProfile] = useState(null);
  const [favorites, setFavorites] = useState([]);
  const [myBookings, setMyBookings] = useState([]);
  const [myReviews, setMyReviews] = useState([]);
  const [reviewFormBookingId, setReviewFormBookingId] = useState(null);
  const [editingReviewId, setEditingReviewId] = useState(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewText, setReviewText] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [downloadingId, setDownloadingId] = useState(null);
  const [cancellingId, setCancellingId] = useState(null);
  const [lightboxState, setLightboxState] = useState({ bookingId: null, items: [], index: -1 });
  const [message, setMessage] = useState('Загрузка профиля...');
  const [isError, setIsError] = useState(false);
  const getInitialTab = () => {
    try {
      const tabParam = new URLSearchParams(window.location.search).get('tab');
      if (tabParam && tabs.some(([key]) => key === tabParam)) return tabParam;
    } catch {}
    return 'profile';
  };
  const [activeTab, setActiveTab] = useState(getInitialTab);

  useEffect(() => {
    const onPopState = () => setActiveTab(getInitialTab());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [preview, setPreview] = useState('');
  const [favoriteSort, setFavoriteSort] = useState('newest');
  const avatarInputRef = useRef(null);
  const userId = user?.id ?? user?.user_id;

  useEffect(() => () => { if (preview.startsWith('blob:')) URL.revokeObjectURL(preview); }, [preview]);

  useEffect(() => {
    if (!userId) { window.location.replace('/'); return undefined; }
    let cancelled = false;
    apiRequest(`/users/${userId}`)
      .then(async ({ response, data }) => {
        if (cancelled) return;
        if ([401, 403, 404].includes(response.status)) {
          window.localStorage.removeItem('lf_token');
          window.localStorage.removeItem('lf_user');
          window.location.replace('/');
          return;
        }
        if (!response.ok) { setIsError(true); setMessage(data.message || 'Не удалось загрузить профиль.'); return; }
        setProfile(data);
        const [favResult, bookResult, revResult] = await Promise.all([
          apiRequest('/favorites'),
          apiRequest('/my-bookings'),
          apiRequest('/my-reviews'),
        ]);
        if (!cancelled && favResult.response.ok) setFavorites(favResult.data);
        if (!cancelled && bookResult.response.ok && Array.isArray(bookResult.data)) setMyBookings(bookResult.data);
        if (!cancelled && revResult.response.ok && Array.isArray(revResult.data)) setMyReviews(revResult.data);
        if (!cancelled) { setIsError(false); setMessage(''); }
      })
      .catch(() => { if (!cancelled) { setIsError(true); console.error('[LightFrame Profile] Ошибка загрузки профиля');
      setMessage('Технические неполадки. Повторите попытку позже.'); } });
    return () => { cancelled = true; };
  }, [userId]);

  const saveProfile = async (event) => {
    event.preventDefault();
    setSaving(true);
    setMessage('');
    setIsError(false);
    const form = new FormData(event.currentTarget);
    form.set('nickname', String(form.get('nickname') || '').replace(/^@/, ''));
    const digits = String(form.get('phone') || '').replace(/\D/g, '');
    const tail = digits.length === 11 && /^[78]/.test(digits) ? digits.slice(1) : digits;
    form.set('phone', tail ? `+7${tail}` : '');
    try {
      const { response, data } = await apiRequest(`/users/${userId}/profile`, { method: 'PUT', body: form });
      if (!response.ok) { setIsError(true); setMessage(data.message || 'Не удалось сохранить профиль.'); return; }
      const freshAvatarUrl = data.avatar_url ? `${data.avatar_url}?t=${Date.now()}` : '';
      setProfile({ ...data, avatar_url: freshAvatarUrl });
      setPreview('');
      setEditing(false);
      onUserUpdated?.({
        ...user,
        id: userId,
        name: data.name,
        first_name: data.first_name,
        surname: data.surname,
        nickname: data.nickname,
        avatar_url: freshAvatarUrl,
      });
      setMessage('Изменения сохранены.');
    } catch {
      setIsError(true);
      console.error('[LightFrame Profile] Ошибка сохранения');
      setMessage('Технические неполадки. Повторите попытку позже.');
    } finally {
      setSaving(false);
    }
  };

  const quickUploadAvatar = async (event) => {
    const file = event.target.files?.[0];
    if (!file || !profile) return;
    setSaving(true);
    setMessage('');
    setIsError(false);
    const form = new FormData();
    form.set('first_name', profile.first_name || profile.name || 'Имя');
    form.set('surname', profile.surname || 'Фамилия');
    form.set('nickname', profile.nickname || `user${userId}`);
    form.set('phone', profile.phone || '');
    form.set('avatar', file);
    try {
      const { response, data } = await apiRequest(`/users/${userId}/profile`, { method: 'PUT', body: form });
      if (!response.ok) { setIsError(true); setMessage(data.message || 'Не удалось обновить фото.'); return; }
      const freshUrl = data.avatar_url ? `${data.avatar_url}?t=${Date.now()}` : '';
      setProfile({ ...data, avatar_url: freshUrl });
      onUserUpdated?.({ ...user, id: userId, avatar_url: freshUrl });
      setMessage('Фотография профиля обновлена.');
    } catch {
      setIsError(true);
      console.error('[LightFrame Profile] Ошибка сохранения');
      setMessage('Технические неполадки. Повторите попытку позже.');
    } finally {
      setSaving(false);
    }
  };

  const changePassword = async (event) => {
    event.preventDefault();
    setSaving(true);
    setMessage('');
    setIsError(false);
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    try {
      const { response, data } = await apiRequest(`/users/${userId}/password`, {
        method: 'PUT',
        body: JSON.stringify(Object.fromEntries(form)),
      });
      if (!response.ok) { setIsError(true); setMessage(data.message || 'Не удалось изменить пароль.'); return; }
      formElement.reset();
      setMessage(data.message || 'Пароль успешно обновлён.');
    } catch {
      setIsError(true);
      console.error('[LightFrame Profile] Ошибка сохранения');
      setMessage('Технические неполадки. Повторите попытку позже.');
    } finally {
      setSaving(false);
    }
  };

  const removeFavorite = async (item) => {
    const { response, data } = await apiRequest(`/favorites/${item.item_type}/${item.item_id}`, { method: 'DELETE' });
    if (response.ok) {
      setFavorites((rows) => rows.filter((row) => !(row.item_type === item.item_type && row.item_id === item.item_id)));
    } else {
      setIsError(true);
      setMessage(data.message || 'Не удалось изменить избранное.');
    }
  };

  const handleCancelBooking = async (booking) => {
    if (!window.confirm(`Отменить заявку #${booking.id}? Выбранная дата и время станут доступны другим клиентам.`)) return;
    setCancellingId(booking.id);
    setIsError(false);
    setMessage('');
    try {
      const { response, data } = await apiRequest(`/my-bookings/${booking.id}/cancel`, {
        method: 'PATCH',
      });
      if (!response.ok) {
        setIsError(true);
        setMessage(data.message || 'Не удалось отменить заявку.');
        return;
      }
      setMyBookings((prev) =>
        prev.map((item) => (item.id === booking.id ? { ...item, status: 'cancelled' } : item))
      );
      setMessage(data.message || `Заявка #${booking.id} отменена.`);
    } catch {
      setIsError(true);
      setMessage('Нет соединения с сервером.');
    } finally {
      setCancellingId(null);
    }
  };

  const applyPhotoSelection = (bookingId, photoId, confirmedVal) => {
    setMyBookings((prev) =>
      prev.map((b) =>
        b.id === bookingId
          ? {
              ...b,
              photos: (b.photos || []).map((p) =>
                p.id === photoId ? { ...p, is_selected: Boolean(confirmedVal) } : p
              ),
            }
          : b
      )
    );
    setLightboxState((prev) => {
      if (prev.bookingId !== bookingId || !Array.isArray(prev.items)) return prev;
      return {
        ...prev,
        items: prev.items.map((item) =>
          item && item.id === photoId ? { ...item, is_selected: Boolean(confirmedVal) } : item
        ),
      };
    });
  };

  const togglePhotoSelect = async (bookingId, photo) => {
    const prevVal = Boolean(photo.is_selected);
    const nextVal = !prevVal;
    setIsError(false);
    applyPhotoSelection(bookingId, photo.id, nextVal);

    try {
      const { response, data } = await apiRequest(`/bookings/${bookingId}/photos/${photo.id}/select`, {
        method: 'PATCH',
        body: JSON.stringify({ is_selected: nextVal }),
      });
      if (!response.ok) {
        applyPhotoSelection(bookingId, photo.id, prevVal);
        setIsError(true);
        setMessage(data.message || 'Не удалось сохранить выбор фото.');
        return;
      }
      const serverVal = typeof data?.is_selected === 'boolean' ? data.is_selected : nextVal;
      applyPhotoSelection(bookingId, photo.id, serverVal);
    } catch {
      applyPhotoSelection(bookingId, photo.id, prevVal);
      setIsError(true);
      setMessage('Ошибка сети при сохранении выбора фото.');
    }
  };

  const openReviewForm = (bookingId, existingRev = null) => {
    const isClosing = reviewFormBookingId === bookingId && (existingRev ? editingReviewId === existingRev.id : !editingReviewId);
    if (isClosing) {
      setReviewFormBookingId(null);
      setEditingReviewId(null);
      setReviewRating(5);
      setReviewText('');
    } else {
      setReviewFormBookingId(bookingId);
      setEditingReviewId(existingRev ? existingRev.id : null);
      setReviewRating(existingRev ? Number(existingRev.rating) || 5 : 5);
      setReviewText(existingRev ? String(existingRev.comment_text || '') : '');
    }
    setIsError(false);
    setMessage('');
  };

  const handleSubmitReview = async (e, bookingId) => {
    e.preventDefault();
    if (submittingReview) return;
    if (reviewText.trim().length < 6) {
      setIsError(true);
      setMessage('Напишите хотя бы пару слов в отзыве (не короче 6 символов).');
      return;
    }
    setSubmittingReview(true);
    setIsError(false);
    setMessage('');
    try {
      const isEdit = Boolean(editingReviewId);
      const { response, data } = await apiRequest(
        isEdit ? `/my-reviews/${editingReviewId}` : '/my-reviews',
        {
          method: isEdit ? 'PATCH' : 'POST',
          body: JSON.stringify({
            ...(isEdit ? {} : { booking_id: bookingId }),
            rating: reviewRating,
            text: reviewText.trim(),
          }),
        }
      );
      if (!response.ok) {
        setIsError(true);
        setMessage(data.message || 'Не удалось сохранить отзыв.');
        return;
      }
      if (data.review) {
        setMyReviews((prev) =>
          isEdit
            ? prev.map((r) => (Number(r.id) === Number(data.review.id) ? data.review : r))
            : [data.review, ...prev]
        );
      }
      setReviewFormBookingId(null);
      setEditingReviewId(null);
      setReviewText('');
      setReviewRating(5);
      setMessage(data.message || (isEdit ? 'Отзыв обновлён.' : 'Отзыв отправлен на модерацию.'));
    } catch {
      setIsError(true);
      console.error('[LightFrame Profile] Ошибка сети при отправке отзыва');
      setMessage('Технические неполадки при отправке отзыва. Повторите попытку позже.');
    } finally {
      setSubmittingReview(false);
    }
  };

  const avatar = preview || profile?.avatar_url;
  const triggerAuthDownload = async (url, fallbackFilename, key) => {
    setDownloadingId(key);
    setIsError(false);
    try {
      const res = await fetch(url, {
        credentials: 'include',
      });
      if (!res.ok) {
        setIsError(true);
        setMessage('Не удалось скачать файл. Попробуйте ещё раз.');
        return;
      }
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = fallbackFilename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 2000);
    } catch {
      setIsError(true);
      console.error('[LightFrame Profile] Ошибка сети при скачивании');
      setMessage('Технические неполадки при скачивании. Повторите попытку позже.');
    } finally {
      setDownloadingId(null);
    }
  };

  const BOOKING_STATUS_META = {
    new: { label: 'На рассмотрении', cls: 'lf-bstatus--new' },
    in_progress: { label: 'Подтверждена · В работе', cls: 'lf-bstatus--progress' },
    done: { label: 'Съёмка выполнена', cls: 'lf-bstatus--done' },
    cancelled: { label: 'Отменена', cls: 'lf-bstatus--cancelled' },
  };

  const currentTabMeta = tabs.find(([id]) => id === activeTab) || tabs[0];

  const sortedFavorites = [...favorites].sort((a, b) => {
    if (favoriteSort === 'title') return a.title.localeCompare(b.title, 'ru');
    const difference = new Date(b.created_at || 0) - new Date(a.created_at || 0);
    return favoriteSort === 'oldest' ? -difference : difference;
  });
  const favPhotos = sortedFavorites.filter((item) => item.item_type === 'portfolio');
  const favServices = sortedFavorites.filter((item) => item.item_type === 'service');

  return (
    <div className="lf-page">
      <Header theme={theme} onThemeToggle={onThemeToggle} user={user} isHome={false} />

      <div className="lf-cabinet">
        <aside className="lf-cabinet__sidebar">
          <p className="lf-cabinet__side-label">ЛИЧНЫЙ КАБИНЕТ</p>
          <nav className="lf-cabinet__nav" aria-label="Разделы личного кабинета">
            {tabs.map(([id, num, title]) => {
              const tabCount = id === 'favorites' ? favorites.length : id === 'bookings' ? myBookings.length : 0;
              return (
              <button
                key={id}
                type="button"
                className={`lf-cabinet__tab${activeTab === id ? ' lf-cabinet__tab--active' : ''}`}
                onClick={() => {
                  setActiveTab(id);
                  setMessage('');
                  setIsError(false);
                  setEditing(false);
                  try {
                    const nextUrl = id === 'profile' ? '/profile' : `/profile?tab=${encodeURIComponent(id)}`;
                    window.history.replaceState({}, '', nextUrl);
                  } catch {}
                }}
              >
                <span className="lf-cabinet__tab-num">{num}</span>
                <span className="lf-cabinet__tab-title">{title}</span>
                {tabCount > 0 && <span className="lf-cabinet__tab-count">{tabCount}</span>}
              </button>
              );
            })}
          </nav>

          <div className="lf-cabinet__side-footer">
            {profile?.role === 'admin' && (
              <a className="lf-cabinet__admin-link" href="/admin-users">
                Панель администратора <span>↗</span>
              </a>
            )}
            <button
              className="lf-cabinet__logout"
              type="button"
              onClick={() => {
                if (window.confirm('Вы уверены, что хотите выйти из аккаунта?')) {
                  onLogout?.();
                }
              }}
            >
              Выйти из аккаунта
            </button>
          </div>
        </aside>

        <main className="lf-cabinet__main">
          <header className="lf-cabinet__head">
            <p className="lf-eyebrow">АККАУНТ LIGHTFRAME</p>
            <h1 className="lf-cabinet__title">{currentTabMeta[2]}</h1>
            <p className="lf-cabinet__sub">{currentTabMeta[3]}</p>
          </header>

          {message && (
            <p className={`lf-alert ${isError ? 'lf-alert--error' : 'lf-alert--success'}`} role="status">
              {message}
            </p>
          )}

          {!profile ? null : activeTab === 'profile' ? (
            <div className="lf-cabinet__stack">
              <article className="lf-card lf-profile-hero">
                <div className="lf-profile-hero__left">
                  <div className="lf-profile-hero__avatar">
                    {avatar ? <img src={avatar} alt="Фото профиля" /> : <span>{(profile.first_name || profile.name || '?').charAt(0).toUpperCase()}</span>}
                  </div>
                  <div>
                    <h2 className="lf-profile-hero__name">{profile.first_name || profile.name} {profile.surname || ''}</h2>
                    <p className="lf-profile-hero__meta">@{profile.nickname} · {profile.email}</p>
                    <span className="lf-badge">{profile.role === 'admin' ? 'Администратор' : 'Клиент'}</span>
                  </div>
                </div>
                <div>
                  <input
                    ref={avatarInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/avif"
                    hidden
                    onChange={quickUploadAvatar}
                  />
                  <button
                    className="lf-inline-link"
                    type="button"
                    disabled={saving}
                    onClick={() => avatarInputRef.current?.click()}
                  >
                    Изменить фото ↗
                  </button>
                </div>
              </article>

              <article className="lf-card">
                <div className="lf-card__head">
                  <h2 className="lf-card__title">Личная информация</h2>
                  <button
                    type="button"
                    className="lf-btn lf-btn--outline lf-btn--sm"
                    onClick={() => { setEditing((v) => !v); setPreview(''); }}
                  >
                    {editing ? 'Отмена ×' : 'Изменить ↗'}
                  </button>
                </div>

                {editing ? (
                  <form className="lf-form lf-form--spaced" onSubmit={saveProfile}>
                    <div className="lf-form-grid-2">
                      <label className="lf-field">
                        <span>Имя</span>
                        <input className="lf-input" name="first_name" defaultValue={profile.first_name || ''} minLength="2" maxLength="80" required />
                      </label>
                      <label className="lf-field">
                        <span>Фамилия</span>
                        <input className="lf-input" name="surname" defaultValue={profile.surname || ''} minLength="2" maxLength="80" required />
                      </label>
                      <label className="lf-field">
                        <span>Никнейм</span>
                        <input className="lf-input" name="nickname" defaultValue={`@${profile.nickname || ''}`} minLength="3" maxLength="31" required />
                      </label>
                      <label className="lf-field">
                        <span>Телефон</span>
                        <input className="lf-input" name="phone" defaultValue={profile.phone || ''} placeholder="+7 (900) 000-00-00" />
                      </label>
                    </div>
                    <div className="lf-form-actions">
                      <button className="lf-btn lf-btn--primary" type="submit" disabled={saving}>
                        {saving ? 'Сохраняю…' : 'Сохранить изменения'}
                      </button>
                      <button className="lf-btn lf-btn--outline" type="button" onClick={() => setEditing(false)}>
                        Отмена
                      </button>
                    </div>
                  </form>
                ) : (
                  <dl className="lf-info-grid">
                    <div><dt>Имя</dt><dd>{profile.first_name || '—'}</dd></div>
                    <div><dt>Фамилия</dt><dd>{profile.surname || '—'}</dd></div>
                    <div><dt>Email</dt><dd>{profile.email}</dd></div>
                    <div><dt>Телефон</dt><dd>{profile.phone || 'Не указан'}</dd></div>
                    <div><dt>Никнейм</dt><dd>@{profile.nickname || '—'}</dd></div>
                    <div><dt>Дата регистрации</dt><dd>{formatDateShort(profile.created_at)}</dd></div>
                  </dl>
                )}
              </article>

              <article className="lf-card lf-card--row">
                <div>
                  <h2 className="lf-card__title">Защита аккаунта</h2>
                  <p className="lf-card__sub">Обновляйте пароль, чтобы ваши данные оставались в безопасности.</p>
                </div>
                <button className="lf-inline-link" type="button" onClick={() => setActiveTab('security')}>
                  Настроить →
                </button>
              </article>
            </div>
          ) : activeTab === 'security' ? (
            <div className="lf-security-grid">
              <article className="lf-card">
                <h2 className="lf-card__title">Смена пароля</h2>
                <p className="lf-card__sub">Для изменения введите текущий и новый пароль.</p>
                <form className="lf-form lf-form--spaced" onSubmit={changePassword}>
                  <label className="lf-field">
                    <span>Текущий пароль</span>
                    <input className="lf-input" type="password" name="current_password" placeholder="••••••••••••" autoComplete="current-password" required />
                  </label>
                  <label className="lf-field">
                    <span>Новый пароль</span>
                    <input className="lf-input" type="password" name="password" placeholder="Придумайте новый пароль" minLength="8" autoComplete="new-password" required />
                  </label>
                  <label className="lf-field">
                    <span>Повторите новый пароль</span>
                    <input className="lf-input" type="password" name="repeat_password" placeholder="Введите новый пароль ещё раз" minLength="8" autoComplete="new-password" required />
                  </label>
                  <button className="lf-btn lf-btn--primary lf-btn--full" type="submit" disabled={saving}>
                    {saving ? 'Сохраняю…' : 'Обновить пароль →'}
                  </button>
                </form>
              </article>

              <article className="lf-card lf-tips-card">
                <h2 className="lf-card__title">Надёжный пароль</h2>
                <p className="lf-card__sub">Небольшие привычки, которые помогают защитить ваш аккаунт.</p>
                <ol className="lf-tips-list">
                  <li><span>01</span>Не менее 8 символов</li>
                  <li><span>02</span>Буквы и цифры вместе</li>
                  <li><span>03</span>Не используйте старый пароль</li>
                </ol>
                <p className="lf-tips-warn">Никому не сообщайте пароль, даже от имени LightFrame.</p>
              </article>
            </div>
          ) : activeTab === 'bookings' ? (
            <div className="lf-cabinet__stack">
              {myBookings.length === 0 ? (
                <article className="lf-card">
                  <h2 className="lf-card__title">У вас пока нет заявок</h2>
                  <p className="lf-card__sub">
                    Оставьте заявку на главной странице — здесь появится её статус, а после фотосессии — ваша личная галерея готовых снимков.
                  </p>
                  <div style={{ marginTop: '16px' }}>
                    <a className="lf-btn lf-btn--primary lf-btn--sm" href="/#services">Выбрать съёмку →</a>
                  </div>
                </article>
              ) : (
                myBookings.map((booking) => {
                  const st = BOOKING_STATUS_META[booking.status] || BOOKING_STATUS_META.new;
                  const photos = booking.photos || [];
                  return (
                    <article className="lf-card lf-client-booking" key={booking.id}>
                      <div className="lf-client-booking__head">
                        <div className="lf-client-booking__main">
                          <div className="lf-client-booking__top-row">
                            <span className="lf-eyebrow" style={{ marginBottom: 0 }}>ЗАЯВКА #{booking.id}</span>
                            <span className={`lf-bstatus ${st.cls}`}>{st.label}</span>
                          </div>
                          <h2 className="lf-card__title" style={{ marginTop: '4px' }}>
                            {booking.service || 'Фотосъёмка'}
                          </h2>
                          <p className="lf-card__sub">
                            {booking.preferred_date ? `${formatIsoDateLong(booking.preferred_date)}` : `Создана ${formatDateShort(booking.created_at)}`}
                            {booking.preferred_time ? ` · ${booking.preferred_time}` : ''}
                            {booking.social_contact ? ` · ${booking.social_contact}` : ''}
                          </p>
                          {booking.comment && (
                            <p className="lf-client-booking__comment">«{booking.comment}»</p>
                          )}
                        </div>

                        {booking.status === 'new' && (
                          <div className="lf-client-booking__actions">
                            <button
                              className="lf-btn lf-btn--outline lf-btn--sm lf-btn--danger-outline"
                              type="button"
                              disabled={cancellingId === booking.id}
                              onClick={() => handleCancelBooking(booking)}
                            >
                              {cancellingId === booking.id ? 'Отменяем…' : 'Отменить заявку'}
                            </button>
                          </div>
                        )}
                      </div>

                      {booking.status === 'done' && (() => {
                        const existingRev = myReviews.find((r) => Number(r.booking_id) === Number(booking.id));
                        const isOpen = reviewFormBookingId === booking.id;
                        const stLabel = existingRev
                          ? (existingRev.status === 'approved'
                            ? 'Опубликован'
                            : existingRev.status === 'rejected'
                            ? 'Отклонён'
                            : 'На проверке')
                          : '';

                        return (
                          <div className={`lf-review-strip${existingRev ? ' lf-review-strip--submitted' : ''}`}>
                            {existingRev ? (
                              <div className="lf-review-strip__row">
                                <div className="lf-review-strip__info">
                                  <span className="lf-review-strip__label">Ваш отзыв</span>
                                  <span className="lf-review-stars" aria-label={`Оценка ${existingRev.rating} из 5`}>
                                    {'★'.repeat(existingRev.rating)}{'☆'.repeat(5 - existingRev.rating)}
                                  </span>
                                  {existingRev.comment_text && (
                                    <span className="lf-review-strip__quote" title={existingRev.comment_text}>
                                      «{existingRev.comment_text}»
                                    </span>
                                  )}
                                </div>
                                <div className="lf-review-strip__status-group">
                                  <span className={`lf-rbadge lf-rbadge--${existingRev.status}`}>{stLabel}</span>
                                  <button
                                    className="lf-inline-link"
                                    type="button"
                                    onClick={() => openReviewForm(booking.id, existingRev)}
                                  >
                                    {isOpen ? 'Отмена' : 'Изменить'}
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="lf-review-strip__row">
                                <div className="lf-review-strip__info">
                                  <span className="lf-review-strip__label">Отзыв о съёмке</span>
                                  <span className="lf-review-strip__hint">Съёмка завершена — поделитесь впечатлением</span>
                                </div>
                                <button
                                  className="lf-btn lf-btn--outline lf-btn--sm"
                                  type="button"
                                  onClick={() => openReviewForm(booking.id)}
                                >
                                  {isOpen ? 'Скрыть' : '★ Оставить отзыв'}
                                </button>
                              </div>
                            )}

                            {isOpen && (
                              <form
                                className="lf-review-strip__form"
                                onSubmit={(e) => handleSubmitReview(e, booking.id)}
                              >
                                <div className="lf-review-strip__form-bar">
                                  <span className="lf-review-strip__hint">Оценка:</span>
                                  <div className="lf-rating-picker" role="group" aria-label="Оценка от 1 до 5">
                                    {[1, 2, 3, 4, 5].map((star) => (
                                      <button
                                        key={star}
                                        type="button"
                                        className={`lf-star-btn${reviewRating >= star ? ' lf-star-btn--active' : ''}`}
                                        onClick={() => setReviewRating(star)}
                                        aria-label={`Оценка ${star} из 5`}
                                      >
                                        ★
                                      </button>
                                    ))}
                                  </div>
                                </div>

                                <div className="lf-review-strip__form-row">
                                  <textarea
                                    className="lf-textarea lf-review-strip__textarea"
                                    rows="2"
                                    maxLength="1000"
                                    placeholder="Расскажите в паре слов, как прошла съёмка..."
                                    value={reviewText}
                                    onChange={(e) => setReviewText(e.target.value)}
                                    required
                                  />
                                  <button
                                    className="lf-btn lf-btn--primary lf-btn--sm"
                                    type="submit"
                                    disabled={submittingReview}
                                  >
                                    {submittingReview
                                      ? 'Сохраняем…'
                                      : editingReviewId
                                      ? 'Сохранить'
                                      : 'Отправить'}
                                  </button>
                                </div>
                              </form>
                            )}
                          </div>
                        );
                      })()}

                      {photos.length > 0 ? (
                        <>
                          <div className="lf-client-selection-bar">
                            <span>
                              Выбрано на ретушь:{' '}
                              <strong>{photos.filter((p) => p.is_selected).length}</strong> из {photos.length}
                            </span>
                            <button
                              className="lf-btn lf-btn--primary lf-btn--sm"
                              type="button"
                              disabled={downloadingId === `zip-${booking.id}`}
                              onClick={() => triggerAuthDownload(
                                `/bookings/${booking.id}/photos/download-all`,
                                `LightFrame-order-${booking.id}.zip`,
                                `zip-${booking.id}`
                              )}
                            >
                              {downloadingId === `zip-${booking.id}` ? 'Собираем архив…' : `↓ Скачать все (${photos.length})`}
                            </button>
                          </div>
                          <div className="lf-client-gallery">
                          {photos.map((photo, idx) => (
                            <div
                              className={`lf-client-photo${photo.is_selected ? ' lf-client-photo--selected' : ''}`}
                              key={photo.id}
                            >
                              <button
                                type="button"
                                className="lf-client-photo__open"
                                onClick={() => setLightboxState({ bookingId: booking.id, items: photos, index: idx })}
                                aria-label={`Открыть фото ${idx + 1} на весь экран`}
                              >
                                <ProtectedImage src={photo.thumb_url || `/bookings/${booking.id}/photos/${photo.id}/file?variant=thumb`} alt={photo.original_name || `Фото ${idx + 1}`} loading="lazy" />
                              </button>
                              <button
                                type="button"
                                className={`lf-client-photo__pick${photo.is_selected ? ' lf-client-photo__pick--active' : ''}`}
                                title={photo.is_selected ? 'Убрать из ретуши' : 'Отправить на ретушь'}
                                aria-pressed={Boolean(photo.is_selected)}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  togglePhotoSelect(booking.id, photo);
                                }}
                              >
                                {photo.is_selected ? '♥ На ретуши' : '♡ На ретушь'}
                              </button>
                              <button
                                type="button"
                                className="lf-client-photo__dl"
                                title="Скачать это фото"
                                disabled={downloadingId === `photo-${photo.id}`}
                                onClick={() => triggerAuthDownload(
                                  `/bookings/${booking.id}/photos/${photo.id}/download`,
                                  photo.original_name || `photo-${idx + 1}.jpg`,
                                  `photo-${photo.id}`
                                )}
                              >
                                ↓ Скачать
                              </button>
                            </div>
                          ))}
                          </div>
                        </>
                      ) : (
                        <p className="lf-client-booking__waiting">
                          {booking.status === 'done'
                            ? 'Съёмка завершена — скоро фотограф загрузит сюда готовые фотографии.'
                            : 'Готовые фотографии появятся здесь сразу после проведения и обработки съёмки.'}
                        </p>
                      )}
                    </article>
                  );
                })
              )}
            </div>
          ) : (
            <div className="lf-favorites">
              <div className="lf-favorites__bar">
                <div className="lf-favorites__counts">
                  <span>Фотографии · {favPhotos.length}</span>
                  <a
                    href="#fav-services"
                    onClick={(e) => {
                      e.preventDefault();
                      document.getElementById('fav-services')?.scrollIntoView({ behavior: 'smooth' });
                    }}
                  >
                    Услуги · {favServices.length} ↓
                  </a>
                </div>
                <select className="lf-select" value={favoriteSort} onChange={(e) => setFavoriteSort(e.target.value)} aria-label="Сортировка избранного">
                  <option value="newest">Сначала новые</option>
                  <option value="oldest">Сначала старые</option>
                  <option value="title">По названию</option>
                </select>
              </div>

              {favPhotos.length === 0 ? (
                <p className="lf-empty">В избранном пока нет фотографий.</p>
              ) : (
                <div className="lf-fav-photo-grid">
                  {favPhotos.map((item) => (
                    <FavoriteCard key={`portfolio-${item.item_id}`} item={item} onRemove={removeFavorite} />
                  ))}
                </div>
              )}

              <div className="lf-favorites__services-head" id="fav-services">
                <h2 className="lf-section-title lf-section-title--sm">Избранные услуги</h2>
                <span className="lf-muted">{favServices.length} сохранено</span>
              </div>

              {favServices.length === 0 ? (
                <p className="lf-empty">Вы ещё не добавили услуги в избранное.</p>
              ) : (
                <div className="lf-fav-service-grid">
                  {favServices.map((item) => (
                    <FavoriteCard key={`service-${item.item_id}`} item={item} onRemove={removeFavorite} />
                  ))}
                </div>
              )}
            </div>
          )}

          <p className="lf-cabinet__copy">© 2026 LightFrame</p>
        </main>
      </div>
      <PhotoLightbox
        items={lightboxState.items}
        index={lightboxState.index}
        onClose={() => setLightboxState({ bookingId: null, items: [], index: -1 })}
        onChangeIndex={(nextIdx) => setLightboxState((prev) => ({ ...prev, index: nextIdx }))}
        onToggleSelect={(item) => {
          if (lightboxState.bookingId && item?.id) {
            togglePhotoSelect(lightboxState.bookingId, item);
          }
        }}
        onDownload={(item, idx) => {
          if (!lightboxState.bookingId || !item?.id) return;
          triggerAuthDownload(
            `/bookings/${lightboxState.bookingId}/photos/${item.id}/download`,
            item.original_name || `photo-${idx + 1}.jpg`,
            `photo-${item.id}`
          );
        }}
      />
    </div>
  );
}

function FavoriteCard({ item, onRemove }) {
  let tags = [];
  try { tags = Array.isArray(item.tags) ? item.tags : JSON.parse(item.tags || '[]'); } catch { tags = []; }
  const isPortfolio = item.item_type === 'portfolio';

  if (isPortfolio) {
    return (
      <article className="lf-fav-card">
        <a className="lf-fav-card__img" href={`/portfolio/${item.item_id}`}>
          {item.image_url && <img src={item.image_url} alt={item.title} loading="lazy" />}
          <button
            className="lf-heart-btn lf-heart-btn--active"
            type="button"
            aria-label="Убрать из избранного"
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); onRemove(item); }}
          >
            ♥
          </button>
        </a>
        <div className="lf-fav-card__body">
          <p className="lf-eyebrow">{item.category || 'ПОРТФОЛИО'}</p>
          <h3>{item.title}</h3>
          {item.description && <p className="lf-fav-card__desc">{item.description}</p>}
          {!!tags.length && <p className="lf-fav-card__tags">{tags.join(' · ')}</p>}
          <a className="lf-btn lf-btn--outline lf-btn--full lf-btn--sm" href={`/portfolio/${item.item_id}`}>
            Смотреть фотографию ↗
          </a>
        </div>
      </article>
    );
  }

  return (
    <article className="lf-fav-service-card">
      <a className="lf-fav-service-card__img" href={`/services/${item.item_id}`}>
        {item.image_url && <img src={item.image_url} alt={item.title} loading="lazy" />}
      </a>
      <div className="lf-fav-service-card__body">
        <h3><a href={`/services/${item.item_id}`}>{item.title}</a></h3>
        {item.description && <p>{item.description}</p>}
        {!!tags.length && (
          <div className="lf-tag-list">
            {tags.map((tag) => <span className="lf-tag" key={tag}>{tag}</span>)}
          </div>
        )}
        <button className="lf-btn lf-btn--outline lf-btn--sm" type="button" onClick={() => onRemove(item)}>
          Убрать из избранного
        </button>
      </div>
    </article>
  );
}
