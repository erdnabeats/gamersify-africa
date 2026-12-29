// What the records, monthly report, rivalries, profile and year pages show. All of it is worked out from a Scene.
import { ratePlayers, rateTeams, ratingTable, seriesScore, START, winChance } from './ratings';
import { groupBy, mapPool, playerTallies, tally, topOf, type PlayerTally, type Ranked, type Scene, type SceneLine, type SceneMatch, type SceneTeam } from './scene';

export const MIN_KILLS_FOR_KD = 10;
export const MIN_MAPS_FOR_AVERAGES = 5;
// A win counts as an upset when the winner had less than this chance, and both teams had played enough to judge.
export const UPSET_CHANCE = 0.4;

export type RecordRow = { id: string; name: string; note: string; to: string; value: number; rank: number; at?: string };
export type SceneRecord = { key: string; rows: RecordRow[] };

const teamName = (scene: Scene, id: string) => scene.teams.get(id)?.name ?? '';
export const matchLabel = (m: SceneMatch) => `${m.teamAName} vs ${m.teamBName}`;
const kdOf = (l: { kills: number; deaths: number }) => Number((l.kills / Math.max(l.deaths, 1)).toFixed(2));

type MapLine = { line: SceneLine; match: SceneMatch };
const singleMaps = (scene: Scene, mode = ''): MapLine[] =>
  scene.matches.flatMap(match => match.lines.filter(l => l.maps === 1 && (!mode || l.mode === mode)).map(line => ({ line, match })));

const row = (r: Ranked<{ id: string; name: string; note: string; to: string; at?: string }>): RecordRow => ({ id: r.id, name: r.name, note: r.note, to: r.to, value: r.value, rank: r.rank, ...(r.at && { at: r.at }) });

function streaks(scene: Scene) {
  const best = new Map<string, { length: number; from: string; to: string }>();
  const running = new Map<string, { length: number; from: string; to: string }>();
  for (const m of scene.matches) {
    for (const id of [m.teamAId, m.teamBId]) {
      if (m.winnerId !== id) { running.delete(id); continue; }
      const now = running.get(id);
      const next = { length: (now?.length ?? 0) + 1, from: now?.from ?? m.at, to: m.at };
      running.set(id, next);
      if (next.length > (best.get(id)?.length ?? 0)) best.set(id, next);
    }
  }
  return { best, running };
}

const titlesOfTeam = (scene: Scene) => groupBy(scene.titles, t => t.teamId);

// A player shares a title when they played for the winning team in that tournament.
function titlesOfPlayer(scene: Scene, playerId: string) {
  const played = new Set(scene.matches.flatMap(m => m.lines.filter(l => l.playerId === playerId).map(l => `${m.tournamentId} ${l.teamId}`)));
  return scene.titles.filter(t => played.has(`${t.tournamentId} ${t.teamId}`));
}

