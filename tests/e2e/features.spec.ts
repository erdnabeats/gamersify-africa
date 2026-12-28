import { test, expect, type Page } from '@playwright/test';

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

async function mockApi(page: Page) {
  const answers: Record<string, unknown> = {
    '/api/auth/me': { user: null, authenticated: false },
    '/api/public/teams': { teams: sides.map(s => ({ id: s.teamId, name: s.name, tierName: s.tier, points: s.points, roster: [] })) },
    '/api/public/tournaments': { tournaments: [{ id: 't', name: 'Lagos Cup', type: 'General', format: 'Single Elimination', status: 'ongoing', date: '2027-01-05T18:00:00.000Z', bracketSize: 4, participants: [] }] },
    '/api/public/transfer-news': { news: [] },
    '/api/public/live': { matches: [] },
    '/api/public/matches': { matches: [match('m1'), done] },
    '/api/public/matches/m1': { match: match('m1'), teamA: { record: sides[0], players: [{ id: 'p', inGameName: 'Ace', role: 'Captain', country: '' }] }, teamB: { record: sides[1], players: [] }, headToHead },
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

test('a full pick and ban ends with every game set', async ({ page }) => {
  await page.goto('/pick-and-ban');
  await page.getByRole('button', { name: 'Best of 3' }).click();
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  const finished = page.getByRole('heading', { name: 'Maps are set' });
  for (let i = 0; i < 40 && !(await finished.isVisible()); i++) await page.locator('main section').first().getByRole('button').first().click();
  await expect(page.locator('main')).toContainText('Game 3');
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

test('the new pages fit a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  for (const path of ['/matches', '/matches/m1', '/calendar', '/stats', '/compare', '/pick-and-ban', '/how-rankings-work', '/predictions', '/awards', '/widgets', '/account', '/run-a-tournament']) {
    await page.goto(path);
    if (path === '/compare') {
      await page.getByLabel('First team').selectOption('a');
      await page.getByLabel('Second team').selectOption('b');
      await expect(page.locator('main')).toContainText('Past meetings');
    }
    await expect(page.getByRole('heading', { level: 1 })).toBeAttached();
    await page.waitForLoadState('networkidle');
    expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(320);
  }
});
