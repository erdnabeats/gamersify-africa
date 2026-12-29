import { Link } from '../lib/router';
import type { PlayerProfile, TeamProfile, TournamentStats } from '../../backend/features/scene-stats';
import { Facts } from '../components/page-parts';
import { SectionHead } from '../components/ui';
import { Block, Board, formatShort, MapPool, Meter, PerformanceNote, RatingLine, two } from './stats-parts';
import { gradeOf } from '../../backend/features/ratings';
import { useLoad } from './ui';

const percent = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0);

function Form({ results }: { results: boolean[] }) {
  if (!results.length) return null;
  return <span className='inline-flex flex-wrap gap-0.5'>{results.map((won, i) => <span key={i} title={won ? 'Won' : 'Lost'} className={`grid h-7 w-6 place-items-center text-xs font-bold ${won ? 'bg-ok text-ink' : 'bg-raised text-muted'}`}>{won ? 'W' : 'L'}</span>)}</span>;
}

function Rating({ rating, history, of }: Pick<PlayerProfile, 'rating' | 'history'> & { of: number }) {
  if (!rating) return null;
  return (
    <Block title='Rating' to='/ratings' action='How ratings work'>
      <p className='mb-4 flex flex-wrap items-baseline gap-x-3'><b className='font-display text-4xl font-black text-fg tabular-nums'>{rating.rating}</b><span className='text-muted'>± {rating.rd}{rating.provisional && ', provisional'}</span></p>
      <dl className='mb-5 grid grid-cols-3 gap-3'>{([['Place', `${rating.rank} of ${of}`], ['Score', rating.score], ['Grade', gradeOf(rating.score)]] as const).map(([label, value]) => <div key={label}><dt className='text-sm text-muted'>{label}</dt><dd translate={label === 'Grade' ? 'no' : undefined} className='font-display text-lg font-bold tabular-nums'>{value}</dd></div>)}</dl>
      <RatingLine points={history} />
    </Block>
  );
}

const th = 'px-3 py-2 text-end';

