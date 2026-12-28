import type { Match } from '../lib/types';

export type SoloMap = { map: string; mode: string };
export type SoloMaps = { every: SoloMap[]; semi: SoloMap[] | null; final: SoloMap[] | null };
export type SoloTournament = { id: string; name: string; status: string; date: string | null; maxPlayers: number; maps: SoloMaps; prizePool: string; rules: string; organiserName: string | null; playerCount: number };
export type SoloPlayer = { id: string; inGameName: string; country: string; uid?: string; contact?: string };
export type SoloMatch = {
  id: string; round: number; slot: number; roundName: string; status: 'scheduled' | 'completed' | 'walkover' | 'bye';
  playerAId: string | null; playerBId: string | null; playerAName: string; playerBName: string;
  scoreA: number; scoreB: number; winnerId: string | null; maps: SoloMap[]; results: (SoloMap & { scoreA: number; scoreB: number })[] | null;
};

export const mapLabel = (m: SoloMap) => [m.map, m.mode].filter(Boolean).join(', ');
export const toWin = (maps: SoloMap[]) => Math.floor(maps.length / 2) + 1;
export const matchLength = (maps: SoloMap[]) => (maps.length === 1 ? 'One map' : `Best of ${maps.length}, first to ${toWin(maps)}`);

// The bracket and match cards were made for teams; a player takes a team's place in them.
export function asMatch(m: SoloMatch): Match {
  const name = (value: string) => value || (m.status === 'bye' ? 'No opponent' : 'TBD');
  return {
    id: m.id, tournamentId: '', round: m.round, slot: m.slot, roundName: m.roundName, status: m.status, scoreA: m.scoreA, scoreB: m.scoreB, winnerId: m.winnerId ?? undefined,
    teamAId: m.playerAId ?? undefined, teamBId: m.playerBId ?? undefined, teamAName: name(m.playerAName), teamBName: name(m.playerBName),
  };
}
