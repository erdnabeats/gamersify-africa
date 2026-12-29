import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';
import { choose, sayYes } from './controls';

const stamp = Date.now().toString(36);
const call = async (page: Page, method: 'post' | 'put', path: string, data: object = {}) => {
  let r = await page.request[method](path, { data });
  // The server lets one admin make about 30 changes of a kind a minute.
  while (r.status() === 429) { await page.waitForTimeout(3000); r = await page.request[method](path, { data }); }
  return { status: r.status(), ...(await r.json()) };
};
const read = async (page: Page, id: string) => (await page.request.get(`/api/public/tournaments/${id}`)).json();

async function addTeams(page: Page, id: string, count: number) {
  const { tier } = await call(page, 'post', '/api/admin/tiers', { name: `Tier s${id}`, maxTeams: 40 });
  const ids: string[] = [];
  for (let n = 0; n < count; n++) {
    const name = `${String.fromCharCode(65 + n)}team ${id}`;
    const roster = ['Captain', 'Player', 'Player', 'Player', 'Player'].map((role, i) => ({ role, inGameName: `${name} ${i}` }));
    ids.push((await call(page, 'post', '/api/admin/teams', { name, tierId: tier.id, roster })).team.id);
  }
  return ids;
}

// Teams earlier in the list always win. Plays whatever is ready until `stop`, or until nothing is.
async function play(page: Page, cup: string, teamIds: string[], stop = (_: any) => false) {
  for (;;) {
    const { matches } = await read(page, cup);
    const ready = matches.filter((m: any) => m.status === 'scheduled' && m.teamAId && m.teamBId && !stop(m));
    if (!ready.length) return;
    for (const m of ready) {
      const a = teamIds.indexOf(m.teamAId) < teamIds.indexOf(m.teamBId);
      expect((await call(page, 'put', `/api/admin/matches/${m.id}`, { scoreA: a ? 2 : 0, scoreB: a ? 0 : 2, status: 'completed' })).status).toBe(200);
    }
  }
}
const inKnockout = (m: any) => !['group', 'swiss'].includes(m.bracket);

test('groups send their best teams to a double elimination knockout', async ({ adminPage: page }, info) => {
  test.setTimeout(180_000);
  const id = `g${stamp}${info.project.name[0]}`;
  await sayYes(page);
  const teamIds = await addTeams(page, id, 8);

  await page.goto('/admin/tournaments/new');
  await page.getByLabel('Name', { exact: true }).fill(`Groups ${id}`);
  await choose(page, 'Format', { label: 'Groups, then knockout' });
  await page.getByLabel('Qualify per group').fill('4');
  await expect(page.getByRole('alert').filter({ hasText: '8 teams would go through' })).toBeVisible();
  await page.getByLabel('Qualify per group').fill('2');
  await choose(page, 'Knockout', { label: 'Double elimination' });
  await expect(page.locator('main')).toContainText('2 groups of 4. Teams play everyone in their group once. The top 2 of each group go through. 4 teams play a double elimination knockout.');
  await page.getByRole('button', { name: 'Create tournament' }).click();
  await expect(page).toHaveURL(/tournaments\/(?!new)[^/]+$/);
  const cup = page.url().split('/').pop()!;

  for (const teamId of teamIds.slice(0, 4)) await call(page, 'put', `/api/admin/tournaments/${cup}/register`, { teamId });
  expect((await call(page, 'post', `/api/admin/tournaments/${cup}/generate-bracket`)).status).toBe(409);
  for (const teamId of teamIds.slice(4)) await call(page, 'put', `/api/admin/tournaments/${cup}/register`, { teamId });
  await page.reload();
  await page.getByRole('button', { name: 'Make the schedule' }).click();
  await expect(page).toHaveURL(new RegExp(`matches/${cup}`));
  await expect(page.getByRole('heading', { name: 'Group stage, Round 1' })).toBeVisible();

  await page.goto(`/tournaments/${cup}`);
  await expect(page.getByRole('table')).toHaveCount(2);
  await expect(page.locator('main')).toContainText('The knockout is drawn when the last match before it is finished.');

  await play(page, cup, teamIds, inKnockout);
  let now = await read(page, cup);
  expect(now.tournament.status).toBe('ongoing');
  const first = now.matches.filter((m: any) => m.bracket === 'winners' && m.round === 1);
  expect(first).toHaveLength(2);
  const groupOf = (team: string) => now.tournament.stages.draw.findIndex((g: string[]) => g.includes(team));
  for (const m of first) expect(groupOf(m.teamAId)).not.toBe(groupOf(m.teamBId));

  // Fans can call the knockout, and only the knockout.
  const picks = await (await page.request.get(`/api/public/brackets/${cup}`)).json();
  expect(picks.open).toBe(true);
  expect(picks.matches.every(inKnockout)).toBe(true);
  await page.goto(`/tournaments/${cup}`);
  await expect(page.getByRole('link', { name: 'Predict this bracket' })).toBeVisible();

  // A first stage result can be corrected until the knockout starts.
  const group = now.matches.find((m: any) => m.bracket === 'group');
  const flip = (scoreA: number, scoreB: number) => call(page, 'put', `/api/admin/matches/${group.id}`, { scoreA, scoreB, status: 'completed' });
  expect((await flip(group.scoreB, group.scoreA)).status).toBe(200);
  expect((await flip(group.scoreA, group.scoreB)).status).toBe(200);
  await play(page, cup, teamIds, m => !inKnockout(m) || m.round > 1);
  expect((await flip(group.scoreB, group.scoreA)).status).toBe(409);

  await play(page, cup, teamIds);
  now = await read(page, cup);
  expect(now.tournament.status).toBe('completed');
  expect(now.standings[0]).toMatchObject({ teamId: teamIds[0], placement: 'Champion' });
  expect(now.standings[1].placement).toBe('Final');
  expect(now.standings.slice(4).every((r: any) => r.placement === 'Participation')).toBe(true);
});

