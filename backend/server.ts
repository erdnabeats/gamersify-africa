import 'dotenv/config';
import http from 'node:http';
import path from 'node:path';

import express from 'express';

import { addApiRoutes, createApp } from './app';
import { runDiscord } from './features/discord/assistant';
import { runEmailUpdates } from './features/email-updates';
import { attachRealtime } from './realtime-subscribers';

const PORT = Number(process.env.PORT || 4000);

const app = createApp();

addApiRoutes(app);

/*
 * Local uploaded-file storage.
 *
 * In production this can later be replaced by
 * S3 / MinIO / Cloudflare R2 / Azure Blob.
 */
const storageRoot = path.resolve(
  process.env.STORAGE_ROOT || './storage'
);

// Backups hold account data and must never be served.
app.use('/storage/backups', (_req, res) => {
  res.status(404).end();
});

app.use(
  '/storage',
  express.static(storageRoot, {
    maxAge: '1h',
    index: false,
  })
);

/*
 * Health check
 */
app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'gamersify-api',
    timestamp: new Date().toISOString(),
  });
});

const server = http.createServer(app);

attachRealtime(server);

// On Supabase, supabase/storage-and-backup.sql schedules these instead.
setInterval(() => {
  runEmailUpdates().catch(e => console.error('[EMAIL]', e));
}, 10 * 60 * 1000);

setInterval(() => {
  runDiscord().catch(e => console.error('[DISCORD]', e));
}, 5 * 60 * 1000);

server.listen(PORT, '0.0.0.0', () => {
  console.log('');
  console.log('======================================');
  console.log('       GAMERSIFY API SERVER');
  console.log('======================================');
  console.log(`HTTP:      http://localhost:${PORT}`);
  console.log(`Health:    http://localhost:${PORT}/health`);
  console.log(`WebSocket: ws://localhost:${PORT}/ws`);
  console.log('======================================');
  console.log('');
});

process.on('SIGTERM', async () => {
  console.log('[SERVER] SIGTERM received');

  server.close(() => {
    console.log('[SERVER] HTTP server closed');
    process.exit(0);
  });
});

process.on('SIGINT', async () => {
  console.log('[SERVER] SIGINT received');

  server.close(() => {
    console.log('[SERVER] HTTP server closed');
    process.exit(0);
  });
});