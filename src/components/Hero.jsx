export default function Hero({ onBooking, content = {} }) {
  return (
    <section className="lf-hero" id="hero">
      <div className="lf-container lf-hero__inner">
        <div className="lf-hero__content">
          <p className="lf-eyebrow">{content.hero_eyebrow || 'ФОТОГРАФИЯ С ХАРАКТЕРОМ'}</p>
          <h1 className="lf-hero__title">
            {content.hero_title || 'Фотографии, которые остаются с вами надолго'}
          </h1>
          <p className="lf-hero__text">
            {content.hero_text ||
              'Снимаю портреты, предметы и атмосферные пейзажи. Довожу каждый кадр вручную — без шаблонных фильтров и спешки.'}
          </p>
          <div className="lf-hero__actions">
            <button className="lf-btn lf-btn--primary" type="button" onClick={() => onBooking()}>
              Оставить заявку
            </button>
            <a className="lf-link-arrow" href="#services">
              Смотреть услуги <span>→</span>
            </a>
          </div>
        </div>

        <div className="lf-hero__visual" aria-hidden="true">
          <svg className="lf-aperture-art" viewBox="0 0 460 460" fill="none" xmlns="http://www.w3.org/2000/svg">
            <polygon points="48,132 412,334 412,392 48,190" fill="var(--art-terracotta)" opacity="0.88" />
            <rect x="128" y="56" width="210" height="336" transform="rotate(-14 233 224)" stroke="var(--art-line)" strokeWidth="1.2" strokeDasharray="4 4" />
            <rect x="136" y="72" width="196" height="312" stroke="var(--art-line)" strokeWidth="1.2" />
            <circle cx="326" cy="112" r="56" fill="var(--art-peach)" />
            <circle cx="222" cy="264" r="96" fill="var(--art-disc)" />
            <g stroke="var(--art-disc-line)" strokeWidth="1.5" opacity="0.55">
              <line x1="222" y1="226" x2="296" y2="205" />
              <line x1="255" y1="245" x2="310" y2="296" />
              <line x1="255" y1="283" x2="222" y2="360" />
              <line x1="222" y1="302" x2="148" y2="323" />
              <line x1="189" y1="283" x2="134" y2="232" />
              <line x1="189" y1="245" x2="222" y2="168" />
            </g>
            <polygon points="222,226 255,245 255,283 222,302 189,283 189,245" fill="var(--color-bg)" />
          </svg>
        </div>
      </div>

      <div className="lf-hero__strip">
        <div className="lf-container lf-hero__strip-inner">
          <span>ПОРТРЕТЫ</span>
          <span>ЛИЧНЫЙ БРЕНД</span>
          <span>LOVE STORY</span>
          <span>СЕМЕЙНАЯ СЪЁМКА</span>
          <span>БРЕНДЫ И ТОВАРЫ</span>
          <span>ТВОРЧЕСКИЕ ОБРАЗЫ</span>
        </div>
      </div>
    </section>
  );
}
