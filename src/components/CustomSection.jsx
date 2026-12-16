import SafeImage from './SafeImage.jsx';

export default function CustomSection({ block, onBooking }) {
  if (!block) return null;

  const renderAction = () => {
    if (!block.button_text || block.button_action === 'none') return null;
    if (block.button_action === 'link' && block.button_url) {
      const isExternal = /^https?:\/\//i.test(block.button_url);
      return (
        <a
          className="lf-btn lf-btn--primary"
          href={block.button_url}
          target={isExternal ? '_blank' : undefined}
          rel={isExternal ? 'noreferrer' : undefined}
        >
          {block.button_text}
        </a>
      );
    }
    return (
      <button
        className="lf-btn lf-btn--primary"
        type="button"
        onClick={() => onBooking?.(block.title || '')}
      >
        {block.button_text}
      </button>
    );
  };

  if (block.type === 'banner') {
    return (
      <section className="lf-section lf-custom-section" id={block.id}>
        <div className="lf-container">
          <div className="lf-cta-banner">
            <div>
              {block.eyebrow && <p className="lf-eyebrow">{block.eyebrow}</p>}
              {block.title && <h2>{block.title}</h2>}
              {block.text && <p>{block.text}</p>}
            </div>
            <div className="lf-cta-banner__actions">{renderAction()}</div>
          </div>
        </div>
      </section>
    );
  }

  if (block.type === 'cards') {
    const items = Array.isArray(block.items) ? block.items : [];
    return (
      <section className="lf-section lf-custom-section" id={block.id}>
        <div className="lf-container">
          <div className="lf-section-head">
            <div>
              {block.eyebrow && <p className="lf-eyebrow">{block.eyebrow}</p>}
              {block.title && <h2 className="lf-section-title">{block.title}</h2>}
            </div>
            {block.text && <p className="lf-section-note">{block.text}</p>}
          </div>
          {items.length > 0 && (
            <div className="lf-benefits__grid">
              {items.map((item, idx) => (
                <article className="lf-benefit-item" key={idx}>
                  <span className="lf-benefit-item__num">{String(idx + 1).padStart(2, '0')}</span>
                  {item.title && <h3 className="lf-benefit-item__title">{item.title}</h3>}
                  {item.text && <p className="lf-benefit-item__text">{item.text}</p>}
                </article>
              ))}
            </div>
          )}
          {block.button_text && block.button_action !== 'none' && (
            <div style={{ marginTop: '28px' }}>{renderAction()}</div>
          )}
        </div>
      </section>
    );
  }

  if (block.type === 'text_image') {
    return (
      <section className="lf-section lf-custom-section" id={block.id}>
        <div className="lf-container lf-custom-split">
          <div className="lf-custom-split__content">
            {block.eyebrow && <p className="lf-eyebrow">{block.eyebrow}</p>}
            {block.title && <h2 className="lf-section-title">{block.title}</h2>}
            {block.text && (
              <div className="lf-custom-text">
                {String(block.text).split('\n').filter(Boolean).map((line, i) => (
                  <p key={i}>{line}</p>
                ))}
              </div>
            )}
            {block.button_text && block.button_action !== 'none' && (
              <div style={{ marginTop: '24px' }}>{renderAction()}</div>
            )}
          </div>
          <figure className="lf-custom-split__media">
            <SafeImage src={block.image_url} alt={block.title || 'Изображение блока'} />
          </figure>
        </div>
      </section>
    );
  }

  // Default: 'text' block
  return (
    <section className="lf-section lf-custom-section" id={block.id}>
      <div className="lf-container lf-custom-text-block">
        {block.eyebrow && <p className="lf-eyebrow">{block.eyebrow}</p>}
        {block.title && <h2 className="lf-section-title">{block.title}</h2>}
        {block.text && (
          <div className="lf-custom-text">
            {String(block.text).split('\n').filter(Boolean).map((line, i) => (
              <p key={i}>{line}</p>
            ))}
          </div>
        )}
        {block.button_text && block.button_action !== 'none' && (
          <div style={{ marginTop: '24px' }}>{renderAction()}</div>
        )}
      </div>
    </section>
  );
}
