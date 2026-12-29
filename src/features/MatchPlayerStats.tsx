import { Input, Select } from '../components/controls';
import { useState, type FormEvent, type ReactNode } from 'react';
import { api } from '../lib/api';
import { versusColors } from '../lib/team-colors';
import { Link } from '../lib/router';
import { performances } from '../../backend/features/player-rules';
import { groupBy, PerformanceNote } from './stats-parts';
import { MAP_SCORE_LIMITS, MODES, playerTotals, type StatLine } from '../../backend/features/player-rules';
import { DEFAULT_POOLS, MODE_ORDER, type Mode } from '../../backend/features/pick-ban-rules';
import { Choices } from '../components/ui';
import { panel, primaryButton } from './ui';
import type { PublicMatch } from './types';

export type MatchStat = StatLine & { playerId: string; matchId: string; teamId: string; mode: string; name: string; mapNumber: number; score: number | null; damage: number | null; objective: number | null; mvp: boolean };
export type MatchMap = { number: number; mode: string; map: string; scoreA: number; scoreB: number };
type Roster = { id: string; inGameName: string }[];
const FIELDS = ['maps', 'kills', 'deaths', 'assists'] as const;

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

export function MatchPlayerStats({ match: m, stats, maps }: { match: PublicMatch; stats: MatchStat[]; maps: MatchMap[] }) {
  const [shown, setShown] = useState('');
  if (!stats.length) return null;
  const recorded = maps.filter(x => stats.some(s => s.mapNumber === x.number));
  const number = recorded.some(x => String(x.number) === shown) ? Number(shown) : 0;
  const lines = number ? stats.filter(s => s.mapNumber === number) : stats;
  // Both teams are measured together, one map at a time.
  const performance = new Map([...groupBy(lines, l => `${l.mapNumber} ${l.mode}`).values()].flatMap(list => performances(list).map((value, i) => [list[i], value] as const)));
  const total = (own: MatchStat[], key: 'score' | 'damage' | 'objective') => own.reduce((sum, l) => sum + (l[key] ?? 0), 0);
  const average = (own: MatchStat[]) => {
    const known = own.filter(l => performance.get(l) != null);
    return known.length ? (known.reduce((sum, l) => sum + performance.get(l)! * l.maps, 0) / known.reduce((sum, l) => sum + l.maps, 0)).toFixed(2) : '–';
  };
  const has = (key: 'score' | 'damage' | 'objective') => lines.some(l => l[key] !== null);
  const judged = [...performance.values()].some(v => v !== null);
  const columns: { head: string; title: string; cell: (own: MatchStat[], t: { kills: number; deaths: number; assists: number; kd: number }) => string | number; strong?: boolean }[] = [
    ...(judged ? [{ head: 'PERF', title: 'Performance, where 1.00 is average', cell: average, strong: true }] : []),
    { head: 'K', title: 'Kills', cell: (_, t) => t.kills }, { head: 'D', title: 'Deaths', cell: (_, t) => t.deaths }, { head: 'A', title: 'Assists', cell: (_, t) => t.assists },
    { head: 'K/D', title: 'Kills for each death', cell: (_, t) => t.kd.toFixed(2) },
    ...(has('damage') ? [{ head: 'DMG', title: 'Damage', cell: (own: MatchStat[]) => total(own, 'damage') || '–' }] : []),
    ...(has('objective') ? [{ head: 'OBJ', title: 'Time on the objective', cell: (own: MatchStat[]) => (total(own, 'objective') ? clock(total(own, 'objective')) : '–') }] : []),
    ...(has('score') ? [{ head: 'PTS', title: 'Score in the game', cell: (own: MatchStat[]) => total(own, 'score') || '–' }] : []),
  ];
  const table = (teamId: string | null, teamName: string) => {
    const own = lines.filter(s => s.teamId === teamId);
    const of = (playerId: string) => own.filter(l => l.playerId === playerId);
    const rows = playerTotals(own.map(s => ({ ...s, teamName }))).sort((a, b) => (judged ? Number(average(of(b.playerId))) - Number(average(of(a.playerId))) : 0) || b.kills - a.kills);
    const sum = (key: 'kills' | 'deaths' | 'assists') => rows.reduce((n, r) => n + r[key], 0);
    const all = { kills: sum('kills'), deaths: sum('deaths'), assists: sum('assists'), kd: sum('kills') / Math.max(sum('deaths'), 1) };
    const cells = (list: MatchStat[], t: typeof all) => columns.map(c => <td key={c.head} className={`px-1 whitespace-nowrap sm:px-2 ${c.strong ? 'font-bold' : ''}`}>{c.cell(list, t)}</td>);
    return rows.length > 0 && <div tabIndex={0} role='region' aria-label={teamName} className={`${panel} relative min-w-0 overflow-x-auto p-3 sm:p-5`}><table className='w-full text-end tabular-nums'>
      <caption className='mb-2 text-start font-display font-bold text-fg'>{teamName}</caption>
      <thead><tr className='text-sm text-muted'><th scope='col' className='py-2 text-start font-semibold'>Player</th>{columns.map(c => <th key={c.head} scope='col' className='px-1 font-semibold sm:px-2'><abbr title={c.title} className='no-underline'>{c.head}</abbr></th>)}</tr></thead>
      <tbody>{rows.map(r => <tr key={r.playerId} className='border-t border-line text-fg'><th scope='row' className='py-1 text-start'><Link to={`/players/${r.playerId}`} className='flex min-h-11 items-center gap-2 hover:underline'><span className='max-w-32 truncate'>{r.name}</span>{r.mvps > 0 && <span className='shrink-0 text-sm text-ok'>MVP{r.mvps > 1 && ` × ${r.mvps}`}</span>}</Link></th>{cells(of(r.playerId), r)}</tr>)}</tbody>
      <tfoot><tr className='border-t-2 border-line text-muted'><th scope='row' className='py-3 text-start font-semibold'>Whole team</th>{cells(own, all)}</tr></tfoot>
    </table></div>;
  };
  return <section className='mb-6'><h2 className='mb-2 font-display text-lg font-bold text-fg'>Player stats</h2>
    {recorded.length > 1 && <div className='mb-4'><Choices label='Show stats for' value={number ? String(number) : ''} onChange={setShown} options={[['', 'Whole match'], ...recorded.map(x => [String(x.number), x.map || `Map ${x.number}`] as [string, string])]} /></div>}
    <div className='grid gap-4 xl:grid-cols-2'>{table(m.teamAId, m.teamAName)}{table(m.teamBId, m.teamBName)}</div>
    {judged && <PerformanceNote />}</section>;
}