function PlayerNumbers({ id, data }: { id: string; data: PlayerProfile }) {
  if (!data.totals.maps) return null;
  const { totals, best } = data;
  const bests = ([['Most kills', best.kills], ['Best K/D', best.kd], ['Most damage', best.damage], ['Most assists', best.assists], ['Best performance', best.performance]] as const).flatMap(([label, b]) => (b ? [{ label, ...b, shown: ['Best K/D', 'Best performance'].includes(label) ? two(b.value) : b.value }] : []));
  return (
    <div className='space-y-6'>
      <SectionHead title='Player stats' to={`/head-to-head?a=${encodeURIComponent(id)}`} action='Compare with another player' />
      <Facts items={[['K/D', two(totals.kd)], ['Kills', totals.kills], ['Deaths', totals.deaths], ['Assists', totals.assists], ['Kills per map', totals.killsPerMap], ['Impact per map', totals.impact], ['Maps', totals.maps], ...(totals.mvps ? [['Map MVPs', totals.mvps] as [string, number]] : []), ...(totals.performance === null ? [] : [['Performance', two(totals.performance)] as [string, string]]), ...(totals.damagePerMap ? [['Damage per map', totals.damagePerMap] as [string, number]] : [])]} />
      <p className='text-sm text-muted'>Impact is kills, plus half of assists, minus half of deaths.</p>
      {totals.performance !== null && <PerformanceNote />}
      <div className='grid gap-6 lg:grid-cols-2'>
        <Rating rating={data.rating} history={data.history} of={data.ranked} />
        <Honours honours={data.honours} />
        {data.share && <Block title='Part of the team’s kills'><p className='font-display text-4xl font-black tabular-nums'>{data.share.percent}%</p><Meter share={data.share.percent} /><p className='mt-3 text-muted'>Over {data.share.maps} maps. An equal part would be {data.share.equal}%.</p></Block>}
        <Block title='Last matches'><Form results={[...data.recent].reverse().map(m => m.won)} /><p className='mt-3 text-muted'>{data.won} of {data.totals.matches} won, oldest first.</p></Block>
        {data.places.length > 0 && <Block title='In the top 10 for'><ul className='divide-y divide-line'>{data.places.map(p => <li key={p.label} className='flex justify-between gap-3 py-2'><span>{p.label}</span><span className='text-muted'><b className='text-fg'>{p.rank}</b> of {p.of}</span></li>)}</ul></Block>}
        {bests.length > 0 && <Block title='Best on one map'><ul className='-mx-3 divide-y divide-line'>{bests.map(b => <li key={b.label}><Link to={`/matches/${b.matchId}`} className='row-link grid-cols-[minmax(0,1fr)_auto]'><span className='min-w-0'><b className='block'>{b.label}</b><span className='block truncate text-sm text-muted'>{b.map}, {b.match}</span></span><b className='font-display text-xl tabular-nums'>{b.shown}</b></Link></li>)}</ul></Block>}
        <Block title='By mode'><div tabIndex={0} role='region' aria-label='By mode' className='relative overflow-x-auto'><table className='w-full tabular-nums'>
          <thead><tr className='text-sm text-muted'><th scope='col' className='py-2 text-start'>Mode</th>{['Performance', 'K/D', 'Kills per map', 'Maps'].map(h => <th key={h} scope='col' className={th}>{h}</th>)}</tr></thead>
          <tbody>{data.modes.map(m => <tr key={m.mode} className='border-t border-line'><th scope='row' className='py-2 text-start'>{m.mode}</th><td className={th}><b>{two(m.performance)}</b></td><td className={th}>{two(m.kd)}</td><td className={th}>{m.killsPerMap}</td><td className={th}>{m.maps}</td></tr>)}</tbody>
        </table></div></Block>
        {data.maps.length > 0 && <Block title='By map'><ul className='divide-y divide-line'>{data.maps.slice(0, 8).map(m => <li key={`${m.mode}${m.map}`} className='flex items-center justify-between gap-3 py-2'><span className='min-w-0'><b className='block truncate'>{m.map}</b><span className='text-sm text-muted'>{m.mode}</span></span><span className='text-end'><b className='block tabular-nums'>{two(m.kd)} K/D</b><span className='text-sm text-muted'>{m.performance !== null && `${two(m.performance)} performance, `}{m.maps} {m.maps === 1 ? 'map' : 'maps'}</span></span></li>)}</ul></Block>}
        {data.teammates.length > 0 && <Block title='Most matches with'><ul className='-mx-3 divide-y divide-line'>{data.teammates.map(t => <li key={t.id}><Link to={`/players/${t.id}`} className='row-link grid-cols-[minmax(0,1fr)_auto]'><b className='truncate'>{t.name}</b><span className='text-sm text-muted'>{t.won} of {t.matches} won</span></Link></li>)}</ul></Block>}
      </div>
      <Block title='Match by match'><div tabIndex={0} role='region' aria-label='Match by match' className='relative overflow-x-auto'><table className='w-full tabular-nums'>
        <thead><tr className='text-sm text-muted'><th scope='col' className='py-2 text-start'>Opponent</th>{['Result', 'Kills', 'Deaths', 'Assists', 'K/D', 'Performance'].map(h => <th key={h} scope='col' className={th}>{h}</th>)}</tr></thead>
        <tbody>{data.recent.map(m => <tr key={m.matchId} className='border-t border-line'><th scope='row' className='min-w-40 py-1 text-start font-normal'><Link to={`/matches/${m.matchId}`} className='block py-1 hover:underline'><b className='block'>{m.opponent}{m.mvp && <span className='ms-2 text-sm text-ok'>MVP</span>}</b><span className='text-sm text-muted'>{m.tournament}, {formatShort(m.at)}</span></Link></th><td className={`${th} whitespace-nowrap font-semibold ${m.won ? 'text-ok' : 'text-muted'}`}>{m.won ? 'Won' : 'Lost'} {m.score}</td><td className={th}>{m.kills}</td><td className={th}>{m.deaths}</td><td className={th}>{m.assists}</td><td className={th}>{two(m.kd)}</td><td className={th}><b>{two(m.performance)}</b></td></tr>)}</tbody>
      </table></div></Block>
    </div>
  );
}

