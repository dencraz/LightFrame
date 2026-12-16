import { useEffect, useState } from 'react';
import { LEGAL_DOCS } from '../data/legalDocs.js';
import Header from './Header.jsx';
import Footer from './Footer.jsx';

function getInitialDocId() {
  try {
    const params = new URLSearchParams(window.location.search);
    const tab = params.get('doc') || params.get('tab') || window.location.hash.replace(/^#/, '');
    if (tab && LEGAL_DOCS.some((d) => d.id === tab)) return tab;
  } catch {}
  return LEGAL_DOCS[0].id;
}

export default function LegalPage({ user, theme, onThemeToggle, onLogin, onRegister }) {
  const [activeId, setActiveId] = useState(getInitialDocId);

  useEffect(() => {
    const onPop = () => setActiveId(getInitialDocId());
    window.addEventListener('popstate', onPop);
    window.addEventListener('lf:navigate', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      window.removeEventListener('lf:navigate', onPop);
    };
  }, []);

  const doc = LEGAL_DOCS.find((item) => item.id === activeId) || LEGAL_DOCS[0];

  const selectDoc = (id) => {
    setActiveId(id);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('doc', id);
      window.history.replaceState({}, '', `${url.pathname}${url.search}`);
    } catch {}
  };

  return (
    <div className="lf-page">
      <Header
        theme={theme}
        onThemeToggle={onThemeToggle}
        user={user}
        onLogin={onLogin}
        onRegister={onRegister}
        isHome={false}
      />

      <main className="lf-container lf-legal-page">
        <a className="lf-back-link" href="/">← На главную</a>

        <div className="lf-legal-page__head">
          <p className="lf-eyebrow">ПРАВОВАЯ ИНФОРМАЦИЯ</p>
          <h1 className="lf-legal-page__title">Правовые документы и согласия</h1>
          <p className="lf-legal-page__sub">
            Официальные положения об обработке персональных данных, хранении в браузере, публикации снимков и рассылках сайта LightFrame.
          </p>
        </div>

        <div className="lf-legal-page__layout">
          <aside className="lf-legal-page__sidebar" aria-label="Список документов">
            {LEGAL_DOCS.map((item, idx) => {
              const active = item.id === doc.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`lf-legal-doc-nav-btn${active ? ' lf-legal-doc-nav-btn--active' : ''}`}
                  onClick={() => selectDoc(item.id)}
                >
                  <span className="lf-legal-doc-nav-btn__index">0{idx + 1}</span>
                  <div>
                    <strong>{item.tab}</strong>
                    <small>{item.title}</small>
                  </div>
                </button>
              );
            })}
          </aside>

          <article className="lf-legal-page__card">
            <div className="lf-legal-page__meta">
              <p className="lf-eyebrow">ДОКУМЕНТ · {doc.tab.toUpperCase()}</p>
              <h2 className="lf-legal-page__doc-title">{doc.title}</h2>
              <p className="lf-legal-page__operator">{doc.operator}</p>
            </div>

            <div className="lf-legal-page__content">
              {doc.paragraphs.map((paragraph, index) => (
                <p key={index}>{paragraph}</p>
              ))}
            </div>
          </article>
        </div>
      </main>

      <Footer isHome={false} />
    </div>
  );
}
