import { error, json, type RouteContext } from '../lib/http';
import { prisma } from '../lib/prisma-db';
import { canRun, ORGANISER_ROLE } from '../lib/staff';
import { currentFan } from './fan-auth';
import { buildStats, type PublicMatch } from './match-stats';
import { whole } from './player-routes';
import { MAP_SCORE_LIMITS, MODES } from './player-rules';
import { ratingTable } from './ratings';
import { buildScene, inYear, narrowed, type Scene } from './scene';
import { matchForecast, monthlyReport, pairKey, PERIODS, playerDuel, playerProfile, rivalries, sceneRecords, teamProfile, tournamentStats } from './scene-stats';

type Loaded = { matches: PublicMatch[]; teams: any[]; tournaments: any[] };
type Options = {
  staffOnly: (...roles: string[]) => any[];
  audit: (user: any, action: string, entity: string, entityId: string, reason?: string) => Promise<void>;
  loadMatches: () => Promise<Loaded>;
};

const MAX_MAPS = 7;
const modeOf = (value: unknown) => MODES.find(m => m === value) ?? '';
const inTournament = (scene: Scene, id: unknown) => (id ? narrowed(scene, m => m.tournamentId === id, t => t.tournamentId === id) : scene);
// The tournaments that have results, newest first.
const choices = (scene: Scene) => [...new Map([...scene.matches].reverse().map(m => [m.tournamentId, { id: m.tournamentId, name: m.tournamentName }])).values()];
const known = (n: unknown) => n !== undefined && n !== null && String(n).trim() !== '';