function Honours({ honours }: Pick<PlayerProfile, 'honours'>) {
  if (!honours.length) return null;
  return <Block title='Honours'><ul className='-mx-3 divide-y divide-line'>{honours.slice(0, 12).map(h => <li key={`${h.tournamentId}${h.label}`}><Link to={`/tournaments/${h.tournamentId}`} className='row-link grid-cols-[minmax(0,1fr)_auto]'><span className='min-w-0'><b className='block'>{h.label}</b><span className='block truncate text-sm text-muted'>{h.tournamentName}{h.note && `, ${h.note}`}</span></span><span className='text-sm text-muted'>{formatShort(h.at)}</span></Link></li>)}</ul></Block>;
}

function Titles({ titles }: Pick<PlayerProfile, 'titles'>) {
  if (!titles.length) return null;
  return <Block title='Titles'><ul className='-mx-3 divide-y divide-line'>{titles.map(t => <li key={t.tournamentId}><Link to={`/tournaments/${t.tournamentId}`} className='row-link grid-cols-[minmax(0,1fr)_auto]'><b className='truncate'>{t.tournamentName}</b><span className='text-sm text-muted'>{formatShort(t.at)}</span></Link></li>)}</ul></Block>;
}

export function PlayerStats({ id }: { id: string }) {
  const { data } = useLoad<PlayerProfile>(`/api/public/players/${encodeURIComponent(id)}/profile`);
  return data && <PlayerNumbers id={id} data={data} />;
}

export function TeamNumbers({ data }: { data: TeamProfile }) {
  if (!data.played) return null;
  return (
    <div className='space-y-6'>
      <SectionHead title='Team stats' to='/stats' action='All stats' />
      <Facts items={[['Win streak now', data.streak], ['Longest win streak', data.bestStreak], ['Maps won', `${data.mapsWon} of ${data.mapsPlayed}`], ['Map win rate', `${percent(data.mapsWon, data.mapsPlayed)}%`], ...(data.kd === null ? [] : [['Team K/D', two(data.kd)] as [string, string]]), ...(data.performance === null ? [] : [['Team performance', two(data.performance)] as [string, string]]), ...(data.rounds ? [['Search and Destroy rounds', `${data.rounds.won}–${data.rounds.lost}`] as [string, string]] : []), ...(data.mvps ? [['Map MVPs', data.mvps] as [string, number]] : []), ['Titles', data.titles.length]]} />
      <div className='grid gap-6 lg:grid-cols-2'>
        <Rating rating={data.rating} history={data.history} of={data.ranked} />
        <Block title='Form'><Form results={data.form} /><p className='mt-3 text-muted'>The last matches, oldest first. {data.recentMaps.won} of the last {data.recentMaps.played} maps won.</p>{data.modes.length > 0 && <ul className='mt-5 space-y-4'>{data.modes.map(m => <li key={m.mode}><div className='flex items-baseline justify-between gap-3'><b>{m.mode}</b><span className='text-sm text-muted'>{m.won} of {m.played}</span></div><Meter share={percent(m.won, m.played)} /></li>)}</ul>}</Block>
        {data.maps.length > 0 && <Block title='Win rate by map'><ul className='space-y-4'>{data.maps.slice(0, 8).map(m => <li key={`${m.mode}${m.map}`}><div className='flex items-baseline justify-between gap-3'><span className='min-w-0 truncate'><b>{m.map}</b> <span className='text-sm text-muted'>{m.mode}</span></span><span className='shrink-0 text-sm text-muted'>{m.won} of {m.played}</span></div><Meter share={percent(m.won, m.played)} /></li>)}</ul></Block>}
        {data.leaders.length > 0 && <Block title='Players' note='Their numbers for this team, best performance first'><div tabIndex={0} role='region' aria-label='Players' className='relative overflow-x-auto'><table className='w-full tabular-nums'>
          <thead><tr className='text-sm text-muted'><th scope='col' className='py-2 text-start'>Player</th>{['Performance', 'K/D', 'Kills', 'Damage', 'Maps'].map(h => <th key={h} scope='col' className={th}>{h}</th>)}</tr></thead>
          <tbody>{data.leaders.map(p => <tr key={p.playerId} className='border-t border-line'><th scope='row' className='text-start'><Link to={`/players/${p.playerId}`} className='flex min-h-11 items-center whitespace-nowrap hover:underline'>{p.name}</Link></th><td className={th}><b>{two(p.performance)}</b></td><td className={th}>{two(p.kd)}</td><td className={th}>{p.kills}</td><td className={th}>{p.damagePerMap ?? '–'}</td><td className={th}>{p.maps}</td></tr>)}</tbody>
        </table></div></Block>}
        {data.rivals.length > 0 && <Block title='Played most against' to='/rivalries' action='All rivalries'><ul className='-mx-3 divide-y divide-line'>{data.rivals.map(r => <li key={r.id}><Link to={`/teams/${r.id}`} className='row-link grid-cols-[minmax(0,1fr)_auto]'><b className='truncate'>{r.name}</b><span className='text-sm text-muted'>{r.won} of {r.played} won</span></Link></li>)}</ul></Block>}
        <Titles titles={data.titles} />
      </div>
      <Results results={data.results} />
    </div>
  );
}

