import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const apiTarget = `http://localhost:${env.PORT || 3000}`;
  const routes = [
    '/health', '/portfolio-items', '/services', '/site-content', '/site-images',
    '/favorites', '/uploads', '/register', '/login', '/logout', '/password-reset', '/users',
    '/bookings', '/my-bookings', '/my-reviews', '/admin', '/admin/reviews',
  ];

  return {
    plugins: [react()],
    server: {
      proxy: Object.fromEntries(
        routes.map((route) => [
          route,
          {
            target: apiTarget,
            bypass(req) {
              if (req.headers.accept && req.headers.accept.includes('text/html')) {
                return '/index.html';
              }
            },
          },
        ])
      ),
    },
  };
});
