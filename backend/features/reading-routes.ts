import { canRead, readPictures, ReadError, type Picture } from '../lib/gemini';
import { error, json, type RouteContext } from '../lib/http';
import { prisma } from '../lib/prisma-db';
import { canRun, ORGANISER_ROLE } from '../lib/staff';
import { storage } from '../lib/storage';
import type { RateLimit } from './fan-auth';
import { mapScreenshots } from './match-room-routes';
import { MAX_MAP_SCREENSHOTS, modesFor } from './match-room-rules';
import { managerOnly, roomPickBan } from './pick-ban-routes';
import { stateOf } from './pick-ban-rules';
import { checkLines, knownNames, readingKey, readMap, type ReadLine, type RosterPlayer } from './reading-rules';
import { seenSchema } from './reading-schema';

type Options = { staffOnly: (...roles: string[]) => any[]; rateLimit: RateLimit };

const PROMPT = `These pictures are the end screen of one Call of Duty: Mobile multiplayer map. If there are several, they show the same map: join them into one list, with each player once.
Two teams of five are side by side, each with its own table. The team on the left is blue and the one on the right is red.
- isResult: whether a table of players with their kills, deaths and assists can be seen.
- mode and map: printed under the final score, such as "HARDPOINT COMBINE" or "SEARCH & DESTROY SLUMS". Use an empty map name if it cannot be seen.
- leftScore and rightScore: the large final score, blue first.
- name: exactly as printed, with any clan tag and anything in brackets. The number beside the star under a name is a rank, not a stat.
- score, and K/D/A as kills, deaths and assists.
- time: the TIME column as printed, such as "01:47". Null if there is no such column.
- damage: only if a column says damage. The IMPACT column is not damage. Null if there is none.
- mvp: "gold" for the yellow MVP badge, "silver" for the white or blue one, otherwise "none".
Copy each number exactly. Use null for one you cannot read; never guess.`;

// Gives back a sentence when it does not work.
async function look(pictures: Picture[]) {
  try {
    return await readPictures(PROMPT, pictures, seenSchema);
  } catch (err) {
    const busy = err instanceof ReadError && err.busy;
    return busy ? 'The screenshot reader is busy or has reached its free limit. Try again later, or send the result without player numbers.' : 'The player numbers could not be read. Try again, or send the result without them.';
  }
}

const TYPES: Record<string, string> = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
const OFF = 'Reading player numbers from screenshots is not switched on yet.';
const NOT_YOURS = 'Match not found or not assigned to your team.';

const find = (id: string) => prisma.match.findFirst({ where: { id, deletedAt: null, tournament: { deletedAt: null, status: { not: 'draft' } } }, include: { tournament: true, readings: true } });

async function rosterOf(teamIds: string[]): Promise<RosterPlayer[]> {
  const players = await prisma.player.findMany({ where: { teamId: { in: teamIds }, deletedAt: null }, orderBy: { createdAt: 'asc' } });
  return players.map(p => ({ id: p.id, name: p.inGameName, teamId: p.teamId! }));
}

// Player numbers count once the result is final. Maps an admin has already filled in are left alone.
export async function publishReadings(matchId: string) {
  const [readings, sent, maps, stats] = await Promise.all([
    prisma.mapReading.findMany({ where: { matchId } }), mapScreenshots(matchId),
    prisma.matchMap.findMany({ where: { matchId } }), prisma.playerMatchStat.findMany({ where: { matchId } }),
  ]);
  for (const reading of readings) {
    const game = sent.find(g => g.game === reading.game);
    const counts = game && readingKey(game.paths) === reading.key && maps.some(m => m.number === reading.game && m.mode === game.mode);
    if (!counts) {
      // The result was changed, so what this map gave the players goes too.
      if (reading.published && !maps.some(m => m.number === reading.game)) {
        await prisma.$transaction([
          prisma.playerMatchStat.deleteMany({ where: { matchId, mapNumber: reading.game } }),
          prisma.mapReading.update({ where: { id: reading.id }, data: { published: false } }),
        ]);
      }
      continue;
    }
    if (reading.published || stats.some(s => s.mapNumber === reading.game || (s.mode === game.mode && !s.mapNumber))) continue;
    const lines = (reading.lines as unknown as ReadLine[]).filter(l => l.playerId);
    const existing = new Set((await prisma.player.findMany({ where: { id: { in: lines.map(l => l.playerId) } }, select: { id: true } })).map(p => p.id));
    await prisma.$transaction([
      prisma.playerMatchStat.createMany({ data: lines.filter(l => existing.has(l.playerId)).map(({ name, ...l }) => ({ ...l, matchId, mode: game.mode, mapNumber: reading.game, maps: 1 })), skipDuplicates: true }),
      prisma.mapReading.update({ where: { id: reading.id }, data: { published: true } }),
    ]);
  }
}

