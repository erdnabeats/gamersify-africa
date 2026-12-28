import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { EMBED_PATH, EmbedMatches } from './features';
import { currentPath } from './lib/site';
import '@fontsource-variable/unbounded';
import '@fontsource-variable/onest';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {currentPath() === EMBED_PATH ? <EmbedMatches /> : <App />}
  </StrictMode>
);
