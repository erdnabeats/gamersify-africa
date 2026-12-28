import crypto from 'node:crypto';
import argon2 from 'argon2';
import type { Request, Response } from 'express';
import { error, json, type RouteContext } from '../lib/http';
import { prisma } from '../lib/prisma-db';

// Fans sign in separately from admins and team managers, so a fan account can never reach their tools.
const COOKIE = 'gamersify_fan';
const SESSION_MS = 90 * 24 * 3600 * 1000;
const HOUR = 3600 * 1000;

export type RateLimit = (key: string, max?: number, windowMs?: number) => boolean;
export type SendReset = (email: string, resetUrl: string, account: string) => Promise<void>;

const hash = (token: string) => crypto.createHash('sha256').update(token).digest('hex');
const cookieOptions = { httpOnly: true, sameSite: 'lax' as const, secure: process.env.NODE_ENV === 'production', path: '/' };
// nginx sets this header to the visitor's own address.
export const address = (req: Request) => String(req.headers['x-real-ip'] || req.socket.remoteAddress || '');
const publicFan = (fan: { id: string; displayName: string; email: string }) => ({ id: fan.id, displayName: fan.displayName, email: fan.email });

export async function currentFan(req: Request) {
  const token = (req as any).cookies?.[COOKIE];
  if (!token) return null;
  const session = await prisma.fanSession.findUnique({ where: { tokenHash: hash(token) }, include: { fan: true } });
  return session && session.expiresAt > new Date() ? session.fan : null;
}

async function startSession(res: Response, fanId: string) {
  const token = crypto.randomBytes(32).toString('hex');
  await prisma.fanSession.deleteMany({ where: { fanId, expiresAt: { lt: new Date() } } });
  await prisma.fanSession.create({ data: { tokenHash: hash(token), fanId, expiresAt: new Date(Date.now() + SESSION_MS) } });
  res.cookie(COOKIE, token, { ...cookieOptions, maxAge: SESSION_MS });
}

export const cleanEmail = (value: unknown) => String(value || '').trim().toLowerCase();
export const isEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 200;
const badPassword = (value: unknown) => typeof value !== 'string' || value.length < 8 || value.length > 200;
const TOO_MANY = 'Too many tries. Wait a few minutes and try again.';

export function fanAuthRoutes(rateLimit: RateLimit, sendReset: SendReset): Record<string, any[]> {
  return {
    'GET /api/fan/me': [async ({ req }: RouteContext) => {
      const fan = await currentFan(req);
      return json({ fan: fan ? publicFan(fan) : null });
    }],

    'POST /api/fan/signup': [async ({ req, res, body }: RouteContext) => {
      const email = cleanEmail(body.email);
      const displayName = String(body.displayName || '').trim().replace(/\s+/g, ' ');
      if (!isEmail(email)) return error('Enter a valid email address.', 400);
      if (!/^[\p{L}\p{N} ._-]{3,24}$/u.test(displayName)) return error('Choose a name of 3 to 24 letters or numbers.', 400);
      if (badPassword(body.password)) return error('Use a password of at least 8 characters.', 400);
      // Many fans can share one address on mobile networks, so this only stops bulk sign-ups.
      if (!rateLimit(`fan-signup:${address(req)}`, 20, HOUR)) return error(TOO_MANY, 429);
      const taken = await prisma.fan.findFirst({ where: { OR: [{ email }, { nameKey: displayName.toLowerCase() }] } });
      if (taken) return error(taken.email === email ? 'That email already has an account. Sign in instead.' : 'That name is taken. Choose another.', 409);
      const fan = await prisma.fan.create({ data: { email, displayName, nameKey: displayName.toLowerCase(), passwordHash: await argon2.hash(body.password) } });
      await startSession(res, fan.id);
      return json({ fan: publicFan(fan) }, 201);
    }],

    'POST /api/fan/login': [async ({ req, res, body }: RouteContext) => {
      const email = cleanEmail(body.email);
      if (!rateLimit(`fan-login:${email}:${address(req)}`, 10, HOUR / 4)) return error(TOO_MANY, 429);
      const fan = await prisma.fan.findUnique({ where: { email } });
      if (!fan || badPassword(body.password) || !(await argon2.verify(fan.passwordHash, body.password))) return error('That email and password do not match.', 401);
      await startSession(res, fan.id);
      return json({ fan: publicFan(fan) });
    }],

    'POST /api/fan/logout': [async ({ req, res }: RouteContext) => {
      const token = (req as any).cookies?.[COOKIE];
      if (token) await prisma.fanSession.deleteMany({ where: { tokenHash: hash(token) } });
      res.clearCookie(COOKIE, cookieOptions);
      return json({ ok: true });
    }],

    'POST /api/fan/forgot': [async ({ req, body }: RouteContext) => {
      const email = cleanEmail(body.email);
      if (!rateLimit(`fan-forgot:${email}`, 3, HOUR) || !rateLimit(`fan-forgot:${address(req)}`, 20, HOUR)) return error(TOO_MANY, 429);
      const fan = await prisma.fan.findUnique({ where: { email } });
      if (fan) {
        const token = crypto.randomBytes(32).toString('hex');
        await prisma.fan.update({ where: { id: fan.id }, data: { resetTokenHash: hash(token), resetExpiresAt: new Date(Date.now() + HOUR / 2) } });
        const base = String(process.env.APP_BASE_URL || 'http://localhost').replace(/\/+$/, '');
        await sendReset(fan.email, `${base}/account?reset=${token}`, 'fan').catch(e => console.error('[FAN RESET]', e));
      }
      return json({ message: 'If that email has an account, a reset link is on its way.' });
    }],

    'POST /api/fan/reset': [async ({ res, body }: RouteContext) => {
      if (badPassword(body.password)) return error('Use a password of at least 8 characters.', 400);
      const fan = await prisma.fan.findFirst({ where: { resetTokenHash: hash(String(body.token || '')), resetExpiresAt: { gt: new Date() } } });
      if (!fan) return error('This link has expired. Ask for a new one.', 400);
      await prisma.fan.update({ where: { id: fan.id }, data: { passwordHash: await argon2.hash(body.password), resetTokenHash: null, resetExpiresAt: null } });
      await prisma.fanSession.deleteMany({ where: { fanId: fan.id } });
      await startSession(res, fan.id);
      return json({ fan: publicFan(fan) });
    }],

    'DELETE /api/fan/me': [async ({ req, res }: RouteContext) => {
      const fan = await currentFan(req);
      if (!fan) return error('Sign in first.', 401);
      // Their in-game name stays in brackets already drawn, but the host no longer needs to reach them.
      await prisma.$transaction([
        prisma.soloPlayer.updateMany({ where: { fanId: fan.id }, data: { contact: '', uid: '' } }),
        prisma.fan.delete({ where: { id: fan.id } }),
      ]);
      res.clearCookie(COOKIE, cookieOptions);
      return json({ ok: true });
    }],
  };
}
