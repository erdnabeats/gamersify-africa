import { sayYes } from './controls';
import { test, expect } from './fixtures';

const PASSWORD = 'a-long-test-password';
const stamp = Date.now().toString(36);

test('a manager enters one team in Battle Royale with four players, then in Multiplayer with five', async ({ adminPage: admin, browser }, info) => {
  test.setTimeout(90_000);
  const id = `${stamp}${info.project.name[0]}`;
  const send = async (method: string, path: string, data: object = {}) => {
    const response = await admin.request.fetch(path, { method, data });
    expect(response.ok(), `${method} ${path}: ${await response.text()}`).toBeTruthy();
    return response.json();
  };
  const { tier } = await send('POST', '/api/admin/tiers', { name: `Modes ${id}`, maxTeams: 4 });
  const name = `Four ${id}`, email = `modes-${id}@example.test`;
  const roster = ['Captain', 'Player', 'Player', 'Player'].map((role, i) => ({ role, inGameName: `${name} ${i}` }));
  const { team } = await send('POST', '/api/admin/teams', { name, tierId: tier.id, roster });
  await send('POST', '/api/admin/team-managers', { email, teamId: team.id, password: PASSWORD, confirmPassword: PASSWORD });
  const cup = (await send('POST', '/api/admin/tournaments', { name: `Five Cup ${id}`, bracketSize: 4, status: 'registration' })).tournament;
  const royale = (await send('POST', '/api/admin/royale', { name: `Drop Cup ${id}`, teamCount: 10, status: 'upcoming', rounds: [{ groups: 1, qualifiers: 0, lobbies: 1 }], placementPoints: [10, 6] })).tournament;
  // Staff cannot put four players in a Multiplayer tournament either.
  expect((await admin.request.put(`/api/admin/tournaments/${cup.id}/register`, { data: { teamId: team.id } })).status()).toBe(409);

  const { viewport, userAgent, isMobile, hasTouch } = info.project.use;
  const page = await (await browser.newContext({ viewport, userAgent, isMobile, hasTouch })).newPage();
  await sayYes(page);
  await page.goto('/manager');
  await page.getByRole('main').getByRole('button', { name: 'Sign in', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Sign in' });
  await dialog.getByLabel('Email').fill(email);
  await dialog.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await dialog.getByRole('button', { name: 'Sign in' }).click();
  await expect(dialog).toBeHidden();

  // Without devices the team can be saved, but not entered.
  await expect(page.getByText(`Add the device and serial number of ${name} 0.`)).toBeVisible();
  expect((await page.request.post(`/api/manager/royale/${royale.id}/register`)).status()).toBe(409);
  const fill = async (i: number) => {
    await page.getByLabel('Device', { exact: true }).nth(i).fill('iPhone 13');
    await page.getByLabel('Device serial number').nth(i).fill(`sn ${id}${i}`);
  };
  for (let i = 0; i < 4; i++) await fill(i);
  await page.getByRole('button', { name: 'Save roster' }).first().click();
  await expect(page.getByText('Roster updated.')).toBeVisible();
  await expect(page.getByLabel('Device serial number').first()).toHaveValue(`SN${id}0`.toUpperCase());
  await expect(page.getByText('Ready to enter')).toHaveCount(1);
  await expect(page.getByText('Multiplayer needs a captain and at least 4 players. Add one more player.')).toBeVisible();

  await page.getByRole('button', { name: 'Tournaments', exact: true }).click();
  await expect(page.getByRole('button', { name: `Register for Five Cup ${id}` })).toBeDisabled();
  await page.getByRole('button', { name: `Register for Drop Cup ${id}` }).click();
  await expect(page.getByText('Team registered for tournament.')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Battle Royale' }).getByRole('listitem').filter({ hasText: `Drop Cup ${id}` })).toContainText('Registered');
  expect((await page.request.get(`/api/public/royale/${royale.id}`).then(r => r.json())).tournament.teams).toMatchObject([{ name, teamId: team.id }]);

  // A fifth player makes the same team ready for Multiplayer.
  await page.getByRole('button', { name: 'My Team', exact: true }).click();
  await page.getByRole('button', { name: 'Add a person' }).click();
  await page.getByLabel('IGN').nth(4).fill(`${name} 4`);
  await fill(4);
  await page.getByRole('button', { name: 'Save roster' }).last().click();
  await expect(page.getByText('Ready to enter')).toHaveCount(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByRole('button', { name: 'Tournaments', exact: true }).click();
  await page.getByRole('button', { name: `Register for Five Cup ${id}` }).click();
  await expect(page.getByRole('region', { name: 'Multiplayer' }).getByRole('listitem').filter({ hasText: `Five Cup ${id}` })).toContainText('Registered');

  // Entered in Multiplayer, the team cannot drop below five.
  await page.getByRole('button', { name: 'My Team', exact: true }).click();
  await page.getByRole('button', { name: `Remove ${name} 4` }).click();
  await page.getByRole('button', { name: 'Save roster' }).first().click();
  await expect(page.getByRole('status').filter({ hasText: 'Multiplayer needs a captain and at least 4 players.' })).toBeVisible();

  // Staff see the serial numbers. The public never does.
  expect(await (await admin.request.get(`/api/admin/teams/${team.id}`)).text()).toContain(`SN${id}0`.toUpperCase());
  const visitor = await (await browser.newContext()).newPage();
  for (const path of ['teams', `teams/${team.id}`, 'players', 'rankings', 'rankings/battle-royale', `royale/${royale.id}`, `tournaments/${cup.id}`, `search?q=${id}`]) {
    const text = await (await visitor.request.get(`http://localhost/api/public/${path}`)).text();
    expect(text, path).not.toContain(`SN${id}0`.toUpperCase());
    expect(text, path).not.toContain('deviceSerial');
  }
  expect((await visitor.request.get(`http://localhost/api/admin/teams/${team.id}`)).status()).toBe(401);
});
