import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isLeague, leagueFinished, leagueSchedule, leagueTable } from '../../backend/features/league';

const ids = (n: number) => Array.from({ length: n }, (_, i) => `t${i}`);

test('every team meets every other team once, and plays at most once a round', () => {
  for (let n = 2; n <= 32; n++) {
    const rows = leagueSchedule('x', ids(n));
    assert.equal(rows.length, (n * (n - 1)) / 2, `${n} teams`);
    assert.equal(new Set(rows.map(m => [m.teamAId, m.teamBId].sort().join())).size, rows.length);
    const rounds = Math.max(...rows.map(m => m.round));
    assert.equal(rounds, n % 2 ? n : n - 1);
    for (let round = 1; round <= rounds; round++) {
      const playing = rows.filter(m => m.round === round).flatMap(m => [m.teamAId, m.teamBId]);
      assert.equal(playing.length, n % 2 ? n - 1 : n);
      assert.equal(new Set(playing).size, playing.length);
    }
    assert.equal(new Set(rows.map(m => m.matchKey)).size, rows.length);
  }
});

const teams = ['a', 'b', 'c', 'd'].map(id => ({ id, name: id }));
const result = (teamAId: string, teamBId: string, scoreA: number, scoreB: number, status = 'completed') => ({ bracket: 'league', teamAId, teamBId, scoreA, scoreB, status, winnerId: status === 'completed' ? (scoreA > scoreB ? teamAId : teamBId) : null });
const order = (matches: ReturnType<typeof result>[]) => leagueTable(teams, matches).map(r => r.teamId).join('');

test('wins come first, then the match between level teams, then maps', () => {
  // a and b both win twice. b has the better maps, but a beat b.
  assert.equal(order([result('a', 'b', 2, 1), result('a', 'c', 2, 1), result('d', 'a', 2, 0), result('b', 'c', 2, 0), result('b', 'd', 2, 0), result('c', 'd', 2, 0)]).slice(0, 2), 'ab');
  // a, b and c beat each other in a circle, so maps decide.
  assert.equal(order([result('a', 'b', 2, 1), result('b', 'c', 2, 0), result('c', 'a', 2, 1), result('a', 'd', 2, 0), result('b', 'd', 2, 0), result('c', 'd', 2, 0)]), 'bacd');
});

test('only finished matches count, and it ends when none are left', () => {
  const done = result('a', 'b', 2, 0);
  assert.equal(leagueTable(teams, [done, result('c', 'd', 1, 0, 'live')]).find(r => r.teamId === 'c')!.played, 0);
  assert.equal(leagueFinished([done, result('c', 'd', 1, 0, 'live')]), false);
  assert.equal(leagueFinished([done, { ...result('c', 'd', 0, 0, 'live'), deletedAt: 'x' } as any]), true);
  assert.equal(leagueFinished([]), false);
});

test('an old Round Robin that was drawn as a knockout is still shown as one', () => {
  assert.equal(isLeague('Round Robin', [{ bracket: 'winners' }]), false);
  assert.equal(isLeague('Round Robin', []), true);
  assert.equal(isLeague('Single Elimination', []), false);
});
