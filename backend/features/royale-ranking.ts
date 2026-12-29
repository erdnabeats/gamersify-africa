// The battle royale rankings, kept apart from the multiplayer points. Nothing is
// stored: they are worked out from finished tournaments each time.
import { groupStandings, type Points, type RoyaleGroup, type RoyaleLobby } from './royale-rules';

// What each final place earns. The owners can change the points, not the places.
export const FINISHES = [
  { name: 'Winner', to: 1, points: 10 },
  { name: 'Runner-up', to: 2, points: 8 },
  { name: '3rd place', to: 3, points: 6 },
  { name: '4th or 5th place', to: 5, points: 4 },
  { name: '6th to 10th place', to: 10, points: 3 },
  { name: '11th to 25th place', to: 25, points: 2 },
  { name: 'Took part', to: Infinity, points: 1 },
];
export const DEFAULT_ROYALE_POINTS: Record<string, number> = Object.fromEntries(FINISHES.map(f => [f.name, f.points]));
export const royalePoints = (saved: unknown): Record<string, number> => ({ ...DEFAULT_ROYALE_POINTS, ...(saved as Record<string, number> | null) });
export const finishName = (place: number) => FINISHES.find(f => place <= f.to)!.name;

type Played = Points & { groups: Pick<RoyaleGroup, 'id' | 'round' | 'teamIds'>[]; lobbies: Pick<RoyaleLobby, 'groupId' | 'round' | 'number' | 'results'>[] };
export type FinalPlace = { teamId: string; place: number; lobbies: number; wins: number; kills: number };

// Every team that played, best first. The final decides the top places. Teams that went
// out in the same round are split by their place in their group, then points, wins and kills.
export function finalPlaces(t: Played): FinalPlace[] {
  const order: string[] = [];
  const placed = new Set<string>();
  for (const round of [...new Set(t.groups.map(g => g.round))].sort((a, b) => b - a)) {
    const out = t.groups.filter(g => g.round === round).flatMap(g => groupStandings(g.teamIds, t.lobbies.filter(l => l.groupId === g.id), t))
      .filter(row => !placed.has(row.teamId))
      .sort((a, b) => a.rank - b.rank || b.points - a.points || b.wins - a.wins || b.kills - a.kills);
    for (const { teamId } of out) { placed.add(teamId); order.push(teamId); }
  }
  const results = t.lobbies.flatMap(l => l.results);
  return order.map(teamId => {
    const mine = results.filter(r => r.teamId === teamId);
    return { teamId, lobbies: mine.length, wins: mine.filter(r => r.place === 1).length, kills: mine.reduce((sum, r) => sum + r.kills, 0) };
  }).filter(row => row.lobbies).map((row, i) => ({ ...row, place: i + 1 }));
}

export type RankedTournament = Played & { id: string; name: string; date: string; teams: { id: string; nameKey: string; teamId: string | null }[] };
type Team = { id: string; name: string };
export type RoyaleEvent = { teamId: string; teamName: string; tournamentId: string; tournamentName: string; placement: string; points: number; createdAt: string };
export type RoyaleRow<T> = T & { points: number; tournaments: number; titles: number; lobbies: number; wins: number; kills: number };

const cents = (value: number) => Math.round(value * 100) / 100;

// Only teams with a page on the site can be ranked. A team that was typed in before it
// had one counts from the day a team with that name is added.
export function royaleRanking<T extends Team>(tournaments: RankedTournament[], teams: T[], points: Record<string, number>) {
  const known = new Map(teams.map(t => [t.id, t]));
  const named = new Map(teams.map(t => [t.name.trim().toLowerCase(), t]));
  const rows = new Map<string, RoyaleRow<T>>();
  const history: RoyaleEvent[] = [];
  for (const t of tournaments) {
    const teamOf = new Map(t.teams.map(entry => [entry.id, entry.teamId ? known.get(entry.teamId) : named.get(entry.nameKey)]));
    const counted = new Set<string>();
    for (const result of finalPlaces(t)) {
      const team = teamOf.get(result.teamId);
      // One team entered under two names counts once, for its better place.
      if (!team || counted.has(team.id)) continue;
      counted.add(team.id);
      const placement = finishName(result.place);
      const earned = points[placement] ?? 0;
      const row = rows.get(team.id) ?? { ...team, points: 0, tournaments: 0, titles: 0, lobbies: 0, wins: 0, kills: 0 };
      rows.set(team.id, {
        ...row, points: cents(row.points + earned), tournaments: row.tournaments + 1, titles: row.titles + Number(result.place === 1),
        lobbies: row.lobbies + result.lobbies, wins: row.wins + result.wins, kills: row.kills + result.kills,
      });
      history.push({ teamId: team.id, teamName: team.name, tournamentId: t.id, tournamentName: t.name, placement, points: earned, createdAt: t.date });
    }
  }
  return {
    teams: [...rows.values()].sort((a, b) => b.points - a.points || b.kills - a.kills || a.name.localeCompare(b.name)),
    history: history.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.points - a.points),
  };
}

// Seasons have dates, and the last day counts. A season with no dates holds nothing here.
export function inSeason(date: string, season: { startDate: Date | null; endDate: Date | null }) {
  if (!season.startDate && !season.endDate) return false;
  const at = Date.parse(date);
  return (!season.startDate || at >= season.startDate.getTime()) && (!season.endDate || at < season.endDate.getTime() + 86400000);
}
