import { reviews } from '../data/content.js';

function parseList(value) {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function Reviews({ content = {} }) {
  const base = parseList(content.reviews_json);
  const live = parseList(content.live_reviews_json);
  const merged = [...live, ...base];
  const seen = new Set();
  const items = merged.filter((review) => {
    const key = `${review?.author || ''}|${review?.text || ''}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  const list = items.length ? items : reviews;

  return (
    <section className="lf-section lf-reviews" id="reviews">
      <div className="lf-container">
        <div className="lf-reviews__head">
          <p className="lf-eyebrow">{content.reviews_eyebrow || 'ОТЗЫВЫ'}</p>
          <h2 className="lf-section-title">{content.reviews_title || 'После съёмки'}</h2>
        </div>
        <div className="lf-reviews__grid">
          {list.map((review, index) => (
            <article className="lf-review-card" key={`${review.author}-${index}`}>
              <span className="lf-review-card__quote" aria-hidden="true">“</span>
              <p className="lf-review-card__text">{review.text}</p>
              <div className="lf-review-card__footer">
                <strong className="lf-review-card__author">{review.author}</strong>
                {review.meta && <span className="lf-review-card__meta">{review.meta}</span>}
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
