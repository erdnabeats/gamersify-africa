import assert from 'node:assert/strict';
import test from 'node:test';
import { bracketOpen, bracketScorer, canPick, pointsForMatch, rankBrackets, resolve, tidy, toPick, winnerOf, type BracketMatch, type Picks } from '../../backend/features/bracket-pick-rules';
import { compareGuess, playerOfTheDay, puzzleNumber, startOf, type PuzzlePlayer } from '../../backend/features/puzzle-rules';

const match = (matchKey: string, extra: Partial<BracketMatch>): BracketMatch => {
  const [kind, round, slot] = matchKey.split('-');
  return {
    id: matchKey, matchKey, matchNumber: matchKey, bracket: { W: 'winners', L: 'losers', GF: 'grand' }[kind]!, round: Number(round), roundName: `Round ${round}`, slot: Number(slot ?? 0), bestOf: 3, status: 'scheduled',
    teamAId: null, teamBId: null, winnerId: null, scheduledAt: null, winnerTargetKey: null, winnerTargetSlot: null, loserTargetKey: null, loserTargetSlot: null, ...extra,
  };
};
const to = (winnerTargetKey: string, winnerTargetSlot: number, loserTargetKey: string | null = null, loserTargetSlot: number | null = null) => ({ winnerTargetKey, winnerTargetSlot, loserTargetKey, loserTargetSlot });

const single = [
  match('W-1-0', { teamAId: 'a', teamBId: 'b', ...to('W-2-0', 0) }),
  match('W-1-1', { teamAId: 'c', teamBId: 'd', ...to('W-2-0', 1) }),
  match('W-2-0', {}),
];
// Three teams in a four-team double bracket: "a" has a bye.
const double = [
  match('W-1-0', { teamAId: 'a', status: 'bye', winnerId: 'a', ...to('W-2-0', 0, 'L-1-0', 0) }),
  match('W-1-1', { teamAId: 'b', teamBId: 'c', ...to('W-2-0', 1, 'L-1-0', 1) }),
  match('W-2-0', { teamAId: 'a', ...to('GF-1', 0, 'L-2-0', 1) }),
  match('L-1-0', { ...to('L-2-0', 0) }),
  match('L-2-0', { ...to('GF-1', 1) }),
  match('GF-1', { bracket: 'grand', round: 1 }),
  match('GF-2', { bracket: 'grand', round: 2, status: 'locked' }),
];
const keys = (matches: BracketMatch[]) => toPick(matches).map(m => m.matchKey);

test('a bracket asks for every match that will be played, and leaves out byes', () => {
  assert.deepEqual(keys(single), ['W-1-0', 'W-1-1', 'W-2-0']);
  assert.deepEqual(keys(double), ['W-1-1', 'W-2-0', 'L-2-0', 'GF-1']);
  assert.equal(canPick(single), true);
  assert.equal(canPick(single.map(m => ({ ...m, winnerTargetKey: null }))), false);
});

test('winners and losers move on to the right matches', () => {
  const known = resolve(double, { 'W-1-1': 'b', 'W-2-0': 'a', 'L-2-0': 'b' });
  assert.deepEqual(known.get('L-1-0'), { sides: [null, 'c'], winner: 'c', loser: null });
  assert.deepEqual(known.get('L-2-0')!.sides, ['c', 'b']);
  assert.deepEqual(known.get('GF-1')!.sides, ['a', 'b']);
});

test('changing an early winner clears the later picks that relied on it', () => {
  const picks: Picks = { 'W-1-0': 'a', 'W-1-1': 'c', 'W-2-0': 'a' };
  assert.deepEqual(tidy(single, { ...picks, 'W-1-0': 'b' }), { 'W-1-0': 'b', 'W-1-1': 'c' });
  assert.deepEqual(tidy(single, { ...picks, 'W-1-1': 'd' }), { ...picks, 'W-1-1': 'd' });
  assert.deepEqual(tidy(single, { 'W-2-0': 'a', nowhere: 'a' }), {});
});

