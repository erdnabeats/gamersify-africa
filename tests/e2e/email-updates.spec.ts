import { test, expect } from '@playwright/test';

// These tests answer the API themselves, so they need no database or email service.
const topics = [{ id: 'tournaments', label: 'New tournaments' }, { id: 'news', label: 'Transfer news' }, { id: 'rankings', label: 'Ranking updates' }];

for (const confirmed of [false, true]) {
  test(`the emailed link lets a ${confirmed ? 'subscriber change or stop' : 'new subscriber confirm'} updates`, async ({ page }) => {
    const saves: unknown[] = [];
    await page.route('**/api/public/email-updates', route => route.fulfill({ json: { open: true, topics } }));
    await page.route('**/api/public/email-updates/key1', route => {
      if (route.request().method() === 'PUT') saves.push(route.request().postDataJSON());
      return route.fulfill({ json: { email: 'ada@example.test', topics: ['news'], confirmed } });
    });
    await page.goto('/email-updates?key=key1');
    await expect(page.getByLabel('Transfer news')).toBeChecked();
    await expect(page.getByLabel('New tournaments')).not.toBeChecked();
    if (confirmed) {
      await page.getByRole('button', { name: 'Stop all emails' }).click();
      await expect(page.getByRole('heading', { name: 'Emails stopped' })).toBeVisible();
      expect(saves).toEqual([{ topics: [] }]);
    } else {
      await page.getByLabel('Ranking updates').check();
      await page.getByRole('button', { name: 'Confirm my email updates' }).click();
      await expect(page.getByRole('heading', { name: 'You are signed up' })).toBeVisible();
      expect(saves).toEqual([{ topics: ['news', 'rankings'] }]);
    }
  });
}

test('the page says so when emails are not set up', async ({ page }) => {
  await page.route('**/api/public/email-updates', route => route.fulfill({ json: { open: false, topics } }));
  await page.goto('/email-updates');
  await expect(page.getByRole('heading', { name: 'Opening soon' })).toBeVisible();
});
