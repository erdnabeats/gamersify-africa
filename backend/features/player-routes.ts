import { error, json, type RouteContext } from '../lib/http';
import { prisma } from '../lib/prisma-db';
import { canRun, ORGANISER_ROLE } from '../lib/staff';
import { currentFan } from './fan-auth';
import type { PublicMatch } from './match-stats';
import { groupBy } from './scene';
import { fantasyPoints, MODES, performances, playerTotals, rankSquads, SQUAD_SIZE, squadProblem } from './player-rules';

type Loaded = { matches: PublicMatch[]; teams: any[]; tournaments: any[] };
type Options = {
  staffOnly: (...roles: string[]) => any[];
  audit: (user: any, action: string, entity: string, entityId: string, reason?: string) => Promise<void>;
  loadMatches: () => Promise<Loaded>;
};

export const whole = (value: unknown, max: number) => {
  const n = Number(value || 0);
  return Number.isInteger(n) && n >= 0 && n <= max ? n : null;
};

// Squads lock when the first match of the tournament starts.
function squadsOpen(tournament: any, matches: PublicMatch[]) {
  return ['registration', 'check-in', 'ongoing'].includes(tournament.status)
    && matches.every(m => ['scheduled', 'check-in', 'cancelled'].includes(m.status) && (!m.scheduledAt || Date.parse(m.scheduledAt) > Date.now()));
}

const teamIdsOf = (tournament: any, matches: PublicMatch[]) =>
  new Set<string>([...(tournament.participants || []), ...matches.flatMap(m => [m.teamAId, m.teamBId])].filter(Boolean));

const publicPlayers = (teamIds: Set<string>) =>
  prisma.player.findMany({ where: { teamId: { in: [...teamIds] }, deletedAt: null }, orderBy: { inGameName: 'asc' } });

