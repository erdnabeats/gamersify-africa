// The work that runs by itself every few minutes: reminders and the live board.
import crypto from 'node:crypto';
import type { DiscordLink, Prisma } from '@prisma/client';
import { siteLink } from '../../lib/email';
import { prisma } from '../../lib/prisma-db';
import { currentApp, discord, discordReady, DiscordError, edit, mentionText, message, plain, send } from './api';
import { boardText, COMMANDS, dueNotice, FINAL, noticeKey, when, type BoardMatch } from './rules';

const withTeams = { teamA: true, teamB: true, reports: { where: { status: 'pending' } } } as const;
type Row = Prisma.MatchGetPayload<{ include: typeof withTeams }>;

const toBoard = (m: Row): BoardMatch => ({
  ...m,
  teamA: m.teamA?.name ?? '', teamB: m.teamB?.name ?? '',
  waiting: m.reports.length > 0,
});

const loadMatches = async (tournamentId: string) => (await prisma.match.findMany({ where: { tournamentId, deletedAt: null }, include: withTeams })).map(toBoard);

// Where Discord sends commands and button presses.
export function interactionsUrl() {
  const supabase = process.env.SUPABASE_URL;
  return supabase ? `${supabase.replace(/\/+$/, '')}/functions/v1/api/discord/interactions` : siteLink('/api/discord/interactions');
}

// Gives Discord the commands and the address above, only when they changed.
export async function setUpDiscord() {
  const app = await currentApp();
  const url = interactionsUrl();
  const version = crypto.createHash('sha256').update(JSON.stringify([app.id, url, COMMANDS])).digest('hex');
  const saved = await prisma.discordSetup.findUnique({ where: { id: 'bot' } });
  if (saved?.version === version && app.interactions_endpoint_url === url) return;
  await discord('PUT', `/applications/${app.id}/commands`, COMMANDS);
  await discord('PATCH', '/applications/@me', { interactions_endpoint_url: url });
  app.interactions_endpoint_url = url;
  await prisma.discordSetup.upsert({ where: { id: 'bot' }, create: { id: 'bot', version }, update: { version } });
}

export async function updateBoard(link: DiscordLink, tournamentName: string, matches?: BoardMatch[]) {
  const text = boardText(matches ?? await loadMatches(link.tournamentId), link, new Date());
  if (text === link.boardText && link.boardMessageId) return;
  const body = { content: '', allowed_mentions: { parse: [] }, embeds: [{ title: tournamentName.slice(0, 250), url: siteLink(`/tournaments/${link.tournamentId}`), description: text, color: 0x6d4aff, footer: { text: 'Live board. Updates every 5 minutes.' } }] };
  let boardMessageId = link.boardMessageId;
  if (boardMessageId) {
    try {
      await edit(link.staffChannelId!, boardMessageId, body);
    } catch (e) {
      // Someone deleted the board, so post a new one.
      if (!(e instanceof DiscordError && e.status === 404)) throw e;
      boardMessageId = null;
    }
  }
  boardMessageId ??= (await send(link.staffChannelId!, body)).id;
  await prisma.discordLink.update({ where: { id: link.id }, data: { boardMessageId, boardText: text } });
}

const NOTICES = {
  time: (rival: string, m: BoardMatch) => `Your match against **${rival}** (${plain(m.roundName)}, best of ${m.bestOf}) is set for ${when(m.scheduledAt!)}.`,
  start: (rival: string, m: BoardMatch) => `Your match against **${rival}** starts ${when(m.scheduledAt!)}. If you host, send the room code with \`/room\`. After the match, send the score with \`/result\`.`,
  result: (rival: string) => `We are still missing the score of your match against **${rival}**. Send it here with \`/result\` and add a screenshot of the final score.`,
};

async function sendNotices(link: DiscordLink, matches: BoardMatch[]) {
  const channels = await prisma.discordTeam.findMany({ where: { guildId: link.guildId! } });
  for (const m of matches) {
    const kind = dueNotice(m, link, new Date());
    if (!kind) continue;
    for (const [teamId, rival] of [[m.teamAId, m.teamB], [m.teamBId, m.teamA]]) {
      const channel = channels.find(c => c.teamId === teamId);
      if (!channel) continue;
      const notice = { matchId: m.id, key: noticeKey(kind, m, teamId!) };
      // Saving it first means two runs at once cannot both send it.
      const { count } = await prisma.discordNotice.createMany({ data: [notice], skipDuplicates: true });
      if (!count) continue;
      try {
        await send(channel.channelId, message(`${mentionText(channel)} ${NOTICES[kind](plain(rival), m)}`, [channel]));
      } catch (e) {
        console.error('[DISCORD] Reminder:', (e as Error).message);
        // Try again later, unless Discord says the channel is closed to the bot.
        if (!(e instanceof DiscordError && [403, 404].includes(e.status))) await prisma.discordNotice.deleteMany({ where: notice });
      }
    }
  }
}

// Closes reports of matches whose result was entered on the site meanwhile.
async function closeSettledReports(tournamentId: string) {
  const reports = await prisma.matchReport.findMany({ where: { status: 'pending', match: { tournamentId, OR: [{ status: { in: [...FINAL, 'cancelled', 'bye'] } }, { deletedAt: { not: null } }] } } });
  for (const report of reports) {
    const { count } = await prisma.matchReport.updateMany({ where: { id: report.id, status: 'pending' }, data: { status: 'replaced', decidedAt: new Date() } });
    if (count && report.staffMessageId) await edit(report.staffChannelId, report.staffMessageId, { content: 'This match was settled on the site, so there is nothing to approve.', components: [] }).catch(e => console.error('[DISCORD] Report:', e.message));
  }
}

const DAY = 24 * 60 * 60 * 1000;

export async function runDiscord() {
  if (!discordReady()) return { on: false };
  await setUpDiscord().catch(e => console.error('[DISCORD] Setup:', e.message));
  const links = await prisma.discordLink.findMany({
    // A finished tournament is followed for a day, so its board ends on the final result.
    where: { guildId: { not: null }, tournament: { deletedAt: null, OR: [{ status: 'ongoing' }, { status: 'completed', updatedAt: { gt: new Date(Date.now() - DAY) } }] } },
    include: { tournament: true },
  });
  let failed = 0;
  for (const link of links) {
    try {
      await closeSettledReports(link.tournamentId);
      const matches = await loadMatches(link.tournamentId);
      if (link.tournament.status === 'ongoing') await sendNotices(link, matches);
      await updateBoard(link, link.tournament.name, matches);
    } catch (e) {
      failed += 1;
      console.error('[DISCORD]', (e as Error).message);
    }
  }
  return { on: true, tournaments: links.length, failed };
}
