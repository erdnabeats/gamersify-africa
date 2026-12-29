import { error, json, type RouteContext } from '../lib/http';
import { prisma } from '../lib/prisma-db';
import { canRun, ORGANISER_ROLE } from '../lib/staff';
import { storage } from '../lib/storage';
import { emailRoutes } from './email-routes';
import { fanAuthRoutes, type RateLimit, type SendReset } from './fan-auth';
import { bracketPickRoutes } from './bracket-pick-routes';
import { pushRoutes } from './push-routes';
import { puzzleRoutes } from './puzzle-routes';
import { readingRoutes } from './reading-routes';
import { fanRoutes } from './fan-routes';
import { buildCalendar } from './ics';
import { soloRoutes } from './solo-routes';
import { boardRoutes } from './board-routes';
import { organiserRoutes } from './organiser-routes';
import { staffRoutes } from './staff-routes';
import { matchRoomRoutes, type SaveResult } from './match-room-routes';
import { pickBanRoutes, publicPickBan } from './pick-ban-routes';
import { playerRoutes } from './player-routes';
import { royaleRoutes } from './royale-routes';
import { sceneRoutes } from './scene-routes';
import { headToHead, teamRecord, toPublicMatches } from './match-stats';

type Options = {
  adminOnly: any[];
  staffOnly: (...roles: string[]) => any[];
  owners: string[];
  audit: (user: any, action: string, entity: string, entityId: string, reason?: string) => Promise<void>;
  rateLimit: RateLimit;
  sendReset: SendReset;
  saveResult: SaveResult;
};

async function loadMatches() {
  const [rows, savedTeams, tournaments] = await Promise.all([
    prisma.match.findMany({ where: { deletedAt: null } }),
    prisma.team.findMany({ where: { deletedAt: null } }),
    // A draft is still being prepared by an admin, so its matches stay private.
    prisma.tournament.findMany({ where: { deletedAt: null, status: { not: 'draft' } } }),
  ]);
  // Uploaded logos are saved as a file path; turn it into an address the browser can load.
  const teams = await Promise.all(savedTeams.map(async t => (t.logoPath ? { ...t, logoUrl: (await storage.url([t.logoPath]))[0]?.url ?? '' } : t)));
  return { matches: toPublicMatches(rows, teams, tournaments), teams, tournaments };
}

const publicPlayer = (p: any) => ({ id: p.id, inGameName: p.inGameName, role: p.role, country: p.country || '', teamId: p.teamId });

