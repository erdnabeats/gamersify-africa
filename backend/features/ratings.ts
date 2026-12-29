// Strength ratings for teams and players, worked out again from every result each time.
// The method is Glicko-2 (glicko.net): beating a stronger side moves a rating more, and
// `rd` says how unsure the rating is. It shrinks with each match and grows with time off.
import type { Scene, SceneLine, SceneMatch } from './scene';

export const START = { rating: 1500, rd: 350, vol: 0.06 };
export const PROVISIONAL_RD = 150;
export const PROVISIONAL_MAPS = 8;
export const DAYS_UNTIL_INACTIVE = 120;
const SCALE = 173.7178;
const TAU = 0.5;
const DAY = 24 * 3600 * 1000;

type Strength = { rating: number; rd: number; vol: number };
export type Rated = Strength & { played: number; maps: number; lastAt: string; history: { at: string; rating: number; matchId: string }[] };

const g = (phi: number) => 1 / Math.sqrt(1 + (3 * phi * phi) / (Math.PI * Math.PI));

// The chance that `a` beats `b`, from 0 to 1.
export const winChance = (a: { rating: number; rd: number }, b: { rating: number; rd: number }) =>
  1 / (1 + Math.exp((-g(Math.hypot(a.rd, b.rd) / SCALE) * (a.rating - b.rating)) / SCALE));

// One result against one opponent. `score` is 1 for a clear win and 0 for a clear loss.
export function rate(me: Strength, opponent: { rating: number; rd: number }, score: number): Strength {
  const mu = (me.rating - START.rating) / SCALE;
  const phi = me.rd / SCALE;
  const weight = g(opponent.rd / SCALE);
  const expected = 1 / (1 + Math.exp(-weight * (mu - (opponent.rating - START.rating) / SCALE)));
  const variance = 1 / (weight * weight * expected * (1 - expected));
  const delta = variance * weight * (score - expected);

  const start = Math.log(me.vol * me.vol);
  const f = (x: number) => {
    const e = Math.exp(x);
    const d = phi * phi + variance + e;
    return (e * (delta * delta - d)) / (2 * d * d) - (x - start) / (TAU * TAU);
  };
  let a = start;
  let b = delta * delta > phi * phi + variance ? Math.log(delta * delta - phi * phi - variance) : start - TAU;
  while (delta * delta <= phi * phi + variance && f(b) < 0) b -= TAU;
  let [fa, fb] = [f(a), f(b)];
  for (let i = 0; i < 100 && Math.abs(b - a) > 1e-6; i++) {
    const c = a + ((a - b) * fa) / (fb - fa);
    const fc = f(c);
    if (fc * fb <= 0) [a, fa] = [b, fb];
    else fa /= 2;
    [b, fb] = [c, fc];
  }
  const vol = Math.exp(a / 2);
  const after = 1 / Math.sqrt(1 / (phi * phi + vol * vol) + 1 / variance);
  return { rating: START.rating + SCALE * (mu + after * after * weight * (score - expected)), rd: after * SCALE, vol };
}

// Time without a match makes a rating less certain, by one step for each month.
function rested<T extends Strength & { lastAt: string }>(s: T, at: number): T {
  const months = Math.max(0, at - Date.parse(s.lastAt)) / (30 * DAY);
  return { ...s, rd: Math.min(START.rd, Math.hypot(s.rd, SCALE * s.vol * Math.sqrt(months))) };
}

// How well team A did, from 0 to 1: 60% maps won, 40% how clear each map was.
// Whoever won the match always gets at least 0.55.
export function seriesScore(match: SceneMatch, mode = ''): number | null {
  const maps = match.maps.filter(m => m.winner && (!mode || m.mode === mode));
  if (!maps.length && mode) return null;
  const won = maps.length ? maps.filter(m => m.winner === 'A').length : match.scoreA;
  const total = maps.length || match.scoreA + match.scoreB;
  const aWon = mode ? won * 2 > total : match.winnerId === match.teamAId;
  const share = total ? won / total : Number(aWon);
  const margins = maps.filter(m => m.scoreA + m.scoreB > 0).map(m => 0.5 + (m.scoreA - m.scoreB) / (2 * Math.max(m.scoreA, m.scoreB)));
  const margin = margins.length ? margins.reduce((a, b) => a + b, 0) / margins.length : share;
  const score = 0.6 * share + 0.4 * margin;
  if (mode && won * 2 === total) return score;
  return aWon ? Math.max(0.55, score) : Math.min(0.45, score);
}

// Letters for the score, 200 points apart, so a number means something at a glance.
export const GRADES: [string, number][] = [['S', 1800], ['A', 1600], ['B', 1400], ['C', 1200], ['D', -Infinity]];
export const gradeOf = (score: number) => GRADES.find(([, from]) => score >= from)![0];

type Options = { until?: number; mode?: string };
type Before = { rating: number; rd: number };
export type Forecast = { winnerChance: number; gap: number; settled: boolean; a: Before; b: Before };

const fresh = (at: string): Rated => ({ ...START, played: 0, maps: 0, lastAt: at, history: [] });
const added = (before: Rated, after: Strength, match: SceneMatch, maps: number): Rated => ({
  ...after, played: before.played + 1, maps: before.maps + maps, lastAt: match.at,
  history: [...before.history, { at: match.at, rating: Math.round(after.rating), matchId: match.id }],
});

