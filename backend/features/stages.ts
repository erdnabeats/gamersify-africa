// Tournaments with a first stage that sends some teams on to a knockout.
// The first stage is groups, one league, or Swiss rounds. Shared by the server and the pages.
import { LEAGUE_MAX, leagueSchedule, leagueTable, PLAYED, type LeagueMatch, type LeagueRow } from './league';

export const GROUPS = 'Groups then Knockout', LEAGUE_KNOCKOUT = 'League then Knockout', SWISS = 'Swiss then Knockout';
export const STAGED = [GROUPS, LEAGUE_KNOCKOUT, SWISS];
export const MAX_GROUPS = 16, MAX_GROUP_SIZE = 16, MAX_SWISS_ROUNDS = 10;

export type Setup = {
  // How many groups there are, 1 for a league or Swiss.
  groups: number;
  // How many teams go through: from each group, or from the one table.
  advance: number;
  // How many rounds a Swiss has, 0 for the others.
  rounds: number;
  knockout: 'single' | 'double';
};
// `draw` is who is in each group, best placed first. It is set when play starts.
export type Stages = Setup & { draw?: string[][] };
export type StageMatch = LeagueMatch & { id?: string; round: number; slot: number; matchKey?: string | null };
type StageRow = { tournamentId: string; bracket: string; round: number; roundName: string; slot: number; matchKey: string; matchNumber: string; teamAId: string; teamBId?: string; winnerId?: string; status: string; bestOf: number };

export const isFirstStage = (m: { bracket?: string | null }) => m.bracket === 'group' || m.bracket === 'swiss';
export const knockoutOf = <T extends { bracket?: string | null }>(matches: T[]) => matches.filter(m => !isFirstStage(m));
export const groupName = (i: number) => `Group ${String.fromCharCode(65 + i)}`;
export const goingThrough = (s: Setup) => s.groups * s.advance;
// Someone has to go out, a group needs two teams, and a Swiss needs a new opponent every round.
export const teamsNeeded = (s: Setup) => Math.max(goingThrough(s) + 1, s.groups * 2, s.rounds + 1);
export const usualSwissRounds = (teams: number) => Math.max(1, Math.ceil(Math.log2(teams)));

// Reads what a host chose. Gives back what is wrong with it, or the setup to save.
export function readSetup(format: string, raw: any, places: number): string | Setup {
  const groups = format === GROUPS ? Number(raw?.groups) : 1;
  const rounds = format === SWISS ? Number(raw?.rounds) : 0;
  const setup: Setup = { groups, advance: Number(raw?.advance), rounds, knockout: raw?.knockout === 'double' ? 'double' : 'single' };
  const whole = (n: number, min: number, max: number) => Number.isInteger(n) && n >= min && n <= max;
  if (format === LEAGUE_KNOCKOUT && places > LEAGUE_MAX) return `A league can have up to ${LEAGUE_MAX} teams, because everyone plays everyone.`;
  if (format === GROUPS) {
    const most = Math.min(MAX_GROUPS, places / 2);
    if (!whole(groups, 2, most)) return `Choose between 2 and ${most} groups for ${places} teams.`;
    if (Math.ceil(places / groups) > MAX_GROUP_SIZE) return `A group can have up to ${MAX_GROUP_SIZE} teams, so ${places} teams need at least ${Math.ceil(places / MAX_GROUP_SIZE)} groups.`;
    if (!whole(setup.advance, 1, places)) return 'Choose how many teams go through from each group.';
  } else if (!whole(setup.advance, 2, places)) return 'At least 2 teams have to go through to the knockout.';
  if (format === SWISS && !whole(rounds, 1, Math.min(MAX_SWISS_ROUNDS, places - 1))) return `Choose between 1 and ${Math.min(MAX_SWISS_ROUNDS, places - 1)} Swiss rounds for ${places} teams.`;
  if (goingThrough(setup) >= places) return `${goingThrough(setup)} teams would go through, but there are only ${places} places. Send fewer teams through.`;
  return setup;
}

// Spreads the teams over the groups like a snake, so the best placed ones are apart.
export function drawGroups(teamIds: string[], groups: number) {
  const draw: string[][] = Array.from({ length: groups }, () => []);
  teamIds.forEach((id, i) => {
    const row = Math.floor(i / groups), at = i % groups;
    draw[row % 2 ? groups - 1 - at : at].push(id);
  });
  return draw;
}

