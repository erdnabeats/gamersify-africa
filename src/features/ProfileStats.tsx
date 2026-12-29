import { Link } from '../lib/router';
import type { PlayerProfile, TeamProfile, TournamentStats } from '../../backend/features/scene-stats';
import { Facts } from '../components/page-parts';
import { SectionHead } from '../components/ui';
import { Block, Board, formatShort, MapPool, Meter, RatingLine } from './stats-parts';
import { useLoad } from './ui';

const percent = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0);

function Rating({ rating, history }: Pick<PlayerProfile, 'rating' | 'history'>) {
  if (!rating) return null;
  return (
    <Block title='Rating' to='/ratings' action='How ratings work'>
      <p className='mb-4 flex flex-wrap items-baseline gap-x-3'><b className='font-display text-4xl font-black text-fg tabular-nums'>{rating.rating}</b><span className='text-muted'>± {rating.rd}, place {rating.rank}{rating.provisional && ', provisional'}</span></p>
      <RatingLine points={history} />
    </Block>
  );
}

const th = 'px-3 py-2 text-end';

export function PlayerNumbers({ data }: { data: PlayerProfile }) {
  if (!data.totals.maps) return null;
  const { totals, best } = data;
  const bests = ([['Most kills', best.kills], ['Best K/D', best.kd], ['Most damage', best.damage], ['Most assists', best.assists]] as const).flatMap(([label, b]) => (b ? [{ label, ...b }] : []));
  return (
    <div className='space-y-6'>
      <SectionHead title='Player stats' to='/player-stats' action='All player stats' />
      <Facts items={[['K/D', totals.kd], ['Kills', totals.kills], ['Deaths', totals.deaths], ['Assists', totals.assists], ['Kills per map', totals.killsPerMap], ['Impact per map', totals.impact], ['Maps', totals.maps], ...(totals.mvps ? [['Map MVPs', totals.mvps] as [string, number]] : []), ...(totals.damagePerMap ? [['Damage per map', totals.damagePerMap] as [string, number]] : [])]} />
      <p className='text-sm text-muted'>Impact is kills, plus half of assists, minus half of deaths.</p>
      <div className='grid gap-6 lg:grid-cols-2'>
        <Rating rating={data.rating} history={data.history} />
        {data.places.length > 0 && <Block title='In the top 10 for'><ul className='divide-y divide-line'>{data.places.map(p => <li key={p.label} className='flex justify-between gap-3 py-2'><span>{p.label}</span><span className='text-muted'><b className='text-fg'>{p.rank}</b> of {p.of}</span></li>)}</ul></Block>}
        {bests.length > 0 && <Block title='Best on one map'><ul className='-mx-3 divide-y divide-line'>{bests.map(b => <li key={b.label}><Link to={`/matches/${b.matchId}`} className='row-link grid-cols-[minmax(0,1fr)_auto]'><span className='min-w-0'><b className='block'>{b.label}</b><span className='block truncate text-sm text-muted'>{b.map}, {b.match}</span></span><b className='font-display text-xl tabular-nums'>{b.value}</b></Link></li>)}</ul></Block>}
        <Block title='By mode'><div tabIndex={0} role='region' aria-label='By mode' className='relative overflow-x-auto'><table className='w-full tabular-nums'>
          <thead><tr className='text-sm text-muted'><th scope='col' className='py-2 text-start'>Mode</th>{['K/D', 'Kills per map', 'Maps'].map(h => <th key={h} scope='col' className={th}>{h}</th>)}</tr></thead>
          <tbody>{data.modes.map(m => <tr key={m.mode} className='border-t border-line'><th scope='row' className='py-2 text-start'>{m.mode}</th><td className={th}><b>{m.kd}</b></td><td className={th}>{m.killsPerMap}</td><td className={th}>{m.maps}</td></tr>)}</tbody>
        </table></div></Block>
        {data.maps.length > 0 && <Block title='By map'><ul className='divide-y divide-line'>{data.maps.slice(0, 8).map(m => <li key={`${m.mode}${m.map}`} className='flex items-center justify-between gap-3 py-2'><span className='min-w-0'><b className='block truncate'>{m.map}</b><span className='text-sm text-muted'>{m.mode}</span></span><span className='text-end'><b className='block tabular-nums'>{m.kd} K/D</b><span className='text-sm text-muted'>{m.maps} {m.maps === 1 ? 'map' : 'maps'}</span></span></li>)}</ul></Block>}
        {data.teammates.length > 0 && <Block title='Most matches with'><ul className='-mx-3 divide-y divide-line'>{data.teammates.map(t => <li key={t.id}><Link to={`/players/${t.id}`} className='row-link grid-cols-[minmax(0,1fr)_auto]'><b className='truncate'>{t.name}</b><span className='text-sm text-muted'>{t.won} of {t.matches} won</span></Link></li>)}</ul></Block>}
      </div>
      <Block title='Match by match'><div tabIndex={0} role='region' aria-label='Match by match' className='relative overflow-x-auto'><table className='w-full tabular-nums'>
        <thead><tr className='text-sm text-muted'><th scope='col' className='py-2 text-start'>Opponent</th>{['Result', 'Kills', 'Deaths', 'K/D'].map(h => <th key={h} scope='col' className={th}>{h}</th>)}</tr></thead>
        <tbody>{data.recent.map(m => <tr key={m.matchId} className='border-t border-line'><th scope='row' className='min-w-40 py-1 text-start font-normal'><Link to={`/matches/${m.matchId}`} className='block py-1 hover:underline'><b className='block'>{m.opponent}</b><span className='text-sm text-muted'>{formatShort(m.at)}</span></Link></th><td className={`${th} whitespace-nowrap font-semibold ${m.won ? 'text-ok' : 'text-muted'}`}>{m.won ? 'Won' : 'Lost'} {m.score}</td><td className={th}>{m.kills}</td><td className={th}>{m.deaths}</td><td className={th}><b>{m.kd}</b></td></tr>)}</tbody>
      </table></div></Block>
      <Titles titles={data.titles} />
    </div>
  );
}

