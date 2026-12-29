import { test, expect, openSection } from './fixtures';
import { choose, sayYes } from './controls';
import type { Page } from '@playwright/test';

const stamp = Date.now().toString(36);
const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

async function addTeam(page: Page, name: string, withLogo = false) {
  await page.goto('/admin/teams/new');
  await page.getByLabel('Team name').fill(name);
  await choose(page, 'Team country', 'Ghana');
  const people = page.getByLabel('In-game name');
  await expect(people).toHaveCount(5);
  for (let i = 0; i < 4; i++) await people.nth(i).fill(`${name} ${i}`);
  await expect(page.getByText('Enough for Battle Royale. Multiplayer needs one more player.')).toBeVisible();
  await people.nth(4).fill(`${name} 4`);
  await expect(page.getByText('The roster is complete.')).toBeVisible();
  if (withLogo) {
    await page.getByLabel('Add team logo').setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: pixel });
    await page.getByRole('button', { name: 'Use picture' }).click();
  }
  await page.getByRole('button', { name: 'Create team' }).click();
  await expect(page.getByText(`${name} saved.`)).toBeVisible();
}

test.describe('Admin area', () => {
  test.beforeEach(async ({ adminPage }) => { await sayYes(adminPage); });

  test('every section opens, and keeps its address after a reload', async ({ adminPage: page }) => {
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('response', r => { if (r.url().includes('/api/') && r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
    for (const name of ['Tournaments', 'Matches', 'Disputes', 'Integrity', 'Seasons', 'Ranking points', 'Teams', 'Team managers', 'Admins', 'Transfer news', 'Prizes and sponsors', 'Activity and exports']) {
      await openSection(page, name);
      await page.waitForLoadState('networkidle');
      await expect(page.getByText('Loading…')).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), name).toBeLessThanOrEqual(0);
    }
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: 'Activity and exports' })).toBeVisible();
    await page.goBack();
    await expect(page.getByRole('heading', { level: 1, name: 'Prizes and sponsors' })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('a tournament can be run from start to finish', async ({ adminPage: page }, info) => {
    const id = `${stamp}${info.project.name[0]}`;
    const [red, blue, cup] = [`Red ${id}`, `Blue ${id}`, `Cup ${id}`];
    await page.goto('/admin/teams');
    await expect(page.getByRole('heading', { name: 'Tiers' })).toBeVisible();
    if (!(await page.getByRole('link', { name: 'New team' }).isVisible())) {
      await page.getByLabel('New tier').fill('Tier 1');
      await page.getByRole('button', { name: 'Add tier' }).click();
      await expect(page.getByRole('link', { name: 'New team' })).toBeVisible();
    }
    await addTeam(page, red, true);
    await addTeam(page, blue);

    await page.goto('/admin/tournaments/new');
    await page.getByLabel('Name', { exact: true }).fill(cup);
    await page.getByLabel('Prize').fill('₦500,000');
    await page.getByRole('button', { name: 'Create tournament' }).click();
    for (const name of [red, blue]) {
      await choose(page, 'Register a team', { label: name });
      await page.getByRole('button', { name: 'Register', exact: true }).click();
      await expect(page.getByRole('button', { name: `Remove ${name}` })).toBeVisible();
    }
    await page.getByRole('button', { name: `Remove ${blue}` }).click();
    await expect(page.getByRole('button', { name: `Remove ${blue}` })).toHaveCount(0);
    await choose(page, 'Register a team', { label: blue });
    await page.getByRole('button', { name: 'Register', exact: true }).click();
    await page.getByRole('button', { name: 'Draw the bracket' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Matches' })).toBeVisible();

    const match = page.getByRole('button', { name: new RegExp(`${red}|${blue}`) });
    await match.click();
    await page.getByLabel(red, { exact: true }).first().fill('3');
    await page.getByLabel(blue, { exact: true }).first().fill('1');
    await expect(page.getByRole('combobox', { name: 'Status' })).toHaveAttribute('data-value', 'completed');
    await page.getByText('Maps won in each mode').click();
    await page.getByRole('group', { name: 'Control' }).getByLabel(red).fill('2');
    await page.getByRole('button', { name: 'Save result' }).click();
    await expect(page.getByText('Final result saved.')).toBeVisible();

    // Saving again must keep the map results.
    await match.click();
    await page.getByRole('button', { name: 'Save result' }).click();
    await expect(page.getByText('Final result saved.')).toBeVisible();
    await match.click();
    await page.getByText('Maps won in each mode').click();
    await expect(page.getByRole('group', { name: 'Control' }).getByLabel(red)).toHaveValue('2');

    // The rules can still change after the final.
    await page.goto('/admin/tournaments');
    await page.getByRole('link', { name: `Manage ${cup}` }).click();
    await expect(page.getByRole('heading', { name: 'This tournament is finished' })).toBeVisible();
    await page.getByLabel('Ruleset').fill('Best of five.');
    await page.getByRole('button', { name: 'Save page' }).click();
    await expect(page.getByText('Tournament page updated.')).toBeVisible();
  });

  test('a team keeps its country, region and weapon roles', async ({ adminPage: page }, info) => {
    const name = `Gold ${stamp}${info.project.name[0]}`;
    await page.request.post('/api/admin/tiers', { data: { name: `Gold tier ${stamp}${info.project.name[0]}`, maxTeams: 10 } });
    await page.goto('/admin/teams/new');
    await choose(page, 'Tier', { label: `Gold tier ${stamp}${info.project.name[0]} (0 of 10 teams)` });
    await page.getByLabel('Team name').fill(name);
    const [teamCountry, captainCountry] = [0, 1].map(i => page.getByRole('combobox', { name: 'Country' }).nth(i));
    const region = page.getByRole('combobox', { name: 'Region' });
    const pick = async (box: typeof region, country: string) => { await box.click(); await page.getByRole('listbox').locator(`[data-value="${country}"]`).click(); };
    await pick(teamCountry, 'Cameroon');
    await expect(region).toHaveAttribute('data-value', 'Central Africa');
    await pick(teamCountry, 'Ghana');
    await expect(region).toHaveAttribute('data-value', 'West Africa');
    await pick(captainCountry, 'United Kingdom');
    for (let i = 0; i < 5; i++) await page.getByLabel('In-game name').nth(i).fill(`${name} ${i}`);
    const captain = page.getByRole('group', { name: `Weapon roles, ${name} 0` });
    await captain.getByRole('button', { name: 'SMG' }).click();
    await captain.getByRole('button', { name: 'Sniper' }).click();
    await page.getByRole('button', { name: 'Create team' }).click();
    await expect(page.getByText(`${name} saved.`)).toBeVisible();

    await page.getByRole('link', { name: `Edit ${name}` }).click();
    await expect(teamCountry).toHaveAttribute('data-value', 'Ghana');
    await expect(captain.getByRole('button', { pressed: true })).toHaveText(['Sniper', 'SMG']);

    const { teams } = await (await page.request.get('/api/public/teams')).json();
    await page.goto(`/teams/${teams.find((t: { name: string }) => t.name === name).id}`);
    await expect(page.getByText('Ghana, West Africa')).toBeVisible();
    await expect(page.getByText('Captain, United Kingdom')).toBeVisible();
    await expect(page.getByText('Sniper, SMG')).toBeVisible();
  });

  test('a ban follows a UID to another team, and the public never sees the UID', async ({ adminPage: page }, info) => {
    const id = `${stamp}${info.project.name[0]}`;
    const uid = `68${Date.now()}`;
    const { tier } = await (await page.request.post('/api/admin/tiers', { data: { name: `Ban tier ${id}`, maxTeams: 10 } })).json();
    const roster = (name: string, first: object) => ['Captain', 'Player', 'Player', 'Player', 'Player'].map((role, i) => ({ role, inGameName: `${name}${i}`, ...(i ? {} : first) }));
    const create = (name: string, first: object) => page.request.post('/api/admin/teams', { data: { name, tierId: tier.id, country: 'Ghana', roster: roster(name, first) } });
    const { team } = await (await create(`Old ${id}`, {})).json();

    await page.goto(`/admin/teams/${team.id}`);
    const card = page.getByRole('listitem').filter({ has: page.getByRole('button', { name: `Remove Old ${id}0` }) });
    await card.getByLabel('UID').fill(uid);
    await page.getByRole('button', { name: 'Save team' }).click();
    await expect(page.getByText(`Old ${id} saved.`)).toBeVisible();
    expect((await create(`New ${id}`, { uid })).status(), 'on another team').toBe(400);

    await page.goto('/admin/integrity');
    await page.getByRole('button', { name: 'Sanctions' }).click();
    await page.getByRole('button', { name: 'New sanction' }).click();
    await choose(page, 'For a', 'player');
    await choose(page, 'Player', { label: `Old ${id}0 (Old ${id})` });
    await choose(page, 'Sanction', 'ban');
    await page.getByLabel('Reason').fill('Cheating');
    await page.getByRole('button', { name: 'Issue sanction' }).click();
    await expect(page.getByText(`UID ${uid}`)).toBeVisible();
    await page.getByRole('button', { name: 'Players', exact: true }).click();
    await page.getByLabel('Search by name, team or UID').fill(uid);
    await expect(page.getByText('Banned', { exact: true })).toBeVisible();

    for (const path of ['teams', `teams/${team.id}`, 'players', 'rankings']) {
      const text = await (await page.request.get(`/api/public/${path}`)).text();
      expect(text, path).toContain(`Old ${id}0`);
      expect(text, path).not.toContain(uid);
    }

    // Deleting the team must not clear the ban.
    expect((await page.request.delete(`/api/admin/teams/${team.id}`)).ok()).toBe(true);
    const refused = await create(`New ${id}`, { uid });
    expect(refused.status()).toBe(400);
    expect(await refused.text()).toContain('banned player');
  });

  test('an owner approves a team manager, who can then sign in', async ({ adminPage: page, browser }, info) => {
    const id = `${stamp}${info.project.name[0]}`;
    const email = `manager-${id}@example.test`;
    const tier = await (await page.request.post('/api/admin/tiers', { data: { name: `Tier ${id}`, maxTeams: 2 } })).json();
    const roster = ['Captain', 'Player', 'Player', 'Player', 'Player'].map((role, i) => ({ role, inGameName: `Green ${i}` }));
    const { team } = await (await page.request.post('/api/admin/teams', { data: { name: `Green ${id}`, tierId: tier.tier.id, roster } })).json();
    const apply = () => page.request.post('/api/public/team-manager-applications', { data: { name: `Ada ${id}`, email, teamId: team.id } });
    expect((await apply()).status()).toBe(201);

    await page.goto('/admin');
    await page.getByRole('link', { name: /team manager application/ }).click();
    const application = page.getByRole('listitem').filter({ hasText: email });
    await application.getByRole('button', { name: 'Decline' }).click();
    await expect(application).toHaveCount(0);
    expect((await apply()).status(), 'can apply again').toBe(201);
    await page.reload();
    await application.getByRole('button', { name: 'Approve' }).click();
    const link = await page.getByLabel('Private sign-in link').inputValue();

    const manager = await (await browser.newContext()).newPage();
    await manager.goto(link);
    await manager.getByLabel('New password (8+ characters)').fill('manager-pass');
    await manager.getByLabel('Confirm new password').fill('manager-pass');
    await manager.getByRole('button', { name: 'Set new password' }).click();
    const signIn = manager.getByRole('dialog', { name: 'Sign in' });
    await signIn.getByLabel('Password', { exact: true }).fill('manager-pass');
    await signIn.getByRole('button', { name: 'Sign in' }).click();
    await expect(manager.getByRole('heading', { level: 1, name: `Green ${id}` })).toBeVisible();

    const accounts = await (await page.request.get('/api/admin/team-managers')).text();
    expect(accounts).toContain(email);
    expect(accounts).not.toMatch(/passwordHash|passwordResetTokenHash/);
  });

  test('stories and seasons can be added and edited', async ({ adminPage: page }, info) => {
    const id = `${stamp}${info.project.name[0]}`;
    // Two stories with the same headline used to fail.
    for (const summary of ['First', 'Second']) {
      await page.goto('/admin/transfers/new');
      await page.getByLabel('Headline').fill(`Move ${id}`);
      await page.getByLabel('Summary').fill(summary);
      await page.getByLabel('Story', { exact: true }).fill('Text');
      await page.getByRole('button', { name: 'Publish story' }).click();
      await expect(page.getByRole('heading', { name: 'Stories' })).toBeVisible();
    }
    await expect(page.getByRole('link', { name: `Edit Move ${id}` })).toHaveCount(2);

    await openSection(page, 'Seasons');
    await page.getByRole('button', { name: 'New season' }).click();
    await page.getByLabel('Season name').fill(`Season ${id}`);
    await page.getByRole('button', { name: 'Create season' }).click();
    await page.getByRole('button', { name: `Edit Season ${id}` }).click();
    await page.getByLabel('End date').fill('2027-06-30');
    await page.getByRole('button', { name: 'Save season' }).click();
    await expect(page.getByRole('listitem').filter({ hasText: `Season ${id}` })).toContainText('2027');
  });
});

test('an owner can back up every table', async ({ adminPage: page }) => {
  const saved = await page.request.post('/api/admin/backup/create');
  expect(saved.ok(), await saved.text()).toBe(true);
});
