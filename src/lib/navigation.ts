export type NavItem = { path: string; label: string };

export const DISCORD_URL = 'https://discord.gg/tXsvH49BxR';

// Always visible in the desktop header.
export const primaryNav: NavItem[] = [
  { path: '/live', label: 'Live' },
  { path: '/tournaments', label: 'Tournaments' },
  { path: '/rankings', label: 'Rankings' },
  { path: '/teams', label: 'Teams' },
  { path: '/players', label: 'Players' },
];

// Behind "More" on desktop, and listed in full in the phone menu and footer.
export const moreNav: { title: string; items: NavItem[] }[] = [
  { title: 'Join in', items: [
    { path: '/predictions', label: 'Predictions' },
    { path: '/fantasy', label: 'Fantasy' },
    { path: '/awards', label: 'Awards' },
    { path: '/find-a-team', label: 'Find a team' },
    { path: '/guide', label: 'Guides' },
    { path: '/account', label: 'Fan account' },
    { path: '/email-updates', label: 'Email updates' },
  ] },
  { title: 'Matches and stats', items: [
    { path: '/matches', label: 'Matches' },
    { path: '/watch', label: 'Watch' },
    { path: '/calendar', label: 'Calendar' },
    { path: '/player-stats', label: 'Player stats' },
    { path: '/stats', label: 'Team records' },
    { path: '/compare', label: 'Compare teams' },
    { path: '/how-rankings-work', label: 'How rankings work' },
  ] },
  { title: 'Gamersify', items: [
    { path: '/news', label: 'Transfer news' },
    { path: '/run-a-tournament', label: 'Run a tournament' },
    { path: '/pick-and-ban', label: 'Pick and ban' },
    { path: '/widgets', label: 'Score widgets' },
    { path: '/become-an-admin', label: 'Become an admin' },
    { path: '/about', label: 'About us' },
    { path: '/contact', label: 'Contact us' },
  ] },
];

const otherTitles: NavItem[] = [
  { path: '/admin', label: 'Admin control room' },
  { path: '/manager', label: 'Team Manager portal' },
  { path: '/referee', label: 'Referee control room' },
];

export const isCurrent = (path: string, item: string) => path === item || path.startsWith(`${item}/`);

export function pageTitle(path: string) {
  const items = [...primaryNav, ...moreNav.flatMap(group => group.items), ...otherTitles];
  const item = items.find(entry => isCurrent(path, entry.path));
  return item ? `${item.label} | Gamersify` : 'Gamersify | CODM Esports Tournament Arena';
}

export const findPage = (path: string) => [...primaryNav, ...moreNav.flatMap(group => group.items)].find(item => item.path === path);
