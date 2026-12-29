import crypto from 'node:crypto';
import type { Prisma, SoloMatch, SoloPlayer, SoloTournament } from '@prisma/client';
import { error, json, type AuthUser, type RouteContext } from '../lib/http';
import { prisma } from '../lib/prisma-db';
import { canRun, ORGANISER_ROLE, OWNER_ROLE } from '../lib/staff';
import { currentFan, type RateLimit } from './fan-auth';
import { RULES_MAX } from './ruleset';
import { buildBracket, mapsForRound, MAX_PLAYERS, readMaps, readResult, roundName, roundsFor, type SoloMaps } from './solo-rules';

type Options = {
  staffOnly: (...roles: string[]) => any[];
  audit: (user: any, action: string, entity: string, entityId: string, reason?: string) => Promise<void>;
  rateLimit: RateLimit;
};
type Reply = ReturnType<typeof error>;

const NOT_FOUND = 'Tournament not found.';
// Tournaments one organiser can have unfinished at a time.
const OPEN_LIMIT = 3;
const FULL = 'Every place is taken.';
const text = (value: unknown, max: number) => String(value ?? '').trim().slice(0, max);
const isOpen = (t: SoloTournament) => ['draft', 'registration'].includes(t.status);

// Who may run a solo tournament, once staffOnly() has let their role in.
const canRunSolo = (user: AuthUser | null, tournament: SoloTournament) => canRun(user, { organiserId: tournament.hostId });

function readPlayer(body: any): { inGameName: string; nameKey: string; uid: string; contact: string; country: string } | string {
  const inGameName = text(body.inGameName, 30).replace(/\s+/g, ' ');
  if (!inGameName) return 'Enter the in-game name.';
  return { inGameName, nameKey: inGameName.toLowerCase(), uid: text(body.uid, 40), contact: text(body.contact, 80), country: text(body.country, 40) };
}

// Fields left out keep what is saved already.
function readTournament(body: any, saved?: SoloTournament) {
  const name = body.name === undefined && saved ? saved.name : text(body.name, 100);
  if (!name) return 'Give the tournament a name.';
  const maxPlayers = body.maxPlayers === undefined && saved ? saved.maxPlayers : Number(body.maxPlayers);
  if (!Number.isInteger(maxPlayers) || maxPlayers < 2 || maxPlayers > MAX_PLAYERS) return `The number of players must be from 2 to ${MAX_PLAYERS}.`;
  const date = body.date === undefined && saved ? saved.date : body.date ? new Date(body.date) : null;
  if (date && Number.isNaN(date.getTime())) return 'Enter a valid start date.';
  const maps = body.maps === undefined && saved ? (saved.maps as SoloMaps) : readMaps(body.maps);
  if (typeof maps === 'string') return maps;
  const status = body.status === undefined ? saved?.status ?? 'registration' : String(body.status);
  if (status !== saved?.status && !['draft', 'registration'].includes(status)) return 'Entries can only be open or not open yet.';
  return {
    name, maxPlayers, date, maps, status,
    prizePool: body.prizePool === undefined && saved ? saved.prizePool : text(body.prizePool, 120),
    rules: body.rules === undefined && saved ? saved.rules : text(body.rules, RULES_MAX),
  };
}

function showMatches(tournament: SoloTournament, matches: SoloMatch[], players: SoloPlayer[]) {
  const rounds = Math.max(0, ...matches.map(m => m.round));
  const names = new Map(players.map(p => [p.id, p.inGameName]));
  return matches.map(m => ({
    id: m.id, round: m.round, slot: m.slot, roundName: roundName(m.round, rounds),
    playerAId: m.playerAId, playerBId: m.playerBId, playerAName: names.get(m.playerAId!) ?? '', playerBName: names.get(m.playerBId!) ?? '',
    scoreA: m.scoreA, scoreB: m.scoreB, winnerId: m.winnerId, status: m.status, results: m.results,
    maps: mapsForRound(tournament.maps as SoloMaps, m.round, rounds),
  }));
}

const summary = ({ hostId, ...t }: SoloTournament, playerCount: number) => ({ ...t, playerCount });

async function load(id: string) {
  const found = await prisma.soloTournament.findUnique({
    where: { id },
    include: { players: { orderBy: { createdAt: 'asc' } }, matches: { orderBy: [{ round: 'asc' }, { slot: 'asc' }] } },
  });
  if (!found) return null;
  const { players, matches, ...tournament } = found;
  return { tournament, players, matches: showMatches(tournament, matches, players) };
}