export function featureRoutes({ adminOnly, staffOnly, owners, audit, rateLimit, sendReset, saveResult }: Options): Record<string, any[]> {
  return {
    ...fanAuthRoutes(rateLimit, sendReset),
    ...emailRoutes(rateLimit),
    ...pushRoutes(rateLimit),
    ...staffRoutes({ adminOnly, audit, rateLimit, owners }),
    ...soloRoutes({ staffOnly, audit, rateLimit }),
    ...fanRoutes({ adminOnly: staffOnly('Tournament Admin', 'News Editor'), audit, publicMatches: async () => (await loadMatches()).matches }),

    ...bracketPickRoutes(rateLimit),
    ...puzzleRoutes(rateLimit),
    ...readingRoutes({ staffOnly, rateLimit }),
    ...organiserRoutes({ adminOnly, audit, rateLimit, owners }),
    ...boardRoutes({ staffOnly, audit, rateLimit }),
    ...playerRoutes({ staffOnly, audit, loadMatches }),
    ...pickBanRoutes({ staffOnly, audit, rateLimit }),
    ...matchRoomRoutes({ staffOnly, audit, rateLimit, saveResult }),
    ...royaleRoutes({ staffOnly, audit }),
    ...sceneRoutes({ staffOnly, audit, loadMatches }),

    'GET /api/public/matches': [async () => {
      const { matches } = await loadMatches();
      return json({ matches });
    }],

    'GET /api/public/matches/:id': [async ({ params }: RouteContext) => {
      const { matches, teams } = await loadMatches();
      const match = matches.find(m => m.id === params.id);
      if (!match) return error('Match not found.', 404);
      const side = async (teamId: string | null) => {
        const team = teams.find(t => t.id === teamId);
        if (!team) return null;
        const players = await prisma.player.findMany({ where: { teamId: team.id, deletedAt: null }, orderBy: { createdAt: 'asc' } });
        return { record: teamRecord(team, matches), players: players.map(publicPlayer) };
      };
      const [teamA, teamB] = await Promise.all([side(match.teamAId), side(match.teamBId)]);
      const playerStats = await prisma.playerMatchStat.findMany({ where: { matchId: match.id }, include: { player: { select: { inGameName: true } } }, orderBy: { kills: 'desc' } });
      const maps = await prisma.matchMap.findMany({ where: { matchId: match.id }, orderBy: { number: 'asc' }, select: { number: true, mode: true, map: true, scoreA: true, scoreB: true } });
      const past = match.teamAId && match.teamBId ? headToHead(matches.filter(m => m.id !== match.id), match.teamAId, match.teamBId) : null;
      return json({ match, maps, teamA, teamB, headToHead: past, pickBan: await publicPickBan(match.id), playerStats: playerStats.map(({ player, ...s }) => ({ ...s, name: player.inGameName })) });
    }],

    'GET /api/public/compare': [async ({ query }: RouteContext) => {
      const [{ matches, teams }, pointEvents] = await Promise.all([loadMatches(), prisma.pointEvent.findMany({ where: { placement: 'Champion' } })]);
      const a = teams.find(t => t.id === query.a);
      const b = teams.find(t => t.id === query.b);
      if (!a || !b || a.id === b.id) return error('Choose two different teams.', 400);
      const describe = (team: typeof a) => ({
        ...teamRecord(team, matches, pointEvents.filter(e => e.teamId === team.id).length),
        points: team.points,
        tier: team.tierName,
        region: team.region || '',
      });
      return json({ teamA: describe(a), teamB: describe(b), headToHead: headToHead(matches, a.id, b.id) });
    }],

    'GET /api/public/search': [async ({ query }: RouteContext) => {
      const q = String(query.q || '').trim().slice(0, 60);
      if (q.length < 2) return json({ teams: [], players: [], tournaments: [] });
      const contains = { contains: q, mode: 'insensitive' as const };
      const [teams, players, tournaments] = await Promise.all([
        prisma.team.findMany({ where: { deletedAt: null, name: contains }, orderBy: { points: 'desc' }, take: 6 }),
        prisma.player.findMany({ where: { deletedAt: null, inGameName: contains }, orderBy: { inGameName: 'asc' }, take: 6 }),
        prisma.tournament.findMany({ where: { deletedAt: null, status: { not: 'draft' }, name: contains }, orderBy: { createdAt: 'desc' }, take: 6 }),
      ]);
      return json({
        teams: teams.map(t => ({ id: t.id, name: t.name, detail: t.tierName })),
        players: players.map(p => ({ id: p.id, name: p.inGameName, detail: p.teamName || 'Free agent' })),
        tournaments: tournaments.map(t => ({ id: t.id, name: t.name, detail: t.status })),
      });
    }],

    // Subscribed to by calendar apps. ?teams=id,id keeps only those teams' matches.
    'GET /api/public/calendar.ics': [async ({ query, res }: RouteContext) => {
      const { matches, tournaments } = await loadMatches();
      const ids = String(query.teams || '').split(',').filter(Boolean);
      const chosen = ids.length ? matches.filter(m => ids.includes(m.teamAId ?? '') || ids.includes(m.teamBId ?? '')) : matches;
      const chosenTournaments = ids.length ? tournaments.filter(t => t.participants.some(id => ids.includes(id))) : tournaments;
      res.set('Cache-Control', 'public, max-age=300').type('text/calendar').send(buildCalendar(chosen, chosenTournaments));
    }],

    'PUT /api/admin/matches/:id/schedule': [...staffOnly('Tournament Admin', 'Match Admin', ORGANISER_ROLE), async ({ user, params, body }: RouteContext) => {
      const match = await prisma.match.findFirst({ where: { id: params.id, deletedAt: null }, include: { tournament: true } });
      if (!match || !canRun(user, match.tournament)) return error('Match not found.', 404);
      const scheduledAt = body?.scheduledAt ? new Date(body.scheduledAt) : null;
      if (scheduledAt && Number.isNaN(scheduledAt.getTime())) return error('Enter a valid date and time.', 400);
      const streamUrl = String(body?.streamUrl || '').trim();
      if (streamUrl && !(URL.canParse(streamUrl) && new URL(streamUrl).protocol === 'https:')) return error('The stream link must start with https://', 400);
      await prisma.match.update({ where: { id: match.id }, data: { scheduledAt, streamUrl: streamUrl || null } });
      await audit(user, 'MATCH_SCHEDULE', 'match', match.id, scheduledAt?.toISOString() ?? 'cleared');
      return json({ ok: true });
    }],
  };
}
