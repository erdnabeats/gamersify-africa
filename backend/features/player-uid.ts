// A CODM player's UID stays the same when they change their name or team, so
// it is how a banned player is recognised. Only staff and the team's own
// manager may see it, or the player's device: take both out of anything public
// with withoutPrivate().

type Player = { id: string; playerId?: string; inGameName: string; uid?: string; teamId?: string | null; teamName?: string | null };
type Sanction = { subjectType: string; subjectId: string; type: string; status: string; uid?: string; expiresAt?: Date | string | null; deletedAt?: Date | string | null };
type Person = { playerId?: string; inGameName: string; uid?: string };

export function readUid(value: unknown): string | undefined {
  // Left out means unchanged.
  if (value === undefined || value === null) return undefined;
  const uid = String(value).replace(/\s/g, '').toUpperCase();
  if (uid && !/^[A-Z0-9]{5,30}$/.test(uid)) throw new Error('A UID has 5 to 30 letters and numbers. Copy it from the player’s CODM profile.');
  return uid;
}

export function withoutPrivate<T extends object>(player: T): Omit<T, 'uid' | 'device' | 'deviceSerial'> {
  const { uid, device, deviceSerial, ...rest } = player as T & { uid?: string; device?: string; deviceSerial?: string };
  return rest;
}

const isActiveBan = (s: Sanction) => s.subjectType === 'player' && s.type === 'ban' && s.status === 'active' && !s.deletedAt && (!s.expiresAt || new Date(s.expiresAt).getTime() > Date.now());

// A ban follows the player's record and their UID, whichever name or team they use.
export function banCheck(players: Player[], sanctions: Sanction[]) {
  const bans = sanctions.filter(isActiveBan);
  const ids = new Set(bans.map(s => s.subjectId));
  const uids = new Set([...bans.map(s => s.uid), ...players.filter(p => ids.has(p.id)).map(p => p.uid)].filter(Boolean));
  return (p: { id?: string; uid?: string }) => Boolean((p.id && ids.has(p.id)) || (p.uid && uids.has(p.uid)));
}

// The saved player that a person on a roster form stands for.
export function findSaved<T extends Player>(person: Person, teamId: string, players: T[]): T | undefined {
  const own = players.filter(p => p.teamId === teamId);
  return own.find(p => (p.playerId && person.playerId ? p.playerId === person.playerId : p.inGameName.toLowerCase() === person.inGameName.toLowerCase()))
    // Someone without a team who comes back keeps their record, with its results and sanctions.
    ?? (person.uid ? players.find(p => !p.teamId && p.uid === person.uid) : undefined);
}

export function uidProblem(roster: Person[], teamId: string, players: Player[], sanctions: Sanction[], byStaff: boolean): string {
  const banned = banCheck(players, sanctions);
  const seen = new Set<string>();
  for (const person of roster) {
    const saved = findSaved(person, teamId, players);
    const onTeam = saved?.teamId === teamId;
    if (!byStaff && onTeam && saved?.uid && person.uid !== undefined && person.uid !== saved.uid) return 'Only Gamersify can change a UID that is already saved.';
    if (!person.uid) continue;
    if (seen.has(person.uid)) return 'Two people on this team have the same UID.';
    seen.add(person.uid);
    const other = players.find(p => p.uid === person.uid && p.teamId && p.teamId !== teamId);
    if (other) return byStaff ? `UID ${person.uid} belongs to ${other.inGameName}, who is on ${other.teamName || 'another team'}.` : 'One of these UIDs belongs to a player on another team.';
    // Someone banned while on this team can stay listed, so the team can still be edited.
    if (banned({ id: saved?.id, uid: person.uid }) && !(onTeam && saved?.uid === person.uid) && !(onTeam && banned({ id: saved?.id }))) return byStaff ? `UID ${person.uid} belongs to a banned player. Lift the ban under Integrity to add them.` : 'One of these UIDs belongs to a banned player.';
  }
  return '';
}