export function readingRoutes({ staffOnly, rateLimit }: Options): Record<string, any[]> {
  const mine = async (user: any, id: string) => {
    const match = await find(id);
    return match && match.teamAId && match.teamBId && [match.teamAId, match.teamBId].includes(user.teamId) ? { ...match, teamAId: match.teamAId, teamBId: match.teamBId } : null;
  };
  const gameOf = (value: string, bestOf: number) => { const game = Number(value); return Number.isInteger(game) && game >= 1 && game <= bestOf ? game : 0; };
  const pathsOf = (value: unknown, matchId: string, teamId: string) => {
    const paths = [...new Set((Array.isArray(value) ? value : []).map(String))];
    return paths.length && paths.length <= MAX_MAP_SCREENSHOTS && paths.every(p => p.startsWith(`matches/${matchId}/${teamId}/`) && !p.includes('..')) ? paths : null;
  };
  const view = async (match: NonNullable<Awaited<ReturnType<typeof find>>>) => {
    const teams = [match.teamAId, match.teamBId].filter(id => id !== null);
    const sent = await mapScreenshots(match.id);
    // A reading of pictures that were never sent is only the sender's draft.
    const shown = match.readings.filter(r => sent.some(g => g.game === r.game && readingKey(g.paths) === r.key));
    return { on: canRead(), roster: await rosterOf(teams), readings: shown.map(r => ({ game: r.game, key: r.key, lines: r.lines })) };
  };

  return {
    'GET /api/manager/matches/:id/readings': [...managerOnly, async ({ user, params }: RouteContext) => {
      const match = await mine(user, params.id);
      return match ? json(await view(match)) : error(NOT_YOURS, 404);
    }],

    'GET /api/admin/matches/:id/readings': [...staffOnly('Tournament Admin', 'Match Admin', ORGANISER_ROLE), async ({ user, params }: RouteContext) => {
      const match = await find(params.id);
      return match && canRun(user, match.tournament) ? json(await view(match)) : error('Match not found.', 404);
    }],

    // Lets staff see what the reader makes of a picture, without a match. Nothing is kept.
    'POST /api/admin/read-screenshot': [...staffOnly('Tournament Admin', 'Match Admin'), async ({ user, body }: RouteContext) => {
      const mimeType = String(body?.contentType ?? '');
      const content = String(body?.base64 ?? '');
      if (!Object.values(TYPES).includes(mimeType) || !content) return error('A screenshot must be JPG, PNG or WebP.', 400);
      if (content.length * 0.75 > 3 * 1024 * 1024) return error('A screenshot must be 3 MB or smaller.', 400);
      if (!canRead()) return error(OFF, 503);
      if (!rateLimit(`reading:${user!.userId}`, 30, 3600 * 1000)) return error('Too many screenshots. Try again in an hour.', 429);
      const seen = await look([{ mimeType, data: Buffer.from(content, 'base64') }]);
      return typeof seen === 'string' ? error(seen, 503) : json(seen);
    }],

    // Reads the pictures of one map. Nothing is saved until the manager has looked at it.
    'POST /api/manager/matches/:id/readings/:game': [...managerOnly, async ({ user, params, body }: RouteContext) => {
      const match = await mine(user, params.id);
      if (!match) return error(NOT_YOURS, 404);
      const game = gameOf(params.game, match.bestOf);
      const paths = pathsOf(body?.screenshots, match.id, user!.teamId!);
      if (!game || !paths) return error('Attach the screenshots again.', 400);
      if (!canRead()) return error(OFF, 503);
      if (!rateLimit(`reading:${user!.userId}`, 30, 3600 * 1000)) return error('Too many screenshots. Try again in an hour.', 429);
      const pictures = await Promise.all(paths.map(async path => ({ mimeType: TYPES[path.split('.').pop()!] ?? 'image/jpeg', data: await storage.bytes(path) })));
      if (!pictures.every((p): p is { mimeType: string; data: Buffer } => p.data !== null)) return error('Attach the screenshots again.', 400);
      const seen = await look(pictures);
      if (typeof seen === 'string') return error(seen, 503);
      const teams = [match.teamAId, match.teamBId];
      const [roster, pickBan, past] = await Promise.all([
        rosterOf(teams), roomPickBan(match.id),
        prisma.mapReading.findMany({ where: { match: { OR: [{ teamAId: { in: teams } }, { teamBId: { in: teams } }] } }, orderBy: { updatedAt: 'desc' }, take: 60, select: { lines: true } }),
      ]);
      const map = pickBan?.done ? stateOf(pickBan).games.find(g => g.game === game)?.map ?? '' : '';
      const read = readMap(seen, roster, { mode: modesFor(match.bestOf)[game - 1], map, teamA: match.teamAId, teamB: match.teamBId, sender: user!.teamId! }, knownNames(past.reverse().flatMap(r => r.lines as unknown as ReadLine[])));
      return typeof read === 'string' ? error(read, 422) : json(read);
    }],

    // Keeps the numbers the manager has checked. They count once the result is final.
    'PUT /api/manager/matches/:id/readings/:game': [...managerOnly, async ({ user, params, body }: RouteContext) => {
      if (!rateLimit(`reading-save:${user!.userId}`, 60, 60 * 1000)) return error('Score updates are temporarily rate limited.', 429);
      const match = await mine(user, params.id);
      if (!match) return error(NOT_YOURS, 404);
      const teamId = user!.teamId!;
      const game = gameOf(params.game, match.bestOf);
      const paths = pathsOf(body?.screenshots, match.id, teamId);
      if (!game || !paths) return error('Attach the screenshots again.', 400);
      const sent = await mapScreenshots(match.id);
      if (sent.length && sent[0].teamId !== teamId) return error('The other team already sent a score. Confirm it, or raise a dispute.', 409);
      if (!['scheduled', 'check-in', 'ready', 'live', 'pending-result'].includes(match.status)) return error('This result is already final.', 409);
      const teams = [match.teamAId, match.teamBId];
      const lines = checkLines(body?.lines, await rosterOf(teams), teams);
      if (typeof lines === 'string') return error(`Map ${game}: ${lines}`, 400);
      const data = { teamId, key: readingKey(paths), lines };
      // A match that was opened again: the numbers it gave out before are replaced.
      if (match.readings.some(r => r.game === game && r.published)) await prisma.playerMatchStat.deleteMany({ where: { matchId: match.id, mapNumber: game } });
      await prisma.mapReading.upsert({ where: { matchId_game: { matchId: match.id, game } }, create: { ...data, matchId: match.id, game }, update: { ...data, published: false } });
      return json({ ok: true });
    }],
  };
}
