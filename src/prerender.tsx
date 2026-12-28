// Draws a page to HTML while the site is being built, so its text is in the file
// for search engines, and on screen before the scripts arrive. See vite.config.ts.
import { renderToString } from 'react-dom/server';
import { withBase } from './lib/site';

const location = { pathname: '/', search: '', origin: '' };
Object.assign(globalThis, {
  window: Object.assign(new EventTarget(), { location }),
  localStorage: { getItem: () => null, setItem: () => {} },
});

// Loaded after the stand-ins above, because some files use them straight away.
const { default: App } = await import('./App');

export function render(path: string) {
  location.pathname = withBase(path);
  return renderToString(<App />);
}
