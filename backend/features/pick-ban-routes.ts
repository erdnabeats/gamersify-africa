import crypto from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { requireAuth } from '../lib/auth';
import { emailBody, sendEmail, siteLink } from '../lib/email';
import { error, json, type RouteContext } from '../lib/http';
import { prisma } from '../lib/prisma-db';
import { canRun, ORGANISER_ROLE } from '../lib/staff';
import type { RateLimit } from './fan-auth';
import { MODE_ORDER, readPools, stateOf, type PickBan, type Pools } from './pick-ban-rules';

type Options = {
  staffOnly: (...roles: string[]) => any[];
  audit: (user: any, action: string, entity: string, entityId: string, reason?: string) => Promise<void>;
  rateLimit: RateLimit;
};

export const MANAGER = 'Team Manager';
// Once play starts the maps are fixed.
const BEFORE_PLAY = ['scheduled', 'check-in', 'ready'];

const include = { match: { include: { tournament: true, teamA: true, teamB: true } } } as const;
type Row = Prisma.PickBanGetPayload<{ include: typeof include }>;

// A corrected result can put another team in the match. What the old team chose then no longer counts.
const isCurrent = ({ match: m, firstTeamId, secondTeamId }: Row) =>
  !m.deletedAt && !m.tournament.deletedAt && [m.teamAId, m.teamBId].includes(firstTeamId) && [m.teamAId, m.teamBId].includes(secondTeamId);

function toView(row: Row): PickBan {
  const { match: m, id, matchId, firstTeamId, secondTeamId, bestOf, choices, completedAt } = row;
  const team = (teamId: string) => ({ id: teamId, name: (m.teamAId === teamId ? m.teamA : m.teamB)?.name ?? '' });
  return { id, matchId, teams: [team(firstTeamId), team(secondTeamId)], bestOf, pools: row.pools as unknown as Pools, choices, done: Boolean(completedAt) };
}

// For the two teams' own page, and staff. Shows it from the first turn.
export async function roomPickBan(matchId: string) {
  const row = await prisma.pickBan.findUnique({ where: { matchId }, include });
  return row && isCurrent(row) ? withMatch(row) : null;
}

const withMatch = (row: Row) => ({ ...toView(row), tournamentName: row.match.tournament.name, roundName: row.match.roundName });

// Only the two teams see it while it is open. Everyone sees the maps once they are set.
export async function publicPickBan(matchId: string) {
  const row = await prisma.pickBan.findUnique({ where: { matchId }, include });
  return row?.completedAt && isCurrent(row) ? toView(row) : null;
}

export const managerOnly = [requireAuth(), ({ user }: RouteContext) => (user?.role === MANAGER && user.teamId ? undefined : error('Sign in as a team manager first.', 403))];

// Tells each team's manager. Says which teams could not be told, so the admin can reach them another way.
async function tellManagers(row: Row, startedBy = '') {
  const { teams } = toView(row);
  const managers = await prisma.adminUser.findMany({ where: { role: MANAGER, active: true, deletedAt: null, teamId: { in: teams.map(t => t.id) } } });
  return Promise.all(teams.map(async (team, i) => {
    const people = managers.filter(m => m.teamId === team.id);
    if (!people.length) return { name: team.name, told: 'no-manager' as const };
    const rival = teams[1 - i].name;
    const sent = await Promise.all(people.filter(person => person.id !== startedBy).map(person => sendEmail({
      to: person.email,
      subject: `Pick and ban is live: ${team.name} against ${rival}`,
      ...emailBody({
        title: 'Your pick and ban is live',
        paragraphs: [
          `${team.name} against ${rival}, ${row.match.roundName} of ${row.match.tournament.name}, best of ${row.bestOf}.`,
          i ? `${rival} goes first. Sign in to follow it and take your turn.` : 'Your team goes first. Sign in to choose.',
        ],
        action: { label: 'Open pick and ban', url: siteLink(`/matches/${row.matchId}/room`) },
        footer: `You get this because you manage ${team.name} on Gamersify Africa.`,
      }),
    }).then(() => true, e => { console.error('[EMAIL] Pick and ban:', e); return false; })));
    return { name: team.name, told: sent.some(Boolean) ? 'emailed' as const : 'email-failed' as const };
  }));
}

