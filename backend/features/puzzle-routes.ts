import { error, json, type RouteContext } from '../lib/http';
import { prisma } from '../lib/prisma-db';
import { address, type RateLimit } from './fan-auth';
import { compareGuess, MAX_GUESSES, MIN_PLAYERS, playerOfTheDay, puzzleNumber, startOf, type PuzzlePlayer } from './puzzle-rules';
import { playsMatches } from './team-options';

// Players who joined a public roster before the day began, so the answer stays the same all day.
async function pool(number: number): Promise<PuzzlePlayer[]> {
  const rows = await prisma.player.findMany({
    where: { deletedAt: null, status: 'active', createdAt: { lt: startOf(number) }, team: { deletedAt: null, status: 'active' } },
    include: { team: { select: { name: true, region: true, tierName: true } } },
    orderBy: { inGameName: 'asc' },
  });
  return rows.filter(p => playsMatches(p.role)).map(p => ({ id: p.id, name: p.inGameName, team: p.team!.name, region: p.team!.region ?? '', country: p.country ?? '', role: p.role, weapons: p.weaponRoles, tier: p.team!.tierName ?? '' }));
}

export function puzzleRoutes(rateLimit: RateLimit): Record<string, any[]> {
  return {
    'GET /api/public/puzzle': [async () => {
      const number = puzzleNumber();
      const players = await pool(number);
      const ready = players.length >= MIN_PLAYERS;
      return json({ number, ready, nextAt: startOf(number + 1).toISOString(), players: ready ? players.map(({ id, name, team }) => ({ id, name, team })) : [] });
    }],

    // Takes every guess so far, so nothing about the visitor has to be stored.
    'POST /api/public/puzzle': [async ({ req, body }: RouteContext) => {
      if (!rateLimit(`puzzle:${address(req)}`, 60, 60 * 1000)) return error('You are guessing very quickly. Wait a minute.', 429);
      const number = puzzleNumber();
      if (body?.number !== number) return error('A new puzzle has started. Load the page again.', 409);
      const ids = [...new Set((Array.isArray(body?.guesses) ? body.guesses : []).slice(0, MAX_GUESSES).map(String))];
      const players = await pool(number);
      const answer = players.length >= MIN_PLAYERS ? playerOfTheDay(players, number) : undefined;
      if (!answer) return error('There is no puzzle today.', 404);
      const guesses = ids.map(id => players.find(p => p.id === id));
      if (!guesses.length || !guesses.every(p => p !== undefined)) return error('Choose a player from the list.', 400);
      const rows = guesses.map(p => compareGuess(p, answer));
      const won = rows.some(r => r.right);
      const over = won || rows.length >= MAX_GUESSES;
      return json({ rows, won, over, answer: over ? { id: answer.id, name: answer.name, team: answer.team } : null });
    }],
  };
}
