import { test, expect, type Page } from '@playwright/test';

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
  page.locator('header nav:visible').getByRole('button', { name, exact: true }).click();

test('a tier filter on Rankings does not hide teams on the home page', async ({ page }) => {
  await mockApi(page);
  await page.goto('/');
  await openTab(page, 'Rankings');
  await page.getByRole('button', { name: 'Tier 1', exact: true }).click();
  await openTab(page, 'Home');
  await expect(page.locator('main')).toContainText('Nigeria • Tier 2');
});

test('brackets show team names and readable dates', async ({ page }) => {
  await mockApi(page);
  await page.goto('/');
  await openTab(page, 'Tournaments');
  await expect(page.locator('main').getByText('Alpha').filter({ visible: true })).toBeVisible();
  await expect(page.locator('main')).not.toContainText('2027-01-05T');
});

test('a signed-in admin stays in the control room after a reload', async ({ page }) => {
  const user = { id: 'u', email: 'admin@example.test', role: 'Super Admin' };
  await mockApi(page, { '/api/auth/me': { user, authenticated: true }, '/api/admin/me': { user } });
  await page.goto('/');
  await page.locator('header').getByRole('button', { name: 'Admin', exact: true }).click();
  await page.reload();
  await expect(page.locator('main')).toContainText(/Gamersify Africa \/ Operations/i);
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
  const button = page.locator('header').getByRole('button', { name: 'Team Manager' });
  const box = (await button.boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width);
});