export function firstRound(tournamentId: string, s: Stages): StageRow[] {
  if (s.rounds) return swissRound(tournamentId, s, [], 1);
  const slots = new Map<number, number>();
  const all = s.draw!.flatMap((ids, g) => leagueSchedule(tournamentId, ids).map(m => ({ ...m, g })));
  return all.sort((a, b) => a.round - b.round || a.g - b.g || a.slot - b.slot).map(({ g, ...m }) => {
    const slot = slots.get(m.round) ?? 0;
    slots.set(m.round, slot + 1);
    const one = s.groups === 1;
    return { ...m, bracket: 'group', slot, matchKey: `G${g}-${m.round}-${m.slot}`, matchNumber: `${one ? 'R' : String.fromCharCode(65 + g)}${m.matchNumber}`, roundName: `${one ? 'League' : groupName(g)}, Round ${m.round}` };
  });
}

// One table for each group. A dead level tie is settled by the draw, never by the team's name.
export function stageTables(s: Stages, matches: LeagueMatch[]): { name: string; rows: LeagueRow[] }[] {
  const first = matches.filter(isFirstStage);
  return (s.draw ?? []).map((ids, g) => ({
    name: s.rounds ? 'Swiss' : s.groups === 1 ? 'League' : groupName(g),
    rows: leagueTable(ids.map((id, order) => ({ id, name: id, order })), first.filter(m => ids.includes((m.teamAId ?? m.teamBId)!)), Boolean(s.rounds)),
  }));
}

// Pairs teams with others on about the same record who they have not met yet.
function swissRound(tournamentId: string, s: Stages, before: StageMatch[], round: number): StageRow[] {
  const order = stageTables(s, before)[0].rows.map(r => r.teamId);
  const met = new Set(before.flatMap(m => [`${m.teamAId} ${m.teamBId}`, `${m.teamBId} ${m.teamAId}`]));
  const byes = (id: string) => before.filter(m => m.status === 'bye' && m.winnerId === id).length;
  let resting = '';
  if (order.length % 2) {
    const fewest = Math.min(...order.map(byes));
    resting = [...order].reverse().find(id => byes(id) === fewest)!;
  }
  const playing = order.filter(id => id !== resting);
  const half = playing.length / 2;
  let tries = 0;
  const pair = (left: string[]): [string, string][] | null => {
    if (!left.length) return [];
    const [a, ...others] = left;
    // In round one the top half meets the bottom half.
    const wanted = round === 1 ? [...others.slice(half - 1), ...others.slice(0, half - 1)] : others;
    for (const b of wanted) {
      if (met.has(`${a} ${b}`)) continue;
      if (++tries > 20000) return null;
      const rest = pair(others.filter(id => id !== b));
      if (rest) return [[a, b], ...rest];
    }
    return null;
  };
  const pairs = round === 1 ? playing.slice(0, half).map((a, i) => [a, playing[half + i]] as [string, string])
    // Few teams and many rounds can leave no new opponents. Then neighbours in the table meet again.
    : pair(playing) ?? playing.slice(0, half).map((_, i) => [playing[i * 2], playing[i * 2 + 1]] as [string, string]);
  const row = (slot: number) => ({ tournamentId, bracket: 'swiss', round, roundName: `Swiss, Round ${round}`, slot, matchKey: `S-${round}-${slot}`, matchNumber: `S${round}-${slot + 1}`, bestOf: 3 });
  return [
    ...pairs.map(([a, b], slot) => ({ ...row(slot), teamAId: (round + slot) % 2 ? a : b, teamBId: (round + slot) % 2 ? b : a, status: 'scheduled' })),
    ...(resting ? [{ ...row(half), teamAId: resting, winnerId: resting, status: 'bye' }] : []),
  ];
}

// Where each seed goes in a bracket: 1 against the last, with 1 and 2 only meeting in the final.
export function seedOrder(size: number) {
  let order = [1];
  while (order.length < size) order = order.flatMap(seed => [seed, order.length * 2 + 1 - seed]);
  return order;
}

// Puts teams, best first, into the places of a bracket. The best ones get the free passes.
export function bracketPlaces(seeds: string[]) {
  return seedOrder(2 ** Math.ceil(Math.log2(seeds.length))).map(seed => seeds[seed - 1] ?? '');
}

