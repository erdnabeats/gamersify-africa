import crypto from 'node:crypto';
import http from 'node:http';
import { sayYes } from './controls';
import { test, expect } from './fixtures';

/*
 * Runs against a stand-in for Discord. Start the API with
 *   DISCORD_BOT_TOKEN=test DISCORD_API_URL=http://localhost:4555
 * and the tests with the same two, plus DATABASE_URL and --workers=1, because there is one stand-in.
 */
const address = process.env.DISCORD_API_URL ?? '';
test.skip(!address.startsWith('http://localhost'), 'Needs the stand-in for Discord');

// The API remembers the bot's key, so it is the same in every run.
const seed = Buffer.concat([Buffer.from('302e020100300506032b657004220420', 'hex'), crypto.createHash('sha256').update('gamersify test').digest()]);
const privateKey = crypto.createPrivateKey({ key: seed, format: 'der', type: 'pkcs8' });
const verifyKey = Buffer.from(crypto.createPublicKey(privateKey).export({ format: 'jwk' }).x!, 'base64url').toString('hex');
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

type Sent = { id: string; channel: string; body: any; raw: string };
const messages: Sent[] = [];
const closed = new Set<string>();
const app: Record<string, unknown> = { id: '900', verify_key: verifyKey };
let commands: any[] = [];

const discord = http.createServer(async (req, res) => {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  const raw = Buffer.concat(chunks).toString('latin1');
  const json = /name="payload_json"\r\n\r\n(.*?)\r\n--/s.exec(raw)?.[1] ?? raw;
  const body = req.headers['content-type']?.includes('json') || raw.includes('payload_json') ? JSON.parse(Buffer.from(json, 'latin1').toString()) : null;
  const answer = (data: unknown, status = 200) => { res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(data)); };
  const [, kind, a, , b] = req.url!.split('/');
  if (kind === 'picture.png') { res.writeHead(200, { 'Content-Type': 'image/png' }).end(PNG); return; }
  if (kind === 'applications') {
    if (req.method === 'PUT') commands = body;
    if (req.method === 'PATCH') Object.assign(app, body);
    return answer(app);
  }
  if (kind === 'guilds') return answer({ id: a, name: 'Test Server' });
  if (kind === 'channels') {
    if (closed.has(a)) return answer({ message: 'Missing Access' }, 403);
    if (req.method === 'PATCH') {
      const old = messages.find(m => m.id === b);
      if (!old) return answer({ message: 'Unknown Message' }, 404);
      Object.assign(old.body, body);
      return answer(old);
    }
    const message = { id: String(messages.length + 1), channel: a, body, raw };
    messages.push(message);
    return answer({ id: message.id });
  }
  if (kind === 'webhooks') { messages.push({ id: String(messages.length + 1), channel: `reply-${req.url!.split("/")[3]}`, body, raw }); return answer({ id: '1' }); }
  answer({ message: 'Unknown' }, 404);
});

test.beforeAll(async () => {
  await new Promise<void>(done => { discord.listen(Number(new URL(address).port), () => done()); });
  // Commands are only sent when they changed, so forget what an earlier run sent.
  const { prisma } = await import('../../backend/lib/prisma-db');
  await prisma.discordSetup.deleteMany();
});
test.afterAll(() => { discord.close(); });

