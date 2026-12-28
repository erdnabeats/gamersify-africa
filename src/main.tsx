import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { EMBED_PATH, EmbedMatches } from './features';
import { chosenLanguage, startLanguage } from './i18n';
import { currentPath } from './lib/site';
import '@fontsource-variable/unbounded';
import '@fontsource-variable/onest';
import '@fontsource-variable/alexandria';
import '@fontsource/saira-condensed/600.css';
import '@fontsource/saira-condensed/700.css';
import './index.css';

const holder = document.getElementById('root')!;
// The page file already showed this page, so do not play its entrance again.
if (holder.childElementCount && !document.documentElement.classList.contains('translating')) holder.classList.add('already-shown');
const root = createRoot(holder);

// The key starts the page again when the reader changes language.
startLanguage(() => {
  document.documentElement.classList.remove('translating');
  root.render(
  <StrictMode key={chosenLanguage()}>
    {currentPath() === EMBED_PATH ? <EmbedMatches /> : <App />}
  </StrictMode>
  );
});
