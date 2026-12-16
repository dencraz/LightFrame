import { useEffect, useRef, useState } from 'react';
import { apiRequest } from '../api.js';
import useModalBehavior from '../useModalBehavior.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function PhotoPrintsIllustration() {
  return (
    <svg
      className="lf-auth-art-svg"
      viewBox="0 0 280 235"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <filter id="lf-card-shadow" x="-15%" y="-15%" width="130%" height="140%">
          <feDropShadow dx="0" dy="10" stdDeviation="8" floodColor="#080a08" floodOpacity="0.45" />
        </filter>
        <clipPath id="lf-clip-p1"><rect x="28" y="34" width="96" height="122" rx="2" /></clipPath>
        <clipPath id="lf-clip-p2"><rect x="156" y="38" width="96" height="122" rx="2" /></clipPath>
        <clipPath id="lf-clip-p3"><rect x="86" y="26" width="108" height="142" rx="2" /></clipPath>
      </defs>

      {/* Левый снимок — отражение леса в озере */}
      <g className="lf-art-item lf-art-item--left" transform="rotate(-11 76 105)" filter="url(#lf-card-shadow)">
        <rect x="20" y="26" width="112" height="154" rx="4" fill="#f3efe6" />
        <g clipPath="url(#lf-clip-p1)">
          <rect x="28" y="34" width="96" height="122" fill="#e6e1d3" />
          <circle cx="94" cy="64" r="15" fill="#e8bfa0" />
          <path d="M28 102 Q76 92 124 102 V156 H28 Z" fill="#46523e" />
          <path d="M48 56 L36 102 H60 Z M48 76 L33 102 H63 Z" fill="#252c21" />
          <path d="M74 68 L64 102 H84 Z" fill="#323b2c" />
          <path d="M106 60 L95 102 H117 Z" fill="#252c21" />
          {/* Отражение в воде */}
          <line x1="42" y1="114" x2="108" y2="114" stroke="#f3efe6" strokeWidth="1.2" opacity="0.55" />
          <line x1="54" y1="124" x2="96" y2="124" stroke="#e8bfa0" strokeWidth="1.2" opacity="0.65" />
          <line x1="48" y1="134" x2="102" y2="134" stroke="#f3efe6" strokeWidth="1" opacity="0.4" />
        </g>
      </g>

      {/* Правый снимок — архитектура и тёплые арки */}
      <g className="lf-art-item lf-art-item--right" transform="rotate(10 204 108)" filter="url(#lf-card-shadow)">
        <rect x="148" y="30" width="112" height="154" rx="4" fill="#f3efe6" />
        <g clipPath="url(#lf-clip-p2)">
          <rect x="156" y="38" width="96" height="122" fill="#d9b296" />
          <rect x="156" y="38" width="96" height="58" fill="#e8bfa0" />
          <circle cx="222" cy="62" r="14" fill="#f6f2ea" opacity="0.85" />
          {/* Арки и колоннада */}
          <path d="M156 160 V86 H252 V160 H232 V116 C232 103 214 103 214 116 V160 H194 V116 C194 103 176 103 176 116 V160 Z" fill="#7a4c36" />
          <path d="M156 140 L252 126 V160 H156 Z" fill="#2b2620" opacity="0.45" />
        </g>
      </g>

      {/* Центральный снимок — портрет в контровом свете */}
      <g className="lf-art-item lf-art-item--center" transform="rotate(-2 140 106)" filter="url(#lf-card-shadow)">
        <rect x="78" y="18" width="124" height="176" rx="4" fill="#f6f2ea" />
        <g clipPath="url(#lf-clip-p3)">
          <rect x="86" y="26" width="108" height="142" fill="#ebe5d8" />
          {/* Тёплый ореол золотого часа */}
          <circle cx="146" cy="78" r="38" fill="#e8bfa0" />
          <circle cx="146" cy="78" r="26" fill="#d4936a" opacity="0.55" />
          {/* Художественный портретный силуэт */}
          <path
            d="M110 168 C113 141 124 129 135 125 L136 112 C128 107 124 98 125 87 C126 71 137 62 150 64 C161 66 166 77 164 89 C163 97 159 104 153 109 L154 123 C167 128 176 141 179 168 Z"
            fill="#232820"
          />
          {/* Световая линия профиля */}
          <path
            d="M150 64 C161 66 166 77 164 89 C163 97 159 104 153 109"
            stroke="#f6f2ea"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          {/* Ботанический штрих */}
          <path d="M88 66 Q104 58 115 40 M96 58 Q106 65 117 62 M103 49 Q112 53 120 49" stroke="#5b6752" strokeWidth="1.2" strokeLinecap="round" />
        </g>
        <line x1="92" y1="181" x2="132" y2="181" stroke="#c8c2b6" strokeWidth="1.5" strokeLinecap="round" />
        <circle cx="182" cy="181" r="2.2" fill="#b87654" />
      </g>
    </svg>
  );
}

