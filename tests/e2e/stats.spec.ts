import { test, expect, type Page } from '@playwright/test';
import { buildScene } from '../../backend/features/scene';
import { ratingTable } from '../../backend/features/ratings';
import { matchForecast, monthlyReport, playerDuel, playerProfile, rivalries, sceneRecords, teamProfile, tournamentStats } from '../../backend/features/scene-stats';
import { choose } from './controls';

// The answers are worked out by the real functions from a small made-up season, so these tests need no database.
const LONG = 'A Team With A Remarkably Long Registered Name';
const teams = [{ id: 'a', name: 'Alpha', region: 'Nigeria' }, { id: 'b', name: LONG, region: 'Ghana' }];
const players = teams.flatMap(t => [1, 2, 3].map(n => ({ id: `${t.id}${n}`, inGameName: `${t.id === 'a' ? 'Ace' : 'Bolt'}${n}`, teamId: t.id, country: t.region })));
const matches = [1, 2, 3, 4].map(n => ({
  id: `m${n}`, tournamentId: n < 3 ? 't' : 'u', tournamentName: n < 3 ? 'Lagos Cup' : 'Accra Cup', roundName: n % 2 ? 'Semifinal' : 'Final', matchNumber: n, bestOf: 3, status: 'completed', streamUrl: '',
  teamAId: 'a', teamBId: 'b', teamAName: 'Alpha', teamBName: LONG, teamALogo: '', teamBLogo: '', scoreA: n === 3 ? 1 : 2, scoreB: n === 3 ? 2 : 1, winnerId: n === 3 ? 'b' : 'a',
  scheduledAt: null, date: `2026-1${n < 3 ? 0 : 1}-0${n}T18:00:00.000Z`, completedAt: `2026-1${n < 3 ? 0 : 1}-0${n}T19:00:00.000Z`, timeConfirmed: true, mapResults: [],
}));
const maps = matches.flatMap(m => ([['Hardpoint', 'Hacienda', 250, 180], ['Search and Destroy', 'Meltdown', 3, 6], ['Control', 'Raid', m.scoreA > m.scoreB ? 3 : 1, m.scoreA > m.scoreB ? 1 : 3]] as const).map(([mode, map, scoreA, scoreB], i) => ({ matchId: m.id, number: i + 1, mode, map, scoreA, scoreB })));
const lines = maps.flatMap(m => players.map((p, i) => ({ matchId: m.matchId, playerId: p.id, teamId: p.teamId, mode: m.mode, maps: 1, mapNumber: m.number, kills: 30 - i * 2, deaths: 18 + i, assists: 4, score: 3000 - i * 100, damage: 2800 - i * 90, objective: m.mode === 'Search and Destroy' ? null : 60, mvp: i === 0 })));
const scene = buildScene({ matches, teams, players, maps, lines, tournaments: [{ id: 't', name: 'Lagos Cup' }, { id: 'u', name: 'Accra Cup' }], champions: [{ tournamentId: 't', teamId: 'a', createdAt: '2026-10-02' }, { tournamentId: 'u', teamId: 'a', createdAt: '2026-11-04' }] } as any);
const NOW = Date.parse('2026-11-20T12:00:00Z');
const tournaments = [{ id: 'u', name: 'Accra Cup' }, { id: 't', name: 'Lagos Cup' }];
const named = (id: string) => ({ id, name: scene.players.get(id)!.name, teamName: scene.players.get(id)!.teamName });

async function mockApi(page: Page, changes: Record<string, unknown> = {}) {
  await page.route('**/api/**', route => {
    const url = new URL(route.request().url());
    const query = url.searchParams;
    const rows = (kind: 'teams' | 'players') => ratingTable(scene, kind, '', NOW).map(r => ({ ...r, logoUrl: '', region: '', teamName: '', ...(kind === 'teams' ? { name: scene.teams.get(r.id)!.name, region: scene.teams.get(r.id)!.region } : named(r.id)) }));
    const both = query.get('a') && query.get('b');
    const answers: Record<string, () => unknown> = {
      '/api/auth/me': () => ({ user: null, authenticated: false }),
      '/api/fan/me': () => ({ fan: { id: 'f', displayName: 'Ada', email: 'ada@example.test' } }),
      '/api/fan/rivalries': () => ({ ok: true }),
      '/api/public/matches/m4': () => ({ match: matches[3], teamA: null, teamB: null, headToHead: null, playerStats: lines.filter(l => l.matchId === 'm4').map(l => ({ ...l, name: named(l.playerId).name })), maps: maps.filter(m => m.matchId === 'm4'), pickBan: null }),
      '/api/public/matches/m4/forecast': () => ({ forecast: matchForecast(scene, matches[3]) }),
      '/api/public/records': () => ({ totals: { matchesPlayed: 4, teamsWithResults: 2, players: 6, tournamentsFinished: 2 }, minMatchesForWinRate: 5, leaders: { wins: [], winRate: [], streak: [], titles: [], played: [] }, biggestWins: [], tournaments, records: sceneRecords(scene, query.get('mode') ?? '') }),
      '/api/public/report': () => ({ ...monthlyReport(scene, query.get('month') ?? '', NOW, query.get('region') ?? ''), records: sceneRecords(scene) }),
      '/api/public/ratings': () => ({ rows: rows(query.get('kind') === 'players' ? 'players' : 'teams'), tournaments }),
      '/api/public/rivalries': () => { const found = rivalries(scene, 'all', NOW); return { ...found, closest: found.closest.map(r => ({ ...r, votesA: 0, votesB: 0, myVote: null })) }; },
      '/api/public/duel': () => ({ players: players.map(p => named(p.id)), duel: both ? playerDuel(scene, query.get('a')!, query.get('b')!) : null, votes: both ? { a: 0, b: 0, mine: null } : null }),
      '/api/public/year': () => ({ year: '2026', years: ['2026'], teams: teams.map(t => ({ id: t.id, name: t.name })), players: players.map(p => named(p.id)), team: query.get('id') === 'a' ? { name: 'Alpha', ...teamProfile(scene, 'a') } : null, player: query.get('id') === 'a1' ? { name: 'Ace1', teamName: 'Alpha', ...playerProfile(scene, 'a1') } : null }),
      '/api/public/tournaments/t/stats': () => tournamentStats(scene, 't'),
    };
    const answer = changes[url.pathname] ?? answers[url.pathname]?.();
    return answer ? route.fulfill({ json: answer }) : route.fulfill({ status: 404, json: { error: 'Not found' } });
  });
}

