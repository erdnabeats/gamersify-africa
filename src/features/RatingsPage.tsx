import { Select, type Option } from '../components/controls';
import { Choices, TeamAvatar } from '../components/ui';
import { MODES } from '../../backend/features/player-rules';
import type { RatingRow } from '../../backend/features/ratings';
import { Link, useSearch } from '../lib/router';
import type { Team } from '../lib/types';
import { StatsTabs } from './stats-parts';
import { Heading, Nothing, useLoad, Waiting } from './ui';

type Row = RatingRow & { name: string; region: string; logoUrl: string; teamName: string };

function Movement({ change }: { change: number | null }) {
  if (change === null) return <span className='text-sm font-semibold text-muted'>New</span>;
  if (!change) return <span className='text-muted'><span aria-hidden='true'>–</span><span className='sr-only'>Same place as last week</span></span>;
  return <span className={`font-bold ${change > 0 ? 'text-ok' : 'text-accent'}`}><span aria-hidden='true'>{change > 0 ? '▲' : '▼'} {Math.abs(change)}</span><span className='sr-only'>{change > 0 ? `Up ${change} since last week` : `Down ${-change} since last week`}</span></span>;
}

export function RatingsPage() {
  const [show, setShow] = useSearch('show');
  const [mode, setMode] = useSearch('mode');
  const [region, setRegion] = useSearch('region');
  const kind = show === 'players' ? 'players' : 'teams';
  const { data, failed, reload } = useLoad<{ rows: Row[] }>(`/api/public/ratings?${new URLSearchParams({ kind, mode })}`);
  const regions = [...new Set((data?.rows ?? []).map(r => r.region).filter(Boolean))].sort();
  const rows = (data?.rows ?? []).filter(r => !region || r.region === region);
  const place = (r: Row) => rows.findIndex(x => x.score === r.score) + 1;
  return (
    <div>
      <Heading title='Ratings'>How strong each team and player is right now, worked out from every result. This is separate from ranking points.</Heading>
      <StatsTabs current='/ratings' />
      <div className='mb-6 flex flex-wrap items-end gap-4'>
        <Choices label='Show' value={kind} onChange={v => setShow(v === 'players' ? v : '')} options={[['teams', 'Teams'], ['players', 'Players']]} />
        <Select plain className='w-full sm:w-52' label='Mode' value={mode} onChange={setMode} options={[['', 'All modes'], ...MODES.map(m => [m, m] as Option)]} />
        {(regions.length > 1 || region) && <Select plain className='w-full sm:w-52' label='Region' value={region} onChange={setRegion} options={[['', 'All regions'], ...regions.map(r => [r, r] as Option)]} />}
      </div>
      {!data ? <Waiting failed={failed} onRetry={reload} /> : !rows.length ? <Nothing>{kind === 'teams' ? 'Ratings appear after the first match that gives ranking points.' : 'Ratings appear once player stats are recorded for both teams in a match.'}</Nothing> : (
        <div tabIndex={0} role='region' aria-label={kind === 'teams' ? 'Team ratings' : 'Player ratings'} className='relative overflow-x-auto'>
          <table className='standings'>
            <thead><tr><th scope='col' className='stay'>{kind === 'teams' ? 'Team' : 'Player'}</th><th scope='col'>Score</th><th scope='col'>Rating</th><th scope='col'>This week</th><th scope='col'>Matches</th><th scope='col'>Maps</th></tr></thead>
            <tbody>{rows.map(r => (
              <tr key={r.id}>
                <th scope='row' className='stay font-normal'><Link to={`/${kind}/${r.id}`} className='flex min-h-11 items-center gap-3'>
                  <span className='w-7 shrink-0 text-center font-display text-lg font-bold sm:w-8'>{place(r)}</span>{kind === 'teams' && <TeamAvatar team={{ id: r.id, name: r.name, logoUrl: r.logoUrl } as Team} size='h-9 w-9' />}
                  <span className='w-32 min-w-0 sm:w-auto'><b className='line-clamp-2 leading-tight wrap-anywhere'>{r.name}</b><span className='block truncate text-sm text-muted'>{kind === 'teams' ? r.region || 'Africa' : r.teamName || 'Free agent'}</span>{r.provisional && <span className='block text-sm text-warn'>Provisional</span>}</span>
                </Link></th>
                <td className='font-display text-lg font-bold'>{r.score}</td><td className='whitespace-nowrap'>{r.rating} <span className='text-sm text-muted'>± {r.rd}</span></td><td><Movement change={r.change} /></td><td>{r.played}</td><td>{r.maps}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      <div className='mt-12 space-y-2'>
        <details className='fold'><summary>How ratings work</summary><div className='max-w-[65ch] space-y-3 px-5 pt-1 pb-6 text-muted'>
          <p>Everyone starts at 1500. Beating a stronger side moves a rating more than beating a weaker one. The method is called Glicko-2.</p>
          <p>The number after ± shows how sure the rating is. It gets smaller with every match and grows during a break.</p>
          <p>The list is ordered by score, which is the rating with that doubt taken off, so one lucky win cannot reach the top. Teams lose twice the doubt and players lose it once.</p>
        </div></details>
        <details className='fold'><summary>What counts for a team</summary><p className='max-w-[65ch] px-5 pt-1 pb-6 text-muted'>Of each result, 60% is the share of maps won and 40% is how clearly each map was won. The winner always gets more than half. Forfeits and tournaments without ranking points do not count.</p></details>
        <details className='fold'><summary>What counts for a player</summary><p className='max-w-[65ch] px-5 pt-1 pb-6 text-muted'>Half is the team’s result, and half is the player’s own kills against deaths. Both are set against the average rating of the players they faced, so stats are needed for both teams.</p></details>
        <details className='fold'><summary>Provisional and missing names</summary><p className='max-w-[65ch] px-5 pt-1 pb-6 text-muted'>A team is provisional while its doubt is 150 or more, and a player until they have played 8 maps. Anyone who has not played for 120 days leaves the list until their next match.</p></details>
      </div>
    </div>
  );
}
