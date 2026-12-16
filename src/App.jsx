import { useCallback, useEffect, useState } from 'react';
import Header from './components/Header.jsx';
import Hero from './components/Hero.jsx';
import Services from './components/Services.jsx';
import Portfolio from './components/Portfolio.jsx';
import Benefits from './components/Benefits.jsx';
import About from './components/About.jsx';
import Reviews from './components/Reviews.jsx';
import FAQ from './components/FAQ.jsx';
import Contacts from './components/Contacts.jsx';
import Footer from './components/Footer.jsx';
import BookingModal from './components/BookingModal.jsx';
import AccountModal from './components/AccountModal.jsx';
import CustomSection from './components/CustomSection.jsx';
import ProfilePage from './components/ProfilePage.jsx';
import AdminUsersPage from './components/AdminUsersPage.jsx';
import PortfolioDetailPage from './components/PortfolioDetailPage.jsx';
import ServiceDetailPage from './components/ServiceDetailPage.jsx';
import LegalPage from './components/LegalPage.jsx';
import { apiRequest } from './api.js';
import { navigate } from './router.js';

export default function App() {
  const [theme, setTheme] = useState(() => {
    try {
      const stored = localStorage.getItem('theme');
      if (stored === 'light' || stored === 'dark') return stored;
    } catch {}
    try {
      return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });
  const [booking, setBooking] = useState({ open: false, service: '' });
  const [user, setUser] = useState(() => { try { return JSON.parse(localStorage.getItem('lf_user') || 'null'); } catch { return null; } });
  const [accountOpen, setAccountOpen] = useState(false);
  const [accountMode, setAccountMode] = useState('login');
  const [accountNotice, setAccountNotice] = useState('');
  const [accountEmail, setAccountEmail] = useState('');
  const [showToTop, setShowToTop] = useState(false);
  const [siteContent, setSiteContent] = useState({});
  const [pathname, setPathname] = useState(() => window.location.pathname);

  const openBooking = useCallback((service = '') => setBooking({ open: true, service }), []);
  const closeBooking = useCallback(() => setBooking({ open: false, service: '' }), []);
  const openLegal = useCallback(() => { setBooking({ open: false, service: '' }); setAccountOpen(false); navigate('/legal'); }, []);
  const closeAccount = useCallback(() => setAccountOpen(false), []);
  const openAccount = (mode) => {
    setAccountMode(mode);
    setAccountNotice('');
    setAccountEmail('');
    setAccountOpen(true);
  };
  const switchAccount = (mode, options = {}) => {
    setAccountMode(mode);
    setAccountNotice(options.notice || '');
    setAccountEmail(options.email || '');
  };
  const loginSuccess = (_token, loggedInUser) => {
    setUser(loggedInUser);
    try {
      localStorage.removeItem('lf_token');
      localStorage.setItem('lf_user', JSON.stringify(loggedInUser));
    } catch {}
    setAccountOpen(false);
    setAccountNotice('');
  };
  const logout = () => {
    fetch('/logout', { method: 'POST', credentials: 'include' }).catch(() => {});
    try {
      localStorage.removeItem('lf_token');
      localStorage.removeItem('lf_user');
    } catch {}
    setUser(null);
    setAccountOpen(false);
    if (window.location.pathname === '/profile' || window.location.pathname === '/admin-users') {
      navigate('/', { replace: true });
    }
  };

  useEffect(() => {
    const onUnauthorized = () => {
        setUser(null);
      setAccountMode('login');
      setAccountNotice('Сессия истекла. Войдите в аккаунт заново, чтобы продолжить.');
      setAccountOpen(true);
    };
    window.addEventListener('lf:unauthorized', onUnauthorized);
    return () => window.removeEventListener('lf:unauthorized', onUnauthorized);
  }, []);

  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    apiRequest(`/users/${user.id}`)
      .then(({ response, data }) => {
        if (!cancelled && response.ok) {
          const refreshedUser = { ...data, id: data.id ?? data.user_id };
          setUser(refreshedUser);
          try { localStorage.setItem('lf_user', JSON.stringify(refreshedUser)); } catch {}
        }
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [user?.id]);

  useEffect(() => {
    document.documentElement.classList.toggle('theme-light', theme === 'light');
    document.documentElement.setAttribute('data-theme', theme);
    try { localStorage.setItem('theme', theme); } catch {}
  }, [theme]);

  useEffect(() => {
    const titles = {
      '/': 'LightFrame — фотограф',
      '/profile': 'Личный кабинет — LightFrame',
      '/admin-users': 'Панель администратора — LightFrame',
      '/legal': 'Правовые документы — LightFrame',
    };
    let title = titles[pathname];
    if (!title) {
      if (/^\/portfolio\/\d+$/.test(pathname)) title = 'Фотосерия — LightFrame';
      else if (/^\/services\/\d+$/.test(pathname)) title = 'Услуга — LightFrame';
      else title = 'Страница не найдена — LightFrame';
    }
    document.title = title;
    const canonical = document.querySelector('link[rel="canonical"]');
    if (canonical) canonical.setAttribute('href', `${window.location.origin}${pathname}`);
  }, [pathname]);

  useEffect(() => {
    const update = () => setShowToTop(window.scrollY > 400);
    window.addEventListener('scroll', update, { passive: true });
    update();
    return () => window.removeEventListener('scroll', update);
  }, []);

  useEffect(() => {
    fetch('/site-content')
      .then((response) => (response.ok ? response.json() : {}))
      .then(setSiteContent)
      .catch(() => {});
  }, []);

  useEffect(() => {
    const syncPath = () => {
      setPathname(window.location.pathname);
      if (window.location.hash) {
        const targetId = window.location.hash.slice(1);
        requestAnimationFrame(() => {
          const el = document.getElementById(targetId);
          if (el) el.scrollIntoView({ behavior: 'smooth' });
        });
      }
    };
    window.addEventListener('popstate', syncPath);
    window.addEventListener('lf:navigate', syncPath);

    const onDocumentClick = (event) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = event.target.closest?.('a[href]');
      if (!anchor) return;
      if (anchor.target && anchor.target !== '_self') return;
      if (anchor.hasAttribute('download')) return;
      const href = anchor.getAttribute('href');
      if (!href || href.startsWith('mailto:') || href.startsWith('tel:')) return;
      if (href.startsWith('#')) return;
      const url = new URL(anchor.href, window.location.origin);
      if (url.origin !== window.location.origin) return;
      if (url.pathname.startsWith('/uploads/')) return;
      event.preventDefault();
      navigate(`${url.pathname}${url.search}${url.hash}`);
    };

    document.addEventListener('click', onDocumentClick);
    return () => {
      window.removeEventListener('popstate', syncPath);
      window.removeEventListener('lf:navigate', syncPath);
      document.removeEventListener('click', onDocumentClick);
    };
  }, []);

  const toggleTheme = () => setTheme((current) => (current === 'dark' ? 'light' : 'dark'));
  const globalModals = (
    <>
      <BookingModal
        isOpen={booking.open}
        initialService={booking.service}
        onClose={closeBooking}
        user={user}
        onOpenLogin={() => openAccount('login')}
        onOpenRegister={() => openAccount('register')}
        onOpenLegal={openLegal}
      />
      {accountOpen && (
        <AccountModal
          mode={accountMode}
          onSwitch={switchAccount}
          onClose={closeAccount}
          user={user}
          onLoginSuccess={loginSuccess}
          onLogout={logout}
          successNotice={accountNotice}
          initialEmail={accountEmail}
          onOpenLegal={openLegal}
        />
      )}
    </>
  );

  if (pathname === '/profile') {
    return (
      <>
        <ProfilePage
          user={user}
          onUserUpdated={(updatedUser) => {
            setUser(updatedUser);
            try { localStorage.setItem('lf_user', JSON.stringify(updatedUser)); } catch {}
          }}
          onLogout={logout}
          theme={theme}
          onThemeToggle={toggleTheme}
        />
        {globalModals}
      </>
    );
  }

  if (pathname === '/admin-users') {
    return (
      <>
        <AdminUsersPage user={user} onLogout={logout} theme={theme} onThemeToggle={toggleTheme} />
        {globalModals}
      </>
    );
  }

  if (/^\/portfolio\/\d+$/.test(pathname)) {
    return (
      <>
        <PortfolioDetailPage
          user={user}
          theme={theme}
          onThemeToggle={toggleTheme}
          onBooking={openBooking}
          onLogin={() => openAccount('login')}
          onRegister={() => openAccount('register')}
        />
        {globalModals}
      </>
    );
  }

  if (pathname === '/legal') {
    return (
      <>
        <LegalPage
          user={user}
          theme={theme}
          onThemeToggle={toggleTheme}
          onLogin={() => openAccount('login')}
          onRegister={() => openAccount('register')}
        />
        {globalModals}
      </>
    );
  }

  if (/^\/services\/\d+$/.test(pathname)) {
    return (
      <>
        <ServiceDetailPage
          user={user}
          theme={theme}
          onThemeToggle={toggleTheme}
          onBooking={openBooking}
          onLogin={() => openAccount('login')}
          onRegister={() => openAccount('register')}
        />
        {globalModals}
      </>
    );
  }

  if (pathname !== '/' && pathname !== '/index.html') {
    return (
      <div className="lf-app">
        <Header
          theme={theme}
          onThemeToggle={toggleTheme}
          onBooking={() => openBooking('')}
          user={user}
          onLogin={() => openAccount('login')}
          onRegister={() => openAccount('register')}
          isHome={false}
        />
        <main className="lf-section">
          <div className="lf-container" style={{ paddingTop: '48px', paddingBottom: '64px' }}>
            <p className="lf-eyebrow">ОШИБКА 404</p>
            <h1 className="lf-section-title" style={{ marginBottom: '12px' }}>Страница не найдена</h1>
            <p className="lf-section-note" style={{ marginBottom: '28px', maxWidth: '520px' }}>
              Возможно, ссылка устарела или в адресе допущена опечатка. Вы можете вернуться на главную страницу или перейти в портфолио.
            </p>
            <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
              <a className="lf-btn lf-btn--primary" href="/">На главную</a>
              <a className="lf-btn lf-btn--outline" href="/#portfolio">Смотреть портфолио</a>
            </div>
          </div>
        </main>
        <Footer isHome={false} />
        {globalModals}
      </div>
    );
  }

  let customBlocks = [];
  try {
    if (siteContent.custom_blocks_json) {
      const parsed = JSON.parse(siteContent.custom_blocks_json);
      if (Array.isArray(parsed)) customBlocks = parsed.filter((b) => b && b.id);
    }
  } catch {}

  const sections = {
    services: <Services onBooking={openBooking} user={user} onLogin={() => openAccount('login')} content={siteContent} />,
    portfolio: <Portfolio user={user} onLogin={() => openAccount('login')} content={siteContent} />,
    benefits: <Benefits content={siteContent} />,
    about: <About content={siteContent} />,
    reviews: <Reviews content={siteContent} />,
    faq: <FAQ content={siteContent} />,
    contacts: <Contacts content={siteContent} onBooking={openBooking} />,
    ...Object.fromEntries(
      customBlocks.map((block) => [block.id, <CustomSection block={block} onBooking={openBooking} />])
    ),
  };

  const homeSectionKeys = ['services', 'portfolio', 'about', 'benefits', 'reviews', 'faq', 'contacts'];
  let sectionOrder = homeSectionKeys.filter((k) => sections[k]);
  try {
    if (siteContent.section_order) {
      sectionOrder = [...new Set(JSON.parse(siteContent.section_order).filter((key) => sections[key]))];
    }
  } catch {}

  return (
    <div className="lf-page">
      <Header
        theme={theme}
        onThemeToggle={toggleTheme}
        onBooking={openBooking}
        user={user}
        onLogin={() => (user ? openAccount('dashboard') : openAccount('login'))}
        onRegister={() => openAccount('register')}
        sections={sectionOrder}
        isHome
      />
      <main>
        <Hero onBooking={openBooking} content={siteContent} />
        {sectionOrder.map((key) => (
          <div key={key} className="lf-section-slot">{sections[key]}</div>
        ))}
      </main>
      <Footer isHome />
      <button
        className={`lf-to-top${showToTop ? ' lf-to-top--visible' : ''}`}
        type="button"
        aria-label="Наверх"
        onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
      >
        ↑
      </button>
      {globalModals}
    </div>
  );
}
