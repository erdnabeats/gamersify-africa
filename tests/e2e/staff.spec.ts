import { test, expect } from './fixtures';

const PASSWORD = 'a-long-test-password';

test('an owner accepts an applicant, who can then only do what their role allows', async ({ adminPage: owner, browser }) => {
  const email = `staff-${Date.now()}@example.test`;
  const visitor = await (await browser.newContext()).newPage();
  visitor.on('dialog', dialog => dialog.accept());
  owner.on('dialog', dialog => dialog.accept());

  await visitor.goto('/become-an-admin');
  await visitor.getByLabel('News Editor').check();
  await visitor.getByLabel('Your name').fill('Ada Test');
  await visitor.getByLabel('Email').fill(email);
  await visitor.getByLabel('Phone or WhatsApp').fill('+234 800 000 0000');
  await visitor.getByLabel('About you').fill('I write match reports.');
  await visitor.getByRole('button', { name: 'Send application' }).click();
  await expect(visitor.getByRole('heading', { name: 'Application sent' })).toBeVisible();

  // The owner gives a different role from the one asked for.
  await owner.getByRole('button', { name: 'Admins' }).locator('visible=true').click();
  const application = owner.getByRole('listitem').filter({ hasText: email });
  await expect(application.getByLabel('Role to give')).toHaveValue('News Editor');
  await application.getByLabel('Role to give').selectOption('Match Admin');
  await application.getByRole('button', { name: 'Accept' }).click();
  const link = await owner.getByLabel('Private sign-in link').inputValue();

  await visitor.goto(link);
  await visitor.getByLabel('New password (12+ characters)').fill(PASSWORD);
  await visitor.getByLabel('Confirm new password').fill(PASSWORD);
  await visitor.getByRole('button', { name: 'Set new password' }).click();
  const signIn = visitor.getByRole('dialog', { name: 'Sign in' });
  await signIn.getByLabel('Password').fill(PASSWORD);
  await signIn.getByRole('button', { name: 'Sign in' }).click();
  await expect(visitor.locator('body')).toContainText('Operations, Match Admin');
  await expect(visitor.getByRole('button', { name: 'Disputes' }).locator('visible=true')).toBeVisible();
  await expect(visitor.getByRole('button', { name: 'Admins', exact: true })).toHaveCount(0);
  await expect(visitor.getByRole('button', { name: 'Settings', exact: true })).toHaveCount(0);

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
  await admin.getByLabel('Role').selectOption('News Editor');
  await expect(owner.getByText('Ada Test is now News Editor.')).toBeVisible();
  expect(await status('/api/admin/transfer-news')).toBe(200);
  expect(await status('/api/admin/disputes')).toBe(403);

  await admin.getByRole('button', { name: 'Remove' }).click();
  await expect(admin).toHaveCount(0);
  expect(await status('/api/admin/me')).toBe(401);
});
