import { useSearch } from '../lib/router';
import { Select, type Option } from '../components/controls';
import { Block, Board, Figures, formatMonth, MapPool, MonthBars, StatsTabs } from './stats-parts';
import { ratedRows, reportFigures, type Report } from './StatsPage';
import { Heading, Nothing, useLoad, Waiting } from './ui';

export function ReportPage() {
  const [month, setMonth] = useSearch('month');
  const [region, setRegion] = useSearch('region');
  const { data, failed, reload } = useLoad<Report>(`/api/public/report?${new URLSearchParams({ month, region })}`);
  const cell = 'px-3 py-3 text-end';
  return (
    <div>
      <Heading title='Monthly report'>One month of African CODM on Gamersify in numbers.</Heading>
      <StatsTabs current='/report' />
      {!data ? <Waiting failed={failed} onRetry={reload} /> : !data.now ? <Nothing>{region ? 'No team from this region has played yet.' : 'The first report appears after the first match is played.'}</Nothing> : <div className='space-y-6'>
        <div className='flex flex-wrap items-end justify-between gap-4'>
          <h2 className='font-display text-2xl font-bold sm:text-3xl'>{formatMonth(data.month)}</h2>
          <div className='flex w-full flex-wrap gap-4 sm:w-auto'>{(data.areas.length > 1 || region) && <Select className='w-full sm:w-52' label='Region' value={region} onChange={setRegion} options={[['', 'All regions'], ...data.areas.map(a => [a, a] as Option)]} />}
          <Select className='w-full sm:w-52' label='Month' value={data.month} onChange={setMonth} options={[...data.months].reverse().map(m => [m.month, formatMonth(m.month)] as Option)} /></div>
        </div>
        {data.unfinished && <p className='text-muted'>This month is not over, so its numbers can still change.</p>}
        <Figures items={reportFigures(data)} />
        <Block title='Matches by month'><MonthBars months={data.months} selected={data.month} /></Block>
        <Block title='Most played maps' note='How often each map was picked within its mode'><MapPool pool={data.modes} /></Block>
        <div className='grid gap-6 lg:grid-cols-2'>
          <Block title='Top-rated teams' note='At the end of the month'><Board rows={ratedRows(data.topTeams, '/teams')} /></Block>
          <Block title='Top-rated players' note='At the end of the month'><Board rows={ratedRows(data.topPlayers, '/players')} /></Block>
        </div>
        {data.regions.length > 0 && <Block title='By region' note='A match between two regions counts in both.'>
          <div tabIndex={0} role='region' aria-label='By region' className='relative overflow-x-auto'><table className='standings'>
            <thead><tr><th scope='col' className='stay'>Region</th>{['Matches', 'Maps', 'Teams', 'Players with stats'].map(h => <th key={h} scope='col' className={cell}>{h}</th>)}</tr></thead>
            <tbody>{data.regions.map(r => <tr key={r.region}><th scope='row' className='stay'>{r.region || 'Not given'}</th><td className={cell}>{r.matches}</td><td className={cell}>{r.maps}</td><td className={cell}>{r.teams}</td><td className={cell}>{r.players}</td></tr>)}</tbody>
          </table></div>
        </Block>}
        {data.countries.length > 0 && <Block title='Countries' note='Where the players with stats this month come from'><ul className='grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3'>{data.countries.map(c => <li key={c.country} className='flex justify-between gap-3 border-b border-line py-2'><span className='truncate'>{c.country}</span><b className='tabular-nums'>{c.players}</b></li>)}</ul></Block>}
        <Block title='Every month'>
          <div tabIndex={0} role='region' aria-label='Every month' className='relative overflow-x-auto'><table className='standings'>
            <thead><tr><th scope='col' className='stay'>Month</th>{['Matches', 'Maps', 'Teams', 'Players with stats', 'Tournaments'].map(h => <th key={h} scope='col' className={cell}>{h}</th>)}</tr></thead>
            <tbody>{[...data.months].reverse().map(m => <tr key={m.month}><th scope='row' className='stay whitespace-nowrap'>{formatMonth(m.month)}</th>{[m.matches, m.maps, m.teams, m.players, m.tournaments].map((n, i) => <td key={i} className={cell}>{n}</td>)}</tr>)}</tbody>
          </table></div>
        </Block>
        <details className='fold'><summary>How it is counted</summary><p className='max-w-[65ch] px-5 pt-1 pb-6 text-muted'>A month follows UTC time. Only finished matches between two teams count, and forfeits do not. A player is counted when their stats were recorded for a match that month.</p></details>
      </div>}
    </div>
  );
}
