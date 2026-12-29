import { test, expect, type Page } from '@playwright/test';
import { choose } from './controls';

// These tests answer the API themselves, so they need no database or accounts.
const team = (id: string, name: string, tierName: string, points: number) => ({
  id, name, tierName, points, region: 'Nigeria', status: 'active', roster: [],
});
const teams = [team('a', 'Alpha', 'Tier 1', 30), team('b', 'Bravo', 'Tier 2', 20)];
const tournament = {
  id: 't', name: 'Lagos Cup', type: 'General', format: 'Single Elimination', bracketSize: 4,
  multiplier: 1, status: 'ongoing', date: '2027-01-05T18:00:00.000Z', participants: ['a', 'b'],
};
const match = {
  id: 'm', tournamentId: 't', bracket: 'winners', round: 1, roundName: 'Final', slot: 0,
  teamAId: 'a', teamBId: 'b', teamAName: null, teamBName: null, scoreA: 0, scoreB: 0, status: 'scheduled',
};

async function mockApi(page: Page, overrides: Record<string, unknown> = {}) {
  const answers: Record<string, unknown> = {
    '/api/auth/me': { user: null, authenticated: false },
    '/api/public/teams': { teams },
    '/api/public/tournaments': { tournaments: [tournament] },
    '/api/public/tournaments/t/bracket': { matches: [match] },
    '/api/public/transfer-news': { news: [] },
    '/api/public/live': { matches: [{ ...match, teamAName: 'Alpha', teamBName: 'Bravo', tournamentName: 'Lagos Cup' }] },
    '/api/public/seasons': { seasons: [] },
    '/api/public/rankings': { teams: [], players: [], history: [] },
    ...overrides,
  };
  await page.route('**/api/**', route => {
    const answer = answers[new URL(route.request().url()).pathname];
    return answer ? route.fulfill({ json: answer }) : route.fulfill({ status: 404, json: { error: 'Not found' } });
  });
}

const openTab = (page: Page, name: string) =>
  page.locator('nav:visible').getByRole('link', { name, exact: true }).first().click();

test('a tier filter on Rankings does not hide teams on the home page', async ({ page }) => {
  await mockApi(page);
  await page.goto('/');
  await openTab(page, 'Rankings');
  await choose(page, 'Tier', { label: 'Tier 1' });
  await page.getByRole('link', { name: 'Gamersify home' }).click();
  await expect(page.locator('main')).toContainText('Nigeria, Tier 2');
});

test('brackets show team names and readable dates', async ({ page }) => {
  await mockApi(page);
  await page.goto('/');
  await openTab(page, 'Tournaments');
  await expect(page.locator('main').getByText('Alpha').filter({ visible: true })).toBeVisible();
  await expect(page.locator('main')).not.toContainText('2027-01-05T');
});

test('a signed-in admin stays in the control room after a reload', async ({ page }) => {
  const user = { id: 'u', email: 'admin@example.test', role: 'Super Admin', sections: ['overview'] };
  await mockApi(page, { '/api/auth/me': { user, authenticated: true }, '/api/admin/me': { user }, '/api/admin/dashboard': { counts: { teams: 2, tournaments: 1, matches: 1, openMatches: 1, tiers: 2, solo: 0, royale: 0 }, attention: {}, upcomingTournaments: [], openSolo: [], openRoyale: [], recentActivity: [] } });
  await page.goto('/');
  await page.locator('header').getByRole('button', { name: 'Admin', exact: true }).click();
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Overview' })).toBeVisible();
});

test('failed requests show a notice instead of placeholder teams', async ({ page }) => {
  await page.route('**/api/**', route => route.abort());
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText('could not be loaded');
  await expect(page.locator('main')).not.toContainText('Nova Reapers');
});

test('header buttons fit on the screen', async ({ page }) => {
  await mockApi(page);
  await page.goto('/');
  const button = page.locator('header').getByRole('button', { name: 'Sign in' });
  // The menu is at its tightest where it first appears, and where the language choice joins it.
  const { width, height } = page.viewportSize()!;
  for (const size of width < 1024 ? [width] : [1024, 1180, 1280]) {
    await page.setViewportSize({ width: size, height });
    const box = (await button.boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(size);
  }
});

test('pages keep their address, and the back button works', async ({ page }) => {
  await mockApi(page, {
    '/api/public/tournaments/t': { tournament, participants: teams, matches: [match], standings: [], placements: [], prize: '' },
  });
  await page.goto('/tournaments/t');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Lagos Cup');
  await page.getByRole('link', { name: 'All tournaments' }).click();
  await expect(page).toHaveURL(/\/tournaments$/);
  await page.goBack();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Lagos Cup');
  await page.goto('/not-a-page');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('This page does not exist');
});

test('no page is wider than the screen', async ({ page }) => {
  await mockApi(page, {
    '/api/public/teams': { teams: [...teams, team('c', 'A Team With A Remarkably Long Registered Name', 'Tier 1', 10)] },
    '/api/public/players': { players: [] },
  });
  await page.setViewportSize({ width: 320, height: 640 });
  for (const path of ['/', '/live', '/tournaments', '/matches', '/solo', '/battle-royale', '/rankings', '/rankings/players', '/rankings/battle-royale', '/how-rankings-work', '/teams', '/players', '/news', '/about', '/contact', '/manager', '/admin', '/become-an-admin']) {
    await page.goto(path);
    await expect(page.getByRole('heading').first()).toBeVisible();
    await page.waitForLoadState('networkidle');
    expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(320);
  }
});

test('light mode makes the header, first screen and footer light, from the first paint', async ({ page }) => {
  await mockApi(page);
  await page.addInitScript(() => localStorage.setItem('gamersify_theme', 'light'));
  await page.goto('/', { waitUntil: 'commit' });
  await expect(page.locator('html')).toHaveClass(/light/);
  const parts = page.locator('header, main > section:first-child, footer');
  await expect(parts).toHaveCount(3);
  const colours = await parts.evaluateAll(parts => parts.map(part => {
    const [r, g, b] = getComputedStyle(part).backgroundColor.match(/\d+/g)!.map(Number);
    return Math.min(r, g, b);
  }));
  for (const darkest of colours) expect(darkest).toBeGreaterThan(200);
});
