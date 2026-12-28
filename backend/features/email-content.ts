import { emailBody, siteLink } from '../lib/email';

export const TOPICS: Record<string, string> = {
  tournaments: 'New tournaments',
  news: 'Transfer news',
  rankings: 'Ranking updates',
};

export type Standing = { id: string; name: string; points: number; rank: number };
export type RankingsData = { teams: (Standing & { was: number | null })[] };
type Content = { subject: string; title: string; paragraphs?: string[]; rows?: string[][]; action: { label: string; url: string } };

// Teams with points, best first, in the same order as the rankings page.
export const standings = (teams: { id: string; name: string; points: number }[]): Standing[] => teams
  .filter(t => t.points > 0)
  .sort((a, b) => b.points - a.points || a.name.localeCompare(b.name))
  .map(({ id, name, points }, i) => ({ id, name, points, rank: i + 1 }));

export const sameStandings = (a: Standing[], b: Standing[]) => a.length === b.length && a.every((t, i) => t.id === b[i].id && t.points === b[i].points);

export const withMoves = (now: Standing[], before: Standing[]): RankingsData => ({
  teams: now.map(t => ({ ...t, was: before.find(b => b.id === t.id)?.rank ?? null })),
});

const move = (rank: number, was: number | null) => (was === null ? 'New' : was > rank ? `Up ${was - rank}` : was < rank ? `Down ${rank - was}` : 'Same');

export function rankingsContent({ teams }: RankingsData): Content {
  return {
    subject: `Rankings updated: ${teams[0].name} lead${/s$/i.test(teams[0].name) ? '' : 's'} Africa`,
    title: 'The Africa rankings have changed',
    rows: teams.slice(0, 10).map(t => [`${t.rank}. ${t.name}`, `${t.points} ${t.points === 1 ? 'point' : 'points'}`, move(t.rank, t.was)]),
    action: { label: 'See all rankings', url: siteLink('/rankings') },
  };
}

function when(date: Date, timezone: string) {
  const format = (timeZone: string) => date.toLocaleString('en-GB', { timeZone, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZoneName: 'short' });
  try { return format(timezone); } catch { return format('Africa/Lagos'); }
}

type Tournament = { id: string; name: string; type: string; format: string; date: Date | null; timezone: string; registrationDeadline: Date | null; maxTeams: number; prizePool: string | null; status: string; organiserName?: string | null };

export function tournamentContent(t: Tournament): Content {
  const facts: [string, string | null][] = [
    ['Starts', t.date && when(t.date, t.timezone)],
    ['Enter by', t.status === 'registration' && t.registrationDeadline ? when(t.registrationDeadline, t.timezone) : null],
    ['Format', t.format],
    ['Teams', String(t.maxTeams)],
    ['Prize pool', t.prizePool],
    ['Organiser', t.organiserName ?? null],
  ];
  return {
    subject: `New tournament: ${t.name}`,
    title: t.name,
    paragraphs: [t.status === 'registration' ? 'A new tournament is open for teams to enter.' : 'A new tournament has been added.'],
    rows: facts.filter((fact): fact is [string, string] => Boolean(fact[1])),
    action: { label: 'See the tournament', url: siteLink(`/tournaments/${encodeURIComponent(t.id)}`) },
  };
}

type Story = { title: string; summary: string; playerName: string | null; fromTeam: string | null; toTeam: string | null };

export function newsContent(n: Story): Content {
  const transfer = n.fromTeam || n.toTeam ? `${n.playerName ? `${n.playerName}: ` : ''}${n.fromTeam || 'Free agent'} to ${n.toTeam || 'Free agent'}` : '';
  return {
    subject: n.title,
    title: n.title,
    paragraphs: [transfer, n.summary].filter(Boolean),
    action: { label: 'Read the story', url: siteLink('/news') },
  };
}

// `key` opens this subscriber's choices, so it only ever goes to their own inbox.
export const choicesLink = (key: string) => siteLink(`/email-updates?${new URLSearchParams({ key })}`);

export function updateEmail({ subject, ...content }: Content, topic: string, token: string) {
  return {
    subject,
    ...emailBody({
      ...content,
      footer: `You get this because you asked Gamersify Africa for ${TOPICS[topic].toLowerCase()} by email.`,
      footerLink: { label: 'Change or stop these emails', url: choicesLink(token) },
    }),
  };
}
