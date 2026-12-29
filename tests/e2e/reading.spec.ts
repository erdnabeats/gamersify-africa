import type { Page } from '@playwright/test';
import type { ReadLine } from '../../backend/features/reading-rules';
import { choose, sayYes } from './controls';
import { test, expect } from './fixtures';

const PASSWORD = 'a-long-test-password';
const stamp = Date.now().toString(36);
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

// The service that reads pictures is played by the test. Everything after it is real.
test('player numbers come from the result screenshots and count once the result is final', async ({ adminPage: admin, browser }, info) => {
  const id = `${stamp}${info.project.name[0]}`;
  const send = async (page: Page, method: string, path: string, data: object = {}) => {
    const response = await page.request.fetch(path, { method, data });
    expect(response.ok(), `${method} ${path}: ${await response.text()}`).toBeTruthy();
    return response.json();
  };
  const { tier } = await send(admin, 'POST', '/api/admin/tiers', { name: `Read ${id}`, maxTeams: 4 });
  const { viewport, userAgent, isMobile, hasTouch } = info.project.use;
  const teams: { id: string; name: string; page: Page }[] = [];
  for (const city of ['Lagos', 'Accra', 'Dakar', 'Tunis']) {
    const name = `${city} ${id}`, email = `read-${city.toLowerCase()}-${id}@example.test`;
    const roster = ['Captain', 'Player', 'Player', 'Player', 'Player'].map((role, n) => ({ role, inGameName: `${name} ${n}` }));
    const { team } = await send(admin, 'POST', '/api/admin/teams', { name, tierId: tier.id, roster });
    await send(admin, 'POST', '/api/admin/team-managers', { email, teamId: team.id, password: PASSWORD, confirmPassword: PASSWORD });
    const page = await (await browser.newContext({ viewport, userAgent, isMobile, hasTouch })).newPage();
    await sayYes(page);
    await send(page, 'POST', '/api/auth/login', { email, password: PASSWORD });
    teams.push({ id: team.id, name, page });
  }
  const { tournament: cup } = await send(admin, 'POST', '/api/admin/tournaments', { name: `Read Cup ${id}`, bracketSize: 4, status: 'registration' });
  for (const team of teams) await send(admin, 'PUT', `/api/admin/tournaments/${cup.id}/register`, { teamId: team.id });
  const match = (await send(admin, 'POST', `/api/admin/tournaments/${cup.id}/generate-bracket`)).matches.find((m: any) => m.round === 1);
  const [a, b] = [match.teamAId, match.teamBId].map((x: string) => teams.find(t => t.id === x)!);
  const [mine, rival] = [a.page, b.page];
  const readings = `/api/manager/matches/${match.id}/readings`;

  // Before the reader is switched on, it says so, and nobody can read or save pictures that are not theirs.
  const { roster } = await send(mine, 'GET', readings) as { roster: { id: string; name: string; teamId: string }[] };
  const own = (await send(mine, 'POST', `/api/manager/matches/${match.id}/screenshots`, { contentType: 'image/png', base64: PIXEL.toString('base64') })).path;
  const status = async (page: Page, method: string, path: string, data?: object) => (await page.request.fetch(path, { method, data })).status();
  expect(await status(rival, 'POST', `${readings}/1`, { screenshots: [own] })).toBe(400);
  expect(await status(mine, 'POST', `${readings}/9`, { screenshots: [own] })).toBe(400);
  expect(await status(rival, 'PUT', `${readings}/1`, { screenshots: [own], lines: [] })).toBe(400);
  expect(await status(admin, 'PUT', `${readings}/1`, { screenshots: [own], lines: [] })).toBe(403);
  expect(await status(admin, 'GET', `/api/admin/matches/${match.id}/readings`)).toBe(200);

  const lines: ReadLine[] = [a, b].flatMap((team, t) => roster.filter(p => p.teamId === team.id).map((p, n) => ({ name: `TAG ${p.name}`, teamId: team.id, playerId: t && n === 4 ? '' : p.id, kills: 30 - n - t * 5, deaths: 20, assists: n, score: 3000, objective: 60 + n, damage: null, mvp: !t && !n })));
  lines[9].name = 'StrangeName';
  let reads = 0;
  await mine.route(`**${readings}`, async route => { const response = await route.fetch(); await route.fulfill({ response, json: { ...await response.json(), on: true } }); });
  await mine.route(`**${readings}/*`, async route => {
    if (route.request().method() !== 'POST') return route.continue();
    if (++reads === 1) return route.fulfill({ status: 503, json: { error: 'The screenshot reader is busy or has reached its free limit. Try again later, or send the result without player numbers.' } });
    const hardpoint = route.request().url().endsWith('/1');
    return route.fulfill({ json: { lines, scoreA: hardpoint ? 250 : 9, scoreB: hardpoint ? 170 : 5, map: '', warnings: [] } });
  });

  await mine.goto(`/matches/${match.id}/room`);
  const map = (n: number) => mine.getByRole('group', { name: new RegExp(`^Map ${n}:`) });
  const shoot = (n: number) => map(n).getByLabel('Add result screenshot').setInputFiles({ name: 'end.png', mimeType: 'image/png', buffer: PIXEL });
  await shoot(1);
  await expect(map(1).getByText(/reached its free limit/)).toBeVisible();
  await map(1).getByRole('button', { name: 'Read it again' }).click();
  await expect(map(1).getByRole('heading', { name: 'Player numbers from your screenshot' })).toBeVisible();
  await expect(map(1).getByLabel(a.name, { exact: true }).first()).toHaveValue('250');
  // The one it did not know is asked about, and a number can be put right.
  await choose(map(1), 'Who is StrangeName?', { label: `${b.name} 4` });
  await map(1).getByRole('button', { name: 'Correct the numbers' }).click();
  await map(1).getByLabel('Kills').first().fill('33');
  await map(1).getByRole('button', { name: 'Done' }).click();
  await expect(map(1).getByRole('table', { name: a.name })).toContainText('33');
  await shoot(2);
  await expect(map(2).getByRole('table', { name: b.name })).toContainText('Left out');
  expect(await mine.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  await mine.getByRole('button', { name: 'Send result' }).click();
  await expect(mine.getByText(/^Waiting for .* to confirm your score/)).toBeVisible();

  // The other manager sees the numbers. They become stats only when the score is confirmed.
  await rival.goto(`/matches/${match.id}/room`);
  await expect(rival.getByRole('table', { name: a.name }).first()).toContainText('33');
  const stats = async () => (await (await admin.request.get(`/api/public/matches/${match.id}`)).json()).playerStats as any[];
  expect(await stats() ?? []).toHaveLength(0);
  await rival.getByRole('button', { name: 'Confirm score' }).click();
  await expect(rival.getByText('This result is final.')).toBeVisible();
  await expect.poll(async () => (await stats()).length).toBe(19);
  const captain = (await stats()).find(s => s.playerId === lines[0].playerId && s.mapNumber === 1);
  expect([captain.kills, captain.objective, captain.mvp, captain.mode]).toEqual([33, 60, true, 'Hardpoint']);
  const { submission } = await send(mine, 'GET', `/api/manager/matches/${match.id}/room`);
  expect(await status(mine, 'PUT', `${readings}/1`, { screenshots: submission.paths[0], lines })).toBe(409);
});

test('an admin can try the reader on a picture', async ({ adminPage: admin, browser }) => {
  const url = '/api/admin/read-screenshot';
  expect((await (await browser.newContext()).request.post(url, { data: {} })).status()).toBe(401);
  expect((await admin.request.post(url, { data: { contentType: 'text/html', base64: 'eA==' } })).status()).toBe(400);
  const player = { side: 'left', name: 'KBR Zuma', score: 3985, kills: 31, deaths: 20, assists: 5, time: '01:47', damage: null, mvp: 'gold' };
  await admin.route(`**${url}`, route => route.fulfill({ json: { isResult: true, mode: 'Hardpoint', map: 'COMBINE', leftScore: 250, rightScore: 170, players: [player] } }));
  await admin.goto('/admin/matches');
  await admin.getByLabel('Choose screenshots').setInputFiles({ name: 'end.png', mimeType: 'image/png', buffer: PIXEL });
  const table = admin.getByRole('table', { name: 'Hardpoint COMBINE, 250 to 170' });
  await expect(table.getByRole('row', { name: /KBR Zuma/ })).toContainText('31');
});
