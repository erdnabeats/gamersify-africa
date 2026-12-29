import assert from 'node:assert/strict';
import test from 'node:test';
import { gamesToPlay, modeTotals, readGames } from '../../backend/features/match-room-rules';

const game = (scoreA: unknown, scoreB: unknown) => ({ scoreA, scoreB, map: '' });

test('map scores give the match score, up to the limit of each mode', () => {
  const read = readGames([game(250, 249), game(4, 20), game(3, 2)], 3);
  assert.ok(typeof read !== 'string');
  assert.deepEqual([read.scoreA, read.scoreB], [2, 1]);
  assert.deepEqual(read.games.map(g => g.mode), ['Hardpoint', 'Search and Destroy', 'Control']);
  assert.deepEqual(modeTotals(read.games)[1], { mode: 'Search and Destroy', teamAWins: 0, teamBWins: 1 });
});

test('scores that cannot be right are refused', () => {
  const says = (games: unknown, words: RegExp, bestOf = 3) => assert.match(String(readGames(games, bestOf)), words);
  says([game(251, 0), game(6, 0)], /cannot be over 250/);
  says([game(250, 0), game(21, 0)], /cannot be over 20/);
  says([game(250, 0), game(0, 6), game(4, 0)], /cannot be over 3/);
  says([game(250, 250), game(6, 0)], /cannot be level/);
  says([game('', 100)], /both scores for map 1/);
  says([game(1.5, 0)], /both scores/);
  says([game(-1, 0)], /both scores/);
  says([game(250, 0)], /needs 2 maps/);
  says([game(250, 0), game(6, 0), game(3, 0)], /already won/);
  says('nonsense', /needs 2 maps/);
  says([game(6, 2), game(6, 2)], /already won/, 1);
});

test('the form asks for a map only when it is needed', () => {
  const [a, b] = [{ scoreA: 1, scoreB: 0 }, { scoreA: 0, scoreB: 1 }];
  assert.equal(gamesToPlay(3, []), 2);
  assert.equal(gamesToPlay(3, [a]), 2);
  assert.equal(gamesToPlay(3, [a, a]), 2);
  assert.equal(gamesToPlay(3, [a, b]), 3);
  assert.equal(gamesToPlay(5, []), 3);
  assert.equal(gamesToPlay(5, [a, b, a]), 4);
  assert.equal(gamesToPlay(5, [a, b, a, b]), 5);
  assert.equal(gamesToPlay(1, []), 1);
});
