import { prisma } from '../lib/prisma-db';
import { sendPush } from '../lib/push';
import { pushKeys } from '../lib/push-keys';
import type { RankingsData } from './email-content';
import { TOGETHER_FROM, writePush, writeTogether, type Game, type News } from './push-content';
import type { LobbyResult } from './royale-rules';

/*
 * Runs every minute. Like email-updates.ts, it finds what is new by looking at the
 * database, so it makes no difference who entered it or where. Each piece of news is a
 * notice. A notice is claimed before it is sent: an old score is worth nothing, so one
 * that fails is not tried again.
 */
const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
// A live result older than this is no longer live.
const FRESH_MS = 30 * MINUTE;
// Time to fix or take back a mistake. Live results cannot wait.
const WAIT_MS = 10 * MINUTE;
const AT_ONCE = 50;
const RESULTS_HOUR = 22;

const WALKOVERS = ['forfeit', 'no-show', 'disqualified'];
const HOW: Record<string, { minutes: number; urgent: boolean }> = { live: { minutes: 30, urgent: true } };

const inMatch = { tournament: { select: { name: true, status: true, deletedAt: true } } } as const;

type Notice = { topic: string; refId: string };
type Found = { refId: string; news: News };

const teamNames = async (ids: (string | null)[]) => new Map((await prisma.team.findMany({ where: { id: { in: ids.filter((id): id is string => Boolean(id)) } }, select: { id: true, name: true } })).map(t => [t.id, t.name]));

async function finishedMatches(from: Date, to: Date, statuses: string[]) {
  const rows = await prisma.match.findMany({
    where: { deletedAt: null, status: { in: statuses }, completedAt: { gt: from, lte: to }, teamAId: { not: null }, teamBId: { not: null }, winnerId: { not: null } },
    include: inMatch, orderBy: { completedAt: 'desc' },
  });
  return rows.filter(isPublic);
}

// A draft is still being prepared by an admin, so its matches stay private.
const isPublic = (m: { tournament: { status: string; deletedAt: Date | null } }) => m.tournament.status !== 'draft' && !m.tournament.deletedAt;

const finishedSolo = (from: Date, to: Date) => prisma.soloMatch.findMany({
  where: { status: 'completed', updatedAt: { gt: from, lte: to }, playerAId: { not: null }, playerBId: { not: null } },
  include: { tournament: { select: { id: true, name: true, players: { select: { id: true, inGameName: true } } } } }, orderBy: { updatedAt: 'desc' },
});

async function finishedLobbies(from: Date, to: Date) {
  const rows = await prisma.royaleLobby.findMany({
    where: { updatedAt: { gt: from, lte: to }, tournament: { deletedAt: null, status: { not: 'draft' } } },
    include: { tournament: { select: { id: true, name: true, teams: { select: { id: true, name: true } } } } },
  });
  return rows.map(l => ({ ...l, results: l.results as unknown as LobbyResult[] })).filter(l => l.results.length);
}

const soloGame = (m: Awaited<ReturnType<typeof finishedSolo>>[number]): Game => {
  const name = (id: string | null) => m.tournament.players.find(p => p.id === id)?.inGameName ?? '';
  return { a: name(m.playerAId), b: name(m.playerBId), scoreA: m.scoreA, scoreB: m.scoreB };
};