// The team records do not depend on a mode, so they are left out when one is chosen.
export function sceneRecords(scene: Scene, mode = ''): SceneRecord[] {
  const maps = singleMaps(scene, mode);
  const onOneMap = (key: string, value: (l: SceneLine) => number, keep: (l: SceneLine) => boolean = () => true): SceneRecord => ({
    key,
    rows: topOf(maps.filter(m => keep(m.line)).map(({ line, match }) => ({
      line, id: `${match.id} ${line.playerId} ${line.mapNumber} ${line.mode}`, name: scene.players.get(line.playerId)!.name,
      note: [line.map, line.mode, matchLabel(match)].filter(Boolean).join(', '), to: `/matches/${match.id}`, at: match.at,
    })), r => value(r.line)).map(row),
  });
  const filtered = mode ? { ...scene, matches: scene.matches.map(m => ({ ...m, lines: m.lines.filter(l => l.mode === mode) })) } : scene;
  const players = playerTallies(filtered);
  const career = (key: string, value: (p: PlayerTally) => number): SceneRecord => ({
    key, rows: topOf(players.map(p => ({ ...p, id: p.playerId, note: p.teamName, to: `/players/${p.playerId}` })), value).map(row),
  });
  const list = [
    onOneMap('mapKills', l => l.kills),
    onOneMap('mapKd', kdOf, l => l.kills >= MIN_KILLS_FOR_KD),
    onOneMap('mapAssists', l => l.assists),
    onOneMap('mapDamage', l => l.damage ?? 0),
    onOneMap('mapScore', l => l.score ?? 0),
    onOneMap('mapObjective', l => l.objective ?? 0),
    onOneMap('mapPerformance', l => l.performance ?? 0),
    career('careerKills', p => p.kills),
    career('careerMaps', p => p.maps),
    career('careerMvps', p => p.mvps),
  ];
  if (mode) return list;
  const teams = [...scene.teams.values()];
  const team = (t: SceneTeam, note = '') => ({ id: t.id, name: t.name, note, to: `/teams/${t.id}` });
  const { best } = streaks(scene);
  const titles = titlesOfTeam(scene);
  const { forecasts } = rateTeams(scene);
  const day = (iso: string) => iso.slice(0, 10);
  const upsets = scene.matches.flatMap(match => {
    const f = forecasts.get(match.id);
    return f?.settled && f.winnerChance < UPSET_CHANCE ? [{ match, f }] : [];
  }).sort((a, b) => a.f.winnerChance - b.f.winnerChance).slice(0, 5);
  return [
    ...list,
    { key: 'playerTitles', rows: topOf(players.map(p => ({ id: p.playerId, name: p.name, note: p.teamName, to: `/players/${p.playerId}`, count: titlesOfPlayer(scene, p.playerId).length })), p => p.count).map(row) },
    { key: 'teamStreak', rows: topOf(teams.filter(t => (best.get(t.id)?.length ?? 0) > 1).map(t => ({ ...team(t, `${day(best.get(t.id)!.from)} – ${day(best.get(t.id)!.to)}`), count: best.get(t.id)!.length })), t => t.count).map(row) },
    { key: 'teamTitles', rows: topOf(teams.map(t => ({ ...team(t), count: titles.get(t.id)?.length ?? 0 })), t => t.count).map(row) },
    {
      key: 'upsets',
      rows: upsets.map(({ match, f }) => ({
        id: match.id, name: teamName(scene, match.winnerId), to: `/matches/${match.id}`, note: matchLabel(match), at: match.at,
        value: Math.round(f.winnerChance * 100), rank: upsets.findIndex(u => u.f.winnerChance === f.winnerChance) + 1,
      })),
    },
  ];
}

export type MonthRow = { month: string; matches: number; maps: number; players: number; teams: number; tournaments: number };
export type RatedName = { id: string; name: string; logoUrl: string; score: number; provisional: boolean; played: number; maps: number; change: number | null };

const monthOf = (at: string) => at.slice(0, 7);

function monthRow(month: string, matches: SceneMatch[]): MonthRow {
  return {
    month, matches: matches.length, maps: matches.reduce((sum, m) => sum + m.maps.length, 0),
    players: new Set(matches.flatMap(m => m.lines.map(l => l.playerId))).size,
    teams: new Set(matches.flatMap(m => [m.teamAId, m.teamBId])).size,
    tournaments: new Set(matches.map(m => m.tournamentId)).size,
  };
}

// Every month from the first match until now, so a quiet month shows as nothing played.
export function monthsOf(scene: Scene, now = Date.now()) {
  const byMonth = groupBy(scene.matches, m => monthOf(m.at));
  if (!scene.matches.length) return [];
  const rows: MonthRow[] = [];
  const last = new Date(now).toISOString().slice(0, 7);
  for (const d = new Date(`${monthOf(scene.matches[0].at)}-01T00:00:00Z`); d.toISOString().slice(0, 7) <= last; d.setUTCMonth(d.getUTCMonth() + 1)) {
    const month = d.toISOString().slice(0, 7);
    rows.push(monthRow(month, byMonth.get(month) ?? []));
  }
  return rows;
}

