import { defineConfig } from 'vitest/config';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { devNotes } from './scripts/devnotes.ts';

function localDevCsp(): Plugin {
  return {
    name: 'local-dev-csp',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const [path, query] = (req.url ?? '').split('?');
        const screen = path === server.config.base && new URLSearchParams(query).get('device') === 'screen'
          && req.headers['sec-fetch-dest'] === 'iframe' && req.headers['sec-fetch-site'] === 'same-origin';
        res.setHeader('X-Frame-Options', screen ? 'SAMEORIGIN' : 'DENY');
        next();
      });
    },
    transformIndexHtml(html, context) {
      const query = new URLSearchParams(context.originalUrl?.split('?')[1]);
      if (query.get('device') === 's25plus') {
        html = html.replace("default-src 'none';", "default-src 'none'; frame-src 'self';");
      }
      return html.replace("style-src 'self';", "style-src 'self' 'unsafe-inline';")
        .replace("img-src 'self';", "img-src 'self' data:;");
    },
  };
}

export default defineConfig(({ mode, command, isPreview }) => {
  const local = command === 'serve' && mode === 'development' && !isPreview && !process.env.VITEST;
  return {
    base: '/bet-buddy/',
    define: { __BB_DEV__: JSON.stringify(local) },
    server: {
      host: '127.0.0.1',
      cors: false,
      fs: {
        strict: true,
        // Vite compiles this list before configResolved. Retain the built-in exclusions.
        deny: [
          '.env', '.env.*', '*.{crt,pem,key,p12,pfx,cer,der}', '.npmrc', '.yarnrc.yml', '**/.git/**',
          '**/.devnotes/**', '**/docs/**', '**/*[Ss][Cc]reenshots/**', '**/.superpowers/**', '**/*.log',
          '**/test-results/**', '**/playwright-report/**', '**/*.wav', '**/*.{jks,keystore}',
        ],
      },
      watch: { ignored: ['**/.devnotes/**'] },
      headers: local ? {} : { 'X-Frame-Options': 'DENY' },
    },
    plugins: [
      local && localDevCsp(),
      local && devNotes(),
      {
        name: 'exclude-development-tools',
        apply: 'build',
        generateBundle(_, bundle) {
          for (const file of Object.values(bundle)) {
            if (file.type !== 'chunk') continue;
            if (Object.keys(file.modules).some(id => /\/(src\/dev|node_modules\/html-to-image)\//.test(id.replaceAll('\\', '/')))
              || /__devnotes|Entwicklernotiz|dev-dialog/.test(file.code)) {
              this.error('Development tools in player bundle');
            }
          }
        },
      },
      react(),
      VitePWA({
        registerType: 'autoUpdate',
        manifest: {
          name: 'Bet Buddy',
          short_name: 'Bet Buddy',
          description: 'Ein lokales Partyspiel für Teams und mutige Wetten.',
          lang: 'de',
          theme_color: '#020B1F',
          background_color: '#020B1F',
          display: 'standalone',
          start_url: '/bet-buddy/',
          scope: '/bet-buddy/',
          icons: [
            {
              src: 'icons/buddy-mark-192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any maskable',
            },
            {
              src: 'icons/buddy-mark-512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any maskable',
            },
          ],
        },
        workbox: {
          navigateFallback: '/bet-buddy/index.html',
          globPatterns: ['**/*.{js,css,html,svg,png,jpg,jpeg,webp,wav,mp3,json}'],
        },
      }),
    ],
    build: {
      sourcemap: false,
      rolldownOptions: {
        output: {
          minify:
            mode === 'production'
              ? {
                  compress: {
                    dropConsole: true,
                    dropDebugger: true,
                  },
                  mangle: true,
                  codegen: true,
                }
              : undefined,
        },
      },
    },
    test: {
      include: ['src/**/*.{test,spec}.{js,ts,tsx}'],
      environment: 'jsdom',
      globals: true,
    },
  };
});