// Every map of every match, grouped by tournament.
function Results({ results }: Pick<TeamProfile, 'results'>) {
  return (
    <section>
      <h3 className='mb-3 font-display text-xl font-bold'>Map by map</h3>
      <div className='space-y-2'>{results.map((t, i) => (
        <details key={t.tournamentId} className='fold' open={i === 0}><summary><span>{t.name}</span><span className='ms-auto me-4 text-sm font-normal normal-case'>{t.won} of {t.played} won</span></summary>
          <ul className='divide-y divide-line px-5 pb-4'>{t.matches.map(m => (
            <li key={m.id} className='py-3'>
              <Link to={`/matches/${m.id}`} className='flex min-h-11 items-center justify-between gap-3 hover:underline'><span className='min-w-0'><b className='block truncate'>{m.opponent}</b><span className='text-sm text-muted'>{m.round}, {formatShort(m.at)}</span></span><span className={`shrink-0 font-display font-bold ${m.won ? 'text-ok' : 'text-muted'}`}>{m.won ? 'Won' : 'Lost'} {m.score}</span></Link>
              {m.maps.length > 0 && <ul className='mt-2 grid gap-x-6 gap-y-1 sm:grid-cols-2 lg:grid-cols-3'>{m.maps.map(x => <li key={x.number} className='flex justify-between gap-3 text-sm'><span className='min-w-0 truncate text-muted'><span className='text-fg'>{x.map || `Map ${x.number}`}</span> {x.mode}</span><span className={`shrink-0 font-semibold tabular-nums ${x.won ? 'text-ok' : 'text-muted'}`}>{x.score}<span className='sr-only'> {x.won ? 'Won' : 'Lost'}</span></span></li>)}</ul>}
            </li>
          ))}</ul>
        </details>
      ))}</div>
    </section>
  );
}

export function TeamStats({ id }: { id: string }) {
  const { data } = useLoad<TeamProfile>(`/api/public/teams/${encodeURIComponent(id)}/profile`);
  return data && <TeamNumbers data={data} />;
}

