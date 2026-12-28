import crypto from 'node:crypto';
import { error, json, type RouteContext } from '../lib/http';
import { prisma } from '../lib/prisma-db';
import { currentFan } from './fan-auth';
import type { PublicMatch } from './match-stats';
import { isOpen, leaderboard, pointsFor, possibleScores } from './prediction-rules';

type Options = {
  adminOnly: any[];
  audit: (user: any, action: string, entity: string, entityId: string, reason?: string) => Promise<void>;
  publicMatches: () => Promise<PublicMatch[]>;
};
type Nominee = { id: string; name: string; detail: string };

const SIGN_IN = 'Sign in to take part.';

export function fanRoutes({ adminOnly, audit, publicMatches }: Options): Record<string, any[]> {
  return {
    'GET /api/public/predictions': [async ({ req }: RouteContext) => {
      const [fan, matches] = await Promise.all([currentFan(req), publicMatches()]);
      const open = matches.filter(m => isOpen(m)).slice(0, 50);
      const openIds = open.map(m => m.id);
      const [mine, totals, forA] = await Promise.all([
        fan ? prisma.prediction.findMany({ where: { fanId: fan.id } }) : [],
        prisma.prediction.groupBy({ by: ['matchId'], where: { matchId: { in: openIds } }, _count: true }),
        prisma.prediction.groupBy({ by: ['matchId'], where: { matchId: { in: openIds }, scoreA: { gt: prisma.prediction.fields.scoreB } }, _count: true }),
      ]);
      const count = (rows: { matchId: string; _count: number }[], id: string) => rows.find(r => r.matchId === id)?._count ?? 0;
      const pickFor = (id: string) => {
        const pick = mine.find(p => p.matchId === id);
        return pick ? { scoreA: pick.scoreA, scoreB: pick.scoreB } : null;
      };
      return json({
        open: open.map(match => ({ match, pick: pickFor(match.id), votes: { total: count(totals, match.id), forA: count(forA, match.id) } })),
        past: matches
          .filter(m => !isOpen(m) && pickFor(m.id))
          .reverse()
          .slice(0, 50)
          .map(match => ({ match, pick: pickFor(match.id), points: pointsFor(pickFor(match.id)!, match) })),
      });
    }],

    'GET /api/public/predictions/leaderboard': [async ({ req, query }: RouteContext) => {
      const today = new Date();
      const since = query.period === 'month' ? new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1)) : null;
      const [fan, picks] = await Promise.all([
        currentFan(req),
        prisma.prediction.findMany({
          where: { match: { deletedAt: null, status: 'completed', ...(since && { completedAt: { gte: since } }) } },
          include: { fan: { select: { displayName: true } }, match: true },
        }),
      ]);
      const rows = leaderboard(picks.map(p => ({ ...p, name: p.fan.displayName })));
      return json({ top: rows.slice(0, 50), me: rows.find(r => r.fanId === fan?.id) ?? null });
    }],

    'PUT /api/fan/predictions/:matchId': [async ({ req, params, body }: RouteContext) => {
      const fan = await currentFan(req);
      if (!fan) return error(SIGN_IN, 401);
      const match = (await publicMatches()).find(m => m.id === params.matchId);
      if (!match) return error('Match not found.', 404);
      if (!isOpen(match)) return error('Predictions for this match are closed.', 409);
      const score = possibleScores(match.bestOf).find(s => s.scoreA === body.scoreA && s.scoreB === body.scoreB);
      if (!score) return error('Choose one of the possible scores.', 400);
      const where = { fanId_matchId: { fanId: fan.id, matchId: match.id } };
      await prisma.prediction.upsert({ where, create: { fanId: fan.id, matchId: match.id, ...score }, update: score });
      return json({ ok: true });
    }],

    'GET /api/public/awards': [async ({ req }: RouteContext) => {
      const [fan, awards, votes] = await Promise.all([
        currentFan(req),
        prisma.award.findMany({ orderBy: { createdAt: 'asc' } }),
        prisma.awardVote.groupBy({ by: ['awardId', 'nomineeId'], _count: true }),
      ]);
      const mine = fan ? await prisma.awardVote.findMany({ where: { fanId: fan.id } }) : [];
      return json({
        awards: awards.map(a => ({
          id: a.id,
          title: a.title,
          description: a.description,
          status: a.status,
          myVote: mine.find(v => v.awardId === a.id)?.nomineeId ?? null,
          // Counts stay hidden until voting closes, so nobody just follows the leader.
          nominees: (a.nominees as Nominee[]).map(n => ({ ...n, votes: a.status === 'closed' ? votes.find(v => v.awardId === a.id && v.nomineeId === n.id)?._count ?? 0 : null })),
        })),
      });
    }],

    'PUT /api/fan/awards/:id/vote': [async ({ req, params, body }: RouteContext) => {
      const fan = await currentFan(req);
      if (!fan) return error(SIGN_IN, 401);
      const award = await prisma.award.findUnique({ where: { id: params.id } });
      if (!award) return error('Award not found.', 404);
      if (award.status !== 'open') return error('Voting for this award has closed.', 409);
      const nominee = (award.nominees as Nominee[]).find(n => n.id === body.nomineeId);
      if (!nominee) return error('Choose one of the nominees.', 400);
      const where = { awardId_fanId: { awardId: award.id, fanId: fan.id } };
      await prisma.awardVote.upsert({ where, create: { awardId: award.id, fanId: fan.id, nomineeId: nominee.id }, update: { nomineeId: nominee.id } });
      return json({ ok: true });
    }],

    'POST /api/admin/awards': [...adminOnly, async ({ user, body }: RouteContext) => {
      const title = String(body.title || '').trim().slice(0, 100);
      const lines = String(body.nominees || '').split('\n').map(line => line.trim()).filter(Boolean).slice(0, 30);
      if (!title) return error('Give the award a title.', 400);
      if (lines.length < 2) return error('Add at least two nominees, one on each line.', 400);
      const nominees = lines.map(line => {
        const [name, ...detail] = line.split(',');
        return { id: crypto.randomUUID(), name: name.trim().slice(0, 80), detail: detail.join(',').trim().slice(0, 80) };
      });
      const award = await prisma.award.create({ data: { title, description: String(body.description || '').trim().slice(0, 300), nominees } });
      await audit(user, 'CREATE', 'award', award.id, title);
      return json({ id: award.id }, 201);
    }],

    'PUT /api/admin/awards/:id': [...adminOnly, async ({ user, params, body }: RouteContext) => {
      if (!['open', 'closed'].includes(body.status)) return error('Voting can only be open or closed.', 400);
      const { count } = await prisma.award.updateMany({ where: { id: params.id }, data: { status: body.status } });
      if (!count) return error('Award not found.', 404);
      await audit(user, 'UPDATE', 'award', params.id, body.status);
      return json({ ok: true });
    }],

    'DELETE /api/admin/awards/:id': [...adminOnly, async ({ user, params }: RouteContext) => {
      const { count } = await prisma.award.deleteMany({ where: { id: params.id } });
      if (!count) return error('Award not found.', 404);
      await audit(user, 'DELETE', 'award', params.id);
      return json({ ok: true });
    }],
  };
}
