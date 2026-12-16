import { useEffect, useState } from 'react';

export default function ProtectedImage({ src, alt = '', className = '', ...rest }) {
  const [blobUrl, setBlobUrl] = useState('');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!src) {
      setBlobUrl('');
      setFailed(false);
      return undefined;
    }

    // Public images don't need auth fetch
    if (!src.startsWith('/bookings/')) {
      setBlobUrl(src);
      setFailed(false);
      return undefined;
    }

    let active = true;
    let objectUrl = '';
    const controller = new AbortController();
    fetch(src, {
      credentials: 'include',
      signal: controller.signal,
    })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.blob();
      })
      .then((blob) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        setBlobUrl(objectUrl);
        setFailed(false);
      })
      .catch((err) => {
        if (err.name !== 'AbortError' && active) {
          setBlobUrl('');
          setFailed(true);
        }
      });

    return () => {
      active = false;
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [src]);

  if (failed) {
    return (
      <div
        className={`lf-img-fallback ${className}`.trim()}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: '100%',
          height: '100%',
          fontSize: '12px',
          color: 'var(--color-text-muted)',
        }}
      >
        Нет доступа
      </div>
    );
  }

  if (!blobUrl) {
    return (
      <div
        className={`lf-img-loading ${className}`.trim()}
        aria-hidden="true"
        style={{
          width: '100%',
          height: '100%',
          background: 'var(--color-surface)',
          opacity: 0.5,
        }}
      />
    );
  }

  return <img src={blobUrl} alt={alt} className={className} {...rest} />;
}