const list = async (where: Prisma.SoloTournamentWhereInput) =>
  (await prisma.soloTournament.findMany({ where, include: { _count: { select: { players: true } } }, orderBy: { createdAt: 'desc' }, take: 500 }))
    .map(({ _count, ...t }) => summary(t, _count.players));

// Runs one change with the tournament locked, so two people cannot take the last place or save two results at once.
const withLock = <T>(id: string, change: (tx: Prisma.TransactionClient, tournament: SoloTournament) => Promise<T>) =>
  prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT "id" FROM "codm_solo_tournaments" WHERE "id" = ${id} FOR UPDATE`;
    const tournament = await tx.soloTournament.findUnique({ where: { id } });
    return tournament ? change(tx, tournament) : error(NOT_FOUND, 404);
  }, { timeout: 15000 });

async function addPlayer(tx: Prisma.TransactionClient, tournament: SoloTournament, player: Exclude<ReturnType<typeof readPlayer>, string>, fanId: string | null) {
  if (await tx.soloPlayer.count({ where: { tournamentId: tournament.id } }) >= tournament.maxPlayers) return error(FULL, 409);
  const same = await tx.soloPlayer.findFirst({ where: { tournamentId: tournament.id, OR: [{ nameKey: player.nameKey }, ...(fanId ? [{ fanId }] : [])] } });
  if (same) return error(fanId && same.fanId === fanId ? 'You have already entered.' : 'That in-game name is already entered.', 409);
  await tx.soloPlayer.create({ data: { ...player, fanId, tournamentId: tournament.id } });
  return json({ ok: true }, 201);
}

export function soloRoutes({ staffOnly, audit, rateLimit }: Options): Record<string, any[]> {
  const hosts = staffOnly('Tournament Admin', ORGANISER_ROLE);

  // Locks the tournament, checks the person runs it, makes the change and records it.
  const change = (action: string, run: (context: RouteContext & { tx: Prisma.TransactionClient; tournament: SoloTournament }) => Promise<Reply | string | undefined>) =>
    [...hosts, async (context: RouteContext) => {
      const failed = await withLock(context.params.id, async (tx, tournament) => {
        if (!canRunSolo(context.user, tournament)) return error(NOT_FOUND, 404);
        const result = await run({ ...context, tx, tournament });
        return typeof result === 'string' || !result ? { note: result || tournament.name } : result;
      });
      if (!('note' in failed)) return failed;
      await audit(context.user, action, 'solo_tournament', context.params.id, failed.note);
      return json({ ok: true });
    }];

  const setNext = (tx: Prisma.TransactionClient, match: SoloMatch, playerId: string | null) => tx.soloMatch.updateMany({
    where: { tournamentId: match.tournamentId, round: match.round + 1, slot: match.slot >> 1 },
    data: match.slot % 2 ? { playerBId: playerId } : { playerAId: playerId },
  });
  // A result can change until the match it leads to has been played.
  const findMatch = async (tx: Prisma.TransactionClient, tournamentId: string, id: string) => {
    const match = await tx.soloMatch.findFirst({ where: { id, tournamentId } });
    if (!match || match.status === 'bye' || !match.playerAId || !match.playerBId) return error('This match does not have two players yet.', 409);
    const next = await tx.soloMatch.findFirst({ where: { tournamentId, round: match.round + 1, slot: match.slot >> 1 } });
    if (next?.winnerId) return error('The winner has already played the next match. Clear that result first.', 409);
    return { match, isFinal: !next };
  };

  return {
    // A draft is still being prepared, so only its host sees it.
    'GET /api/public/solo': [async () => json({ tournaments: await list({ status: { not: 'draft' } }) })],

    'GET /api/public/solo/:id': [async ({ req, params }: RouteContext) => {
      const [data, fan] = await Promise.all([load(params.id), currentFan(req)]);
      if (!data || data.tournament.status === 'draft') return error(NOT_FOUND, 404);
      return json({
        tournament: summary(data.tournament, data.players.length),
        players: data.players.map(p => ({ id: p.id, inGameName: p.inGameName, country: p.country })),
        matches: data.matches,
        myPlayerId: (fan && data.players.find(p => p.fanId === fan.id)?.id) || null,
      });
    }],

    'POST /api/fan/solo/:id/enter': [async ({ req, params, body }: RouteContext) => {
      const fan = await currentFan(req);
      if (!fan) return error('Sign in first.', 401);
      if (!rateLimit(`solo-enter:${fan.id}`, 30, 3600 * 1000)) return error('Too many tries. Wait a while and try again.', 429);
      const player = readPlayer(body);
      if (typeof player === 'string') return error(player, 400);
      if (!player.contact) return error('Tell the host how to reach you.', 400);
      return withLock(params.id, async (tx, tournament) => {
        if (tournament.status === 'draft') return error(NOT_FOUND, 404);
        if (tournament.status !== 'registration') return error('Entries are closed.', 409);
        return addPlayer(tx, tournament, player, fan.id);
      });
    }],

    'DELETE /api/fan/solo/:id/enter': [async ({ req, params }: RouteContext) => {
      const fan = await currentFan(req);
      if (!fan) return error('Sign in first.', 401);
      return withLock(params.id, async (tx, tournament) => {
        if (!isOpen(tournament)) return error('The bracket is drawn. Ask the host to take you out.', 409);
        await tx.soloPlayer.deleteMany({ where: { tournamentId: tournament.id, fanId: fan.id } });
        return json({ ok: true });
      });
    }],

    'GET /api/admin/solo': [...hosts, async ({ user }: RouteContext) => json({ tournaments: await list(user?.role === ORGANISER_ROLE ? { hostId: user.userId } : {}) })],

    'GET /api/admin/solo/:id': [...hosts, async ({ user, params }: RouteContext) => {
      const data = await load(params.id);
      if (!data) return error(NOT_FOUND, 404);
      if (!canRunSolo(user, data.tournament)) return error(NOT_FOUND, 404);
      return json({
        tournament: summary(data.tournament, data.players.length),
        players: data.players.map(({ fanId, nameKey, ...p }) => p),
        matches: data.matches,
        canDelete: user?.role === OWNER_ROLE || (data.tournament.hostId === user?.userId && (user?.role !== ORGANISER_ROLE || isOpen(data.tournament))),
      });
    }],

    'POST /api/admin/solo': [...hosts, async ({ user, body }: RouteContext) => {
      const data = readTournament(body);
      if (typeof data === 'string') return error(data, 400);
      const organiser = user?.role === ORGANISER_ROLE;
      if (organiser && await prisma.soloTournament.count({ where: { hostId: user.userId, status: { not: 'completed' } } }) >= OPEN_LIMIT) {
        return error(`You can have ${OPEN_LIMIT} unfinished solo tournaments at a time. Finish or delete one first.`, 409);
      }
      const { id } = await prisma.soloTournament.create({ data: { ...data, hostId: user?.userId, ...(organiser && { organiserName: user.name || 'Community organiser' }) } });
      await audit(user, 'CREATE', 'solo_tournament', id, data.name);
      return json({ id }, 201);
    }],

    'PUT /api/admin/solo/:id': change('UPDATE', async ({ tx, tournament, body }) => {
      const data = readTournament(body, tournament);
      if (typeof data === 'string') return error(data, 400);
      if (!isOpen(tournament) && data.status !== tournament.status) return error('Reopen entries to change the stage.', 409);
      if (data.maxPlayers !== tournament.maxPlayers) {
        if (!isOpen(tournament)) return error('The bracket is drawn. Reopen entries to change the number of players.', 409);
        const entered = await tx.soloPlayer.count({ where: { tournamentId: tournament.id } });
        if (data.maxPlayers < entered) return error(`${entered} players have entered, so there cannot be fewer places than that.`, 409);
      }
      await tx.soloTournament.update({ where: { id: tournament.id }, data });
      return data.name;
    }),

    'DELETE /api/admin/solo/:id': change('DELETE', async ({ tx, tournament, user }) => {
      if (user?.role !== OWNER_ROLE && tournament.hostId !== user?.userId) return error('Only an owner or the person who created this tournament can delete it.', 403);
      if (user?.role === ORGANISER_ROLE && !isOpen(tournament)) return error('Play has started. Ask Gamersify to delete this tournament.', 409);
      await tx.soloTournament.delete({ where: { id: tournament.id } });
      return tournament.name;
    }),

    'POST /api/admin/solo/:id/players': change('ADD_PLAYER', async ({ tx, tournament, body }) => {
      const player = readPlayer(body);
      if (typeof player === 'string') return error(player, 400);
      if (!isOpen(tournament)) return error('The bracket is drawn. Reopen entries to add players.', 409);
      const added = await addPlayer(tx, tournament, player, null);
      return added.status === 201 ? player.inGameName : added as Reply;
    }),

    'DELETE /api/admin/solo/:id/players/:playerId': change('REMOVE_PLAYER', async ({ tx, tournament, params }) => {
      if (!isOpen(tournament)) return error('The bracket is drawn. Give their opponent a walkover instead.', 409);
      const player = await tx.soloPlayer.findFirst({ where: { id: params.playerId, tournamentId: tournament.id } });
      if (!player) return error('Player not found.', 404);
      await tx.soloPlayer.delete({ where: { id: player.id } });
      return player.inGameName;
    }),

    'POST /api/admin/solo/:id/draw': change('DRAW_BRACKET', async ({ tx, tournament }) => {
      if (!isOpen(tournament)) return error('The bracket is already drawn.', 409);
      const players = (await tx.soloPlayer.findMany({ where: { tournamentId: tournament.id }, select: { id: true } })).map(p => p.id);
      if (players.length < 2) return error('At least two players have to enter first.', 409);
      for (let i = players.length - 1; i > 0; i--) {
        const j = crypto.randomInt(i + 1);
        [players[i], players[j]] = [players[j], players[i]];
      }
      await tx.soloMatch.createMany({ data: buildBracket(players).map(m => ({ ...m, tournamentId: tournament.id })) });
      await tx.soloTournament.update({ where: { id: tournament.id }, data: { status: 'ongoing' } });
      return `${players.length} players, ${roundsFor(players.length)} rounds`;
    }),

    'POST /api/admin/solo/:id/reopen': change('REOPEN_ENTRIES', async ({ tx, tournament }) => {
      if (isOpen(tournament)) return error('Entries are already open.', 409);
      await tx.soloMatch.deleteMany({ where: { tournamentId: tournament.id } });
      await tx.soloTournament.update({ where: { id: tournament.id }, data: { status: 'registration' } });
    }),

    // Either `scores`, one [a, b] for each map, or `walkoverTo`, the player who goes through without playing.
    'PUT /api/admin/solo/:id/matches/:matchId': change('RESULT', async ({ tx, tournament, params, body }) => {
      const found = await findMatch(tx, tournament.id, params.matchId);
      if (!('match' in found)) return found;
      const { match, isFinal } = found;
      let data: Prisma.SoloMatchUpdateInput & { winnerId: string };
      if (body.walkoverTo) {
        if (![match.playerAId, match.playerBId].includes(body.walkoverTo)) return error('Choose one of the two players.', 400);
        data = { status: 'walkover', winnerId: body.walkoverTo, scoreA: 0, scoreB: 0, results: [] };
      } else {
        const { _max } = await tx.soloMatch.aggregate({ where: { tournamentId: tournament.id }, _max: { round: true } });
        const result = readResult(mapsForRound(tournament.maps as SoloMaps, match.round, _max.round!), body.scores);
        if (typeof result === 'string') return error(result, 400);
        data = { ...result, status: 'completed', winnerId: (result.scoreA > result.scoreB ? match.playerAId : match.playerBId)! };
      }
      await tx.soloMatch.update({ where: { id: match.id }, data });
      if (isFinal) await tx.soloTournament.update({ where: { id: tournament.id }, data: { status: 'completed' } });
      else await setNext(tx, match, data.winnerId);
      return `Round ${match.round}, match ${match.slot + 1}: ${body.walkoverTo ? 'walkover' : `${data.scoreA}-${data.scoreB}`}`;
    }),

    'DELETE /api/admin/solo/:id/matches/:matchId/result': change('CLEAR_RESULT', async ({ tx, tournament, params }) => {
      const found = await findMatch(tx, tournament.id, params.matchId);
      if (!('match' in found)) return found;
      const { match, isFinal } = found;
      await tx.soloMatch.update({ where: { id: match.id }, data: { status: 'scheduled', winnerId: null, scoreA: 0, scoreB: 0, results: [] } });
      if (isFinal) await tx.soloTournament.update({ where: { id: tournament.id }, data: { status: 'ongoing' } });
      else await setNext(tx, match, null);
      return `Round ${match.round}, match ${match.slot + 1}`;
    }),
  };
}
