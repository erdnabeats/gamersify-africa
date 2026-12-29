import crypto from 'node:crypto';
import type { DiscordLink, DiscordTeam, MatchReport, Prisma, Tournament } from '@prisma/client';
import { error, json, type RouteContext } from '../../lib/http';
import { prisma } from '../../lib/prisma-db';
import { canRun, ORGANISER_ROLE } from '../../lib/staff';
import type { RateLimit } from '../fan-auth';
import { currentApp, discord, discordReady, DiscordError, edit, isFromDiscord, mentionText, message, plain, send, type File, type Mention } from './api';
import { setUpDiscord, updateBoard } from './assistant';
import { agrees, BEFORE_RESULT, managesServer, OPEN, SCREENSHOTS, scoreWarnings } from './rules';
import { CannotUndo, undoResult } from './undo';

export type SaveResult = (user: { userId: string; email: string; role: string }, matchId: string, body: object) => Promise<{ __type: string; message?: string }>;
type Options = {
  staffOnly: (...roles: string[]) => any[];
  audit: (user: any, action: string, entity: string, entityId: string, reason?: string) => Promise<void>;
  rateLimit: RateLimit;
  saveResult: SaveResult;
};

// Something the person using Discord can fix, worded for them.
class Problem extends Error {}

const CODE_MINUTES = 30;
const hash = (code: string) => crypto.createHash('sha256').update(code).digest('hex');
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const newCode = () => Array.from({ length: 10 }, () => LETTERS[crypto.randomInt(LETTERS.length)]).join('');

// View, send (also in threads), embed, attach and read history. No moderation rights.
const PERMISSIONS = '274878024704';

const teams = { teamA: true, teamB: true, tournament: true } as const;
type MatchRow = Prisma.MatchGetPayload<{ include: typeof teams }>;
type Link = DiscordLink & { tournament: Tournament };

const rivalOf = (m: MatchRow, teamId: string) => (m.teamAId === teamId ? m.teamB : m.teamA)!;
const scoreText = (m: MatchRow, r: { scoreA: number; scoreB: number }) => `**${plain(m.teamA!.name)}** ${r.scoreA}\u2013${r.scoreB} **${plain(m.teamB!.name)}**`;
const report = (e: unknown) => console.error('[DISCORD]', (e as Error).message);

const connectedTo = (guildId: string): Promise<Link[]> => prisma.discordLink.findMany({
  where: { guildId, tournament: { deletedAt: null, status: { notIn: ['completed', 'cancelled'] } } }, include: { tournament: true },
});
const channelOf = (guildId: string, teamId: string) => prisma.discordTeam.findUnique({ where: { guildId_teamId: { guildId, teamId } } });
const openMatches = (links: Link[], teamId: string, statuses: string[]): Promise<MatchRow[]> => prisma.match.findMany({
  where: { deletedAt: null, status: { in: statuses }, tournamentId: { in: links.map(l => l.tournamentId) }, teamAId: { not: null }, teamBId: { not: null }, OR: [{ teamAId: teamId }, { teamBId: teamId }] },
  include: teams, orderBy: [{ scheduledAt: 'asc' }, { round: 'asc' }], take: 25,
});

function optionsOf(data: any) {
  const values = Object.fromEntries((data.options ?? []).map((o: any) => [o.name, o.value]));
  return { text: (name: string) => String(values[name] ?? '').trim(), number: (name: string) => Number(values[name]) };
}

// The team whose channel this is, once we know the person may act for it.
async function actingTeam(interaction: any, links: Link[]): Promise<DiscordTeam> {
  const team = await prisma.discordTeam.findUnique({ where: { guildId_channelId: { guildId: interaction.guild_id, channelId: interaction.channel_id } } });
  if (!team) throw new Problem('This is not a team channel yet. Staff can set it up with `/team`.');
  const roles: string[] = interaction.member.roles;
  const isCaptain = team.mentionIsRole ? roles.includes(team.mentionId) : team.mentionId === interaction.member.user.id;
  if (!isCaptain && !links.some(l => l.staffRoleId && roles.includes(l.staffRoleId))) throw new Problem('Only this team\u2019s captain or tournament staff can do that.');
  return team;
}

