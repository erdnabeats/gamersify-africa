// Round Robin: every team plays every other team once, and a table decides the places.
// Shared by the server and the pages.

export const LEAGUE = 'Round Robin';
export const LEAGUE_MAX = 32;

export const PLAYED = ['completed', 'forfeit', 'no-show', 'disqualified'];

export type LeagueMatch = { bracket?: string | null; status: string; teamAId?: string | null; teamBId?: string | null; winnerId?: string | null; scoreA?: number | null; scoreB?: number | null; deletedAt?: unknown };
export type LeagueRow = { teamId: string; rank: number; played: number; wins: number; losses: number; mapsWon: number; mapsLost: number };

// Round Robin tournaments drawn before this existed were given a knockout, so go by the matches when there are any.
export const isLeague = (format: string | undefined, matches: { bracket?: string | null }[]) => (matches.length ? matches.some(m => m.bracket === 'league') : format === LEAGUE);

// The circle method: the first team stays put and the others move round it.
// With an odd number of teams, a different one rests each round.
export function leagueSchedule(tournamentId: string, teamIds: string[]) {
  const circle: (string | null)[] = teamIds.length % 2 ? [...teamIds, null] : [...teamIds];
  const rows: { tournamentId: string; bracket: string; round: number; roundName: string; slot: number; matchKey: string; matchNumber: string; teamAId: string; teamBId: string; status: string; bestOf: number }[] = [];
  for (let round = 1; round < circle.length; round++) {
    let slot = 0;
    for (let i = 0; i < circle.length / 2; i++) {
      const pair = [circle[i], circle[circle.length - 1 - i]];
      // Swap sides now and then, so no team is always listed first.
      const [teamAId, teamBId] = (i === 0 ? round : i) % 2 ? pair : pair.reverse();
      if (!teamAId || !teamBId) continue;
      rows.push({ tournamentId, bracket: 'league', round, roundName: `Round ${round}`, slot, matchKey: `RR-${round}-${slot}`, matchNumber: `${round}-${slot + 1}`, teamAId, teamBId, status: 'scheduled', bestOf: 3 });
      slot++;
    }
    circle.splice(1, 0, circle.pop()!);
  }
  return rows;
}

const counts = (m: LeagueMatch) => !m.deletedAt && Boolean(m.winnerId) && PLAYED.includes(m.status);

export function leagueFinished(matches: LeagueMatch[]) {
  const left = matches.filter(m => !m.deletedAt && m.status !== 'cancelled');
  return left.length > 0 && left.every(counts);
}

// Most wins first. Level teams are split by the matches between them, then map difference, then maps won.
// In a Swiss, teams meet different opponents, so level teams are first split by how many wins their opponents have.
// `order` settles a dead level tie before the name does.
export function leagueTable(teams: { id: string; name: string; order?: number }[], matches: LeagueMatch[], swiss = false): LeagueRow[] {
  const played = matches.filter(counts);
  const rows = teams.map(team => {
    const row = { teamId: team.id, name: team.name, order: team.order ?? 0, rank: 0, between: 0, tough: 0, played: 0, wins: 0, losses: 0, mapsWon: 0, mapsLost: 0 };
    for (const m of played) {
      if (m.teamAId !== team.id && m.teamBId !== team.id) continue;
      const [own, other] = m.teamAId === team.id ? [m.scoreA, m.scoreB] : [m.scoreB, m.scoreA];
      row.played++;
      if (m.winnerId === team.id) row.wins++; else row.losses++;
      row.mapsWon += Number(own || 0);
      row.mapsLost += Number(other || 0);
    }
    // Sitting out a Swiss round counts as a win.
    if (swiss) row.wins += matches.filter(m => !m.deletedAt && m.status === 'bye' && m.winnerId === team.id).length;
    return row;
  });
  const winsOf = new Map(rows.map(r => [r.teamId, r.wins]));
  for (const row of rows) {
    row.between = played.filter(m => m.winnerId === row.teamId && [m.teamAId, m.teamBId].every(id => winsOf.get(id!) === row.wins)).length;
    if (swiss) for (const m of played) {
      if (m.teamAId === row.teamId) row.tough += winsOf.get(m.teamBId!) ?? 0;
      if (m.teamBId === row.teamId) row.tough += winsOf.get(m.teamAId!) ?? 0;
    }
  }
  rows.sort((a, b) => b.wins - a.wins || b.tough - a.tough || b.between - a.between || (b.mapsWon - b.mapsLost) - (a.mapsWon - a.mapsLost) || b.mapsWon - a.mapsWon || a.order - b.order || a.name.localeCompare(b.name));
  return rows.map(({ name, order, between, tough, ...row }, i) => ({ ...row, rank: i + 1 }));
}
