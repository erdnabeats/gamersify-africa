import type { Stages } from '../../backend/features/stages';
import type { Pools } from '../../backend/features/pick-ban-rules';

export type Player = { id: string; playerId: string; inGameName: string; realName?: string; photoUrl?: string; country?: string; weaponRoles?: string[]; role: string; status?: string; teamId?: string; teamName?: string; teamTier?: string; stats?: { matchesPlayed: number; wins: number; losses: number; winRate: number; tournamentsPlayed: number } };
export type Person = { playerId?: string; inGameName: string; role: string; realName?: string; photoUrl?: string; country?: string; weaponRoles?: string[]; uid?: string; device?: string; deviceSerial?: string; banned?: boolean; status?: string };
export type MapWinRate = { mode: string; wins: number; mapsPlayed: number; winRate: number };
export type TeamDetailData = { team: Team; stats: { tournamentsPlayed: number; matchesPlayed: number; wins: number; losses: number; winRate: number; bestPlacement: string; mapWinRates: MapWinRate[] }; tournamentHistory: { id: string; name: string; date: string; status: string; type: string; placement: string; points: number }[]; pointsBreakdown: { tournamentId: string; tournamentName?: string; placement: string; basePoints: number; multiplier: number; points: number; createdAt: string }[] };
export type TournamentStanding = { rank: number; teamId: string; teamName: string; logoUrl?: string; tier: string; played: number; wins: number; losses: number; mapsWon?: number; mapsLost?: number; points: number; placement: string };
export type TournamentDetailData = { tournament: Tournament & { prizePool?: string; rules?: string; mapsModes?: string }; participants: Team[]; matches: Match[]; standings: TournamentStanding[]; placements: TournamentStanding[]; prize: string };
export type Team = {
  id: string;
  name: string;
  logoUrl?: string;
  tier: string;
  tierId?: string;
  roster: Person[];
  points: number;
  region?: string;
  country?: string;
  status?: string;
  updatedAt?: string;
};
export type Tournament = {
  id: string;
  name: string;
  date: string;
  type: string;
  format: string;
  bracketSize: number;
  multiplier: number;
  status: string;
  participants: string[];
  seasonId?: string | null;
  seeding?: string;
  prizePool?: string;
  rules?: string;
  mapsModes?: string;
  // Set when someone from outside Gamersify runs it.
  organiserId?: string | null;
  organiserName?: string | null;
  // Whether it gives ranking points.
  ranked?: boolean;
  // The maps for pick and ban. Empty when it is off.
  mapPools?: Pools | null;
  // Set when groups, a league or Swiss rounds come before the knockout.
  stages?: Stages | null;
};
export type Match = {
  id: string;
  tournamentName?: string;
  tournamentId: string;
  round: number;
  roundName: string;
  slot: number;
  bracket?: string;
  matchNumber?: string;
  teamAId?: string;
  teamBId?: string;
  teamAName?: string;
  teamBName?: string;
  scoreA?: number;
  scoreB?: number;
  winnerId?: string;
  status: string;
  bestOf?: number;
  updatedAt?: string;
  scheduledAt?: string | null;
  streamUrl?: string | null;
  mapResults?: { mode: string; teamAWins: number; teamBWins: number }[] | null;
};
export type Tier = { id: string; name: string; maxTeams: number; active: boolean };
export type AdminSection = 'overview' | 'teams' | 'tournaments' | 'solo' | 'royale' | 'rankings' | 'matches' | 'transfers' | 'seasons' | 'settings' | 'managers' | 'organisers' | 'admins' | 'disputes' | 'commercial' | 'integrity' | 'audit';
export type TransferNews = { id: string; title: string; slug: string; summary: string; body: string; category: string; status: string; playerName: string; fromTeam: string; toTeam: string; publishedAt: string; createdAt: string; };
export type OpenTournament = { id: string; name: string; date: string | null; status: string; entered: number; places: number };
export type Dashboard = { counts: { teams: number; tournaments: number; solo: number; royale: number; matches: number; openMatches: number; tiers: number }; attention: Partial<Record<AdminSection, number>>; upcomingTournaments: Tournament[]; openSolo: OpenTournament[]; openRoyale: OpenTournament[]; recentActivity: AuditLog[] };
export type AuditLog = { id: string; action: string; entity: string; entityId: string; adminEmail: string; reason?: string; timestamp: string };
