import type { Prisma } from '@prisma/client';
import { canSendEmail, EmailError, sendEmail } from '../lib/email';
import { prisma } from '../lib/prisma-db';
import { newsContent, rankingsContent, sameStandings, standings, TOPICS, tournamentContent, updateEmail, withMoves, type RankingsData, type Standing } from './email-content';

/*
 * Runs every 10 minutes. It finds what is new by looking at the database, so it
 * makes no difference which admin screen published it. The notices about news and
 * rankings are also sent as notifications, by push-updates.ts.
 */
const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
// Time to fix or unpublish a mistake before anyone is emailed.
const WAIT_MS = 10 * MINUTE;
const GIVE_UP_MS = 3 * DAY;
// Brevo's free plan allows 300 a day. The rest is for password resets and applications.
const EMAIL_DAILY_LIMIT = 250;
const RUN_LIMIT = 60;
const AT_ONCE = 5;
const MAX_FAILURES = 5;
const RANKINGS_HOUR = 18;
const ANNOUNCED = ['registration', 'check-in', 'ongoing'];

async function currentStandings() {
  const [teams, ledger] = await Promise.all([
    prisma.team.findMany({ where: { deletedAt: null }, select: { id: true, name: true, points: true } }),
    prisma.pointLedger.groupBy({ by: ['teamId'], where: { reversedAt: null }, _sum: { points: true } }),
  ]);
  const total = (t: { id: string; points: number }) => ledger.find(l => l.teamId === t.id)?._sum.points ?? t.points;
  return standings(teams.map(t => ({ id: t.id, name: t.name, points: Math.round(Number(total(t)) * 100) / 100 })));
}

async function noticeRankings(now: Date) {
  const last = await prisma.emailNotice.findFirst({ where: { topic: 'rankings' }, orderBy: { createdAt: 'desc' } });
  // The first run only notes where the teams stand, to compare with later.
  if (!last) {
    const data = withMoves(await currentStandings(), []) as unknown as Prisma.InputJsonObject;
    await prisma.emailNotice.createMany({ data: { topic: 'rankings', refId: 'start', data, createdAt: now, doneAt: now, pushedAt: now }, skipDuplicates: true });
    return;
  }
  const lagos = new Date(now.getTime() + 60 * MINUTE); // Lagos is always one hour ahead of UTC.
  const refId = lagos.toISOString().slice(0, 10);
  if (lagos.getUTCHours() < RANKINGS_HOUR || last.refId === refId) return;
  // Points are saved team by team, so leave them until they settle.
  if (await prisma.pointLedger.findFirst({ where: { createdAt: { gt: new Date(now.getTime() - 5 * MINUTE) } } })) return;
  const teams = await currentStandings();
  const before = (last.data as unknown as { teams: Standing[] }).teams;
  if (!teams.length || sameStandings(teams, before)) return;
  const data = withMoves(teams, before) as unknown as Prisma.InputJsonObject;
  await prisma.emailNotice.createMany({ data: { topic: 'rankings', refId, data, createdAt: now }, skipDuplicates: true });
}

async function findNews(now: Date) {
  const known = async (topic: string) => (await prisma.emailNotice.findMany({ where: { topic }, select: { refId: true } })).map(n => n.refId);
  const [tournaments, stories] = await Promise.all([
    prisma.tournament.findMany({ where: { deletedAt: null, status: { in: ANNOUNCED }, id: { notIn: await known('tournaments') } }, select: { id: true } }),
    prisma.transferNews.findMany({ where: { deletedAt: null, status: 'published', id: { notIn: await known('news') } }, select: { id: true } }),
  ]);
  await prisma.emailNotice.createMany({
    data: [
      ...tournaments.map(t => ({ topic: 'tournaments', refId: t.id, createdAt: now })),
      ...stories.map(s => ({ topic: 'news', refId: s.id, createdAt: now })),
    ],
    skipDuplicates: true,
  });
  await noticeRankings(now);
}

// Read when sending, so late corrections are included and anything withdrawn is not sent.
async function contentFor({ topic, refId, data }: { topic: string; refId: string; data: unknown }) {
  if (topic === 'rankings') return rankingsContent(data as RankingsData);
  if (topic === 'news') {
    const story = await prisma.transferNews.findFirst({ where: { id: refId, deletedAt: null, status: 'published' } });
    return story && newsContent(story);
  }
  const tournament = await prisma.tournament.findFirst({ where: { id: refId, deletedAt: null, status: { in: ANNOUNCED } } });
  return tournament && tournamentContent(tournament);
}

export async function runEmailUpdates(now = new Date()) {
  const ago = (ms: number) => new Date(now.getTime() - ms);
  await findNews(now);
  await prisma.emailNotice.updateMany({ where: { doneAt: null, createdAt: { lt: ago(GIVE_UP_MS) } }, data: { doneAt: now } });
  await prisma.emailSubscriber.deleteMany({ where: { confirmedAt: null, createdAt: { lt: ago(7 * DAY) } } });
  if (!canSendEmail()) return { sent: 0, failed: 0 };

  let left = Math.min(RUN_LIMIT, EMAIL_DAILY_LIMIT - await prisma.emailDelivery.count({ where: { createdAt: { gt: ago(DAY) } } }));
  let sent = 0;
  let failed = 0;
  const notices = await prisma.emailNotice.findMany({ where: { topic: { in: Object.keys(TOPICS) }, doneAt: null, createdAt: { lte: ago(WAIT_MS) } }, orderBy: { createdAt: 'asc' } });
  for (const notice of notices) {
    if (left <= 0) break;
    const content = await contentFor(notice);
    if (!content) continue;
    const people = await prisma.emailSubscriber.findMany({
      where: { topics: { has: notice.topic }, confirmedAt: { lt: notice.createdAt }, deliveries: { none: { noticeId: notice.id } } },
      orderBy: { confirmedAt: 'asc' },
      take: left,
    });
    for (let i = 0; i < people.length; i += AT_ONCE) {
      await Promise.all(people.slice(i, i + AT_ONCE).map(async person => {
        const delivery = { noticeId: notice.id, subscriberId: person.id };
        // Recorded before sending, so two runs at once cannot email someone twice.
        const { count } = await prisma.emailDelivery.createMany({ data: { ...delivery, createdAt: now }, skipDuplicates: true });
        if (!count) return;
        try {
          await sendEmail({ to: person.email, ...updateEmail(content, notice.topic, person.token) });
          sent++;
        } catch (e) {
          failed++;
          console.error('[EMAIL] Update:', e);
          if (!(e instanceof EmailError && e.badRecipient)) await prisma.emailDelivery.deleteMany({ where: delivery });
        }
      }));
      // The email service is probably down. The next run picks up from here.
      if (failed >= MAX_FAILURES) return { sent, failed };
    }
    left -= people.length;
  }
  return { sent, failed };
}
