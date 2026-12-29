import crypto from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { error, json, type AuthUser, type RouteContext } from '../lib/http';
import { prisma } from '../lib/prisma-db';
import { canRun, ORGANISER_ROLE } from '../lib/staff';
import { storage } from '../lib/storage';
import { managerOnly } from './pick-ban-routes';
import { entryProblem } from './roster-rules';
import { RULES_MAX } from './ruleset';
import { inSeason, royalePoints, royaleRanking, type RankedTournament } from './royale-ranking';
import { fillGroups, groupStandings, LOBBY_MAX, resultProblem, roundName, spreadGroups, structureProblem, type LobbyResult, type RoyaleRound } from './royale-rules';

type Options = {
  staffOnly: (...roles: string[]) => any[];
  audit: (user: any, action: string, entity: string, entityId: string, reason?: string) => Promise<void>;
};

const OPEN_LIMIT = 3;
const include = {
  teams: { orderBy: { position: 'asc' }, select: { id: true, name: true, teamId: true } },
  groups: { orderBy: [{ round: 'asc' }, { number: 'asc' }] },
  lobbies: { orderBy: [{ round: 'asc' }, { number: 'asc' }] },
} satisfies Prisma.RoyaleTournamentInclude;
type Full = Prisma.RoyaleTournamentGetPayload<{ include: typeof include }>;
type Tx = Prisma.TransactionClient;

const missing = () => error('Tournament not found.', 404);
const text = (value: unknown, max: number) => String(value ?? '').trim().slice(0, max);
const date = (value: unknown) => (value ? new Date(String(value)) : null);
const badDate = (value: Date | null) => value !== null && Number.isNaN(value.getTime());
const roundsOf = (t: { rounds: Prisma.JsonValue }) => t.rounds as unknown as RoyaleRound[];
const resultsOf = (lobby: { results: Prisma.JsonValue }) => lobby.results as unknown as LobbyResult[];
const hasStarted = (t: { status: string }) => ['ongoing', 'completed'].includes(t.status);

const details = ({ id, name, date, status, teamCount, grouping, rounds, placementPoints, killPoints, currentRound, ranked, prizePool, rules, mapsModes, organiserName, teams, groups, lobbies }: Full) => ({
  id, name, date, status, teamCount, grouping, rounds, placementPoints, killPoints, currentRound, ranked, prizePool, rules, mapsModes, organiserName, teams,
  groups: groups.map(({ id, round, number, teamIds }) => ({ id, round, number, teamIds })),
  lobbies: lobbies.map(({ id, groupId, round, number, startsAt, results }) => ({ id, groupId, round, number, startsAt, results })),
});

// Battle royales a team manager can enter or is playing in.
async function openTo(teamId: string) {
  const rows = await summaries({ status: { in: ['upcoming', 'ongoing'] } });
  const mine = new Set((await prisma.royaleTeam.findMany({ where: { teamId }, select: { tournamentId: true } })).map(t => t.tournamentId));
  return rows.map(t => ({ ...t, registered: mine.has(t.id) }));
}

async function summaries(where: Prisma.RoyaleTournamentWhereInput) {
  const rows = await prisma.royaleTournament.findMany({ where: { ...where, deletedAt: null }, orderBy: { createdAt: 'desc' }, include: { _count: { select: { teams: true } } } });
  return rows.map(({ id, name, date, status, teamCount, rounds, currentRound, ranked, organiserName, _count }) => ({ id, name, date, status, teamCount, rounds, currentRound, ranked, organiserName, entered: _count.teams }));
}

