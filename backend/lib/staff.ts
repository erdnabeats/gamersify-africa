// The site owners are 'Super Admin'. Everyone they accept as an admin gets one
// of these roles. `sections` are the parts of the admin area the role can open;
// the server checks each action too, with roleAllowed() or staffOnly().
export const OWNER_ROLE = 'Super Admin';

export const STAFF_ROLES: Record<string, { summary: string; sections: string[] }> = {
  'Tournament Admin': {
    summary: 'Runs competitions: teams, tournaments, matches, disputes, player checks and news.',
    sections: ['overview', 'teams', 'tournaments', 'solo', 'royale', 'rankings', 'matches', 'transfers', 'disputes', 'integrity'],
  },
  'Match Admin': {
    summary: 'Enters scores, sets match times and stream links, and settles disputes.',
    sections: ['overview', 'matches', 'disputes'],
  },
  'News Editor': {
    summary: 'Writes and publishes transfer news, and runs the awards votes.',
    sections: ['overview', 'transfers'],
  },
  'Partnerships Manager': {
    summary: 'Looks after sponsors and records prize payouts.',
    sections: ['overview', 'commercial'],
  },
};

// Someone from outside Gamersify who runs their own tournaments. This is not a staff
// role: each route that lets organisers in must also check canRun().
export const ORGANISER_ROLE = 'Organiser';
const ORGANISER_SECTIONS = ['overview', 'tournaments', 'solo', 'royale', 'matches', 'disputes'];

export const canRun = (user: { userId?: string; role?: string } | null | undefined, tournament: { organiserId?: string | null } | null | undefined) =>
  user?.role !== ORGANISER_ROLE || Boolean(tournament && user.userId && tournament.organiserId === user.userId);

export const OWNER_SECTIONS = ['overview', 'teams', 'tournaments', 'solo', 'royale', 'rankings', 'matches', 'transfers', 'seasons', 'settings', 'managers', 'organisers', 'admins', 'disputes', 'commercial', 'integrity', 'audit'];

export const isStaffRole = (role: unknown): role is string => typeof role === 'string' && Object.hasOwn(STAFF_ROLES, role);
export const sectionsFor = (role: unknown) => (role === OWNER_ROLE ? OWNER_SECTIONS : isStaffRole(role) ? STAFF_ROLES[role].sections : role === ORGANISER_ROLE ? ORGANISER_SECTIONS : []);
export const staffRoleList = () => Object.entries(STAFF_ROLES).map(([name, { summary }]) => ({ name, summary }));