test('teams and staff run a match from Discord', async ({ adminPage: admin }, info) => {
  const id = `${Date.now().toString(36)}${info.project.name[0]}`;
  await sayYes(admin);
  const call = async (method: string, path: string, data: object = {}) => {
    const response = await admin.request.fetch(path, { method, data });
    expect(response.ok(), `${method} ${path}: ${await response.text()}`).toBeTruthy();
    return response.json();
  };

  const { tier } = await call('POST', '/api/admin/tiers', { name: `Tier d${id}`, maxTeams: 20 });
  const teamIds: string[] = [];
  for (const name of [`Kano ${id}`, `Jos ${id}`, `Oyo ${id}`, `Uyo ${id}`]) {
    const roster = ['Captain', 'Player', 'Player', 'Player', 'Player'].map((role, n) => ({ role, inGameName: `${name} ${n}` }));
    teamIds.push((await call('POST', '/api/admin/teams', { name, tierId: tier.id, roster })).team.id);
  }
  const cup = (await call('POST', '/api/admin/tournaments', { name: `Discord Cup ${id}`, bracketSize: 4, status: 'registration' })).tournament;
  for (const teamId of teamIds) await call('PUT', `/api/admin/tournaments/${cup.id}/register`, { teamId });

  const guild = `g${id}`, staffChannel = `staff${id}`, staffRole = `role${id}`;
  let turn = 0;
  const post = async (interaction: object, sign = true) => {
    const body = JSON.stringify(interaction);
    const time = String(Math.floor(Date.now() / 1000));
    const signature = sign ? crypto.sign(null, Buffer.from(time + body), privateKey).toString('hex') : '0'.repeat(128);
    return admin.request.post('/api/discord/interactions', { data: Buffer.from(body), headers: { 'Content-Type': 'application/json', 'x-signature-ed25519': signature, 'x-signature-timestamp': time } });
  };
  type Who = { user: string; roles?: string[]; permissions?: string };
  const base = (who: Who, channel: string) => ({ id: '1', application_id: '900', token: `t${id}${++turn}`, guild_id: guild, channel_id: channel, member: { user: { id: who.user, username: who.user }, roles: who.roles ?? [], permissions: who.permissions ?? '0' } });
  const reply = async (token: string) => {
    await expect.poll(() => messages.some(m => m.channel === `reply-${token}`)).toBeTruthy();
    return String(messages.find(m => m.channel === `reply-${token}`)!.body.content);
  };
  const run = async (who: Who, channel: string, name: string, options: Record<string, unknown>, resolved = {}) => {
    const interaction = { ...base(who, channel), type: 2, data: { name, resolved, options: Object.entries(options).map(([key, value]) => ({ name: key, value })) } };
    const response = await post(interaction);
    expect(response.status()).toBe(200);
    expect((await response.json()).type).toBe(5);
    return reply(interaction.token);
  };
  const press = async (who: Who, button: string) => {
    const interaction = { ...base(who, staffChannel), type: 3, message: { id: '0' }, data: { custom_id: button } };
    expect((await (await post(interaction)).json()).type).toBe(6);
    return interaction.token;
  };
  const inChannel = (channel: string) => messages.filter(m => m.channel === channel).map(m => String(m.body.content));
  const review = () => messages.filter(m => m.channel === staffChannel && m.body.content?.includes('best of')).at(-1)!;
  const buttons = (m: Sent) => (m.body.components?.[0]?.components ?? []).map((c: any) => c.custom_id as string);
  const board = () => messages.filter(m => m.channel === staffChannel && m.body.embeds).at(-1)!.body.embeds[0].description as string;
  const matches = async () => (await call('GET', `/api/public/tournaments/${cup.id}/bracket`)).matches as any[];

  const owner = { user: 'owner', permissions: '32' }, staff = { user: 'judge', roles: [staffRole] };

  await test.step('requests that Discord did not sign are refused', async () => {
    expect((await post({ type: 1 }, false)).status()).toBe(401);
    expect(await (await post({ type: 1 })).json()).toEqual({ type: 1 });
    expect((await admin.request.post('/api/discord/interactions', { data: { type: 1 } })).status()).toBe(401);
  });

  await test.step('a code from the site connects the server', async () => {
    await admin.goto(`/admin/tournaments/${cup.id}`);
    await admin.getByRole('button', { name: 'Get a code' }).click();
    const code = await admin.locator('code[role=status]').innerText();
    expect(commands.map(c => c.name)).toEqual(['connect', 'team', 'room', 'result']);
    expect(app.interactions_endpoint_url).toMatch(/\/api\/discord\/interactions$/);
    const options = { code, 'staff-channel': staffChannel, 'staff-role': staffRole };
    expect(await run(staff, 'lobby', 'connect', options)).toContain('manage this server');
    expect(await run(owner, 'lobby', 'connect', { ...options, code: 'WRONG' })).toContain('wrong or has expired');
    closed.add(staffChannel);
    expect(await run(owner, 'lobby', 'connect', options)).toContain('cannot post');
    closed.delete(staffChannel);
    expect(await run(owner, 'lobby', 'connect', options)).toContain('Connected to');
    expect(await run(owner, 'lobby', 'connect', options)).toContain('wrong or has expired');
    await admin.reload();
    await expect(admin.getByRole('heading', { name: 'Discord assistant is connected to Test Server' })).toBeVisible();
  });

  const all = (await call('POST', `/api/admin/tournaments/${cup.id}/generate-bracket`)).matches as any[];
  const first = all.find(m => m.round === 1 && m.slot === 0);
  const [a, b] = [first.teamAId, first.teamBId];
  const captain = (teamId: string) => ({ user: `cap-${teamId}`, roles: [] });
  const screenshot = { screenshot: 'f1' }, files = { attachments: { f1: { url: `${address}/picture.png`, content_type: 'image/png', size: 100 } } };

  await test.step('staff choose the team channels', async () => {
    const suggest = await (await post({ ...base(staff, `c-${a}`), type: 4, data: { name: 'team', options: [{ name: 'team', value: 'kano', focused: true }] } })).json();
    expect(suggest.data.choices).toEqual([{ name: `Kano ${id}`, value: teamIds[0] }]);
    expect(await run(captain(a), `c-${a}`, 'team', { team: a, captain: `cap-${a}` })).toContain('Only tournament staff');
    expect(await run(staff, `c-${a}`, 'team', { team: 'someone-else', captain: `cap-${a}` })).toContain('from the list');
    for (const teamId of [a, b]) expect(await run(staff, `c-${teamId}`, 'team', { team: teamId, captain: `cap-${teamId}` })).toContain('is now the channel');
  });

  await test.step('a room code only reaches the opponent', async () => {
    expect(await run({ user: 'stranger' }, `c-${a}`, 'room', { code: '1' })).toContain('captain');
    const answer = await run(captain(a), `c-${a}`, 'room', { code: '778899', password: 'pw12' });
    expect(answer).not.toContain('778899');
    expect(inChannel(`c-${b}`).at(-1)).toContain('`778899`');
    expect(inChannel(staffChannel).join()).not.toContain('778899');
    expect(JSON.stringify(await matches())).not.toContain('778899');
  });

  await test.step('reminders go out once', async () => {
    await call('PUT', `/api/admin/matches/${first.id}/schedule`, { scheduledAt: new Date(Date.now() + 20 * 60000).toISOString() });
    const { runDiscord } = await import('../../backend/features/discord/assistant');
    await runDiscord();
    await runDiscord();
    for (const teamId of [a, b]) expect(inChannel(`c-${teamId}`).filter(text => text.includes('starts <t:'))).toHaveLength(1);
    expect(board()).toContain('Coming up (1)');
  });

  await test.step('scores wait for staff', async () => {
    expect(await run(captain(b), `c-${b}`, 'result', { 'our-maps': 2, 'their-maps': 2, ...screenshot }, files)).toContain('needs a winner');
    expect(await run(captain(b), `c-${b}`, 'result', { 'our-maps': 2, 'their-maps': 1, ...screenshot }, files)).toContain('Sent to staff');
    expect(review().raw).toContain('filename="screenshot-1.png"');
    expect(inChannel(`c-${a}`).at(-1)).toContain('If it is wrong');
    expect(await run(captain(a), `c-${a}`, 'result', { 'our-maps': 3, 'their-maps': 0, ...screenshot }, files)).toContain('Sent to staff');
    expect(review().body.content).toContain('do not agree');
    expect((await matches()).find(m => m.id === first.id)).toMatchObject({ status: 'pending-result', winnerId: null });
    const token = await press(captain(a), buttons(review())[0]);
    expect(await reply(token)).toContain('Only tournament staff');
  });

  const [approve, reject] = buttons(review());
  const final = async () => (await matches()).find(m => m.round === 2);

  await test.step('staff reject, approve and undo', async () => {
    await press(staff, reject);
    await expect.poll(() => inChannel(`c-${a}`).at(-1)).toContain('did not accept');
    expect(await reply(await press(staff, approve))).toContain('already dealt with');
    await run(captain(a), `c-${a}`, 'result', { 'our-maps': 2, 'their-maps': 1, ...screenshot }, files);
    const sent = review();
    await press(staff, buttons(sent)[0]);
    await expect.poll(() => buttons(sent).join()).toContain('undo');
    await expect.poll(() => board()).toContain('Finished (1)');
    expect((await matches()).find(m => m.id === first.id)).toMatchObject({ status: 'completed', winnerId: a, scoreA: 2, scoreB: 1 });
    expect((await final()).teamAId).toBe(a);

    await press(staff, buttons(sent)[0]);
    await expect.poll(() => buttons(sent).join()).toContain('approve');
    expect((await matches()).find(m => m.id === first.id)).toMatchObject({ status: 'pending-result', winnerId: null });
    expect((await final()).teamAId).toBeNull();
    await press(staff, buttons(sent)[0]);
    await expect.poll(async () => (await final()).teamAId).toBe(a);
  });

  await test.step('a result cannot be undone once the next match has one', async () => {
    const other = all.find(m => m.round === 1 && m.slot === 1);
    await call('PUT', `/api/admin/matches/${other.id}`, { scoreA: 2, scoreB: 0, status: 'completed' });
    await call('PUT', `/api/admin/matches/${(await final()).id}`, { scoreA: 1, scoreB: 0, status: 'live' });
    const undo = buttons(messages.filter(m => m.channel === staffChannel && buttons(m).join().includes('undo')).at(-1)!)[0];
    expect(await reply(await press(staff, undo))).toContain('already started');
    expect((await final()).teamAId).toBe(a);
  });

  await test.step('disconnecting stops everything', async () => {
    await admin.reload();
    await admin.getByRole('button', { name: 'Disconnect' }).click();
    await expect(admin.getByRole('button', { name: 'Get a code' })).toBeVisible();
    expect(await run(captain(a), `c-${a}`, 'room', { code: '1' })).toContain('no open match');
  });
});
