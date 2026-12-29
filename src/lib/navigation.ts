import { pageSeo } from './seo';
import type { AdminSection } from './types';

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
    { path: '/brackets', label: 'Whole brackets' },
    { path: '/guess-the-player', label: 'Guess the player' },
    { path: '/fantasy', label: 'Fantasy' },
    { path: '/awards', label: 'Awards' },
    { path: '/find-a-team', label: 'Find a team' },
    { path: '/guide', label: 'Guides' },
    { path: '/account', label: 'Fan account' },
    { path: '/email-updates', label: 'Email updates' },
  ] },
  { title: 'Matches and stats', items: [
    { path: '/matches', label: 'Matches' },
    { path: '/solo', label: 'Solo 1v1' },
    { path: '/battle-royale', label: 'Battle royale' },
    { path: '/watch', label: 'Watch' },
    { path: '/calendar', label: 'Calendar' },
    { path: '/stats', label: 'Stats' },
    { path: '/player-stats', label: 'Player stats' },
    { path: '/ratings', label: 'Ratings' },
    { path: '/records', label: 'Records' },
    { path: '/rivalries', label: 'Rivalries' },
    { path: '/head-to-head', label: 'Head to head' },
    { path: '/report', label: 'Monthly report' },
    { path: '/year-in-review', label: 'Year in review' },
    { path: '/compare', label: 'Compare teams' },
    { path: '/how-rankings-work', label: 'How rankings work' },
  ] },
  { title: 'Gamersify', items: [
    { path: '/about', label: 'About us' },
    { path: '/news', label: 'Transfer news' },
    { path: '/run-a-tournament', label: 'Run a tournament' },
    { path: '/pick-and-ban', label: 'Pick and ban' },
    { path: '/widgets', label: 'Score widgets' },
    { path: '/event-production', label: 'Event production' },
    { path: '/become-an-admin', label: 'Become an admin' },
    { path: '/contact', label: 'Contact us' },
  ] },
];

// The admin menu. The server decides which sections each admin role can open.
export const adminNav: { title: string; items: { id: AdminSection; label: string; about: string }[] }[] = [
  { title: '', items: [
    { id: 'overview', label: 'Overview', about: 'What needs doing now, and what is coming up.' },
  ] },
  { title: 'Competition', items: [
    { id: 'tournaments', label: 'Tournaments', about: 'Create events, register teams and draw brackets.' },
    { id: 'solo', label: 'Solo 1v1', about: 'Knockouts between single players: places, maps, brackets and results.' },
    { id: 'royale', label: 'Battle royale', about: 'Set the groups, lobbies and points, then enter each lobby.' },
    { id: 'matches', label: 'Matches', about: 'Enter results, and set match times and stream links.' },
    { id: 'disputes', label: 'Disputes', about: 'Problems that team managers have raised about a match.' },
    { id: 'integrity', label: 'Integrity', about: 'Check teams and players, record sanctions and keep match evidence.' },
    { id: 'seasons', label: 'Seasons', about: 'Group tournaments so rankings can be shown by season.' },
    { id: 'settings', label: 'Ranking points', about: 'How many points each finish is worth.' },
  ] },
  { title: 'Teams and people', items: [
    { id: 'teams', label: 'Teams', about: 'Team profiles, rosters and tiers.' },
    { id: 'managers', label: 'Team managers', about: 'Accounts that let a manager look after their own team.' },
    { id: 'organisers', label: 'Organisers', about: 'People from outside Gamersify who run their own tournaments here.' },
    { id: 'admins', label: 'Admins', about: 'Who can work in this admin area, and what they can do.' },
  ] },
  { title: 'News and partners', items: [
    { id: 'transfers', label: 'Transfer news', about: 'Write and publish player moves and signings.' },
    { id: 'commercial', label: 'Prizes and sponsors', about: 'Record prize payouts and keep sponsor details.' },
  ] },
  { title: 'Records', items: [
    { id: 'audit', label: 'Activity and exports', about: 'What admins have changed, and spreadsheets to download.' },
  ] },
];

export const adminPath = (section: AdminSection, id = '') => `/admin${section === 'overview' ? '' : `/${section}`}${id && `/${id}`}`;

const otherTitles: NavItem[] = [
  { path: '/admin', label: 'Admin control room' },
  { path: '/manager', label: 'Team Manager portal' },
  { path: '/referee', label: 'Referee control room' },
];

export const isCurrent = (path: string, item: string) => path === item || path.startsWith(`${item}/`);

export function pageTitle(path: string) {
  const adminItem = adminNav.flatMap(group => group.items).find(entry => entry.id !== 'overview' && isCurrent(path, adminPath(entry.id)));
  if (adminItem) return `${adminItem.label}, Admin | Gamersify`;
  const page = pageSeo(path);
  if (page) return page.title;
  const items = [...primaryNav, ...moreNav.flatMap(group => group.items), ...otherTitles];
  const item = items.find(entry => isCurrent(path, entry.path));
  return item ? `${item.label} | Gamersify` : pageSeo('/').title;
}

export const findPage = (path: string) => [...primaryNav, ...moreNav.flatMap(group => group.items)].find(item => item.path === path);
