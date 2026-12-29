// Rules for the match room, shared by the server and the pages.
import { MODE_ORDER, type Mode, type PickBan, type Pools } from './pick-ban-rules';
import { MAP_SCORE_LIMITS } from './player-rules';

export type GameScore = { game: number; mode: Mode; map: string; scoreA: number; scoreB: number };
export type GamesRead = { games: GameScore[]; scoreA: number; scoreB: number };

// A map as a manager sent it, with the storage paths of its result screenshots.
export type SentGame = GameScore & { screenshots: string[] };

export const MAX_SCREENSHOTS = 5;
export const MAX_MAP_SCREENSHOTS = 3;
export const MAX_MESSAGE = 500;
export const MAX_REASON = 2000;

export const DISPUTE_KINDS: [string, string][] = [
  ['score', 'Wrong score'],
  ['banned-item', 'Banned item used'],
  ['player', 'Player not allowed to play'],
  ['cheating', 'Cheating'],
  ['other', 'Something else'],
];

export const modesFor = (bestOf: number): Mode[] => MODE_ORDER[bestOf] ?? Array.from({ length: bestOf }, (_, i) => MODE_ORDER[5][i % 3]);
export const winsNeeded = (bestOf: number) => Math.floor(bestOf / 2) + 1;

// How many maps are played, going by the scores so far: the match stops once a team has won enough.
export function gamesToPlay(bestOf: number, games: { scoreA: number | null; scoreB: number | null }[]) {
  const need = winsNeeded(bestOf);
  let a = 0, b = 0;
  for (let i = 0; i < bestOf; i++) {
    const { scoreA = null, scoreB = null } = games[i] ?? {};
    // Until this map has a winner, only the maps that must be played are asked for.
    if (scoreA === null || scoreB === null || scoreA === scoreB) return Math.min(bestOf, i + need - Math.max(a, b));
    if (scoreA > scoreB) a++; else b++;
    if (a === need || b === need) return i + 1;
  }
  return bestOf;
}

// Reads the map scores a manager sent. Gives back a sentence when they cannot be right.
export function readGames(value: unknown, bestOf: number): GamesRead | string {
  const modes = modesFor(bestOf);
  const need = winsNeeded(bestOf);
  const games: GameScore[] = [];
  let a = 0, b = 0;
  for (const [i, row] of (Array.isArray(value) ? value : []).entries()) {
    if (a === need || b === need || i >= bestOf) return `The match was already won after map ${i}. Leave out the maps after it.`;
    const mode = modes[i];
    const [scoreA, scoreB] = [row?.scoreA, row?.scoreB].map(n => (n === null || n === undefined || String(n).trim() === '' ? NaN : Number(n)));
    if (![scoreA, scoreB].every(n => Number.isInteger(n) && n >= 0)) return `Enter both scores for map ${i + 1}.`;
    if (Math.max(scoreA, scoreB) > MAP_SCORE_LIMITS[mode]) return `Map ${i + 1} is ${mode}, so a score cannot be over ${MAP_SCORE_LIMITS[mode]}.`;
    if (scoreA === scoreB) return `Map ${i + 1} needs a winner, so its scores cannot be level.`;
    if (scoreA > scoreB) a++; else b++;
    games.push({ game: i + 1, mode, map: String(row?.map ?? '').trim().slice(0, 40), scoreA, scoreB });
  }
  if (a !== need && b !== need) return `A team needs ${need} ${need === 1 ? 'map' : 'maps'} to win this match. Enter every map that was played.`;
  return { games, scoreA: a, scoreB: b };
}

// The totals the team pages use: maps won by each team in each mode.
export function modeTotals(games: GameScore[]) {
  return [...new Set(games.map(g => g.mode))].map(mode => {
    const own = games.filter(g => g.mode === mode);
    return { mode, teamAWins: own.filter(g => g.scoreA > g.scoreB).length, teamBWins: own.filter(g => g.scoreB > g.scoreA).length };
  });
}

export type RoomTeam = { id: string; name: string; logoUrl: string } | null;
export type RoomDispute = { id: string; teamId: string; teamName: string; game: number; kind: string; reason: string; status: string; resolution: string; createdAt: string; screenshots: string[] };

// What the match room page gets. `teamId` is the viewer's team, or null for an admin, who can only look.
export type Room = {
  teamId: string | null;
  match: { id: string; tournamentId: string; tournamentName: string; roundName: string; bestOf: number; status: string; scheduledAt: string | null; scoreA: number; scoreB: number; teamA: RoomTeam; teamB: RoomTeam };
  final: boolean;
  pickBan: (PickBan & { tournamentName: string; roundName: string }) | null;
  pickBanOn: boolean;
  canStartPickBan: boolean;
  pools: Pools;
  ongoing: boolean;
  canReport: boolean;
  // The maps that count, once the result is final.
  games: { game: number; mode: string; map: string; scoreA: number; scoreB: number }[];
  // `paths` lets the team that sent it keep its screenshots when it changes the score.
  // `games` has links to the screenshots, `paths` has their names in storage, map by map.
  submission: { teamId: string; games: SentGame[]; paths: string[][]; version: string } | null;
  disputes: RoomDispute[];
  messages: { id: string; teamId: string; body: string; createdAt: string }[];
};
