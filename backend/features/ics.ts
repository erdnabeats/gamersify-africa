import type { PublicMatch } from './match-stats';

const stamp = (value: string | Date) => new Date(value).toISOString().replace(/[-:]|\.\d{3}/g, '');
const escapeText = (value: string) =>
  value.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

// Calendar apps expect lines of at most 75 bytes; longer ones continue after a space.
function fold(line: string) {
  const parts: string[] = [];
  let part = '';
  for (const char of line) {
    if (Buffer.byteLength(part + char) > (parts.length ? 74 : 75)) {
      parts.push(part);
      part = '';
    }
    part += char;
  }
  return [...parts, part].join('\r\n ');
}

type Event = { uid: string; start: string; minutes: number; summary: string; description: string };

export function buildCalendar(matches: PublicMatch[], tournaments: any[]) {
  const events: Event[] = [
    ...matches
      .filter(m => m.scheduledAt && m.status !== 'cancelled')
      .map(m => ({
        uid: `match-${m.id}`,
        start: m.scheduledAt!,
        minutes: 60,
        summary: `${m.teamAName} vs ${m.teamBName}`,
        description: `${m.tournamentName}, ${m.roundName}, best of ${m.bestOf}`,
      })),
    ...tournaments
      .filter(t => t.date && !t.deletedAt && !['draft', 'cancelled'].includes(t.status))
      .map(t => ({
        uid: `tournament-${t.id}`,
        start: new Date(t.date).toISOString(),
        minutes: 60,
        summary: `${t.name} starts`,
        description: `${t.format}, ${t.maxTeams} teams`,
      })),
  ];
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Gamersify Africa//Matches//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Gamersify Africa',
    'REFRESH-INTERVAL;VALUE=DURATION:PT1H',
    ...events.flatMap(e => [
      'BEGIN:VEVENT',
      `UID:${e.uid}@gamersify-africa`,
      `DTSTAMP:${stamp(new Date())}`,
      `DTSTART:${stamp(e.start)}`,
      `DTEND:${stamp(new Date(Date.parse(e.start) + e.minutes * 60000))}`,
      `SUMMARY:${escapeText(e.summary)}`,
      `DESCRIPTION:${escapeText(e.description)}`,
      'END:VEVENT',
    ]),
    'END:VCALENDAR',
  ];
  return lines.map(fold).join('\r\n') + '\r\n';
}
