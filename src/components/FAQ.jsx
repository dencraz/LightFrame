import { useState } from 'react';
import { questions } from '../data/content.js';

export default function FAQ({ content = {} }) {
  const [openIndex, setOpenIndex] = useState(0);
  let items = questions;
  try { if (content.questions_json) items = JSON.parse(content.questions_json); } catch {}

  return (
    <section className="lf-section lf-faq" id="faq">
      <div className="lf-container lf-faq__inner">
        <div className="lf-faq__lead">
          <p className="lf-eyebrow">{content.faq_eyebrow || 'ЧАСТЫЕ ВОПРОСЫ'}</p>
          <h2 className="lf-section-title">{content.faq_title || 'Перед съёмкой'}</h2>
        </div>
        <div className="lf-faq__list">
          {items.map((item, index) => {
            const isOpen = openIndex === index;
            return (
              <article className={`lf-faq-item${isOpen ? ' lf-faq-item--open' : ''}`} key={item.question}>
                <button
                  className="lf-faq-item__btn"
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenIndex(isOpen ? null : index)}
                >
                  <span>{item.question}</span>
                  <span className="lf-faq-item__icon" aria-hidden="true">{isOpen ? '−' : '+'}</span>
                </button>
                {isOpen && (
                  <div className="lf-faq-item__body">
                    <p>{item.answer}</p>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
