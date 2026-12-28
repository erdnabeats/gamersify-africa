import { test, expect, openSection } from './fixtures';
import { choose, sayYes } from './controls';

const PASSWORD = 'a-long-test-password';

test('an owner accepts an applicant, who can then only do what their role allows', async ({ adminPage: owner, browser }) => {
  const email = `staff-${Date.now()}@example.test`;
  const visitor = await (await browser.newContext()).newPage();
  await sayYes(visitor);
  await sayYes(owner);

  await visitor.goto('/become-an-admin');
  await visitor.getByLabel('News Editor').check();
  await visitor.getByLabel('Your name').fill('Ada Test');
  await visitor.getByLabel('Email').fill(email);
  await visitor.getByLabel('Phone or WhatsApp').fill('+234 800 000 0000');
  await visitor.getByLabel('About you').fill('I write match reports.');
  await visitor.getByRole('button', { name: 'Send application' }).click();
  await expect(visitor.getByRole('heading', { name: 'Application sent' })).toBeVisible();

  // The owner gives a different role from the one asked for.
  await openSection(owner, 'Admins');
  const application = owner.getByRole('listitem').filter({ hasText: email });
  await expect(application.getByRole('combobox', { name: 'Role to give' })).toHaveAttribute('data-value', 'News Editor');
  await choose(application, 'Role to give', 'Match Admin');
  await application.getByRole('button', { name: 'Accept' }).click();
  const link = await owner.getByLabel('Private sign-in link').inputValue();

  await visitor.goto(link);
  await visitor.getByLabel('New password (12+ characters)').fill(PASSWORD);
  await visitor.getByLabel('Confirm new password').fill(PASSWORD);
  await visitor.getByRole('button', { name: 'Set new password' }).click();
  const signIn = visitor.getByRole('dialog', { name: 'Sign in' });
  await signIn.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await signIn.getByRole('button', { name: 'Sign in' }).click();
  await expect(visitor.locator('main')).toContainText('Match Admin');
  await openSection(visitor, 'Disputes');
  const links = visitor.getByRole('navigation', { name: 'Admin', exact: true, includeHidden: true }).getByRole('link', { includeHidden: true });
  await expect(links).toHaveText([/^Overview/, /^Matches/, /^Disputes/]);
  // An address the role does not cover opens the overview.
  await visitor.goto('/admin/admins');
  await expect(visitor.getByRole('heading', { level: 1, name: 'Overview' })).toBeVisible();

  // The server refuses too, whatever the page shows.
  const status = async (path: string) => (await visitor.request.get(path)).status();
  expect(await status('/api/admin/disputes')).toBe(200);
  expect(await status('/api/admin/transfer-news')).toBe(403);
  expect(await status('/api/admin/staff')).toBe(403);
  expect(await status('/api/admin/settings')).toBe(403);
  // The link works once.
  const again = await visitor.request.post('/api/auth/reset-password', { data: { token: new URL(link).searchParams.get('resetPassword'), email, password: PASSWORD, confirmPassword: PASSWORD } });
  expect(again.status()).toBe(400);

  const admin = owner.getByRole('listitem').filter({ hasText: email });
  await choose(admin, 'Role', 'News Editor');
  await expect(owner.getByText('Ada Test is now News Editor.')).toBeVisible();
  expect(await status('/api/admin/transfer-news')).toBe(200);
  expect(await status('/api/admin/disputes')).toBe(403);

  await admin.getByRole('button', { name: 'Remove' }).click();
  await expect(admin).toHaveCount(0);
  expect(await status('/api/admin/me')).toBe(401);
});