export function MapByMap({ match: m, maps }: { match: PublicMatch; maps: MatchMap[] }) {
  return <section className='mb-6'><h2 className='mb-2 text-lg font-display font-bold text-fg'>Map by map</h2><ol style={versusColors(m.teamAName, m.teamBName)} className='mode-scores'>{maps.map(x => (
    <li key={x.number} className='mode-score'><strong className={x.scoreA > x.scoreB ? '' : 'text-muted'}>{x.scoreA}</strong><span className='mode'><span>{x.map || `Map ${x.number}`}<span className='block text-sm font-normal'>{x.mode}</span></span></span><strong className={x.scoreB > x.scoreA ? '' : 'text-muted'}>{x.scoreB}</strong></li>
  ))}</ol></section>;
}

const MAP_FIELDS = [['score', 'Score', 99999], ['kills', 'Kills', 500], ['deaths', 'Deaths', 500], ['assists', 'Assists', 500], ['damage', 'Damage', 99999], ['objective', 'Objective', 999]] as const;
const ANOTHER = 'another';
type FormProps = { match: PublicMatch; maps: MatchMap[]; games: { game: number; mode: string; map: string }[]; rosters: Roster; stats: MatchStat[]; onSaved: () => void };

function PlayerInputs({ players, fields, valueOf, extra }: { players: { id: string; name: string }[]; fields: readonly (readonly [string, string, number])[]; valueOf: (playerId: string, field: string) => number | null | undefined; extra?: { label: string; cell: (playerId: string, name: string) => ReactNode } }) {
  return (
    <div className='relative overflow-x-auto'><table className='w-full'>
      <thead><tr className='text-start text-sm text-muted'><th scope='col' className='font-semibold'>Player</th>{fields.map(([key, label]) => <th key={key} scope='col' className='px-1 font-semibold'>{label}</th>)}{extra && <th scope='col' className='px-1 font-semibold'>{extra.label}</th>}</tr></thead>
      <tbody>{players.map(p => <tr key={p.id}><th scope='row' className='max-w-28 truncate py-1 pe-2 text-start text-fg'>{p.name}</th>{fields.map(([key, label, max]) => <td key={key} className='p-1'><input name={`${p.id}-${key}`} aria-label={`${p.name} ${label.toLowerCase()}`} type='number' inputMode='numeric' min={0} max={max} defaultValue={valueOf(p.id, key) ?? ''} className='control min-w-16 px-2 text-center' /></td>)}{extra && <td className='p-1 text-center'>{extra.cell(p.id, p.name)}</td>}</tr>)}</tbody>
    </table></div>
  );
}

const readRows = (form: FormData, players: { id: string }[], keys: readonly string[]) => players.map(p => ({ playerId: p.id, ...Object.fromEntries(keys.map(k => [k, form.get(`${p.id}-${k}`)])) }));
const everyone = (rosters: Roster, saved: MatchStat[]) => [...rosters.map(p => ({ id: p.id, name: p.inGameName })), ...saved.filter(s => !rosters.some(p => p.id === s.playerId)).map(s => ({ id: s.playerId, name: s.name }))];

function useSave(url: string, onSaved: () => void) {
  const [message, setMessage] = useState('');
  const save = async (body: unknown, done: string) => {
    try {
      await api.put(url, body);
      setMessage(done);
      onSaved();
    } catch (err) {
      setMessage((err as Error).message);
    }
  };
  return { message, save };
}