function chooseMatch(matches: MatchRow[], id: string) {
  if (!matches.length) throw new Problem('Your team has no open match right now.');
  const match = id ? matches.find(m => m.id === id) : matches.length === 1 ? matches[0] : null;
  if (!match) throw new Problem('Your team has more than one open match. Choose one in the `match` option.');
  return match;
}

async function connect(interaction: any) {
  if (!managesServer(interaction.member.permissions)) throw new Problem('Only someone who can manage this server can connect it.');
  const get = optionsOf(interaction.data);
  const link = await prisma.discordLink.findUnique({ where: { codeHash: hash(get.text('code').toUpperCase()) }, include: { tournament: true } });
  if (!link || !link.codeExpiresAt || link.codeExpiresAt < new Date() || link.tournament.deletedAt) throw new Problem('That code is wrong or has expired. Get a new one from the tournament page in the Gamersify admin area.');
  const guild = await discord<{ name: string }>('GET', `/guilds/${interaction.guild_id}`);
  const next = { ...link, guildId: interaction.guild_id as string, guildName: guild.name, staffChannelId: get.text('staff-channel'), staffRoleId: get.text('staff-role'), boardMessageId: null, boardText: null };
  // Posting the board first proves the bot can write in the staff channel.
  const { tournament, id, ...data } = next;
  try {
    await send(next.staffChannelId, message(`**${plain(tournament.name)}** is connected. Scores to approve and the live board appear here.`));
  } catch (e) {
    if (e instanceof DiscordError && [403, 404].includes(e.status)) throw new Problem(`I cannot post in <#${next.staffChannelId}>. Add me to that channel, then run \`/connect\` again.`);
    throw e;
  }
  const { count } = await prisma.discordLink.updateMany({ where: { id, codeHash: link.codeHash }, data: { guildId: data.guildId, guildName: data.guildName, staffChannelId: data.staffChannelId, staffRoleId: data.staffRoleId, boardMessageId: null, boardText: null, codeHash: null, codeExpiresAt: null } });
  if (!count) throw new Problem('That code has just been used.');
  await updateBoard(next, tournament.name).catch(report);
  return `Connected to **${plain(tournament.name)}**. Next, choose each team\u2019s private channel: open it and run \`/team\`.`;
}

async function linkTeam(interaction: any) {
  const links = await connectedTo(interaction.guild_id);
  if (!links.length) throw new Problem('Connect this server to a tournament first, with `/connect`.');
  if (!managesServer(interaction.member.permissions) && !links.some(l => interaction.member.roles.includes(l.staffRoleId))) throw new Problem('Only tournament staff can choose team channels.');
  const get = optionsOf(interaction.data);
  const teamId = get.text('team');
  const team = links.some(l => l.tournament.participants.includes(teamId)) ? await prisma.team.findUnique({ where: { id: teamId } }) : null;
  if (!team) throw new Problem('Choose a team from the list. Only teams entered in the tournament are shown.');
  const channelId = get.text('channel') || interaction.channel_id;
  if (links.some(l => l.staffChannelId === channelId)) throw new Problem('That is the staff channel. Choose the team\u2019s own private channel.');
  const mentionId = get.text('captain');
  const role = interaction.data.resolved?.roles?.[mentionId];
  if (mentionId === interaction.guild_id) throw new Problem('Choose the captain, or a role only this team has. Everyone in the server has that one.');
  const captain: Mention = { mentionId, mentionIsRole: Boolean(role) };
  try {
    await send(channelId, message(`This is now the channel of **${plain(team.name)}**. ${mentionText(captain)}, you get match reminders here. Use \`/room\` to send a room code to your opponent and \`/result\` to send your score.`, [captain]));
  } catch (e) {
    if (e instanceof DiscordError && [403, 404].includes(e.status)) throw new Problem(`I cannot post in <#${channelId}>. Add me to that channel, then run \`/team\` again.`);
    throw e;
  }
  const guildId = interaction.guild_id;
  const old = await prisma.discordTeam.findFirst({ where: { guildId, channelId, teamId: { not: teamId } }, include: { team: true } });
  await prisma.$transaction([
    prisma.discordTeam.deleteMany({ where: { guildId, OR: [{ teamId }, { channelId }] } }),
    prisma.discordTeam.create({ data: { guildId, teamId, channelId, ...captain } }),
  ]);
  return [
    `<#${channelId}> is now the channel of **${plain(team.name)}**.`,
    old && `It belonged to **${plain(old.team.name)}** before, so choose a new channel for them.`,
    role && !role.mentionable && 'That role cannot be mentioned by others, so its members will not get a notification. Turn on "Allow anyone to @mention this role" in the role\u2019s settings.',
  ].filter(Boolean).join('\n');
}

