import { Link } from '../lib/router';
import type { MonthRow, RatedName, RecordRow } from '../../backend/features/scene-stats';
import type { PoolRow } from '../../backend/features/scene';
import { Block, Board, Figures, formatMonth, MapPool, MonthBars, RECORDS, recordRows, StatsTabs } from './stats-parts';
import { Heading, Nothing, panel, useLoad, Waiting } from './ui';

export type Report = {
  month: string; months: MonthRow[]; unfinished: boolean; now: MonthRow | null; before: MonthRow | null; modes: PoolRow[];
  regions: { region: string; matches: number; maps: number; teams: number; players: number }[]; countries: { country: string; players: number }[];
  areas: string[]; hosts: { host: string; tournaments: number; matches: number }[]; topTeams: RatedName[]; topPlayers: RatedName[]; records: { key: string; rows: RecordRow[] }[];
};

export const ratedRows = (rows: RatedName[], path: string) => rows.map(r => ({ key: r.id, rank: rows.findIndex(x => x.score === r.score) + 1, name: r.name, note: [`${r.played} ${r.played === 1 ? 'match' : 'matches'}`, `${r.maps} ${r.maps === 1 ? 'map' : 'maps'}`, r.provisional && 'provisional'].filter(Boolean).join(', '), change: r.change, value: r.score, to: `${path}/${r.id}` }));

export function reportFigures({ now, before }: Report) {
  const change = (key: Exclude<keyof MonthRow, 'month'>) => {
    if (!now || !before) return undefined;
    const difference = now[key] - before[key];
    return difference ? `${difference > 0 ? '+' : '−'}${Math.abs(difference)} on the month before` : 'Same as the month before';
  };
  if (!now) return [];
  return ([['Matches', 'matches'], ['Maps', 'maps'], ['Teams', 'teams'], ['Players with stats', 'players'], ['Tournaments', 'tournaments']] as const).map(([label, key]) => ({ label, value: now[key], change: change(key) }));
}

const EXPLORE = [
  ['/ratings', 'Ratings', 'How strong each team and player is, worked out from results.'],
  ['/rivalries', 'Rivalries', 'Closest duels, revenge wins and one-sided series.'],
  ['/records', 'Records', 'The best maps, longest streaks and biggest upsets.'],
  ['/year-in-review', 'Year in review', 'One team’s or player’s year, ready to share.'],
  ['/player-stats', 'Player stats', 'Kills, deaths and K/D by map mode.'],
  ['/head-to-head', 'Head to head', 'Two players side by side, and every match they faced each other.'],
  ['/news', 'Transfer news', 'Who joined and who left.'],
  ['/compare', 'Compare teams', 'Two teams side by side, and every time they met.'],
];

export function StatsPage() {
  const { data, failed, reload } = useLoad<Report>('/api/public/report');
  return (
    <div>
      <Heading title='Stats'>What is happening across every Gamersify team tournament.</Heading>
      <StatsTabs current='/stats' />
      {!data ? <Waiting failed={failed} onRetry={reload} /> : <div className='space-y-6'>
        {!data.now ? <Nothing>Stats fill in as match results are saved.</Nothing> : <>
          <section><h2 className='mb-3 font-display text-2xl font-bold'>{formatMonth(data.month)}</h2><Figures items={reportFigures(data)} /></section>
          <div className='grid gap-6 lg:grid-cols-2'>
            <Block title='Top teams' to='/ratings' action='All ratings'><Board rows={ratedRows(data.topTeams.slice(0, 5), '/teams')} /></Block>
            <Block title='Top players' to='/ratings?show=players' action='All ratings'><Board rows={ratedRows(data.topPlayers.slice(0, 5), '/players')} /></Block>
          </div>
          {data.modes[0] && <Figures items={[{ label: 'Most played mode', value: data.modes[0].mode, change: `${data.modes[0].share}% of maps` }, ...(data.modes[0].maps[0] ? [{ label: `Most played map in ${data.modes[0].mode}`, value: data.modes[0].maps[0].map, change: `${data.modes[0].maps[0].played} ${data.modes[0].maps[0].played === 1 ? 'map' : 'maps'}` }] : [])]} />}
          <Block title='Most played maps' note='How often each map was picked within its mode this month'><MapPool pool={data.modes} /></Block>
          {data.records.length > 0 && <section>
            <div className='mb-3 flex flex-wrap items-baseline justify-between gap-x-4'><h2 className='font-display text-2xl font-bold'>All-time records</h2><Link to='/records' className='text-link'>All records</Link></div>
            <div className='grid gap-3 sm:grid-cols-2 lg:grid-cols-4'>{data.records.slice(0, 8).map(r => { const [best] = recordRows(r); return (
              <Link key={r.key} to={best.to} className='card-link flex min-w-0 flex-col justify-between gap-4'><span className='text-sm text-muted'>{RECORDS[r.key].title}</span><span className='min-w-0'><b className='block font-display text-3xl font-black text-fg tabular-nums'>{best.value}</b><span className='block truncate font-semibold text-fg'>{best.name}</span></span></Link>
            ); })}</div>
          </section>}
          <Block title='Matches by month' note='Choose a month to read its report'><MonthBars months={data.months} selected={data.month} /></Block>
          <Block title='Who runs the tournaments' note='All results so far'><ul className='grid gap-x-8 sm:grid-cols-2'>{data.hosts.map(h => <li key={h.host} className='flex justify-between gap-3 border-b border-line py-2'><b className='truncate'>{h.host || 'Gamersify Africa'}</b><span className='shrink-0 text-muted'>{`${h.tournaments} ${h.tournaments === 1 ? 'tournament' : 'tournaments'}`}, {`${h.matches} ${h.matches === 1 ? 'match' : 'matches'}`}</span></li>)}</ul></Block>
        </>}
        <section><h2 className='mb-3 font-display text-2xl font-bold'>More stats</h2><ul className={`${panel} grid sm:grid-cols-2`}>{EXPLORE.map(([to, title, text]) => <li key={to}><Link to={to} className='row-link h-full px-5'><span><b className='block text-fg'>{title}</b><span className='text-sm text-muted'>{text}</span></span></Link></li>)}</ul></section>
      </div>}
    </div>
  );
}
