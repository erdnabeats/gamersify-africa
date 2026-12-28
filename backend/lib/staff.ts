// The site owners are 'Super Admin'. Everyone they accept as an admin gets one
// of these roles. `sections` are the parts of the admin area the role can open;
// the server checks each action too, with roleAllowed() or staffOnly().
export const OWNER_ROLE = 'Super Admin';

export const STAFF_ROLES: Record<string, { summary: string; sections: string[] }> = {
  'Tournament Admin': {
    summary: 'Runs competitions: teams, tournaments, matches, disputes, player checks and news.',
    sections: ['overview', 'teams', 'tournaments', 'solo', 'matches', 'transfers', 'disputes', 'integrity'],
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

export const OWNER_SECTIONS = ['overview', 'teams', 'tournaments', 'solo', 'matches', 'transfers', 'seasons', 'settings', 'managers', 'admins', 'disputes', 'commercial', 'integrity', 'audit'];

export const isStaffRole = (role: unknown): role is string => typeof role === 'string' && Object.hasOwn(STAFF_ROLES, role);
export const sectionsFor = (role: unknown) => (role === OWNER_ROLE ? OWNER_SECTIONS : isStaffRole(role) ? STAFF_ROLES[role].sections : []);
export const staffRoleList = () => Object.entries(STAFF_ROLES).map(([name, { summary }]) => ({ name, summary }));
