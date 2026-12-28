import { test, expect, openSection } from './fixtures';
import { choose, sayYes } from './controls';

test('a host runs a solo 1v1 knockout from entries to champion', async ({ adminPage: host, browser }) => {
  await sayYes(host);
  const name = `Solo Cup ${Date.now()}`;

  await openSection(host, 'Solo 1v1');
  await host.getByRole('link', { name: 'New solo tournament' }).click();
  await host.getByLabel('Name', { exact: true }).fill(name);
  await host.getByLabel('Number of players').fill('2');
  await host.getByLabel('Different maps in the final').check();
  await choose(host, 'Maps per match, the final', '5');
  const final = host.getByRole('group', { name: 'the final' });
  await final.getByLabel('Map 4').fill('Rust');
  await final.getByLabel('Map 5').fill('Raid');
  await host.getByRole('button', { name: 'Create tournament' }).click();
  await expect(host.getByRole('heading', { name })).toBeVisible();
  for (const player of ['Ace', 'Blaze']) {
    await host.getByLabel('In-game name').fill(player);
    await host.getByRole('button', { name: 'Add player' }).click();
    await expect(host.getByText(`${player} added.`)).toBeVisible();
  }
  await expect(host.getByText('Every place is taken.')).toBeVisible();

  // A visitor finds it full, until the host adds places.
  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto('/tournaments');
  await visitor.getByRole('navigation', { name: 'Kind of tournament' }).getByRole('link', { name: 'Solo 1v1' }).click();
  await visitor.getByRole('link', { name: new RegExp(name) }).click();
  await expect(visitor.getByRole('heading', { name: 'Every place is taken' })).toBeVisible();
  await host.getByRole('button', { name: 'Add 8 places' }).click();
  await expect(host.getByRole('heading', { name: 'Players, 2 of 10' })).toBeVisible();

  await visitor.reload();
  await visitor.getByRole('button', { name: 'Enter this tournament' }).click();
  await visitor.getByLabel('Name shown on the leaderboard').fill(`Solo ${Date.now() % 1e9}`);
  await visitor.getByLabel('Email').fill(`solo-${Date.now()}@example.test`);
  await visitor.getByLabel(/^Password/).fill('a-long-password');
  await visitor.getByRole('button', { name: 'Create account' }).click();
  await visitor.getByLabel('In-game name').fill('ace');
  await visitor.getByLabel('WhatsApp or Discord').fill('secret-contact');
  await visitor.getByRole('button', { name: 'Enter tournament' }).click();
  await expect(visitor.getByText('That in-game name is already entered.')).toBeVisible();
  await visitor.getByLabel('In-game name').fill('Comet');
  await visitor.getByRole('button', { name: 'Enter tournament' }).click();
  await expect(visitor.getByRole('heading', { name: 'You are in, Comet' })).toBeVisible();

  // Contacts reach the host only.
  const id = new URL(visitor.url()).pathname.split('/').pop();
  expect(await (await visitor.request.get(`/api/public/solo/${id}`)).text()).not.toContain('secret-contact');
  expect((await visitor.request.get(`/api/admin/solo/${id}`)).status()).toBe(401);
  await host.reload();
  await expect(host.getByText('secret-contact')).toBeVisible();

  await host.getByRole('button', { name: 'Draw the bracket' }).click();
  await expect(host.getByText('1 player went straight to the next round.')).toBeVisible();
  const match = host.getByRole('button', { name: /against/ });
  await expect(match).toHaveCount(1);

  // Semi-final, best of three: too few maps is refused, then 2-1.
  const enter = async (scores: [string, string][]) => {
    for (const [i, pair] of scores.entries()) {
      const inputs = host.getByRole('group', { name: `Map ${i + 1}:` }).getByRole('spinbutton');
      await inputs.nth(0).fill(pair[0]);
      await inputs.nth(1).fill(pair[1]);
    }
    await host.getByRole('button', { name: 'Save result' }).click();
  };
  await match.click();
  await enter([['20', '10']]);
  await expect(host.getByText('A player needs 2 maps to win this match.')).toBeVisible();
  await enter([['20', '10'], ['12', '20'], ['20', '18']]);
  await expect(host.getByText('Result saved.')).toBeVisible();

  await expect(match).toHaveCount(2);
  await match.nth(1).click();
  await enter([['20', '1'], ['20', '2'], ['20', '3']]);
  await expect(host.getByRole('heading', { name: /is the champion/ })).toBeVisible();

  // The semi-final cannot change under a finished final.
  await match.nth(0).click();
  await host.getByRole('button', { name: 'Clear result' }).click();
  await expect(host.getByText('The winner has already played the next match. Clear that result first.')).toBeVisible();

  await visitor.reload();
  await expect(visitor.getByText('Champion:')).toBeVisible();
  await expect(visitor.getByRole('heading', { name: 'Final', exact: true })).toBeVisible();

  await host.getByRole('button', { name: 'Delete tournament' }).click();
  await expect(host.getByText(`${name} deleted.`)).toBeVisible();
});
