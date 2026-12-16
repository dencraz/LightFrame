import { useEffect, useState } from 'react';
import { navigate } from '../router.js';

const defaultLinks = [
  ['services', 'Услуги'],
  ['portfolio', 'Портфолио'],
  ['benefits', 'Преимущества'],
  ['about', 'Обо мне'],
  ['reviews', 'Отзывы'],
  ['contacts', 'Контакты'],
];

export default function Header({
  theme,
  onThemeToggle,
  onBooking,
  user,
  onLogin,
  onRegister,
  sections,
  isHome = true,
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [isMobileNav, setIsMobileNav] = useState(() => (
    typeof window !== 'undefined' && window.matchMedia('(max-width: 1120px)').matches
  ));

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 1120px)');
    const onChange = () => {
      setIsMobileNav(mq.matches);
      if (!mq.matches) setMenuOpen(false);
    };
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKeyDown = (event) => { if (event.key === 'Escape') setMenuOpen(false); };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [menuOpen]);

  const visibleLinks = sections
    ? sections.map((id) => defaultLinks.find(([key]) => key === id)).filter(Boolean)
    : defaultLinks;

  const navHref = (id) => (isHome ? `#${id}` : `/#${id}`);

  return (
    <header className="lf-header">
      <div className="lf-header__inner">
        <a className="lf-header__logo lf-header__logo--banner" href={isHome ? '#hero' : '/'} aria-label="LightFrame — на главную">
          <img
            className="lf-brand-banner lf-brand-banner--header"
            src={theme === 'light' ? '/brand/banner-black.svg' : '/brand/banner-white.svg'}
            alt="LightFrame"
            decoding="async"
          />
        </a>

        <nav
          className={`lf-header__nav${menuOpen ? ' lf-header__nav--open' : ''}`}
          id="main-nav"
          aria-label="Основная навигация"
          aria-hidden={isMobileNav && !menuOpen ? true : undefined}
          inert={isMobileNav && !menuOpen ? true : undefined}
        >
          <ul className="lf-header__nav-list">
            {visibleLinks.map(([id, label]) => (
              <li className="lf-header__nav-item" key={id}>
                <a
                  className="lf-header__nav-link"
                  href={navHref(id)}
                  onClick={(e) => {
                    setMenuOpen(false);
                    if (!isHome) {
                      e.preventDefault();
                      navigate(`/#${id}`);
                    }
                  }}
                >
                  {label}
                </a>
              </li>
            ))}
          </ul>
          <div className="lf-header__drawer-actions">
            {user ? (
              <>
                <a className="lf-btn lf-btn--outline lf-btn--full" href="/profile" onClick={() => setMenuOpen(false)}>
                  Личный кабинет (@{user.nickname || user.name})
                </a>
                {user.role === 'admin' && (
                  <a className="lf-btn lf-btn--outline lf-btn--full" href="/admin-users" onClick={() => setMenuOpen(false)}>
                    Панель администратора
                  </a>
                )}
              </>
            ) : (
              <>
                <button className="lf-btn lf-btn--outline lf-btn--full" type="button" onClick={() => { setMenuOpen(false); onLogin?.(); }}>
                  Войти
                </button>
                <button className="lf-btn lf-btn--outline lf-btn--full" type="button" onClick={() => { setMenuOpen(false); onRegister?.(); }}>
                  Регистрация
                </button>
              </>
            )}
            {onBooking && (
              <button className="lf-btn lf-btn--primary lf-btn--full" type="button" onClick={() => { setMenuOpen(false); onBooking(); }}>
                Оставить заявку
              </button>
            )}
          </div>
        </nav>

        <div className="lf-header__actions">
          <button
            className="lf-theme-toggle"
            type="button"
            onClick={onThemeToggle}
            aria-label={`Включить ${theme === 'dark' ? 'светлую' : 'тёмную'} тему`}
            title={theme === 'dark' ? 'Светлая тема' : 'Тёмная тема'}
          >
            {theme === 'dark' ? (
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
              </svg>
            ) : (
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
              </svg>
            )}
          </button>

          {user ? (
            <a className="lf-header__user" href="/profile" aria-label="Открыть личный кабинет">
              <span className="lf-header__avatar">
                {user.avatar_url ? (
                  <img src={user.avatar_url} alt="" />
                ) : (
                  <span>{(user.first_name || user.name || '?').charAt(0).toUpperCase()}</span>
                )}
              </span>
              <span className="lf-header__user-meta">
                <span className="lf-header__user-nick">@{user.nickname || user.name || 'профиль'}</span>
                <span className="lf-header__user-sub">Личный кабинет</span>
              </span>
              <span className="lf-header__user-caret" aria-hidden="true">⌄</span>
            </a>
          ) : (
            <div className="lf-header__auth-group">
              <button className="lf-header__text-btn" type="button" onClick={onLogin}>Войти</button>
              <button className="lf-header__text-btn lf-header__text-btn--muted" type="button" onClick={onRegister}>Регистрация</button>
            </div>
          )}

          {onBooking && (
            <button className="lf-btn lf-btn--primary lf-header__cta" type="button" onClick={() => onBooking()}>
              Оставить заявку
            </button>
          )}

          <button
            className={`lf-burger${menuOpen ? ' lf-burger--active' : ''}`}
            type="button"
            aria-label={menuOpen ? 'Закрыть меню' : 'Открыть меню'}
            aria-expanded={menuOpen}
            aria-controls="main-nav"
            onClick={() => setMenuOpen((open) => !open)}
          >
            <span /><span /><span />
          </button>
        </div>
      </div>
    </header>
  );
}
