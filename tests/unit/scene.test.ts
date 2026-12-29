import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rate, ratePlayers, rateTeams, ratingTable, seriesScore, winChance } from '../../backend/features/ratings';
import { performances } from '../../backend/features/player-rules';
import { buildScene, mapPool, topOf } from '../../backend/features/scene';
import { matchForecast, monthlyReport, playerDuel, playerProfile, rivalries, sceneRecords, teamProfile, tournamentStats } from '../../backend/features/scene-stats';

const NOW = Date.parse('2025-03-20T12:00:00Z');
const teams = ['a', 'b', 'c'].map(id => ({ id, name: id.toUpperCase(), region: id === 'c' ? 'Ghana' : 'Nigeria' }));
const players = ['a', 'b', 'c'].flatMap(team => [1, 2].map(n => ({ id: `${team}${n}`, inGameName: `${team}${n}`, teamId: team, country: 'Kenya' })));
const tournaments = [{ id: 't', name: 'Cup', date: '2025-01-01T00:00:00Z' }, { id: 'u', name: 'Unranked', ranked: false }];
const match = (id: string, day: string, a: string, b: string, scoreA: number, scoreB: number, extra = {}) => ({
  id, tournamentId: 't', tournamentName: 'Cup', status: 'completed', teamAId: a, teamBId: b, teamAName: a.toUpperCase(), teamBName: b.toUpperCase(), scoreA, scoreB,
  winnerId: scoreA > scoreB ? a : b, completedAt: `${day}T18:00:00.000Z`, date: `${day}T18:00:00.000Z`, mapResults: [], ...extra,
}) as any;
const map = (matchId: string, number: number, scoreA: number, scoreB: number, name = 'Raid', mode = 'Control') => ({ matchId, number, mode, map: name, scoreA, scoreB });
const line = (matchId: string, playerId: string, kills: number, deaths: number, extra = {}) => ({ matchId, playerId, teamId: playerId[0], mode: 'Control', maps: 1, mapNumber: 1, kills, deaths, assists: 2, score: null, damage: null, objective: null, mvp: false, ...extra });
const scene = (matches: any[], maps: any[] = [], lines: any[] = [], champions: any[] = []) => buildScene({ matches, teams, tournaments, players, maps, lines, champions });

test('one Glicko-2 step moves both sides the same way round, and doubt shrinks', () => {
  const start = { rating: 1500, rd: 350, vol: 0.06 };
  const [won, lost] = [rate(start, start, 1), rate(start, start, 0)];
  // The value given by the reference method for one win between two new sides.
  assert.equal(Math.round(won.rating), 1662);
  assert.equal(Math.round(won.rating + lost.rating), 3000);
  assert.ok(won.rd < 300);
  assert.equal(winChance(start, start), 0.5);
  assert.ok(rate(start, { rating: 1900, rd: 50 }, 1).rating > rate(start, { rating: 1200, rd: 50 }, 1).rating);
});

test('a clear win is worth more than a close one, and a winner never gets less than 0.55', () => {
  const [clear, close] = scene([match('1', '2025-01-01', 'a', 'b', 2, 0), match('2', '2025-01-02', 'a', 'b', 3, 2)], [map('1', 1, 3, 0), map('1', 2, 3, 0), ...[[3, 2], [0, 3], [3, 2], [0, 3], [3, 2]].map(([x, y], i) => map('2', i + 1, x, y))]).matches.map(m => seriesScore(m)!);
  assert.equal(clear, 1);
  assert.equal(close, 0.55);
});

test('forfeits and unranked tournaments do not change ratings', () => {
  const s = scene([match('1', '2025-01-01', 'a', 'b', 1, 0, { status: 'forfeit' }), match('2', '2025-01-02', 'a', 'b', 2, 0, { tournamentId: 'u' })]);
  assert.equal(s.matches.length, 1);
  assert.equal(rateTeams(s, { until: NOW }).ratings.size, 0);
});

