// What the assistant decides, kept apart from Discord and the database so it can be tested.
import { plain } from './api';

export const FINAL = ['completed', 'forfeit', 'no-show', 'disqualified'];
// Matches that still need a result, and those that have not been reported yet.
export const OPEN = ['scheduled', 'check-in', 'ready', 'live', 'pending-result', 'disputed'];
export const BEFORE_RESULT = ['scheduled', 'check-in', 'ready', 'live'];

export type BoardMatch = {
  id: string; status: string; matchNumber: string; roundName: string; bestOf: number;
  teamAId: string | null; teamBId: string | null; teamA: string; teamB: string;
  scoreA: number; scoreB: number; scheduledAt: Date | null; completedAt: Date | null;
  // Whether a score is waiting for staff.
  waiting: boolean;
};
export type Reminders = { remindBefore: number; remindResult: number };

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
// How long a match may run before the board calls its result late, when that reminder is off.
const USUAL_LENGTH = 90;

const known = (m: BoardMatch) => Boolean(m.teamAId && m.teamBId);
const stamp = (date: Date, style: string) => `<t:${Math.floor(date.getTime() / 1000)}:${style}>`;
export const when = (date: Date) => `${stamp(date, 'f')} (${stamp(date, 'R')})`;

// Which message is due about a match, if any. Each is sent once to each team.
export function dueNotice(m: BoardMatch, { remindBefore, remindResult }: Reminders, now: Date): 'time' | 'start' | 'result' | null {
  if (!known(m) || !m.scheduledAt || !OPEN.includes(m.status)) return null;
  const minutes = (m.scheduledAt.getTime() - now.getTime()) / MINUTE;
  if (minutes > remindBefore) return 'time';
  if (minutes > 0) return remindBefore ? 'start' : null;
  if (remindResult && !m.waiting && m.status !== 'disputed' && -minutes >= remindResult && -minutes < DAY / MINUTE) return 'result';
  return null;
}

// A new time or a new opponent makes it a new message.
export const noticeKey = (kind: string, m: BoardMatch, teamId: string) => [kind, m.scheduledAt?.toISOString(), m.teamAId, m.teamBId, teamId].join('|');

// Things staff should look at before they approve a score.
export function scoreWarnings(m: { bestOf: number }, scoreA: number, scoreB: number, other: { scoreA: number; scoreB: number } | null) {
  const needed = Math.floor(m.bestOf / 2) + 1;
  return [
    Math.max(scoreA, scoreB) !== needed && `A best of ${m.bestOf} normally ends when a team wins ${needed} ${needed === 1 ? 'map' : 'maps'}.`,
    other && (other.scoreA !== scoreA || other.scoreB !== scoreB) && `The other team sent ${other.scoreA}\u2013${other.scoreB}, so the two do not agree.`,
  ].filter(Boolean) as string[];
}

export const agrees = (scoreA: number, scoreB: number, other: { scoreA: number; scoreB: number } | null) => Boolean(other && other.scoreA === scoreA && other.scoreB === scoreB);

const LIMIT = 3900; // Discord allows 4096 characters.