function StudioShootIllustration() {
  return (
    <svg
      className="lf-auth-art-svg lf-auth-art-svg--studio"
      viewBox="0 0 280 235"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      {/* Тонкая геометрическая рамка видоискателя */}
      <rect x="26" y="22" width="218" height="184" stroke="#f2efe9" strokeWidth="1" opacity="0.28" />
      <path d="M18 32 H242 M234 16 V214" stroke="#f2efe9" strokeWidth="1" opacity="0.2" />

      {/* Маленькие иконки камеры и кадра на рамке */}
      <g transform="translate(116, 12)" stroke="#f2efe9" strokeWidth="1" opacity="0.55">
        <rect x="0" y="4" width="22" height="14" rx="2" fill="#182018" />
        <path d="M6 4 L8 1 H14 L16 4" />
        <circle cx="11" cy="11" r="3.5" />
      </g>
      <g transform="translate(238, 92)" stroke="#f2efe9" strokeWidth="1.2" opacity="0.7">
        <rect x="0" y="0" width="14" height="18" rx="1.5" fill="#182018" />
        <line x1="2" y1="14" x2="12" y2="14" />
      </g>

      {/* Студийный бумажный фон (циклорама) */}
      <path
        d="M138 36 H222 V176 C222 186 214 192 202 192 L104 186 C126 184 138 176 138 162 Z"
        fill="#f2efe9"
      />
      {/* Рулон фона сверху */}
      <rect x="134" y="31" width="92" height="9" rx="4.5" fill="#e2ddd2" stroke="#2c3229" strokeWidth="1" />
      <line x1="128" y1="35.5" x2="232" y2="35.5" stroke="#8a8d83" strokeWidth="1.5" />

      {/* Мягкий конус студийного света от софтбокса */}
      <polygon
        points="96,42 196,86 176,178 72,98"
        fill="#e8bfa0"
        opacity="0.72"
      />

      {/* Тёплое световое пятно и тень модели на фоне */}
      <circle cx="176" cy="126" r="34" fill="#e8bfa0" opacity="0.85" />
      <path
        d="M178 182 C179 156 184 144 189 138 C185 130 185 118 189 108 C184 96 186 80 195 79 C203 78 207 88 205 100 C211 112 211 130 205 144 C205 160 202 174 197 183 Z"
        fill="#b87654"
        opacity="0.88"
      />

      {/* Элегантный контур модели в кадре */}
      <g stroke="#252a22" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round">
        {/* Голова и причёска */}
        <path d="M174 76 C179 74 185 77 186 83 C187 89 183 94 178 95 C174 95 171 91 171 85 C171 80 172 77 174 76 Z" />
        <path d="M185 81 C188 81 190 84 188 87" />
        {/* Силуэт платья / позы */}
        <path d="M175 95 C169 102 166 112 170 120 C164 132 164 148 171 162 L169 180" />
        <path d="M181 95 C188 103 189 115 184 126 C188 138 186 156 179 172 L177 181" />
        {/* Рука у плеча */}
        <path d="M172 103 C166 110 168 117 177 114" />
      </g>

      {/* Софтбокс на студийной стойке */}
      <g className="lf-studio-rig">
        {/* Стойка и тренога */}
        <line x1="60" y1="74" x2="60" y2="186" stroke="#7d8475" strokeWidth="2" />
        <line x1="60" y1="154" x2="36" y2="190" stroke="#7d8475" strokeWidth="1.6" />
        <line x1="60" y1="154" x2="84" y2="190" stroke="#7d8475" strokeWidth="1.6" />
        <line x1="60" y1="158" x2="66" y2="193" stroke="#7d8475" strokeWidth="1.6" />
        <line x1="28" y1="190" x2="92" y2="190" stroke="#7d8475" strokeWidth="1" opacity="0.5" />

        {/* Корпус и рассеиватель софтбокса */}
        <g transform="rotate(20 74 68)">
          <rect x="46" y="54" width="16" height="24" rx="3" fill="#5e6557" stroke="#252a22" strokeWidth="1" />
          <polygon points="62,52 88,36 88,96 62,80" fill="#7d8475" stroke="#252a22" strokeWidth="1" />
          <rect x="88" y="36" width="9" height="60" rx="2" fill="#f6f2ea" stroke="#252a22" strokeWidth="1" />
        </g>
      </g>
    </svg>
  );
}

