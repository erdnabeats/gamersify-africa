import { locale } from '../i18n';
import type { Match, Team, TransferNews } from './types';

// The API stores the tier as `tierName`; the UI reads `tier`.
export function withTier<T extends { tier?: string; tierName?: string }>(team: T): T & { tier: string } {
  return { ...team, tier: team.tier || team.tierName || 'Unranked' };
}

// Nigeria and South Africa are both a country and a region, so say them once.
export const teamPlace = (team: { country?: string; region?: string }) => [...new Set([team.country, team.region])].filter(Boolean).join(', ') || 'Africa';

// Match records only carry team ids, so look the names up before showing them.
export function withTeamNames<T extends { teamAId?: string; teamBId?: string; teamAName?: string; teamBName?: string }>(matches: T[], teams: Team[]): T[] {
  const names = new Map(teams.map(t => [t.id, t.name]));
  const nameOf = (id?: string, saved?: string) => (id && names.get(id)) || saved || (id ? 'Unknown team' : 'TBD');
  return matches.map(m => ({ ...m, teamAName: nameOf(m.teamAId, m.teamAName), teamBName: nameOf(m.teamBId, m.teamBName) }));
}

export const bracketOrder = ['league', 'group', 'swiss', 'winners', 'losers', 'grand'];

// Every group plays its round at the same time, so the round is not named after one of them.
export const roundLabel = (m: Match) => (m.bracket === 'group' && m.roundName.startsWith('Group ') ? `Group stage, Round ${m.round}` : m.roundName);

// The API returns the newest record first, which puts the final before round one.
export function inPlayOrder(matches: Match[]): Match[] {
  const rank = (m: Match) => bracketOrder.indexOf(m.bracket || 'winners');
  return [...matches].sort((a, b) => rank(a) - rank(b) || a.round - b.round || a.slot - b.slot);
}

// The API stores a transfer story in `content`; the UI reads `summary` and `body`.
export function normalizeNews(item: TransferNews & { content?: string }): TransferNews {
  const body = item.body || item.content || '';
  return { ...item, body, summary: item.summary || (body.length > 160 ? `${body.slice(0, 157)}...` : body) };
}

export function formatDateTime(value?: string | null) {
  if (!value) return 'Date TBA';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString(locale(), { dateStyle: 'medium', timeStyle: 'short' });
}

// Season dates are whole days saved as midnight UTC.
export function formatDay(value?: string | null) {
  if (!value) return 'TBA';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString(locale(), { dateStyle: 'medium', timeZone: 'UTC' });
}

// <input type="datetime-local"> only accepts local time as yyyy-MM-ddThh:mm.
export function toDateTimeInput(value?: string | null) {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return '';
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

export function formatNewsDate(value?: string | null) {
  const date = value ? new Date(value) : null;
  return !date || Number.isNaN(date.getTime()) ? 'Latest' : date.toLocaleDateString(locale(), { dateStyle: 'medium' });
}

export function newestFirst(news: TransferNews[]): TransferNews[] {
  const time = (item: TransferNews) => Date.parse(item.publishedAt || item.createdAt) || 0;
  return [...news].sort((a, b) => time(b) - time(a));
}
