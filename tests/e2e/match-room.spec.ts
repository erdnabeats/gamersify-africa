import type { Page } from '@playwright/test';
import { DEFAULT_POOLS, stateOf } from '../../backend/features/pick-ban-rules';
import { choose, sayYes } from './controls';
import { test, expect } from './fixtures';

const PASSWORD = 'a-long-test-password';
const stamp = Date.now().toString(36);
// A real, tiny picture.
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

async function upload(page: Page, matchId: string) {
  const response = await page.request.post(`/api/manager/matches/${matchId}/screenshots`, { data: { contentType: 'image/png', base64: PIXEL.toString('base64') } });
  return (await response.json()).path as string;
}

// Four teams with a manager each, drawn into a tournament.
async function setUp(admin: Page, id: string, extra: object, pools: object | null) {
  const send = async (method: string, path: string, data: object = {}) => {
    const response = await admin.request.fetch(path, { method, data });
    expect(response.ok(), `${method} ${path}: ${await response.text()}`).toBeTruthy();
    return response.json();
  };
  const { tier } = await send('POST', '/api/admin/tiers', { name: `Tier ${id}`, maxTeams: 4 });
  const teams: { id: string; name: string; email: string }[] = [];
  for (const [i, city] of ['Kano', 'Jos', 'Oyo', 'Edo'].entries()) {
    const name = `${city} ${id}`, email = `room-${i}-${id}@example.test`;
    const roster = ['Captain', 'Player', 'Player', 'Player', 'Player'].map((role, n) => ({ role, inGameName: `${name} ${n}` }));
    const { team } = await send('POST', '/api/admin/teams', { name, tierId: tier.id, roster });
    await send('POST', '/api/admin/team-managers', { email, teamId: team.id, password: PASSWORD, confirmPassword: PASSWORD });
    teams.push({ id: team.id, name, email });
  }
  const cup = (await send('POST', '/api/admin/tournaments', { name: `Room Cup ${id}`, bracketSize: 4, status: 'registration', ...extra })).tournament;
  for (const team of teams) await send('PUT', `/api/admin/tournaments/${cup.id}/register`, { teamId: team.id });
  if (pools) await send('PUT', `/api/admin/tournaments/${cup.id}/map-pools`, { pools });
  const { matches } = await send('POST', `/api/admin/tournaments/${cup.id}/generate-bracket`);
  return { teams, cup, matches: matches as any[] };
}