async function sendRoom(interaction: any) {
  const links = await connectedTo(interaction.guild_id);
  const team = await actingTeam(interaction, links);
  const get = optionsOf(interaction.data);
  const match = chooseMatch(await openMatches(links, team.teamId, BEFORE_RESULT), get.text('match'));
  const roomId = get.text('code').slice(0, 50), roomPassword = get.text('password').slice(0, 50) || null;
  await prisma.match.update({ where: { id: match.id }, data: { roomId, roomPassword } });
  const rival = rivalOf(match, team.teamId), own = rivalOf(match, rival.id);
  const target = await channelOf(interaction.guild_id, rival.id);
  if (!target) return `**${plain(rival.name)}** has no channel here yet, so I could not pass the code on. Ask staff to run \`/team\` for them, then send it again.`;
  // Backticks keep the code easy to copy; one inside it would end them early.
  const code = (value: string) => `\`${value.replace(/`/g, "'")}\``;
  try {
    await send(target.channelId, message(`${mentionText(target)} The room for your match against **${plain(own.name)}** is open. Code: ${code(roomId)}${roomPassword ? `, password: ${code(roomPassword)}` : ''}`, [target]));
  } catch (e) {
    report(e);
    throw new Problem(`I could not post in the channel of **${plain(rival.name)}**. Please tell staff.`);
  }
  return `The room code is with **${plain(rival.name)}**.`;
}

const FILE_LIMIT = 8 * 1024 * 1024;

// Links to files in Discord stop working after a day, so the pictures are sent on to staff.
async function screenshots(interaction: any): Promise<File[]> {
  const get = optionsOf(interaction.data);
  const chosen = SCREENSHOTS.map(name => interaction.data.resolved?.attachments?.[get.text(name)]).filter(Boolean);
  return Promise.all(chosen.map(async (a: any, i: number) => {
    if (!String(a.content_type || '').startsWith('image/')) throw new Problem('Screenshots must be pictures.');
    if (a.size > FILE_LIMIT) throw new Problem('Each screenshot must be smaller than 8 MB.');
    const url = new URL(a.url);
    if (!['cdn.discordapp.com', 'media.discordapp.net'].includes(url.hostname) && !process.env.DISCORD_API_URL) throw new Problem('That screenshot could not be read. Send it again.');
    const response = await fetch(url, { signal: AbortSignal.timeout(20000) });
    if (!response.ok) throw new Problem('That screenshot could not be read. Send it again.');
    const type = String(a.content_type).split(';')[0];
    return { name: `screenshot-${i + 1}.${type.split('/')[1].replace(/[^a-z0-9]/g, '') || 'png'}`, type, bytes: await response.arrayBuffer() };
  }));
}

const button = (style: number, label: string, action: string, id: string) => ({ type: 2, style, label, custom_id: `report:${action}:${id}` });
const waitingButtons = (id: string) => [{ type: 1, components: [button(3, 'Approve', 'approve', id), button(4, 'Reject', 'reject', id)] }];
const undoButton = (id: string) => [{ type: 1, components: [button(2, 'Undo', 'undo', id)] }];

