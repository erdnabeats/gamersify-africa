import cors from 'cors';
import express from 'express';
import helmet from 'helmet';

import { handler } from './index';
import { crossSiteSessions, SESSION_HEADER, SESSION_UPDATE_HEADER } from './lib/cross-site-sessions';

/*
 * Everything the API needs wherever it runs. server.ts adds what only a
 * long-running server has; supabase/function.ts is the Supabase entry point.
 */
export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(helmet({ crossOriginResourcePolicy: false }));

  // Set WEB_ORIGINS when the site is on another address than the API,
  // for example https://erdnabeats.github.io
  const origins = String(process.env.WEB_ORIGINS || '').split(',').map(o => o.trim()).filter(Boolean);
  if (origins.length) {
    app.use(cors({
      origin: origins,
      allowedHeaders: ['Content-Type', SESSION_HEADER],
      exposedHeaders: [SESSION_UPDATE_HEADER],
      maxAge: 86400,
    }));
    app.use(crossSiteSessions(origins));
  }

  return app;
}

export function addApiRoutes(app: express.Express) {
  app.use(handler);
}
