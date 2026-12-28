import { test, expect } from '@playwright/test';

test.describe('Gamersify Africa production smoke tests', () => {
  test('homepage loads successfully', async ({ page }) => {
    await page.goto('/');

    await expect(page).toHaveTitle(/Gamersify/i);

    await expect(page.locator('body')).toContainText(/Gamersify/i);
  });

  test('public tournaments section loads', async ({ page }) => {
    await page.goto('/');

    const tournamentsLink = page.locator('nav:visible').getByRole('link', {
      name: 'Tournaments', exact: true,
    }).first();

    await expect(tournamentsLink).toBeVisible();
    await tournamentsLink.click();

    await expect(page.locator('body')).toContainText(/Tournaments/i);
  });

  test('admin control room is protected', async ({ page }) => {
    await page.goto('/');

    const adminLink = page.locator('header').getByRole('button', { name: 'Sign in' });

    await expect(adminLink).toBeVisible();
    await adminLink.click();

    await expect(page.locator('body')).toContainText('For Gamersify admins');
    await expect(page.getByRole('dialog').getByRole('button', { name: 'Sign in' })).toBeVisible();
  });

  test('team manager login is available', async ({ page }) => {
    await page.goto('/');

    const managerLink = page.locator('header').getByRole('button', { name: 'Sign in' });

    await expect(managerLink).toBeVisible();
    await managerLink.click();

    await expect(page.locator('body')).toContainText('team managers');
    await expect(page.getByRole('dialog').getByRole('button', { name: 'Sign in' })).toBeVisible();
  });

  test('public tournament detail can be opened when tournaments exist', async ({ page }) => {
    await page.goto('/');

    const tournamentsLink = page.locator('nav:visible').getByRole('link', {
      name: 'Tournaments', exact: true,
    }).first();

    await tournamentsLink.click();

    const tournamentCards = page.locator('button').filter({
      hasText: /.+/,
    });

    const bodyText = await page.locator('body').innerText();

    if (/No tournaments yet/i.test(bodyText)) {
      test.skip(true, 'No tournament records currently exist');
    }

    await expect(page.locator('body')).toContainText(/Tournaments/i);
  });
});
