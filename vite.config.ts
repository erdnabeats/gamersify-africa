import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build, defineConfig, type Plugin, type ResolvedConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { adminNav, adminPath, moreNav, primaryNav } from './src/lib/navigation';
import { headTags, isSearchable, publicUrl } from './src/lib/seo';

// The site's public address. GitHub passes in its own, so a new domain needs no change here.
const SITE = process.env.SITE_URL || 'https://erdnabeats.github.io/gamersify-africa';

// Text in JSX is translated as it is drawn. See src/i18n/index.ts.
const shared = {
  resolve: { alias: { '#i18n': resolve(import.meta.dirname, 'src/i18n') } },
};
const jsx = () => react({ jsxImportSource: '#i18n' });

// GitHub Pages only serves files that exist. Give each page its own file, with its
// text and search tags in it, and let 404.html open the rest, such as a single team.
function githubPages(): Plugin {
  const pages = ['/', ...[...primaryNav, ...moreNav.flatMap(group => group.items)].map(item => item.path)];
  const staffPages = [...adminNav.flatMap(group => group.items).map(item => adminPath(item.id)), '/manager', '/embed/matches'];
  let config: ResolvedConfig;
  return {
    name: 'github-pages',
    configResolved(resolved) { config = resolved; },
    async closeBundle() {
      const outDir = resolve(import.meta.dirname, 'node_modules/.prerender');
      await build({
        ...shared, configFile: false, mode: config.mode, base: config.base, logLevel: 'warn', plugins: [jsx()],
        build: { ssr: 'src/prerender.tsx', target: 'esnext', outDir, emptyOutDir: true, copyPublicDir: false, rollupOptions: { output: { entryFileNames: 'prerender.mjs' } } },
      });
      const { render } = await import(pathToFileURL(`${outDir}/prerender.mjs`).href) as { render: (path: string) => string };

      const template = readFileSync('dist/index.html', 'utf8');
      const page = (head: string, body: string) => {
        const html = template.replace(/<!--seo-->.*<!--\/seo-->/s, () => head).replace('<div id="root"></div>', () => `<div id="root">${body}</div>`);
        if (!html.includes(head) || !html.includes(body)) throw new Error('index.html has lost its <!--seo--> marks or its #root');
        return html;
      };
      const save = (path: string, html: string) => {
        const file = `dist${path === '/' ? '' : path}/index.html`;
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, html);
      };
      for (const path of pages) save(path, page(headTags(SITE, path), isSearchable(path) ? render(path) : ''));
      for (const path of staffPages) save(path, page(headTags(SITE, path), ''));
      writeFileSync('dist/404.html', template);

      const urls = pages.filter(isSearchable).map(path => `  <url><loc>${publicUrl(SITE, path)}</loc></url>\n`).join('');
      writeFileSync('dist/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}</urlset>\n`);
      // Only read once the site has its own domain: robots.txt must be at the top of an address.
      writeFileSync('dist/robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${publicUrl(SITE, '/')}sitemap.xml\n`);
      rmSync(outDir, { recursive: true });
    },
  };
}

export default defineConfig(({ mode }) => ({
  ...shared,
  plugins: [jsx(), mode === 'pages' && githubPages()],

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