function reviewText(m: MatchRow, r: Pick<MatchReport, 'scoreA' | 'scoreB' | 'teamId' | 'sentBy'>, other: { scoreA: number; scoreB: number } | null) {
  const from = r.teamId === m.teamAId ? m.teamA! : m.teamB!;
  return [
    `${scoreText(m, r)}`,
    `${plain(m.tournament.name)}, ${plain(m.roundName)}, match ${plain(m.matchNumber)}, best of ${m.bestOf}. Sent by **${plain(from.name)}** (<@${r.sentBy}>).`,
    agrees(r.scoreA, r.scoreB, other) && 'The other team sent the same score.',
    ...scoreWarnings(m, r.scoreA, r.scoreB, other).map(w => `**Check:** ${w}`),
  ].filter(Boolean).join('\n');
}

const pendingOf = (matchId: string, teamId?: string, exceptId?: string) => prisma.matchReport.findMany({ where: { matchId, teamId, id: { not: exceptId }, status: 'pending' }, orderBy: { createdAt: 'desc' } });

async function replaceReports(reports: MatchReport[], text: string) {
  for (const r of reports) {
    const { count } = await prisma.matchReport.updateMany({ where: { id: r.id, status: 'pending' }, data: { status: 'replaced', decidedAt: new Date() } });
    if (count && r.staffMessageId) await edit(r.staffChannelId, r.staffMessageId, { content: text, components: [] }).catch(report);
  }
}

async function tellTeams(m: MatchRow, guildId: string, text: string, only?: string) {
  const channels = await prisma.discordTeam.findMany({ where: { guildId, teamId: { in: [m.teamAId!, m.teamBId!].filter(id => !only || id === only) } } });
  await Promise.all(channels.map(c => send(c.channelId, message(text)).catch(report)));
}

async function sendResult(interaction: any, rateLimit: RateLimit) {
  if (!rateLimit(`discord-result:${interaction.channel_id}`, 10, 10 * 60 * 1000)) throw new Problem('That is a lot of scores in a short time. Wait 10 minutes, or ask staff.');
  const links = await connectedTo(interaction.guild_id);
  const team = await actingTeam(interaction, links);
  const get = optionsOf(interaction.data);
  const match = chooseMatch(await openMatches(links, team.teamId, OPEN), get.text('match'));
  const link = links.find(l => l.tournamentId === match.tournamentId)!;
  const ours = get.number('our-maps'), theirs = get.number('their-maps');
  if (![ours, theirs].every(n => Number.isInteger(n) && n >= 0 && n <= 9)) throw new Problem('Enter the maps each team won as whole numbers.');
  if (ours === theirs) throw new Problem('A match needs a winner, so the two numbers cannot be the same.');
  const [scoreA, scoreB] = match.teamAId === team.teamId ? [ours, theirs] : [theirs, ours];
  const files = await screenshots(interaction);
  const rival = rivalOf(match, team.teamId);
  const [other = null] = await pendingOf(match.id, rival.id);
  const earlier = await pendingOf(match.id, team.teamId);
  const saved = await prisma.matchReport.create({ data: { matchId: match.id, teamId: team.teamId, scoreA, scoreB, sentBy: interaction.member.user.id, staffChannelId: link.staffChannelId! } });
  try {
    const posted = await send(link.staffChannelId!, message(reviewText(match, saved, other), [], { components: waitingButtons(saved.id), attachments: files.map((f, id) => ({ id, filename: f.name })) }), files);
    await prisma.matchReport.update({ where: { id: saved.id }, data: { staffMessageId: posted.id } });
  } catch (e) {
    report(e);
    await prisma.matchReport.deleteMany({ where: { id: saved.id } });
    throw new Problem('I could not reach the staff channel, so the score was not sent. Please tell staff.');
  }
  await replaceReports(earlier, 'The team sent a newer score for this match. See the message below.');
  await prisma.match.updateMany({ where: { id: match.id, status: { in: BEFORE_RESULT } }, data: { status: 'pending-result' } });
  if (!agrees(scoreA, scoreB, other)) await tellTeams(match, interaction.guild_id, `**${plain(rivalOf(match, rival.id).name)}** sent this score to staff: ${scoreText(match, saved)}. If it is wrong, send yours with \`/result\`.`, rival.id);
  return `Sent to staff: ${scoreText(match, saved)}. You will hear here once it is approved.`;
}

