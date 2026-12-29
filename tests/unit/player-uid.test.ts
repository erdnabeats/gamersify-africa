import assert from 'node:assert/strict';
import { test } from 'node:test';
import { banCheck, findSaved, readUid, uidProblem, withoutPrivate } from '../../backend/features/player-uid';

const ace = { id: '1', playerId: 'P1', inGameName: 'Ace', uid: '700001', teamId: 'red', teamName: 'Red' };
const free = { id: '2', playerId: 'P2', inGameName: 'Bolt', uid: '700002', teamId: null };
const noUid = { id: '3', playerId: 'P3', inGameName: 'Cole', uid: '', teamId: 'red' };
const players = [ace, free, noUid];
const ban = (subjectId: string, more = {}) => ({ subjectType: 'player', subjectId, type: 'ban', status: 'active', uid: '', ...more });
const add = (person: object, teamId: string, sanctions: ReturnType<typeof ban>[] = [], byStaff = true) => uidProblem([{ inGameName: 'New name', ...person }], teamId, players, sanctions, byStaff);

test('reads a UID', () => {
  assert.equal(readUid(' 6742 0011 '), '67420011');
  assert.equal(readUid(''), '');
  assert.equal(readUid(undefined), undefined);
  assert.throws(() => readUid('12-3'));
});

test('the UID and device are taken out of public records', () => assert.deepEqual(withoutPrivate({ inGameName: 'Ace', uid: '700001', device: 'iPhone 13', deviceSerial: 'F2LX1' }), { inGameName: 'Ace' }));

test('a ban follows the UID to a new name and team, until it ends or is lifted', () => {
  assert.match(add({ uid: '700002' }, 'blue', [ban('2')]), /banned/);
  assert.match(add({ uid: '700009' }, 'blue', [ban('deleted', { uid: '700009' })]), /banned/);
  assert.equal(add({ uid: '700002' }, 'blue', [ban('2', { status: 'lifted' })]), '');
  assert.equal(add({ uid: '700002' }, 'blue', [ban('2', { expiresAt: '2020-01-01' })]), '');
  assert.equal(add({ uid: '700002' }, 'blue', [ban('2', { type: 'warning' })]), '');
  assert.equal(banCheck(players, [ban('2')])({ uid: '700002' }), true);
});

test('a team with a banned player can still be edited', () => {
  assert.equal(add({ playerId: 'P1', uid: '700001' }, 'red', [ban('1')]), '');
  assert.equal(add({ playerId: 'P3', uid: '700003' }, 'red', [ban('3')]), '');
});

test('one UID is one player', () => {
  assert.match(add({ uid: '700001' }, 'blue'), /Ace, who is on Red/);
  assert.doesNotMatch(add({ uid: '700001' }, 'blue', [], false), /Ace/);
  assert.match(uidProblem([{ inGameName: 'A', uid: '9' }, { inGameName: 'B', uid: '9' }], 'blue', players, [], true), /same UID/);
});

test('a manager can add a UID but not change or clear one', () => {
  assert.equal(add({ playerId: 'P3', uid: '700003' }, 'red', [], false), '');
  assert.match(add({ playerId: 'P1', uid: '700004' }, 'red', [], false), /Only Gamersify/);
  assert.match(add({ playerId: 'P1', uid: '' }, 'red', [], false), /Only Gamersify/);
  assert.equal(add({ playerId: 'P1' }, 'red', [], false), '');
  assert.equal(add({ playerId: 'P1', uid: '700004' }, 'red'), '');
});

test('a player who comes back is matched to their old record', () => {
  assert.equal(findSaved({ inGameName: 'New name', uid: '700002' }, 'blue', players)?.id, '2');
  assert.equal(findSaved({ inGameName: 'New name', uid: '700001' }, 'blue', players), undefined);
});
