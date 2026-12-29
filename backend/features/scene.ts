// Everything the stats pages are worked out from: finished matches with their maps and player lines.
import type { PublicMatch } from './match-stats';
import { impactPerMap, performances } from './player-rules';

export type SceneMap = { number: number; mode: string; map: string; scoreA: number; scoreB: number; winner: 'A' | 'B' | null };
export type SceneLine = {
  playerId: string; teamId: string; mode: string; maps: number; kills: number; deaths: number; assists: number;
  // Which map of the match this is, or 0 when several maps were added up into one line.
  mapNumber: number; map: string;
  score: number | null; damage: number | null; objective: number | null; mvp: boolean;
  performance: number | null;
};
export type SceneMatch = PublicMatch & { teamAId: string; teamBId: string; winnerId: string; at: string; ranked: boolean; host: string; maps: SceneMap[]; lines: SceneLine[] };
export type SceneTeam = { id: string; name: string; logoUrl: string; region: string };
export type ScenePlayer = { id: string; name: string; teamId: string | null; teamName: string; country: string; region: string };
export type Title = { tournamentId: string; tournamentName: string; teamId: string; at: string };
export type Scene = { matches: SceneMatch[]; teams: Map<string, SceneTeam>; players: Map<string, ScenePlayer>; titles: Title[] };

type Saved = Omit<SceneLine, 'performance'>;
type Rows = {
  matches: PublicMatch[]; teams: any[]; tournaments: any[]; players: any[];
  maps: { matchId: string; number: number; mode: string; map: string; scoreA: number; scoreB: number }[];
  lines: (Omit<SceneLine, 'map' | 'performance'> & { matchId: string })[];
  champions: { tournamentId: string; teamId: string; createdAt: Date | string }[];
};

export function groupBy<T>(rows: T[], key: (row: T) => string) {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const group = groups.get(key(row));
    if (group) group.push(row);
    else groups.set(key(row), [row]);
  }
  return groups;
}

// A match without a map list still says how many maps each side won in each mode.
function mapsFromResult(match: PublicMatch): SceneMap[] {
  const won = (mode: string, winner: 'A' | 'B', count: number) => Array.from({ length: count }, () => ({ number: 0, mode, map: '', scoreA: 0, scoreB: 0, winner }));
  const byMode = match.mapResults.flatMap(r => [...won(r.mode, 'A', r.teamAWins), ...won(r.mode, 'B', r.teamBWins)]);
  return byMode.length ? byMode : [...won('', 'A', match.scoreA), ...won('', 'B', match.scoreB)];
}

// Everyone on one map is measured against that map. Lines that add up several maps are measured by mode.
function withPerformance(lines: Saved[]): SceneLine[] {
  return [...groupBy(lines, l => `${l.mapNumber} ${l.mode}`).values()].flatMap(list => {
    const scores = performances(list);
    return list.map((l, i) => ({ ...l, performance: scores[i] }));
  });
}

export function buildScene({ matches, teams, tournaments, players, maps, lines, champions }: Rows): Scene {
  const teamById = new Map<string, SceneTeam>(teams.map(t => [t.id, { id: t.id, name: t.name, logoUrl: t.logoUrl || '', region: t.region || '' }]));
  const playerById = new Map<string, ScenePlayer>(players.map(p => {
    const team = teamById.get(p.teamId);
    return [p.id, { id: p.id, name: p.inGameName, teamId: team?.id ?? null, teamName: team?.name ?? '', country: p.country || '', region: team?.region ?? '' }];
  }));
  const tournamentById = new Map(tournaments.map(t => [t.id, t]));
  const mapsOf = groupBy(maps, m => m.matchId);
  const linesOf = groupBy(lines, l => l.matchId);
  return {
    teams: teamById,
    players: playerById,
    titles: champions
      .filter(c => tournamentById.has(c.tournamentId) && teamById.has(c.teamId))
      .map(c => ({ tournamentId: c.tournamentId, tournamentName: tournamentById.get(c.tournamentId).name, teamId: c.teamId, at: new Date(tournamentById.get(c.tournamentId).date || c.createdAt).toISOString() })),
    matches: matches
      // Forfeits are not played, so they say nothing about how good a side is.
      .filter(m => m.status === 'completed' && m.winnerId && m.date && teamById.has(m.teamAId!) && teamById.has(m.teamBId!))
      .map(m => {
        const saved = (mapsOf.get(m.id) ?? []).sort((a, b) => a.number - b.number)
          .map(({ number, mode, map, scoreA, scoreB }) => ({ number, mode, map, scoreA, scoreB, winner: scoreA === scoreB ? null : scoreA > scoreB ? 'A' as const : 'B' as const }));
        return {
          ...m, teamAId: m.teamAId!, teamBId: m.teamBId!, winnerId: m.winnerId!, at: m.completedAt ?? m.date!,
          ranked: tournamentById.get(m.tournamentId)?.ranked !== false,
          host: tournamentById.get(m.tournamentId)?.organiserName || '',
          maps: saved.length ? saved : mapsFromResult(m),
          lines: withPerformance((linesOf.get(m.id) ?? []).filter(l => playerById.has(l.playerId)).map(({ matchId: _, ...l }) => ({ ...l, map: saved.find(s => s.number === l.mapNumber)?.map ?? '' }))),
        };
      })
      .sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id)),
  };
}

