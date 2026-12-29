import { error, json, type RouteContext } from '../lib/http';
import { prisma } from '../lib/prisma-db';
import { storage } from '../lib/storage';
import { bracketOpen, bracketScorer, canPick, closesAt, rankBrackets, resolve, tidy, toPick, type BracketMatch, type Picks } from './bracket-pick-rules';
import { currentFan, type RateLimit } from './fan-auth';

const shape = (m: any): BracketMatch => ({
  id: m.id, matchKey: m.matchKey, matchNumber: m.matchNumber, bracket: m.bracket, round: m.round, roundName: m.roundName, slot: m.slot, bestOf: m.bestOf, status: m.status,
  teamAId: m.teamAId, teamBId: m.teamBId, winnerId: m.winnerId, scheduledAt: m.scheduledAt?.toISOString() ?? null,
  winnerTargetKey: m.winnerTargetKey, winnerTargetSlot: m.winnerTargetSlot, loserTargetKey: m.loserTargetKey, loserTargetSlot: m.loserTargetSlot,
});

const shown = { deletedAt: null, status: { in: ['ongoing', 'completed'] } };
// Only the knockout can be called. Before it is drawn, there is nothing to pick.
const matches = { where: { deletedAt: null, bracket: { notIn: ['group', 'swiss'] } } };

export function bracketPickRoutes(rateLimit: RateLimit): Record<string, any[]> {
  const find = async (id: string) => {
    const tournament = await prisma.tournament.findFirst({ where: { id, ...shown }, include: { matches } });
    if (!tournament) return null;
    const list = tournament.matches.map(shape);
    return canPick(list) ? { tournament, list } : null;
  };

  return {
    'GET /api/public/brackets': [async ({ req }: RouteContext) => {
      const [fan, tournaments] = await Promise.all([
        currentFan(req),
        prisma.tournament.findMany({ where: shown, include: { matches, bracketPicks: { select: { fanId: true, version: true } } }, orderBy: { createdAt: 'desc' }, take: 60 }),
      ]);
      const rows = tournaments.flatMap(({ matches: raw, bracketPicks, ...t }) => {
        const list = raw.map(shape);
        const picks = bracketPicks.filter(p => p.version === t.bracketVersion);
        const open = bracketOpen(t.status, list);
        // Old brackets nobody called are not worth a visit.
        if (!canPick(list) || (!open && !picks.length)) return [];
        return [{ id: t.id, name: t.name, open, closesAt: open ? closesAt(list) : null, entries: picks.length, mine: picks.some(p => p.fanId === fan?.id) }];
      });
      return json({ brackets: rows.sort((a, b) => Number(b.open) - Number(a.open)) });
    }],

    'GET /api/public/brackets/:id': [async ({ req, params }: RouteContext) => {
      const [fan, found] = await Promise.all([currentFan(req), find(params.id)]);
      if (!found) return error('This tournament has no bracket to predict.', 404);
      const { tournament, list } = found;
      const open = bracketOpen(tournament.status, list);
      const ids = [...new Set(list.flatMap(m => [m.teamAId, m.teamBId]).filter(id => id !== null))];
      const [teams, saved] = await Promise.all([
        prisma.team.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, logoUrl: true, logoPath: true } }),
        prisma.bracketPick.findMany({ where: { tournamentId: tournament.id }, include: { fan: { select: { displayName: true } } } }),
      ]);
      const current = saved.filter(p => p.version === tournament.bracketVersion);
      const mine = current.find(p => p.fanId === fan?.id);
      const score = bracketScorer(list);
      const rows = rankBrackets(current.map(p => ({ fanId: p.fanId, name: p.fan.displayName, ...score(p.picks as Picks) })));
      const backed = new Map<string, number>();
      for (const row of rows) backed.set(row.champion, (backed.get(row.champion) ?? 0) + 1);
      return json({
        tournament: { id: tournament.id, name: tournament.name }, open, closesAt: open ? closesAt(list) : null, matches: list,
        teams: await Promise.all(teams.map(async t => ({ id: t.id, name: t.name, logoUrl: t.logoPath ? (await storage.url([t.logoPath]))[0]?.url ?? '' : t.logoUrl ?? '' }))),
        picks: mine?.picks ?? null,
        // The bracket was drawn again after this fan called it.
        redrawn: !mine && saved.some(p => p.fanId === fan?.id),
        entries: rows.length,
        // Hidden until the first match, so nobody copies the others.
        champions: open ? [] : [...backed].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([teamId, count]) => ({ teamId, count })),
        top: open ? [] : rows.slice(0, 50),
        me: open ? null : rows.find(r => r.fanId === fan?.id) ?? null,
      });
    }],

    'PUT /api/fan/brackets/:id': [async ({ req, params, body }: RouteContext) => {
      const fan = await currentFan(req);
      if (!fan) return error('Sign in to take part.', 401);
      if (!rateLimit(`bracket:${fan.id}`, 20, 60 * 1000)) return error('Too many changes. Wait a minute and try again.', 429);
      const found = await find(params.id);
      if (!found) return error('This tournament has no bracket to predict.', 404);
      const { tournament, list } = found;
      if (!bracketOpen(tournament.status, list)) return error('Predictions closed when the first match started.', 409);
      const known = resolve(list, {});
      const sent = Object.entries(body?.picks && typeof body.picks === 'object' ? body.picks : {}).filter(([key, team]) => known.has(key) && typeof team === 'string') as [string, string][];
      const picks = tidy(list, Object.fromEntries(sent));
      if (toPick(list).some(m => !picks[m.matchKey!])) return error('Pick a winner for every match first.', 400);
      const data = { picks, version: tournament.bracketVersion };
      await prisma.bracketPick.upsert({ where: { fanId_tournamentId: { fanId: fan.id, tournamentId: tournament.id } }, create: { ...data, fanId: fan.id, tournamentId: tournament.id }, update: data });
      return json({ ok: true });
    }],
  };
}
