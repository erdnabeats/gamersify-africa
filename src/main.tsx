import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { EMBED_PATH, EmbedMatches } from './features';
import '@fontsource-variable/unbounded';
import '@fontsource-variable/onest';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {window.location.pathname === EMBED_PATH ? <EmbedMatches /> : <App />}
  </StrictMode>
);