async function decide(interaction: any, { audit, saveResult }: Options) {
  const [, action, id] = String(interaction.data.custom_id).split(':');
  const found = await prisma.matchReport.findUnique({ where: { id }, include: { match: { include: { ...teams, tournament: { include: { discord: true } } } } } });
  const link = found?.match.tournament.discord;
  // The message must be the one we posted, in the server this tournament is connected to now.
  if (!found || !link || link.guildId !== interaction.guild_id || found.staffChannelId !== interaction.channel_id) throw new Problem('This score is no longer connected to this server.');
  if (!link.staffRoleId || !interaction.member.roles.includes(link.staffRoleId)) throw new Problem('Only tournament staff can do that.');
  const m = found.match;
  const person = interaction.member.user;
  const actor = { userId: `discord:${person.id}`, email: `${person.username} (Discord)`, role: 'Match Admin' };
  const show = (content: string, components: object[]) => edit(found.staffChannelId, found.staffMessageId ?? interaction.message.id, message(content, [], { components }));
  const claim = async (from: string, to: string) => (await prisma.matchReport.updateMany({ where: { id, status: from }, data: { status: to, decidedBy: actor.email, decidedAt: new Date() } })).count > 0;
  const text = reviewText(m, found, null);

  if (action === 'approve') {
    if (!await claim('pending', 'approved')) throw new Problem('Someone has already dealt with this score.');
    const problem = !OPEN.includes(m.status) || m.deletedAt ? 'This match already has a result on the site.'
      : ![m.teamAId, m.teamBId].includes(found.teamId) ? 'The teams in this match have changed since this score was sent.' : '';
    if (problem) {
      await prisma.matchReport.update({ where: { id }, data: { status: 'replaced' } });
      await show(`${text}\n\n${problem}`, []);
      throw new Problem(problem);
    }
    let failure = '';
    try {
      const result = await saveResult(actor, m.id, {
        scoreA: found.scoreA, scoreB: found.scoreB, status: 'completed', reason: `Approved in Discord: ${m.teamA!.name} ${found.scoreA}, ${m.teamB!.name} ${found.scoreB}`,
        evidenceUrl: found.staffMessageId ? `https://discord.com/channels/${interaction.guild_id}/${found.staffChannelId}/${found.staffMessageId}` : '',
      });
      if (result.__type === 'error') failure = result.message!;
    } catch (e) {
      report(e);
      failure = 'The site could not save this result. Look at the match there before you try again.';
    }
    if (failure) {
      await claim('approved', 'pending');
      throw new Problem(failure);
    }
    const { pointsFinalized } = await prisma.tournament.findUniqueOrThrow({ where: { id: m.tournamentId } });
    await show(`${text}\n\nApproved by <@${person.id}>. The result is on the site.${pointsFinalized ? ' It was the last match, so the tournament is finished.' : ''}`, pointsFinalized ? [] : undoButton(id));
    await replaceReports(await pendingOf(m.id), 'Staff approved the other score for this match.');
    await tellTeams(m, interaction.guild_id, `Staff approved your result: ${scoreText(m, found)}.`);
  } else if (action === 'reject') {
    if (!await claim('pending', 'rejected')) throw new Problem('Someone has already dealt with this score.');
    await audit(actor, 'DISCORD_RESULT_REJECTED', 'match', m.id, `${found.scoreA}-${found.scoreB}`);
    await show(`${text}\n\nRejected by <@${person.id}>.`, []);
    await tellTeams(m, interaction.guild_id, `Staff did not accept this score: ${scoreText(m, found)}. Check it and send it again with \`/result\`, or ask staff why.`, found.teamId);
  } else if (action === 'undo') {
    if (!await claim('approved', 'pending')) throw new Problem('Someone has already undone this.');
    try {
      await undoResult(m.id, found);
    } catch (e) {
      await claim('pending', 'approved');
      if (e instanceof CannotUndo) throw new Problem(e.message);
      throw e;
    }
    await audit(actor, 'DISCORD_RESULT_UNDONE', 'match', m.id, `${found.scoreA}-${found.scoreB}`);
    await show(`${text}\n\nUndone by <@${person.id}>. It is waiting for a decision again.`, waitingButtons(id));
    await tellTeams(m, interaction.guild_id, `Staff are looking again at this result: ${scoreText(m, found)}.`);
  }
  await updateBoard(await prisma.discordLink.findUniqueOrThrow({ where: { id: link.id } }), m.tournament.name).catch(report);
}