// The tables for one tier and season. A player has the points of the team they are in now,
// as in the multiplayer rankings.
export async function royaleRankings(tier = '', seasonId = '') {
  const [rows, allTeams, players, settings, season] = await Promise.all([
    prisma.royaleTournament.findMany({ where: { deletedAt: null, status: 'completed', ranked: true }, include: { teams: true, groups: true, lobbies: true } }),
    prisma.team.findMany({ where: { deletedAt: null, ...(tier && { tierName: tier }) } }),
    prisma.player.findMany({ where: { deletedAt: null }, select: { id: true, inGameName: true, teamId: true } }),
    prisma.setting.findFirst(),
    seasonId ? prisma.season.findFirst({ where: { id: seasonId, deletedAt: null } }) : null,
  ]);
  const tournaments = rows
    .map((t): RankedTournament => ({ ...t, date: (t.date ?? t.createdAt).toISOString(), lobbies: t.lobbies.map(l => ({ ...l, results: resultsOf(l) })) }))
    .filter(t => !seasonId || (season && inSeason(t.date, season)));
  const { teams, history } = royaleRanking(tournaments, allTeams.map(({ id, name, logoUrl, logoPath, region, country, tierName }) => ({ id, name, logoUrl, logoPath, region, country, tierName })), royalePoints(settings?.royalePoints));
  const teamOf = new Map(teams.map((t, at) => [t.id, { ...t, at }]));
  return {
    teams: await Promise.all(teams.map(async ({ logoPath, ...t }) => (logoPath ? { ...t, logoUrl: (await storage.url([logoPath]))[0]?.url ?? '' } : t))),
    players: players.flatMap(p => { const team = teamOf.get(p.teamId ?? ''); return team ? [{ ...p, teamName: team.name, points: team.points, at: team.at }] : []; })
      .sort((a, b) => a.at - b.at || a.inGameName.localeCompare(b.inGameName)).map(({ at, ...p }) => p),
    history,
  };
}

// What visitors read. These can change at any time.
const pageFields = (body: any) => ({ name: text(body.name, 100), date: date(body.date), prizePool: text(body.prizePool, 120), rules: text(body.rules, RULES_MAX), mapsModes: text(body.mapsModes, 2000) });
const pageProblem = (fields: ReturnType<typeof pageFields>) => (!fields.name ? 'Give the tournament a name.' : badDate(fields.date) ? 'Enter a valid date and time.' : '');

// How it is played. This is fixed once the first groups are drawn.
const setupFields = (body: any) => ({
  status: String(body.status ?? 'upcoming'),
  grouping: body.grouping === 'order' ? 'order' : 'random',
  teamCount: Number(body.teamCount),
  rounds: (Array.isArray(body.rounds) ? body.rounds : []).slice(0, 50).map((r: any): RoyaleRound => ({ groups: Number(r?.groups), qualifiers: Number(r?.qualifiers) || 0, lobbies: Number(r?.lobbies) })) as RoyaleRound[],
  placementPoints: (Array.isArray(body.placementPoints) ? body.placementPoints : []).map(Number) as number[],
  killPoints: Number(body.killPoints || 0),
});
function setupProblem(fields: ReturnType<typeof setupFields>) {
  if (!['draft', 'upcoming'].includes(fields.status)) return 'Choose a stage.';
  const structure = structureProblem(fields.teamCount, fields.rounds);
  if (structure) return structure;
  const points = [...fields.placementPoints, fields.killPoints];
  if (fields.placementPoints.length > LOBBY_MAX || points.some(p => !Number.isFinite(p) || p < 0 || p > 1000)) return 'Points must be numbers from 0 to 1000.';
  return points.some(Boolean) ? '' : 'Enter the placement points.';
}

function shuffle<T>(items: T[]) {
  const mixed = [...items];
  for (let i = mixed.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [mixed[i], mixed[j]] = [mixed[j], mixed[i]];
  }
  return mixed;
}

