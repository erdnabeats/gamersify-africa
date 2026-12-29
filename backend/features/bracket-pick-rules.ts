// Rules for calling a whole bracket, shared by the server and the bracket page.

export type BracketMatch = {
  id: string; matchKey: string | null; matchNumber: string; bracket: string; round: number; roundName: string; slot: number; bestOf: number; status: string;
  teamAId: string | null; teamBId: string | null; winnerId: string | null; scheduledAt: string | null;
  winnerTargetKey: string | null; winnerTargetSlot: number | null; loserTargetKey: string | null; loserTargetSlot: number | null;
};
// The team picked to win each match, by the match's place in the bracket.
export type Picks = Record<string, string>;
// `null` means nobody will be there (a bye), `undefined` means it depends on a pick not made yet.
type Side = string | null | undefined;

const FINAL = ['completed', 'forfeit', 'no-show', 'disqualified'];
const ORDER = ['winners', 'losers', 'grand'];
// The second grand final is only played if the first does not settle it, so one pick covers both.
const RESET = 'GF-2';

export function resolve(matches: BracketMatch[], picks: Picks) {
  const byKey = new Map(matches.filter(m => m.matchKey && m.matchKey !== RESET).map(m => [m.matchKey!, m]));
  const feeders = new Map<string, { from: string; loser: boolean }>();
  for (const [from, m] of byKey) {
    if (m.winnerTargetKey) feeders.set(`${m.winnerTargetKey}/${m.winnerTargetSlot}`, { from, loser: false });
    if (m.loserTargetKey) feeders.set(`${m.loserTargetKey}/${m.loserTargetSlot}`, { from, loser: true });
  }
  const known = new Map<string, { sides: [Side, Side]; winner: Side; loser: Side }>();
  const settle = (key: string) => {
    const done = known.get(key);
    if (done) return done;
    const side = (slot: 0 | 1): Side => {
      const feeder = feeders.get(`${key}/${slot}`);
      if (!feeder) return byKey.get(key)![slot ? 'teamBId' : 'teamAId'] ?? null;
      const before = settle(feeder.from);
      return feeder.loser ? before.loser : before.winner;
    };
    const sides: [Side, Side] = [side(0), side(1)];
    const [a, b] = sides;
    const pick = picks[key];
    const result = a === undefined || b === undefined ? { sides, winner: undefined, loser: undefined }
      : a === null || b === null ? { sides, winner: a ?? b, loser: null }
        : pick === a ? { sides, winner: a, loser: b } : pick === b ? { sides, winner: b, loser: a } : { sides, winner: undefined, loser: undefined };
    known.set(key, result);
    return result;
  };
  for (const key of byKey.keys()) settle(key);
  return known;
}

// The matches that need a pick, in the order they are played. Walkovers in the first rounds are left out.
export function toPick(matches: BracketMatch[]) {
  // Whether a side is empty does not depend on who wins, so any full set of picks shows it.
  const anyone: Picks = {};
  for (;;) {
    const open = [...resolve(matches, anyone)].filter(([key, r]) => !anyone[key] && r.sides[0] && r.sides[1]);
    if (!open.length) break;
    for (const [key, r] of open) anyone[key] = r.sides[0]!;
  }
  return matches
    .filter(m => m.matchKey && anyone[m.matchKey])
    .sort((a, b) => ORDER.indexOf(a.bracket) - ORDER.indexOf(b.bracket) || a.round - b.round || a.slot - b.slot);
}

// Picks that no longer fit the bracket are dropped, such as a team that was picked to lose earlier.
export function tidy(matches: BracketMatch[], picks: Picks): Picks {
  const known = resolve(matches, picks);
  return Object.fromEntries(Object.entries(picks).filter(([key, team]) => known.get(key)?.sides.includes(team) && known.get(key)?.winner === team));
}

// Two rounds or more, with every place in it linked to the next.
export const canPick = (matches: BracketMatch[]) => toPick(matches).length >= 3 && matches.some(m => m.winnerTargetKey);

const waiting = (m: BracketMatch) => ['scheduled', 'check-in', 'locked', 'bye', 'cancelled'].includes(m.status);
export const closesAt = (matches: BracketMatch[]) => matches.map(m => m.scheduledAt).filter(x => x !== null).sort()[0] ?? null;
export function bracketOpen(tournamentStatus: string, matches: BracketMatch[], now = Date.now()) {
  const close = closesAt(matches);
  return tournamentStatus === 'ongoing' && matches.every(waiting) && (!close || Date.parse(close) > now);
}

// The right winner is worth 1 in round one and double in each round after. Every losers bracket match is worth 1.
export function pointsForMatch(match: BracketMatch, matches: BracketMatch[]) {
  if (match.bracket === 'losers') return 1;
  if (match.bracket === 'grand') return 2 ** Math.max(...matches.filter(m => m.bracket === 'winners').map(m => m.round));
  return 2 ** (match.round - 1);
}

// Who really won, or null while it is not decided.
export function winnerOf(match: BracketMatch, matches: BracketMatch[]) {
  const won = (m?: BracketMatch) => (m && FINAL.includes(m.status) ? m.winnerId : null);
  const reset = match.matchKey === 'GF-1' ? matches.find(m => m.matchKey === RESET) : undefined;
  if (!reset) return won(match);
  // The team from the losers bracket has to win twice.
  return won(reset) ?? (won(match) === match.teamAId ? won(match) : null);
}

export type BracketScore = { points: number; right: number; decided: number; champion: string };

// Reads the bracket once, then scores any number of picks against it.
export function bracketScorer(matches: BracketMatch[]) {
  const all = toPick(matches);
  const final = all[all.length - 1]?.matchKey ?? '';
  const results = all.map(m => ({ key: m.matchKey!, winner: winnerOf(m, matches), points: pointsForMatch(m, matches) })).filter(r => r.winner);
  return (picks: Picks): BracketScore => {
    const right = results.filter(r => picks[r.key] === r.winner);
    return { points: right.reduce((sum, r) => sum + r.points, 0), right: right.length, decided: results.length, champion: picks[final] ?? '' };
  };
}

export type BracketRow = BracketScore & { rank: number; fanId: string; name: string };
export function rankBrackets(rows: Omit<BracketRow, 'rank'>[]): BracketRow[] {
  const sorted = [...rows].sort((a, b) => b.points - a.points || b.right - a.right || a.name.localeCompare(b.name));
  return sorted.map(row => ({ ...row, rank: sorted.findIndex(r => r.points === row.points && r.right === row.right) + 1 }));
}