export function monthlyReport(everything: Scene, asked = '', now = Date.now(), area = '') {
  const areas = [...new Set([...everything.teams.values()].map(t => t.region).filter(Boolean))].sort();
  const inArea = (id: string) => everything.teams.get(id)?.region === area;
  // A region's report keeps its own teams and players, and every match they played.
  const scene = area ? { ...everything, matches: everything.matches.filter(m => inArea(m.teamAId) || inArea(m.teamBId)).map(m => ({ ...m, lines: m.lines.filter(l => inArea(l.teamId)) })) } : everything;
  const months = monthsOf(scene, now);
  // The newest month with a match, unless another one is asked for.
  const month = months.some(m => m.month === asked) ? asked : [...months].reverse().find(m => m.matches)?.month ?? '';
  const at = months.findIndex(m => m.month === month);
  const matches = scene.matches.filter(m => monthOf(m.at) === month);
  const end = month ? Math.min(now, Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 1) - 1) : now;
  const names = (kind: 'teams' | 'players'): RatedName[] => ratingTable(everything, kind, '', end).filter(r => !area || (kind === 'teams' ? inArea(r.id) : scene.players.get(r.id)?.region === area)).slice(0, 10).map(r => ({
    id: r.id, score: r.score, provisional: r.provisional, played: r.played, maps: r.maps, change: r.change, name: (kind === 'teams' ? scene.teams : scene.players).get(r.id)?.name ?? '', logoUrl: scene.teams.get(r.id)?.logoUrl ?? '',
  }));
  const activeIds = new Set(matches.flatMap(m => m.lines.map(l => l.playerId)));
  const regionOf = (id: string) => scene.teams.get(id)?.region ?? '';
  const regions = [...new Set(matches.flatMap(m => [regionOf(m.teamAId), regionOf(m.teamBId)]))].map(region => {
    const own = matches.filter(m => [m.teamAId, m.teamBId].some(id => regionOf(id) === region));
    return {
      region, matches: own.length, maps: own.reduce((sum, m) => sum + m.maps.length, 0),
      teams: new Set(own.flatMap(m => [m.teamAId, m.teamBId]).filter(id => regionOf(id) === region)).size,
      players: new Set(own.flatMap(m => m.lines.filter(l => regionOf(l.teamId) === region).map(l => l.playerId))).size,
    };
  }).sort((a, b) => b.matches - a.matches || a.region.localeCompare(b.region));
  const countries = [...groupBy([...activeIds].map(id => scene.players.get(id)!).filter(p => p.country), p => p.country)]
    .map(([country, list]) => ({ country, players: list.length })).sort((a, b) => b.players - a.players || a.country.localeCompare(b.country));
  const hosts = [...groupBy(scene.matches, m => m.host)].map(([host, list]) => ({ host, tournaments: new Set(list.map(m => m.tournamentId)).size, matches: list.length })).sort((a, b) => b.matches - a.matches);
  return {
    hosts, month, months, areas, unfinished: month === new Date(now).toISOString().slice(0, 7),
    now: months[at] ?? null, before: months[at - 1] ?? null,
    modes: mapPool(matches), regions, countries, topTeams: names('teams'), topPlayers: names('players'),
  };
}

// One pair of teams, always written with the lower id first, so both orders are the same pair.
export const pairKey = (a: string, b: string) => [a, b].sort().join('~');

export type TeamRivalry = { key: string; a: string; b: string; nameA: string; nameB: string; logoA: string; logoB: string; meetings: number; winsA: number; winsB: number; mapsA: number; mapsB: number; lastMatchId: string; lastAt: string };
export type PlayerDuel = { key: string; a: string; b: string; nameA: string; nameB: string; teamA: string; teamB: string; matches: number; killsA: number; killsB: number; deathsA: number; deathsB: number; aheadA: number; aheadB: number };

const DAY = 24 * 3600 * 1000;
export const PERIODS = ['week', 'lastWeek', 'all'];

function inPeriod(period: string, now: number) {
  const [from, to] = period === 'week' ? [now - 7 * DAY, now] : period === 'lastWeek' ? [now - 14 * DAY, now - 7 * DAY] : [0, now];
  return (m: SceneMatch) => Date.parse(m.at) > from && Date.parse(m.at) <= to;
}

