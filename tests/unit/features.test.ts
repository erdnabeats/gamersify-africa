import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCalendar } from '../../backend/features/ics';
import { newsContent, rankingsContent, sameStandings, standings, updateEmail, withMoves } from '../../backend/features/email-content';
import { parseSender } from '../../backend/lib/email';
import { buildStats, headToHead, tableRow, teamRecord, toPublicMatches } from '../../backend/features/match-stats';
import { fantasyPoints, playerTotals, rankSquads, squadProblem } from '../../backend/features/player-rules';
import { isOpen, leaderboard, pointsFor, possibleScores } from '../../backend/features/prediction-rules';
import { buildVeto, DEFAULT_POOLS, playVeto, readPools } from '../../backend/features/pick-ban-rules';
import { buildBracket, mapsForRound, readMaps, readResult, roundName } from '../../backend/features/solo-rules';

const teams = [{ id: 'a', name: 'Alpha' }, { id: 'b', name: 'Bravo' }];
const tournaments = [{ id: 't', name: 'Lagos Cup', date: '2027-01-01T18:00:00Z', status: 'ongoing', format: 'Single', maxTeams: 4 }];
const row = (n: number, winnerId: string | null, extra = {}) => ({
  id: `m${n}`, tournamentId: 't', roundName: 'Round 1', matchNumber: `M${n}`, bestOf: 3, teamAId: 'a', teamBId: 'b',
  scoreA: 2, scoreB: 0, winnerId, status: winnerId ? 'completed' : 'scheduled',
  completedAt: winnerId ? `2027-01-0${n}T20:00:00Z` : null, lobbyPassword: 'secret', ...extra,
});

test('public matches never carry lobby details and skip byes', () => {
  const matches = toPublicMatches([row(1, null), row(2, null, { status: 'bye' })], teams, tournaments);
  assert.equal(matches.length, 1);
  assert.ok(!JSON.stringify(matches).includes('secret'));
  assert.equal(matches[0].timeConfirmed, false);
  assert.equal(matches[0].date, '2027-01-01T18:00:00.000Z');
});

test('streaks, form and head to head follow the order matches finished', () => {
  const matches = toPublicMatches([row(4, 'b'), row(1, 'a'), row(3, 'a'), row(2, 'a')], teams, tournaments);
  const record = teamRecord(teams[0], matches);
  assert.deepEqual([record.wins, record.losses, record.bestStreak, record.currentStreak], [3, 1, 3, 0]);
  assert.deepEqual(record.form, ['W', 'W', 'W', 'L']);
  const past = headToHead(matches, 'b', 'a');
  assert.deepEqual([past.winsA, past.winsB, past.meetings[0].id], [1, 3, 'm4']);
});

test('win rate needs enough matches and titles come from champions', () => {
  const matches = toPublicMatches([row(1, 'a')], teams, tournaments);
  const stats = buildStats(teams, matches, [{ teamId: 'b', placement: 'Champion' }, { teamId: 'a', placement: 'Final' }]);
  assert.deepEqual(stats.leaders.winRate, []);
  assert.deepEqual(stats.leaders.titles.map(t => [t.name, t.value]), [['Bravo', 1]]);
});

test('calendar lists timed matches, escapes text and folds long lines', () => {
  const named = [{ id: 'a', name: 'Alpha, Ünited; ' + 'x'.repeat(80) }, teams[1]];
  const text = buildCalendar(toPublicMatches([row(1, null, { scheduledAt: '2027-01-02T18:00:00Z' }), row(2, null)], named, tournaments), tournaments);
  assert.equal(text.match(/BEGIN:VEVENT/g)!.length, 2);
  assert.ok(text.includes('DTSTART:20270102T180000Z'));
  assert.ok(text.includes('SUMMARY:Alpha\\, Ünited\\;'));
  assert.ok(text.split('\r\n').every(line => Buffer.byteLength(line) <= 75));
});

test('every veto format ends with the right number of different maps', () => {
  for (const [bestOf, count] of [[1, 1], [3, 3], [5, 5]] as const) {
    const steps = buildVeto(bestOf, DEFAULT_POOLS);
    const taken: string[] = [];
    let state = playVeto(steps, DEFAULT_POOLS, taken);
    while (state.next) {
      taken.push(state.available[0]);
      state = playVeto(steps, DEFAULT_POOLS, taken);
    }
    assert.equal(state.games.length, count);
    assert.equal(new Set(state.games.map(g => g.mode + g.map)).size, count);
    assert.ok(state.games.every(g => g.map && g.side));
  }
});

