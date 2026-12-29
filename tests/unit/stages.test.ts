import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bracketPlaces, drawGroups, firstRound, goingThrough, GROUPS, LEAGUE_KNOCKOUT, nextStep, readSetup, stageTables, SWISS, teamsNeeded, usualSwissRounds, type Setup, type StageMatch, type Stages } from '../../backend/features/stages';

const ids = (n: number) => Array.from({ length: n }, (_, i) => `t${i}`);
const make = (setup: Partial<Setup>, teams: number): Stages => {
  const s = { groups: 1, advance: 2, rounds: 0, knockout: 'single' as const, ...setup };
  return { ...s, draw: drawGroups(ids(teams), s.groups) };
};
const begun = (m: StageMatch) => !['scheduled', 'bye', 'cancelled'].includes(m.status);
const play = (m: any, aWins: boolean) => Object.assign(m, { status: 'completed', scoreA: aWins ? 2 : 0, scoreB: aWins ? 0 : 2, winnerId: aWins ? m.teamAId : m.teamBId });
let seed = 7;
const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;

// Plays every match of the first stage and gives back what is known when the knockout is drawn.
function playFirstStage(s: Stages, winner = () => random() < 0.5) {
  let matches: any[] = firstRound('x', s);
  for (;;) {
    for (const m of matches) if (m.status === 'scheduled') play(m, winner());
    const step = nextStep('x', s, matches, begun)!;
    if (step.places) return { matches, places: step.places };
    assert.equal(step.remove.length, 0);
    matches = [...matches, ...step.rows!];
  }
}

test('groups: everyone meets their own group once, and group rivals stay apart in the knockout', () => {
  for (const [teams, groups, advance] of [[8, 2, 2], [16, 4, 2], [32, 8, 2], [64, 16, 2], [16, 2, 4], [12, 3, 2], [13, 4, 2], [16, 4, 1], [20, 5, 3], [64, 16, 3]]) {
    for (let time = 0; time < 10; time++) {
      const s = make({ groups, advance }, teams);
      const sizes = s.draw!.map(g => g.length);
      assert.ok(Math.max(...sizes) - Math.min(...sizes) <= 1);
      const { matches, places } = playFirstStage(s);
      assert.equal(matches.length, sizes.reduce((sum, n) => sum + n * (n - 1) / 2, 0));
      assert.equal(new Set(matches.map(m => m.matchKey)).size, matches.length);
      const through = stageTables(s, matches).flatMap(t => t.rows.slice(0, advance).map(r => r.teamId));
      assert.deepEqual(places.filter(Boolean).sort(), through.sort());
      const groupOf = (id: string) => s.draw!.findIndex(g => g.includes(id));
      for (let i = 0; i < places.length; i += 2) if (places[i] && places[i + 1]) assert.notEqual(groupOf(places[i]), groupOf(places[i + 1]), `${teams}/${groups}/${advance}`);
      // With two through, they can only meet again in the final.
      if (advance === 2) for (const g of s.draw!) {
        const at = g.map(id => places.indexOf(id)).filter(i => i >= 0);
        assert.notEqual(at[0] < places.length / 2, at[1] < places.length / 2, `${teams}/${groups}`);
      }
    }
  }
});

test('a league sends its best teams through, and the best ones get the free passes', () => {
  // The team listed first in the draw always wins.
  const s = make({ advance: 6 }, 8);
  const matches: any[] = firstRound('x', s);
  for (const m of matches) play(m, Number(m.teamAId.slice(1)) < Number(m.teamBId.slice(1)));
  assert.deepEqual(nextStep('x', s, matches, begun)!.places, ['t0', '', 't3', 't4', 't1', '', 't2', 't5']);
  assert.deepEqual(bracketPlaces(ids(4)), ['t0', 't3', 't1', 't2']);
});