test('the rating table shows places gained in a week, and drops teams that stopped playing', () => {
  const s = scene([match('0', '2024-01-01', 'c', 'a', 2, 0), match('1', '2025-03-01', 'a', 'b', 2, 0), match('2', '2025-03-18', 'b', 'a', 2, 0), match('3', '2025-03-19', 'b', 'a', 2, 0)]);
  const rows = ratingTable(s, 'teams', '', NOW);
  assert.deepEqual(rows.map(r => [r.id, r.rank, r.change]), [['b', 1, 1], ['a', 2, -1]]);
});

test('a player who gets more kills than a team-mate is rated higher after the same win', () => {
  const s = scene([match('1', '2025-03-01', 'a', 'b', 1, 0)], [map('1', 1, 3, 1)], [line('1', 'a1', 30, 10), line('1', 'a2', 10, 30), line('1', 'b1', 10, 10)]);
  const ratings = ratePlayers(s, { until: NOW });
  assert.ok(ratings.get('a1')!.rating > ratings.get('a2')!.rating);
  assert.ok(ratings.get('a2')!.rating > ratings.get('b1')!.rating);
});

test('equal values share a place, and map shares are of their own mode', () => {
  assert.deepEqual(topOf([{ n: 3 }, { n: 5 }, { n: 5 }, { n: 0 }], x => x.n).map(x => x.rank), [1, 1, 3]);
  const [control] = mapPool(scene([match('1', '2025-01-01', 'a', 'b', 2, 1)], [map('1', 1, 3, 0), map('1', 2, 3, 0, 'Standoff'), map('1', 3, 0, 3)]).matches);
  assert.deepEqual([control.share, control.maps.map(m => [m.map, m.share])], [100, [['Raid', 67], ['Standoff', 33]]]);
});

test('records leave out totals, thin K/D and forfeits', () => {
  const s = scene(
    [match('1', '2025-01-01', 'a', 'b', 2, 0), match('2', '2025-01-02', 'a', 'b', 2, 1), match('3', '2025-01-03', 'b', 'a', 1, 0, { status: 'forfeit' }), match('4', '2025-01-04', 'a', 'c', 2, 1)],
    [map('1', 1, 3, 0)],
    [line('1', 'a1', 20, 10), line('1', 'a2', 9, 1), line('2', 'b1', 90, 40, { maps: 3, mapNumber: 0 })],
    [{ tournamentId: 't', teamId: 'a', createdAt: '2025-01-05' }],
  );
  const of = (key: string) => sceneRecords(s).find(r => r.key === key)!.rows;
  assert.deepEqual(of('mapKills').map(r => [r.name, r.value]), [['a1', 20], ['a2', 9]]);
  assert.deepEqual(of('mapKd').map(r => r.name), ['a1']);
  assert.equal(of('careerKills')[0].name, 'b1');
  assert.deepEqual([of('teamStreak')[0].name, of('teamStreak')[0].value], ['A', 3]);
  assert.deepEqual(of('playerTitles').map(r => r.name).sort(), ['a1', 'a2']);
  assert.ok(!sceneRecords(s, 'Control').some(r => r.key === 'teamTitles'));
});

test('a surprise win by a settled underdog is an upset', () => {
  const s = scene([...[1, 2, 3, 4].map(n => match(`w${n}`, `2025-01-0${n}`, 'a', 'b', 3, 0)), match('x', '2025-01-09', 'b', 'a', 3, 2)]);
  const [upset] = sceneRecords(s).find(r => r.key === 'upsets')!.rows;
  assert.equal(upset.id, 'x');
  assert.ok(upset.value < 40);
});

test('the monthly report counts one month and compares it with the one before', () => {
  const s = scene([match('1', '2025-01-30', 'a', 'b', 2, 0), match('2', '2025-03-02', 'a', 'c', 2, 1)], [], [line('2', 'a1', 5, 5), line('2', 'c1', 5, 5)]);
  const now = monthlyReport(s, '', NOW);
  assert.deepEqual(now.months.map(m => [m.month, m.matches]), [['2025-01', 1], ['2025-02', 0], ['2025-03', 1]]);
  assert.deepEqual([now.month, now.unfinished, now.now!.maps, now.before!.matches], ['2025-03', true, 3, 0]);
  assert.deepEqual(now.regions.map(r => [r.region, r.matches, r.players]), [['Ghana', 1, 1], ['Nigeria', 1, 1]]);
  assert.equal(monthlyReport(s, '2025-01', NOW).topTeams.length, 2);
  assert.equal(monthlyReport(scene([]), '', NOW).now, null);
});

