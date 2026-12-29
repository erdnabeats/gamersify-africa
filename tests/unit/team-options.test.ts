import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AFRICAN_COUNTRIES, COUNTRIES, readChoice, readWeaponRoles, regionOf, REGIONS } from '../../backend/features/team-options';

test('lists all 54 African countries once, before the rest of the world', () => {
  assert.equal(AFRICAN_COUNTRIES.length, 54);
  assert.equal(new Set(COUNTRIES).size, COUNTRIES.length);
  assert.deepEqual(COUNTRIES.slice(0, 54), AFRICAN_COUNTRIES);
});

test('finds the region of a country, and every African country has one', () => {
  assert.equal(regionOf('Nigeria'), 'Nigeria');
  assert.equal(regionOf('Ghana'), 'West Africa');
  assert.equal(regionOf('Zimbabwe'), 'Southern Africa');
  assert.ok(AFRICAN_COUNTRIES.every(c => REGIONS.includes(regionOf(c))));
});

test('only accepts choices on the list', () => {
  assert.equal(readChoice(undefined, REGIONS, 'region'), '');
  assert.throws(() => readChoice('Atlantis', COUNTRIES, 'country'), /not a country on the list/);
  assert.throws(() => readWeaponRoles(['Knife'], 'Player'));
});

test('weapon roles are for people who play, and stay as they were when left out', () => {
  assert.deepEqual(readWeaponRoles(['SMG', 'Sniper', 'SMG'], 'Captain'), ['Sniper', 'SMG']);
  assert.deepEqual(readWeaponRoles(['AR'], 'Coach'), []);
  assert.equal(readWeaponRoles(undefined, 'Player'), undefined);
});
