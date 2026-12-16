import { benefits as defaults } from '../data/content.js';

export default function Benefits({ content = {} }) {
  let items = defaults;
  try {
    if (content.benefits_json) {
      const parsed = JSON.parse(content.benefits_json);
      if (Array.isArray(parsed) && parsed.length) items = parsed;
    }
  } catch {}

  return (
    <section className="lf-section lf-benefits" id="benefits">
      <div className="lf-container">
        <div className="lf-section-head">
          <div>
            <p className="lf-eyebrow">{content.benefits_eyebrow || 'ПОДХОД К РАБОТЕ'}</p>
            <h2 className="lf-section-title">{content.benefits_title || 'Почему со мной комфортно сниматься'}</h2>
          </div>
          <p className="lf-section-note">Даже если это ваша первая профессиональная фотосессия.</p>
        </div>

        <div className="lf-benefits__grid">
          {items.map((item) => (
            <article className="lf-benefit-item" key={item.title}>
              <h3 className="lf-benefit-item__title">{item.title}</h3>
              <p className="lf-benefit-item__text">{item.text}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
