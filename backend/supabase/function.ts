import './env';
import crypto from 'node:crypto';

import type { RequestHandler } from 'express';

import { addApiRoutes, createApp } from '../app';
import { runEmailUpdates } from '../features/email-updates';
import { runPushUpdates } from '../features/push-updates';
import { dailyBackupHandler } from '../index';

// Supabase serves this at /functions/v1/api and passes on the path from /api.
const app = createApp();

// The sign-in limits read the visitor's address from the header nginx sets elsewhere.
app.use((req, _res, next) => {
  const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  req.headers['x-real-ip'] = String(req.headers['cf-connecting-ip'] || forwarded);
  next();
});

const digest = (value: string) => crypto.createHash('sha256').update(value).digest();

const fromSchedule: RequestHandler = (req, res, next) => {
  const secret = process.env.CRON_SECRET;
  if (secret && crypto.timingSafeEqual(digest(secret), digest(String(req.headers['x-cron-secret'] || '')))) return next();
  res.status(404).json({ error: 'Not found' });
};

app.post('/api/cron/daily-backup', fromSchedule, async (_req, res) => {
  const { statusCode } = await dailyBackupHandler({
    type: 'cron', name: 'daily-backup', invocationId: crypto.randomUUID(), scheduledTime: new Date().toISOString(),
  });
  res.status(statusCode).json({ ok: statusCode === 200 });
});

app.post('/api/cron/email-updates', fromSchedule, async (_req, res) => {
  res.json(await runEmailUpdates());
});

app.post('/api/cron/push-updates', fromSchedule, async (_req, res) => {
  res.json(await runPushUpdates());
});

addApiRoutes(app);

app.listen(Number(process.env.PORT || 8000));