// The scores count every meeting. The period only chooses which pairs are shown.
export function rivalries(scene: Scene, period = 'all', now = Date.now()) {
  const recent = inPeriod(period, now);
  const teams = [...groupBy(scene.matches, m => pairKey(m.teamAId, m.teamBId))].filter(([, list]) => list.some(recent)).map(([key, list]): TeamRivalry => {
    const [a, b] = key.split('~');
    const last = list[list.length - 1];
    const maps = (id: string) => list.reduce((sum, m) => sum + (m.teamAId === id ? m.scoreA : m.scoreB), 0);
    const wins = (id: string) => list.filter(m => m.winnerId === id).length;
    return { key, a, b, nameA: teamName(scene, a), nameB: teamName(scene, b), logoA: scene.teams.get(a)!.logoUrl, logoB: scene.teams.get(b)!.logoUrl, meetings: list.length, winsA: wins(a), winsB: wins(b), mapsA: maps(a), mapsB: maps(b), lastMatchId: last.id, lastAt: last.at };
  }).filter(r => r.meetings > 1);
  const gap = (r: TeamRivalry) => Math.abs(r.winsA - r.winsB);

  const lastWinner = new Map<string, string>();
  const revenges: { matchId: string; winner: string; loser: string; winnerId: string; score: string; at: string }[] = [];
  for (const m of scene.matches) {
    const key = pairKey(m.teamAId, m.teamBId);
    const loser = m.winnerId === m.teamAId ? m.teamBId : m.teamAId;
    if (lastWinner.get(key) === loser && recent(m)) revenges.push({ matchId: m.id, winner: teamName(scene, m.winnerId), loser: teamName(scene, loser), winnerId: m.winnerId, score: `${Math.max(m.scoreA, m.scoreB)}–${Math.min(m.scoreA, m.scoreB)}`, at: m.at });
    lastWinner.set(key, m.winnerId);
  }

  const duels = new Map<string, PlayerDuel & { recent: boolean }>();
  for (const m of scene.matches) {
    const side = (teamId: string) => [...groupBy(m.lines.filter(l => l.teamId === teamId), l => l.playerId)].map(([id, own]) => ({ id, ...tally(own, 1) }));
    for (const x of side(m.teamAId)) for (const y of side(m.teamBId)) {
      const key = pairKey(x.id, y.id);
      const [p, q] = key.startsWith(`${x.id}~`) ? [x, y] : [y, x];
      const of = (id: string) => scene.players.get(id)!;
      const d = duels.get(key) ?? { key, a: p.id, b: q.id, nameA: of(p.id).name, nameB: of(q.id).name, teamA: of(p.id).teamName, teamB: of(q.id).teamName, matches: 0, killsA: 0, killsB: 0, deathsA: 0, deathsB: 0, aheadA: 0, aheadB: 0, recent: false };
      d.matches++;
      d.killsA += p.kills; d.killsB += q.kills; d.deathsA += p.deaths; d.deathsB += q.deaths;
      if (p.kills > q.kills) d.aheadA++;
      if (q.kills > p.kills) d.aheadB++;
      d.recent ||= recent(m);
      duels.set(key, d);
    }
  }
  return {
    closest: teams.filter(r => gap(r) <= 1).sort((x, y) => y.meetings - x.meetings || gap(x) - gap(y) || y.lastAt.localeCompare(x.lastAt)).slice(0, 8),
    oneSided: teams.filter(r => Math.min(r.winsA, r.winsB) === 0).sort((x, y) => y.meetings - x.meetings || y.lastAt.localeCompare(x.lastAt)).slice(0, 8),
    revenges: revenges.reverse().slice(0, 8),
    duels: [...duels.values()].filter(d => d.recent && d.matches > 1)
      .sort((x, y) => y.matches - x.matches || Math.abs(x.killsA - x.killsB) - Math.abs(y.killsA - y.killsB)).slice(0, 10).map(({ recent: _, ...d }) => d),
  };
}

export type ModeRow = { mode: string } & ReturnType<typeof tally>;
export type MapRecord = { mode: string; map: string; played: number; won: number };

function mapRecords(plays: { mode: string; map: string; won: boolean }[]): MapRecord[] {
  return [...groupBy(plays.filter(p => p.map), p => `${p.mode} ${p.map}`).values()]
    .map(list => ({ mode: list[0].mode, map: list[0].map, played: list.length, won: list.filter(p => p.won).length }))
    .sort((a, b) => b.played - a.played || b.won - a.won || a.map.localeCompare(b.map));
}

const ratingOf = (rows: ReturnType<typeof ratingTable>, id: string) => rows.find(r => r.id === id) ?? null;

// Everything handed out in a tournament, worked out from its player stats.
export const MIN_MATCHES_FOR_AWARD = 3;

const PLACES: [string, (p: PlayerTally) => number, boolean][] = [
  ['Performance', p => p.performance ?? 0, true],
  ['K/D', p => p.kd, true], ['Kills per map', p => p.killsPerMap, true], ['Impact per map', p => p.impact, true],
  ['Kills', p => p.kills, false], ['Assists', p => p.assists, false], ['Maps', p => p.maps, false], ['Map MVPs', p => p.mvps, false],
];

type Honour = { label: string; tournamentId: string; tournamentName: string; at: string; note?: string };