function MapForm({ match, number, maps, games, rosters, stats, onSaved }: FormProps & { number: number }) {
  const saved = maps.find(m => m.number === number);
  // The maps the two teams picked are filled in already.
  const picked = games.find(g => g.game === number);
  const [mode, setMode] = useState(saved?.mode ?? picked?.mode ?? MODE_ORDER[5][(number - 1) % 5]);
  const pool = DEFAULT_POOLS[mode as Mode];
  const start = saved?.map ?? picked?.map ?? '';
  const [choice, setChoice] = useState(start && !pool.includes(start) ? ANOTHER : start);
  const [other, setOther] = useState(choice === ANOTHER ? start : '');
  const lines = stats.filter(s => s.mapNumber === number);
  const { message, save } = useSave(`/api/admin/matches/${match.id}/maps/${number}`, onSaved);
  const fields = MAP_FIELDS.filter(([key]) => key !== 'objective' || mode !== 'Search and Destroy');
  const players = everyone(rosters, lines);
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    save({ mode, map: choice === ANOTHER ? other : choice, scoreA: form.get('scoreA'), scoreB: form.get('scoreB'), mvp: form.get('mvp'), rows: readRows(form, players, fields.map(([key]) => key)) }, `Map ${number} saved.`);
  };
  return (
    <form onSubmit={submit} className='mt-4 space-y-4'>
      <div className='grid gap-4 sm:grid-cols-2'>
        <Select label='Mode' value={mode} onChange={v => { setMode(v as Mode); setChoice(''); }} options={MODES.map(m => [m, m])} />
        <Select label='Map' value={choice} onChange={setChoice} options={[['', 'Not recorded'], ...pool.map(m => [m, m] as [string, string]), [ANOTHER, 'Another map']]} />
        {choice === ANOTHER && <Input label='Name of the map' maxLength={40} required value={other} onChange={setOther} className='sm:col-span-2' />}
        <Input label={`${match.teamAName}, score on this map`} name='scoreA' type='number' min={0} max={MAP_SCORE_LIMITS[mode]} defaultValue={saved?.scoreA ?? ''} />
        <Input label={`${match.teamBName}, score on this map`} name='scoreB' type='number' min={0} max={MAP_SCORE_LIMITS[mode]} defaultValue={saved?.scoreB ?? ''} />
      </div>
      <p className='text-sm text-muted'>Copy the end screen. Leave a player empty if they did not play this map, and leave out any number you do not have. Objective time is in seconds.</p>
      <PlayerInputs players={players} fields={fields} valueOf={(id, key) => lines.find(l => l.playerId === id)?.[key as (typeof MAP_FIELDS)[number][0]]} extra={{ label: 'MVP', cell: (id, name) => <input type='radio' name='mvp' value={id} aria-label={`${name} was the MVP`} defaultChecked={lines.some(l => l.playerId === id && l.mvp)} className='h-6 w-6' /> }} />
      <button className={primaryButton}>Save map {number}</button>{message && <p role='status' className='text-fg'>{message}</p>}
    </form>
  );
}

function TotalForm({ match, mode, rosters, stats, onSaved }: FormProps & { mode: string }) {
  const lines = stats.filter(s => s.mode === mode && !s.mapNumber);
  const players = everyone(rosters, lines);
  const { message, save } = useSave(`/api/admin/matches/${match.id}/player-stats`, onSaved);
  const fields = FIELDS.map(f => [f, f[0].toUpperCase() + f.slice(1), f === 'maps' ? 5 : 500] as const);
  return (
    <form onSubmit={e => { e.preventDefault(); save({ mode, rows: readRows(new FormData(e.currentTarget), players, FIELDS) }, `${mode} stats saved.`); }} className='mt-3'>
      <p className='mb-3 text-sm text-muted'>Add up every map of this mode in the match. Leave a player empty if they did not play. Totals do not count for records on one map.</p>
      <PlayerInputs players={players} fields={fields} valueOf={(id, key) => lines.find(l => l.playerId === id)?.[key as (typeof FIELDS)[number]]} />
      <button className={`${primaryButton} mt-3`}>Save {mode} stats</button>{message && <p role='status' className='mt-2 text-fg'>{message}</p>}
    </form>
  );
}

export function PlayerStatsForm(props: FormProps) {
  const [what, setWhat] = useState('1');
  const numbers = Array.from({ length: Math.min(props.match.bestOf, 7) }, (_, i) => String(i + 1));
  return (
    <details className={`${panel} mb-6 p-4`}><summary className='min-h-8 font-semibold text-fg'>Enter player stats (admin only)</summary>
      <Select label='What to enter' className='mt-3 max-w-xs' value={what} onChange={setWhat} options={[...numbers.map(n => [n, `Map ${n}`] as [string, string]), ...MODES.map(m => [m, `${m}, one total`] as [string, string])]} />
      {numbers.includes(what) ? <MapForm key={what} {...props} number={Number(what)} /> : <TotalForm key={what} {...props} mode={what} />}
    </details>
  );
}
