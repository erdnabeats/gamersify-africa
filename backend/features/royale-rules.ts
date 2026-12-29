// How battle royale tournaments work. Shared by the server and the pages.
// Each round splits the teams into groups. A lobby is one game, played by one
// group, and the best teams of each group go through to the next round.
export const LOBBY_MAX = 25;
export const MAX_GROUPS = 26;
export const MAX_ROUNDS = 8;
export const MAX_LOBBIES = 100;
export const MAX_TEAMS = LOBBY_MAX * MAX_GROUPS;

export type RoyaleRound = { groups: number; qualifiers: number; lobbies: number };
export type LobbyResult = { teamId: string; place: number; kills: number };
export type RoyaleGroup = { id: string; round: number; number: number; teamIds: string[] };
export type RoyaleLobby = { id: string; groupId: string; round: number; number: number; startsAt: string | null; results: LobbyResult[] };
export type Points = { placementPoints: number[]; killPoints: number };
export type RoyaleTournament = Points & {
  id: string; name: string; date: string | null; status: 'draft' | 'upcoming' | 'ongoing' | 'completed';
  teamCount: number; grouping: 'random' | 'order'; rounds: RoyaleRound[]; currentRound: number; ranked: boolean;
  prizePool: string; rules: string; mapsModes: string; organiserName: string | null;
  teams: { id: string; name: string; teamId: string | null }[]; groups: RoyaleGroup[]; lobbies: RoyaleLobby[];
};
export type RoyaleSummary = Pick<RoyaleTournament, 'id' | 'name' | 'date' | 'status' | 'teamCount' | 'rounds' | 'currentRound' | 'ranked' | 'organiserName'> & { entered: number };
export type RoyaleStanding = { teamId: string; rank: number; points: number; wins: number; kills: number; played: number };
export type RoundPlan = { teams: number; sizes: number[]; lobbiesEach: number; through: number; problem: string };

const whole = (value: unknown, min: number, max: number) => Number.isInteger(value) && (value as number) >= min && (value as number) <= max;
export const groupName = (number: number) => `Group ${String.fromCharCode(64 + number)}`;
export const roundName = (round: number, rounds: number) => (round === rounds ? 'Final' : `Round ${round}`);

// As even as possible: 50 teams in 3 groups are 17, 17 and 16.
export const groupSizes = (teams: number, groups: number) => Array.from({ length: groups }, (_, i) => Math.floor(teams / groups) + (i < teams % groups ? 1 : 0));

function roundProblem(round: RoyaleRound, teams: number, final: boolean) {
  if (!whole(round.groups, 1, MAX_GROUPS)) return `Enter a number of groups from 1 to ${MAX_GROUPS}.`;
  if (final && round.groups !== 1) return 'The final has one group, so that there is one winner.';
  if (teams < round.groups * 2) return `${teams} teams are too few for ${round.groups} group${round.groups === 1 ? '' : 's'}. Each group needs at least 2.`;
  const sizes = groupSizes(teams, round.groups);
  if (sizes[0] > LOBBY_MAX) {
    return final ? `${teams} teams reach the final, and a lobby holds ${LOBBY_MAX}. Let fewer teams qualify from the round before, or add a round.`
      : `${teams} teams in ${round.groups} group${round.groups === 1 ? '' : 's'} puts ${sizes[0]} in a lobby, and a lobby holds ${LOBBY_MAX}. Use at least ${Math.ceil(teams / LOBBY_MAX)} groups.`;
  }
  if (!whole(round.lobbies, 1, MAX_LOBBIES)) return `Enter a number of lobbies from 1 to ${MAX_LOBBIES}.`;
  if (round.lobbies % round.groups) return `Every group must play the same number of lobbies. With ${round.groups} groups, use ${round.groups}, ${round.groups * 2} or ${round.groups * 3} lobbies.`;
  if (!final && !whole(round.qualifiers, 1, LOBBY_MAX)) return 'Enter how many teams qualify from each group.';
  if (!final && round.qualifiers > sizes[round.groups - 1]) return `${round.qualifiers} teams cannot qualify from a group of ${sizes[round.groups - 1]}.`;
  return '';
}