const countedMatches = (scene: Scene, until: number) => scene.matches.filter(m => m.ranked && Date.parse(m.at) <= until);

export function rateTeams(scene: Scene, { until = Date.now(), mode = '' }: Options = {}) {
  const ratings = new Map<string, Rated>();
  const forecasts = new Map<string, Forecast>();
  for (const match of countedMatches(scene, until)) {
    const score = seriesScore(match, mode);
    if (score === null) continue;
    const at = Date.parse(match.at);
    const [a, b] = [match.teamAId, match.teamBId].map(id => rested(ratings.get(id) ?? fresh(match.at), at));
    const [winner, loser] = match.winnerId === match.teamAId ? [a, b] : [b, a];
    forecasts.set(match.id, { winnerChance: winChance(winner, loser), gap: Math.round(loser.rating - winner.rating), settled: a.played >= 3 && b.played >= 3, a: { rating: Math.round(a.rating), rd: Math.round(a.rd) }, b: { rating: Math.round(b.rating), rd: Math.round(b.rd) } });
    const maps = match.maps.filter(m => !mode || m.mode === mode).length;
    ratings.set(match.teamAId, added(a, rate(a, b, score), match, maps));
    ratings.set(match.teamBId, added(b, rate(b, a, 1 - score), match, maps));
  }
  return { ratings: restAll(ratings, until), forecasts };
}

const restAll = (ratings: Map<string, Rated>, at: number) => new Map([...ratings].map(([id, r]) => [id, rested(r, at)]));

// Half of a player's score is the team's result and half is their own kills against
// deaths, set against the average rating of the players they faced.
export function ratePlayers(scene: Scene, { until = Date.now(), mode = '' }: Options = {}) {
  const ratings = new Map<string, Rated>();
  for (const match of countedMatches(scene, until)) {
    const result = seriesScore(match, mode);
    if (result === null) continue;
    const at = Date.parse(match.at);
    const sides = [match.teamAId, match.teamBId].map(teamId => {
      const lines = new Map<string, SceneLine[]>();
      for (const line of match.lines) if (line.teamId === teamId && (!mode || line.mode === mode)) lines.set(line.playerId, [...(lines.get(line.playerId) ?? []), line]);
      return [...lines].map(([id, own]) => ({ id, own, before: rested(ratings.get(id) ?? fresh(match.at), at) }));
    });
    if (!sides[0].length || !sides[1].length) continue;
    const average = (side: (typeof sides)[number]) => ({
      rating: side.reduce((sum, p) => sum + p.before.rating, 0) / side.length,
      rd: Math.sqrt(side.reduce((sum, p) => sum + p.before.rd ** 2, 0) / side.length),
    });
    const faced = [average(sides[1]), average(sides[0])];
    sides.forEach((side, i) => side.forEach(({ id, own, before }) => {
      const kills = own.reduce((sum, l) => sum + l.kills, 0);
      const deaths = own.reduce((sum, l) => sum + l.deaths, 0);
      const duel = kills + deaths ? kills / (kills + deaths) : 0.5;
      const score = 0.5 * (i ? 1 - result : result) + 0.5 * duel;
      ratings.set(id, added(before, rate(before, faced[i], score), match, own.reduce((sum, l) => sum + l.maps, 0)));
    }));
  }
  return restAll(ratings, until);
}

export type RatingRow = { id: string; rank: number; rating: number; rd: number; score: number; played: number; maps: number; lastAt: string; provisional: boolean; change: number | null };

// The order uses the low end of what the rating could be, so one lucky win cannot top the list.
export function ratingOrder(ratings: Map<string, Rated>, kind: 'teams' | 'players', now = Date.now()): RatingRow[] {
  const rows = [...ratings]
    .filter(([, r]) => now - Date.parse(r.lastAt) <= DAYS_UNTIL_INACTIVE * DAY)
    .map(([id, r]) => ({
      id, rank: 0, rating: Math.round(r.rating), rd: Math.round(r.rd), score: Math.round(r.rating - (kind === 'teams' ? 2 : 1) * r.rd),
      played: r.played, maps: r.maps, lastAt: r.lastAt, change: null,
      provisional: kind === 'teams' ? r.rd >= PROVISIONAL_RD : r.maps < PROVISIONAL_MAPS,
    }))
    .sort((a, b) => b.score - a.score || b.played - a.played || a.id.localeCompare(b.id));
  return rows.map(row => ({ ...row, rank: rows.findIndex(r => r.score === row.score) + 1 }));
}

// `change` is the places gained since a week ago. It stays null for a newcomer.
export function ratingTable(scene: Scene, kind: 'teams' | 'players', mode = '', now = Date.now()): RatingRow[] {
  const at = (until: number) => ratingOrder(kind === 'teams' ? rateTeams(scene, { until, mode }).ratings : ratePlayers(scene, { until, mode }), kind, until);
  const before = new Map(at(now - 7 * DAY).map(r => [r.id, r.rank]));
  return at(now).map(r => ({ ...r, change: before.has(r.id) ? before.get(r.id)! - r.rank : null }));
}
