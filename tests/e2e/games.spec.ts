import { expect, test, type Page } from '@playwright/test';
import { choose } from './controls';

const teams = ['Alpha', 'Bravo', 'Chosen', 'Delta'].map(name => ({ id: name[0].toLowerCase(), name, logoUrl: '' }));
const slot = (round: number, n: number, extra = {}) => ({
  id: `m${round}${n}`, matchKey: `W-${round}-${n}`, matchNumber: `${round}-${n + 1}`, bracket: 'winners', round, roundName: round === 1 ? 'Semifinals' : 'Final', slot: n, bestOf: 3, status: 'scheduled',
  teamAId: null, teamBId: null, winnerId: null, scheduledAt: null, winnerTargetKey: round === 1 ? 'W-2-0' : null, winnerTargetSlot: round === 1 ? n : null, loserTargetKey: null, loserTargetSlot: null, ...extra,
});
const matches = [slot(1, 0, { teamAId: 'a', teamBId: 'b' }), slot(1, 1, { teamAId: 'c', teamBId: 'd' }), slot(2, 0)];
const bracket = { tournament: { id: 't', name: 'Lagos Cup' }, open: true, closesAt: null, matches, teams, picks: null, redrawn: false, entries: 0, champions: [], top: [], me: null };
const players = Array.from({ length: 12 }, (_, i) => ({ id: `p${i}`, name: `Player ${i}`, team: 'Alpha' }));
const story = (id: string, title: string, fromTeam: string, toTeam: string, publishedAt: string) => ({ id, title, slug: id, summary: title, body: title, category: 'Transfer', status: 'published', playerName: 'Ace', fromTeam, toTeam, publishedAt, createdAt: publishedAt });

async function mockApi(page: Page, extra: Record<string, unknown> = {}) {
  const answers: Record<string, unknown> = {
    '/api/public/teams': { teams: [] }, '/api/public/tournaments': { tournaments: [] }, '/api/public/rankings': { teams: [], players: [] }, '/api/public/seasons': { seasons: [] },
    '/api/public/transfer-news': { news: [story('n1', 'Ace swaps sides', 'Alpha', 'Bravo', '2026-12-05T10:00:00Z'), story('n2', 'Ace signs', '', 'Alpha', '2026-11-05T10:00:00Z'), story('n3', 'Ace goes', 'Bravo', '', '2026-11-09T10:00:00Z')] },
    '/api/fan/me': { fan: null }, '/api/fan/signup': { fan: { id: 'f', displayName: 'Ada', email: 'ada@example.test' } }, '/api/fan/brackets/t': { ok: true },
    '/api/public/brackets': { brackets: [{ id: 't', name: 'Lagos Cup', open: true, closesAt: null, entries: 1, mine: false }] },
    '/api/public/brackets/t': bracket,
    '/api/public/puzzle': { number: 1, ready: true, nextAt: '2026-12-30T00:00:00Z', players },
    ...extra,
  };
  await page.route('**/api/**', route => {
    const url = new URL(route.request().url()).pathname;
    if (url === '/api/public/puzzle' && route.request().method() === 'POST') {
      const { guesses } = route.request().postDataJSON();
      const clue = (value: string, on: boolean) => ({ value, clue: on ? 'yes' : 'no' });
      const rows = guesses.map((id: string) => ({ id, name: `Player ${id.slice(1)}`, right: id === 'p3', clues: { team: clue('Alpha', true), region: clue('Nigeria', true), country: clue('Ghana', false), tier: clue('Tier 1', true), role: clue('Player', true), weapons: { value: 'AR', clue: 'partly' } } }));
      const won = guesses.includes('p3');
      return route.fulfill({ json: { rows, won, over: won, answer: won ? players[3] : null } });
    }
    return url in answers ? route.fulfill({ json: answers[url] }) : route.fulfill({ status: 404, json: { error: 'Not found' } });
  });
}

