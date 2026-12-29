import { useEffect, useState } from 'react';
import { splitColors } from '../lib/team-colors';
import { PlayerAvatar } from '../components/ui';
import { MODES, type PlayerTotals } from '../../backend/features/player-rules';
import { Input, Select, type Option } from '../components/controls';
import { PerformanceNote, StatsTabs, two } from './stats-parts';
import { Heading, Nothing, panel, useLoad, Waiting } from './ui';
import type { PageProps } from './types';

type Column = 'kd' | 'killsPerMap' | 'kills' | 'deaths' | 'assists' | 'maps' | 'matches' | 'impact' | 'mvps' | 'performance';
const COLUMNS: [Column, string][] = [['performance', 'Performance'], ['kd', 'K/D'], ['impact', 'Impact per map'], ['killsPerMap', 'Kills per map'], ['kills', 'Kills'], ['deaths', 'Deaths'], ['assists', 'Assists'], ['maps', 'Maps'], ['matches', 'Matches'], ['mvps', 'Map MVPs']];
const SORTS: Column[] = ['performance', 'kd', 'impact', 'killsPerMap', 'kills', 'assists', 'mvps'];
const MAX_COMPARED = 5;
const shown = (p: PlayerTotals, key: Column) => (key === 'performance' ? two(p.performance) : p[key]);

function Compare({ players }: { players: PlayerTotals[] }) {
  const [ids, setIds] = useState<string[]>([]);
  const chosen = ids.flatMap(id => players.find(p => p.playerId === id) ?? []);
  const list = [...players].sort((a, b) => a.name.localeCompare(b.name));
  const best = (key: Column) => (key === 'deaths' ? Math.min : Math.max)(...chosen.map(p => p[key] ?? 0));
  return <>
    {ids.length < MAX_COMPARED && <Select className='mb-5 max-w-md' label={`Add a player (${ids.length} of ${MAX_COMPARED})`} value='' onChange={id => setIds([...ids, id])} options={[['', 'Choose a player'], ...list.filter(p => !ids.includes(p.playerId)).map(p => [p.playerId, p.teamName ? `${p.name}, ${p.teamName}` : p.name] as Option)]} />}
    {!chosen.length ? <Nothing>Choose two to five players. The best number in each row stands out.</Nothing> : (
      <div tabIndex={0} role='region' aria-label='Player comparison' className={`${panel} relative overflow-x-auto`}>
        <table className='w-full border-collapse text-center'>
          <thead><tr><td />{chosen.map(p => <th key={p.playerId} scope='col' className='min-w-28 px-3 py-4 text-fg'>{p.name}<button type='button' onClick={() => setIds(ids.filter(id => id !== p.playerId))} aria-label={`Remove ${p.name}`} className='mx-auto block min-h-11 px-2 text-sm font-normal text-muted underline'>Remove</button></th>)}</tr></thead>
          <tbody>{COLUMNS.map(([key, label]) => <tr key={key} className='border-t border-line'><th scope='row' className='px-4 py-3 text-start text-sm font-normal text-muted'>{label}</th>{chosen.map(p => <td key={p.playerId} className={`px-3 py-3 font-display text-lg tabular-nums ${chosen.length > 1 && p[key] === best(key) ? 'font-black text-fg' : 'text-muted'}`}>{shown(p, key)}{chosen.length > 1 && p[key] === best(key) && <span className='sr-only'> (best)</span>}</td>)}</tr>)}</tbody>
        </table>
      </div>
    )}
  </>;
}

