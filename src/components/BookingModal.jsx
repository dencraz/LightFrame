import { useEffect, useRef, useState } from 'react';
import { services as fallbackServices } from '../data/content.js';
import { apiRequest } from '../api.js';
import { navigate } from '../router.js';
import useModalBehavior from '../useModalBehavior.js';
import { formatIsoDateLong } from '../utils/formatDate.js';

const CONCRETE_SLOTS = [
  'Утро (10:00–13:00)',
  'День (13:00–17:00)',
  'Вечер (17:00–20:00)',
];

const TIME_SLOTS = [
  ...CONCRETE_SLOTS,
  'Любое время',
];

function getTodayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export default function BookingModal({
  isOpen,
  initialService,
  onClose,
  user,
  onOpenLogin,
  onOpenRegister,
  onOpenLegal,
}) {
  const [status, setStatus] = useState('form');
  const [error, setError] = useState('');
  const [savedBookingId, setSavedBookingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [services, setServices] = useState(fallbackServices);
  const [selectedService, setSelectedService] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [preferredDate, setPreferredDate] = useState('');
  const [preferredTime, setPreferredTime] = useState('День (13:00–17:00)');
  const [busyByDate, setBusyByDate] = useState({});
  const [countByDate, setCountByDate] = useState({});
  const [maxPerDay, setMaxPerDay] = useState(4);
  const dateInputRef = useRef(null);

  useModalBehavior(isOpen, onClose);

  useEffect(() => {
    if (isOpen) {
      setStatus('form');
      setError('');
      setSavedBookingId(null);
      setSelectedService(initialService || '');
      setPhoneInput(user?.phone || '');
      setPreferredDate('');
      setPreferredTime('День (13:00–17:00)');
    }
  }, [isOpen, initialService, user?.phone]);

  const refreshBusySlots = async () => {
    try {
      const { response, data } = await apiRequest('/bookings/busy-slots');
      if (response.ok && data?.byDate && typeof data.byDate === 'object') {
        setBusyByDate(data.byDate);
        if (data.countByDate && typeof data.countByDate === 'object') setCountByDate(data.countByDate);
        if (Number(data.maxPerDay) > 0) setMaxPerDay(Number(data.maxPerDay));
      }
    } catch {}
  };

  useEffect(() => {
    if (!isOpen) return undefined;
    let cancelled = false;
    apiRequest('/services')
      .then(({ response, data }) => {
        if (!cancelled && response.ok && Array.isArray(data) && data.length) {
          setServices(data.filter((service) => service.is_active !== false));
        }
      })
      .catch(() => {});
    apiRequest('/bookings/busy-slots')
      .then(({ response, data }) => {
        if (!cancelled && response.ok && data?.byDate && typeof data.byDate === 'object') {
          setBusyByDate(data.byDate);
          if (data.countByDate && typeof data.countByDate === 'object') setCountByDate(data.countByDate);
          if (Number(data.maxPerDay) > 0) setMaxPerDay(Number(data.maxPerDay));
        }
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [isOpen]);

  const busySlotsForDate = preferredDate ? (busyByDate[preferredDate] || []) : [];
  const dayTotalBookings = preferredDate ? Number(countByDate[preferredDate] || 0) : 0;
  const isDayFull = Boolean(preferredDate) && (
    dayTotalBookings >= maxPerDay ||
    CONCRETE_SLOTS.every((s) => busySlotsForDate.includes(s))
  );
  const allConcreteBusy = isDayFull;

  const isSlotDisabled = (slot) => {
    if (!preferredDate) return false;
    if (slot === 'Любое время') return allConcreteBusy;
    return busySlotsForDate.includes(slot);
  };

  useEffect(() => {
    if (!preferredDate) return;
    if (isSlotDisabled(preferredTime)) {
      const firstFree = TIME_SLOTS.find((slot) => !isSlotDisabled(slot));
      if (firstFree) setPreferredTime(firstFree);
    }
  }, [preferredDate, busyByDate]);

  if (!isOpen) return null;

  const firstName = user?.first_name || (user?.name ? String(user.name).split(' ')[0] : '');
  const surname = user?.surname || (user?.name ? String(user.name).split(' ').slice(1).join(' ') : '');
  const hasSavedPhone = Boolean(user?.phone && String(user.phone).replace(/\D/g, '').length >= 10);

  const openDatePicker = () => {
    const input = dateInputRef.current;
    if (!input) return;
    input.focus();
    if (typeof input.showPicker === 'function') {
      try { input.showPicker(); } catch {}
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (saving) return;
    setError('');
    const form = new FormData(event.currentTarget);
    const phone = String(form.get('phone') || user?.phone || '').trim();
    const social_contact = String(form.get('social_contact') || '').trim();
    const service = String(form.get('service') || '').trim();
    const comment = String(form.get('comment') || '').trim();
    const consent = Boolean(form.get('consent'));

    if (phone.replace(/\D/g, '').length < 10) {
      setError('Укажите корректный телефон — не меньше 10 цифр.');
      return;
    }
    if (social_contact.length < 2 || social_contact.length > 120) {
      setError('Укажите корректный контакт для связи (от 2 до 120 символов, например @username в Telegram).');
      return;
    }
    if (!preferredDate) {
      setError('Выберите желаемую дату съёмки.');
      return;
    }
    if (allConcreteBusy || isSlotDisabled(preferredTime)) {
      setError('Выбранное время уже занято. Пожалуйста, выберите свободный слот или другую дату.');
      return;
    }
    if (!consent) {
      setError('Необходимо согласиться с политикой обработки персональных данных.');
      return;
    }

    setSaving(true);
    try {
      const { response, data } = await apiRequest('/bookings', {
        method: 'POST',
        body: JSON.stringify({
          phone,
          social_contact,
          preferred_date: preferredDate,
          preferred_time: preferredTime,
          service,
          comment,
          consent,
        }),
      });
      if (!response.ok || !data?.booking?.id) {
        if (response.status === 409) refreshBusySlots();
        setError(data?.message || 'Не удалось сохранить заявку в базе данных. Попробуйте ещё раз.');
        return;
      }
      setSavedBookingId(data.booking.id);
      setStatus('success');
    } catch {
      setError('Нет соединения с сервером. Заявка не отправлена — попробуйте ещё раз чуть позже.');
    } finally {
      setSaving(false);
    }
  };

  const missingInitial = selectedService && !services.some((service) => service.title === selectedService);

  return (
    <div
      className="lf-modal-backdrop"
      role="presentation"
      onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div className="lf-dialog" role="dialog" aria-modal="true" aria-labelledby="booking-modal-title">
        <button className="lf-modal-close" type="button" aria-label="Закрыть" onClick={onClose}>×</button>

        {!user ? (
          <div className="lf-form lf-form--center">
            <p className="lf-eyebrow">ЗАПИСЬ НА СЪЁМКУ</p>
            <h2 className="lf-auth-modal__title" id="booking-modal-title">Войдите, чтобы оставить заявку</h2>
            <p className="lf-auth-modal__sub">
              Мы автоматически подставим ваши имя, фамилию, email и телефон из аккаунта, а после съёмки в вашем профиле появятся готовые фотографии.
            </p>
            <div className="lf-stack" style={{ width: '100%' }}>
              <button
                className="lf-btn lf-btn--primary lf-btn--full"
                type="button"
                onClick={() => { onClose(); onOpenLogin?.(); }}
              >
                Войти в аккаунт →
              </button>
              <button
                className="lf-btn lf-btn--outline lf-btn--full"
                type="button"
                onClick={() => { onClose(); onOpenRegister?.(); }}
              >
                Зарегистрироваться
              </button>
            </div>
          </div>
        ) : status === 'form' ? (
          <form className="lf-form" onSubmit={handleSubmit} noValidate>
            <p className="lf-eyebrow">ОБСУДИТЬ СЪЁМКУ</p>
            <h2 className="lf-auth-modal__title" id="booking-modal-title">Заявка на съёмку</h2>

            <div className="lf-booking-account-card">
              <div className="lf-booking-account-card__title">Данные из вашего аккаунта</div>
              <div className="lf-booking-account-card__grid">
                <div><span>Имя и фамилия</span><strong>{`${firstName} ${surname}`.trim() || '—'}</strong></div>
                <div><span>Никнейм</span><strong>{user.nickname ? `@${user.nickname}` : '—'}</strong></div>
                <div><span>Email</span><strong>{user.email || '—'}</strong></div>
                <div><span>Телефон</span><strong>{user.phone || 'Укажите ниже'}</strong></div>
              </div>
            </div>

            <label className="lf-field">
              <span>Телефон для связи (можно изменить для этой съёмки)</span>
              <input
                className="lf-input"
                name="phone"
                type="tel"
                autoComplete="tel"
                placeholder="+7 (900) 000-00-00"
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                required
              />
            </label>

            <label className="lf-field">
              <span>Социальная сеть или мессенджер (чтобы написать вам)</span>
              <input
                className="lf-input"
                name="social_contact"
                placeholder="Telegram @username, ссылка на VK и т. п."
                maxLength="200"
                required
              />
            </label>

            <div className="lf-form-grid-2">
              <label className="lf-field">
                <span>Желаемая дата</span>
                <div className="lf-date-field">
                  <input
                    ref={dateInputRef}
                    className="lf-input lf-date-input"
                    type="date"
                    name="preferred_date"
                    min={getTodayIso()}
                    value={preferredDate}
                    onChange={(e) => setPreferredDate(e.target.value)}
                    onClick={openDatePicker}
                    required
                  />
                  <button
                    className="lf-date-icon-btn"
                    type="button"
                    aria-label="Открыть календарь"
                    onClick={openDatePicker}
                    tabIndex={-1}
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <rect x="3" y="4" width="18" height="18" rx="2" />
                      <line x1="16" y1="2" x2="16" y2="6" />
                      <line x1="8" y1="2" x2="8" y2="6" />
                      <line x1="3" y1="10" x2="21" y2="10" />
                    </svg>
                  </button>
                </div>
              </label>

              <label className="lf-field">
                <span>Удобное время</span>
                <select
                  className="lf-select lf-select--full"
                  name="preferred_time"
                  value={preferredTime}
                  onChange={(e) => setPreferredTime(e.target.value)}
                >
                  {TIME_SLOTS.map((slot) => {
                    const disabled = isSlotDisabled(slot);
                    return (
                      <option key={slot} value={slot} disabled={disabled}>
                        {disabled
                          ? (slot === 'Любое время' ? `${slot} — День занят` : `${slot} — Занято`)
                          : slot}
                      </option>
                    );
                  })}
                </select>
              </label>
            </div>

            {preferredDate && allConcreteBusy && (
              <p className="lf-slot-hint lf-slot-hint--warn">
                На {formatIsoDateLong(preferredDate, preferredDate)} все слоты уже заняты — выберите другой день.
              </p>
            )}
            {preferredDate && !allConcreteBusy && busySlotsForDate.filter((s) => CONCRETE_SLOTS.includes(s)).length > 0 && (
              <p className="lf-slot-hint">
                На эту дату уже занято: {busySlotsForDate.filter((s) => CONCRETE_SLOTS.includes(s)).join(', ')}.
              </p>
            )}

            <label className="lf-field">
              <span>Направление съёмки</span>
              <select className="lf-select lf-select--full" name="service" value={selectedService} onChange={(e) => setSelectedService(e.target.value)}>
                <option value="">Пока не выбрано</option>
                {missingInitial && <option value={selectedService}>{selectedService}</option>}
                {services.map((service) => (
                  <option key={service.id || service.title} value={service.title}>
                    {service.title}{service.price_label ? ` (${service.price_label})` : ''}
                  </option>
                ))}
              </select>
            </label>

            <label className="lf-field">
              <span>Комментарий · необязательно</span>
              <textarea className="lf-textarea" name="comment" rows="2" placeholder="Идея, локация или пожелания" />
            </label>

            <label className="lf-check">
              <input type="checkbox" name="consent" required />
              <span>
                Я соглашаюсь с{' '}
                <button
                  className="lf-inline-link"
                  type="button"
                  onClick={(e) => { e.preventDefault(); onOpenLegal?.('privacy'); }}
                >
                  политикой обработки персональных данных
                </button>
                .
              </span>
            </label>

            {error && <p className="lf-alert lf-alert--error" role="alert">{error}</p>}

            <button className="lf-btn lf-btn--primary lf-btn--full" type="submit" disabled={saving}>
              {saving ? 'Сохраняем заявку…' : 'Отправить заявку →'}
            </button>
          </form>
        ) : (
          <div className="lf-form lf-form--center">
            <p className="lf-eyebrow">ЗАЯВКА #{savedBookingId} ПОДТВЕРЖДЕНА</p>
            <h2 className="lf-auth-modal__title" id="booking-modal-title">Заявка успешно записана!</h2>
            <p className="lf-auth-modal__sub">
              Заявка <strong>#{savedBookingId}</strong> на <strong>{formatIsoDateLong(preferredDate, '')}</strong> ({preferredTime}) сохранена. Следить за статусом и скачать готовые фото после съёмки можно в личном кабинете.
            </p>
            <div className="lf-stack" style={{ width: '100%' }}>
              <a
                className="lf-btn lf-btn--primary lf-btn--full"
                href="/profile?tab=bookings"
                onClick={(e) => {
                  e.preventDefault();
                  onClose();
                  navigate('/profile?tab=bookings');
                }}
              >
                Открыть «Мои заявки и фото» →
              </a>
              <button className="lf-btn lf-btn--outline lf-btn--full" type="button" onClick={onClose}>
                Закрыть
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
