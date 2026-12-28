import test from 'node:test';
import assert from 'node:assert/strict';
import { fillGroups, groupSizes, groupStandings, planRounds, resultProblem, spreadGroups, structureProblem } from '../../backend/features/royale-rules';

const rounds = [{ groups: 4, qualifiers: 6, lobbies: 8 }, { groups: 1, qualifiers: 0, lobbies: 5 }];
const ids = (n: number) => Array.from({ length: n }, (_, i) => `t${i + 1}`);

test('teams are followed from round to round', () => {
  assert.equal(structureProblem(100, rounds), '');
  assert.deepEqual(planRounds(100, rounds).map(p => [p.teams, p.sizes[0], p.lobbiesEach, p.through]), [[100, 25, 2, 24], [24, 24, 5, 0]]);
  assert.deepEqual(groupSizes(50, 3), [17, 17, 16]);
});

test('no lobby can hold more than 25 teams', () => {
  assert.match(structureProblem(101, rounds), /^Round 1: .*26 in a lobby.*at least 5 groups/);
  assert.match(structureProblem(100, [{ ...rounds[0], qualifiers: 7 }, rounds[1]]), /^Final: 28 teams reach the final/);
  assert.equal(structureProblem(25, [rounds[1]]), '');
  assert.match(structureProblem(26, [rounds[1]]), /^Final/);
});

test('settings that cannot be played are refused', () => {
  const first = (change: object, teams = 100) => structureProblem(teams, [{ ...rounds[0], ...change }, rounds[1]]);
  assert.match(first({ lobbies: 6 }), /use 4, 8 or 12 lobbies/);
  assert.match(first({ groups: 0 }), /number of groups/);
  assert.match(first({ groups: NaN }), /number of groups/);
  assert.match(first({ qualifiers: 0 }), /how many teams qualify/);
  assert.match(first({}, 20), /6 teams cannot qualify from a group of 5/);
  assert.match(structureProblem(20, [{ groups: 2, qualifiers: 0, lobbies: 2 }]), /one winner/);
  assert.match(structureProblem(20, []), /rounds/);
});

test('groups are filled in order, or dealt out by rank', () => {
  assert.deepEqual(fillGroups(ids(5), 2), [['t1', 't2', 't3'], ['t4', 't5']]);
  assert.deepEqual(spreadGroups(ids(8), 4), [['t1', 't8'], ['t2', 't7'], ['t3', 't6'], ['t4', 't5']]);
  assert.deepEqual(spreadGroups(ids(7), 3).map(g => g.length).sort(), [2, 2, 3]);
});

test('standings add placement and kill points, and split level teams', () => {
  const points = { placementPoints: [10, 6, 5], killPoints: 1 };
  const lobby = (number: number, ...rows: [string, number, number][]) => ({ number, results: rows.map(([teamId, place, kills]) => ({ teamId, place, kills })) });
  const table = groupStandings(ids(5), [lobby(1, ['t1', 1, 0], ['t2', 2, 4], ['t3', 3, 5], ['t4', 4, 10]), lobby(5)], points);
  // All four have 10 points: t1 won, then kills decide. t5 did not play.
  assert.deepEqual(table.map(r => [r.teamId, r.points, r.played]), [['t1', 10, 1], ['t4', 10, 1], ['t3', 10, 1], ['t2', 10, 1], ['t5', 0, 0]]);
  const level = groupStandings(['a', 'b'], [lobby(1, ['a', 1, 0], ['b', 2, 0]), lobby(2, ['b', 1, 0], ['a', 2, 0])], points);
  assert.deepEqual(level.map(r => r.teamId), ['b', 'a']);
  assert.equal(groupStandings(['a'], [lobby(1, ['a', 9, 3])], { placementPoints: [], killPoints: 0.1 })[0].points, 0.3);
});

test('a lobby result needs each place once and only its own teams', () => {
  const rows = (...places: number[]) => places.map((place, i) => ({ teamId: `t${i + 1}`, place, kills: 0 }));
  assert.equal(resultProblem(rows(2, 1, 3), ids(4)), '');
  assert.equal(resultProblem([], ids(4)), '');
  assert.match(resultProblem(rows(1, 1, 2), ids(4)), /Two teams have place 1/);
  assert.match(resultProblem(rows(1, 2, 4), ids(4)), /Place 3 is missing/);
  assert.match(resultProblem(rows(1, 2, 3), ids(2)), /do not match/);
  assert.match(resultProblem([{ teamId: 't1', place: 1, kills: -1 }, { teamId: 't2', place: 2, kills: 0 }], ids(2)), /Kills/);
});