export default function AccountModal({
  mode,
  onSwitch,
  onClose,
  user,
  onLoginSuccess,
  onLogout,
  successNotice,
  initialEmail,
  onOpenLegal,
}) {
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const alertRef = useRef(null);
  const [notice, setNotice] = useState('');
  const [avatarFileName, setAvatarFileName] = useState('');
  const [resetStep, setResetStep] = useState('request');
  const [resetLogin, setResetLogin] = useState('');
  const [resetDevCode, setResetDevCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  useModalBehavior(true, onClose);
  useEffect(() => {
    if (error && alertRef.current) {
      alertRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [error]);


  useEffect(() => {
    setError('');
    setFieldErrors({});
    setNotice(successNotice || '');
    setAvatarFileName('');
    if (mode === 'reset') {
      setResetStep('request');
      setResetDevCode('');
    }
  }, [mode, successNotice]);

  const handleLogin = async (event) => {
    event.preventDefault();
    if (submitting) return;
    setError('');
    const form = new FormData(event.currentTarget);
    const login = String(form.get('login') || '').trim();
    const password = String(form.get('password') || '');
    if (!login || !password) {
      setError('Введите email или никнейм и пароль.');
      return;
    }
    setSubmitting(true);
    try {
      const { response, data } = await apiRequest('/login', {
        method: 'POST',
        body: JSON.stringify({ email: login, password }),
      });
      if (!response.ok) {
        setError(data.message || 'Ошибка авторизации');
        return;
      }
      onLoginSuccess(data.token, data.user);
    } catch {
      setError('Сервер недоступен. Проверьте подключение и попробуйте снова.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (event) => {
    event.preventDefault();
    if (submitting) return;
    setError('');
    const nextErrors = {};
    const form = new FormData(event.currentTarget);
    const firstName = String(form.get('first_name') || '').trim();
    const surname = String(form.get('surname') || '').trim();
    const nickname = String(form.get('nickname') || '').trim().replace(/^@/, '');
    const email = String(form.get('email') || '').trim();
    const phoneDigits = String(form.get('phone') || '').replace(/\D/g, '');
    const phoneTail = phoneDigits.length === 11 && /^[78]/.test(phoneDigits) ? phoneDigits.slice(1) : phoneDigits;
    const password = String(form.get('password') || '');
    const repeatPassword = String(form.get('repeat_password') || '');

    if (firstName.length < 2) nextErrors.first_name = 'Минимум 2 символа.';
    if (surname.length < 2) nextErrors.surname = 'Минимум 2 символа.';
    if (!/^[a-zA-Z0-9_.]{3,30}$/.test(nickname)) {
      nextErrors.nickname = '3–30 символов: латиница, цифры, точка или _.';
    }
    if (!EMAIL_PATTERN.test(email)) {
      nextErrors.email = 'Введите корректную почту, например ivan@mail.ru.';
    }
    if (phoneDigits && phoneTail.length !== 10) {
      nextErrors.phone = 'Нужно 10 цифр после +7.';
    }
    if (password.length < 8) {
      nextErrors.password = 'Не короче 8 символов.';
    }
    if (password !== repeatPassword) {
      nextErrors.repeat_password = 'Пароли не совпадают.';
    }
    if (!form.get('consent')) {
      nextErrors.consent = 'Подтвердите согласие на обработку персональных данных.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      setError(Object.values(nextErrors)[0]);
      return;
    }
    setFieldErrors({});

    form.set('first_name', firstName);
    form.set('surname', surname);
    form.set('nickname', nickname);
    form.set('email', email);
    form.set('phone', phoneTail ? `+7${phoneTail}` : '');

    setSubmitting(true);
    try {
      const { response, data } = await apiRequest('/register', { method: 'POST', body: form });
      if (!response.ok) {
        setError(data.message || 'Ошибка регистрации');
        return;
      }
      onSwitch('login', { notice: 'Аккаунт создан. Теперь можно войти по email или никнейму.', email });
    } catch {
      setError('Сервер недоступен. Проверьте подключение и попробуйте снова.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetRequest = async (event) => {
    event.preventDefault();
    if (submitting) return;
    setError('');
    setNotice('');
    const form = new FormData(event.currentTarget);
    const login = String(form.get('login') || '').trim();
    if (!login) {
      setError('Введите email или никнейм аккаунта.');
      return;
    }
    setSubmitting(true);
    try {
      const { response, data } = await apiRequest('/password-reset/request', {
        method: 'POST',
        body: JSON.stringify({ login }),
      });
      if (!response.ok) {
        setError(data.message || 'Не удалось запросить код восстановления.');
        return;
      }
      setResetLogin(login);
      setResetDevCode(data.dev_code || '');
      setResetStep('confirm');
      setNotice(data.message || 'Код восстановления создан.');
    } catch {
      setError('Сервер недоступен. Проверьте подключение к API и MySQL.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetConfirm = async (event) => {
    event.preventDefault();
    if (submitting) return;
    setError('');
    setNotice('');
    const form = new FormData(event.currentTarget);
    const code = String(form.get('code') || '').trim();
    const newPassword = String(form.get('new_password') || '');
    const repeatPassword = String(form.get('repeat_password') || '');

    if (!/^\d{6}$/.test(code)) {
      setError('Введите 6-значный код восстановления.');
      return;
    }
    if (newPassword.length < 8) {
      setError('Новый пароль должен быть не короче 8 символов.');
      return;
    }
    if (newPassword !== repeatPassword) {
      setError('Пароли не совпадают.');
      return;
    }

    setSubmitting(true);
    try {
      const { response, data } = await apiRequest('/password-reset/confirm', {
        method: 'POST',
        body: JSON.stringify({ login: resetLogin, code, new_password: newPassword }),
      });
      if (!response.ok) {
        setError(data.message || 'Не удалось сменить пароль.');
        return;
      }
      onSwitch('login', { notice: data.message || 'Пароль обновлён. Войдите с новым паролем.', email: data.email || resetLogin });
    } catch {
      setError('Сервер недоступен. Проверьте подключение к API и MySQL.');
    } finally {
      setSubmitting(false);
    }
  };

  const isRegister = mode === 'register';

  return (
    <div
      className="lf-modal-backdrop"
      role="presentation"
      onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div
        className={`lf-auth-modal${isRegister ? ' lf-auth-modal--wide' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="account-modal-title"
      >
        <button className="lf-modal-close" type="button" aria-label="Закрыть" onClick={onClose}>×</button>

        <div className="lf-auth-modal__aside">
          <div className="lf-auth-modal__art">
            {isRegister ? <StudioShootIllustration /> : <PhotoPrintsIllustration />}
          </div>
          <div className="lf-auth-modal__brand-copy">
            <p className="lf-eyebrow">
              {isRegister ? 'НАЧАЛО ИСТОРИИ' : 'ЛИЧНОЕ ПРОСТРАНСТВО'}
            </p>
            <h3 className="lf-auth-modal__aside-title">
              {isRegister ? 'Соберите своё вдохновение.' : 'Ваши кадры. Всегда рядом.'}
            </h3>
            <p className="lf-auth-modal__aside-text">
              {isRegister
                ? 'Создайте аккаунт, чтобы сохранять фотографии и услуги.'
                : 'Войдите, чтобы открыть избранное и управлять своим профилем.'}
            </p>
          </div>
        </div>

        <div className="lf-auth-modal__body">
          {mode === 'login' && (
            <form className="lf-form" onSubmit={handleLogin} noValidate>
              <p className="lf-eyebrow">С ВОЗВРАЩЕНИЕМ</p>
              <h2 className="lf-auth-modal__title" id="account-modal-title">Рады видеть вас снова</h2>
              <p className="lf-auth-modal__sub">Войдите, чтобы открыть свою коллекцию фотографий.</p>

              {notice && <p className="lf-alert lf-alert--success" role="status">{notice}</p>}

              <label className="lf-field">
                <span>Email или никнейм</span>
                <input
                  className="lf-input"
                  name="login"
                  autoComplete="username"
                  defaultValue={initialEmail || ''}
                  placeholder="почта@example.com или @nickname"
                  required
                />
              </label>

              <label className="lf-field">
                <span>Пароль</span>
                <input
                  className="lf-input"
                  type="password"
                  name="password"
                  autoComplete="current-password"
                  placeholder="••••••••••••"
                  required
                />
              </label>

              <div className="lf-auth-row">
                <label className="lf-check">
                  <input type="checkbox" name="remember" defaultChecked />
                  <span>Запомнить меня</span>
                </label>
                <button
                  className="lf-inline-link"
                  type="button"
                  onClick={() => onSwitch('reset')}
                >
                  Забыли пароль?
                </button>
              </div>

              {error && <p ref={alertRef} className="lf-alert lf-alert--error" role="alert">{error}</p>}

              <button className="lf-btn lf-btn--primary lf-btn--full" type="submit" disabled={submitting}>
                {submitting ? 'Входим…' : <>Войти в аккаунт <span>→</span></>}
              </button>

              <p className="lf-auth-switch">
                Нет аккаунта?{' '}
                <button className="lf-inline-link" type="button" onClick={() => onSwitch('register')}>
                  Зарегистрироваться
                </button>
              </p>
            </form>
          )}

          {mode === 'register' && (
            <form className="lf-form" onSubmit={handleRegister} noValidate>
              <h2 className="lf-auth-modal__title" id="account-modal-title">Создать аккаунт</h2>
              <p className="lf-auth-switch lf-auth-switch--top">
                Уже есть аккаунт?{' '}
                <button className="lf-inline-link" type="button" onClick={() => onSwitch('login')}>
                  Войти
                </button>
              </p>

              <div className="lf-form-grid-2">
                <label className="lf-field">
                  <span>Имя</span>
                  <input
                    className={`lf-input${fieldErrors.first_name ? ' lf-input--error' : ''}`}
                    name="first_name"
                    placeholder="Ваше имя"
                    autoComplete="given-name"
                    maxLength="80"
                    onChange={() => fieldErrors.first_name && setFieldErrors((e) => ({ ...e, first_name: '' }))}
                  />
                  {fieldErrors.first_name && <span className="lf-field-error">{fieldErrors.first_name}</span>}
                </label>
                <label className="lf-field">
                  <span>Фамилия</span>
                  <input
                    className={`lf-input${fieldErrors.surname ? ' lf-input--error' : ''}`}
                    name="surname"
                    placeholder="Ваша фамилия"
                    autoComplete="family-name"
                    maxLength="80"
                    onChange={() => fieldErrors.surname && setFieldErrors((e) => ({ ...e, surname: '' }))}
                  />
                  {fieldErrors.surname && <span className="lf-field-error">{fieldErrors.surname}</span>}
                </label>
                <label className="lf-field">
                  <span>Никнейм</span>
                  <input
                    className={`lf-input${fieldErrors.nickname ? ' lf-input--error' : ''}`}
                    name="nickname"
                    placeholder="@nickname"
                    autoComplete="nickname"
                    maxLength="30"
                    onChange={() => fieldErrors.nickname && setFieldErrors((e) => ({ ...e, nickname: '' }))}
                  />
                  {fieldErrors.nickname && <span className="lf-field-error">{fieldErrors.nickname}</span>}
                </label>
                <label className="lf-field">
                  <span>Email</span>
                  <input
                    className={`lf-input${fieldErrors.email ? ' lf-input--error' : ''}`}
                    type="email"
                    name="email"
                    placeholder="почта@example.com"
                    autoComplete="email"
                    onChange={() => fieldErrors.email && setFieldErrors((e) => ({ ...e, email: '' }))}
                  />
                  {fieldErrors.email && <span className="lf-field-error">{fieldErrors.email}</span>}
                </label>
                <label className="lf-field">
                  <span>Телефон · необязательно</span>
                  <input
                    className={`lf-input${fieldErrors.phone ? ' lf-input--error' : ''}`}
                    type="tel"
                    name="phone"
                    placeholder="+7 (900) 000-00-00"
                    autoComplete="tel"
                    onChange={() => fieldErrors.phone && setFieldErrors((e) => ({ ...e, phone: '' }))}
                  />
                  {fieldErrors.phone && <span className="lf-field-error">{fieldErrors.phone}</span>}
                </label>
                <label className="lf-field">
                  <span>Фото профиля · необязательно</span>
                  <span className="lf-file-btn">
                    <input
                      type="file"
                      name="avatar"
                      accept="image/jpeg,image/png,image/webp,image/avif"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (!f) { setAvatarFileName(''); return; }
                        if (!['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(f.type)) {
                          e.target.value = '';
                          setAvatarFileName('');
                          setError('Для фото профиля подходят только JPG, PNG, WebP или AVIF.');
                          return;
                        }
                        if (f.size > 15 * 1024 * 1024) {
                          e.target.value = '';
                          setAvatarFileName('');
                          setError('Размер фото профиля не должен превышать 15 МБ.');
                          return;
                        }
                        setError('');
                        setAvatarFileName(f.name);
                      }}
                    />
                    <span>↑ {avatarFileName || 'Загрузить фото'}</span>
                  </span>
                </label>
                <label className="lf-field">
                  <span>Пароль</span>
                  <input
                    className={`lf-input${fieldErrors.password ? ' lf-input--error' : ''}`}
                    type="password"
                    name="password"
                    placeholder="Придумайте пароль"
                    autoComplete="new-password"
                    onChange={() => fieldErrors.password && setFieldErrors((e) => ({ ...e, password: '' }))}
                  />
                  {fieldErrors.password && <span className="lf-field-error">{fieldErrors.password}</span>}
                </label>
                <label className="lf-field">
                  <span>Повторите пароль</span>
                  <input
                    className={`lf-input${fieldErrors.repeat_password ? ' lf-input--error' : ''}`}
                    type="password"
                    name="repeat_password"
                    placeholder="Ещё раз пароль"
                    autoComplete="new-password"
                    onChange={() => fieldErrors.repeat_password && setFieldErrors((e) => ({ ...e, repeat_password: '' }))}
                  />
                  {fieldErrors.repeat_password && <span className="lf-field-error">{fieldErrors.repeat_password}</span>}
                </label>
              </div>

              <p className="lf-field-hint">Не менее 8 символов. Используйте буквы и цифры.</p>

              <label className="lf-check">
                <input type="checkbox" name="consent" />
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

              {error && <p ref={alertRef} className="lf-alert lf-alert--error" role="alert">{error}</p>}

              <button className="lf-btn lf-btn--primary lf-btn--full" type="submit" disabled={submitting}>
                {submitting ? 'Создаём аккаунт…' : <>Создать аккаунт <span>→</span></>}
              </button>
            </form>
          )}

          {mode === 'reset' && (
            resetStep === 'request' ? (
              <form className="lf-form" onSubmit={handleResetRequest} noValidate>
                <p className="lf-eyebrow">ВОССТАНОВЛЕНИЕ ДОСТУПА</p>
                <h2 className="lf-auth-modal__title" id="account-modal-title">Забыли пароль?</h2>
                <p className="lf-auth-modal__sub">Введите email или никнейм — мы создадим одноразовый 6-значный код для смены пароля.</p>

                <label className="lf-field">
                  <span>Email или никнейм</span>
                  <input className="lf-input" name="login" defaultValue={resetLogin || initialEmail || ''} placeholder="почта@example.com или @nickname" required />
                </label>

                {error && <p ref={alertRef} className="lf-alert lf-alert--error" role="alert">{error}</p>}

                <button className="lf-btn lf-btn--primary lf-btn--full" type="submit" disabled={submitting}>
                  {submitting ? 'Отправляем…' : 'Получить код восстановления →'}
                </button>

                <p className="lf-auth-switch">
                  Вспомнили пароль?{' '}
                  <button className="lf-inline-link" type="button" onClick={() => onSwitch('login')}>
                    Вернуться ко входу
                  </button>
                </p>
              </form>
            ) : (
              <form className="lf-form" onSubmit={handleResetConfirm} noValidate>
                <p className="lf-eyebrow">НОВЫЙ ПАРОЛЬ</p>
                <h2 className="lf-auth-modal__title" id="account-modal-title">Введите код и пароль</h2>
                {notice && <p className="lf-alert lf-alert--success" role="status">{notice}</p>}
                {resetDevCode && (
                  <p className="lf-alert lf-alert--success" role="status">
                    Локальный режим (без SMTP): ваш код восстановления — <strong>{resetDevCode}</strong> (также выведен в консоль сервера).
                  </p>
                )}

                <label className="lf-field">
                  <span>6-значный код</span>
                  <input className="lf-input" name="code" inputMode="numeric" maxLength="6" placeholder="000000" required />
                </label>

                <label className="lf-field">
                  <span>Новый пароль</span>
                  <input className="lf-input" type="password" name="new_password" minLength="8" placeholder="Минимум 8 символов" autoComplete="new-password" required />
                </label>

                <label className="lf-field">
                  <span>Повторите новый пароль</span>
                  <input className="lf-input" type="password" name="repeat_password" minLength="8" placeholder="Ещё раз пароль" autoComplete="new-password" required />
                </label>

                {error && <p ref={alertRef} className="lf-alert lf-alert--error" role="alert">{error}</p>}

                <button className="lf-btn lf-btn--primary lf-btn--full" type="submit" disabled={submitting}>
                  {submitting ? 'Сохраняем…' : 'Сохранить новый пароль →'}
                </button>

                <p className="lf-auth-switch">
                  <button className="lf-inline-link" type="button" onClick={() => setResetStep('request')}>
                    Запросить код заново
                  </button>
                </p>
              </form>
            )
          )}

          {mode === 'dashboard' && (
            <div className="lf-form">
              <p className="lf-eyebrow">АККАУНТ LIGHTFRAME</p>
              <h2 className="lf-auth-modal__title" id="account-modal-title">
                {user?.first_name || user?.name || 'Личный кабинет'}
              </h2>
              <p className="lf-auth-modal__sub">
                {user?.nickname ? `@${user.nickname} · ` : ''}
                {user?.role === 'admin' ? 'Администратор' : 'Клиент'}
              </p>
              <div className="lf-stack">
                <a className="lf-btn lf-btn--primary lf-btn--full" href="/profile">Открыть профиль →</a>
                {user?.role === 'admin' && (
                  <a className="lf-btn lf-btn--outline lf-btn--full" href="/admin-users">Панель администратора ↗</a>
                )}
                <button className="lf-btn lf-btn--ghost lf-btn--full" type="button" onClick={onLogout}>
                  Выйти из аккаунта
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