async function liveNews(now: Date): Promise<Found[]> {
  const from = new Date(now.getTime() - FRESH_MS);
  const [playing, finished, solo, lobbies] = await Promise.all([
    prisma.match.findMany({ where: { deletedAt: null, status: 'live', updatedAt: { gt: from }, teamAId: { not: null }, teamBId: { not: null } }, include: inMatch }),
    finishedMatches(from, now, ['completed', ...WALKOVERS]),
    finishedSolo(from, now),
    finishedLobbies(from, now),
  ]);
  const matches = [...playing.filter(isPublic), ...finished];
  const names = await teamNames(matches.flatMap(m => [m.teamAId, m.teamBId]));
  return [
    ...matches.map((m): Found => {
      const state = m.status === 'live' ? 'live' : WALKOVERS.includes(m.status) ? 'walkover' : 'final';
      const [a, b] = [names.get(m.teamAId!) ?? m.teamAName ?? '', names.get(m.teamBId!) ?? m.teamBName ?? ''];
      // The winner comes first in a walkover, because it has no score.
      const sides = state === 'walkover' && m.winnerId === m.teamBId ? { a: b, b: a } : { a, b };
      return {
        // A corrected result is sent again, and takes the place of the wrong one.
        refId: `${m.id}:${state}:${state === 'live' ? '' : `${m.winnerId}:`}${m.scoreA}-${m.scoreB}`,
        news: { kind: 'match', state, ...sides, scoreA: m.scoreA, scoreB: m.scoreB, event: m.tournament.name, path: `/matches/${encodeURIComponent(m.id)}`, tag: `match-${m.id}` },
      };
    }),
    ...solo.map((m): Found => ({
      refId: `${m.id}:final:${m.winnerId}:${m.scoreA}-${m.scoreB}`,
      news: { kind: 'match', state: 'final', ...soloGame(m), event: m.tournament.name, path: `/solo/${encodeURIComponent(m.tournament.id)}`, tag: `match-${m.id}` },
    })),
    ...lobbies.map((l): Found => ({
      refId: `${l.id}:lobby`,
      news: {
        kind: 'lobby', event: l.tournament.name, lobby: l.number, path: `/battle-royale/${encodeURIComponent(l.tournament.id)}`, tag: `lobby-${l.id}`,
        top: [...l.results].sort((x, y) => x.place - y.place).slice(0, 3).map(r => l.tournament.teams.find(t => t.id === r.teamId)?.name ?? ''),
      },
    })),
  ];
}

// The last 24 hours up to 22:00 in Lagos, so a game that ends later is in the next day's list.
async function dayNews(now: Date): Promise<Found[]> {
  const lagos = new Date(now.getTime() + 60 * MINUTE); // Lagos is always one hour ahead of UTC.
  if (lagos.getUTCHours() < RESULTS_HOUR) return [];
  const day = lagos.toISOString().slice(0, 10);
  if (await prisma.emailNotice.findUnique({ where: { topic_refId: { topic: 'results', refId: day } } })) return [];
  const to = new Date(Date.parse(`${day}T${RESULTS_HOUR}:00:00Z`) - 60 * MINUTE);
  const from = new Date(to.getTime() - DAY);
  const [matches, solo, lobbies] = await Promise.all([finishedMatches(from, to, ['completed']), finishedSolo(from, to), finishedLobbies(from, to)]);
  const names = await teamNames(matches.flatMap(m => [m.teamAId, m.teamBId]));
  const games = [...matches.map((m): Game => ({ a: names.get(m.teamAId!) ?? m.teamAName ?? '', b: names.get(m.teamBId!) ?? m.teamBName ?? '', scoreA: m.scoreA, scoreB: m.scoreB })), ...solo.map(soloGame)];
  const total = games.length + lobbies.length;
  if (!total) return [];
  return [{ refId: day, news: { kind: 'day', games, total, path: matches.length ? '/matches' : solo.length ? '/solo' : '/battle-royale', tag: 'results' } }];
}

const activeBan = (now: Date) => ({ subjectType: 'player', type: 'ban', status: 'active', deletedAt: null, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] });

async function noticeBans(now: Date) {
  const bans = await prisma.sanction.findMany({ where: { ...activeBan(now), createdAt: { gt: new Date(now.getTime() - DAY) } }, select: { id: true, createdAt: true } });
  if (bans.length) await prisma.emailNotice.createMany({ data: bans.map(b => ({ topic: 'bans', refId: b.id, createdAt: b.createdAt, doneAt: now })), skipDuplicates: true });
}

