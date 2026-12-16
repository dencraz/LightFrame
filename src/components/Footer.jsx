import { useEffect, useState } from 'react';
import { navigate } from '../router.js';

const footerLinks = [
  ['hero', 'Главная'],
  ['services', 'Услуги'],
  ['portfolio', 'Портфолио'],
  ['about', 'Обо мне'],
  ['reviews', 'Отзывы'],
];

function readCurrentTheme() {
  if (typeof document === 'undefined') return 'dark';
  return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
}

export default function Footer({ isHome = true }) {
  const [currentTheme, setCurrentTheme] = useState(readCurrentTheme);

  useEffect(() => {
    const sync = () => setCurrentTheme(readCurrentTheme());
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
  }, []);

  return (
    <footer className="lf-footer">
      <div className="lf-container lf-footer__inner">
        <div className="lf-footer__brand-col">
          <a className="lf-footer__logo lf-footer__logo--banner" href="/" aria-label="LightFrame — на главную">
            <img
              className="lf-brand-banner lf-brand-banner--footer"
              src={currentTheme === 'light' ? '/brand/banner-black.svg' : '/brand/banner-white.svg'}
              alt="LightFrame"
              decoding="async"
            />
          </a>
          <p className="lf-footer__desc">Фотограф: портреты, предметная съёмка, косплей и пейзажи.</p>
        </div>

        <nav className="lf-footer__nav" aria-label="Навигация в подвале">
          {footerLinks.map(([id, label]) => (
            <a
              key={id}
              href={isHome ? `#${id}` : `/#${id}`}
              onClick={(e) => {
                if (!isHome) {
                  e.preventDefault();
                  navigate(`/#${id}`);
                }
              }}
            >
              {label}
            </a>
          ))}
        </nav>

        <div className="lf-footer__socials">
          <a href="mailto:hello@example.com">Email</a>
          <a
            href={isHome ? '#contacts' : '/#contacts'}
            onClick={(e) => {
              if (!isHome) {
                e.preventDefault();
                navigate('/#contacts');
              }
            }}
          >
            Контакты
          </a>
        </div>
      </div>

      <div className="lf-container lf-footer__bottom">
        <div className="lf-footer__legal">
          <span>© {new Date().getFullYear()} LightFrame. Все права защищены.</span>
          <a className="lf-inline-link" href="/legal">Правовые документы и согласия</a>
        </div>
        <span className="lf-footer__email-plain">hello@example.com</span>
      </div>
    </footer>
  );
}