for (const [format, count, stages] of [
  ['League then Knockout', 5, { advance: 3, knockout: 'single' }],
  ['League then Knockout', 5, { advance: 2, knockout: 'double' }],
  ['Swiss then Knockout', 7, { rounds: 3, advance: 4, knockout: 'single' }],
  ['Swiss then Knockout', 8, { rounds: 3, advance: 6, knockout: 'double' }],
  ['Groups then Knockout', 7, { groups: 2, advance: 1, knockout: 'single' }],
] as const) {
  test(`${format}, ${stages.knockout}, ${stages.advance} through: plays to a champion`, async ({ adminPage: page }, info) => {
    test.setTimeout(180_000);
    const id = `${format[0]}${stages.advance}${stamp}${info.project.name[0]}`;
    const teamIds = await addTeams(page, id, count);
    const { tournament } = await call(page, 'post', '/api/admin/tournaments', { name: `Cup ${id}`, format, bracketSize: 8, stages, status: 'registration' });
    for (const teamId of teamIds) await call(page, 'put', `/api/admin/tournaments/${tournament.id}/register`, { teamId });
    expect((await call(page, 'post', `/api/admin/tournaments/${tournament.id}/generate-bracket`)).status).toBe(200);
    await play(page, tournament.id, teamIds, inKnockout);
    const groups = 'groups' in stages ? stages.groups : 1;
    const drawn = (await read(page, tournament.id)).matches.filter((m: any) => m.bracket === 'winners' && m.round === 1).flatMap((m: any) => [m.teamAId, m.teamBId]).filter(Boolean);
    expect(new Set(drawn).size).toBe(stages.advance * groups);
    await play(page, tournament.id, teamIds);
    const done = await read(page, tournament.id);
    expect(done.tournament.status).toBe('completed');
    expect(done.standings[0]).toMatchObject({ teamId: teamIds[0], placement: 'Champion' });
    await page.goto(`/tournaments/${tournament.id}`);
    await expect(page.getByRole('heading', { name: 'Knockout', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Standings', exact: true })).toBeVisible();
  });
}

test('a tournament can change format before play, and a reset clears the draw', async ({ adminPage: page }, info) => {
  const id = `x${stamp}${info.project.name[0]}`;
  const teamIds = await addTeams(page, id, 4);
  const { tournament } = await call(page, 'post', '/api/admin/tournaments', { name: `Change ${id}`, format: 'Swiss then Knockout', bracketSize: 4, stages: { rounds: 2, advance: 2 }, status: 'registration' });
  const path = `/api/admin/tournaments/${tournament.id}`;
  for (const teamId of teamIds) await call(page, 'put', `${path}/register`, { teamId });
  await call(page, 'post', `${path}/generate-bracket`);
  await call(page, 'post', `${path}/reset-bracket`);
  let now = await read(page, tournament.id);
  expect(now.matches).toHaveLength(0);
  expect(now.tournament.stages).toEqual({ groups: 1, rounds: 2, advance: 2, knockout: 'single' });
  expect((await call(page, 'put', path, { format: 'Groups then Knockout' })).status).toBe(400);
  expect((await call(page, 'put', path, { format: 'Single Elimination' })).status).toBe(200);
  now = await read(page, tournament.id);
  expect(now.tournament.stages).toBeNull();
  expect((await call(page, 'post', `${path}/generate-bracket`)).status).toBe(200);
  expect((await read(page, tournament.id)).matches).toHaveLength(3);
});