// Follows the teams through every round, and says what does not fit.
export function planRounds(teamCount: number, rounds: RoyaleRound[]): RoundPlan[] {
  let teams = teamCount;
  return rounds.map((round, i) => {
    const final = i === rounds.length - 1;
    const problem = roundProblem(round, teams, final);
    const usable = whole(round.groups, 1, MAX_GROUPS);
    const plan = { teams, sizes: usable ? groupSizes(teams, round.groups) : [], lobbiesEach: usable ? Math.floor(round.lobbies / round.groups) : 0, through: final ? 0 : round.groups * round.qualifiers || 0, problem };
    teams = plan.through;
    return plan;
  });
}

export function structureProblem(teamCount: number, rounds: RoyaleRound[]) {
  if (!whole(teamCount, 2, MAX_TEAMS)) return `Enter a number of teams from 2 to ${MAX_TEAMS}.`;
  if (!whole(rounds.length, 1, MAX_ROUNDS)) return `Set 1 to ${MAX_ROUNDS} rounds.`;
  const at = planRounds(teamCount, rounds).findIndex(plan => plan.problem);
  return at < 0 ? '' : `${roundName(at + 1, rounds.length)}: ${planRounds(teamCount, rounds)[at].problem}`;
}

// Fills the groups in the order given: the first teams are Group A.
export function fillGroups(teamIds: string[], groups: number) {
  let from = 0;
  return groupSizes(teamIds.length, groups).map(size => teamIds.slice(from, from += size));
}

// Deals ranked teams out and back again, so the best teams meet as late as possible.
export function spreadGroups(teamIds: string[], groups: number) {
  const dealt: string[][] = Array.from({ length: groups }, () => []);
  teamIds.forEach((id, i) => {
    const at = i % groups;
    dealt[Math.floor(i / groups) % 2 ? groups - 1 - at : at].push(id);
  });
  return dealt;
}

const round2 = (value: number) => Math.round(value * 100) / 100;
export const resultPoints = (result: LobbyResult, points: Points) => round2((points.placementPoints[result.place - 1] ?? 0) + result.kills * points.killPoints);

// Most points first. Level teams are split by lobbies won, then kills, then the
// best place in the latest lobby, then their order in the draw.
export function groupStandings(teamIds: string[], lobbies: Pick<RoyaleLobby, 'number' | 'results'>[], points: Points): RoyaleStanding[] {
  const played = lobbies.filter(l => l.results.length).sort((a, b) => a.number - b.number);
  const latest = played[played.length - 1]?.results ?? [];
  return teamIds.map((teamId, draw) => {
    const mine = played.flatMap(l => l.results.filter(r => r.teamId === teamId));
    return {
      teamId, draw, last: latest.find(r => r.teamId === teamId)?.place ?? Infinity, played: mine.length,
      points: round2(mine.reduce((sum, r) => sum + resultPoints(r, points), 0)), wins: mine.filter(r => r.place === 1).length, kills: mine.reduce((sum, r) => sum + r.kills, 0),
    };
  }).sort((a, b) => b.points - a.points || b.wins - a.wins || b.kills - a.kills || (a.last === b.last ? 0 : a.last - b.last) || a.draw - b.draw)
    .map(({ draw, last, ...row }, i) => ({ ...row, rank: i + 1 }));
}

// Teams left out of `results` did not play that lobby.
export function resultProblem(results: LobbyResult[], teamIds: string[]) {
  if (results.some(r => !teamIds.includes(r.teamId)) || new Set(results.map(r => r.teamId)).size !== results.length) return 'These teams do not match this lobby. Reload the page and try again.';
  if (results.length === 1) return 'Enter a place for at least 2 teams.';
  if (results.some(r => !whole(r.kills, 0, 200))) return 'Kills must be a whole number from 0 to 200.';
  const places = results.map(r => r.place).sort((a, b) => a - b);
  const wrong = places.findIndex((place, i) => place !== i + 1);
  if (wrong < 0) return '';
  if (places[wrong] === places[wrong - 1]) return `Two teams have place ${places[wrong]}. Each place can be used once.`;
  return `${results.length} teams have a place, so the places must run from 1 to ${results.length}. Place ${wrong + 1} is missing.`;
}