function Titles({ titles }: Pick<PlayerProfile, 'titles'>) {
  if (!titles.length) return null;
  return <Block title='Titles'><ul className='-mx-3 divide-y divide-line'>{titles.map(t => <li key={t.tournamentId}><Link to={`/tournaments/${t.tournamentId}`} className='row-link grid-cols-[minmax(0,1fr)_auto]'><b className='truncate'>{t.tournamentName}</b><span className='text-sm text-muted'>{formatShort(t.at)}</span></Link></li>)}</ul></Block>;
}

export function PlayerStats({ id }: { id: string }) {
  const { data } = useLoad<PlayerProfile>(`/api/public/players/${encodeURIComponent(id)}/profile`);
  return data && <PlayerNumbers data={data} />;
}

export function TeamNumbers({ data }: { data: TeamProfile }) {
  if (!data.played) return null;
  return (
    <div className='space-y-6'>
      <SectionHead title='Team stats' to='/stats' action='All stats' />
      <Facts items={[['Win streak now', data.streak], ['Longest win streak', data.bestStreak], ['Maps won', `${data.mapsWon} of ${data.mapsPlayed}`], ['Map win rate', `${percent(data.mapsWon, data.mapsPlayed)}%`], ['Titles', data.titles.length]]} />
      <div className='grid gap-6 lg:grid-cols-2'>
        <Rating rating={data.rating} history={data.history} />
        {data.maps.length > 0 && <Block title='Win rate by map'><ul className='space-y-4'>{data.maps.slice(0, 8).map(m => <li key={`${m.mode}${m.map}`}><div className='flex items-baseline justify-between gap-3'><span className='min-w-0 truncate'><b>{m.map}</b> <span className='text-sm text-muted'>{m.mode}</span></span><span className='shrink-0 text-sm text-muted'>{m.won} of {m.played}</span></div><Meter share={percent(m.won, m.played)} /></li>)}</ul></Block>}
        {data.leaders.length > 0 && <Block title='Players' note='Ordered by impact per map: kills, plus half of assists, minus half of deaths'><div tabIndex={0} role='region' aria-label='Players' className='relative overflow-x-auto'><table className='w-full tabular-nums'>
          <thead><tr className='text-sm text-muted'><th scope='col' className='py-2 text-start'>Player</th>{['Impact', 'K/D', 'Kills', 'Maps'].map(h => <th key={h} scope='col' className={th}>{h}</th>)}</tr></thead>
          <tbody>{data.leaders.map(p => <tr key={p.playerId} className='border-t border-line'><th scope='row' className='text-start'><Link to={`/players/${p.playerId}`} className='flex min-h-11 items-center whitespace-nowrap hover:underline'>{p.name}</Link></th><td className={th}><b>{p.impact}</b></td><td className={th}>{p.kd}</td><td className={th}>{p.kills}</td><td className={th}>{p.maps}</td></tr>)}</tbody>
        </table></div></Block>}
        {data.rivals.length > 0 && <Block title='Played most against' to='/rivalries' action='All rivalries'><ul className='-mx-3 divide-y divide-line'>{data.rivals.map(r => <li key={r.id}><Link to={`/teams/${r.id}`} className='row-link grid-cols-[minmax(0,1fr)_auto]'><b className='truncate'>{r.name}</b><span className='text-sm text-muted'>{r.won} of {r.played} won</span></Link></li>)}</ul></Block>}
        <Titles titles={data.titles} />
      </div>
    </div>
  );
}