test('Swiss: everyone plays each round, nobody meets twice or rests twice', () => {
  for (let teams = 3; teams <= 64; teams++) {
    const rounds = Math.min(usualSwissRounds(teams), teams - 1);
    const s = make({ rounds }, teams);
    const { matches } = playFirstStage(s);
    for (let round = 1; round <= rounds; round++) {
      const playing = matches.filter(m => m.round === round).flatMap(m => [m.teamAId, m.teamBId]).filter(Boolean);
      assert.deepEqual([...playing].sort(), ids(teams).sort(), `${teams} teams, round ${round}`);
    }
    const pairs = matches.filter(m => m.status !== 'bye').map(m => [m.teamAId, m.teamBId].sort().join());
    if (teams > 6) assert.equal(new Set(pairs).size, pairs.length, `${teams} teams`);
    const rests = matches.filter(m => m.status === 'bye').map(m => m.teamAId);
    assert.equal(new Set(rests).size, rests.length);
    assert.equal(rests.length, teams % 2 ? rounds : 0);
  }
});

test('Swiss: too many rounds for the teams still ends', () => {
  for (const teams of [4, 5, 6, 8, 10, 11]) playFirstStage(make({ rounds: teams - 1 > 10 ? 10 : teams - 1 }, teams));
});

test('a corrected result draws the next part again, but never one that has begun', () => {
  const s = make({ rounds: 2 }, 4);
  const one: any[] = firstRound('x', s);
  one.forEach(m => play(m, true));
  const two: any[] = nextStep('x', s, one, begun)!.rows!;
  assert.equal(nextStep('x', s, [...one, ...two], begun), null);
  play(one[0], false);
  const again = nextStep('x', s, [...one, ...two], begun)!;
  assert.deepEqual(again.remove, two);
  assert.equal(again.rows!.length, 2);
  // Taken back altogether: the next round goes until the result is in.
  assert.deepEqual(nextStep('x', s, [{ ...one[0], status: 'live', winnerId: null }, one[1], ...two], begun), { remove: two });
  two[0].status = 'live';
  assert.equal(nextStep('x', s, [...one, ...two], begun), null);

  const league = make({ advance: 2 }, 3);
  const matches: any[] = firstRound('x', league);
  matches.forEach(m => play(m, Number(m.teamAId.slice(1)) < Number(m.teamBId.slice(1))));
  const { places } = nextStep('x', league, matches, begun)!;
  assert.deepEqual(places, ['t0', 't1']);
  const final: any = { bracket: 'winners', round: 1, slot: 0, status: 'scheduled', teamAId: 't0', teamBId: 't1' };
  assert.equal(nextStep('x', league, [...matches, final], begun), null);
  for (const m of matches) if ([m.teamAId, m.teamBId].includes('t2')) play(m, m.teamAId === 't2');
  assert.deepEqual(nextStep('x', league, [...matches, final], begun), { remove: [final], places: ['t2', 't0'] });
  final.status = 'completed';
  assert.equal(nextStep('x', league, [...matches, final], begun), null);
});

test('a setup that cannot work is refused in plain words', () => {
  const bad = (format: string, raw: object, places: number) => assert.equal(typeof readSetup(format, raw, places), 'string');
  bad(GROUPS, { groups: 1, advance: 2 }, 16);
  bad(GROUPS, { groups: 9, advance: 1 }, 16);
  bad(GROUPS, { groups: 2, advance: 2 }, 64);
  bad(GROUPS, { groups: 4, advance: 4 }, 16);
  bad(GROUPS, { groups: 4, advance: 1.5 }, 16);
  bad(GROUPS, {}, 16);
  bad(LEAGUE_KNOCKOUT, { advance: 1 }, 8);
  bad(LEAGUE_KNOCKOUT, { advance: 4 }, 64);
  bad(LEAGUE_KNOCKOUT, { advance: 8 }, 8);
  bad(SWISS, { advance: 4, rounds: 0 }, 8);
  bad(SWISS, { advance: 4, rounds: 8 }, 8);
  bad(SWISS, null, 8);
  const good = readSetup(GROUPS, { groups: '4', advance: '2', knockout: 'double', draw: [['x']] }, 16) as Setup;
  assert.deepEqual(good, { groups: 4, advance: 2, rounds: 0, knockout: 'double' });
  assert.equal(goingThrough(good), 8);
  assert.equal(teamsNeeded(good), 9);
});
