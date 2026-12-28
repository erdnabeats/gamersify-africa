import { test, expect, type Page } from '@playwright/test';
import { choose } from './controls';

// These tests answer the API themselves, so they need no database or accounts.
const match = (id: string, extra: Record<string, unknown> = {}) => ({
  id, tournamentId: 't', tournamentName: 'Lagos Cup', roundName: 'Final', matchNumber: id, bestOf: 5, status: 'scheduled', streamUrl: '',
  teamAId: 'a', teamBId: 'b', teamAName: 'Alpha', teamBName: 'A Team With A Remarkably Long Registered Name', teamALogo: '', teamBLogo: '',
  scoreA: 0, scoreB: 0, winnerId: null, scheduledAt: null, completedAt: null, date: '2027-01-05T18:00:00.000Z', timeConfirmed: false, mapResults: [],
  ...extra,
});
const record = (teamId: string, name: string) => ({ teamId, name, logoUrl: '', played: 6, wins: 4, losses: 2, winRate: 67, bestStreak: 3, currentStreak: 0, titles: 1, form: ['W', 'W', 'W', 'L', 'L'], points: 30, tier: 'Tier 1', region: 'Nigeria' });
const sides = [record('a', 'Alpha'), record('b', 'A Team With A Remarkably Long Registered Name')];
const done = match('m2', { status: 'completed', scoreA: 3, scoreB: 1, winnerId: 'a', timeConfirmed: true });
const leader = [{ teamId: 'a', name: 'Alpha', logoUrl: '', played: 6, value: 4 }];
const headToHead = { meetings: [done], winsA: 1, winsB: 0 };

const statLine = (playerId: string, name: string, kills = 30) => ({ playerId, name, maps: 2, kills, deaths: 20, assists: 4 });
const totals = (playerId: string, name: string, kills: number) => ({ ...statLine(playerId, name, kills), teamId: 'a', teamName: 'Alpha', matches: 1, kd: kills / 20, killsPerMap: kills / 2 });
const squadTeam = (id: string, name: string) => ({ id, name, logoUrl: '', players: [1, 2, 3, 4].map(n => ({ id: `${id}${n}`, name: `${name} ${n}`, role: 'Main' })) });

async function mockApi(page: Page) {
  const answers: Record<string, unknown> = {
    '/api/auth/me': { user: null, authenticated: false },
    '/api/public/teams': { teams: sides.map(s => ({ id: s.teamId, name: s.name, tierName: s.tier, points: s.points, roster: [] })) },
    '/api/public/tournaments': { tournaments: [{ id: 't', name: 'Lagos Cup', type: 'General', format: 'Single Elimination', status: 'ongoing', date: '2027-01-05T18:00:00.000Z', bracketSize: 4, participants: [] }] },
    '/api/public/transfer-news': { news: [] },
    '/api/public/live': { matches: [] },
    '/api/public/matches': { matches: [match('m1'), done] },
    '/api/public/matches/m1': { match: match('m1'), teamA: { record: sides[0], players: [{ id: 'p', inGameName: 'Ace', role: 'Captain', country: '' }] }, teamB: { record: sides[1], players: [] }, headToHead, playerStats: [{ ...statLine('p', 'Ace'), matchId: 'm1', teamId: 'a', mode: 'Hardpoint' }] },
    '/api/public/stats': { totals: { matchesPlayed: 6, teamsWithResults: 2, players: 10, tournamentsFinished: 1 }, minMatchesForWinRate: 5, leaders: { wins: leader, winRate: leader, streak: leader, titles: leader, played: leader }, biggestWins: [done] },
    '/api/public/compare': { teamA: sides[0], teamB: sides[1], headToHead },
    '/api/public/settings': { settings: { points: { Champion: 3, Final: 2 }, multipliers: { General: 1.5 } } },
    '/api/fan/me': { fan: null },
    '/api/fan/signup': { fan: { id: 'f', displayName: 'Ada', email: 'ada@example.test' } },
    '/api/fan/predictions/m1': { ok: true },
    '/api/public/predictions': { open: [{ match: match('m1'), pick: null, votes: { total: 0, forA: 0 } }], past: [] },
    '/api/public/predictions/leaderboard': { top: [{ rank: 1, fanId: 'f', name: 'Ada', points: 3, exact: 1, played: 1 }], me: null },
    '/api/public/awards': { awards: [{ id: 'w', title: 'Player of the year', description: '', status: 'open', myVote: null, nominees: [{ id: 'n1', name: 'Ace', detail: 'Alpha', votes: null }, { id: 'n2', name: 'Bolt', detail: '', votes: null }] }] },
    '/api/public/organiser-applications': { ok: true },
    '/api/public/player-stats': { tournaments: [{ id: 't', name: 'Lagos Cup' }], players: [totals('p', 'Ace', 30), totals('q', 'Bolt', 25)] },
    '/api/public/fantasy': { tournaments: [{ id: 't', name: 'Lagos Cup', date: null, open: true, squads: 0, mine: null, teams: [squadTeam('a', 'Alpha'), squadTeam('b', 'Bravo')] }] },
    '/api/fan/fantasy/t': { ok: true },
    '/api/public/board': { posts: [{ id: 'x', kind: 'player', title: 'A_Player_With_A_Very_Long_Name', role: 'Slayer', country: 'Ghana', details: '', playAt: null, createdAt: '2027-01-01T00:00:00Z', by: 'Ada', mine: false, contact: null }] },
    '/api/public/search': { teams: [{ id: 'a', name: 'Alpha', detail: 'Tier 1' }], players: [], tournaments: [] },
  };
  await page.route('**/api/**', route => {
    const answer = answers[new URL(route.request().url()).pathname];
    return answer ? route.fulfill({ json: answer }) : route.fulfill({ status: 404, json: { error: 'Not found' } });
  });
}

