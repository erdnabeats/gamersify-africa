// The daily "guess the player" puzzle, shared by the server and the page.

export const MAX_GUESSES = 6;
export const MIN_PLAYERS = 8;

export type PuzzlePlayer = { id: string; name: string; team: string; region: string; country: string; role: string; weapons: string[]; tier: string };
export type Clue = 'yes' | 'partly' | 'no';
export const CLUES = ['team', 'region', 'country', 'tier', 'role', 'weapons'] as const;
export type ClueName = (typeof CLUES)[number];
export type GuessRow = { id: string; name: string; right: boolean; clues: Record<ClueName, { value: string; clue: Clue }> };

const DAY = 24 * 60 * 60 * 1000;
const FIRST_DAY = Date.UTC(2026, 11, 29) / DAY;

// Puzzle 1 is 29 December 2026. A new one starts at midnight UTC.
export const puzzleNumber = (now = Date.now()) => Math.floor(now / DAY) - FIRST_DAY + 1;
export const startOf = (number: number) => new Date((FIRST_DAY + number - 1) * DAY);

// Spreads ids evenly, so the order cannot be told from the list of players.
function mix(text: string) {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  return (h ^ (h >>> 13)) >>> 0;
}

// Goes through every player once before anyone comes up again.
export function playerOfTheDay<T extends { id: string }>(pool: T[], number: number): T | undefined {
  if (!pool.length || number < 1) return undefined;
  const lap = Math.floor((number - 1) / pool.length);
  const order = pool.map(p => ({ p, at: mix(`${lap}:${p.id}`) })).sort((a, b) => a.at - b.at || a.p.id.localeCompare(b.p.id));
  return order[(number - 1) % pool.length].p;
}

const same = (a: string, b: string): Clue => (a && a === b ? 'yes' : 'no');

export function compareGuess(guess: PuzzlePlayer, answer: PuzzlePlayer): GuessRow {
  const shared = guess.weapons.filter(w => answer.weapons.includes(w)).length;
  const weapons: Clue = shared && shared === guess.weapons.length && shared === answer.weapons.length ? 'yes' : shared ? 'partly' : 'no';
  const clue = (name: 'team' | 'region' | 'country' | 'tier' | 'role') => ({ value: guess[name], clue: same(guess[name], answer[name]) });
  return {
    id: guess.id, name: guess.name, right: guess.id === answer.id,
    clues: { team: clue('team'), region: clue('region'), country: clue('country'), tier: clue('tier'), role: clue('role'), weapons: { value: guess.weapons.join(', '), clue: weapons } },
  };
}
