import type { Page } from '@playwright/test';
import { choose as pick, sayYes } from './controls';
import { stateOf } from '../../backend/features/pick-ban-rules';
import { test, expect } from './fixtures';

const PASSWORD = 'a-long-test-password';
const stamp = Date.now().toString(36);

test('only the two team managers pick and ban, in turn, and the maps go public once set', async ({ adminPage: admin, browser }, info) => {
  const id = `${stamp}${info.project.name[0]}`;
  const names = [`Kano ${id}`, `Jos ${id}`, `Oyo ${id}`];
  await sayYes(admin);
  const send = async (method: string, path: string, data: object = {}) => {
    const response = await admin.request.fetch(path, { method, data });
    expect(response.ok(), `${method} ${path}: ${await response.text()}`).toBeTruthy();
    return response.json();
  };
  const { tier } = await send('POST', '/api/admin/tiers', { name: `Tier p${id}`, maxTeams: 4 });
  const teamIds: string[] = [];
  const email = (i: number) => `manager-${i}-${id}@example.test`;
  for (const [i, name] of names.entries()) {
    const roster = ['Captain', 'Player', 'Player', 'Player', 'Player'].map((role, n) => ({ role, inGameName: `${name} ${n}` }));
    teamIds.push((await send('POST', '/api/admin/teams', { name, tierId: tier.id, roster })).team.id);
    await send('POST', '/api/admin/team-managers', { email: email(i), teamId: teamIds[i], password: PASSWORD, confirmPassword: PASSWORD });
  }
  const cup = (await send('POST', '/api/admin/tournaments', { name: `Pick Cup ${id}`, bracketSize: 4, status: 'registration' })).tournament;
  for (const teamId of teamIds.slice(0, 2)) await send('PUT', `/api/admin/tournaments/${cup.id}/register`, { teamId });

  await admin.goto(`/admin/tournaments/${cup.id}`);
  await admin.getByRole('button', { name: 'Turn on pick and ban' }).click();
  await expect(admin.getByRole('heading', { name: 'Pick and ban is on' })).toBeVisible();
  // Saving the other details must leave it on.
  await admin.getByRole('button', { name: 'Save details' }).click();
  await expect(admin.getByText('Tournament saved.')).toBeVisible();
  const match = (await send('POST', `/api/admin/tournaments/${cup.id}/generate-bracket`)).matches[0];
  await admin.goto(`/admin/matches/${cup.id}`);
  await admin.getByRole('button', { name: new RegExp(names[0]) }).click();
  await pick(admin, 'Who goes first', { label: names[0] });
  await admin.getByRole('button', { name: 'Open pick and ban' }).click();
  await expect(admin.getByText(/We emailed the manager of/)).toContainText(names[1]);

  const signIn = async (i: number, from: string) => {
    const page = await (await browser.newContext()).newPage();
    await page.goto(from);
    await page.getByRole('main').or(page.locator('header')).getByRole('button', { name: from === '/' ? 'Sign in' : 'Team manager sign-in', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Sign in' });
    await dialog.getByLabel('Email').fill(email(i));
    await dialog.getByLabel('Password', { exact: true }).fill(PASSWORD);
    await dialog.getByRole('button', { name: 'Sign in' }).click();
    await expect(dialog).toBeHidden();
    return page;
  };
  // One follows the emailed link. The other signs in as usual and sees the notice.
  const first = await signIn(0, '/pick-and-ban');
  const second = await signIn(1, '/');
  await second.getByRole('link', { name: 'Open pick and ban' }).click();
  await expect(first.getByRole('heading', { name: 'Your turn: ban a map' })).toBeVisible();
  await expect(second.getByText('Waiting for the other team.')).toBeVisible();
  await expect(second.getByRole('button', { name: /confirm/i })).toHaveCount(0);

  // The server refuses everyone whose turn it is not, whatever the page shows.
  const { pickBans: [mine] } = await (await first.request.get('/api/manager/pick-bans')).json();
  const choose = async (page: Page, turn = 0, choice = 'Summit') => (await page.request.post(`/api/manager/pick-bans/${mine.id}/choices`, { data: { turn, choice } })).status();
  const outsider = await signIn(2, '/pick-and-ban');
  await expect(outsider.getByText('No pick and ban is open for your team.')).toBeVisible();
  const visitor = await (await browser.newContext()).newPage();
  expect([await choose(visitor), await choose(admin), await choose(outsider), await choose(second), await choose(first, 0, 'Not a map'), await choose(first, 3)]).toEqual([401, 403, 404, 409, 400, 409]);
  // While it is open, nothing about it is public.
  expect((await (await visitor.request.get(`/api/public/matches/${match.id}`)).json()).pickBan).toBeNull();

  // Each team takes a turn on its own page, and the other page follows by itself.
  for (const page of [first, second]) {
    await expect(page.getByRole('heading', { name: 'Your turn: ban a map' })).toBeVisible();
    await page.locator('article').getByRole('button').first().click();
    await page.getByRole('button', { name: /^Confirm/ }).click();
    await expect(page.getByText('Waiting for the other team.')).toBeVisible();
  }
  // The rest goes straight to the server, to keep the test short.
  for (;;) {
    const { pickBans: [now] } = await (await first.request.get('/api/manager/pick-bans')).json();
    const { next, available } = stateOf(now);
    if (!next) break;
    expect(await choose(next.team ? second : first, now.choices.length, available[0])).toBe(200);
  }
  await expect(second.getByRole('heading', { name: 'Maps are set' })).toBeVisible();
  await expect(second.locator('article')).toContainText('Game 3');

  await visitor.goto(`/matches/${match.id}`);
  await expect(visitor.getByRole('heading', { name: 'Maps for this match' })).toBeVisible();
  await expect(visitor.locator('main')).toContainText('Game 3');
});