const nextRound = async (page: Page) => { const next = page.getByRole('button', { name: 'Next round' }); if (await next.isVisible()) await next.click(); };

test('a whole bracket is called before signing in and saved after', async ({ page }) => {
  await mockApi(page);
  await page.goto('/brackets');
  await page.getByRole('link', { name: /Lagos Cup/ }).click();
  const save = page.getByRole('button', { name: 'Save my bracket' });
  const pick = (name: string) => page.locator('button:visible', { hasText: name.split(' ')[0] }).and(page.getByRole('button', { name })).click();
  await pick('Alpha to win match 1-1');
  await pick('Chosen to win match 1-2');
  await expect(save).toBeDisabled();
  await nextRound(page);
  await pick('Alpha to win match 2-1');
  await expect(page.getByText('3 of 3 picked')).toBeVisible();
  await save.click();
  await page.getByLabel('Name shown on the leaderboard').fill('Ada');
  await page.getByLabel('Email').fill('ada@example.test');
  await page.getByLabel(/^Password/).fill('long enough');
  const saved = page.waitForRequest(r => r.method() === 'PUT' && r.url().endsWith('/api/fan/brackets/t'));
  await page.getByRole('button', { name: 'Create account' }).click();
  expect((await saved).postDataJSON()).toEqual({ picks: { 'W-1-0': 'a', 'W-1-1': 'c', 'W-2-0': 'a' } });
  await expect(page.getByText('Your bracket is saved')).toBeVisible();
});

test('a closed bracket shows the table and cannot be changed', async ({ page }) => {
  const picks = { 'W-1-0': 'a', 'W-1-1': 'c', 'W-2-0': 'a' };
  const played = [slot(1, 0, { teamAId: 'a', teamBId: 'b', winnerId: 'a', status: 'completed' }), slot(1, 1, { teamAId: 'c', teamBId: 'd', winnerId: 'd', status: 'completed' }), slot(2, 0, { teamAId: 'a', teamBId: 'd' })];
  const me = { rank: 1, fanId: 'f', name: 'Ada', points: 1, right: 1, decided: 2, champion: 'a' };
  await mockApi(page, { '/api/public/brackets/t': { ...bracket, open: false, matches: played, picks, entries: 1, champions: [{ teamId: 'a', count: 1 }], top: [me], me } });
  await page.goto('/brackets/t');
  await expect(page.getByText('1 of 2 right')).toBeVisible();
  await expect(page.locator('p:visible', { hasText: 'Delta won' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save my bracket' })).toHaveCount(0);
});

test('the daily puzzle keeps its guesses after a reload', async ({ page }) => {
  await mockApi(page);
  await page.goto('/guess-the-player');
  await choose(page, /Guess 1 of 6/, 'p1');
  await page.getByRole('button', { name: 'Guess', exact: true }).click();
  await expect(page.getByRole('list', { name: 'Your guesses' }).getByText('Player 1', { exact: true })).toBeVisible();
  await page.reload();
  await choose(page, /Guess 2 of 6/, 'p3');
  await page.getByRole('button', { name: 'Guess', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Player 3' })).toBeVisible();
  await expect(page.getByText('1 of 1 solved, streak 1')).toBeVisible();
});

test('transfer news can be narrowed by move, team and month', async ({ page }) => {
  await mockApi(page);
  await page.goto('/news');
  const stories = page.locator('main article');
  await expect(stories).toHaveCount(3);
  await choose(page, 'Move', 'left');
  await expect(stories).toHaveText(/Ace goes/);
  await choose(page, 'Team', 'Alpha');
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await choose(page, 'Month', '2026-12');
  await expect(stories).toHaveText(/Ace swaps sides/);
});

test('the games fit a small phone', async ({ page }) => {
  await mockApi(page);
  await page.setViewportSize({ width: 320, height: 640 });
  for (const path of ['/brackets', '/brackets/t', '/guess-the-player', '/news']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(320);
  }
});
