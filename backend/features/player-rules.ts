// Rules for player stats and fantasy squads, shared by the server and the pages.

export const MODES = ['Hardpoint', 'Search and Destroy', 'Control'];
// The highest score one team can have on one map.
export const MAP_SCORE_LIMITS: Record<string, number> = { Hardpoint: 250, 'Search and Destroy': 20, Control: 3 };

export type StatLine = { maps: number; kills: number; deaths: number; assists: number };
export type PlayerTotals = StatLine & { playerId: string; name: string; teamId: string | null; teamName: string; matches: number; kd: number; killsPerMap: number; impact: number; mvps: number; performance: number | null };

const round = (n: number) => Math.round(n * 100) / 100;

// One number for how much a player did on each map: kills, plus half of assists, minus half of deaths.
export const impactPerMap = (s: StatLine) => Math.round(((s.kills + s.assists / 2 - s.deaths / 2) / Math.max(s.maps, 1)) * 10) / 10;

export type PerformanceLine = StatLine & { damage?: number | null; score?: number | null };
const PERFORMANCE_WEIGHTS = { kills: 0.35, survival: 0.25, damage: 0.15, score: 0.15, assists: 0.1 };

// How well each player did next to everyone else on the same map, where 1.00 is an average player.
// A number that was not recorded for everyone is left out, and the others count for more.
export function performances(lines: PerformanceLine[]): (number | null)[] {
  // Too few names say nothing about what was normal on that map.
  if (lines.length < 4) return lines.map(() => null);
  const each = (value: (l: PerformanceLine) => number | null | undefined) => {
    const values = lines.map(l => { const v = value(l); return v === null || v === undefined ? null : v / Math.max(l.maps, 1); });
    if (values.includes(null)) return null;
    const average = (values as number[]).reduce((a, b) => a + b, 0) / values.length;
    return average > 0 ? (values as number[]).map(v => v / average) : null;
  };
  const deaths = each(l => l.deaths);
  const parts = { kills: each(l => l.kills), survival: deaths && deaths.map(d => 2 - d), damage: each(l => l.damage), score: each(l => l.score), assists: each(l => l.assists) };
  const used = (Object.keys(parts) as (keyof typeof parts)[]).filter(k => parts[k]);
  const whole = used.reduce((sum, k) => sum + PERFORMANCE_WEIGHTS[k], 0);
  return lines.map((_, i) => (whole ? round(Math.max(0, used.reduce((sum, k) => sum + PERFORMANCE_WEIGHTS[k] * parts[k]![i], 0) / whole)) : null));
}

type StatRow = StatLine & { mvp?: boolean; performance?: number | null; playerId: string; matchId: string; name: string; teamId: string | null; teamName: string };

export function playerTotals(rows: StatRow[]): PlayerTotals[] {
  const players = new Map<string, StatRow & { matchIds: Set<string>; mvps: number }>();
  const judged = new Map<string, { total: number; maps: number }>();
  for (const row of rows) {
    if (row.performance != null) {
      const j = judged.get(row.playerId) ?? { total: 0, maps: 0 };
      judged.set(row.playerId, { total: j.total + row.performance * row.maps, maps: j.maps + row.maps });
    }
    const sum = players.get(row.playerId);
    if (!sum) { players.set(row.playerId, { ...row, matchIds: new Set([row.matchId]), mvps: Number(Boolean(row.mvp)) }); continue; }
    sum.matchIds.add(row.matchId);
    sum.mvps += Number(Boolean(row.mvp));
    for (const key of ['maps', 'kills', 'deaths', 'assists'] as const) sum[key] += row[key];
  }
  return [...players.values()]
    .map(({ playerId, name, teamId, teamName, maps, kills, deaths, assists, matchIds, mvps }) => ({
      playerId, name, teamId, teamName, maps, kills, deaths, assists, mvps,
      matches: matchIds.size,
      kd: round(kills / Math.max(deaths, 1)),
      killsPerMap: round(kills / Math.max(maps, 1)),
      impact: impactPerMap({ maps, kills, deaths, assists }),
      performance: judged.has(playerId) ? round(judged.get(playerId)!.total / judged.get(playerId)!.maps) : null,
    }))
    .sort((a, b) => b.kills - a.kills || a.deaths - b.deaths || a.name.localeCompare(b.name));
}

export const SQUAD_SIZE = 5;
export const MAX_PER_TEAM = 3;
export const FANTASY_POINTS = { kill: 2, assist: 1, death: -1 };

export const fantasyPoints = (s: StatLine) => s.kills * FANTASY_POINTS.kill + s.assists * FANTASY_POINTS.assist + s.deaths * FANTASY_POINTS.death;

// Explains what is wrong with a squad, or returns '' when it can be saved.
export function squadProblem(playerIds: string[], teamOf: Map<string, string>) {
  if (new Set(playerIds).size !== SQUAD_SIZE || playerIds.length !== SQUAD_SIZE) return `Pick ${SQUAD_SIZE} different players.`;
  if (playerIds.some(id => !teamOf.has(id))) return 'One of these players is not in this tournament.';
  const perTeam = new Map<string, number>();
  for (const id of playerIds) perTeam.set(teamOf.get(id)!, (perTeam.get(teamOf.get(id)!) ?? 0) + 1);
  return Math.max(...perTeam.values()) > MAX_PER_TEAM ? `Pick at most ${MAX_PER_TEAM} players from one team.` : '';
}

export type SquadStanding = { rank: number; fanId: string; name: string; points: number };

export function rankSquads(squads: { fanId: string; name: string; playerIds: string[] }[], pointsOf: Map<string, number>): SquadStanding[] {
  const rows = squads
    .map(s => ({ rank: 0, fanId: s.fanId, name: s.name, points: s.playerIds.reduce((sum, id) => sum + (pointsOf.get(id) ?? 0), 0) }))
    .sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));
  return rows.map(row => ({ ...row, rank: rows.findIndex(r => r.points === row.points) + 1 }));
}
