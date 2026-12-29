import { pageSeo } from './seo';
import type { AdminSection } from './types';

export type NavItem = { path: string; label: string };

export const DISCORD_URL = 'https://discord.gg/tXsvH49BxR';

// The three ways to play. The site, its menus and the admin area are all arranged by these.
// Solo has no rankings.
export type Mode = 'multiplayer' | 'solo' | 'royale';
export const modes: { id: Mode; label: string; about: string; items: NavItem[] }[] = [
  { id: 'multiplayer', label: 'Multiplayer', about: 'Team against team: tournaments, matches and rankings.', items: [
    { path: '/tournaments', label: 'Tournaments' },
    { path: '/matches', label: 'Matches' },
    { path: '/rankings', label: 'Team rankings' },
    { path: '/rankings/players', label: 'Player rankings' },
  ] },
  { id: 'solo', label: 'Solo', about: 'One player against one player, until one is left.', items: [
    { path: '/solo', label: 'Tournaments' },
  ] },
  { id: 'royale', label: 'Battle Royale', about: 'Full lobbies, with points for every place and their own rankings.', items: [
    { path: '/battle-royale', label: 'Tournaments' },
    { path: '/rankings/battle-royale', label: 'Team rankings' },
    { path: '/rankings/battle-royale/players', label: 'Player rankings' },
  ] },
];
export const modeOf = (id: Mode) => modes.find(mode => mode.id === id)!;
const modeGroup = (id: Mode) => ({ title: modeOf(id).label, items: modeOf(id).items });

// Always visible in the desktop header.
export const primaryNav: NavItem[] = [
  ...modes.map(mode => ({ path: mode.items[0].path, label: mode.label })),
  { path: '/rankings', label: 'Rankings' },
  { path: '/teams', label: 'Teams' },
];

// Behind "More" on desktop, and the whole phone menu and footer. It has every page.
export const moreNav: { title: string; items: NavItem[] }[] = [
  modeGroup('multiplayer'),
  modeGroup('solo'),
  modeGroup('royale'),
  { title: 'Compete', items: [
    { path: '/live', label: 'Live' },
    { path: '/teams', label: 'Teams' },
    { path: '/players', label: 'Players' },
  ] },
  { title: 'Matches and stats', items: [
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
  { title: 'Join in', items: [
    { path: '/predictions', label: 'Predictions' },
    { path: '/brackets', label: 'Whole brackets' },
    { path: '/guess-the-player', label: 'Guess the player' },
    { path: '/fantasy', label: 'Fantasy' },
    { path: '/awards', label: 'Awards' },
    { path: '/find-a-team', label: 'Find a team' },
    { path: '/guide', label: 'Guides' },
    { path: '/account', label: 'Fan account' },
    { path: '/notifications', label: 'Notifications' },
    { path: '/email-updates', label: 'Email updates' },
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

const allItems = [...primaryNav, ...moreNav.flatMap(group => group.items)];
// Every public page once. Some pages are in more than one menu.
export const publicPaths = ['/', ...new Set(allItems.map(item => item.path))];

// The admin menu. The server decides which sections each admin role can open.
export const adminNav: { title: string; items: { id: AdminSection; label: string; about: string }[] }[] = [
  { title: '', items: [
    { id: 'overview', label: 'Overview', about: 'What needs doing now, and what is coming up.' },
  ] },
  { title: 'Multiplayer', items: [
    { id: 'tournaments', label: 'Tournaments', about: 'Create team events, register teams and draw brackets.' },
    { id: 'matches', label: 'Matches', about: 'Enter results, and set match times and stream links.' },
    { id: 'disputes', label: 'Disputes', about: 'Problems that team managers have raised about a match.' },
  ] },
  { title: 'Solo', items: [
    { id: 'solo', label: 'Solo tournaments', about: 'Knockouts between single players: places, maps, brackets and results.' },
  ] },
  { title: 'Battle Royale', items: [
    { id: 'royale', label: 'Battle Royale tournaments', about: 'Set the groups, lobbies and points, then enter each lobby.' },
  ] },
  { title: 'Rankings', items: [
    { id: 'rankings', label: 'Rankings', about: 'Team and player rankings for Multiplayer and Battle Royale.' },
    { id: 'settings', label: 'Ranking points', about: 'How many points each finish is worth, in Multiplayer and in Battle Royale.' },
    { id: 'seasons', label: 'Seasons', about: 'Group tournaments so rankings can be shown by season.' },
  ] },
  { title: 'Teams and people', items: [
    { id: 'teams', label: 'Teams', about: 'Team profiles, rosters and tiers.' },
    { id: 'integrity', label: 'Integrity', about: 'Check teams and players, record sanctions and keep match evidence.' },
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
];

export const isCurrent = (path: string, item: string) => path === item || path.startsWith(`${item}/`);

// The ranking pages sit under each other, so a menu marks only the one that is open.
export const isMenuCurrent = (path: string, item: string) => (item.startsWith('/rankings') ? path === item : isCurrent(path, item));

export function pageTitle(path: string) {
  const adminItem = adminNav.flatMap(group => group.items).find(entry => entry.id !== 'overview' && isCurrent(path, adminPath(entry.id)));
  if (adminItem) return `${adminItem.label}, Admin | Gamersify`;
  const page = pageSeo(path);
  if (page) return page.title;
  const item = [...allItems, ...otherTitles].find(entry => isCurrent(path, entry.path));
  return item ? `${item.label} | Gamersify` : pageSeo('/').title;
}

export const findPage = (path: string) => allItems.find(item => item.path === path);