// The same scene with only the matches and titles from part of it.
export const narrowed = (scene: Scene, match: (m: SceneMatch) => boolean, title: (t: Title) => boolean): Scene =>
  ({ ...scene, matches: scene.matches.filter(match), titles: scene.titles.filter(title) });

export const inYear = (scene: Scene, year: number) => narrowed(scene, m => m.at.startsWith(`${year}-`), t => t.at.startsWith(`${year}-`));

export type Ranked<T> = T & { rank: number; value: number };

// The best few, with equal values sharing a place.
export function topOf<T>(rows: T[], value: (row: T) => number, size = 5): Ranked<T>[] {
  const sorted = rows.map(row => ({ ...row, rank: 0, value: value(row) })).filter(r => r.value > 0).sort((a, b) => b.value - a.value);
  return sorted.slice(0, size).map(row => ({ ...row, rank: sorted.findIndex(r => r.value === row.value) + 1 }));
}

export type PoolRow = { mode: string; maps: { map: string; played: number; share: number }[]; played: number; share: number };

// How often each mode and map was played. A map's share is of its own mode.
export function mapPool(matches: SceneMatch[]): PoolRow[] {
  const maps = matches.flatMap(m => m.maps).filter(m => m.mode);
  const percent = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0);
  return [...groupBy(maps, m => m.mode)].map(([mode, rows]) => {
    const named = rows.filter(r => r.map);
    return {
      mode, played: rows.length, share: percent(rows.length, maps.length),
      maps: [...groupBy(named, r => r.map)].map(([map, list]) => ({ map, played: list.length, share: percent(list.length, named.length) })).sort((a, b) => b.played - a.played || a.map.localeCompare(b.map)),
    };
  }).sort((a, b) => b.played - a.played || a.mode.localeCompare(b.mode));
}

const round = (n: number, places = 2) => Number(n.toFixed(places));

export type Tally = { matches: number; maps: number; kills: number; deaths: number; assists: number; mvps: number; kd: number; killsPerMap: number; impact: number; damagePerMap: number | null; performance: number | null };

export function tally(lines: SceneLine[], matches: number): Tally {
  const sum = (key: 'maps' | 'kills' | 'deaths' | 'assists') => lines.reduce((total, l) => total + l[key], 0);
  const [maps, kills, deaths, assists] = [sum('maps'), sum('kills'), sum('deaths'), sum('assists')];
  const judged = lines.filter(l => l.performance !== null);
  const withDamage = lines.filter(l => l.damage !== null);
  return {
    matches, maps, kills, deaths, assists, mvps: lines.filter(l => l.mvp).length,
    kd: round(kills / Math.max(deaths, 1)), killsPerMap: round(kills / Math.max(maps, 1), 1), impact: impactPerMap({ maps, kills, deaths, assists }),
    performance: judged.length ? round(judged.reduce((total, l) => total + l.performance! * l.maps, 0) / judged.reduce((total, l) => total + l.maps, 0)) : null,
    damagePerMap: withDamage.length ? Math.round(withDamage.reduce((total, l) => total + l.damage!, 0) / withDamage.reduce((total, l) => total + l.maps, 0)) : null,
  };
}

export type PlayerTally = Tally & { playerId: string; name: string; teamId: string | null; teamName: string };

export function playerTallies(scene: Scene, matches = scene.matches): PlayerTally[] {
  const rows = matches.flatMap(m => m.lines.map(line => ({ line, matchId: m.id })));
  return [...groupBy(rows, r => r.line.playerId)].map(([playerId, own]) => {
    const { name, teamId, teamName } = scene.players.get(playerId)!;
    return { playerId, name, teamId, teamName, ...tally(own.map(r => r.line), new Set(own.map(r => r.matchId)).size) };
  });
}
