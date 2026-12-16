export function navigate(to, { replace = false } = {}) {
  if (typeof window === 'undefined') return;
  const target = new URL(to, window.location.origin);
  if (target.origin !== window.location.origin) {
    window.location.href = target.href;
    return;
  }
  const nextUrl = `${target.pathname}${target.search}${target.hash}`;
  const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  if (nextUrl !== currentUrl) {
    if (replace) window.history.replaceState({}, '', nextUrl);
    else window.history.pushState({}, '', nextUrl);
  }
  window.dispatchEvent(new CustomEvent('lf:navigate', { detail: { pathname: target.pathname, hash: target.hash } }));

  if (target.hash) {
    const id = target.hash.slice(1);
    const scrollToTarget = (attempt = 0) => {
      const el = document.getElementById(id);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth' });
      } else if (attempt < 15) {
        setTimeout(() => scrollToTarget(attempt + 1), 40);
      }
    };
    requestAnimationFrame(() => scrollToTarget(0));
  } else {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }
}
