// Turns what a result screenshot says into stats for the players on the two rosters.
// Shared by the server and the match room.
import type { Mode } from './pick-ban-rules';
import { MAP_SCORE_LIMITS } from './player-rules';
import type { Seen } from './reading-schema';

export type RosterPlayer = { id: string; name: string; teamId: string };
// `name` is how the game wrote it. `playerId` is empty when nobody on the roster fits.
export type ReadLine = { name: string; teamId: string; playerId: string; kills: number; deaths: number; assists: number; score: number | null; objective: number | null; damage: number | null; mvp: boolean };
export type MapRead = { lines: ReadLine[]; scoreA: number | null; scoreB: number | null; map: string; warnings: string[] };

export const LIMITS = { kills: 500, deaths: 500, assists: 500, score: 99999, objective: 999, damage: 99999 } as const;
type Numbers = keyof typeof LIMITS;

export const readingKey = (paths: string[]) => [...paths].sort().join('|');

const plain = (text: string) => text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

// "ASG · vNex(Vnex)" can be on the roster as the whole name, as vNex without the clan tag, or as the name in brackets.
export function namesIn(text: string) {
  const inside = [...text.matchAll(/[(（]([^)）]*)[)）]?/g)].map(m => m[1]).filter(x => !/(\.\.\.|…)$/.test(x));
  const outside = text.replace(/[(（].*$/, '');
  const parts = outside.split(/[\s·•|_\-.\[\]]+/).filter(Boolean);
  return [...new Set([outside, parts.slice(1).join(''), ...inside].map(plain).filter(Boolean))];
}

function distance(a: string, b: string) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + Number(a[i - 1] !== b[j - 1]));
    row = next;
  }
  return row[b.length];
}

// 1 is the same name, 0 is nothing alike.
export function likeness(seen: string, roster: string) {
  let best = 0;
  for (const a of namesIn(seen)) for (const b of namesIn(roster)) {
    const long = Math.max(a.length, b.length);
    const short = Math.min(a.length, b.length);
    // A tag stuck to the name, as in "ASGvNex" for "vNex".
    const inside = short >= 4 && (a.includes(b) || b.includes(a)) ? 0.8 + 0.1 * (short / long) : 0;
    best = Math.max(best, inside, 1 - distance(a, b) / long);
  }
  return best;
}

const CLOSE = 0.7;

// Gives each name the roster player it is most like, and nobody twice.
export function matchNames(names: string[], roster: RosterPlayer[], known: Map<string, string>) {
  const pairs = names.flatMap((name, i) => roster.map(p => ({ i, id: p.id, like: known.get(plain(name)) === p.id ? 2 : likeness(name, p.name) })));
  const found = names.map(() => '');
  let total = 0;
  for (const pair of pairs.filter(p => p.like >= CLOSE).sort((a, b) => b.like - a.like)) {
    if (found[pair.i] || found.includes(pair.id)) continue;
    found[pair.i] = pair.id;
    total += pair.like;
  }
  return { found, total };
}

export const seconds = (time: string | null) => {
  const [, m, s] = time?.trim().match(/^(\d{1,2}):(\d{2})$/) ?? [];
  return s === undefined ? null : Number(m) * 60 + Number(s);
};

const within = (n: number | null, max: number) => (n !== null && Number.isInteger(n) && n >= 0 && n <= max ? n : null);

type Known = Map<string, string>;
// The names managers have already matched to a player, from earlier maps.
export const knownNames = (lines: Pick<ReadLine, 'name' | 'playerId'>[]): Known => new Map(lines.filter(l => l.playerId && l.name).map(l => [plain(l.name), l.playerId]));

export type Expected = { mode: Mode; map: string; teamA: string; teamB: string; sender: string };

