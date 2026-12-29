import assert from 'node:assert/strict';
import { test } from 'node:test';
import { entryProblem, modeProblem, readSerial, rosterProblem } from '../../backend/features/roster-rules';

const team = (players: number, more: string[] = []) => ['Captain', ...Array(players).fill('Player'), ...more].map((role, i) => ({ inGameName: `P${i}`, role, device: 'iPhone 13', deviceSerial: `SER${i}00` }));

test('four players can enter Battle Royale, and Multiplayer needs five', () => {
  assert.notEqual(rosterProblem(team(2, ['Substitute', 'Coach'])), '');
  assert.equal(rosterProblem(team(3)), '');
  assert.equal(entryProblem(team(3), 'battle-royale'), '');
  assert.match(modeProblem(team(3), 'multiplayer'), /^Multiplayer needs/);
  assert.equal(entryProblem(team(4), 'multiplayer'), '');
  assert.equal(entryProblem(team(5, ['Substitute', 'Substitute', 'Manager', 'Coach']), 'multiplayer'), '');
  assert.notEqual(rosterProblem(team(6)), '');
  assert.notEqual(rosterProblem(team(3, ['Captain'])), '');
});

test('everyone who plays needs a device and serial number to enter, but not to be saved', () => {
  const people = team(4, ['Coach']);
  people[5].device = people[5].deviceSerial = '';
  assert.equal(entryProblem(people, 'multiplayer'), '');
  people[2].deviceSerial = '';
  assert.equal(rosterProblem(people), '');
  assert.equal(entryProblem(people, 'battle-royale'), 'Add the device and serial number of P2.');
});

test('reads a serial number', () => {
  assert.equal(readSerial(' f2lx 1abc-9 '), 'F2LX1ABC-9');
  assert.equal(readSerial(''), '');
  assert.equal(readSerial(undefined), undefined);
  assert.throws(() => readSerial('no/slash'));
});