async function suggestions(interaction: any) {
  const focused = (interaction.data.options ?? []).find((o: any) => o.focused);
  const typed = String(focused?.value ?? '').toLowerCase();
  const links = await connectedTo(interaction.guild_id);
  const pick = (all: { name: string; value: string }[]) => all.filter(c => c.name.toLowerCase().includes(typed)).slice(0, 25).map(c => ({ ...c, name: c.name.slice(0, 100) }));
  if (focused?.name === 'team') {
    if (!managesServer(interaction.member.permissions) && !links.some(l => interaction.member.roles.includes(l.staffRoleId))) return [];
    const entered = await prisma.team.findMany({ where: { id: { in: links.flatMap(l => l.tournament.participants) }, deletedAt: null }, orderBy: { name: 'asc' } });
    return pick(entered.map(t => ({ name: t.name, value: t.id })));
  }
  const team = await prisma.discordTeam.findUnique({ where: { guildId_channelId: { guildId: interaction.guild_id, channelId: interaction.channel_id } } });
  if (!team) return [];
  const matches = await openMatches(links, team.teamId, interaction.data.name === 'room' ? BEFORE_RESULT : OPEN);
  return pick(matches.map(m => ({ name: `${m.tournament.name}, ${m.roundName}: against ${rivalOf(m, team.teamId).name}`, value: m.id })));
}

// Discord wants an answer within 3 seconds, so the work goes on after it.
function later(work: Promise<unknown>) {
  const done = work.catch(report);
  (globalThis as any).EdgeRuntime?.waitUntil(done);
}

const PRIVATE = 64;
const problemText = (e: unknown) => {
  if (e instanceof Problem) return e.message;
  report(e);
  return 'Something went wrong, so this may not have been saved. Try again in a minute.';
};