test('rivalries find close pairs, revenge and player duels from either side', () => {
  const s = scene(
    [match('1', '2025-01-01', 'a', 'b', 2, 0), match('2', '2025-03-18', 'b', 'a', 2, 1), match('3', '2025-01-03', 'c', 'a', 2, 0), match('4', '2025-01-04', 'a', 'c', 0, 2)],
    [], [line('1', 'a1', 20, 10), line('1', 'b1', 15, 10), line('2', 'b1', 30, 10), line('2', 'a1', 12, 10)],
  );
  const all = rivalries(s, 'all', NOW);
  assert.deepEqual(all.closest.map(r => [r.key, r.winsA, r.winsB, r.mapsA, r.mapsB]), [['a~b', 1, 1, 3, 2]]);
  assert.deepEqual(all.oneSided.map(r => r.key), ['a~c']);
  assert.deepEqual(all.revenges.map(r => [r.winner, r.score]), [['B', '2–1']]);
  assert.deepEqual(all.duels.map(d => [d.nameA, d.killsA, d.killsB, d.aheadA, d.aheadB]), [['a1', 32, 45, 1, 1]]);
  assert.deepEqual(rivalries(s, 'week', NOW).oneSided, []);
});

test('profiles read scores from their own side', () => {
  const s = scene([match('1', '2025-03-01', 'b', 'a', 1, 2), match('2', '2025-03-02', 'a', 'b', 0, 2)], [map('1', 1, 0, 3), map('1', 2, 3, 0), map('1', 3, 1, 3)], [line('1', 'a1', 20, 10, { mvp: true }), line('1', 'a2', 5, 5), line('2', 'a1', 4, 8)]);
  const player = playerProfile(s, 'a1');
  assert.deepEqual([player.totals.matches, player.won, player.totals.kills, player.totals.mvps, player.best.kills?.map], [2, 1, 24, 1, 'Raid']);
  assert.deepEqual(player.recent.map(r => [r.score, r.won, r.opponent]), [['0–2', false, 'B'], ['2–1', true, 'B']]);
  assert.deepEqual(player.teammates, [{ id: 'a2', name: 'a2', matches: 1, won: 1 }]);
  const team = teamProfile(s, 'a');
  assert.deepEqual([team.played, team.won, team.streak, team.bestStreak, team.mapsWon, team.mapsPlayed], [2, 1, 0, 1, 2, 5]);
  assert.deepEqual(team.maps, [{ mode: 'Control', map: 'Raid', played: 3, won: 2 }]);
  assert.equal(tournamentStats(s, 't').boards.find(b => b.label === 'Kills')!.rows[0].name, 'a1');
  assert.equal(tournamentStats(s, 'nothing').matches, 0);
});

test('performance is measured against everyone on the same map, and needs four of them', () => {
  const played = [[30, 10], [20, 20], [20, 20], [10, 30]].map(([kills, deaths]) => ({ maps: 1, kills, deaths, assists: 5 }));
  const values = performances(played);
  assert.deepEqual([values[1], values[2]], [1, 1]);
  assert.ok(values[0]! > 1 && values[3]! < 1);
  assert.ok(Math.abs(values.reduce<number>((sum, v) => sum + v!, 0) / 4 - 1) < 0.01);
  // Damage that one player is missing is left out for everyone.
  assert.deepEqual(performances(played.map((l, i) => ({ ...l, damage: i ? 1000 : null }))), values);
  assert.deepEqual(performances(played.slice(0, 3)), [null, null, null]);
});