// Titles, finals lost and tournament awards, newest first.
function honoursOfPlayer(scene: Scene, id: string): Honour[] {
  const played = groupBy(scene.matches.filter(m => m.lines.some(l => l.playerId === id)), m => m.tournamentId);
  return [...played].flatMap(([tournamentId, matches]) => {
    const team = matches[0].lines.find(l => l.playerId === id)!.teamId;
    const title = scene.titles.find(t => t.tournamentId === tournamentId);
    const at = matches[matches.length - 1].at;
    const base = { tournamentId, tournamentName: matches[0].tournamentName, at };
    const out: Honour[] = [];
    if (title?.teamId === team) out.push({ ...base, label: 'Champion' });
    else if (title && matches.some(m => m.roundName === 'Final' || m.roundName === 'Grand Final')) out.push({ ...base, label: 'Finalist' });
    // Awards are only settled once the tournament has a winner.
    if (title) {
      const { awards, lineup } = tournamentStats(scene, tournamentId);
      for (const a of awards) if (a.id === id) out.push({ ...base, label: a.label });
      const slot = lineup.find(s => s.id === id);
      if (slot) out.push({ ...base, label: 'Team of the tournament', note: slot.slot });
    }
    return out;
  }).sort((a, b) => b.at.localeCompare(a.at));
}

// This player's part of the team's kills, over the matches they played. An equal part is one of the players on the map.
function shareOfKills(own: { match: SceneMatch; lines: SceneLine[] }[]) {
  let [mine, all, fair, maps] = [0, 0, 0, 0];
  for (const { match, lines } of own) for (const line of lines) {
    const side = match.lines.filter(l => l.teamId === line.teamId && l.mapNumber === line.mapNumber && l.mode === line.mode);
    if (side.length < 2) continue;
    mine += line.kills;
    all += side.reduce((sum, l) => sum + l.kills, 0);
    fair += line.maps / side.length;
    maps += line.maps;
  }
  return all ? { percent: Math.round((mine / all) * 100), equal: Math.round((fair / maps) * 100), maps } : null;
}

export function playerProfile(scene: Scene, id: string) {
  const own = scene.matches.flatMap(match => {
    const lines = match.lines.filter(l => l.playerId === id);
    return lines.length ? [{ match, lines, won: match.winnerId === lines[0].teamId }] : [];
  });
  const lines = own.flatMap(o => o.lines);
  const single = singleMaps(scene).filter(m => m.line.playerId === id);
  const best = (value: (l: SceneLine) => number, keep: (l: SceneLine) => boolean = () => true) => {
    const top = topOf(single.filter(m => keep(m.line)), m => value(m.line), 1)[0];
    return top ? { value: top.value, map: top.line.map || top.line.mode, matchId: top.match.id, match: matchLabel(top.match) } : null;
  };
  const mates = new Map<string, { matches: number; won: number }>();
  for (const { match, lines: [line], won } of own) {
    for (const mate of new Set(match.lines.filter(l => l.teamId === line.teamId && l.playerId !== id).map(l => l.playerId))) {
      const m = mates.get(mate) ?? { matches: 0, won: 0 };
      mates.set(mate, { matches: m.matches + 1, won: m.won + Number(won) });
    }
  }
  const everyone = playerTallies(scene);
  const places = PLACES.flatMap(([label, value, average]) => {
    // First of one says nothing, so a place needs others to be measured against.
    const field = everyone.filter(p => value(p) > 0 && (!average || p.maps >= MIN_MAPS_FOR_AVERAGES));
    const me = field.find(p => p.playerId === id);
    const rank = me ? field.filter(p => value(p) > value(me)).length + 1 : 0;
    return me && rank <= 10 && field.length > 2 ? [{ label, value: value(me), rank, of: field.length }] : [];
  }).sort((a, b) => a.rank - b.rank);
  return {
    totals: tally(lines, own.length), won: own.filter(o => o.won).length,
    modes: [...groupBy(lines, l => l.mode)].map(([mode, list]): ModeRow => ({ mode, ...tally(list, own.filter(o => o.lines.some(l => l.mode === mode)).length) })).sort((a, b) => b.maps - a.maps),
    maps: [...groupBy(lines.filter(l => l.map), l => `${l.mode} ${l.map}`).values()].map(list => ({ map: list[0].map, mode: list[0].mode, ...tally(list, 0) })).sort((a, b) => b.maps - a.maps || b.kd - a.kd),
    best: { kills: best(l => l.kills), kd: best(kdOf, l => l.kills >= MIN_KILLS_FOR_KD), damage: best(l => l.damage ?? 0), assists: best(l => l.assists), performance: best(l => l.performance ?? 0) },
    share: shareOfKills(own),
    honours: honoursOfPlayer(scene, id),
    recent: [...own].reverse().slice(0, 12).map(({ match, lines: list, won }) => {
      const away = match.teamAId === list[0].teamId ? 'B' : 'A';
      const { kills, deaths, assists, kd, performance } = tally(list, 1);
      return { matchId: match.id, at: match.at, opponent: away === 'A' ? match.teamAName : match.teamBName, tournament: match.tournamentName, score: away === 'B' ? `${match.scoreA}–${match.scoreB}` : `${match.scoreB}–${match.scoreA}`, won, kills, deaths, assists, kd, performance, mvp: list.some(l => l.mvp) };
    }),
    teammates: [...mates].map(([mate, m]) => ({ id: mate, name: scene.players.get(mate)!.name, ...m })).sort((a, b) => b.matches - a.matches || b.won - a.won).slice(0, 5),
    titles: titlesOfPlayer(scene, id), places, ranked: ratingTable(scene, 'players').length,
    rating: ratingOf(ratingTable(scene, 'players'), id), history: ratePlayers(scene).get(id)?.history ?? [],
  };
}
export type PlayerProfile = ReturnType<typeof playerProfile>;