test('teams ban the same number of maps', () => {
  const bans = buildVeto(5, DEFAULT_POOLS).filter(s => s.action === 'ban');
  assert.equal(bans.filter(s => s.team === 0).length, bans.filter(s => s.team === 1).length);
});

test('a map pool drops repeats and must have enough maps for a best of 5', () => {
  assert.deepEqual(readPools({ ...DEFAULT_POOLS, Control: [' Raid ', 'raid', ''] }), { ...DEFAULT_POOLS, Control: ['Raid'] });
  assert.equal(readPools({ ...DEFAULT_POOLS, Hardpoint: ['Summit'] }), 'Hardpoint needs at least 2 different maps.');
  assert.equal(typeof readPools(null), 'string');
});

test('possible scores cover every way a series can end', () => {
  const text = (bestOf: number) => possibleScores(bestOf).map(s => `${s.scoreA}-${s.scoreB}`).join(' ');
  assert.equal(text(1), '1-0 0-1');
  assert.equal(text(3), '2-0 2-1 1-2 0-2');
  assert.equal(text(5), '3-0 3-1 3-2 2-3 1-3 0-3');
});

test('predictions close when a match starts or lacks a team', () => {
  const open = { status: 'scheduled', teamAId: 'a', teamBId: 'b', scheduledAt: '2027-01-01T10:00:00Z' };
  assert.equal(isOpen(open, Date.parse('2027-01-01T09:59:00Z')), true);
  assert.equal(isOpen(open, Date.parse('2027-01-01T10:00:00Z')), false);
  assert.equal(isOpen({ ...open, scheduledAt: null, status: 'live' }), false);
  assert.equal(isOpen({ ...open, scheduledAt: null, teamBId: null }), false);
});

test('leaderboard scores exact, winner and wrong picks, and skips forfeits', () => {
  const result = { status: 'completed', teamAId: 'a', winnerId: 'a', scoreA: 2, scoreB: 1 };
  const pick = (name: string, scoreA: number, scoreB: number, match = result) => ({ fanId: name, name, scoreA, scoreB, match });
  assert.equal(pointsFor({ scoreA: 2, scoreB: 1 }, { ...result, status: 'forfeit' }), null);
  const rows = leaderboard([pick('Ada', 2, 1), pick('Bem', 2, 0), pick('Chi', 0, 2), pick('Dayo', 2, 0), pick('Ada', 2, 1, { ...result, status: 'live' })]);
  assert.deepEqual(rows.map(r => [r.rank, r.name, r.points, r.played]), [[1, 'Ada', 3, 1], [2, 'Bem', 1, 1], [2, 'Dayo', 1, 1], [4, 'Chi', 0, 1]]);
});

test('player totals add up matches and modes', () => {
  const stat = (matchId: string, kills: number, deaths: number) => ({ playerId: 'p', name: 'Ace', teamId: 'a', teamName: 'Alpha', matchId, maps: 1, kills, deaths, assists: 1 });
  const [ace] = playerTotals([stat('m1', 20, 10), stat('m1', 5, 0), stat('m2', 5, 10)]);
  assert.deepEqual([ace.matches, ace.maps, ace.kills, ace.kd, ace.killsPerMap], [2, 3, 30, 1.5, 10]);
  assert.equal(playerTotals([stat('m1', 4, 0)])[0].kd, 4);
});

test('fantasy squads follow the rules and share a rank on equal points', () => {
  const teamOf = new Map([...'123456'].map(n => [n, Number(n) < 5 ? 'a' : 'b']));
  assert.match(squadProblem(['1', '2', '3', '4', '5'], teamOf), /at most 3/);
  assert.match(squadProblem(['1', '1', '2', '5', '6'], teamOf), /different/);
  assert.match(squadProblem(['1', '2', '3', '5', 'x'], teamOf), /not in this tournament/);
  assert.equal(squadProblem(['1', '2', '3', '5', '6'], teamOf), '');
  assert.equal(fantasyPoints({ maps: 1, kills: 10, assists: 3, deaths: 8 }), 15);
  const points = new Map([['1', 5], ['2', 5], ['3', -2]]);
  const ranked = rankSquads([{ fanId: 'x', name: 'X', playerIds: ['3'] }, { fanId: 'y', name: 'Y', playerIds: ['1'] }, { fanId: 'z', name: 'Z', playerIds: ['2'] }], points);
  assert.deepEqual(ranked.map(r => [r.fanId, r.rank, r.points]), [['y', 1, 5], ['z', 1, 5], ['x', 3, -2]]);
});