export function TeamStats({ id }: { id: string }) {
  const { data } = useLoad<TeamProfile>(`/api/public/teams/${encodeURIComponent(id)}/profile`);
  return data && <TeamNumbers data={data} />;
}

export function TournamentNumbers({ id }: { id: string }) {
  const { data } = useLoad<TournamentStats>(`/api/public/tournaments/${encodeURIComponent(id)}/stats`);
  if (!data?.matches) return null;
  const [star] = data.best;
  return (
    <section>
      <SectionHead title='Tournament stats' to='/player-stats' action='All player stats' />
      <div className='space-y-6'>
        <Facts items={[['Matches played', data.matches], ['Maps played', data.maps], ...(data.players ? [['Players with stats', data.players], ['Kills', data.kills]] as [string, number][] : [])]} />
        {star && <div className='grid gap-6 lg:grid-cols-2'>
          <Link to={`/players/${star.id}`} className='poster on-brand flex min-h-56 flex-col justify-between gap-6 bg-violet p-6 sm:p-8'><span className='font-semibold'>Best player so far</span><span className='min-w-0'><b className='block font-display text-3xl leading-tight font-black wrap-anywhere sm:text-5xl'>{star.name}</b><span className='mt-2 block font-semibold'>{star.teamName || 'Free agent'}</span><span className='mt-1 block'>{star.impact} impact per map, {star.kd} K/D</span></span></Link>
          <Block title='Team of the tournament' note='The five best players by impact per map'><Board rows={data.best.map((p, i) => ({ key: p.id, rank: i + 1, name: p.name, note: p.teamName, value: p.impact, to: `/players/${p.id}` }))} /></Block>
        </div>}
        {data.boards.length > 0 && <div className='grid gap-6 md:grid-cols-2 xl:grid-cols-3'>{data.boards.map(b => <Block key={b.label} title={b.label} note={['K/D', 'Kills per map'].includes(b.label) && data.needed > 1 ? `With at least ${data.needed} maps` : undefined}><Board rows={b.rows.map(r => ({ key: r.id, rank: r.rank, name: r.name, note: r.teamName, value: r.value, to: `/players/${r.id}` }))} /></Block>)}</div>}
        {data.pool.length > 0 && <Block title='Most played maps' note='How often each map was picked within its mode'><MapPool pool={data.pool} /></Block>}
      </div>
    </section>
  );
}