export function teamProfile(scene: Scene, id: string) {
  const own = scene.matches.filter(m => m.teamAId === id || m.teamBId === id);
  const mine = (m: SceneMatch) => (m.teamAId === id ? 'A' : 'B');
  const players = playerTallies({ ...scene, matches: own.map(m => ({ ...m, lines: m.lines.filter(l => l.teamId === id) })) });
  const { best, running } = streaks(scene);
  const lines = own.flatMap(m => m.lines.filter(l => l.teamId === id));
  const rounds = (mode: string) => own.flatMap(m => m.maps.filter(x => x.number && x.mode === mode).map(x => (mine(m) === 'A' ? [x.scoreA, x.scoreB] : [x.scoreB, x.scoreA])));
  const search = rounds('Search and Destroy');
  const recentMaps = own.flatMap(m => m.maps.filter(x => x.winner).map(x => x.winner === mine(m))).slice(-20);
  const numbers = tally(lines, own.length);
  const ranking = ratingTable(scene, 'teams');
  return {
    kd: lines.length ? numbers.kd : null, performance: numbers.performance, mvps: numbers.mvps,
    rounds: search.length ? { won: search.reduce((sum, [w]) => sum + w, 0), lost: search.reduce((sum, [, l]) => sum + l, 0) } : null,
    recentMaps: { won: recentMaps.filter(Boolean).length, played: recentMaps.length },
    form: own.slice(-10).map(m => m.winnerId === id), ranked: ranking.length,
    modes: [...groupBy(own.flatMap(m => m.maps.filter(x => x.winner && x.mode).map(x => ({ mode: x.mode, won: x.winner === mine(m) }))), x => x.mode)].map(([mode, list]) => ({ mode, played: list.length, won: list.filter(x => x.won).length })).sort((a, b) => b.played - a.played),
    results: [...groupBy([...own].reverse(), m => m.tournamentId)].slice(0, 6).map(([tournamentId, list]) => ({
      tournamentId, name: list[0].tournamentName, won: list.filter(m => m.winnerId === id).length, played: list.length,
      matches: list.map(m => {
        const flip = mine(m) === 'B';
        return {
          id: m.id, at: m.at, round: m.roundName, opponent: flip ? m.teamAName : m.teamBName, won: m.winnerId === id, score: flip ? `${m.scoreB}–${m.scoreA}` : `${m.scoreA}–${m.scoreB}`,
          maps: m.maps.filter(x => x.number).map(x => ({ number: x.number, map: x.map, mode: x.mode, won: x.winner === mine(m), score: flip ? `${x.scoreB}–${x.scoreA}` : `${x.scoreA}–${x.scoreB}` })),
        };
      }),
    })),
    played: own.length, won: own.filter(m => m.winnerId === id).length,
    maps: mapRecords(own.flatMap(m => m.maps.filter(x => x.winner).map(x => ({ mode: x.mode, map: x.map, won: x.winner === mine(m) })))),
    mapsWon: own.reduce((sum, m) => sum + m.maps.filter(x => x.winner === mine(m)).length, 0), mapsPlayed: own.reduce((sum, m) => sum + m.maps.length, 0),
    leaders: players.sort((a, b) => (b.performance ?? 0) - (a.performance ?? 0) || b.impact - a.impact).slice(0, 10),
    rivals: [...groupBy(own, m => (mine(m) === 'A' ? m.teamBId : m.teamAId))].map(([rival, list]) => ({ id: rival, name: teamName(scene, rival), played: list.length, won: list.filter(m => m.winnerId === id).length })).sort((a, b) => b.played - a.played || a.name.localeCompare(b.name)).slice(0, 5),
    streak: running.get(id)?.length ?? 0, bestStreak: best.get(id)?.length ?? 0, titles: titlesOfTeam(scene).get(id) ?? [],
    bestWin: [...own].filter(m => m.winnerId === id).map(m => ({ matchId: m.id, opponent: mine(m) === 'A' ? m.teamBName : m.teamAName, score: `${Math.max(m.scoreA, m.scoreB)}–${Math.min(m.scoreA, m.scoreB)}`, margin: Math.abs((seriesScore(m) ?? 0.5) - 0.5) })).sort((a, b) => b.margin - a.margin)[0] ?? null,
    rating: ratingOf(ranking, id), history: rateTeams(scene).ratings.get(id)?.history ?? [],
  };
}
export type TeamProfile = ReturnType<typeof teamProfile>;

