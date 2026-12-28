import { error, json, type RouteContext } from '../lib/http';
import { prisma } from '../lib/prisma-db';
import { address, cleanEmail, isEmail, type RateLimit } from './fan-auth';

type Options = {
  adminOnly: any[];
  audit: (user: any, action: string, entity: string, entityId: string, reason?: string) => Promise<void>;
  rateLimit: RateLimit;
};

const DAY = 24 * 3600 * 1000;
const text = (value: unknown, max: number) => String(value ?? '').trim().slice(0, max);
const isDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));

export function organiserRoutes({ adminOnly, audit, rateLimit }: Options): Record<string, any[]> {
  return {
    'POST /api/public/organiser-applications': [async ({ req, body }: RouteContext) => {
      const data = {
        name: text(body.name, 80),
        email: cleanEmail(body.email),
        phone: text(body.phone, 30),
        eventName: text(body.eventName, 100),
        startDate: text(body.startDate, 10),
        teams: Number(body.teams),
        details: text(body.details, 2000),
      };
      if (!data.name) return error('Enter your name.', 400);
      if (!isEmail(data.email)) return error('Enter a valid email address.', 400);
      if (!data.eventName) return error('Give the tournament a name.', 400);
      if (!Number.isInteger(data.teams) || data.teams < 2 || data.teams > 512) return error('Enter a number of teams from 2 to 512.', 400);
      if (data.startDate && !isDate(data.startDate)) return error('Enter a valid start date.', 400);
      if (!rateLimit(`organiser:${address(req)}`, 5, DAY)) return error('Too many applications from this connection today. Try again tomorrow.', 429);
      await prisma.organiserApplication.create({ data });
      return json({ ok: true }, 201);
    }],

    'GET /api/admin/organiser-applications': [...adminOnly, async () => (
      json({ applications: await prisma.organiserApplication.findMany({ orderBy: { createdAt: 'desc' }, take: 200 }) })
    )],

    'PUT /api/admin/organiser-applications/:id': [...adminOnly, async ({ user, params, body }: RouteContext) => {
      if (!['new', 'accepted', 'declined'].includes(body.status)) return error('An application can only be new, accepted or declined.', 400);
      const { count } = await prisma.organiserApplication.updateMany({ where: { id: params.id }, data: { status: body.status } });
      if (!count) return error('Application not found.', 404);
      await audit(user, 'UPDATE', 'organiser-application', params.id, body.status);
      return json({ ok: true });
    }],

    'DELETE /api/admin/organiser-applications/:id': [...adminOnly, async ({ user, params }: RouteContext) => {
      const { count } = await prisma.organiserApplication.deleteMany({ where: { id: params.id } });
      if (!count) return error('Application not found.', 404);
      await audit(user, 'DELETE', 'organiser-application', params.id);
      return json({ ok: true });
    }],
  };
}