test.beforeEach(({ page }) => mockApi(page));

test('a followed team filters the matches list', async ({ page }) => {
  await page.goto('/matches');
  await page.getByLabel('Only teams I follow').check();
  await expect(page.locator('main')).toContainText("You don't follow any teams yet");
  await page.goto('/matches/m1');
  await page.getByRole('button', { name: 'Follow Alpha' }).click();
  await page.goto('/matches');
  await page.getByLabel('Only teams I follow').check();
  await page.locator('main').getByRole('button', { name: /Alpha/ }).click();
  await expect(page).toHaveURL(/\/matches\/m1$/);
  await expect(page.getByLabel(/Match time/)).toHaveCount(0);
});

test('search opens from the header and the keyboard', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await page.getByRole('button', { name: 'Close search' }).click();
  await page.keyboard.press('Control+k');
  await page.keyboard.type('alp');
  await page.getByRole('dialog').getByRole('button', { name: /Alpha/ }).click();
  await expect(page).toHaveURL(/\/teams\/a$/);
});

test('the home page leads to event production', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'See event production' }).click();
  await expect(page).toHaveURL(/\/event-production$/);
  await page.getByRole('button', { name: /The commentary/ }).click();
  await expect(page.getByRole('button', { name: /The commentary/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('link', { name: 'Email us about an event' })).toHaveAttribute('href', /^mailto:gamersifyaf@gmail\.com/);
  await page.setViewportSize({ width: 320, height: 640 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('visitors cannot pick and ban, and are asked to sign in', async ({ page }) => {
  await page.goto('/pick-and-ban');
  await expect(page.getByRole('button', { name: 'Start', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Team manager sign-in' }).click();
  await expect(page.getByRole('dialog', { name: 'Sign in' })).toBeVisible();
});

test('a pick made before signing in is saved after signing up', async ({ page }) => {
  await page.goto('/predictions');
  await page.getByRole('button', { name: 'Alpha to win 3-1' }).click();
  await page.getByLabel('Name shown on the leaderboard').fill('Ada');
  await page.getByLabel('Email').fill('ada@example.test');
  await page.getByLabel(/^Password/).fill('long enough');
  const saved = page.waitForRequest(r => r.method() === 'PUT' && r.url().endsWith('/api/fan/predictions/m1'));
  await page.getByRole('button', { name: 'Create account' }).click();
  expect((await saved).postDataJSON()).toEqual({ scoreA: 3, scoreB: 1 });
});

test('the score widget has no site header and keeps its colours', async ({ page }) => {
  await page.goto('/embed/matches?theme=light');
  await expect(page.getByText('Alpha').first()).toBeVisible();
  await expect(page.locator('header')).toHaveCount(0);
  await expect(page.locator('html')).toHaveClass(/light/);
});

test('an organiser can apply to run a tournament', async ({ page }) => {
  await page.goto('/run-a-tournament');
  await page.getByLabel('Tournament name').fill('Accra Open');
  await page.getByLabel('Your name').fill('Ada');
  await page.getByLabel('Email').fill('ada@example.test');
  const sent = page.waitForRequest(r => r.method() === 'POST' && r.url().endsWith('/api/public/organiser-applications'));
  await page.getByRole('button', { name: 'Send application' }).click();
  expect((await sent).postDataJSON()).toMatchObject({ eventName: 'Accra Open', teams: '16', email: 'ada@example.test' });
  await expect(page.getByRole('heading', { name: 'Application sent' })).toBeVisible();
});

test('a fantasy squad takes five players, three at most from one team', async ({ page }) => {
  await page.goto('/fantasy');
  for (const name of ['Alpha 1', 'Alpha 2', 'Alpha 3']) await page.getByRole('button', { name, exact: true }).click();
  await expect(page.getByRole('button', { name: 'Alpha 4', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Save squad' })).toBeDisabled();
  for (const name of ['Bravo 1', 'Bravo 2']) await page.getByRole('button', { name, exact: true }).click();
  await page.getByRole('button', { name: 'Save squad' }).click();
  await page.getByLabel('Name shown on the leaderboard').fill('Ada');
  await page.getByLabel('Email').fill('ada@example.test');
  await page.getByLabel(/^Password/).fill('long enough');
  const saved = page.waitForRequest(r => r.method() === 'PUT' && r.url().endsWith('/api/fan/fantasy/t'));
  await page.getByRole('button', { name: 'Create account' }).click();
  expect((await saved).postDataJSON()).toEqual({ playerIds: ['a1', 'a2', 'a3', 'b1', 'b2'] });
});

test('two players can be compared', async ({ page }) => {
  await page.goto('/player-stats');
  await page.getByRole('button', { name: 'Compare players' }).click();
  await choose(page, /Add a player/, 'p');
  await choose(page, /Add a player/, 'q');
  await expect(page.getByRole('row', { name: /K\/D 1.5 \(best\) 1.25/ })).toBeVisible();
});

test('contact details on the board need an account', async ({ page }) => {
  await page.goto('/find-a-team');
  await page.getByRole('button', { name: 'Get in touch' }).click();
  await expect(page.getByRole('heading', { name: 'Sign in to get in touch' })).toBeVisible();
});

test('the new pages fit a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  for (const path of ['/matches', '/matches/m1', '/calendar', '/stats', '/compare', '/pick-and-ban', '/how-rankings-work', '/predictions', '/awards', '/widgets', '/account', '/run-a-tournament', '/fantasy', '/find-a-team', '/watch', '/player-stats', '/guide']) {
    await page.goto(path);
    if (path === '/compare') {
      await choose(page, 'First team', 'a');
      await choose(page, 'Second team', 'b');
      await expect(page.locator('main')).toContainText('Past meetings');
    }
    await expect(page.getByRole('heading', { level: 1 })).toBeAttached();
    await page.waitForLoadState('networkidle');
    expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(320);
  }
});

test('the site can be read in French and in Arabic, and remembers the choice', async ({ page }) => {
  await page.goto('/how-rankings-work');
  const pick = async (language: string) => {
    if ((page.viewportSize()?.width ?? 0) < 1024) await page.locator('.tab-bar button').click();
    await choose(page.locator('.language-select:visible'), /Language|Langue|اللغة/, language);
  };
  await pick('fr');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Fonctionnement du classement');
  await pick('ar');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('كيف تعمل التصنيفات');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  await pick('en');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('How rankings work');
});

test('a dropdown works with the keyboard, and as a sheet on a phone', async ({ page }) => {
  await page.goto('/compare');
  const first = page.getByRole('combobox', { name: 'First team' });
  await first.focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(first).toHaveAttribute('data-value', 'b');
  await expect(first).toBeFocused();
  // The same team cannot be on both sides.
  const second = page.getByRole('combobox', { name: 'Second team' });
  await second.click();
  await expect(page.getByRole('option', { name: /Remarkably Long/ })).toHaveAttribute('aria-disabled', 'true');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('listbox')).toHaveCount(0);
  await expect(second).toHaveAttribute('data-value', '');

  await page.setViewportSize({ width: 390, height: 700 });
  await second.click();
  const sheet = (await page.locator('.select-sheet').boundingBox())!;
  expect([sheet.x, sheet.width, Math.round(sheet.y + sheet.height)]).toEqual([0, 390, 700]);
  await page.getByRole('button', { name: 'Close' }).click();
  await expect(second).toBeFocused();
});

test('a form explains what is wrong under the box', async ({ page }) => {
  await page.goto('/run-a-tournament');
  await page.getByRole('button', { name: 'Send application' }).click();
  const name = page.getByLabel('Tournament name');
  await expect(name).toBeFocused();
  await expect(name).toHaveAccessibleDescription('Fill this in.');
  await name.fill('Accra Open');
  await expect(name).not.toHaveAttribute('aria-invalid', 'true');
  await page.getByLabel('Email').fill('ada');
  await page.getByLabel('Your name').click();
  await expect(page.getByLabel('Email')).toHaveAccessibleDescription(/full email address/);
});

test('the rankings table counts the results of each team', async ({ page }) => {
  await page.route('**/api/public/rankings*', route => route.fulfill({ json: { teams: [{ id: 'a', name: 'Alpha', region: 'Nigeria', tierName: 'Tier 1', points: 30 }], players: [], history: [] } }));
  await page.goto('/rankings');
  const row = page.getByRole('row', { name: /Alpha/ });
  await expect(row).toContainText('100%');
});