export function TournamentNumbers({ id }: { id: string }) {
  const { data } = useLoad<TournamentStats>(`/api/public/tournaments/${encodeURIComponent(id)}/stats`);
  if (!data?.matches) return null;
  const slots = data.lineup;
  const judged = data.teams.some(t => t.performance !== null);
  return (
    <section>
      <SectionHead title='Tournament stats' to='/player-stats' action='All player stats' />
      <div className='space-y-6'>
        <Facts items={[['Matches played', data.matches], ['Maps played', data.maps], ...(data.players ? [['Players with stats', data.players], ['Kills', data.kills]] as [string, number][] : [])]} />
        {data.awards.length > 0 && <div className='grid gap-4 md:grid-cols-[repeat(auto-fit,minmax(16rem,1fr))]'>{data.awards.map((a, i) => (
          <Link key={a.label} to={a.to} className={`flex min-h-52 flex-col justify-between gap-6 p-6 ${i ? 'bg-panel' : 'poster on-brand bg-violet'}`}>
            <span className='flex justify-between gap-3 font-semibold'>{a.label}<b className='font-display text-2xl tabular-nums'>{two(a.performance)}</b></span>
            <span className='min-w-0'><b className='block font-display text-2xl leading-tight font-black wrap-anywhere'>{a.name}</b><span className='mt-1 block font-semibold'>{a.teamName || 'Free agent'}</span><span className='mt-1 block text-sm'>{a.note}</span></span>
          </Link>
        ))}</div>}
        {slots.length > 0 && <Block title='Team of the tournament' note='The best player in each mode, then the two best of everyone else'>
          <ul className='grid gap-3 sm:grid-cols-2 lg:grid-cols-5'>{slots.map(p => <li key={p.id} className='min-w-0'><Link to={`/players/${p.id}`} className='flex h-full flex-col gap-1 border-t-4 border-brand bg-raised p-4 hover:underline'><span className='text-sm text-muted'>{p.slot}</span><b className='font-display text-lg wrap-anywhere'>{p.name}</b><span className='truncate text-sm text-muted'>{p.teamName || 'Free agent'}</span><b className='mt-3 font-display text-2xl tabular-nums'>{two(p.performance)}</b><span className='text-sm text-muted'>{`${p.kills} kills in ${p.maps} ${p.maps === 1 ? 'map' : 'maps'}`}</span></Link></li>)}</ul>
        </Block>}
        {data.teams.length > 0 && <Block title='Teams in numbers'><div tabIndex={0} role='region' aria-label='Teams in numbers' className='relative overflow-x-auto'><table className='standings'>
          <thead><tr><th scope='col' className='stay'>Team</th>{['Won and lost', 'Maps', 'Map difference', 'K/D', ...(judged ? ['Performance'] : [])].map(h => <th key={h} scope='col'>{h}</th>)}</tr></thead>
          <tbody>{data.teams.map(t => { const gap = t.mapsWon - t.mapsLost; return <tr key={t.id}><th scope='row' className='stay'><Link to={`/teams/${t.id}`} className='flex min-h-11 w-36 items-center leading-tight wrap-anywhere hover:underline sm:w-auto'>{t.name}</Link></th><td>{t.won}–{t.lost}</td><td>{t.mapsWon}–{t.mapsLost}</td><td>{gap > 0 ? `+${gap}` : gap}</td><td>{two(t.kd)}</td>{judged && <td><b>{two(t.performance)}</b></td>}</tr>; })}</tbody>
        </table></div></Block>}
        {data.boards.length > 0 && <div className='grid gap-6 md:grid-cols-2 xl:grid-cols-3'>{data.boards.map(b => <Block key={b.label} title={b.label} note={['Performance', 'K/D', 'Kills per map'].includes(b.label) && data.needed > 1 ? `With at least ${data.needed} maps` : undefined}><Board rows={b.rows.map(r => ({ key: r.id, rank: r.rank, name: r.name, note: r.teamName, value: ['Performance', 'K/D'].includes(b.label) ? two(r.value) : r.value, to: `/players/${r.id}` }))} /></Block>)}</div>}
        {data.pool.length > 0 && <Block title='Most played maps' note='How often each map was picked within its mode'><MapPool pool={data.pool} /></Block>}
        {judged && <details className='fold'><summary>How the awards are chosen</summary><div className='max-w-[65ch] space-y-3 px-5 pt-1 pb-6 text-muted'>
          <p>Performance compares a player with everyone else on the same map, and 1.00 is average. It counts kills, staying alive, damage, score and assists.</p>
          <p>{`Best player needs at least ${data.needed} maps and ${data.matchesNeeded} matches here. Best newcomer has no stats from an earlier tournament.`}</p>
          <p>These are worked out from player stats, so they can change until every match is entered.</p>
        </div></details>}
      </div>
    </section>
  );
}
