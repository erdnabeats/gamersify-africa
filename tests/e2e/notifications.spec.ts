import { test, expect, type Page } from '@playwright/test';

// These tests answer the API themselves, and stand in for the browser's own question and
// its push service, so they need no database and no connection.
type Save = { topics: string[]; language: string; subscription: { endpoint: string } };

async function open(page: Page, path: string, answer: 'granted' | 'denied' = 'granted', before: 'default' | 'denied' = 'default') {
  const saves: Save[] = [];
  await page.route('**/api/**', route => {
    const push = new URL(route.request().url()).pathname === '/api/public/push';
    if (push && route.request().method() === 'POST') saves.push(route.request().postDataJSON());
    return route.fulfill({ json: push ? { key: 'BAAA', topics: [] } : {} });
  });
  await page.addInitScript(([answer, before]) => {
    const now = () => localStorage.getItem('test_permission') ?? before;
    Object.defineProperty(Notification, 'permission', { get: now });
    Notification.requestPermission = async () => { localStorage.setItem('test_permission', answer); return answer as NotificationPermission; };
    const made = { endpoint: 'https://push.test/1', options: {}, toJSON: () => ({ endpoint: 'https://push.test/1', keys: {} }), unsubscribe: async () => { localStorage.removeItem('test_made'); return true; } };
    PushManager.prototype.getSubscription = async () => (localStorage.getItem('test_made') ? made : null) as never;
    PushManager.prototype.subscribe = async () => { localStorage.setItem('test_made', '1'); return made as never; };
  }, [answer, before]);
  await page.goto(path);
  return saves;
}
const invite = (page: Page) => page.getByRole('region', { name: 'Notifications' });
const all = ['live', 'results', 'news', 'rankings', 'bans'];

test('a visitor is asked, says yes, and can choose less later', async ({ page }) => {
  const saves = await open(page, '/');
  await invite(page).getByRole('button', { name: 'Turn on' }).click();
  await expect(invite(page).getByRole('heading', { name: 'Notifications are on' })).toBeVisible();
  expect(saves.map(s => s.topics)).toEqual([all]);

  await invite(page).getByRole('link', { name: 'Choose what to get' }).click();
  await page.getByLabel('Banned players').uncheck();
  await page.getByRole('button', { name: 'Save choices' }).click();
  await expect(page.getByText('Your choices are saved.')).toBeVisible();
  expect(saves.at(-1)!.topics).toEqual(all.slice(0, 4));

  await page.reload();
  await expect(page.getByLabel('Banned players')).not.toBeChecked();
  await page.getByRole('button', { name: 'Turn off' }).click();
  await expect(page.getByText('Notifications are off.')).toBeVisible();
  expect(saves.at(-1)!.topics).toEqual([]);
});

test('a visitor who says not now is left alone', async ({ page }) => {
  const saves = await open(page, '/');
  await invite(page).getByRole('button', { name: 'Not now' }).click();
  await page.reload();
  await page.waitForTimeout(6000);
  await expect(invite(page)).toBeHidden();
  expect(saves).toEqual([]);
});

test('a visitor whose browser blocks notifications is told how to allow them', async ({ page }) => {
  await open(page, '/', 'denied');
  await invite(page).getByRole('button', { name: 'Turn on' }).click();
  await expect(invite(page).getByText('This browser is blocking notifications')).toBeVisible();
  await page.goto('/notifications');
  await expect(page.getByText('This browser is blocking notifications')).toBeVisible();
  await page.waitForTimeout(6000);
  await expect(invite(page)).toBeHidden();
});

test('changing language sends the choices again', async ({ page }) => {
  const saves = await open(page, '/');
  await invite(page).getByRole('button', { name: 'Turn on' }).click();
  await expect(invite(page).getByRole('heading', { name: 'Notifications are on' })).toBeVisible();
  await page.evaluate(() => localStorage.setItem('gamersify_language', 'fr'));
  await page.reload();
  await expect.poll(() => saves.map(s => s.language)).toEqual(['en', 'fr']);
});

test.describe('on an iPhone', () => {
  test.use({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' });
  test('a visitor is shown how to add the site to the Home Screen first', async ({ page }) => {
    await page.addInitScript(() => { delete (window as { PushManager?: unknown }).PushManager; });
    await page.route('**/api/**', route => route.fulfill({ json: {} }));
    await page.goto('/');
    await expect(invite(page).getByText('Choose Add to Home Screen.')).toBeVisible();
    await expect(invite(page).getByRole('button', { name: 'Turn on' })).toBeHidden();
  });
});