test('two managers run their match from the bracket: maps, chat, scores, a dispute and the final result', async ({ adminPage: admin, browser }, info) => {
  test.setTimeout(120_000);
  const phone = info.project.name === 'mobile';
  await sayYes(admin);
  const { teams, cup, matches: drawn } = await setUp(admin, `${stamp}${info.project.name[0]}`, {}, DEFAULT_POOLS);
  const [us] = teams;
  const match = drawn.find(m => m.round === 1 && [m.teamAId, m.teamBId].includes(us.id));
  const them = teams.find(t => t !== us && [match.teamAId, match.teamBId].includes(t.id))!;
  const other = teams.find(t => t !== us && t !== them)!;

  const { viewport, userAgent, isMobile, hasTouch } = info.project.use;
  const signIn = async (email: string, button: 'Sign in' | 'Team manager sign-in' = 'Sign in', from = '/') => {
    const page = await (await browser.newContext({ viewport, userAgent, isMobile, hasTouch })).newPage();
    await sayYes(page);
    await page.goto(from);
    await page.getByRole('main').or(page.locator('header')).getByRole('button', { name: button, exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Sign in' });
    await dialog.getByLabel('Email').fill(email);
    await dialog.getByLabel('Password', { exact: true }).fill(PASSWORD);
    await dialog.getByRole('button', { name: 'Sign in' }).click();
    await expect(dialog).toBeHidden();
    return page;
  };
  const room = `/matches/${match.id}/room`;
  // One gets in from the bracket. The other signs in on the room's own page, where an emailed link leads.
  const mine = await signIn(us.email);
  await expect(mine).toHaveURL(/\/manager$/);
  await mine.goto(`/tournaments/${cup.id}`);
  await mine.getByRole('main').getByRole('link').filter({ hasText: 'Open match room' }).filter({ visible: true }).click();
  await expect(mine).toHaveURL(new RegExp(`${room}$`));
  await expect(mine.getByRole('heading', { name: 'Match room' })).toBeVisible();
  const rival = await signIn(them.email, 'Team manager sign-in', room);
  await expect(rival).toHaveURL(new RegExp(`${room}$`));

  // Nobody else can look or act.
  const outsider = await signIn(other.email);
  const visitor = await (await browser.newContext()).newPage();
  const api = (page: Page, method: string, path: string, data?: object) => page.request.fetch(`/api/manager/matches/${match.id}/${path}`, { method, data });
  for (const [page, status] of [[outsider, 404], [visitor, 401], [admin, 403]] as const) {
    for (const [method, path] of [['GET', 'room'], ['POST', 'messages'], ['POST', 'screenshots'], ['PUT', 'result'], ['POST', 'confirm'], ['POST', 'disputes'], ['POST', 'pick-ban']]) {
      expect((await api(page, method, path, method === 'GET' ? undefined : { body: 'x' })).status(), path).toBe(status);
    }
  }

  // Pick and ban, opened by a manager.
  await mine.getByRole('button', { name: 'Start pick and ban' }).click();
  await expect(rival.getByRole('heading', { name: /Your turn: ban a map|bans a map/ })).toBeVisible();
  for (;;) {
    const { pickBan } = await (await api(mine, 'GET', 'room')).json();
    const { next, available } = stateOf(pickBan);
    if (!next) break;
    const page = pickBan.teams[next.team].id === us.id ? mine : rival;
    expect((await page.request.post(`/api/manager/pick-bans/${pickBan.id}/choices`, { data: { turn: pickBan.choices.length, choice: available[0] } })).status()).toBe(200);
  }
  await expect(mine.getByRole('heading', { name: 'Maps are set' })).toBeVisible();

  // Chat reaches the other manager without a reload.
  const show = async (page: Page, name: RegExp) => { if (phone) await page.getByRole('group', { name: 'Show' }).getByRole('button', { name }).click(); };
  await show(mine, /^Chat/);
  await mine.getByLabel('Message', { exact: true }).fill('Lobby is ready, code 4821');
  await mine.getByRole('button', { name: 'Send', exact: true }).click();
  if (phone) await expect(rival.getByRole('button', { name: 'Chat, new message' })).toBeVisible();
  await show(rival, /^Chat/);
  await expect(rival.getByRole('list', { name: 'Messages' })).toContainText('code 4821');
  await show(mine, /^Maps/);
  await show(rival, /^Maps/);

  // Scores, with the limit of each mode.
  const [a, b] = [match.teamAId, match.teamBId].map((id: string) => teams.find(t => t.id === id)!.name);
  const enter = async (map: number, scoreA: number, scoreB: number) => {
    const group = mine.getByRole('group', { name: new RegExp(`^Map ${map}:`) });
    await group.getByLabel(a).fill(String(scoreA));
    await group.getByLabel(b).fill(String(scoreB));
  };
  await expect(mine.getByRole('group', { name: /^Map 3:/ })).toHaveCount(0);
  await enter(1, 251, 180);
  await enter(2, 3, 6);
  await expect(mine.getByText('Enter 250 or less.')).toBeVisible();
  await enter(1, 250, 180);
  // One map each, so a third is asked for.
  await enter(3, 3, 1);
  const shoot = async (map: number) => {
    const group = mine.getByRole('group', { name: new RegExp(`^Map ${map}:`) });
    await group.getByLabel('Add result screenshot').setInputFiles({ name: 'score.png', mimeType: 'image/png', buffer: PIXEL });
    await expect(group.getByAltText('Screenshot 1')).toBeVisible();
  };
  await shoot(1);
  await shoot(2);
  await mine.getByRole('button', { name: 'Send result' }).click();
  await expect(mine.getByText('Add a screenshot of the result of map 3.')).toBeVisible();
  await shoot(3);
  await mine.getByRole('button', { name: 'Send result' }).click();
  await expect(mine.getByText(/^Waiting for .* to confirm your score/)).toBeVisible();
  await expect(rival.getByAltText('Screenshot 1')).toHaveCount(3);
  const [one, two] = [await upload(mine, match.id), await upload(mine, match.id)];
  const good = [{ scoreA: 250, scoreB: 1, screenshots: [one] }, { scoreA: 6, scoreB: 0, screenshots: [two] }];
  expect((await api(mine, 'PUT', 'result', { games: [good[0], { scoreA: 21, scoreB: 0 }] })).status()).toBe(400);
  expect((await api(mine, 'PUT', 'result', { games: [good[0], { ...good[1], screenshots: ['backups/x.json'] }] })).status()).toBe(400);
  expect((await api(mine, 'PUT', 'result', { games: [good[0], { ...good[1], screenshots: [one] }] })).status()).toBe(400);
  expect((await api(rival, 'PUT', 'result', { games: good })).status()).toBe(409);
  expect((await api(mine, 'POST', 'confirm', {})).status()).toBe(403);
  expect((await api(rival, 'POST', 'confirm', { version: 'old' })).status()).toBe(409);

  // The other manager disputes it, with a screenshot.
  await rival.getByRole('button', { name: 'It is wrong' }).click();
  await choose(rival, 'What is the problem?', { label: 'Banned item used' });
  await choose(rival, 'Which map?', '2');
  await rival.getByLabel('What happened?').fill('Their captain used a banned scorestreak.');
  await rival.getByLabel('Attach screenshots').setInputFiles({ name: 'ban.png', mimeType: 'image/png', buffer: PIXEL });
  await expect(rival.getByRole('button', { name: 'Remove screenshot 1' })).toBeVisible();
  await rival.getByRole('button', { name: 'Send dispute' }).click();
  await expect(mine.getByText('An admin is looking at a dispute about this match.')).toBeVisible();
  expect((await api(rival, 'POST', 'disputes', { kind: 'other', reason: 'Again' })).status()).toBe(409);
  const { submission } = await (await api(rival, 'GET', 'room')).json();
  expect((await api(rival, 'POST', 'confirm', { version: submission.version })).status()).toBe(409);

  // An admin sees all of it and settles it.
  await admin.goto('/admin/disputes');
  const card = admin.locator('section').filter({ hasText: cup.name });
  await expect(card).toContainText('Banned item used, map 2');
  await expect(card.getByAltText('Screenshot 1')).toBeVisible();
  await card.getByRole('link', { name: 'See the match room and chat' }).click();
  await show(admin, /^Chat/);
  await expect(admin.getByRole('list', { name: 'Messages' })).toContainText('code 4821');
  await expect(admin.getByRole('button', { name: 'Send', exact: true })).toHaveCount(0);
  await admin.goto('/admin/disputes');
  await choose(card, 'Decision', 'rejected');
  await card.getByLabel('Note about the decision').fill('That scorestreak is allowed.');
  await card.getByRole('button', { name: 'Save decision' }).click();
  await expect(rival.getByText('That scorestreak is allowed.')).toBeVisible();

  // Then the score is confirmed, the bracket moves on and the maps go public.
  await rival.getByRole('button', { name: 'Confirm score' }).click();
  await expect(rival.getByText('This result is final.')).toBeVisible();
  await expect(mine.getByText('This result is final.')).toBeVisible();
  const { matches } = await (await visitor.request.get(`/api/public/tournaments/${cup.id}/bracket`)).json();
  const final = matches.find((m: any) => m.round === 2);
  expect([final.teamAId, final.teamBId]).toContain(match.teamAId);
  const { maps } = await (await visitor.request.get(`/api/public/matches/${match.id}`)).json();
  expect(maps.map((m: any) => [m.mode, m.scoreA, m.scoreB])).toEqual([['Hardpoint', 250, 180], ['Search and Destroy', 3, 6], ['Control', 3, 1]]);
  expect(maps.every((m: any) => m.map)).toBeTruthy();
  expect((await api(mine, 'PUT', 'result', { games: good })).status()).toBe(409);
});

test('managers can finish a Round Robin by themselves', async ({ adminPage: admin, browser }, info) => {
  const { teams, cup, matches } = await setUp(admin, `${stamp}l${info.project.name[0]}`, { format: 'Round Robin' }, null);
  const managers = new Map<string, Page>();
  for (const { id, email } of teams) {
    const page = await (await browser.newContext()).newPage();
    expect((await page.request.post('/api/auth/login', { data: { email, password: PASSWORD } })).ok()).toBeTruthy();
    managers.set(id, page);
  }
  expect(matches).toHaveLength(6);
  for (const m of matches) {
    const [a, b] = [managers.get(m.teamAId)!, managers.get(m.teamBId)!];
    const sent = await a.request.put(`/api/manager/matches/${m.id}/result`, { data: { games: [{ scoreA: 250, scoreB: 100, screenshots: [await upload(a, m.id)] }, { scoreA: 6, scoreB: 2, screenshots: [await upload(a, m.id)] }] } });
    expect(sent.ok(), await sent.text()).toBeTruthy();
    const { submission } = await (await b.request.get(`/api/manager/matches/${m.id}/room`)).json();
    const confirmed = await b.request.post(`/api/manager/matches/${m.id}/confirm`, { data: { version: submission.version } });
    expect(confirmed.ok(), await confirmed.text()).toBeTruthy();
  }
  expect((await (await admin.request.get(`/api/public/tournaments/${cup.id}`)).json()).tournament.status).toBe('completed');
});
