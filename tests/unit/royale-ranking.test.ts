import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_ROYALE_POINTS, finalPlaces, finishName, inSeason, royalePoints, royaleRanking, type RankedTournament } from '../../backend/features/royale-ranking';

const results = (...ids: string[]) => ids.map((teamId, i) => ({ teamId, place: i + 1, kills: 0 }));
// Two groups of three. The best two of each reach the final, and B2 wins it.
const cup = (over: Partial<RankedTournament> = {}): RankedTournament => ({
  id: 'cup', name: 'Cup', date: '2026-12-10T18:00:00.000Z', placementPoints: [10, 6, 3], killPoints: 1,
  teams: ['a1', 'a2', 'a3', 'b1', 'b2', 'b3'].map(id => ({ id, nameKey: `team ${id}`, teamId: `T${id}` })),
  groups: [{ id: 'A', round: 1, teamIds: ['a1', 'a2', 'a3'] }, { id: 'B', round: 1, teamIds: ['b1', 'b2', 'b3'] }, { id: 'F', round: 2, teamIds: ['a1', 'b1', 'a2', 'b2'] }],
  lobbies: [
    { groupId: 'A', round: 1, number: 1, results: results('a1', 'a2', 'a3') },
    { groupId: 'B', round: 1, number: 2, results: [{ teamId: 'b1', place: 1, kills: 2 }, { teamId: 'b2', place: 2, kills: 0 }, { teamId: 'b3', place: 3, kills: 4 }] },
    { groupId: 'F', round: 2, number: 1, results: results('b2', 'a1', 'b1', 'a2') },
  ],
  ...over,
});
const teams = ['a1', 'a2', 'a3', 'b1', 'b2', 'b3'].map(id => ({ id: `T${id}`, name: `Team ${id}` }));

test('the final decides the top, then the teams that went out', () => {
  // A3 and B3 were both third in their group; B3 has more points.
  assert.deepEqual(finalPlaces(cup()).map(p => [p.teamId, p.place]), [['b2', 1], ['a1', 2], ['b1', 3], ['a2', 4], ['b3', 5], ['a3', 6]]);
  assert.deepEqual(finalPlaces(cup())[2], { teamId: 'b1', place: 3, lobbies: 2, wins: 1, kills: 2 });
});

test('a team that never played has no place', () => {
  const t = cup();
  t.lobbies[0].results = results('a1', 'a2');
  assert.deepEqual(finalPlaces(t).map(p => p.teamId), ['b2', 'a1', 'b1', 'a2', 'b3']);
});

test('places are named, with everyone past 25th in one group', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 10, 11, 25, 26, 650].map(finishName), ['Winner', 'Runner-up', '3rd place', '4th or 5th place', '4th or 5th place', '6th to 10th place', '6th to 10th place', '11th to 25th place', '11th to 25th place', 'Took part', 'Took part']);
});

test('points add up over tournaments, and kills split level teams', () => {
  const { teams: rows, history } = royaleRanking([cup(), cup({ id: 'two' })], teams, DEFAULT_ROYALE_POINTS);
  assert.deepEqual(rows.map(r => [r.id, r.points]), [['Tb2', 20], ['Ta1', 16], ['Tb1', 12], ['Tb3', 8], ['Ta2', 8], ['Ta3', 6]]);
  assert.deepEqual([rows[0].tournaments, rows[0].titles, rows[3].kills], [2, 2, 8]);
  assert.equal(history.length, 12);
});

test('only teams on the site are ranked, and each counts once', () => {
  const t = cup();
  t.teams[4] = { id: 'b2', nameKey: 'nobody', teamId: null };
  // Typed in before the team had a page.
  t.teams[0] = { id: 'a1', nameKey: 'team a1', teamId: null };
  // The same team entered twice.
  t.teams[2] = { id: 'a3', nameKey: 'old name', teamId: 'Tb1' };
  const { teams: rows } = royaleRanking([t], teams, DEFAULT_ROYALE_POINTS);
  assert.deepEqual(rows.map(r => [r.id, r.points, r.tournaments]), [['Ta1', 8, 1], ['Tb1', 6, 1], ['Tb3', 4, 1], ['Ta2', 4, 1]]);
});

test('saved points replace the usual ones', () => {
  assert.equal(royalePoints({ Winner: 50 }).Winner, 50);
  assert.equal(royalePoints(null)['Took part'], 1);
});

test('a season holds its last day, and needs a date', () => {
  const season = { startDate: new Date('2026-12-01'), endDate: new Date('2026-12-10') };
  assert.equal(inSeason('2026-12-10T18:00:00.000Z', season), true);
  assert.equal(inSeason('2026-12-11T00:00:00.000Z', season), false);
  assert.equal(inSeason('2026-11-30T23:00:00.000Z', season), false);
  assert.equal(inSeason('2026-12-10T18:00:00.000Z', { startDate: null, endDate: null }), false);
});
