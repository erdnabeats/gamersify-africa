// Pure calculations behind the public matches, stats, compare and calendar pages.

export type PublicMatch = {
  id: string;
  tournamentId: string;
  tournamentName: string;
  roundName: string;
  matchNumber: string;
  bestOf: number;
  status: string;
  teamAId: string | null;
  teamBId: string | null;
  teamAName: string;
  teamBName: string;
  teamALogo: string;
  teamBLogo: string;
  scoreA: number;
  scoreB: number;
  winnerId: string | null;
  scheduledAt: string | null;
  completedAt: string | null;
  // When to list the match: its own time, or its tournament's date if no time is set yet.
  date: string | null;
  timeConfirmed: boolean;
  streamUrl: string;
  mapResults: { mode: string; teamAWins: number; teamBWins: number }[];
};

export type TeamRecord = {
  teamId: string;
  name: string;
  logoUrl: string;
  played: number;
  wins: number;
  losses: number;
  winRate: number;
  bestStreak: number;
  currentStreak: number;
  titles: number;
  form: ('W' | 'L')[];
};

const FINISHED = ['completed', 'forfeit', 'no-show', 'disqualified'];
// Bracket slots that are not real matches.
const NOT_PLAYED = ['bye', 'locked'];

const iso = (value: unknown) => (value ? new Date(value as string).toISOString() : null);

export function isFinished(match: { status: string }) {
  return FINISHED.includes(match.status);
}

// Builds the public view field by field, so private ones (lobby password, evidence) can never leak.
export function toPublicMatches(rows: any[], teams: any[], tournaments: any[]): PublicMatch[] {
  const teamById = new Map(teams.map(t => [t.id, t]));
  const tournamentById = new Map(tournaments.filter(t => !t.deletedAt).map(t => [t.id, t]));
  return rows
    .filter(m => !m.deletedAt && !NOT_PLAYED.includes(m.status) && tournamentById.has(m.tournamentId))
    .map(m => {
      const teamA = teamById.get(m.teamAId);
      const teamB = teamById.get(m.teamBId);
      const tournament = tournamentById.get(m.tournamentId);
      const finishedAt = isFinished(m) ? m.completedAt : null;
      return {
        id: m.id,
        tournamentId: m.tournamentId,
        tournamentName: tournament.name,
        roundName: m.roundName,
        matchNumber: m.matchNumber,
        bestOf: m.bestOf,
        status: m.status,
        teamAId: m.teamAId ?? null,
        teamBId: m.teamBId ?? null,
        teamAName: teamA?.name || m.teamAName || 'TBD',
        teamBName: teamB?.name || m.teamBName || 'TBD',
        teamALogo: teamA?.logoUrl || '',
        teamBLogo: teamB?.logoUrl || '',
        scoreA: m.scoreA,
        scoreB: m.scoreB,
        winnerId: m.winnerId ?? null,
        scheduledAt: iso(m.scheduledAt),
        completedAt: iso(m.completedAt),
        date: iso(m.scheduledAt || finishedAt || tournament.date),
        timeConfirmed: Boolean(m.scheduledAt || finishedAt),
        streamUrl: m.streamUrl || '',
        mapResults: (Array.isArray(m.mapResults) ? m.mapResults : []).map((r: any) => ({
          mode: String(r.mode ?? ''),
          teamAWins: Number(r.teamAWins) || 0,
          teamBWins: Number(r.teamBWins) || 0,
        })),
      };
    })
    .sort((a, b) => String(a.date ?? '9').localeCompare(String(b.date ?? '9')) || a.matchNumber.localeCompare(b.matchNumber, undefined, { numeric: true }));
}

// Finished matches with a winner and two teams, oldest first.
function decided(matches: PublicMatch[]) {
  return matches
    .filter(m => isFinished(m) && m.winnerId && m.teamAId && m.teamBId)
    .sort((a, b) => String(a.completedAt ?? a.date ?? '').localeCompare(String(b.completedAt ?? b.date ?? '')));
}

