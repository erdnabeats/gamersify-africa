// How a 1v1 knockout works, kept apart from the database so it can be tested.

export const MAX_PLAYERS = 512;
export const MAX_MAPS = 9;

export type SoloMap = { map: string; mode: string };
// The maps each match plays, in order. The semi-finals and the final use `every` unless they have their own.
export type SoloMaps = { every: SoloMap[]; semi: SoloMap[] | null; final: SoloMap[] | null };
export type MapResult = SoloMap & { scoreA: number; scoreB: number };
export type NewMatch = { round: number; slot: number; playerAId: string | null; playerBId: string | null; winnerId: string | null; status: 'scheduled' | 'bye' };

const STAGES: Record<keyof SoloMaps, string> = { every: 'every round', semi: 'the semi-finals', final: 'the final' };
const text = (value: unknown) => String(value ?? '').trim().slice(0, 40);

// Returns the maps ready to save, or a message saying what is wrong with them.
export function readMaps(input: any): SoloMaps | string {
  const maps: SoloMaps = { every: [], semi: null, final: null };
  for (const stage of ['every', 'semi', 'final'] as const) {
    const list = input?.[stage];
    if (stage !== 'every' && list == null) continue;
    if (!Array.isArray(list) || !list.length) return `Add at least one map for ${STAGES[stage]}.`;
    if (list.length > MAX_MAPS) return `A match can have at most ${MAX_MAPS} maps.`;
    if (list.length % 2 === 0) return `Use an odd number of maps for ${STAGES[stage]}, so a match cannot end level.`;
    const clean = list.map(item => ({ map: text(item?.map), mode: text(item?.mode) }));
    if (clean.some(item => !item.map)) return `Name every map for ${STAGES[stage]}.`;
    maps[stage] = clean;
  }
  return maps;
}

export function mapsForRound(maps: SoloMaps, round: number, rounds: number): SoloMap[] {
  if (round === rounds && maps.final) return maps.final;
  if (round === rounds - 1 && maps.semi) return maps.semi;
  return maps.every;
}

export function roundName(round: number, rounds: number) {
  const left = rounds - round;
  return left === 0 ? 'Final' : left === 1 ? 'Semi-final' : left === 2 ? 'Quarter-final' : `Round of ${2 ** (left + 1)}`;
}

export const roundsFor = (players: number) => Math.ceil(Math.log2(players));

// Places 1 to `size` in bracket order: 1 meets the last place, and 1 and 2 can only meet in the final.
function placeOrder(size: number) {
  let order = [1];
  while (order.length < size) order = order.flatMap(place => [place, order.length * 2 + 1 - place]);
  return order;
}

// `players` are already in drawn order. Any number works: the first ones drawn skip
// round one when there are not enough players to fill it.
export function buildBracket(players: string[]): NewMatch[] {
  const rounds = roundsFor(players.length);
  const matches: NewMatch[] = [];
  for (let round = 1; round <= rounds; round++) {
    for (let slot = 0; slot < 2 ** (rounds - round); slot++) matches.push({ round, slot, playerAId: null, playerBId: null, winnerId: null, status: 'scheduled' });
  }
  placeOrder(2 ** rounds).forEach((place, i) => {
    matches[i >> 1][i % 2 ? 'playerBId' : 'playerAId'] = players[place - 1] ?? null;
  });
  const first = matches.filter(m => m.round === 1);
  for (const match of first) {
    if (match.playerAId && match.playerBId) continue;
    match.winnerId = match.playerAId ?? match.playerBId;
    match.status = 'bye';
    const next = matches.find(m => m.round === 2 && m.slot === match.slot >> 1)!;
    next[match.slot % 2 ? 'playerBId' : 'playerAId'] = match.winnerId;
  }
  return matches;
}

// `scores` holds one [a, b] for each map played, in order. The match ends once a player has most of the maps.
export function readResult(maps: SoloMap[], scores: unknown): { results: MapResult[]; scoreA: number; scoreB: number } | string {
  if (!Array.isArray(scores) || !scores.length) return 'Enter the score of each map.';
  const needed = Math.floor(maps.length / 2) + 1;
  const results: MapResult[] = [];
  let scoreA = 0, scoreB = 0;
  for (const [i, pair] of scores.entries()) {
    if (scoreA === needed || scoreB === needed) return `The match was already won after map ${i}. Leave the maps after it empty.`;
    const [a, b] = Array.isArray(pair) ? pair : [];
    if (![a, b].every(n => Number.isInteger(n) && n >= 0 && n <= 999)) return `Enter both scores for map ${i + 1}.`;
    if (a === b) return `Map ${i + 1} is level. One player has to win it.`;
    results.push({ ...maps[i], scoreA: a, scoreB: b });
    if (a > b) scoreA++; else scoreB++;
  }
  if (scoreA < needed && scoreB < needed) return `A player needs ${needed} ${needed === 1 ? 'map' : 'maps'} to win this match.`;
  return { results, scoreA, scoreB };
}
