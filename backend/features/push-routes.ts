import { error, json, type RouteContext } from '../lib/http';
import { prisma } from '../lib/prisma-db';
import { readSubscription } from '../lib/push';
import { pushKeys } from '../lib/push-keys';
import type { RateLimit } from './fan-auth';
import { PUSH_LANGUAGES, PUSH_TOPICS } from './push-content';

const HOUR = 3600 * 1000;

export function pushRoutes(rateLimit: RateLimit): Record<string, any[]> {
  return {
    'GET /api/public/push': [async () => json({
      key: (await pushKeys()).publicKey,
      topics: Object.entries(PUSH_TOPICS).map(([id, label]) => ({ id, label })),
    })],

    // Saves this browser's choices. Choosing nothing removes it.
    'POST /api/public/push': [async ({ req, body }: RouteContext) => {
      // Many phones share one address on mobile networks, so this only stops floods.
      if (!rateLimit(`push:${req.headers['x-real-ip'] || req.socket.remoteAddress || ''}`, 300, HOUR)) return error('Too many tries. Wait an hour and try again.', 429);
      const subscription = readSubscription(body.subscription);
      if (!subscription) return error('This browser cannot get notifications from us.', 400);
      const { endpoint, keys } = subscription;
      const topics = Object.keys(PUSH_TOPICS).filter(topic => Array.isArray(body.topics) && body.topics.includes(topic));
      if (!topics.length) {
        await prisma.pushSubscriber.deleteMany({ where: { endpoint } });
        return json({ topics });
      }
      const choices = { ...keys, topics, language: PUSH_LANGUAGES.includes(body.language) ? body.language : 'en' };
      await prisma.pushSubscriber.upsert({ where: { endpoint }, create: { endpoint, ...choices }, update: choices });
      return json({ topics });
    }],
  };
}