export function boardText(matches: BoardMatch[], { remindResult }: Reminders, now: Date) {
  const late = (remindResult || USUAL_LENGTH) * MINUTE;
  const byTime = (a: BoardMatch, b: BoardMatch) => (a.scheduledAt?.getTime() ?? Infinity) - (b.scheduledAt?.getTime() ?? Infinity) || a.matchNumber.localeCompare(b.matchNumber, undefined, { numeric: true });
  const open = matches.filter(m => known(m) && OPEN.includes(m.status)).sort(byTime);
  const started = (m: BoardMatch) => m.status === 'live' || Boolean(m.scheduledAt && m.scheduledAt <= now);
  const overdue = (m: BoardMatch) => m.status === 'pending-result' || Boolean(m.scheduledAt && now.getTime() - m.scheduledAt.getTime() >= late);
  const groupOf = (m: BoardMatch) => (m.status === 'disputed' ? 'Disputed' : m.waiting ? 'Waiting for staff to approve' : overdue(m) ? 'Result is late' : started(m) ? 'Playing now' : m.scheduledAt ? 'Coming up' : 'No time set');
  const done = matches.filter(m => known(m) && FINAL.includes(m.status)).sort((a, b) => (b.completedAt?.getTime() ?? 0) - (a.completedAt?.getTime() ?? 0));
  const line = (m: BoardMatch) => `${plain(m.matchNumber)} \u00b7 **${plain(m.teamA)}** against **${plain(m.teamB)}**${m.scheduledAt ? ` \u00b7 ${when(m.scheduledAt)}` : ''}`;

  const groups: [string, string[]][] = ['Disputed', 'Waiting for staff to approve', 'Result is late', 'Playing now', 'Coming up', 'No time set'].map(title => [title, open.filter(m => groupOf(m) === title).map(line)]);
  groups.push(['Finished', done.map(m => `${plain(m.matchNumber)} \u00b7 ${plain(m.teamA)} **${m.scoreA}\u2013${m.scoreB}** ${plain(m.teamB)}`)]);

  const parts: string[] = [];
  let length = 0;
  for (const [title, lines] of groups) {
    if (!lines.length) continue;
    const shown: string[] = [];
    const heading = `**${title} (${lines.length})**`;
    length += heading.length + 40;
    for (const text of lines) {
      if (shown.length === 12 || length + text.length + 1 > LIMIT) break;
      shown.push(text);
      length += text.length + 1;
    }
    if (length > LIMIT) break;
    parts.push([heading, ...shown, ...(shown.length < lines.length ? [`and ${lines.length - shown.length} more`] : [])].join('\n'));
  }
  return parts.join('\n\n') || 'The bracket has not been drawn yet.';
}

const TEXT = 3, INTEGER = 4, CHANNEL = 7, ROLE = 8, ROLE_OR_PERSON = 9, FILE = 11;
const MANAGE_SERVER = 0x20n;
const ADMINISTRATOR = 0x8n;
export const managesServer = (permissions: unknown) => (BigInt(String(permissions || 0)) & (MANAGE_SERVER | ADMINISTRATOR)) !== 0n;

const inServer = { type: 1, contexts: [0], integration_types: [0] };
const match = { type: TEXT, name: 'match', description: 'Only needed if your team has more than one open match', autocomplete: true };
export const SCREENSHOTS = ['screenshot', 'screenshot-2', 'screenshot-3'];

export const COMMANDS = [
  { ...inServer, name: 'connect', description: 'Connect this server to a Gamersify tournament', default_member_permissions: String(MANAGE_SERVER), options: [
    { type: TEXT, name: 'code', description: 'The code from the tournament page in the Gamersify admin area', required: true, max_length: 40 },
    { type: CHANNEL, name: 'staff-channel', description: 'A private channel for scores to approve and the live board', required: true, channel_types: [0] },
    { type: ROLE, name: 'staff-role', description: 'Who may approve scores', required: true },
  ] },
  { ...inServer, name: 'team', description: 'Staff: choose the private channel of a team', options: [
    { type: TEXT, name: 'team', description: 'The team', required: true, autocomplete: true },
    { type: ROLE_OR_PERSON, name: 'captain', description: 'The role or person to notify, who may also send scores', required: true },
    { type: CHANNEL, name: 'channel', description: 'The team\u2019s channel. Leave empty to use this one', channel_types: [0, 11, 12] },
  ] },
  { ...inServer, name: 'room', description: 'Send the room code to the other team', options: [
    { type: TEXT, name: 'code', description: 'The room code', required: true, max_length: 50 },
    { type: TEXT, name: 'password', description: 'The room password, if there is one', max_length: 50 },
    match,
  ] },
  { ...inServer, name: 'result', description: 'Send your match score to staff', options: [
    { type: INTEGER, name: 'our-maps', description: 'Maps your team won', required: true, min_value: 0, max_value: 9 },
    { type: INTEGER, name: 'their-maps', description: 'Maps the other team won', required: true, min_value: 0, max_value: 9 },
    { type: FILE, name: SCREENSHOTS[0], description: 'The final score screen', required: true },
    { type: FILE, name: SCREENSHOTS[1], description: 'Another screen' },
    { type: FILE, name: SCREENSHOTS[2], description: 'Another screen' },
    match,
  ] },
];