// Two cups between A and B. a1 leads every map of the second, where b2 is new.
const cups = () => {
  const matches = [match('1', '2025-01-01', 'a', 'b', 2, 0, { tournamentId: 'u', tournamentName: 'Unranked' }), match('2', '2025-03-01', 'a', 'b', 2, 0), match('3', '2025-03-02', 'b', 'a', 1, 2, { roundName: 'Final' })];
  const maps = matches.flatMap(m => [1, 2].map(n => map(m.id, n, m.teamAId === 'a' ? 3 : 1, m.teamAId === 'a' ? 1 : 3)));
  const lines = maps.flatMap(m => [line(m.matchId, 'a1', 30, 10, { mapNumber: m.number, mvp: true }), line(m.matchId, 'a2', 20, 20, { mapNumber: m.number }), line(m.matchId, 'b1', 15, 20, { mapNumber: m.number }), line(m.matchId, m.matchId === '1' ? 'b3' : 'b2', 18, 20, { mapNumber: m.number })]).filter(l => l.playerId !== 'b3');
  return scene(matches, maps, [...lines, line('1', 'c1', 1, 1, { teamId: 'b' }), line('1', 'c1', 1, 1, { teamId: 'b', mapNumber: 2 })], [{ tournamentId: 't', teamId: 'a', createdAt: '2025-03-03' }]);
};

test('a tournament has a best player, a best newcomer and a team of the tournament', () => {
  const stats = tournamentStats(cups(), 't');
  assert.deepEqual(stats.awards.map(a => [a.label, a.name]), [['Best player', 'a1'], ['Best newcomer', 'b2'], ['Best single map', 'a1']]);
  assert.equal(stats.awards[0].note, '120 kills in 4 maps');
  assert.deepEqual(stats.lineup.map(l => [l.slot, l.name]), [['Control', 'a1'], ['Any mode', 'a2'], ['Any mode', 'b2']]);
  assert.deepEqual(stats.teams.map(t => [t.name, t.won, t.lost, t.mapsWon, t.mapsLost]), [['A', 2, 0, 4, 0], ['B', 0, 2, 0, 4]]);
  // With one player there is nobody to compare with, so no awards.
  assert.deepEqual(tournamentStats(scene([match('1', '2025-01-01', 'a', 'b', 1, 0)], [], [line('1', 'a1', 20, 5)]), 't').awards, []);
});

test('a player collects honours, and a share of the team’s kills', () => {
  const [winner, loser] = ['a1', 'b1'].map(id => playerProfile(cups(), id));
  assert.deepEqual(winner.honours.map(h => h.label), ['Champion', 'Best player', 'Best single map', 'Team of the tournament']);
  assert.deepEqual(loser.honours.map(h => h.label), ['Finalist']);
  assert.deepEqual(winner.share, { percent: 60, equal: 50, maps: 6 });
});

test('two players are compared over the matches where they were opponents', () => {
  const duel = playerDuel(cups(), 'a1', 'b1');
  assert.deepEqual(duel.meetings.map(m => [m.id, m.wonA, m.a.kills, m.b.kills]), [['3', true, 60, 30], ['2', true, 60, 30], ['1', true, 60, 30]]);
  assert.equal(duel.together, 0);
  const mates = playerDuel(cups(), 'a1', 'a2');
  assert.deepEqual([mates.meetings.length, mates.together], [0, 3]);
});

test('a forecast keeps what was known before a match, and says nothing about two new teams', () => {
  const s = cups();
  const before = matchForecast(s, { id: '2', teamAId: 'a', teamBId: 'b', status: 'completed' })!;
  const next = matchForecast(s, { id: 'next', teamAId: 'b', teamBId: 'a', status: 'scheduled' })!;
  assert.deepEqual([before.chanceA, before.played], [50, true]);
  assert.ok(next.chanceA < 50 && !next.played);
  assert.equal(matchForecast(scene([]), { id: 'x', teamAId: 'a', teamBId: 'b', status: 'scheduled' }), null);
});

test('a region has its own report, with only its own players', () => {
  const s = scene([match('1', '2025-03-02', 'a', 'c', 2, 1), match('2', '2025-03-03', 'a', 'b', 2, 1)], [], [line('1', 'a1', 5, 5), line('1', 'c1', 5, 5)]);
  const ghana = monthlyReport(s, '', NOW, 'Ghana');
  assert.deepEqual([ghana.now!.matches, ghana.now!.players, ghana.topTeams.map(t => t.name), ghana.areas], [1, 1, ['C'], ['Ghana', 'Nigeria']]);
});