export function PlayerStatsPage({ onNavigate }: PageProps) {
  const [mode, setMode] = useState('');
  const [tournament, setTournament] = useState('');
  const [minMaps, setMinMaps] = useState(1);
  const [search, setSearch] = useState('');
  const [tournaments, setTournaments] = useState<{ id: string; name: string }[]>([]);
  const [chosenSort, setSort] = useState<Column>('performance');
  const [view, setView] = useState<'table' | 'compare'>('table');
  const { data, failed, reload } = useLoad<{ players: PlayerTotals[]; tournaments: { id: string; name: string }[] }>(`/api/public/player-stats?${new URLSearchParams({ mode, tournament })}`);
  // Kept while the next answer loads, so the list does not vanish from under the reader.
  useEffect(() => { if (data) setTournaments(data.tournaments); }, [data]);
  // Performance needs both teams' numbers, so older results may not have it.
  const sort = chosenSort === 'performance' && data && !data.players.some(p => p.performance !== null) ? 'kd' : chosenSort;
  const term = search.trim().toLowerCase();
  const ranked = (data?.players ?? []).filter(p => p.maps >= minMaps).sort((a, b) => (b[sort] ?? 0) - (a[sort] ?? 0) || b.kills - a.kills).map((p, i) => ({ ...p, rank: i + 1 }));
  const rows = ranked.filter(p => !term || `${p.name} ${p.teamName}`.toLowerCase().includes(term));
  const best = term ? undefined : ranked[0];
  const sortLabel = COLUMNS.find(([k]) => k === sort)![1];
  const choice = (label: string, on: boolean, act: () => void) => <button key={label} type='button' aria-pressed={on} onClick={act} className='choice'>{label}</button>;
  return (
    <div>
      <Heading title='Player stats'>Kills, deaths and assists from every recorded match, by map mode.</Heading>
      <StatsTabs current='/player-stats' />
      <div role='group' aria-label='Show' className='choices mb-6'>{choice('Rankings', view === 'table', () => setView('table'))}{choice('Compare players', view === 'compare', () => setView('compare'))}</div>
      <div className='mb-6 grid grid-cols-2 gap-3 sm:flex sm:flex-wrap'>
        <Select plain className='col-span-2 sm:w-64' label='Tournament' value={tournament} onChange={setTournament} options={[['', 'All tournaments'], ...tournaments.map(t => [t.id, t.name] as Option)]} />
        <Select plain className='sm:w-48' label='Mode' value={mode} onChange={setMode} options={[['', 'All modes'], ...MODES.map(m => [m, m] as Option)]} />
        {view === 'table' && <><Select className='sm:w-48' label='Sort by' value={sort} onChange={v => setSort(v as Column)} options={COLUMNS.filter(([k]) => SORTS.includes(k))} />
          <Select className='sm:w-40' label='At least' value={String(minMaps)} onChange={v => setMinMaps(Number(v))} options={[1, 3, 5, 10, 20].map(n => [String(n), `${n} ${n === 1 ? 'map' : 'maps'}`])} />
          <Input className='sm:w-64' label='Player or team' type='search' value={search} onChange={setSearch} /></>}
      </div>
      {!data ? <Waiting failed={failed} onRetry={reload} />
        : !data.players.length ? <Nothing>No player stats yet. They appear here as admins record them after each match.</Nothing>
          : view === 'compare' ? <Compare players={data.players} />
            : !rows.length ? <Nothing>No players match these filters.</Nothing> : <>
            {best && ranked.length > 2 && <button type='button' onClick={() => onNavigate(`/players/${best.playerId}`)} style={{ background: splitColors(best.teamName || best.name, 115, 62) }} className='mb-4 flex w-full flex-wrap items-end justify-between gap-4 p-6 text-start text-white sm:p-8'><span className='min-w-0'><span className='font-semibold'>Top player</span><b className='mt-1 block font-display text-3xl leading-tight font-black wrap-anywhere sm:text-5xl'>{best.name}</b><span className='mt-1 block font-semibold'>{best.teamName || 'Free agent'}</span></span><span><b className='block font-display text-4xl font-black tabular-nums sm:text-6xl'>{shown(best, sort)}</b><span className='font-semibold'>{sortLabel}</span></span></button>}
            <div tabIndex={0} role='region' aria-label='Player rankings' className={`${panel} relative overflow-x-auto`}>
              <table className='w-full border-collapse text-end tabular-nums'>
                <thead><tr className='text-sm text-muted'><th scope='col' className='px-3 py-3 text-start font-semibold sm:px-5'>Player</th>{COLUMNS.map(([k, v]) => <th key={k} scope='col' aria-sort={k === sort ? 'descending' : undefined} className={`px-3 py-3 font-semibold whitespace-nowrap ${k === sort ? 'text-fg' : ''}`}>{v}</th>)}</tr></thead>
                <tbody>{rows.map(p => <tr key={p.playerId} className='border-t border-line'>
                  <th scope='row' className='px-3 py-2 text-start sm:px-5'><button type='button' onClick={() => onNavigate(`/players/${p.playerId}`)} className='flex min-h-11 items-center gap-3 text-start'><span className='w-6 font-display text-muted'>{p.rank}</span><span className='hidden sm:block'><PlayerAvatar player={{ inGameName: p.name } as any} /></span><span className='max-w-32 min-w-0 sm:max-w-60'><b className='block truncate text-fg'>{p.name}</b><span className='block truncate text-sm font-normal text-muted'>{p.teamName || 'Free agent'}</span></span></button></th>
                  {COLUMNS.map(([k]) => <td key={k} className={`px-3 py-2 ${k === sort ? 'font-display text-lg font-bold text-fg' : 'text-muted'}`}>{shown(p, k)}</td>)}
                </tr>)}</tbody>
              </table>
            </div>
            <p className='mt-3 text-sm text-muted'>Impact is kills, plus half of assists, minus half of deaths.</p><PerformanceNote /></>}
    </div>
  );
}