export function royaleRoutes({ staffOnly, audit }: Options): Record<string, any[]> {
  const hosts = staffOnly('Tournament Admin', ORGANISER_ROLE);

  // Runs one change while no other change to the same tournament can. The answer
  // is the tournament as it is afterwards.
  const change = async (user: AuthUser | null, id: string, action: string, run: (tx: Tx, t: Full) => Promise<ReturnType<typeof error> | void>) => {
    const result = await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT "id" FROM "codm_royale_tournaments" WHERE "id" = ${id} FOR UPDATE`;
      const tournament = await tx.royaleTournament.findFirst({ where: { id, deletedAt: null }, include });
      if (!tournament || !canRun(user, tournament)) return missing();
      const refused = await run(tx, tournament);
      if (refused) return refused;
      return details(await tx.royaleTournament.findUniqueOrThrow({ where: { id }, include }));
    }, { timeout: 15000 });
    if ('__type' in result) return result;
    await audit(user, action, 'battle_royale', id, result.name);
    return json({ tournament: result });
  };

  return {
    'GET /api/public/rankings/battle-royale': [async ({ query }: RouteContext) => json(await royaleRankings(String(query.tier || ''), String(query.seasonId || '')))],

    'GET /api/public/royale': [async () => json({ tournaments: await summaries({ status: { not: 'draft' } }) })],

    'GET /api/public/royale/:id': [async ({ params }: RouteContext) => {
      const tournament = await prisma.royaleTournament.findFirst({ where: { id: params.id, deletedAt: null, status: { not: 'draft' } }, include });
      return tournament ? json({ tournament: details(tournament) }) : missing();
    }],

    'GET /api/manager/royale': [...managerOnly, async ({ user }: RouteContext) => json({ tournaments: await openTo(user!.teamId!) })],

    'POST /api/manager/royale/:id/register': [...managerOnly, async ({ user, params }: RouteContext) => {
      const team = await prisma.team.findFirst({ where: { id: user!.teamId!, deletedAt: null }, include: { players: { where: { deletedAt: null } } } });
      if (!team) return error('Assigned team was not found.', 404);
      if (team.status === 'banned') return error('Your team is banned, so it cannot enter.', 403);
      const problem = entryProblem(team.players, 'battle-royale');
      if (problem) return error(problem, 409);
      const refused = await prisma.$transaction(async tx => {
        await tx.$queryRaw`SELECT "id" FROM "codm_royale_tournaments" WHERE "id" = ${params.id} FOR UPDATE`;
        const t = await tx.royaleTournament.findFirst({ where: { id: params.id, deletedAt: null, status: { not: 'draft' } }, include: { teams: true } });
        if (!t) return missing();
        if (t.teams.some(entry => entry.teamId === team.id)) return;
        if (hasStarted(t)) return error('The groups are drawn, so no more teams can enter.', 409);
        // A host may have typed this team's name before it had a page here.
        const nameKey = team.name.trim().toLowerCase();
        const typed = t.teams.find(entry => entry.nameKey === nameKey);
        if (typed) await tx.royaleTeam.update({ where: { id: typed.id }, data: { teamId: team.id } });
        else if (t.teams.length >= t.teamCount) return error('This tournament is full.', 409);
        else await tx.royaleTeam.create({ data: { tournamentId: t.id, name: team.name, nameKey, teamId: team.id, position: Math.max(0, ...t.teams.map(entry => entry.position)) + 1 } });
      }, { timeout: 15000 });
      if (refused) return refused;
      await audit(user, 'TEAM_MANAGER_REGISTER', 'battle_royale', params.id, team.id);
      return json({ tournaments: await openTo(team.id) });
    }],

    'GET /api/admin/royale': [...hosts, async ({ user }: RouteContext) => json({ tournaments: await summaries(user!.role === ORGANISER_ROLE ? { organiserId: user!.userId } : {}) })],

    'GET /api/admin/royale/:id': [...hosts, async ({ user, params }: RouteContext) => {
      const tournament = await prisma.royaleTournament.findFirst({ where: { id: params.id, deletedAt: null }, include });
      return tournament && canRun(user, tournament) ? json({ tournament: details(tournament) }) : missing();
    }],

    'POST /api/admin/royale': [...hosts, async ({ user, body }: RouteContext) => {
      const [page, setup] = [pageFields(body), setupFields(body)];
      const problem = pageProblem(page) || setupProblem(setup);
      if (problem) return error(problem, 400);
      const organiser = user!.role === ORGANISER_ROLE;
      if (organiser && await prisma.royaleTournament.count({ where: { organiserId: user!.userId, deletedAt: null, status: { not: 'completed' } } }) >= OPEN_LIMIT) {
        return error(`You can have ${OPEN_LIMIT} unfinished battle royale tournaments at a time. Finish or delete one first.`, 409);
      }
      const tournament = await prisma.royaleTournament.create({ data: { ...page, ...setup, ...(organiser && { ranked: false, organiserId: user!.userId, organiserName: user!.name || 'Community organiser' }) }, include });
      await audit(user, 'CREATE', 'battle_royale', tournament.id, tournament.name);
      return json({ tournament: details(tournament) }, 201);
    }],

    'PUT /api/admin/royale/:id': [...hosts, ({ user, params, body }: RouteContext) => change(user, params.id, 'UPDATE', async (tx, t) => {
      const page = pageFields(body);
      const setup = hasStarted(t) ? null : setupFields(body);
      const problem = pageProblem(page) || (setup && setupProblem(setup));
      if (problem) return error(problem, 400);
      if (setup && setup.teamCount < t.teams.length) return error(`${t.teams.length} teams have already entered. Remove some first, or allow more teams.`, 409);
      await tx.royaleTournament.update({ where: { id: t.id }, data: { ...page, ...setup } });
    })],

    // Only an owner decides what counts in the rankings. Works after the final too.
    'PUT /api/admin/royale/:id/ranked': [...staffOnly(), ({ user, params, body }: RouteContext) => change(user, params.id, body.ranked ? 'RANKING_POINTS_ON' : 'RANKING_POINTS_OFF', async (tx, t) => {
      if (typeof body.ranked !== 'boolean') return error('Choose whether this tournament gives ranking points.', 400);
      await tx.royaleTournament.update({ where: { id: t.id }, data: { ranked: body.ranked } });
    })],

    'DELETE /api/admin/royale/:id': [...hosts, ({ user, params }: RouteContext) => change(user, params.id, 'DELETE', async (tx, t) => {
      if (user!.role === ORGANISER_ROLE && hasStarted(t)) return error('Play has started. Ask Gamersify to delete this tournament.', 409);
      await tx.royaleTournament.update({ where: { id: t.id }, data: { deletedAt: new Date() } });
    })],

    'POST /api/admin/royale/:id/teams': [...hosts, ({ user, params, body }: RouteContext) => change(user, params.id, 'ADD_TEAMS', async (tx, t) => {
      if (hasStarted(t)) return error('The groups are drawn, so no more teams can enter.', 409);
      const names = new Map<string, string>();
      for (const value of (Array.isArray(body.names) ? body.names : []).slice(0, 1000)) {
        const name = text(value, 60).replace(/\s+/g, ' ');
        if (name && !names.has(name.toLowerCase())) names.set(name.toLowerCase(), name);
      }
      if (!names.size) return error('Enter at least one team name.', 400);
      const entered = await tx.royaleTeam.findMany({ where: { tournamentId: t.id } });
      for (const team of entered) names.delete(team.nameKey);
      if (!names.size) return error(body.names.length === 1 ? 'That team has already entered.' : 'Those teams have already entered.', 409);
      if (entered.length + names.size > t.teamCount) return error(`There is room for ${t.teamCount - entered.length} more, and you added ${names.size}.`, 409);
      const known = new Map((await tx.team.findMany({ where: { deletedAt: null }, select: { id: true, name: true } })).map(team => [team.name.trim().toLowerCase(), team]));
      const from = Math.max(0, ...entered.map(team => team.position)) + 1;
      await tx.royaleTeam.createMany({ data: [...names].map(([nameKey, name], i) => ({ tournamentId: t.id, nameKey, name: known.get(nameKey)?.name ?? name, teamId: known.get(nameKey)?.id, position: from + i })) });
    })],

    'DELETE /api/admin/royale/:id/teams/:teamId': [...hosts, ({ user, params }: RouteContext) => change(user, params.id, 'REMOVE_TEAM', async (tx, t) => {
      if (hasStarted(t)) return error('The groups are drawn, so teams cannot be removed. Leave a team without a place if it does not play.', 409);
      const { count } = await tx.royaleTeam.deleteMany({ where: { id: params.teamId, tournamentId: t.id } });
      if (!count) return error('Team not found.', 404);
    })],

    // Draws the next round, or finishes the tournament after the final. `round` is
    // the round the host was looking at, so pressing twice cannot skip one.
    'POST /api/admin/royale/:id/advance': [...hosts, ({ user, params, body }: RouteContext) => change(user, params.id, 'NEXT_ROUND', async (tx, t) => {
      if (t.status === 'completed' || body.round !== t.currentRound) return error('This round has already been closed. Reload the page.', 409);
      const rounds = roundsOf(t);
      const next = t.currentRound + 1;
      const lobbies = t.lobbies.filter(l => l.round === t.currentRound).map(l => ({ ...l, results: resultsOf(l), startsAt: null }));
      if (lobbies.some(l => !l.results.length)) return error('Enter the result of every lobby in this round first.', 409);
      if (next > rounds.length) {
        await tx.royaleTournament.update({ where: { id: t.id }, data: { status: 'completed' } });
        return;
      }
      let groups: string[][];
      if (next === 1) {
        const problem = structureProblem(t.teams.length, rounds);
        if (problem) return error(`${t.teams.length} of ${t.teamCount} teams have entered, and that does not fit. ${problem}`, 409);
        const ids = t.teams.map(team => team.id);
        groups = fillGroups(t.grouping === 'order' ? ids : shuffle(ids), rounds[0].groups);
      } else {
        const tables = t.groups.filter(g => g.round === t.currentRound).map(g => groupStandings(g.teamIds, lobbies.filter(l => l.groupId === g.id), t));
        // Every group winner, then every second place, and so on.
        const through = Array.from({ length: rounds[t.currentRound - 1].qualifiers }, (_, place) => tables.map(table => table[place].teamId)).flat();
        groups = t.grouping === 'order' ? spreadGroups(through, rounds[next - 1].groups) : fillGroups(shuffle(through), rounds[next - 1].groups);
      }
      const drawn = await tx.royaleGroup.createManyAndReturn({ data: groups.map((teamIds, i) => ({ tournamentId: t.id, round: next, number: i + 1, teamIds })) });
      const byNumber = new Map(drawn.map(g => [g.number, g.id]));
      await tx.royaleLobby.createMany({ data: Array.from({ length: rounds[next - 1].lobbies }, (_, i) => ({ tournamentId: t.id, round: next, number: i + 1, groupId: byNumber.get(i % groups.length + 1)! })) });
      await tx.royaleTournament.update({ where: { id: t.id }, data: { currentRound: next, status: 'ongoing' } });
    })],

    // Takes back the last step: opens a finished tournament again, or removes the
    // latest draw. A round with results is never removed.
    'POST /api/admin/royale/:id/undo': [...hosts, ({ user, params }: RouteContext) => change(user, params.id, 'UNDO_ROUND', async (tx, t) => {
      if (!hasStarted(t)) return error('Nothing has been drawn yet.', 409);
      if (t.status === 'completed') {
        await tx.royaleTournament.update({ where: { id: t.id }, data: { status: 'ongoing' } });
        return;
      }
      if (t.lobbies.some(l => l.round === t.currentRound && resultsOf(l).length)) return error(`${roundName(t.currentRound, roundsOf(t).length)} already has results. Clear them first.`, 409);
      await tx.royaleGroup.deleteMany({ where: { tournamentId: t.id, round: t.currentRound } });
      await tx.royaleTournament.update({ where: { id: t.id }, data: { currentRound: t.currentRound - 1, ...(t.currentRound === 1 && { status: 'upcoming' }) } });
    })],

    'PUT /api/admin/royale/:id/lobbies/:lobbyId': [...hosts, ({ user, params, body }: RouteContext) => change(user, params.id, 'LOBBY', async (tx, t) => {
      const lobby = t.lobbies.find(l => l.id === params.lobbyId);
      if (!lobby) return error('Lobby not found.', 404);
      if (t.status !== 'ongoing' || lobby.round !== t.currentRound) return error('This round is closed. Undo the last step to change its results.', 409);
      const startsAt = date(body.startsAt);
      if (badDate(startsAt)) return error('Enter a valid date and time.', 400);
      const results: LobbyResult[] = (Array.isArray(body.results) ? body.results : []).map((r: any) => ({ teamId: String(r?.teamId), place: Number(r?.place), kills: Number(r?.kills || 0) }));
      const problem = resultProblem(results, t.groups.find(g => g.id === lobby.groupId)!.teamIds);
      if (problem) return error(problem, 400);
      results.sort((a, b) => a.place - b.place);
      await tx.royaleLobby.update({ where: { id: lobby.id }, data: { startsAt, results } });
    })],
  };
}
