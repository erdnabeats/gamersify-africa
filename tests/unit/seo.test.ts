import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { moreNav, primaryNav } from '../../src/lib/navigation';
import { headTags, isSearchable, pageSeo, publicUrl } from '../../src/lib/seo';

const SITE = 'https://example.com/folder/';
const paths = ['/', ...[...primaryNav, ...moreNav.flatMap(group => group.items)].map(item => item.path)];

test('every page has its own title and description, short enough to be shown whole', () => {
  const pages = paths.map(path => pageSeo(path) ?? assert.fail(`${path} has nothing in seo.ts`));
  assert.equal(new Set(pages.map(page => page.title)).size, paths.length);
  assert.equal(new Set(pages.map(page => page.description)).size, paths.length);
  for (const page of pages) {
    assert.ok(page.title.length <= 65, page.title);
    assert.ok(page.description.length <= 165, page.description);
  }
});

test('every page title is translated', () => {
  for (const code of ['fr', 'pt', 'ar']) {
    const words = JSON.parse(readFileSync(new URL(`../../src/i18n/${code}.json`, import.meta.url), 'utf8'));
    for (const path of paths) assert.ok(words[pageSeo(path)!.title.split(' | ')[0]], `${code}: ${path}`);
  }
});

test('addresses follow the site, and sign-in pages stay out of search', () => {
  assert.equal(publicUrl(SITE, '/'), 'https://example.com/folder/');
  assert.equal(publicUrl(SITE, '/about'), 'https://example.com/folder/about/');
  assert.match(headTags(SITE, '/about'), /rel="canonical" href="https:\/\/example\.com\/folder\/about\/"/);
  for (const path of ['/account', '/admin', '/admin/teams', '/manager']) {
    assert.equal(isSearchable(path), false);
    assert.match(headTags(SITE, path), /noindex/);
  }
});
