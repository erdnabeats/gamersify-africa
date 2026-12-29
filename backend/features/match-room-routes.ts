import crypto from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { emailBody, sendEmail, siteLink } from '../lib/email';
import { error, json, type AuthUser, type RouteContext } from '../lib/http';
import { prisma } from '../lib/prisma-db';
import { canRun, ORGANISER_ROLE } from '../lib/staff';
import { storage } from '../lib/storage';
import type { RateLimit } from './fan-auth';
import { DISPUTE_KINDS, MAX_MAP_SCREENSHOTS, MAX_MESSAGE, MAX_REASON, MAX_SCREENSHOTS, modeTotals, readGames, type Room, type SentGame } from './match-room-rules';
import { MANAGER, managerOnly, pickBanProblem, roomPickBan } from './pick-ban-routes';
import { DEFAULT_POOLS, stateOf, type Pools } from './pick-ban-rules';

// The private page of one match, for its two team managers: maps, chat, scores and disputes.
export type SaveResult = (user: any, matchId: string, body: any) => Promise<any>;
type Options = {
  staffOnly: (...roles: string[]) => any[];
  audit: (user: any, action: string, entity: string, entityId: string, reason?: string) => Promise<void>;
  rateLimit: RateLimit;
  saveResult: SaveResult;
};

const FINAL = ['completed', 'forfeit', 'no-show', 'disqualified'];
const PLAYABLE = ['scheduled', 'check-in', 'ready', 'live', 'pending-result'];
const NOT_PLAYED = ['bye', 'locked', 'cancelled'];
const OPEN = ['open', 'escalated'];
const PICTURES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const NOT_YOURS = 'Match not found or not assigned to your team.';

const include = { tournament: true, teamA: true, teamB: true, submission: true } as const;
type Row = Prisma.MatchGetPayload<{ include: typeof include }>;

const find = (id: string) => prisma.match.findFirst({ where: { id, deletedAt: null, tournament: { deletedAt: null, status: { not: 'draft' } } }, include });
// Both teams must still be the two in the match, or what they wrote belongs to an earlier pairing.
const between = (m: Row) => (x: { teamId: string; rivalId: string }) => x.teamId !== x.rivalId && [m.teamAId, m.teamBId].includes(x.teamId) && [m.teamAId, m.teamBId].includes(x.rivalId);
const submissionOf = (m: Row) => (m.submission && between(m)(m.submission) ? m.submission : null);
const rivalOf = (m: Row, teamId: string) => (m.teamAId === teamId ? m.teamB : m.teamA);
const nameIn = (m: Row, teamId: string) => (m.teamAId === teamId ? m.teamA : m.teamBId === teamId ? m.teamB : null)?.name ?? '';

export const screenshotLinks = async (paths: string[]) => (await storage.url(paths ?? [])).map(({ url }) => url);

// The result screenshots a manager sent with each map, for anything that reads them.
export async function mapScreenshots(matchId: string) {
  const match = await find(matchId);
  const sent = match && submissionOf(match);
  return ((sent?.games ?? []) as unknown as SentGame[]).map(({ game, mode, map, screenshots }) => ({ game, mode, map, teamId: sent!.teamId, paths: screenshots }));
}

// Once a result is final, its map scores go public. Maps an admin already entered are kept.
export async function publishGames(matchId: string, scoreA: number, scoreB: number) {
  const match = await find(matchId);
  const sent = match && submissionOf(match);
  if (!sent) return;
  const games = sent.games as unknown as SentGame[];
  const wins = (a: boolean) => games.filter(g => (g.scoreA > g.scoreB) === a).length;
  // The admin decided on another score, so the maps the manager sent are not what counted.
  if (wins(true) !== scoreA || wins(false) !== scoreB) {
    await prisma.matchMap.deleteMany({ where: { matchId, OR: games.map(({ game, mode, scoreA, scoreB }) => ({ number: game, mode, scoreA, scoreB })) } });
    return;
  }
  await prisma.matchMap.createMany({ data: games.map(({ game, mode, map, scoreA, scoreB }) => ({ matchId, number: game, mode, map, scoreA, scoreB })), skipDuplicates: true });
}

// When the last dispute is settled, the score that was sent waits for confirmation again.
export async function afterDispute(matchId: string) {
  const match = await find(matchId);
  if (match?.status !== 'disputed' || !submissionOf(match)) return;
  if (await prisma.dispute.count({ where: { matchId, deletedAt: null, status: { in: OPEN } } })) return;
  await prisma.match.updateMany({ where: { id: matchId, status: 'disputed' }, data: { status: 'pending-result' } });
}

