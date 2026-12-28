import { emailBody, sendEmail, siteLink, type Email } from '../lib/email';
import { error, json, type RouteContext } from '../lib/http';
import { prisma } from '../lib/prisma-db';
import { ORGANISER_ROLE } from '../lib/staff';
import { address, cleanEmail, isEmail, type RateLimit } from './fan-auth';
import { newLink } from './staff-routes';

type Options = {
  adminOnly: any[];
  audit: (user: any, action: string, entity: string, entityId: string, reason?: string) => Promise<void>;
  rateLimit: RateLimit;
  owners: string[];
};

const DAY = 24 * 3600 * 1000;
const text = (value: unknown, max: number) => String(value ?? '').trim().slice(0, max);
const isDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
const FOOTER = 'You get this because you applied to run a tournament on Gamersify Africa.';

// The answer is already saved, so a failed email is reported instead of failing the request.
async function trySend(email: Email) {
  try {
    await sendEmail(email);
    return true;
  } catch (e) {
    console.error('[EMAIL] Organiser:', e);
    return false;
  }
}

export function organiserRoutes({ adminOnly, audit, rateLimit, owners }: Options): Record<string, any[]> {
  const findOrganiser = (id: string) => prisma.adminUser.findFirst({ where: { id, role: ORGANISER_ROLE } });

  return {
    'POST /api/public/organiser-applications': [async ({ req, body }: RouteContext) => {
      const data = {
        name: text(body.name, 80),
        organisation: text(body.organisation, 80),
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
      if (!Number.isInteger(data.teams) || data.teams < 2 || data.teams > 64) return error('Enter a number of teams from 2 to 64.', 400);
      if (data.startDate && !isDate(data.startDate)) return error('Enter a valid start date.', 400);
      if (!rateLimit(`organiser:${address(req)}`, 5, DAY)) return error('Too many applications from this connection today. Try again tomorrow.', 429);
      await prisma.organiserApplication.create({ data });
      await Promise.all(owners.map(to => trySend({
        to,
        replyTo: data.email,
        subject: `New tournament application: ${data.eventName}`,
        ...emailBody({
          title: 'Someone wants to run a tournament',
          paragraphs: [
            `${data.name}${data.organisation ? ` (${data.organisation})` : ''} would like to run ${data.eventName} on Gamersify, with ${data.teams} teams${data.startDate ? `, starting ${data.startDate}` : ''}.`,
            `Email: ${data.email}`,
            ...(data.phone ? [`Phone or WhatsApp: ${data.phone}`] : []),
            ...(data.details ? [data.details] : []),
          ],
          action: { label: 'Review the application', url: siteLink('/admin/organisers') },
          footer: 'You get this because you are a Gamersify owner. Accept or decline it under Organisers.',
        }),
      })));
      return json({ ok: true }, 201);
    }],

    'GET /api/admin/organisers': [...adminOnly, async () => {
      const [applications, organisers, tournaments] = await Promise.all([
        prisma.organiserApplication.findMany({ where: { status: { not: 'accepted' } }, orderBy: { createdAt: 'desc' }, take: 200 }),
        prisma.adminUser.findMany({ where: { role: ORGANISER_ROLE }, orderBy: { createdAt: 'asc' } }),
        prisma.tournament.findMany({ where: { deletedAt: null, organiserId: { not: null } }, select: { id: true, name: true, status: true, organiserId: true }, orderBy: { createdAt: 'desc' } }),
      ]);
      return json({
        applications,
        organisers: organisers.map(o => ({
          id: o.id, name: o.name || '', email: o.email, notes: o.message || '', ready: Boolean(o.passwordHash),
          tournaments: tournaments.filter(t => t.organiserId === o.id).map(({ id, name, status }) => ({ id, name, status })),
        })),
      });
    }],

    // Gives a new organiser an account. Someone who already has one is told to use it.
    'POST /api/admin/organiser-applications/:id/accept': [...adminOnly, async ({ user, params }: RouteContext) => {
      const application = await prisma.organiserApplication.findUnique({ where: { id: params.id } });
      if (!application || application.status === 'accepted') return error('Application not found.', 404);
      const { name, organisation, email, phone, eventName, details } = application;
      const account = await prisma.adminUser.findUnique({ where: { email } });
      if (owners.includes(email) || (account && account.role !== ORGANISER_ROLE)) {
        return error('This email address already has an admin or team manager account. Ask them to apply with a different one.', 409);
      }
      const invite = account ? null : newLink(email);
      const accepted = prisma.organiserApplication.update({ where: { id: application.id }, data: { status: 'accepted' } });
      if (invite) {
        await prisma.$transaction([accepted, prisma.adminUser.create({ data: {
          name: organisation || name, email, role: ORGANISER_ROLE, status: 'active',
          message: [organisation && name, phone, eventName, details].filter(Boolean).join('\n'), ...invite.stored,
        } })]);
      } else await accepted;
      await audit(user, 'ACCEPT', 'organiser_application', application.id, `${email} for ${eventName}`);
      const emailed = await trySend({
        to: email,
        subject: `You can run ${eventName} on Gamersify`,
        ...emailBody({
          title: 'Your tournament is accepted',
          paragraphs: [
            `Hello ${name}. You can now set up ${eventName} on Gamersify Africa.`,
            invite ? `Use the button to choose a password, then sign in with this email address. The link works once, for ${invite.days} days.` : 'Sign in with the organiser account you already have.',
            'Then create the tournament, register the teams, draw the bracket and enter the results. It gives no ranking points unless Gamersify confirms that it does.',
          ],
          action: invite ? { label: 'Choose a password', url: invite.link } : { label: 'Go to your tournaments', url: siteLink('/admin/tournaments') },
          footer: FOOTER,
        }),
      });
      return json({ name, emailed, link: invite?.link ?? null, days: invite?.days ?? 0 }, 201);
    }],

    'POST /api/admin/organiser-applications/:id/decline': [...adminOnly, async ({ user, params }: RouteContext) => {
      const { count } = await prisma.organiserApplication.updateMany({ where: { id: params.id, status: 'new' }, data: { status: 'declined' } });
      if (!count) return error('Application not found.', 404);
      const { name, email, eventName } = (await prisma.organiserApplication.findUnique({ where: { id: params.id } }))!;
      await audit(user, 'DECLINE', 'organiser_application', params.id, `${email} for ${eventName}`);
      const emailed = await trySend({
        to: email,
        subject: `Your application to run ${eventName}`,
        ...emailBody({
          title: 'We cannot host this tournament',
          paragraphs: [`Hello ${name}. Thank you for applying to run ${eventName} on Gamersify Africa. We cannot host it this time.`, 'You are welcome to apply again with another tournament.'],
          action: { label: 'See current tournaments', url: siteLink('/tournaments') },
          footer: FOOTER,
        }),
      });
      return json({ name, emailed });
    }],

    'DELETE /api/admin/organiser-applications/:id': [...adminOnly, async ({ user, params }: RouteContext) => {
      const { count } = await prisma.organiserApplication.deleteMany({ where: { id: params.id } });
      if (!count) return error('Application not found.', 404);
      await audit(user, 'DELETE', 'organiser_application', params.id);
      return json({ ok: true });
    }],

    'POST /api/admin/organisers/:id/link': [...adminOnly, async ({ user, params }: RouteContext) => {
      const organiser = await findOrganiser(params.id);
      if (!organiser) return error('Organiser not found.', 404);
      const { link, stored, days } = newLink(organiser.email);
      await prisma.adminUser.update({ where: { id: organiser.id }, data: stored });
      await audit(user, 'NEW_SIGN_IN_LINK', 'organiser', organiser.id, organiser.email);
      return json({ link, name: organiser.name || organiser.email, days });
    }],

    // Their tournaments stay on the site, and Gamersify admins can finish them.
    'DELETE /api/admin/organisers/:id': [...adminOnly, async ({ user, params }: RouteContext) => {
      const organiser = await findOrganiser(params.id);
      if (!organiser) return error('Organiser not found.', 404);
      await prisma.$transaction([
        prisma.session.deleteMany({ where: { userId: organiser.id } }),
        prisma.adminUser.delete({ where: { id: organiser.id } }),
      ]);
      await audit(user, 'REMOVE', 'organiser', organiser.id, organiser.email);
      return json({ ok: true });
    }],
  };
}