export type Award = { label: string; id: string; name: string; teamName: string; performance: number; note: string; to: string };
export type Slot = { slot: string; id: string; name: string; teamName: string; performance: number; kills: number; maps: number };

export function tournamentStats(scene: Scene, id: string) {
  const matches = scene.matches.filter(m => m.tournamentId === id);
  const players = playerTallies(scene, matches);
  // Someone who came on for one map cannot lead an average.
  const most = Math.max(0, ...players.map(p => p.maps));
  const least = (played: number) => Math.max(Math.min(2, played), Math.ceil(played / 3));
  const needed = least(most);
  const regular = players.filter(p => p.maps >= needed);
  const board = (label: string, rows: PlayerTally[], value: (p: PlayerTally) => number) => ({ label, rows: topOf(rows, value, 5).map(p => ({ id: p.playerId, name: p.name, teamName: p.teamName, maps: p.maps, value: p.value, rank: p.rank })) });
  const byPerformance = (list: PlayerTally[]) => list.filter(p => p.performance !== null).sort((a, b) => b.performance! - a.performance! || b.kills - a.kills || a.name.localeCompare(b.name));

  const named = (label: string, p: PlayerTally): Award => ({ label, id: p.playerId, name: p.name, teamName: p.teamName, performance: p.performance!, note: `${p.kills} kills in ${p.maps} ${p.maps === 1 ? 'map' : 'maps'}`, to: `/players/${p.playerId}` });
  const awards: Award[] = [];
  const matchesNeeded = Math.min(MIN_MATCHES_FOR_AWARD, Math.max(0, ...players.map(p => p.matches)));
  const [star] = byPerformance(regular.filter(p => p.matches >= matchesNeeded));
  if (star) awards.push(named('Best player', star));
  // New means no player stats in any earlier tournament, which says nothing when everyone is new.
  const start = matches[0]?.at ?? '';
  const before = new Set(scene.matches.filter(m => m.at < start && m.tournamentId !== id).flatMap(m => m.lines.map(l => l.playerId)));
  const newcomers = regular.filter(p => !before.has(p.playerId));
  const [rookie] = newcomers.length < regular.length ? byPerformance(newcomers) : [];
  if (rookie) awards.push(named('Best newcomer', rookie));
  const [top] = topOf(matches.flatMap(match => match.lines.filter(l => l.mapNumber && l.performance !== null).map(line => ({ line, match }))), x => x.line.performance!, 1);
  if (top) {
    const who = scene.players.get(top.line.playerId)!;
    awards.push({ label: 'Best single map', id: who.id, name: who.name, teamName: who.teamName, performance: top.value, note: `${top.line.kills}/${top.line.deaths}, ${top.line.map || top.line.mode}`, to: `/matches/${top.match.id}` });
  }

  // The best player in each mode, then the two best of everyone left.
  const lineup: Slot[] = [];
  const add = (slot: string, list: PlayerTally[]) => {
    const p = byPerformance(list).find(x => !lineup.some(l => l.id === x.playerId));
    if (p) lineup.push({ slot, id: p.playerId, name: p.name, teamName: p.teamName, performance: p.performance!, kills: p.kills, maps: p.maps });
  };
  for (const mode of ['Hardpoint', 'Search and Destroy', 'Control']) {
    const inMode = playerTallies(scene, matches.map(m => ({ ...m, lines: m.lines.filter(l => l.mode === mode) })));
    const enough = least(Math.max(0, ...inMode.map(p => p.maps)));
    add(mode, inMode.filter(p => p.maps >= enough));
  }
  if (lineup.length) { add('Any mode', regular); add('Any mode', regular); }

  const teamIds = [...new Set(matches.flatMap(m => [m.teamAId, m.teamBId]))];
  const teams = teamIds.map(teamId => {
    const own = matches.filter(m => m.teamAId === teamId || m.teamBId === teamId);
    const side = (m: SceneMatch) => (m.teamAId === teamId ? 'A' : 'B');
    const maps = own.flatMap(m => m.maps.filter(x => x.winner).map(x => x.winner === side(m)));
    const lines = own.flatMap(m => m.lines.filter(l => l.teamId === teamId));
    const numbers = tally(lines, own.length);
    return { id: teamId, name: teamName(scene, teamId), won: own.filter(m => m.winnerId === teamId).length, lost: own.filter(m => m.winnerId !== teamId).length, mapsWon: maps.filter(Boolean).length, mapsLost: maps.filter(w => !w).length, kd: lines.length ? numbers.kd : null, performance: numbers.performance };
  }).sort((a, b) => b.won - a.won || a.lost - b.lost || (b.mapsWon - b.mapsLost) - (a.mapsWon - a.mapsLost) || a.name.localeCompare(b.name));
  return {
    needed, matchesNeeded, matches: matches.length, maps: matches.reduce((sum, m) => sum + m.maps.length, 0), players: players.length, kills: players.reduce((sum, p) => sum + p.kills, 0),
    boards: [board('Performance', regular, p => p.performance ?? 0), board('K/D', regular, p => p.kd), board('Kills', players, p => p.kills), board('Kills per map', regular, p => p.killsPerMap), board('Assists', players, p => p.assists), board('Map MVPs', players, p => p.mvps)].filter(b => b.rows.length),
    awards, lineup, teams, pool: mapPool(matches),
  };
}
export type TournamentStats = ReturnType<typeof tournamentStats>;

