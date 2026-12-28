import { cpSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { adminNav, adminPath, moreNav, primaryNav } from './src/lib/navigation';

// GitHub Pages only serves files that exist. Give each page its own copy of the
// app, and let 404.html open the rest, such as a single team or match.
function githubPages(): Plugin {
  const paths = [...primaryNav, ...moreNav.flatMap(group => group.items)].map(item => item.path);
  return {
    name: 'github-pages',
    closeBundle() {
      for (const path of [...paths, ...adminNav.flatMap(group => group.items).map(item => adminPath(item.id)), '/manager', '/embed/matches']) {
        const file = `dist${path}/index.html`;
        mkdirSync(dirname(file), { recursive: true });
        cpSync('dist/index.html', file);
      }
      cpSync('dist/index.html', 'dist/404.html');
    },
  };
}

export default defineConfig(({ mode }) => ({
  // Text in JSX is translated as it is drawn. See src/i18n/index.ts.
  resolve: { alias: { '#i18n': resolve(import.meta.dirname, 'src/i18n') } },
  plugins: [react({ jsxImportSource: '#i18n' }), mode === 'pages' && githubPages()],

  server: {
    port: 5173,
    host: '0.0.0.0',

    proxy: {
      '/api': {
        target: 'http://localhost:4000',
        changeOrigin: true,
      },
      '/storage': {
        target: 'http://localhost:4000',
        changeOrigin: true,
      },
      '/ws': {
        target: 'ws://localhost:4000',
        ws: true,
      },
    },
  },

  build: {
    outDir: 'dist',
    sourcemap: false,
    rollupOptions: {
      maxParallelFileOps: 128,
    },
  },
}));