// Read when sending, so late corrections are included and anything withdrawn is not sent.
async function waitingNews({ topic, refId, data }: Notice & { data: unknown }, now: Date): Promise<News | null> {
  if (topic === 'rankings') return { kind: 'rankings', top: (data as RankingsData).teams.slice(0, 3).map(t => t.name), path: '/rankings', tag: 'rankings' };
  if (topic === 'news') {
    const story = await prisma.transferNews.findFirst({ where: { id: refId, deletedAt: null, status: 'published' } });
    return story && { kind: 'story', title: story.title, summary: story.summary, player: story.playerName ?? '', from: story.fromTeam ?? '', to: story.toTeam ?? '', path: '/news', tag: `news-${refId}` };
  }
  const ban = await prisma.sanction.findFirst({ where: { id: refId, ...activeBan(now) } });
  // The reason is a note between admins, so it is never sent.
  const player = ban && await prisma.player.findFirst({ where: { id: ban.subjectId, deletedAt: null } });
  return player ? { kind: 'ban', player: player.inGameName, team: player.teamName ?? '', until: ban.expiresAt, path: `/players/${encodeURIComponent(player.id)}`, tag: `ban-${refId}` } : null;
}

export async function runPushUpdates(now = new Date()) {
  const ago = (ms: number) => new Date(now.getTime() - ms);
  const counts = { sent: 0, gone: 0, failed: 0 };
  if (!await prisma.pushSubscriber.findFirst({ select: { id: true } })) return counts;

  // True for only one of two runs at the same time.
  const claim = async (topic: string, found: Found[]) => {
    const rows = await prisma.emailNotice.createManyAndReturn({ data: found.map(f => ({ topic, refId: f.refId, createdAt: now, doneAt: now, pushedAt: now })), skipDuplicates: true, select: { refId: true } });
    const mine = new Set(rows.map(r => r.refId));
    return found.filter(f => mine.has(f.refId)).map(f => f.news);
  };
  const outbox: { topic: string; since: Date; news: News[] }[] = [];

  const live = await claim('live', await liveNews(now));
  if (live.length >= TOGETHER_FROM) outbox.push({ topic: 'live', since: now, news: live });
  else for (const news of live) outbox.push({ topic: 'live', since: now, news: [news] });
  for (const news of await claim('results', await dayNews(now))) outbox.push({ topic: 'results', since: now, news: [news] });

  await noticeBans(now);
  await prisma.emailNotice.updateMany({ where: { pushedAt: null, createdAt: { lt: ago(DAY) } }, data: { pushedAt: now } });
  const waiting = await prisma.emailNotice.findMany({ where: { topic: { in: ['news', 'rankings', 'bans'] }, pushedAt: null, createdAt: { lte: ago(WAIT_MS) } }, orderBy: { createdAt: 'asc' } });
  for (const notice of waiting) {
    const news = await waitingNews(notice, now);
    if (!news) continue;
    const { count } = await prisma.emailNotice.updateMany({ where: { id: notice.id, pushedAt: null }, data: { pushedAt: now } });
    if (count) outbox.push({ topic: notice.topic, since: notice.createdAt, news: [news] });
  }
  if (!outbox.length) return counts;

  const people = await prisma.pushSubscriber.findMany({ where: { topics: { hasSome: [...new Set(outbox.map(o => o.topic))] } } });
  const keys = await pushKeys();
  const gone = new Set<string>();
  const jobs = outbox.flatMap(({ topic, since, news }) => {
    const write = (language: string) => (news.length > 1 ? writeTogether(news, language) : writePush(news[0], language));
    const written = new Map([...new Set(people.map(p => p.language))].map(language => [language, write(language)]));
    // Nobody is sent what happened before they signed up.
    return people.filter(p => p.topics.includes(topic) && p.createdAt <= since).map(person => ({ person, message: written.get(person.language)!, how: HOW[topic] ?? { minutes: 12 * 60, urgent: false } }));
  });
  for (let i = 0; i < jobs.length; i += AT_ONCE) {
    await Promise.all(jobs.slice(i, i + AT_ONCE).map(async ({ person, message, how }) => {
      if (gone.has(person.id)) return;
      const result = await sendPush({ endpoint: person.endpoint, keys: person }, message, keys, how);
      counts[result]++;
      if (result === 'gone') gone.add(person.id);
    }));
  }
  if (gone.size) await prisma.pushSubscriber.deleteMany({ where: { id: { in: [...gone] } } });
  return counts;
}