// What each side was given before a match, or now for one that has not been played.
export function matchForecast(scene: Scene, match: { id: string; teamAId: string | null; teamBId: string | null; status: string }) {
  if (!match.teamAId || !match.teamBId) return null;
  const { ratings, forecasts } = rateTeams(scene);
  const past = forecasts.get(match.id);
  const [a, b] = past ? [past.a, past.b] : [match.teamAId, match.teamBId].map(id => {
    const { rating, rd } = ratings.get(id) ?? START;
    return { rating: Math.round(rating), rd: Math.round(rd) };
  });
  // Two teams nobody has seen play are 50 to 50, which is not worth saying.
  if (!past && (match.status === 'completed' || match.status === 'forfeit' || (a.rd >= START.rd && b.rd >= START.rd))) return null;
  return { a, b, chanceA: Math.round(winChance(a, b) * 100), played: Boolean(past) };
}

// Two players against each other: every number they share and every match where both played on opposite sides.
export function playerDuel(scene: Scene, a: string, b: string) {
  const meetings = scene.matches.flatMap(m => {
    const [x, y] = [a, b].map(id => m.lines.filter(l => l.playerId === id));
    if (!x.length || !y.length || x[0].teamId === y[0].teamId) return [];
    const [mine, theirs] = [tally(x, 1), tally(y, 1)];
    return [{ id: m.id, at: m.at, tournament: m.tournamentName, match: matchLabel(m), wonA: m.winnerId === x[0].teamId, a: { kills: mine.kills, deaths: mine.deaths, performance: mine.performance }, b: { kills: theirs.kills, deaths: theirs.deaths, performance: theirs.performance } }];
  });
  const ratings = ratingTable(scene, 'players');
  const side = (id: string) => {
    const lines = scene.matches.flatMap(m => m.lines.filter(l => l.playerId === id).map(line => ({ line, m })));
    const { name, teamName: team } = scene.players.get(id)!;
    return { id, name, teamName: team, rating: ratingOf(ratings, id), ...tally(lines.map(l => l.line), new Set(lines.map(l => l.m.id)).size), titles: titlesOfPlayer(scene, id).length };
  };
  return { a: side(a), b: side(b), meetings: meetings.reverse(), together: scene.matches.filter(m => { const [x, y] = [a, b].map(id => m.lines.find(l => l.playerId === id)); return x && y && x.teamId === y.teamId; }).length };
}
export type Duel = ReturnType<typeof playerDuel>;