async function emailManagers(teamId: string, email: { subject: string; title: string; paragraphs: string[]; action: string }, match: Row) {
  const managers = await prisma.adminUser.findMany({ where: { role: MANAGER, active: true, deletedAt: null, teamId } });
  await Promise.all(managers.map(m => sendEmail({
    to: m.email,
    subject: email.subject,
    ...emailBody({ title: email.title, paragraphs: email.paragraphs, action: { label: email.action, url: siteLink(`/matches/${match.id}/room`) }, footer: `You get this because you manage ${nameIn(match, teamId)} on Gamersify Africa.` }),
  }).catch(e => console.error('[EMAIL] Match room:', e))));
}

async function roomView(match: Row, teamId: string | null): Promise<Room> {
  const team = async (t: Row['teamA']) => t && { id: t.id, name: t.name, logoUrl: t.logoPath ? (await storage.url([t.logoPath]))[0]?.url ?? '' : t.logoUrl ?? '' };
  const sent = submissionOf(match);
  const final = FINAL.includes(match.status);
  const [teamA, teamB, pickBan, maps, disputes, messages, sentGames] = await Promise.all([
    team(match.teamA), team(match.teamB), roomPickBan(match.id),
    final ? prisma.matchMap.findMany({ where: { matchId: match.id }, orderBy: { number: 'asc' } }) : [],
    prisma.dispute.findMany({ where: { matchId: match.id, deletedAt: null, teamId: { in: [match.teamAId, match.teamBId].filter(id => id !== null) } }, orderBy: { createdAt: 'desc' } }),
    prisma.matchMessage.findMany({ where: { matchId: match.id }, orderBy: { createdAt: 'desc' }, take: 200 }),
    Promise.all(((sent?.games ?? []) as unknown as SentGame[]).map(async g => ({ ...g, screenshots: await screenshotLinks(g.screenshots) }))),
  ]);
  return {
    teamId,
    match: {
      id: match.id, tournamentId: match.tournamentId, tournamentName: match.tournament.name, roundName: match.roundName, bestOf: match.bestOf,
      status: match.status, scheduledAt: match.scheduledAt?.toISOString() ?? null, scoreA: match.scoreA, scoreB: match.scoreB, teamA, teamB,
    },
    final,
    pickBan,
    pickBanOn: Boolean(match.tournament.mapPools),
    canStartPickBan: !pickBan && !pickBanProblem(match),
    pools: (match.tournament.mapPools as unknown as Pools | null) ?? DEFAULT_POOLS,
    ongoing: match.tournament.status === 'ongoing',
    canReport: match.tournament.status === 'ongoing' && PLAYABLE.includes(match.status) && Boolean(match.teamAId && match.teamBId),
    games: final ? maps.map(({ number, mode, map, scoreA, scoreB }) => ({ game: number, mode, map, scoreA, scoreB })) : [],
    submission: sent && { teamId: sent.teamId, games: sentGames, paths: sent.teamId === teamId ? (sent.games as unknown as SentGame[]).map(g => g.screenshots) : [], version: sent.updatedAt.toISOString() },
    disputes: await Promise.all(disputes.map(async d => ({
      id: d.id, teamId: d.teamId, teamName: nameIn(match, d.teamId), game: d.game, kind: d.kind, reason: d.reason, status: d.status, resolution: d.resolution ?? '',
      createdAt: d.createdAt.toISOString(), screenshots: await screenshotLinks(d.screenshots),
    }))),
    messages: messages.filter(between(match)).reverse().map(m => ({ id: m.id, teamId: m.teamId, body: m.body, createdAt: m.createdAt.toISOString() })),
  };
}

