// Rules for match predictions, shared by the server and the prediction page.

export const POINTS = { winner: 1, exact: 3 };

export type Score = { scoreA: number; scoreB: number };

// Every way a series can end, from a clean win for team A to a clean win for team B.
export function possibleScores(bestOf: number): Score[] {
  const needed = Math.floor(bestOf / 2) + 1;
  const loser = Array.from({ length: needed }, (_, i) => i).filter(n => needed + n <= bestOf);
  return [...loser.map(n => ({ scoreA: needed, scoreB: n })), ...[...loser].reverse().map(n => ({ scoreA: n, scoreB: needed }))];
}

type Predictable = { status: string; teamAId: string | null; teamBId: string | null; scheduledAt: string | null };

export function isOpen(match: Predictable, now = Date.now()) {
  return match.status === 'scheduled' && Boolean(match.teamAId && match.teamBId) && (!match.scheduledAt || Date.parse(match.scheduledAt) > now);
}

type Result = { status: string; teamAId: string | null; winnerId: string | null } & Score;

// null means the match does not count: not finished yet, or decided without being played.
export function pointsFor(pick: Score, match: Result): number | null {
  if (match.status !== 'completed' || !match.winnerId) return null;
  if (pick.scoreA === match.scoreA && pick.scoreB === match.scoreB) return POINTS.exact;
  return pick.scoreA > pick.scoreB === (match.winnerId === match.teamAId) ? POINTS.winner : 0;
}

export type Standing = { rank: number; fanId: string; name: string; points: number; exact: number; played: number };

export function leaderboard(picks: (Score & { fanId: string; name: string; match: Result })[]): Standing[] {
  const rows = new Map<string, Standing>();
  for (const pick of picks) {
    const points = pointsFor(pick, pick.match);
    if (points === null) continue;
    const row = rows.get(pick.fanId) ?? { rank: 0, fanId: pick.fanId, name: pick.name, points: 0, exact: 0, played: 0 };
    rows.set(pick.fanId, { ...row, points: row.points + points, exact: row.exact + Number(points === POINTS.exact), played: row.played + 1 });
  }
  const sorted = [...rows.values()].sort((a, b) => b.points - a.points || b.exact - a.exact || a.name.localeCompare(b.name));
  return sorted.map(row => ({ ...row, rank: sorted.findIndex(r => r.points === row.points && r.exact === row.exact) + 1 }));
}
