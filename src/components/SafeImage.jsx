import { useEffect, useState } from 'react';

export default function SafeImage({
  src,
  alt = '',
  className = '',
  loading = 'lazy',
  fallbackText = 'Изображение недоступно',
  compact = false,
}) {
  const [failed, setFailed] = useState(!src);

  useEffect(() => {
    setFailed(!src);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={`lf-img-placeholder${compact ? ' lf-img-placeholder--compact' : ''}${className ? ` ${className}` : ''}`}
        role="img"
        aria-label={alt || fallbackText}
      >
        <img
          className="lf-img-placeholder__brand lf-img-placeholder__brand--dark"
          src="/brand/camera-white.png"
          alt=""
          aria-hidden="true"
          decoding="async"
        />
        <img
          className="lf-img-placeholder__brand lf-img-placeholder__brand--light"
          src="/brand/camera-black.png"
          alt=""
          aria-hidden="true"
          decoding="async"
        />
        {!compact && <span>{fallbackText}</span>}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      className={className || undefined}
      loading={loading}
      onError={() => setFailed(true)}
    />
  );
}