export function matchRoomRoutes({ staffOnly, audit, rateLimit, saveResult }: Options): Record<string, any[]> {
  // Finds the match for a manager of one of its two teams.
  async function mine(user: AuthUser | null, id: string) {
    const match = await find(id);
    return match && [match.teamAId, match.teamBId].includes(user!.teamId!) ? match : null;
  }
  // Only pictures this team uploaded for this match.
  const readScreenshots = (value: unknown, matchId: string, teamId: string, most = MAX_SCREENSHOTS) => {
    const paths = [...new Set((Array.isArray(value) ? value : []).map(String))];
    if (paths.length > most) return `Attach up to ${most} screenshots.`;
    return paths.every(p => p.startsWith(`matches/${matchId}/${teamId}/`) && !p.includes('..')) ? paths : 'Attach the screenshots again.';
  };

  return {
    'GET /api/manager/matches/:id/room': [...managerOnly, async ({ user, params }: RouteContext) => {
      const match = await mine(user, params.id);
      return match ? json(await roomView(match, user!.teamId!)) : error(NOT_YOURS, 404);
    }],

    // Staff can look, to settle disputes.
    'GET /api/admin/matches/:id/room': [...staffOnly('Tournament Admin', 'Match Admin', ORGANISER_ROLE), async ({ user, params }: RouteContext) => {
      const match = await find(params.id);
      return match && canRun(user, match.tournament) ? json(await roomView(match, null)) : error('Match not found.', 404);
    }],

    'POST /api/manager/matches/:id/messages': [...managerOnly, async ({ user, params, body }: RouteContext) => {
      if (!rateLimit(`match-chat:${user!.userId}`, 20, 60 * 1000)) return error('You are sending messages very quickly. Wait a minute.', 429);
      const match = await mine(user, params.id);
      if (!match) return error(NOT_YOURS, 404);
      const rival = rivalOf(match, user!.teamId!);
      if (!rival) return error('This match is still waiting for a team.', 409);
      const text = String(body?.body ?? '').trim();
      if (!text) return error('Write a message first.', 400);
      if (text.length > MAX_MESSAGE) return error(`A message can have up to ${MAX_MESSAGE} letters.`, 400);
      await prisma.matchMessage.create({ data: { matchId: match.id, teamId: user!.teamId!, rivalId: rival.id, senderId: user!.userId!, body: text } });
      return json({ ok: true }, 201);
    }],

    'POST /api/manager/matches/:id/screenshots': [...managerOnly, async ({ user, params, body }: RouteContext) => {
      if (!rateLimit(`match-screenshot:${user!.userId}`, 40, 3600 * 1000)) return error('Too many screenshots. Try again in an hour.', 429);
      const match = await mine(user, params.id);
      if (!match) return error(NOT_YOURS, 404);
      const contentType = String(body?.contentType ?? '');
      if (!Object.hasOwn(PICTURES, contentType)) return error('A screenshot must be JPG, PNG or WebP.', 400);
      const content = String(body?.base64 ?? '').replace(/^data:[^;]+;base64,/, '');
      if (!content) return error('Choose a screenshot first.', 400);
      if (content.length * 0.75 > 3 * 1024 * 1024) return error('A screenshot must be 3 MB or smaller.', 400);
      // The name cannot be guessed, because only the two teams and staff are given the address.
      const path = `matches/${match.id}/${user!.teamId}/${crypto.randomUUID()}.${PICTURES[contentType]}`;
      const [ok] = await storage.write([{ path, content, contentType, encoding: 'base64' }]);
      return ok ? json({ path, url: (await screenshotLinks([path]))[0] }, 201) : error('The screenshot could not be saved. Try again.', 500);
    }],

    // One manager sends the score of each map. It becomes final when the other one confirms it.
    'PUT /api/manager/matches/:id/result': [...managerOnly, async ({ user, params, body }: RouteContext) => {
      if (!rateLimit(`match-result:${user!.userId}`, 30, 60 * 1000)) return error('Score updates are temporarily rate limited.', 429);
      const teamId = user!.teamId!;
      const match = await mine(user, params.id);
      if (!match) return error(NOT_YOURS, 404);
      const rival = rivalOf(match, teamId);
      if (!rival) return error('This match is still waiting for a team.', 409);
      if (match.tournament.status !== 'ongoing') return error('Scores can only be sent while the tournament is being played.', 409);
      if (match.status === 'disputed') return error('An admin is looking at a dispute about this match.', 409);
      if (!PLAYABLE.includes(match.status)) return error('This result is already final.', 409);
      const old = submissionOf(match);
      if (old && old.teamId !== teamId) return error('The other team already sent a score. Confirm it, or raise a dispute.', 409);
      const read = readGames(body?.games, match.bestOf);
      if (typeof read === 'string') return error(read, 400);
      // Every map comes with a picture of its end screen, which the player stats are read from.
      const screenshots: string[][] = [];
      for (const { game } of read.games) {
        const paths = readScreenshots(body.games[game - 1].screenshots, match.id, teamId, MAX_MAP_SCREENSHOTS);
        if (typeof paths === 'string') return error(paths, 400);
        if (!paths.length) return error(`Add a screenshot of the result of map ${game}.`, 400);
        screenshots.push(paths);
      }
      if (new Set(screenshots.flat()).size < screenshots.flat().length) return error('Each map needs its own screenshot.', 400);
      // The maps the teams picked are the maps they played.
      const pickBan = await roomPickBan(match.id);
      const picked = pickBan?.done ? stateOf(pickBan).games : [];
      const pools = (match.tournament.mapPools as unknown as Pools | null) ?? DEFAULT_POOLS;
      const games: SentGame[] = read.games.map((g, i) => ({ ...g, screenshots: screenshots[i], map: picked.find(p => p.game === g.game)?.map ?? (pools[g.mode].includes(g.map) ? g.map : '') }));

      const data = { teamId, rivalId: rival.id, games, sentBy: user!.email ?? '' };
      if (match.submission && !old) await prisma.matchSubmission.deleteMany({ where: { id: match.submission.id } });
      const saved = old
        ? await prisma.matchSubmission.updateMany({ where: { id: old.id, teamId, updatedAt: old.updatedAt }, data }).then(r => r.count > 0)
        : await prisma.matchSubmission.create({ data: { ...data, matchId: match.id } }).then(() => true, e => { if (e?.code === 'P2002') return false; throw e; });
      if (!saved) return error('A score was sent a moment ago. Look at it before you send another.', 409);
      // Not if it became final or disputed in the meantime.
      await prisma.match.updateMany({ where: { id: match.id, status: { in: PLAYABLE } }, data: { scoreA: read.scoreA, scoreB: read.scoreB, status: 'pending-result', mapResults: modeTotals(games) } });
      const [us, them] = [nameIn(match, teamId), rival.name];
      await audit(user, 'MATCH_SCORE_SENT', 'match', match.id, `${match.teamA!.name} ${read.scoreA}, ${match.teamB!.name} ${read.scoreB}`);
      await emailManagers(rival.id, {
        subject: `Confirm the score: ${us} against ${them}`,
        title: 'Is this score right?',
        paragraphs: [`${us} sent the score of ${match.roundName} in ${match.tournament.name}: ${match.teamA!.name} ${read.scoreA}, ${match.teamB!.name} ${read.scoreB}.`, 'Confirm it to make it final. If something is wrong, raise a dispute and attach your screenshots.'],
        action: 'Open the match room',
      }, match);
      return json({ ok: true });
    }],

    'POST /api/manager/matches/:id/confirm': [...managerOnly, async ({ user, params, body }: RouteContext) => {
      const match = await mine(user, params.id);
      if (!match) return error(NOT_YOURS, 404);
      const sent = submissionOf(match);
      if (match.status === 'disputed') return error('An admin is looking at a dispute about this match.', 409);
      if (!sent || match.status !== 'pending-result') return error('There is no score to confirm.', 409);
      if (sent.teamId === user!.teamId) return error('The other team has to confirm the score you sent.', 403);
      if (body?.version !== sent.updatedAt.toISOString()) return error('The score has changed. Look at it again before you confirm.', 409);
      if (await prisma.dispute.count({ where: { matchId: match.id, deletedAt: null, status: { in: OPEN } } })) return error('An admin is looking at a dispute about this match.', 409);
      const games = sent.games as unknown as SentGame[];
      const read = readGames(games, match.bestOf);
      if (typeof read === 'string') return error(read, 409);
      return saveResult(user, match.id, { scoreA: read.scoreA, scoreB: read.scoreB, status: 'completed', mapResults: modeTotals(games), reason: 'Confirmed by both teams' });
    }],

    'POST /api/manager/matches/:id/disputes': [...managerOnly, async ({ user, params, body }: RouteContext) => {
      if (!rateLimit(`match-dispute:${user!.userId}`, 10, 3600 * 1000)) return error('Too many disputes. Try again in an hour.', 429);
      const teamId = user!.teamId!;
      const match = await mine(user, params.id);
      if (!match) return error(NOT_YOURS, 404);
      const rival = rivalOf(match, teamId);
      if (!rival || NOT_PLAYED.includes(match.status)) return error('This match cannot be disputed.', 409);
      const reason = String(body?.reason ?? '').trim().slice(0, MAX_REASON);
      if (!reason) return error('Say what happened.', 400);
      const kind = DISPUTE_KINDS.find(([id]) => id === body?.kind);
      if (!kind) return error('Choose what the problem is.', 400);
      const game = Number(body?.game ?? 0);
      if (!Number.isInteger(game) || game < 0 || game > match.bestOf) return error('Choose the map from the list.', 400);
      const screenshots = readScreenshots(body?.screenshots, match.id, teamId);
      if (typeof screenshots === 'string') return error(screenshots, 400);
      if (await prisma.dispute.count({ where: { matchId: match.id, teamId, deletedAt: null, status: { in: OPEN } } })) return error('Your team already has an open dispute about this match.', 409);
      await prisma.dispute.create({ data: { matchId: match.id, tournamentId: match.tournamentId, teamId, raisedBy: user!.email ?? '', reason, kind: kind[0], game, screenshots } });
      // A score that is waiting stops there until an admin decides. A final result stands unless they change it.
      await prisma.match.updateMany({ where: { id: match.id, status: 'pending-result' }, data: { status: 'disputed' } });
      await audit(user, 'DISPUTE_CREATE', 'match', match.id, reason);
      await emailManagers(rival.id, {
        subject: `Dispute raised: ${nameIn(match, teamId)} against ${rival.name}`,
        title: `${nameIn(match, teamId)} raised a dispute`,
        paragraphs: [`${kind[1]}, ${game ? `map ${game}` : 'the whole match'}, ${match.roundName} of ${match.tournament.name}.`, reason, 'An admin will decide. You can answer in the match chat, which admins can read.'],
        action: 'Open the match room',
      }, match);
      return json({ ok: true }, 201);
    }],
  };
}