test('a match shows each map, and the numbers of every player on it', async ({ page }) => {
  await mockApi(page);
  await page.goto('/matches/m4');
  await expect(page.getByRole('heading', { name: 'Chance of winning before the match' })).toBeVisible();
  await expect(page.locator('.mode-score').first()).toContainText('Hacienda');
  const ace = page.getByRole('row', { name: /Ace1/ });
  await expect(ace).toContainText('90');
  await page.getByRole('button', { name: 'Raid', exact: true }).click();
  await expect(ace).toContainText('30');
  await expect(ace).not.toContainText('90');
});

test('records can be narrowed to one mode', async ({ page }) => {
  await mockApi(page);
  await page.goto('/records');
  await expect(page.getByRole('heading', { name: 'Most titles won by a team' })).toBeVisible();
  await page.getByRole('button', { name: 'Hardpoint', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Most titles won by a team' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Most kills on one map' })).toBeVisible();
});

test('a team can be found in the ratings', async ({ page }) => {
  await mockApi(page);
  await page.goto('/ratings');
  await expect(page.locator('tbody tr')).toHaveCount(2);
  await page.getByLabel('Find a team').fill('alph');
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await page.getByLabel('Find a team').fill('nobody');
  await expect(page.locator('main')).toContainText('No one matches these filters.');
});

test('two players go head to head, and a fan can vote', async ({ page }) => {
  await mockApi(page);
  await page.goto('/head-to-head');
  await choose(page, 'First player', 'a1');
  await choose(page, 'Second player', 'b1');
  await expect(page.locator('main')).toContainText('More kills: Ace1 4, Bolt1 0');
  const saved = page.waitForRequest(r => r.method() === 'PUT' && r.url().endsWith('/api/fan/rivalries'));
  await page.getByRole('button', { name: 'Ace1' }).click();
  expect((await saved).postDataJSON()).toEqual({ kind: 'players', teamId: 'a1', otherId: 'b1' });
  await expect(page.getByRole('status')).toContainText('Vote saved.');
});

test('an admin saves one map with its score and players', async ({ page }) => {
  const admin = { userId: 'x', id: 'x', email: 'admin@example.test', name: 'Admin', role: 'Super Admin', isAdmin: true, sections: ['matches'] };
  const record = { teamId: 'a', name: 'Alpha', logoUrl: '', played: 4, wins: 3, losses: 1, winRate: 75, bestStreak: 2, currentStreak: 1, titles: 2, form: ['W'], points: 0, tier: 'Tier 1', region: 'Nigeria' };
  await mockApi(page, {
    '/api/auth/me': { user: admin, authenticated: true },
    '/api/admin/me': { user: admin },
    '/api/public/matches/m4': { match: matches[3], teamA: { record, players: [{ id: 'a1', inGameName: 'Ace1', role: 'Captain', country: '' }] }, teamB: null, headToHead: null, playerStats: [], maps: [], pickBan: null },
    '/api/admin/matches/m4/maps/1': { ok: true },
  });
  await page.goto('/matches/m4');
  await page.getByText('Enter player stats').click();
  await choose(page, 'What to enter', '1');
  await choose(page, 'Mode', 'Hardpoint');
  await choose(page, 'Map', 'Hacienda');
  await page.getByLabel('Alpha, score on this map').fill('250');
  await page.getByLabel(`${LONG}, score on this map`).fill('190');
  await page.getByLabel('Ace1 kills').fill('31');
  await page.getByLabel('Ace1 deaths').fill('12');
  const saved = page.waitForRequest(r => r.method() === 'PUT' && r.url().endsWith('/maps/1'));
  await page.getByRole('button', { name: 'Save map 1' }).click();
  expect((await saved).postDataJSON()).toMatchObject({ mode: 'Hardpoint', map: 'Hacienda', scoreA: '250', scoreB: '190', rows: [{ playerId: 'a1', kills: '31', deaths: '12' }] });
  await expect(page.getByRole('status')).toContainText('Map 1 saved.');
});

test('the stats pages fit a small phone', async ({ page }) => {
  await mockApi(page);
  await page.setViewportSize({ width: 320, height: 640 });
  for (const path of ['/stats', '/ratings', '/ratings?show=players', '/records', '/rivalries', '/report', '/head-to-head?a=a1&b=b1', '/year-in-review?id=a', '/year-in-review?show=players&id=a1', '/matches/m4']) {
    await page.goto(path);
    await expect(page.locator('main')).toContainText(/Alpha|Ace1/);
    await page.waitForLoadState('networkidle');
    expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(320);
  }
});
