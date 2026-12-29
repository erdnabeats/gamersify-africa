import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beforeEach, test } from 'node:test';

const page = { pathname: '/' };
Object.assign(globalThis, { window: { location: page } });
const { preferredLanguage, t, useWords } = await import('../../src/i18n/index');
const { translateProps } = await import('../../src/i18n/translate-props');
const read = (code: string) => JSON.parse(readFileSync(new URL(`../../src/i18n/${code}.json`, import.meta.url), 'utf8')) as Record<string, string>;

beforeEach(() => { page.pathname = '/'; useWords('fr', read('fr')); });

test('translates whole phrases, and phrases with values in them', () => {
  assert.equal(t('Rankings'), 'Classements');
  assert.equal(t('Follow Lagos Lions'), 'Suivre Lagos Lions');
  assert.equal(t('This tournament is run by Lagos Crew, not by Gamersify.'), 'Ce tournoi est organisé par Lagos Crew, et non par Gamersify.');
  assert.equal(t('Best of 5'), 'Au meilleur des 5');
  assert.equal(t('Group stage, Round 2'), 'Phase de groupes, tour 2');
  assert.equal(t('Group B, Round 2'), 'Groupe B, Tour 2');
  assert.equal(t('Lagos Open, Semifinal'), 'Lagos Open, Demi-finale');
  assert.equal(t('Loading teams…'), 'Chargement des équipes…');
});

test('leaves names and unknown text alone', () => {
  assert.equal(t('Team Lagos'), 'Team Lagos');
  assert.equal(t('Something nobody has translated'), 'Something nobody has translated');
});

test('joins text that JSX has split, and keeps every child in its place', () => {
  const link = { type: 'a' };
  const { children } = translateProps('p', { children: ['Best of ', 5, false, link] }) as { children: unknown[] };
  assert.deepEqual(children, ['Au meilleur des 5', null, null, link]);
});

test('an option without a value still sends the English word', () => {
  assert.deepEqual(translateProps('option', { children: 'Captain' }), { children: 'Capitaine', value: 'Captain' });
});

test('the admin area and English stay as written', () => {
  page.pathname = '/admin';
  assert.equal(t('Rankings'), 'Rankings');
  page.pathname = '/';
  useWords('en', {});
  assert.equal(t('Rankings'), 'Rankings');
});

test('picks the saved language, then the browser language, then English', () => {
  assert.equal(preferredLanguage('pt', ['fr-FR']), 'pt');
  assert.equal(preferredLanguage(null, ['sw-KE', 'fr-SN']), 'fr');
  assert.equal(preferredLanguage('xx', ['sw-KE']), 'en');
});

test('every translation keeps the values of the English text', () => {
  const slots = (text: string) => (text.match(/\{\d\}/g) ?? []).sort().join();
  for (const code of ['fr', 'pt', 'ar']) {
    for (const [key, value] of Object.entries(read(code))) assert.equal(slots(value), slots(key), `${code}: ${key}`);
  }
});