export function discordRoutes(options: Options): Record<string, any[]> {
  const { staffOnly, audit, rateLimit } = options;
  const commands: Record<string, (interaction: any) => Promise<string>> = { connect, team: linkTeam, room: sendRoom, result: i => sendResult(i, rateLimit) };
  const staff = staffOnly('Tournament Admin', ORGANISER_ROLE);
  const load = async ({ user, params }: RouteContext) => {
    const tournament = await prisma.tournament.findFirst({ where: { id: params.id, deletedAt: null }, include: { discord: true } });
    return tournament && canRun(user, tournament) ? tournament : null;
  };
  const missing = () => error('Tournament not found.', 404);

  return {
    'POST /api/discord/interactions': [async ({ req, body }: RouteContext) => {
      const raw = (req as any).rawBody as Buffer | undefined;
      if (!discordReady() || !raw) return error('Not found', 401);
      const { verify_key } = await currentApp();
      if (!await isFromDiscord(verify_key, String(req.headers['x-signature-ed25519']), String(req.headers['x-signature-timestamp'] ?? ''), raw)) return error('Bad signature', 401);
      if (body.type === 1) return json({ type: 1 });
      if (!body.guild_id || !body.member) return json({ type: 4, data: { content: 'Use this in a server.', flags: PRIVATE } });
      if (body.type === 4) return json({ type: 8, data: { choices: await suggestions(body) } });
      const hook = `/webhooks/${body.application_id}/${body.token}`;
      if (body.type === 2 && Object.hasOwn(commands, body.data.name)) {
        later(commands[body.data.name](body).catch(problemText).then(text => discord('PATCH', `${hook}/messages/@original`, message(text))));
        return json({ type: 5, data: ['connect', 'team'].includes(body.data.name) ? { flags: PRIVATE } : {} });
      }
      if (body.type === 3 && String(body.data.custom_id).startsWith('report:')) {
        later(decide(body, options).catch(e => discord('POST', hook, message(problemText(e), [], { flags: PRIVATE }))));
        return json({ type: 6 });
      }
      return json({ type: 4, data: { content: 'I do not know that command.', flags: PRIVATE } });
    }],

    'GET /api/admin/tournaments/:id/discord': [...staff, async (context: RouteContext) => {
      const tournament = await load(context);
      if (!tournament) return missing();
      if (!discordReady()) return json({ state: 'off' });
      const app = await currentApp().catch(e => { report(e); return null; });
      if (!app) return json({ state: 'broken' });
      const link = tournament.discord;
      const entered = await prisma.team.findMany({ where: { id: { in: tournament.participants }, deletedAt: null }, orderBy: { name: 'asc' }, include: { discord: { where: { guildId: link?.guildId ?? '' } } } });
      return json({
        state: link?.guildId ? 'connected' : 'ready',
        invite: `https://discord.com/oauth2/authorize?client_id=${app.id}&scope=bot+applications.commands&permissions=${PERMISSIONS}`,
        server: link?.guildName ?? '', remindBefore: link?.remindBefore ?? 30, remindResult: link?.remindResult ?? 90,
        teams: entered.map(t => ({ name: t.name, linked: t.discord.length > 0 })),
      });
    }],

    // A code that proves, inside Discord, that this person may run this tournament.
    'POST /api/admin/tournaments/:id/discord/code': [...staff, async (context: RouteContext) => {
      const tournament = await load(context);
      if (!tournament) return missing();
      if (!discordReady()) return error('The Discord assistant is not switched on yet.', 409);
      if (!rateLimit(`discord-code:${context.user!.userId}`, 30, 3600 * 1000)) return error('Too many codes made. Try again in an hour.', 429);
      try {
        await setUpDiscord();
      } catch (e) {
        report(e);
        return error('Discord did not accept the assistant\u2019s settings. Check that the bot token is right, then try again.', 502);
      }
      const code = newCode();
      const data = { codeHash: hash(code), codeExpiresAt: new Date(Date.now() + CODE_MINUTES * 60 * 1000) };
      await prisma.discordLink.upsert({ where: { tournamentId: tournament.id }, create: { tournamentId: tournament.id, ...data }, update: data });
      await audit(context.user, 'DISCORD_CODE', 'tournament', tournament.id);
      return json({ code, minutes: CODE_MINUTES }, 201);
    }],

    'PUT /api/admin/tournaments/:id/discord': [...staff, async (context: RouteContext) => {
      const tournament = await load(context);
      if (!tournament?.discord?.guildId) return error('Connect a Discord server first.', 404);
      const [remindBefore, remindResult] = [context.body?.remindBefore, context.body?.remindResult].map(Number);
      if (![remindBefore, remindResult].every(n => Number.isInteger(n) && n >= 0 && n <= 1440)) return error('Enter whole minutes from 0 to 1440.', 400);
      await prisma.discordLink.update({ where: { id: tournament.discord.id }, data: { remindBefore, remindResult } });
      await audit(context.user, 'DISCORD_REMINDERS', 'tournament', tournament.id, `${remindBefore} before, ${remindResult} after`);
      return json({ ok: true });
    }],

    'DELETE /api/admin/tournaments/:id/discord': [...staff, async (context: RouteContext) => {
      const tournament = await load(context);
      if (!tournament?.discord) return missing();
      await prisma.discordLink.delete({ where: { id: tournament.discord.id } });
      await audit(context.user, 'DISCORD_DISCONNECT', 'tournament', tournament.id);
      return json({ ok: true });
    }],
  };
}
