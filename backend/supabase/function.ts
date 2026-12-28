import './env';
import crypto from 'node:crypto';

import { addApiRoutes, createApp } from '../app';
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

app.post('/api/cron/daily-backup', async (req, res) => {
  const secret = process.env.CRON_SECRET;
  if (!secret || !crypto.timingSafeEqual(digest(secret), digest(String(req.headers['x-cron-secret'] || '')))) {
    res.status(404).json({ error: 'Not found' });
    return;
  }
  const { statusCode } = await dailyBackupHandler({
    type: 'cron', name: 'daily-backup', invocationId: crypto.randomUUID(), scheduledTime: new Date().toISOString(),
  });
  res.status(statusCode).json({ ok: statusCode === 200 });
});

addApiRoutes(app);

app.listen(Number(process.env.PORT || 8000));