test('rankings emails show who moved, and only count teams with points', () => {
  const team = (id: string, points: number) => ({ id, name: id, points });
  const before = standings([team('a', 5), team('b', 3), team('zero', 0)]);
  const now = standings([team('a', 5), team('b', 8), team('c', 1), team('zero', 0)]);
  assert.ok(sameStandings(before, standings([team('b', 3), team('a', 5), team('new-zero', 0)])));
  assert.ok(!sameStandings(before, now));
  const { rows, subject } = rankingsContent(withMoves(now, before));
  assert.deepEqual(rows, [['1. b', '8 points', 'Up 1'], ['2. a', '5 points', 'Down 1'], ['3. c', '1 point', 'New']]);
  assert.match(subject, /b leads Africa/);
});

test('emails escape what people typed and carry the link to stop them', () => {
  const story = newsContent({ title: '<b>Ace</b> moves', summary: 'A & B', playerName: 'Ace', fromTeam: null, toTeam: 'Alpha' });
  const email = updateEmail(story, 'news', 'key1');
  assert.ok(!email.html.includes('<b>Ace'));
  assert.match(email.html, /&#60;b&#62;Ace/);
  assert.match(email.text, /Ace: Free agent to Alpha/);
  assert.match(email.text, /\/email-updates\?key=key1/);
});

test('the sender can have a name or be an address alone', () => {
  assert.deepEqual(parseSender('Gamersify <hi@example.test>'), { name: 'Gamersify', email: 'hi@example.test' });
  assert.deepEqual(parseSender('hi@example.test'), { name: 'Gamersify Africa', email: 'hi@example.test' });
});

test('a solo bracket takes any number of players and spreads the byes', () => {
  for (let count = 2; count <= 70; count++) {
    const players = Array.from({ length: count }, (_, i) => `p${i}`);
    const matches = buildBracket(players);
    const rounds = Math.max(...matches.map(m => m.round));
    const byes = matches.filter(m => m.status === 'bye');
    // Everyone but the champion loses once.
    assert.equal(matches.length - byes.length, count - 1);
    assert.equal(byes.length, 2 ** rounds - count);
    const first = matches.filter(m => m.round === 1).flatMap(m => [m.playerAId, m.playerBId]).filter(Boolean);
    assert.deepEqual([...first].sort(), [...players].sort());
    for (const bye of byes) {
      const next = matches.find(m => m.round === 2 && m.slot === Math.floor(bye.slot / 2))!;
      assert.equal(bye.slot % 2 ? next.playerBId : next.playerAId, bye.winnerId);
    }
  }
  assert.deepEqual([1, 2, 3, 4, 5].map(round => roundName(round, 5)), ['Round of 32', 'Round of 16', 'Quarter-final', 'Semi-final', 'Final']);
});

test('solo map lists must be odd, and later rounds can have their own', () => {
  const list = (...names: string[]) => names.map(map => ({ map, mode: '' }));
  assert.match(readMaps({ every: list('Rust', 'Crash') }) as string, /odd number/);
  assert.match(readMaps({ every: list('Rust', ' ', 'Crash') }) as string, /Name every map/);
  assert.match(readMaps({ every: [] }) as string, /at least one/);
  const maps = readMaps({ every: list('Rust'), final: list('Rust', 'Crash', 'Raid') });
  assert.ok(typeof maps !== 'string');
  assert.deepEqual([1, 2, 3].map(round => mapsForRound(maps, round, 3).length), [1, 1, 3]);
});

test('a solo result ends when a player has most of the maps', () => {
  const maps = ['Rust', 'Crash', 'Raid'].map(map => ({ map, mode: '' }));
  const result = readResult(maps, [[20, 10], [5, 20], [20, 19]]);
  assert.ok(typeof result !== 'string');
  assert.deepEqual([result.scoreA, result.scoreB, result.results[1].map], [2, 1, 'Crash']);
  assert.match(readResult(maps, [[20, 10], [20, 5], [20, 1]]) as string, /already won after map 2/);
  assert.match(readResult(maps, [[20, 10]]) as string, /needs 2 maps/);
  assert.match(readResult(maps, [[20, 20]]) as string, /level/);
  assert.match(readResult(maps, [[20, null]]) as string, /both scores for map 1/);
});

test('a rankings row counts matches and maps from the team’s own side', () => {
  const matches = toPublicMatches([row(1, 'a'), row(2, 'b', { teamAId: 'b', teamBId: 'a', scoreA: 2, scoreB: 1 }), row(3, null)], teams, tournaments);
  const { form, ...counts } = tableRow('a', matches);
  assert.deepEqual(counts, { played: 2, wins: 1, losses: 1, winRate: 50, mapsWon: 3, mapsLost: 2 });
  assert.deepEqual(form, ['W', 'L']);
  assert.equal(tableRow('nobody', matches).played, 0);
});