// Gives back a sentence when the pictures are not a usable end screen.
export function readMap(seen: Seen, roster: RosterPlayer[], expected: Expected, known: Known): MapRead | string {
  const rows = seen.players.filter(p => p.name.trim());
  if (!seen.isResult || !rows.length) return 'No player numbers were found in this screenshot. Add the end screen that lists every player.';
  const { teamA, teamB, sender } = expected;
  const sides = { left: rows.filter(p => p.side === 'left').slice(0, 5), right: rows.filter(p => p.side === 'right').slice(0, 5) };
  const of = (side: 'left' | 'right', teamId: string) => matchNames(sides[side].map(p => p.name), roster.filter(p => p.teamId === teamId), known);
  const straight = { left: of('left', teamA), right: of('right', teamB) };
  const swapped = { left: of('left', teamB), right: of('right', teamA) };
  const [same, other] = [straight.left.total + straight.right.total, swapped.left.total + swapped.right.total];
  // The names decide which team is which. If they cannot, the phone belongs to the team that sent the picture.
  const aIsLeft = same === other ? sender === teamA : same > other;
  const matched = aIsLeft ? straight : swapped;
  const line = (side: 'left' | 'right') => sides[side].map((p, i): ReadLine => ({
    name: p.name.trim().slice(0, 60), teamId: (side === 'left') === aIsLeft ? teamA : teamB, playerId: matched[side].found[i],
    kills: within(p.kills, LIMITS.kills) ?? 0, deaths: within(p.deaths, LIMITS.deaths) ?? 0, assists: within(p.assists, LIMITS.assists) ?? 0,
    score: within(p.score, LIMITS.score), objective: within(seconds(p.time), LIMITS.objective), damage: within(p.damage, LIMITS.damage),
    // Each team has a best player. The gold one is the match's.
    mvp: p.mvp === 'gold',
  }));
  const lines = aIsLeft ? [...line('left'), ...line('right')] : [...line('right'), ...line('left')];
  const limit = MAP_SCORE_LIMITS[expected.mode];
  const [scoreA, scoreB] = (aIsLeft ? [seen.leftScore, seen.rightScore] : [seen.rightScore, seen.leftScore]).map(n => within(n, limit));
  const warnings: string[] = [];
  const right = seen.mode === 'Other' || seen.mode === expected.mode;
  if (!right) warnings.push(`This screenshot looks like ${seen.mode}, not ${expected.mode}. Check that it is the right map.`);
  else if (expected.map && seen.map && likeness(seen.map, expected.map) < 0.6) warnings.push(`This screenshot looks like the map ${seen.map.slice(0, 40)}, not ${expected.map}. Check that it is the right one.`);
  if (rows.some(p => p.kills === null || p.deaths === null || p.assists === null)) warnings.push('Some numbers could not be read. Fill them in from your screenshot.');
  if (sides.left.length < 5 || sides.right.length < 5) warnings.push('Fewer than ten players were found. Players who are missing get no stats for this map.');
  return { lines, scoreA: right ? scoreA : null, scoreB: right ? scoreB : null, map: right ? seen.map.trim().slice(0, 40) : '', warnings };
}

// Checks what a manager sends back after correcting it.
export function checkLines(value: unknown, roster: RosterPlayer[], teams: string[]): ReadLine[] | string {
  const rows = Array.isArray(value) ? value : [];
  if (rows.length > 10) return 'A map has ten players at most.';
  const lines: ReadLine[] = [];
  for (const row of rows) {
    const teamId = String(row?.teamId ?? '');
    const playerId = String(row?.playerId ?? '');
    const name = String(row?.name ?? '').trim().slice(0, 60);
    if (!teams.includes(teamId) || (playerId && !roster.some(p => p.id === playerId && p.teamId === teamId))) return 'One of these players is not on either team.';
    const read = (key: Numbers) => { const raw = row[key]; return raw === null || raw === undefined || raw === '' ? null : within(Number(raw), LIMITS[key]) ?? NaN; };
    const [kills, deaths, assists, score, objective, damage] = (['kills', 'deaths', 'assists', 'score', 'objective', 'damage'] as const).map(read);
    if ([kills, deaths, assists, score, objective, damage].some(Number.isNaN) || kills === null || deaths === null || assists === null) return `Enter kills, deaths and assists for ${name || 'every player'}, in whole numbers.`;
    lines.push({ name, teamId, playerId, kills, deaths, assists, score, objective, damage, mvp: row.mvp === true });
  }
  const ids = lines.map(l => l.playerId).filter(Boolean);
  if (new Set(ids).size < ids.length) return 'The same player is chosen twice on one map.';
  if (lines.filter(l => l.mvp).length > 1) return 'A map has one MVP.';
  return lines;
}
