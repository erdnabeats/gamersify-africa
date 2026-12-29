import { test, expect, openSection } from './fixtures';
import { choose, sayYes } from './controls';

const PASSWORD = 'a-long-test-password';
const stamp = Date.now().toString(36);

test('an accepted organiser runs only their own tournament, and an owner decides on ranking points', async ({ adminPage: owner, browser }, info) => {
  const id = `${stamp}${info.project.name[0]}`;
  const email = `organiser-${id}@example.test`;
  const [red, blue, cup, official] = [`Rio ${id}`, `Bay ${id}`, `Open ${id}`, `Official ${id}`];
  await sayYes(owner);
  const post = async (path: string, data: object) => (await owner.request.post(path, { data })).json();
  const { tier } = await post('/api/admin/tiers', { name: `Tier o${id}`, maxTeams: 4 });
  const roster = (name: string) => ['Captain', 'Player', 'Player', 'Player', 'Player'].map((role, i) => ({ role, inGameName: `${name} ${i}` }));
  const teamIds: string[] = [];
  for (const name of [red, blue]) teamIds.push((await post('/api/admin/teams', { name, tierId: tier.id, roster: roster(name) })).team.id);
  const other = (await post('/api/admin/tournaments', { name: official, bracketSize: 4, status: 'registration' })).tournament;

  const visitor = await (await browser.newContext()).newPage();
  await sayYes(visitor);
  await visitor.goto('/run-a-tournament');
  await visitor.getByLabel('Tournament name').fill(cup);
  await visitor.getByLabel('Your name').fill('Ada Test');
  await visitor.getByLabel('Community or brand').fill(`Crew ${id}`);
  await visitor.getByLabel('Email').fill(email);
  await visitor.getByRole('button', { name: 'Send application' }).click();
  await expect(visitor.getByRole('heading', { name: 'Application sent' })).toBeVisible();

  await openSection(owner, 'Organisers');
  await owner.getByRole('listitem').filter({ hasText: email }).getByRole('button', { name: 'Accept' }).click();
  const link = await owner.getByLabel('Private sign-in link').inputValue();

  await visitor.goto(link);
  await visitor.getByLabel('New password (12+ characters)').fill(PASSWORD);
  await visitor.getByLabel('Confirm new password').fill(PASSWORD);
  await visitor.getByRole('button', { name: 'Set new password' }).click();
  const signIn = visitor.getByRole('dialog', { name: 'Sign in' });
  await signIn.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await signIn.getByRole('button', { name: 'Sign in' }).click();
  await expect(visitor.locator('main')).toContainText('Organiser');
  await openSection(visitor, 'Tournaments');
  const links = visitor.getByRole('navigation', { name: 'Admin', exact: true, includeHidden: true }).getByRole('link', { includeHidden: true });
  await expect(links).toHaveText(['Overview', 'Tournaments', 'Matches', 'Disputes', 'Solo tournaments', 'Battle Royale tournaments']);
  await expect(visitor.getByText('No tournaments yet.')).toBeVisible();

  await visitor.getByRole('link', { name: 'New tournament' }).click();
  await visitor.getByLabel('Name', { exact: true }).fill(cup);
  await expect(visitor.getByLabel('Season')).toHaveCount(0);
  await visitor.getByRole('button', { name: 'Create tournament' }).click();
  for (const name of [red, blue]) {
    await choose(visitor, 'Register a team', { label: name });
    await visitor.getByRole('button', { name: 'Register', exact: true }).click();
    await expect(visitor.getByRole('button', { name: `Remove ${name}` })).toBeVisible();
  }
  const mine = visitor.url().split('/').pop()!;

  // Everything outside their own tournament is refused, whatever the page shows.
  const call = async (method: string, path: string, data?: object) => (await visitor.request.fetch(path, { method, data })).status();
  await owner.request.put(`/api/admin/tournaments/${other.id}/register`, { data: { teamId: teamIds[0] } });
  await owner.request.put(`/api/admin/tournaments/${other.id}/register`, { data: { teamId: teamIds[1] } });
  const drawn = await post(`/api/admin/tournaments/${other.id}/generate-bracket`, {});
  const theirMatch = drawn.matches[0].id;
  for (const [method, path, data] of [
    ['PUT', `/api/admin/tournaments/${other.id}`, { name: 'Taken' }], ['DELETE', `/api/admin/tournaments/${other.id}`],
    ['PUT', `/api/admin/tournaments/${other.id}/register`, { teamId: teamIds[0] }], ['DELETE', `/api/admin/tournaments/${other.id}/register/${teamIds[0]}`],
    ['POST', `/api/admin/tournaments/${other.id}/generate-bracket`], ['POST', `/api/admin/tournaments/${other.id}/reset-bracket`],
    ['PUT', `/api/admin/matches/${theirMatch}`, { scoreA: 3, scoreB: 0, status: 'completed' }], ['PUT', `/api/admin/matches/${theirMatch}/schedule`, {}],
    ['PUT', `/api/admin/matches/${theirMatch}/player-stats`, { mode: 'Hardpoint', rows: [] }],
  ] as [string, string, object?][]) expect(await call(method, path, data), `${method} ${path}`).toBe(404);
  for (const path of ['teams', 'tiers', 'seasons', 'organisers', 'staff', 'settings', 'audit', 'integrity', 'team-managers', 'transfer-news', 'sponsors', 'payouts', 'export/teams', 'backup/status']) {
    expect(await call('GET', `/api/admin/${path}`), path).not.toBe(200);
  }
  const royale = { name: `Royale ${id}`, teamCount: 20, rounds: [{ groups: 1, lobbies: 3 }], placementPoints: [10] };
  const official2 = `/api/admin/royale/${(await post('/api/admin/royale', royale)).tournament.id}`;
  for (const [method, path] of [['GET', ''], ['PUT', ''], ['DELETE', ''], ['POST', '/teams'], ['DELETE', '/teams/x'], ['POST', '/advance'], ['POST', '/undo'], ['PUT', '/lobbies/x']]) {
    expect(await call(method, official2 + path, method === 'GET' ? undefined : { ...royale, names: ['Taken'], round: 0 }), `${method} royale${path}`).toBe(404);
  }
  expect(await call('POST', '/api/admin/royale', { ...royale, organiserId: 'x' })).toBe(201);
  expect((await (await visitor.request.get('/api/admin/royale')).json()).tournaments.map((t: any) => t.organiserName)).toEqual([`Crew ${id}`]);
  const solo = { name: `Solo ${id}`, maxPlayers: 8, maps: { every: [{ map: 'Rust', mode: '' }] } };
  const official3 = `/api/admin/solo/${(await post('/api/admin/solo', solo)).id}`;
  for (const [method, path] of [['GET', ''], ['PUT', ''], ['DELETE', ''], ['POST', '/players'], ['DELETE', '/players/x'], ['POST', '/draw'], ['POST', '/reopen'], ['PUT', '/matches/x'], ['DELETE', '/matches/x/result']]) {
    expect(await call(method, official3 + path, method === 'GET' ? undefined : { ...solo, inGameName: 'Taken' }), `${method} solo${path}`).toBe(404);
  }
  expect(await call('POST', '/api/admin/solo', { ...solo, hostId: 'x' })).toBe(201);
  const soloList = (await (await visitor.request.get('/api/admin/solo')).json()).tournaments;
  expect(soloList.map((t: any) => t.organiserName)).toEqual([`Crew ${id}`]);
  const mySolo = `/api/admin/solo/${soloList[0].id}`;
  for (const inGameName of ['Ace', 'Blaze']) expect(await call('POST', `${mySolo}/players`, { inGameName })).toBe(200);
  expect(await call('POST', `${mySolo}/draw`)).toBe(200);
  // Once play has started, only Gamersify can delete it.
  expect(await call('DELETE', mySolo)).toBe(409);
  await visitor.goto(`/solo/${soloList[0].id}`);
  await expect(visitor.getByText(`This tournament is run by Crew ${id}, not by Gamersify.`)).toBeVisible();
  await visitor.goto(`/admin/tournaments/${mine}`);

  expect(await call('PUT', `/api/admin/tournaments/${mine}/ranked`, { ranked: true })).toBe(403);
  // Fields an organiser may not set are ignored.
  expect(await call('PUT', `/api/admin/tournaments/${mine}`, { ranked: true, multiplier: 50, organiserId: 'x', participants: [], pointsFinalized: true })).toBe(200);
  expect(await call('PUT', `/api/admin/tournaments/${mine}`, { status: 'completed' })).toBe(400);
  const read = async () => (await owner.request.get(`/api/public/tournaments/${mine}`)).json();
  expect((await read()).tournament).toMatchObject({ ranked: false, multiplier: 1.5, organiserName: `Crew ${id}`, pointsFinalized: false });
  expect((await read()).participants).toHaveLength(2);

  await visitor.getByRole('button', { name: 'Draw the bracket' }).click();
  await expect(visitor.getByRole('heading', { level: 1, name: 'Matches' })).toBeVisible();
  await visitor.getByRole('button', { name: new RegExp(`${red}|${blue}`) }).click();
  await visitor.getByLabel(red, { exact: true }).first().fill('3');
  await visitor.getByLabel(blue, { exact: true }).first().fill('1');
  await visitor.getByRole('button', { name: 'Save result' }).click();
  await expect(visitor.getByText('Final result saved.')).toBeVisible();

  const points = async () => (await (await owner.request.get('/api/public/rankings')).json()).teams.find((t: any) => t.id === teamIds[0]).points;
  expect((await read()).tournament.status).toBe('completed');
  expect((await read()).standings[0]).toMatchObject({ teamName: red, placement: 'Champion', points: 0 });
  expect(await points()).toBe(0);
  await visitor.goto(`/tournaments/${mine}`);
  await expect(visitor.getByText('It gives no ranking points.')).toBeVisible();

  await owner.goto(`/admin/tournaments/${mine}`);
  await owner.getByRole('button', { name: 'Give ranking points' }).click();
  await expect(owner.getByRole('heading', { name: 'Gives ranking points' })).toBeVisible();
  expect(await points()).toBeGreaterThan(0);
  await owner.getByRole('button', { name: 'Stop giving ranking points' }).click();
  await expect(owner.getByRole('heading', { name: 'Gives no ranking points' })).toBeVisible();
  expect(await points()).toBe(0);

  await openSection(owner, 'Organisers');
  const row = owner.getByRole('listitem').filter({ hasText: email });
  await expect(row).toContainText(cup);
  await row.getByRole('button', { name: 'Remove' }).click();
  await expect(row).toHaveCount(0);
  expect(await call('GET', '/api/admin/me')).toBe(401);
});