type OpenMatch = Prisma.MatchGetPayload<{ include: { tournament: true } }>;

// Says why the match cannot have a pick and ban now, or returns ''.
export function pickBanProblem(match: OpenMatch) {
  if (!match.tournament.mapPools) return 'Turn on pick and ban for this tournament first.';
  if (!match.teamAId || !match.teamBId) return 'This match is still waiting for a team.';
  if (!BEFORE_PLAY.includes(match.status)) return 'Pick and ban can only open before the match is played.';
  return MODE_ORDER[match.bestOf] ? '' : 'Pick and ban works for best of 1, 3 or 5.';
}

function newPickBan({ id: matchId, teamAId, teamBId, bestOf, tournament }: OpenMatch, first?: string) {
  const firstTeamId = first || (crypto.randomInt(2) ? teamAId! : teamBId!);
  return prisma.pickBan.create({
    data: { matchId, firstTeamId, secondTeamId: firstTeamId === teamAId ? teamBId! : teamAId!, bestOf, pools: tournament.mapPools as Prisma.InputJsonObject },
    include,
  });
}

export function pickBanRoutes({ staffOnly, audit, rateLimit }: Options): Record<string, any[]> {
  const matchStaff = staffOnly('Tournament Admin', 'Match Admin', ORGANISER_ROLE);

  return {
    // Turns pick and ban on for a tournament, with its maps, or off.
    'PUT /api/admin/tournaments/:id/map-pools': [...staffOnly('Tournament Admin', ORGANISER_ROLE), async ({ user, params, body }: RouteContext) => {
      const tournament = await prisma.tournament.findFirst({ where: { id: params.id, deletedAt: null } });
      if (!tournament || !canRun(user, tournament)) return error('Tournament not found.', 404);
      const pools = body?.pools ? readPools(body.pools) : null;
      if (typeof pools === 'string') return error(pools, 400);
      await prisma.$executeRaw`UPDATE "codm_tournaments" SET "mapPools" = ${pools && JSON.stringify(pools)}::jsonb, "updatedAt" = now() WHERE "id" = ${tournament.id}`;
      await audit(user, 'PICK_BAN_SETTINGS', 'tournament', tournament.id, pools ? 'on' : 'off');
      return json({ mapPools: pools });
    }],

    'GET /api/admin/tournaments/:id/pick-bans': [...matchStaff, async ({ user, params }: RouteContext) => {
      const tournament = await prisma.tournament.findFirst({ where: { id: params.id, deletedAt: null } });
      if (!tournament || !canRun(user, tournament)) return error('Tournament not found.', 404);
      const rows = await prisma.pickBan.findMany({ where: { match: { tournamentId: tournament.id } }, include });
      return json({ on: Boolean(tournament.mapPools), pickBans: rows.filter(isCurrent).map(toView) });
    }],

    // Opens it and tells both managers. Opening it again clears the choices.
    'POST /api/admin/matches/:id/pick-ban': [...matchStaff, async ({ user, params, body }: RouteContext) => {
      if (!rateLimit(`pick-ban-open:${user!.userId}`, 60, 3600 * 1000)) return error('Too many pick and bans opened. Try again in an hour.', 429);
      const match = await prisma.match.findFirst({ where: { id: params.id, deletedAt: null }, include: { tournament: true, pickBan: true } });
      if (!match || match.tournament.deletedAt || !canRun(user, match.tournament)) return error('Match not found.', 404);
      const problem = pickBanProblem(match);
      if (problem) return error(problem, 409);
      if (body?.first && ![match.teamAId, match.teamBId].includes(body.first)) return error('Choose one of the two teams to go first.', 400);
      const [, row] = await prisma.$transaction([prisma.pickBan.deleteMany({ where: { matchId: match.id } }), newPickBan(match, body?.first)]);
      await audit(user, match.pickBan ? 'PICK_BAN_RESTART' : 'PICK_BAN_OPEN', 'match', match.id);
      return json({ pickBan: toView(row), teams: await tellManagers(row) }, 201);
    }],

    'DELETE /api/admin/matches/:id/pick-ban': [...matchStaff, async ({ user, params }: RouteContext) => {
      const row = await prisma.pickBan.findUnique({ where: { matchId: params.id }, include });
      if (!row || !canRun(user, row.match.tournament)) return error('Pick and ban not found.', 404);
      await prisma.pickBan.deleteMany({ where: { id: row.id } });
      await audit(user, 'PICK_BAN_CLOSE', 'match', params.id);
      return json({ ok: true });
    }],

    // Either manager can open it from the match room. A coin toss decides who goes first.
    'POST /api/manager/matches/:id/pick-ban': [...managerOnly, async ({ user, params }: RouteContext) => {
      const match = await prisma.match.findFirst({ where: { id: params.id, deletedAt: null }, include: { tournament: true } });
      if (!match || match.tournament.deletedAt || match.tournament.status === 'draft' || ![match.teamAId, match.teamBId].includes(user!.teamId!)) return error('Match not found or not assigned to your team.', 404);
      if (!match.tournament.mapPools) return error('This tournament does not use pick and ban.', 409);
      const problem = pickBanProblem(match);
      if (problem) return error(problem, 409);
      const old = await prisma.pickBan.findUnique({ where: { matchId: match.id }, include });
      if (old && isCurrent(old)) return json({ pickBan: withMatch(old) });
      if (old) await prisma.pickBan.deleteMany({ where: { id: old.id } });
      // The other manager may have opened it a moment ago; then this one joins theirs.
      const row = await newPickBan(match).catch(e => { if (e?.code === 'P2002') return null; throw e; });
      if (row) {
        await audit(user, 'PICK_BAN_OPEN', 'match', match.id);
        await tellManagers(row, user!.userId);
      }
      return json({ pickBan: await roomPickBan(match.id) }, 201);
    }],

    'GET /api/manager/pick-bans': [...managerOnly, async ({ user }: RouteContext) => {
      const teamId = user!.teamId!;
      const rows = await prisma.pickBan.findMany({ where: { OR: [{ firstTeamId: teamId }, { secondTeamId: teamId }], match: { status: { in: BEFORE_PLAY } } }, include, orderBy: { createdAt: 'desc' } });
      return json({ teamId, pickBans: rows.filter(isCurrent).map(withMatch) });
    }],

    'POST /api/manager/pick-bans/:id/choices': [...managerOnly, async ({ user, params, body }: RouteContext) => {
      const row = await prisma.pickBan.findUnique({ where: { id: params.id }, include });
      if (!row || !isCurrent(row) || ![row.firstTeamId, row.secondTeamId].includes(user!.teamId!)) return error('This pick and ban is no longer open.', 404);
      if (!BEFORE_PLAY.includes(row.match.status)) return error('This match has already started.', 409);
      const view = toView(row);
      const { next, available } = stateOf(view);
      if (!next) return error('The maps are already set.', 409);
      if (view.teams[next.team].id !== user!.teamId) return error('It is the other team’s turn.', 409);
      if (body?.turn !== row.turn) return error('The pick and ban has moved on. Look at it again before you choose.', 409);
      if (!available.includes(body?.choice)) return error('Choose one of the options shown.', 400);
      const choices = [...view.choices, body.choice as string];
      const done = !stateOf({ ...view, choices }).next;
      // Matching the turn again here stops two devices from both answering it.
      const { count } = await prisma.pickBan.updateMany({ where: { id: row.id, turn: row.turn }, data: { choices, turn: row.turn + 1, completedAt: done ? new Date() : null } });
      if (!count) return error('The pick and ban has moved on. Look at it again before you choose.', 409);
      return json({ pickBan: { ...withMatch(row), choices, done } });
    }],
  };
}
