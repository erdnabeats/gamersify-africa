import { expect, type Locator, type Page } from '@playwright/test';

type Option = string | { label: string };

// Picks from the site's own dropdown, by the option's value or its words.
export async function choose(scope: Page | Locator, label: string | RegExp, option: Option) {
  const page = 'page' in scope ? scope.page() : scope;
  await scope.getByRole('combobox', { name: label }).click();
  const list = page.getByRole('listbox');
  await (typeof option === 'string' ? list.locator(`[data-value="${option}"]`) : list.getByRole('option', { name: option.label, exact: true })).click();
  await expect(list).toHaveCount(0);
}

// Says yes to every "are you sure" question.
export const sayYes = (page: Page) => page.addLocatorHandler(page.getByRole('alertdialog'), dialog => dialog.locator('.button').click());