export function teamRecord(team: any, matches: PublicMatch[], titles = 0): TeamRecord {
  const results = decided(matches)
    .filter(m => m.teamAId === team.id || m.teamBId === team.id)
    .map(m => (m.winnerId === team.id ? 'W' : 'L') as 'W' | 'L');
  let bestStreak = 0;
  let currentStreak = 0;
  for (const result of results) {
    currentStreak = result === 'W' ? currentStreak + 1 : 0;
    bestStreak = Math.max(bestStreak, currentStreak);
  }
  const wins = results.filter(r => r === 'W').length;
  return {
    teamId: team.id,
    name: team.name,
    logoUrl: team.logoUrl || '',
    played: results.length,
    wins,
    losses: results.length - wins,
    winRate: results.length ? Math.round((wins / results.length) * 100) : 0,
    bestStreak,
    currentStreak,
    titles,
    form: results.slice(-5),
  };
}

export type TableRow = { played: number; wins: number; losses: number; winRate: number; mapsWon: number; mapsLost: number; form: ('W' | 'L')[] };

// The figures beside each team in the rankings. The match score is the number of maps won.
export function tableRow(teamId: string, matches: PublicMatch[]): TableRow {
  const own = decided(matches).filter(m => m.teamAId === teamId || m.teamBId === teamId);
  const { played, wins, losses, winRate, form } = teamRecord({ id: teamId }, own);
  const maps = (mine: boolean) => own.reduce((sum, m) => sum + ((m.teamAId === teamId) === mine ? m.scoreA : m.scoreB), 0);
  return { played, wins, losses, winRate, mapsWon: maps(true), mapsLost: maps(false), form };
}

export function headToHead(matches: PublicMatch[], a: string, b: string) {
  const meetings = decided(matches)
    .filter(m => (m.teamAId === a && m.teamBId === b) || (m.teamAId === b && m.teamBId === a))
    .reverse();
  return {
    meetings,
    winsA: meetings.filter(m => m.winnerId === a).length,
    winsB: meetings.filter(m => m.winnerId === b).length,
  };
}

// A win rate from one or two matches says little, so short records are left out.
export const MIN_MATCHES_FOR_WIN_RATE = 5;

export function buildStats(teams: any[], matches: PublicMatch[], pointEvents: any[]) {
  const titles = new Map<string, number>();
  for (const event of pointEvents) {
    if (event.placement === 'Champion') titles.set(event.teamId, (titles.get(event.teamId) ?? 0) + 1);
  }
  const records = teams
    .filter(t => !t.deletedAt)
    .map(t => teamRecord(t, matches, titles.get(t.id)))
    .filter(r => r.played || r.titles);
  const top = (value: (r: TeamRecord) => number, from = records) =>
    from
      .filter(r => value(r) > 0)
      .sort((x, y) => value(y) - value(x) || y.wins - x.wins || x.name.localeCompare(y.name))
      .slice(0, 5)
      .map(r => ({ teamId: r.teamId, name: r.name, logoUrl: r.logoUrl, played: r.played, value: value(r) }));
  const biggestWins = decided(matches)
    .filter(m => m.status === 'completed')
    .sort((x, y) => Math.abs(y.scoreA - y.scoreB) - Math.abs(x.scoreA - x.scoreB))
    .slice(0, 5);
  return {
    totals: { matchesPlayed: decided(matches).length, teamsWithResults: records.filter(r => r.played).length },
    minMatchesForWinRate: MIN_MATCHES_FOR_WIN_RATE,
    leaders: {
      wins: top(r => r.wins),
      winRate: top(r => r.winRate, records.filter(r => r.played >= MIN_MATCHES_FOR_WIN_RATE)),
      streak: top(r => r.bestStreak),
      titles: top(r => r.titles),
      played: top(r => r.played),
    },
    biggestWins,
  };
}
