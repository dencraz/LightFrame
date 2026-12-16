import { useEffect } from 'react';
import ProtectedImage from './ProtectedImage.jsx';

export default function PhotoLightbox({ items = [], index = -1, onClose, onChangeIndex, onDownload, onToggleSelect }) {
  const isOpen = index >= 0 && index < items.length;
  const current = isOpen ? items[index] : null;

  useEffect(() => {
    if (!isOpen) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose?.();
      else if (event.key === 'ArrowRight' && items.length > 1) {
        onChangeIndex?.((index + 1) % items.length);
      } else if (event.key === 'ArrowLeft' && items.length > 1) {
        onChangeIndex?.((index - 1 + items.length) % items.length);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, index, items.length, onClose, onChangeIndex]);

  if (!isOpen || !current) return null;

  const src = typeof current === 'string' ? current : current.image_url || current.src;
  const title = typeof current === 'string' ? '' : current.title || current.original_name || '';

  return (
    <div
      className="lf-lightbox"
      role="dialog"
      aria-modal="true"
      aria-label="Просмотр фотографии на весь экран"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose?.(); }}
    >
      <div className="lf-lightbox__top">
        <span className="lf-lightbox__counter">
          {String(index + 1).padStart(2, '0')} / {String(items.length).padStart(2, '0')}
          {title ? ` · ${title}` : ''}
        </span>
        <div className="lf-lightbox__actions">
          {onToggleSelect && typeof current === 'object' && current !== null && (
            <button
              className={`lf-btn lf-btn--sm ${current.is_selected ? 'lf-btn--primary' : 'lf-btn--outline'}`}
              type="button"
              onClick={() => onToggleSelect(current, index)}
            >
              {current.is_selected ? '♥ На ретуши' : '♡ На ретушь'}
            </button>
          )}
          {onDownload && (
            <button
              className="lf-btn lf-btn--outline lf-btn--sm"
              type="button"
              onClick={() => onDownload(current, index)}
            >
              ↓ Скачать фото
            </button>
          )}
          <button
            className="lf-lightbox__close"
            type="button"
            aria-label="Закрыть просмотр"
            onClick={onClose}
          >
            ×
          </button>
        </div>
      </div>

      <div className="lf-lightbox__stage">
        {items.length > 1 && (
          <button
            className="lf-lightbox__nav lf-lightbox__nav--prev"
            type="button"
            aria-label="Предыдущее фото"
            onClick={() => onChangeIndex?.((index - 1 + items.length) % items.length)}
          >
            ←
          </button>
        )}

        {typeof src === 'string' && src.startsWith('/bookings/') ? (
          <ProtectedImage className="lf-lightbox__img" src={src} alt={title || `Фото ${index + 1}`} />
        ) : (
          <img className="lf-lightbox__img" src={src} alt={title || `Фото ${index + 1}`} />
        )}

        {items.length > 1 && (
          <button
            className="lf-lightbox__nav lf-lightbox__nav--next"
            type="button"
            aria-label="Следующее фото"
            onClick={() => onChangeIndex?.((index + 1) % items.length)}
          >
            →
          </button>
        )}
      </div>
    </div>
  );
}
