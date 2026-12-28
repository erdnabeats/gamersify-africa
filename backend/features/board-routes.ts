import { error, json, type RouteContext } from '../lib/http';
import { prisma } from '../lib/prisma-db';
import { currentFan, type RateLimit } from './fan-auth';

type Options = {
  staffOnly: (...roles: string[]) => any[];
  audit: (user: any, action: string, entity: string, entityId: string, reason?: string) => Promise<void>;
  rateLimit: RateLimit;
};

const DAY = 24 * 3600 * 1000;
const KINDS = ['player', 'team', 'scrim'];
const MAX_POSTS = 3;
const text = (value: unknown, max: number) => String(value ?? '').trim().slice(0, max);

export function boardRoutes({ staffOnly, audit, rateLimit }: Options): Record<string, any[]> {
  return {
    'GET /api/public/board': [async ({ req }: RouteContext) => {
      const fan = await currentFan(req);
      const posts = await prisma.boardPost.findMany({ where: { expiresAt: { gt: new Date() } }, orderBy: { createdAt: 'desc' }, take: 200, include: { fan: { select: { displayName: true } } } });
      return json({
        posts: posts.map(p => ({
          id: p.id, kind: p.kind, title: p.title, role: p.role, country: p.country, details: p.details, playAt: p.playAt, createdAt: p.createdAt,
          by: p.fan.displayName,
          mine: p.fanId === fan?.id,
          // Only signed-in people see how to reach someone, so the names cannot be collected in bulk by anyone.
          contact: fan ? p.contact : null,
        })),
      });
    }],

    'POST /api/fan/board': [async ({ req, body }: RouteContext) => {
      const fan = await currentFan(req);
      if (!fan) return error('Sign in to post.', 401);
      const kind = KINDS.find(k => k === body.kind);
      if (!kind) return error('Choose what you are looking for.', 400);
      const data = { kind, title: text(body.title, 60), role: text(body.role, 40), country: text(body.country, 40), details: text(body.details, 400), contact: text(body.contact, 40) };
      if (!data.title) return error(kind === 'player' ? 'Enter your in-game name.' : 'Enter your team name.', 400);
      if (!data.contact) return error('Enter your Discord username, so people can reach you.', 400);
      const playAt = kind === 'scrim' && body.playAt ? new Date(body.playAt) : null;
      if (kind === 'scrim' && !(playAt && playAt.getTime() > Date.now() && playAt.getTime() < Date.now() + 60 * DAY)) return error('Choose a practice time in the next 60 days.', 400);
      const live = await prisma.boardPost.count({ where: { fanId: fan.id, expiresAt: { gt: new Date() } } });
      if (live >= MAX_POSTS) return error(`You already have ${MAX_POSTS} posts up. Remove one first.`, 409);
      if (!rateLimit(`board:${fan.id}`, 10, DAY)) return error('Too many posts today. Try again tomorrow.', 429);
      await prisma.boardPost.create({ data: { ...data, playAt, fanId: fan.id, expiresAt: playAt ?? new Date(Date.now() + 30 * DAY) } });
      return json({ ok: true }, 201);
    }],

    'DELETE /api/fan/board/:id': [async ({ req, params }: RouteContext) => {
      const fan = await currentFan(req);
      if (!fan) return error('Sign in first.', 401);
      const { count } = await prisma.boardPost.deleteMany({ where: { id: params.id, fanId: fan.id } });
      return count ? json({ ok: true }) : error('Post not found.', 404);
    }],

    'DELETE /api/admin/board/:id': [...staffOnly('Tournament Admin'), async ({ user, params }: RouteContext) => {
      const { count } = await prisma.boardPost.deleteMany({ where: { id: params.id } });
      if (!count) return error('Post not found.', 404);
      await audit(user, 'DELETE', 'board-post', params.id);
      return json({ ok: true });
    }],
  };
}
