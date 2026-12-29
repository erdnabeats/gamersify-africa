import { test, expect, openSection } from './fixtures';
import { choose, sayYes } from './controls';

const stamp = Date.now().toString(36);

test('a host sets up a battle royale, plays two rounds and names a winner', async ({ adminPage: page }, info) => {
  const id = `${stamp}${info.project.name[0]}`;
  const cup = `Royale ${id}`;
  const names = Array.from({ length: 12 }, (_, i) => `Squad ${i + 1} ${id}`);
  await sayYes(page);
  // Only teams with a page on the site are ranked: here the winner and the runner-up.
  const { tier } = await (await page.request.post('/api/admin/tiers', { data: { name: `Royale tier ${id}`, maxTeams: 4 } })).json();
  for (const name of [names[0], names[6]]) {
    const roster = ['Captain', ...Array(4).fill('Player')].map((role, i) => ({ inGameName: `${name} p${i}`, role }));
    expect((await page.request.post('/api/admin/teams', { data: { name, tierId: tier.id, roster } })).ok()).toBe(true);
  }
  const ranked = async () => (await (await page.request.get('/api/public/rankings/battle-royale')).json()).teams.filter((t: any) => names.includes(t.name)).map((t: any) => [t.name, t.points]);

  await openSection(page, 'Battle Royale tournaments');
  await page.getByRole('link', { name: 'New tournament' }).click();
  await page.getByLabel('Name', { exact: true }).fill(cup);
  const round = page.getByRole('group', { name: 'Round 1' });
  const final = page.getByRole('group', { name: 'Final' });

  // More than 25 teams in one lobby is refused before anything is saved.
  await page.getByLabel('Number of teams').fill('60');
  await round.getByLabel('Groups').fill('2');
  await expect(round.getByRole('alert')).toContainText('a lobby holds 25. Use at least 3 groups.');
  await page.getByLabel('Points for 1st place').fill('10');
  await page.getByRole('button', { name: 'Create tournament' }).click();
  await expect(page.locator('.admin-notice')).toContainText('a lobby holds 25');

  await page.getByLabel('Number of teams').fill('12');
  await choose(page, 'How teams are grouped', 'order');
  await round.getByLabel('Lobbies').fill('4');
  await round.getByLabel('Qualify per group').fill('3');
  await final.getByLabel('Lobbies').fill('1');
  await expect(round).toContainText('12 teams, 6 in each group. Each group plays 2 lobbies, and 6 teams go through.');
  await page.getByLabel('Points for 2nd place').fill('6');
  await page.getByLabel('Points for 3rd place').fill('5');
  await page.getByLabel('Points for each kill').fill('1');
  await page.getByRole('button', { name: 'Create tournament' }).click();

  await page.getByLabel('Add teams, one name per line').fill([...names, names[0].toUpperCase()].join('\n'));
  await page.getByRole('button', { name: 'Add teams' }).click();
  await expect(page.getByRole('heading', { name: 'Teams, 12 of 12' })).toBeVisible();
  await page.getByRole('button', { name: 'Draw the groups' }).click();
  await expect(page.getByRole('heading', { name: 'Round 1 lobbies' })).toBeVisible();
  const url = `/api/admin/royale/${page.url().split('/').pop()}`;
  const read = async () => (await (await page.request.get(url)).json()).tournament;
  const first = await read();
  const nameOf = (teamId: string) => first.teams.find((t: any) => t.id === teamId).name;
  expect(first.groups[0].teamIds.map(nameOf)).toEqual(names.slice(0, 6));

  // Enter the first lobby by hand, with a repeated place first.
  await page.getByRole('button', { name: 'Enter result of lobby 1' }).click();
  for (const [i, place] of [2, 1, 3].entries()) await page.getByLabel(`${names[i]}, place`).fill(String(place));
  await page.getByLabel(`${names[2]}, place`).fill('1');
  await page.getByRole('button', { name: 'Save lobby' }).click();
  await expect(page.getByText('Two teams have place 1.')).toBeVisible();
  await page.getByLabel(`${names[2]}, place`).fill('3');
  await page.getByLabel(`${names[0]}, kills`).fill('5');
  await page.getByRole('button', { name: 'Save lobby' }).click();
  await expect(page.getByText(`Won by ${names[1]}`)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Draw the final' })).toBeDisabled();
  expect((await page.request.post(`${url}/advance`, { data: { round: 1 } })).status()).toBe(409);
  expect((await page.request.post(`${url}/undo`)).status()).toBe(409);

  for (const lobby of first.lobbies.slice(1)) {
    const teamIds = first.groups.find((g: any) => g.id === lobby.groupId).teamIds;
    expect((await page.request.put(`${url}/lobbies/${lobby.id}`, { data: { results: teamIds.map((teamId: string, i: number) => ({ teamId, place: i + 1, kills: 0 })) } })).status()).toBe(200);
  }
  await page.reload();
  await page.getByRole('button', { name: 'Draw the final' }).click();
  await expect(page.getByRole('heading', { name: 'Final lobbies' })).toBeVisible();
  const second = await read();
  // Group A: Squad 1 has 6+5+10, Squad 2 has 10+6, Squad 3 has 5+5. Group B went in order.
  expect(second.groups[2].teamIds.map(nameOf)).toEqual([0, 6, 1, 7, 2, 8].map(i => names[i]));
  // Pressing twice, or changing a closed round, does nothing.
  expect((await page.request.post(`${url}/advance`, { data: { round: 1 } })).status()).toBe(409);
  expect((await page.request.put(`${url}/lobbies/${first.lobbies[0].id}`, { data: { results: [] } })).status()).toBe(409);

  await page.getByRole('button', { name: 'Undo this draw' }).click();
  await expect(page.getByRole('heading', { name: 'Round 1 lobbies' })).toBeVisible();
  await page.getByRole('button', { name: 'Draw the final' }).click();
  await page.getByRole('button', { name: 'Enter result of lobby 1' }).click();
  await page.getByLabel(`${names[6]}, place`).fill('1');
  await page.getByLabel(`${names[0]}, place`).fill('2');
  await page.getByRole('button', { name: 'Save lobby' }).click();
  await page.getByRole('button', { name: 'Finish the tournament' }).click();
  await expect(page.getByRole('heading', { name: 'This tournament is finished' })).toBeVisible();
  expect(await ranked()).toEqual([[names[6], 10], [names[0], 8]]);
  await page.getByRole('button', { name: 'Stop giving ranking points' }).click();
  await expect(page.getByRole('heading', { name: 'Gives no ranking points' })).toBeVisible();
  expect(await ranked()).toEqual([]);
  await page.getByRole('button', { name: 'Give ranking points', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Gives ranking points' })).toBeVisible();

  await page.goto('/tournaments');
  await page.getByRole('navigation', { name: 'Game mode' }).getByRole('link', { name: 'Battle Royale' }).click();
  await page.getByRole('link', { name: new RegExp(cup) }).click();
  await expect(page.locator('main')).toContainText(`Winner${names[6]}`);
  await expect(page.getByRole('row').nth(1)).toContainText(names[6]);
  await page.getByRole('button', { name: 'Round 1' }).click();
  await expect(page.getByText('The top 3 go through.')).toHaveCount(2);
  await expect(page.getByRole('row').nth(1)).toContainText(new RegExp(`${names[0]}.*21`));
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  // The three modes lead to each other, and each ranking has its own page.
  await page.goto('/battle-royale');
  await page.getByRole('navigation', { name: 'Battle Royale' }).getByRole('link', { name: 'Team rankings' }).click();
  await expect(page).toHaveURL(/\/rankings\/battle-royale$/);
  await expect(page.getByRole('row', { name: new RegExp(names[6]) })).toContainText('10');
  await page.getByRole('navigation', { name: 'Battle Royale' }).getByRole('link', { name: 'Points history' }).click();
  await expect(page.locator('main')).toContainText(`Winner, ${cup}`);
  await page.getByRole('navigation', { name: 'Game mode' }).getByRole('link', { name: 'Multiplayer' }).click();
  await expect(page).toHaveURL(/\/rankings$/);
  await expect(page.getByRole('navigation', { name: 'Multiplayer' }).getByRole('link', { name: 'Team rankings' })).toHaveAttribute('aria-current', 'page');

  await page.goto('/admin');
  await expect(page.getByRole('heading', { level: 1, name: 'Overview' })).toBeVisible();
  await openSection(page, 'Rankings');
  await page.getByRole('button', { name: 'Battle Royale' }).click();
  await expect(page.getByRole('row', { name: new RegExp(names[0]) })).toContainText('8');
});