test('a bracket closes when its first match starts', () => {
  const now = Date.parse('2027-01-01T10:00:00Z');
  const at = (scheduledAt: string) => [{ ...single[0], scheduledAt }, ...single.slice(1)];
  assert.equal(bracketOpen('ongoing', single, now), true);
  assert.equal(bracketOpen('ongoing', at('2027-01-01T10:01:00Z'), now), true);
  assert.equal(bracketOpen('ongoing', at('2027-01-01T10:00:00Z'), now), false);
  assert.equal(bracketOpen('completed', single, now), false);
  assert.equal(bracketOpen('ongoing', [{ ...single[0], status: 'live' }, ...single.slice(1)], now), false);
  assert.equal(bracketOpen('ongoing', double, now), true);
});

test('later rounds are worth more, and equal brackets share a rank', () => {
  const won = (m: BracketMatch, winnerId: string, teamAId = m.teamAId, teamBId = m.teamBId) => ({ ...m, winnerId, status: 'completed', teamAId, teamBId });
  const done = [won(single[0], 'a'), won(single[1], 'd'), won(single[2], 'a', 'a', 'd')];
  const score = bracketScorer(done);
  assert.deepEqual(score({ 'W-1-0': 'a', 'W-1-1': 'c', 'W-2-0': 'a' }), { points: 3, right: 2, decided: 3, champion: 'a' });
  assert.deepEqual(double.filter(m => m.matchKey !== 'GF-2').map(m => pointsForMatch(m, double)), [1, 1, 2, 1, 1, 4]);
  const row = (name: string, points: number) => ({ fanId: name, name, points, right: points, decided: 3, champion: 'a' });
  assert.deepEqual(rankBrackets([row('Chi', 1), row('Ada', 3), row('Bem', 3)]).map(r => [r.rank, r.name]), [[1, 'Ada'], [1, 'Bem'], [3, 'Chi']]);
});

test('the team from the losers bracket has to win the grand final twice', () => {
  const final = (first: string | null, second: string | null) => {
    const matches = double.map(m => (m.matchKey === 'GF-1' ? { ...m, teamAId: 'a', teamBId: 'b', winnerId: first, status: first ? 'completed' : 'scheduled' } : m.matchKey === 'GF-2' ? { ...m, teamAId: 'a', teamBId: 'b', winnerId: second, status: second ? 'completed' : 'scheduled' } : m));
    return winnerOf(matches[5], matches);
  };
  assert.deepEqual([final(null, null), final('a', null), final('b', null), final('b', 'a'), final('b', 'b')], [null, 'a', null, 'a', 'b']);
});

test('the daily puzzle goes through every player once before repeating', () => {
  assert.equal(puzzleNumber(Date.parse('2026-12-29T23:59:59Z')), 1);
  assert.equal(puzzleNumber(Date.parse('2026-12-30T00:00:00Z')), 2);
  assert.equal(startOf(2).toISOString(), '2026-12-30T00:00:00.000Z');
  const pool = Array.from({ length: 9 }, (_, i) => ({ id: `player-${i}` }));
  const lap = (from: number) => pool.map((_, i) => playerOfTheDay(pool, from + i)!.id);
  assert.equal(new Set(lap(1)).size, 9);
  assert.equal(new Set(lap(10)).size, 9);
  assert.notDeepEqual(lap(1), lap(10));
  assert.deepEqual(playerOfTheDay([...pool].reverse(), 4), playerOfTheDay(pool, 4));
  assert.equal(playerOfTheDay([], 1), undefined);
});

test('a guess says what it shares with the answer', () => {
  const answer: PuzzlePlayer = { id: '1', name: 'Ace', team: 'Alpha', region: 'Nigeria', country: 'Nigeria', role: 'Player', weapons: ['Sniper', 'AR'], tier: 'Tier 1' };
  const clues = (extra: Partial<PuzzlePlayer>) => Object.values(compareGuess({ ...answer, id: '2', ...extra }, answer).clues).map(c => c.clue);
  assert.deepEqual(clues({ team: 'Bravo', country: 'Ghana', weapons: ['AR'] }), ['no', 'yes', 'no', 'yes', 'yes', 'partly']);
  assert.deepEqual(clues({ weapons: ['SMG'] }).at(-1), 'no');
  assert.deepEqual(clues({ weapons: ['AR', 'Sniper'] }).at(-1), 'yes');
  assert.equal(compareGuess(answer, answer).right, true);
});
