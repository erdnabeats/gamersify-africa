import crypto from 'node:crypto';
import { canSendEmail, emailBody, sendEmail } from '../lib/email';
import { error, json, type RouteContext } from '../lib/http';
import { prisma } from '../lib/prisma-db';
import { choicesLink, TOPICS } from './email-content';
import type { RateLimit } from './fan-auth';

const HOUR = 3600 * 1000;
const RESEND_MS = 5 * 60 * 1000;
const EXPIRED = 'This link no longer works. Enter your email address to get a new one.';
const chosen = (value: unknown) => Object.keys(TOPICS).filter(topic => Array.isArray(value) && value.includes(topic));

export function emailRoutes(rateLimit: RateLimit): Record<string, any[]> {
  return {
    'GET /api/public/email-updates': [async () => json({
      open: canSendEmail(),
      topics: Object.entries(TOPICS).map(([id, label]) => ({ id, label })),
    })],

    'POST /api/public/email-updates': [async ({ req, body }: RouteContext) => {
      const email = String(body.email ?? '').trim().toLowerCase();
      const topics = chosen(body.topics);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) return error('Enter a valid email address.', 400);
      if (!topics.length) return error('Choose at least one kind of update.', 400);
      if (!canSendEmail()) return error('Email updates are not open yet.', 503);
      // nginx sets x-real-ip to the visitor's own address.
      if (!rateLimit(`email-updates:${req.headers['x-real-ip'] || req.socket.remoteAddress || ''}`, 20, HOUR)) return error('Too many tries. Wait an hour and try again.', 429);

      const saved = await prisma.emailSubscriber.upsert({
        where: { email },
        create: { email, topics, token: crypto.randomBytes(24).toString('hex') },
        update: {},
      });
      // Only the person who opens the emailed link can change confirmed choices.
      if (!saved.confirmedAt) await prisma.emailSubscriber.updateMany({ where: { id: saved.id, confirmedAt: null }, data: { topics } });
      const { count } = await prisma.emailSubscriber.updateMany({
        where: { id: saved.id, OR: [{ linkSentAt: null }, { linkSentAt: { lt: new Date(Date.now() - RESEND_MS) } }] },
        data: { linkSentAt: new Date() },
      });
      if (count) {
        const label = saved.confirmedAt ? 'Change my email updates' : 'Confirm my email updates';
        try {
          await sendEmail({
            to: email,
            subject: label,
            ...emailBody({
              title: label,
              paragraphs: [saved.confirmedAt ? 'You already get email updates from Gamersify Africa. Use the button to change what you get, or to stop them.' : 'Use the button to start getting email updates from Gamersify Africa.'],
              action: { label, url: choicesLink(saved.token) },
              footer: 'If you did not ask for this, you can ignore this email.',
            }),
          });
        } catch (e) {
          await prisma.emailSubscriber.updateMany({ where: { id: saved.id }, data: { linkSentAt: saved.linkSentAt } });
          console.error('[EMAIL] Confirm:', e);
          return error('We could not send the email. Please try again later.', 503);
        }
      }
      return json({ ok: true }, 201);
    }],

    'GET /api/public/email-updates/:key': [async ({ params }: RouteContext) => {
      const saved = await prisma.emailSubscriber.findUnique({ where: { token: params.key } });
      if (!saved) return error(EXPIRED, 404);
      return json({ email: saved.email, topics: saved.topics, confirmed: Boolean(saved.confirmedAt) });
    }],

    // Saving choices also confirms the address. Choosing nothing removes it.
    'PUT /api/public/email-updates/:key': [async ({ params, body }: RouteContext) => {
      const topics = chosen(body.topics);
      if (!topics.length) {
        await prisma.emailSubscriber.deleteMany({ where: { token: params.key } });
        return json({ topics });
      }
      const saved = await prisma.emailSubscriber.findUnique({ where: { token: params.key } });
      if (!saved) return error(EXPIRED, 404);
      await prisma.emailSubscriber.update({ where: { id: saved.id }, data: { topics, confirmedAt: saved.confirmedAt ?? new Date() } });
      return json({ topics });
    }],
  };
}
