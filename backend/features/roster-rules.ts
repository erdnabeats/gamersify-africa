import { playsMatches } from './team-options';

// Who a team needs, shared by the server, the admin form and the team portal.
// One roster is used for both modes: it can be saved once it is big enough for
// Battle Royale, and Multiplayer asks for one player more.
type Person = { inGameName: string; role: string; device?: string; deviceSerial?: string };
export type Mode = 'multiplayer' | 'battle-royale';

export const MAX_ROSTER = 10;
const ROLES = ['Captain', 'Player', 'Substitute', 'Manager', 'Coach'];
const count = (people: Person[], role: string) => people.filter(p => p.role === role).length;

export function rosterProblem(people: Person[]): string {
  if (people.some(p => !String(p.inGameName || '').trim() || !ROLES.includes(p.role))) return 'Every roster member needs a valid in-game name and role.';
  const captains = count(people, 'Captain');
  const players = count(people, 'Player');
  if (captains !== 1) return captains ? 'Choose only one captain.' : 'Add a captain.';
  if (players < 3) return 'Add more players. A team needs a captain and at least 3 players.';
  if (players > 5) return 'A team has at most 5 players besides the captain. Make the others substitutes.';
  if (count(people, 'Substitute') > 2) return 'A team has at most 2 substitutes.';
  if (count(people, 'Manager') > 1 || count(people, 'Coach') > 1) return 'A team has at most one manager and one coach.';
  if (new Set(people.map(p => p.inGameName.trim().toLowerCase())).size !== people.length) return 'Two people have the same in-game name.';
  return '';
}

export function modeProblem(people: Person[], mode: Mode): string {
  const problem = rosterProblem(people);
  if (problem) return problem;
  return mode === 'multiplayer' && count(people, 'Player') < 4 ? 'Multiplayer needs a captain and at least 4 players. Add one more player.' : '';
}

// What a manager must fill in before entering their team.
export function entryProblem(people: Person[], mode: Mode): string {
  const problem = modeProblem(people, mode);
  if (problem) return problem;
  const missing = people.find(p => playsMatches(p.role) && !(p.device && p.deviceSerial));
  return missing ? `Add the device and serial number of ${missing.inGameName}.` : '';
}

// Each gives back the checked value, or throws a message for the person saving.
// Left out means unchanged.
export function readDevice(value: unknown): string | undefined {
  return value === undefined || value === null ? undefined : String(value).trim().replace(/\s+/g, ' ').slice(0, 60);
}

export function readSerial(value: unknown): string | undefined {
  if (value === undefined || value === null) return undefined;
  const serial = String(value).replace(/\s/g, '').toUpperCase();
  if (serial && !/^[A-Z0-9-]{5,40}$/.test(serial)) throw new Error('A serial number has 5 to 40 letters and numbers. Copy it from the device settings.');
  return serial;
}
