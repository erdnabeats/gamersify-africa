import crypto from 'node:crypto';
import { emailBody, sendEmail, siteLink } from '../lib/email';
import { error, json, type RouteContext } from '../lib/http';
import { prisma } from '../lib/prisma-db';
import { isStaffRole, STAFF_ROLES, staffRoleList } from '../lib/staff';
import type { RateLimit } from './fan-auth';

type Options = {
  adminOnly: any[];
  audit: (user: any, action: string, entity: string, entityId: string, reason?: string) => Promise<void>;
  rateLimit: RateLimit;
  owners: string[];
};

const DAY = 24 * 3600 * 1000;
const LINK_DAYS = 7;
const text = (value: unknown, max: number) => String(value ?? '').trim().slice(0, max);
const BAD_ROLE = 'Choose one of the admin roles.';

// Emails do not send yet, so the owner passes this link on. It lets the new
// admin or team manager choose a password once. Only its hash is stored.
export function newLink(email: string, account: 'admin' | 'manager' = 'admin') {
  const token = crypto.randomBytes(32).toString('hex');
  const base = String(process.env.APP_BASE_URL || 'http://localhost').replace(/\/+$/, '');
  return {
    link: `${base}/?${new URLSearchParams({ resetPassword: token, email, account })}`,
    days: LINK_DAYS,
    stored: {
      passwordResetTokenHash: crypto.createHash('sha256').update(token).digest('hex'),
      passwordResetExpiresAt: new Date(Date.now() + LINK_DAYS * DAY),
    },
  };
}

export function staffRoutes({ adminOnly, audit, rateLimit, owners }: Options): Record<string, any[]> {
  // Owners and team managers are never changed from here.
  const findStaff = (id: string) => prisma.adminUser.findFirst({ where: { id, role: { in: Object.keys(STAFF_ROLES) }, email: { notIn: owners } } });

  return {
    'GET /api/public/admin-roles': [async () => json({ roles: staffRoleList() })],

    'POST /api/public/admin-applications': [async ({ req, body }: RouteContext) => {
      const data = {
        name: text(body.name, 80),
        email: String(body.email ?? '').trim().toLowerCase(),
        phone: text(body.phone, 30),
        role: text(body.role, 40),
        about: text(body.about, 2000),
      };
      if (!data.name) return error('Enter your name.', 400);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email) || data.email.length > 200) return error('Enter a valid email address.', 400);
      if (!isStaffRole(data.role)) return error(BAD_ROLE, 400);
      if (!data.about) return error('Tell us a little about yourself.', 400);
      // nginx sets x-real-ip to the visitor's own address.
      if (!rateLimit(`admin-application:${req.headers['x-real-ip'] || req.socket.remoteAddress || ''}`, 5, DAY)) return error('Too many applications from this connection today. Try again tomorrow.', 429);
      const { count } = await prisma.adminApplication.createMany({ data, skipDuplicates: true });
      if (!count) return error('We already have an application from this email address. We will be in touch.', 409);
      // The application is saved and listed under Admins, so a failed email must not fail it.
      const sent = await Promise.allSettled(owners.map(to => sendEmail({
        to,
        replyTo: data.email,
        subject: `New admin application from ${data.name}`,
        ...emailBody({
          title: 'New admin application',
          paragraphs: [`${data.name} would like to be a ${data.role}.`, `Email: ${data.email}`, ...(data.phone ? [`Phone or WhatsApp: ${data.phone}`] : []), data.about],
          action: { label: 'Review the application', url: siteLink('/admin') },
          footer: 'You get this because you are a Gamersify owner. Accept or decline it under Admins.',
        }),
      })));
      for (const result of sent) if (result.status === 'rejected') console.error('[EMAIL] Admin application:', result.reason);
      return json({ ok: true }, 201);
    }],

    'GET /api/admin/staff': [...adminOnly, async () => {
      const [applications, staff] = await Promise.all([
        prisma.adminApplication.findMany({ orderBy: { createdAt: 'asc' }, take: 200 }),
        prisma.adminUser.findMany({ where: { role: { in: Object.keys(STAFF_ROLES) }, email: { notIn: owners } }, orderBy: { createdAt: 'asc' } }),
      ]);
      return json({
        roles: staffRoleList(),
        applications,
        admins: staff.map(a => ({ id: a.id, name: a.name || '', email: a.email, role: a.role, notes: a.message || '', ready: Boolean(a.passwordHash) })),
      });
    }],

    'POST /api/admin/admin-applications/:id/accept': [...adminOnly, async ({ user, params, body }: RouteContext) => {
      if (!isStaffRole(body.role)) return error(BAD_ROLE, 400);
      const application = await prisma.adminApplication.findUnique({ where: { id: params.id } });
      if (!application) return error('Application not found.', 404);
      const { name, email, phone, about } = application;
      if (owners.includes(email) || await prisma.adminUser.findUnique({ where: { email } })) {
        return error('This email address already has an admin or team manager account. Ask them to apply with a different one.', 409);
      }
      const { link, stored } = newLink(email);
      const [, admin] = await prisma.$transaction([
        prisma.adminApplication.delete({ where: { id: application.id } }),
        prisma.adminUser.create({ data: { name, email, role: body.role, status: 'active', message: [phone, about].filter(Boolean).join('\n'), ...stored } }),
      ]);
      await audit(user, 'ACCEPT', 'admin_application', admin.id, `${email} as ${body.role}`);
      return json({ link, name, days: LINK_DAYS }, 201);
    }],

    'DELETE /api/admin/admin-applications/:id': [...adminOnly, async ({ user, params }: RouteContext) => {
      const { count } = await prisma.adminApplication.deleteMany({ where: { id: params.id } });
      if (!count) return error('Application not found.', 404);
      await audit(user, 'DECLINE', 'admin_application', params.id);
      return json({ ok: true });
    }],

    'PUT /api/admin/staff/:id': [...adminOnly, async ({ user, params, body }: RouteContext) => {
      if (!isStaffRole(body.role)) return error(BAD_ROLE, 400);
      const admin = await findStaff(params.id);
      if (!admin) return error('Admin not found.', 404);
      await prisma.adminUser.update({ where: { id: admin.id }, data: { role: body.role } });
      await audit(user, 'CHANGE_ROLE', 'admin', admin.id, `${admin.email}: ${admin.role} to ${body.role}`);
      return json({ ok: true });
    }],

    'POST /api/admin/staff/:id/link': [...adminOnly, async ({ user, params }: RouteContext) => {
      const admin = await findStaff(params.id);
      if (!admin) return error('Admin not found.', 404);
      const { link, stored } = newLink(admin.email);
      await prisma.adminUser.update({ where: { id: admin.id }, data: stored });
      await audit(user, 'NEW_SIGN_IN_LINK', 'admin', admin.id, admin.email);
      return json({ link, name: admin.name || admin.email, days: LINK_DAYS });
    }],

    'DELETE /api/admin/staff/:id': [...adminOnly, async ({ user, params }: RouteContext) => {
      const admin = await findStaff(params.id);
      if (!admin) return error('Admin not found.', 404);
      await prisma.$transaction([
        prisma.session.deleteMany({ where: { userId: admin.id } }),
        prisma.adminUser.delete({ where: { id: admin.id } }),
      ]);
      await audit(user, 'REMOVE', 'admin', admin.id, admin.email);
      return json({ ok: true });
    }],
  };
}