export function sceneRoutes({ staffOnly, audit, loadMatches }: Options): Record<string, any[]> {
  async function load(): Promise<Loaded & { scene: Scene; champions: { tournamentId: string; teamId: string; placement: string; createdAt: Date }[] }> {
    const [loaded, players, maps, lines, champions] = await Promise.all([
      loadMatches(),
      prisma.player.findMany({ where: { deletedAt: null } }),
      prisma.matchMap.findMany(),
      prisma.playerMatchStat.findMany(),
      prisma.pointEvent.findMany({ where: { placement: 'Champion' } }),
    ]);
    return { ...loaded, champions, scene: buildScene({ ...loaded, players, maps, lines, champions }) };
  }

  return {
    'GET /api/public/records': [async ({ query }: RouteContext) => {
      const { scene, matches, teams, tournaments, champions } = await load();
      const stats = buildStats(teams, matches, champions);
      const finished = tournaments.filter(t => t.status === 'completed').length;
      return json({ ...stats, totals: { ...stats.totals, players: scene.players.size, tournamentsFinished: finished }, tournaments: choices(scene), records: sceneRecords(inTournament(scene, query.tournament), modeOf(query.mode)) });
    }],

    'GET /api/public/report': [async ({ query }: RouteContext) => {
      const { scene } = await load();
      return json({ ...monthlyReport(scene, String(query.month ?? ''), Date.now(), String(query.region ?? '')), records: sceneRecords(scene).map(r => ({ key: r.key, rows: r.rows.slice(0, 1) })).filter(r => r.rows.length) });
    }],

    'GET /api/public/ratings': [async ({ query }: RouteContext) => {
      const { scene } = await load();
      const kind = query.kind === 'players' ? 'players' : 'teams';
      const rows = ratingTable(scene, kind, modeOf(query.mode)).flatMap(r => {
        const of = kind === 'teams' ? scene.teams.get(r.id) : scene.players.get(r.id);
        return of ? [{ ...r, name: of.name, region: of.region, logoUrl: 'logoUrl' in of ? of.logoUrl : '', teamName: 'teamName' in of ? of.teamName : '' }] : [];
      });
      const played = inTournament(scene, query.tournament).matches;
      const ids = new Set(played.flatMap(m => (kind === 'teams' ? [m.teamAId, m.teamBId] : m.lines.map(l => l.playerId))));
      return json({ rows: rows.filter(r => ids.has(r.id)), tournaments: choices(scene) });
    }],

    'GET /api/public/rivalries': [async ({ query, req }: RouteContext) => {
      const [{ scene }, fan, votes] = await Promise.all([load(), currentFan(req), prisma.rivalryVote.groupBy({ by: ['pair', 'teamId'], _count: true })]);
      const found = rivalries(scene, PERIODS.includes(String(query.period)) ? String(query.period) : 'all');
      const mine = fan ? await prisma.rivalryVote.findMany({ where: { fanId: fan.id } }) : [];
      const count = (pair: string, teamId: string) => votes.find(v => v.pair === pair && v.teamId === teamId)?._count ?? 0;
      const closest = found.closest.map(r => ({ ...r, votesA: count(r.key, r.a), votesB: count(r.key, r.b), myVote: mine.find(v => v.pair === r.key)?.teamId ?? null }));
      return json({ ...found, closest });
    }],

    'PUT /api/fan/rivalries': [async ({ req, body }: RouteContext) => {
      const fan = await currentFan(req);
      if (!fan) return error('Sign in to take part.', 401);
      const [teamId, other] = [String(body.teamId ?? ''), String(body.otherId ?? '')];
      const where = { id: { in: [teamId, other] }, deletedAt: null };
      const found = body.kind === 'players' ? await prisma.player.count({ where }) : await prisma.team.count({ where });
      if (teamId === other || found !== 2) return error(body.kind === 'players' ? 'Choose two different players.' : 'Choose two different teams.', 400);
      const pair = pairKey(teamId, other);
      await prisma.rivalryVote.upsert({ where: { fanId_pair: { fanId: fan.id, pair } }, create: { fanId: fan.id, pair, teamId }, update: { teamId } });
      return json({ ok: true });
    }],

    // Two players side by side. Without both ids it only lists who can be chosen.
    'GET /api/public/duel': [async ({ query, req }: RouteContext) => {
      const { scene } = await load();
      const seen = new Set(scene.matches.flatMap(m => m.lines.map(l => l.playerId)));
      const players = [...seen].map(id => ({ id, name: scene.players.get(id)!.name, teamName: scene.players.get(id)!.teamName })).sort((x, y) => x.name.localeCompare(y.name));
      const [a, b] = [String(query.a ?? ''), String(query.b ?? '')];
      if (!seen.has(a) || !seen.has(b) || a === b) return json({ players, duel: null, votes: null });
      const pair = pairKey(a, b);
      const [fan, votes] = await Promise.all([currentFan(req), prisma.rivalryVote.findMany({ where: { pair }, select: { teamId: true, fanId: true } })]);
      const count = (id: string) => votes.filter(v => v.teamId === id).length;
      return json({ players, duel: playerDuel(scene, a, b), votes: { a: count(a), b: count(b), mine: (fan && votes.find(v => v.fanId === fan.id)?.teamId) || null } });
    }],

    'GET /api/public/matches/:id/forecast': [async ({ params }: RouteContext) => {
      const { scene, matches } = await load();
      const match = matches.find(m => m.id === params.id);
      return match ? json({ forecast: matchForecast(scene, match) }) : error('Match not found.', 404);
    }],

    'GET /api/public/players/:id/profile': [async ({ params }: RouteContext) => {
      const { scene } = await load();
      if (!scene.players.has(params.id)) return error('Player not found.', 404);
      return json(playerProfile(scene, params.id));
    }],

    'GET /api/public/teams/:id/profile': [async ({ params }: RouteContext) => {
      const { scene } = await load();
      if (!scene.teams.has(params.id)) return error('Team not found.', 404);
      return json(teamProfile(scene, params.id));
    }],

    'GET /api/public/tournaments/:id/stats': [async ({ params }: RouteContext) => json(tournamentStats((await load()).scene, params.id))],

    // One team's or player's year. Without an id it lists who can be chosen.
    'GET /api/public/year': [async ({ query }: RouteContext) => {
      const { scene } = await load();
      const years = [...new Set(scene.matches.map(m => m.at.slice(0, 4)))].sort().reverse();
      const year = years.find(y => y === query.year) ?? years[0] ?? '';
      const seen = inYear(scene, Number(year));
      const teamIds = new Set(seen.matches.flatMap(m => [m.teamAId, m.teamBId]));
      const playerIds = new Set(seen.matches.flatMap(m => m.lines.map(l => l.playerId)));
      const named = (ids: Set<string>, from: Map<string, { id: string; name: string }>) => [...ids].map(id => ({ id, name: from.get(id)!.name })).sort((a, b) => a.name.localeCompare(b.name));
      const id = String(query.id ?? '');
      return json({
        year, years, teams: named(teamIds, scene.teams), players: named(playerIds, scene.players),
        team: teamIds.has(id) ? { name: scene.teams.get(id)!.name, ...teamProfile(seen, id) } : null,
        player: playerIds.has(id) ? { name: scene.players.get(id)!.name, teamName: scene.players.get(id)!.teamName, ...playerProfile(seen, id) } : null,
      });
    }],

    // Saves one map of a match: its score and a line for each player. Saving it empty removes it.
    'PUT /api/admin/matches/:id/maps/:number': [...staffOnly('Tournament Admin', 'Match Admin', ORGANISER_ROLE), async ({ user, params, body }: RouteContext) => {
      const match = await prisma.match.findFirst({ where: { id: params.id, deletedAt: null }, include: { tournament: true } });
      if (!match || !canRun(user, match.tournament)) return error('Match not found.', 404);
      const number = Number(params.number);
      if (!Number.isInteger(number) || number < 1 || number > Math.min(match.bestOf, MAX_MAPS)) return error('This match does not have that many maps.', 400);
      const mode = modeOf(body.mode);
      if (!mode) return error('Choose a map mode.', 400);
      const map = String(body.map ?? '').trim().slice(0, 40);
      const limit = MAP_SCORE_LIMITS[mode];
      const [scoreA, scoreB] = [whole(body.scoreA, limit), whole(body.scoreB, limit)];
      if (scoreA === null || scoreB === null) return error(`${mode} scores must be whole numbers up to ${limit}.`, 400);
      const teamIds = [match.teamAId, match.teamBId].filter((id): id is string => Boolean(id));
      const [players, saved] = await Promise.all([
        prisma.player.findMany({ where: { teamId: { in: teamIds } } }),
        prisma.playerMatchStat.findMany({ where: { matchId: match.id } }),
      ]);
      const lines = [];
      for (const row of Array.isArray(body.rows) ? body.rows : []) {
        if (![row.kills, row.deaths, row.assists, row.score, row.damage, row.objective].some(known)) continue;
        const [kills, deaths, assists] = [whole(row.kills, 500), whole(row.deaths, 500), whole(row.assists, 500)];
        const [score, damage, objective] = [[row.score, 99999], [row.damage, 99999], [row.objective, 999]].map(([value, max]) => (known(value) ? whole(value, max) : undefined));
        if ([kills, deaths, assists, score, damage, objective].includes(null)) return error('Use whole numbers. Time on the objective is in seconds, up to 999.', 400);
        // A player who has since changed teams keeps the team they played this match for.
        const teamId = saved.find(s => s.playerId === row.playerId)?.teamId ?? players.find(p => p.id === row.playerId)?.teamId;
        if (!teamId) return error('One of these players is not on either team.', 400);
        lines.push({ matchId: match.id, playerId: String(row.playerId), teamId, mode, mapNumber: number, maps: 1, kills: kills!, deaths: deaths!, assists: assists!, score, damage, objective, mvp: row.playerId === body.mvp });
      }
      if (new Set(lines.map(l => l.playerId)).size !== lines.length) return error('A player is listed twice.', 400);
      if (lines.length && saved.some(s => s.mode === mode && !s.mapNumber)) return error(`${mode} is already entered as one total in this match. Clear that first.`, 409);
      const empty = !lines.length && !scoreA && !scoreB;
      const at = { matchId_number: { matchId: match.id, number } };
      await prisma.$transaction([
        prisma.playerMatchStat.deleteMany({ where: { matchId: match.id, mapNumber: number } }),
        prisma.playerMatchStat.createMany({ data: lines }),
        empty
          ? prisma.matchMap.deleteMany({ where: { matchId: match.id, number } })
          : prisma.matchMap.upsert({ where: at, create: { matchId: match.id, number, mode, map, scoreA, scoreB }, update: { mode, map, scoreA, scoreB } }),
      ]);
      await audit(user, 'MAP_STATS', 'match', match.id, `Map ${number}, ${lines.length} players`);
      return json({ ok: true, removed: empty });
    }],
  };
}
