import { test, expect } from './fixtures';
import { choose, sayYes } from './controls';

const stamp = Date.now().toString(36);

test('a Round Robin has every team meet once, and the last result awards the points', async ({ adminPage: page }, info) => {
  const id = `${stamp}${info.project.name[0]}`;
  await sayYes(page);
  const post = async (path: string, data: object) => (await page.request.post(path, { data })).json();
  const { tier } = await post('/api/admin/tiers', { name: `Tier l${id}`, maxTeams: 5 });
  const names = ['Ash', 'Bolt', 'Cove'].map(name => `${name} ${id}`);
  const teamIds: string[] = [];
  for (const name of names) {
    const roster = ['Captain', 'Player', 'Player', 'Player', 'Player'].map((role, i) => ({ role, inGameName: `${name} ${i}` }));
    teamIds.push((await post('/api/admin/teams', { name, tierId: tier.id, roster })).team.id);
  }

  await page.goto('/admin/tournaments/new');
  await page.getByLabel('Name', { exact: true }).fill(`League ${id}`);
  await choose(page, 'Format', { label: 'League only (round robin)' });
  await page.getByRole('button', { name: 'Create tournament' }).click();
  await expect(page).toHaveURL(/tournaments\/(?!new)[^/]+$/);
  const cup = page.url().split('/').pop()!;
  for (const teamId of teamIds) await page.request.put(`/api/admin/tournaments/${cup}/register`, { data: { teamId } });
  await page.reload();
  await expect(page.locator('main')).toContainText('3 teams registered, so 3 matches.');
  await page.getByRole('button', { name: 'Make the schedule' }).click();
  await expect(page).toHaveURL(new RegExp(`matches/${cup}`));
  for (const round of [1, 2, 3]) await expect(page.getByRole('heading', { name: `Round ${round}`, exact: true })).toBeVisible();
  await expect(page.locator('main')).not.toContainText('Final');

  // Bolt beats everyone, and Ash beats Cove.
  const strength = [1, 2, 0];
  const read = async () => (await page.request.get(`/api/public/tournaments/${cup}`)).json();
  const { matches } = await read();
  expect(matches).toHaveLength(3);
  for (const [i, m] of matches.entries()) {
    expect((await read()).tournament.status).toBe('ongoing');
    const aWins = strength[teamIds.indexOf(m.teamAId)] > strength[teamIds.indexOf(m.teamBId)];
    const saved = await page.request.put(`/api/admin/matches/${m.id}`, { data: { scoreA: aWins ? 2 : 1, scoreB: aWins ? 1 : 2, status: 'completed' } });
    expect(saved.ok(), `result ${i + 1}`).toBe(true);
  }
  const done = await read();
  expect(done.tournament.status).toBe('completed');
  expect(done.standings.map((r: any) => [r.teamName, r.wins, r.placement])).toEqual([[names[1], 2, 'Champion'], [names[0], 1, 'Final'], [names[2], 0, 'Participation']]);
  expect(done.standings[0].points).toBeGreaterThan(done.standings[1].points);

  await page.goto(`/tournaments/${cup}`);
  await expect(page.getByRole('heading', { name: 'Schedule' })).toBeVisible();
  await expect(page.getByRole('columnheader', { name: 'Maps' }).last()).toBeVisible();
  await expect(page.locator('tbody tr').first()).toContainText(names[1]);
});