export function playerRoutes({ staffOnly, audit, loadMatches }: Options): Record<string, any[]> {
  return {
    'GET /api/public/player-stats': [async ({ query }: RouteContext) => {
      const mode = MODES.find(m => m === query.mode);
      const { matches, teams, tournaments } = await loadMatches();
      const all = await prisma.playerMatchStat.findMany({
        where: { matchId: { in: matches.map(m => m.id) }, player: { deletedAt: null } },
        include: { player: { select: { inGameName: true, teamId: true } } },
      });
      const tournamentOf = new Map(matches.map(m => [m.id, m.tournamentId]));
      const recorded = new Set(all.map(r => tournamentOf.get(r.matchId)));
      const performance = new Map([...groupBy(all, r => `${r.matchId} ${r.mapNumber} ${r.mode}`).values()].flatMap(list => performances(list).map((value, i) => [list[i].id, value] as const)));
      const rows = all.filter(r => (!mode || r.mode === mode) && (!query.tournament || tournamentOf.get(r.matchId) === query.tournament));
      const teamName = (id: string | null) => teams.find(t => t.id === id)?.name ?? '';
      return json({
        tournaments: tournaments.filter(t => recorded.has(t.id)).sort((a, b) => String(b.date ?? '').localeCompare(String(a.date ?? ''))).map(t => ({ id: t.id, name: t.name })),
        players: playerTotals(rows.map(r => ({ ...r, performance: performance.get(r.id), name: r.player.inGameName, teamId: r.player.teamId, teamName: teamName(r.player.teamId) }))),
      });
    }],

    'PUT /api/admin/matches/:id/player-stats': [...staffOnly('Tournament Admin', 'Match Admin', ORGANISER_ROLE), async ({ user, params, body }: RouteContext) => {
      const match = await prisma.match.findFirst({ where: { id: params.id, deletedAt: null }, include: { tournament: true } });
      if (!match || !canRun(user, match.tournament)) return error('Match not found.', 404);
      const mode = MODES.find(m => m === body.mode);
      if (!mode) return error('Choose a map mode.', 400);
      const teamIds = [match.teamAId, match.teamBId].filter((id): id is string => Boolean(id));
      const [players, saved] = await Promise.all([
        prisma.player.findMany({ where: { teamId: { in: teamIds } } }),
        prisma.playerMatchStat.findMany({ where: { matchId: match.id } }),
      ]);
      if (saved.some(s => s.mode === mode && s.mapNumber)) return error(`${mode} is already entered map by map in this match. Clear those maps first.`, 409);
      const lines = [];
      for (const row of Array.isArray(body.rows) ? body.rows : []) {
        const [maps, kills, deaths, assists] = [whole(row.maps, 5), whole(row.kills, 500), whole(row.deaths, 500), whole(row.assists, 500)];
        if (maps === null || kills === null || deaths === null || assists === null) return error('Use whole numbers: up to 5 maps, and up to 500 for the rest.', 400);
        if (!maps && !kills && !deaths && !assists) continue;
        if (!maps) return error('Enter how many maps each player played.', 400);
        // A player who has since changed teams keeps the team they played this match for.
        const teamId = saved.find(s => s.playerId === row.playerId)?.teamId ?? players.find(p => p.id === row.playerId)?.teamId;
        if (!teamId) return error('One of these players is not on either team.', 400);
        lines.push({ matchId: match.id, playerId: String(row.playerId), teamId, mode, maps, kills, deaths, assists });
      }
      if (new Set(lines.map(l => l.playerId)).size !== lines.length) return error('A player is listed twice.', 400);
      await prisma.$transaction([
        prisma.playerMatchStat.deleteMany({ where: { matchId: match.id, mode, mapNumber: 0 } }),
        prisma.playerMatchStat.createMany({ data: lines }),
      ]);
      await audit(user, 'PLAYER_STATS', 'match', match.id, `${mode}, ${lines.length} players`);
      return json({ ok: true });
    }],

    'GET /api/public/fantasy': [async ({ req }: RouteContext) => {
      const [fan, { matches, teams, tournaments }] = await Promise.all([currentFan(req), loadMatches()]);
      const squads = await prisma.fantasySquad.groupBy({ by: ['tournamentId'], _count: true });
      const mine = fan ? await prisma.fantasySquad.findMany({ where: { fanId: fan.id } }) : [];
      const playing = (id: string) => matches.filter(m => m.tournamentId === id);
      const players = await publicPlayers(new Set(tournaments.flatMap(t => [...teamIdsOf(t, playing(t.id))])));
      return json({
        tournaments: tournaments
          .map(t => {
            const ids = teamIdsOf(t, playing(t.id));
            return {
              id: t.id,
              name: t.name,
              date: t.date,
              open: squadsOpen(t, playing(t.id)),
              squads: squads.find(s => s.tournamentId === t.id)?._count ?? 0,
              mine: mine.find(s => s.tournamentId === t.id)?.playerIds ?? null,
              teams: teams.filter(team => ids.has(team.id)).map(team => ({
                id: team.id, name: team.name, logoUrl: team.logoUrl || '',
                players: players.filter(p => p.teamId === team.id).map(p => ({ id: p.id, name: p.inGameName, role: p.role })),
              })).filter(team => team.players.length),
            };
          })
          // Open ones need enough players to fill a squad. Closed ones stay while someone has a squad in them.
          .filter(t => (t.open ? t.teams.length > 1 && t.teams.flatMap(x => x.players).length >= SQUAD_SIZE : t.squads > 0))
          .sort((a, b) => Number(b.open) - Number(a.open) || String(b.date ?? '').localeCompare(String(a.date ?? ''))),
      });
    }],

    'GET /api/public/fantasy/:id': [async ({ req, params }: RouteContext) => {
      const [fan, squads, stats] = await Promise.all([
        currentFan(req),
        prisma.fantasySquad.findMany({ where: { tournamentId: params.id, tournament: { deletedAt: null, status: { not: 'draft' } } }, include: { fan: { select: { displayName: true } } } }),
        prisma.playerMatchStat.findMany({ where: { match: { tournamentId: params.id, deletedAt: null } } }),
      ]);
      const pointsOf = new Map<string, number>();
      for (const s of stats) pointsOf.set(s.playerId, (pointsOf.get(s.playerId) ?? 0) + fantasyPoints(s));
      const rows = rankSquads(squads.map(s => ({ fanId: s.fanId, name: s.fan.displayName, playerIds: s.playerIds })), pointsOf);
      const mine = squads.find(s => s.fanId === fan?.id);
      const names = mine ? await prisma.player.findMany({ where: { id: { in: mine.playerIds } }, select: { id: true, inGameName: true } }) : [];
      return json({
        scored: stats.length > 0,
        top: rows.slice(0, 50),
        me: rows.find(r => r.fanId === fan?.id) ?? null,
        players: names.map(p => ({ id: p.id, name: p.inGameName, points: pointsOf.get(p.id) ?? 0 })),
      });
    }],

    'PUT /api/fan/fantasy/:id': [async ({ req, params, body }: RouteContext) => {
      const fan = await currentFan(req);
      if (!fan) return error('Sign in to take part.', 401);
      const { matches, tournaments } = await loadMatches();
      const tournament = tournaments.find(t => t.id === params.id);
      if (!tournament) return error('Tournament not found.', 404);
      const playing = matches.filter(m => m.tournamentId === tournament.id);
      if (!squadsOpen(tournament, playing)) return error('Squads for this tournament are locked.', 409);
      const players = await publicPlayers(teamIdsOf(tournament, playing));
      const playerIds = Array.isArray(body.playerIds) ? body.playerIds.map(String) : [];
      const problem = squadProblem(playerIds, new Map(players.map(p => [p.id, p.teamId!])));
      if (problem) return error(problem, 400);
      const where = { fanId_tournamentId: { fanId: fan.id, tournamentId: tournament.id } };
      await prisma.fantasySquad.upsert({ where, create: { fanId: fan.id, tournamentId: tournament.id, playerIds }, update: { playerIds } });
      return json({ ok: true });
    }],
  };
}