// The first line-up of the knockout, place by place.
export function knockoutPlaces(s: Stages, matches: LeagueMatch[]) {
  const tables = stageTables(s, matches);
  if (tables.length === 1) return bracketPlaces(tables[0].rows.slice(0, s.advance).map(r => r.teamId));

  // Group winners are seeded first, then the second places, and so on. Groups can differ in size, so compare per match.
  const each = (n: number, r: LeagueRow) => n / Math.max(1, r.played);
  const groupOf = new Map(s.draw!.flatMap((ids, g) => ids.map(id => [id, g] as [string, number])));
  const seeds = Array.from({ length: s.advance }, (_, place) => tables.map(t => t.rows[place]).filter(Boolean).sort((a, b) =>
    each(b.wins, b) - each(a.wins, a) || each(b.mapsWon - b.mapsLost, b) - each(a.mapsWon - a.mapsLost, a) || each(b.mapsWon, b) - each(a.mapsWon, a)
  ).map(r => r.teamId)).flat();

  // Teams from one group should meet again as late as possible. Swap teams that finished in the same place until that holds.
  const size = 2 ** Math.ceil(Math.log2(seeds.length));
  const at = seedOrder(size).reduce<number[]>((all, seed, i) => { all[seed - 1] = i; return all; }, []);
  const free = (i: number) => size - 1 - i >= seeds.length;
  const cost = () => {
    let sum = 0;
    for (let i = 0; i < seeds.length; i++) for (let j = 0; j < i; j++) {
      if (groupOf.get(seeds[i]) === groupOf.get(seeds[j])) sum += 16 ** -(32 - Math.clz32(at[i] ^ at[j]));
    }
    return sum;
  };
  let best = cost();
  for (let better = true; better;) {
    better = false;
    for (let i = 0; i < seeds.length; i++) for (let j = i + 1; j < seeds.length; j++) {
      if (Math.floor(i / s.groups) !== Math.floor(j / s.groups) || free(i) !== free(j)) continue;
      [seeds[i], seeds[j]] = [seeds[j], seeds[i]];
      const now = cost();
      if (now < best - 1e-12) { best = now; better = true; } else [seeds[i], seeds[j]] = [seeds[j], seeds[i]];
    }
  }
  return bracketPlaces(seeds);
}

const settled = (m: StageMatch) => ['bye', 'cancelled'].includes(m.status) || (Boolean(m.winnerId) && PLAYED.includes(m.status));
const pairKey = (m: { teamAId?: string | null; teamBId?: string | null }) => [m.teamAId ?? '', m.teamBId ?? ''].sort().join();
const samePairs = (a: StageMatch[], b: StageRow[]) => a.map(pairKey).sort().join('|') === b.map(pairKey).sort().join('|');

// What has to change now that a first stage result came in or was corrected: matches to take away,
// and either the next Swiss round or the knockout line-up to add. Null when nothing does.
// A round or a knockout that has begun is never touched.
export function nextStep(tournamentId: string, s: Stages, all: StageMatch[], begun: (m: StageMatch) => boolean): { remove: StageMatch[]; rows?: StageRow[]; places?: string[] } | null {
  const matches = all.filter(m => !m.deletedAt);
  const first = matches.filter(isFirstStage), knockout = knockoutOf(matches);
  const takeBack = (later: StageMatch[]) => (later.length && !later.some(begun) ? { remove: later } : null);
  const kept: StageMatch[] = [];
  for (let round = 1; round <= s.rounds; round++) {
    const now = first.filter(m => m.round === round);
    const later = [...first.filter(m => m.round > round), ...knockout];
    if (now.length && (round === 1 || now.some(begun))) {
      if (!now.every(settled)) return takeBack(later);
      kept.push(...now);
      continue;
    }
    if (later.some(begun)) return null;
    const rows = swissRound(tournamentId, s, kept, round);
    return samePairs(now, rows) ? null : { remove: [...now, ...later], rows };
  }
  if (!first.length || !first.every(settled)) return takeBack(knockout);
  if (knockout.some(begun)) return null;
  const places = knockoutPlaces(s, first);
  const drawn = knockout.filter(m => m.bracket === 'winners' && m.round === 1).sort((a, b) => a.slot - b.slot).flatMap(m => [m.teamAId ?? '', m.teamBId ?? '']);
  return drawn.join() === places.join() ? null : { remove: knockout, places };
}
