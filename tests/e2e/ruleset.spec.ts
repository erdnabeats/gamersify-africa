import { test, expect } from './fixtures';
import { sayYes } from './controls';

const kinds = [
  { kind: 'team', form: '/admin/tournaments/new', page: '/tournaments/', section: 'Teams and players' },
  { kind: 'solo', form: '/admin/solo/new', page: '/solo/', section: 'Entering' },
  { kind: 'battle royale', form: '/admin/royale/new', page: '/battle-royale/', section: 'Lobbies' },
];

for (const { kind, form, page: path, section } of kinds) {
  test(`a host writes the ruleset of a ${kind} tournament and visitors read it`, async ({ adminPage: page, browser }) => {
    await sayYes(page);
    await page.goto(form);
    await page.getByLabel('Name', { exact: true }).fill(`Ruleset ${kind} ${Date.now()}`);
    if (kind === 'battle royale') await page.getByLabel('Points for 1st place').fill('10');
    const field = page.getByLabel('Ruleset');
    await field.fill('Something typed by mistake');
    await page.getByRole('button', { name: 'Start from a draft' }).click();
    await expect(field).toHaveValue(new RegExp(`# ${section}`));
    await field.fill(`${await field.inputValue()}\n\n# House rules\nSnipers are not allowed.\n<b>Best of five.</b>`);
    await page.getByText('See how players will read it').click();
    await expect(page.getByRole('heading', { name: 'House rules' })).toBeVisible();
    await page.getByRole('button', { name: 'Create tournament' }).click();
    await expect(page).not.toHaveURL(/\/new$/);

    const visitor = await (await browser.newContext()).newPage();
    await visitor.goto(path + page.url().split('/').pop());
    await visitor.getByRole('link', { name: 'Read the ruleset' }).click();
    const rules = visitor.locator('#ruleset');
    await expect(rules.getByRole('heading', { name: 'Ruleset' })).toBeInViewport();
    await expect(rules.getByRole('heading', { name: section })).toBeVisible();
    await expect(rules.getByText('Snipers are not allowed.')).toBeVisible();
    await expect(rules.getByText('<b>Best of five.</b>')).toBeVisible();
    await visitor.close();
  });
}
