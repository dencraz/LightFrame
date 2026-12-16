import React from 'react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    console.error('LightFrame UI error:', error, info?.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            minHeight: '100vh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '24px',
            backgroundColor: 'var(--color-bg, #151814)',
            color: 'var(--color-text, #f2efe9)',
          }}
        >
          <div style={{ maxWidth: '440px', width: '100%' }}>
            <p className="lf-eyebrow">СБОЙ ИНТЕРФЕЙСА</p>
            <h1 className="lf-section-title" style={{ marginBottom: '12px' }}>
              Что-то пошло не так
            </h1>
            <p className="lf-section-note" style={{ marginBottom: '24px' }}>
              Произошла непредвиденная ошибка при отображении страницы. Попробуйте обновить экран или вернуться на главную.
            </p>
            <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="lf-btn lf-btn--primary"
                onClick={() => window.location.reload()}
              >
                Обновить страницу
              </button>
              <a className="lf-btn lf-btn--outline" href="/">
                На главную
              </a>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
