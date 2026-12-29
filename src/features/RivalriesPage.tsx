import { useState } from 'react';
import { Choices } from '../components/ui';
import { api } from '../lib/api';
import { Link, useSearch } from '../lib/router';
import { versusColors } from '../lib/team-colors';
import type { PlayerDuel, TeamRivalry } from '../../backend/features/scene-stats';
import { FanForm, useFan } from './fan';
import { Block, formatShort, StatsTabs } from './stats-parts';
import { Heading, Logo, Nothing, useLoad, Waiting } from './ui';

type Voted = TeamRivalry & { votesA: number; votesB: number; myVote: string | null };
type Data = { closest: Voted[]; oneSided: TeamRivalry[]; revenges: { matchId: string; winner: string; loser: string; score: string; at: string }[]; duels: PlayerDuel[] };
type Vote = { teamId: string; otherId: string };

const meetings = (n: number) => `${n} meetings`;

function RivalryCard({ rivalry: r, onVote }: { rivalry: Voted; onVote: (vote: Vote) => void }) {
  const total = r.votesA + r.votesB;
  const side = (id: string, name: string, logo: string, wins: number) => <Link to={`/teams/${id}`} className='flex min-w-0 flex-1 flex-col items-center gap-2 text-center'><Logo name={name} url={logo} size='h-14 w-14 sm:h-16 sm:w-16' /><b className='line-clamp-2 w-full leading-tight wrap-anywhere'>{name}</b><span className='font-display text-3xl font-black tabular-nums'>{wins}</span></Link>;
  const vote = (id: string, other: string, name: string, votes: number) => <button type='button' aria-pressed={r.myVote === id} onClick={() => onVote({ teamId: id, otherId: other })} className='toggle min-w-0 flex-1'><span className='truncate'>{name}{total > 0 && r.myVote && `, ${Math.round((votes / total) * 100)}%`}</span></button>;
  return (
    <li className='min-w-0 bg-panel'>
      <div style={versusColors(r.nameA, r.nameB)} className='versus on-brand p-5 text-fg'>
        <div className='flex items-start gap-3'>{side(r.a, r.nameA, r.logoA, r.winsA)}<span className='pt-5 font-label text-lg font-bold'>VS</span>{side(r.b, r.nameB, r.logoB, r.winsB)}</div>
        <p className='mt-3 text-center text-sm'>{meetings(r.meetings)}, maps {r.mapsA}–{r.mapsB}</p>
        <p className='text-center text-sm'><Link to={`/matches/${r.lastMatchId}`} className='text-link'>Last met {formatShort(r.lastAt)}</Link></p>
      </div>
      <div className='p-4'><p className='mb-2 text-sm font-semibold text-fg'>Who is better?</p><div className='flex gap-2'>{vote(r.a, r.b, r.nameA, r.votesA)}{vote(r.b, r.a, r.nameB, r.votesB)}</div><p className='mt-2 text-sm text-muted'>{total} {total === 1 ? 'vote' : 'votes'}</p></div>
    </li>
  );
}

export function RivalriesPage() {
  const [period, setPeriod] = useSearch('period');
  const { data, failed, reload } = useLoad<Data>(`/api/public/rivalries?period=${encodeURIComponent(period || 'all')}`);
  const { fan, setFan } = useFan();
  const [waiting, setWaiting] = useState<Vote | null>(null);
  const [message, setMessage] = useState('');
  const save = (vote: Vote) => api.put('/api/fan/rivalries', vote).then(() => { setMessage('Vote saved.'); setWaiting(null); reload(); }, (e: Error) => setMessage(e.message));
  const empty = data && ![data.closest, data.oneSided, data.revenges, data.duels].some(list => list.length);
  return (
    <div>
      <Heading title='Rivalries'>Teams and players who keep meeting, and who comes out on top.</Heading>
      <StatsTabs current='/rivalries' />
      <div className='mb-6'><Choices label='When they last met' value={period} onChange={setPeriod} options={[['', 'All time'], ['week', 'This week'], ['lastWeek', 'Last week']]} /></div>
      {waiting && !fan && <div className='mb-6 max-w-lg'><FanForm title='Save your vote' onDone={next => { setFan(next); save(waiting); }}>You need a free fan account to vote.</FanForm></div>}
      {message && <p role='status' className='mb-4 text-fg'>{message}</p>}
      {!data ? <Waiting failed={failed} onRetry={reload} /> : empty ? <Nothing>{period ? 'No rivals met in this time.' : 'Rivalries appear once two teams have met twice.'}</Nothing> : <div className='space-y-10'>
        {data.closest.length > 0 && <section><h2 className='font-display text-2xl font-bold'>Closest rivals</h2><p className='mb-4 text-muted'>Level, or one win apart, after at least two meetings.</p><ul className='grid gap-4 md:grid-cols-2 xl:grid-cols-3'>{data.closest.map(r => <RivalryCard key={r.key} rivalry={r} onVote={vote => { setMessage(''); if (fan) save(vote); else setWaiting(vote); }} />)}</ul></section>}
        {data.duels.length > 0 && <Block title='Player duels' to='/head-to-head' action='Compare any two' note='Opponents who have faced each other in at least two matches, with all their kills in those matches'>
          <ul className='divide-y divide-line'>{data.duels.map(d => <li key={d.key}><Link to={`/head-to-head?${new URLSearchParams({ a: d.a, b: d.b })}`} className='-mx-2 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 px-2 py-3 hover:bg-raised'>
            <span className='min-w-0'><b className='block truncate'>{d.nameA}</b><span className='block truncate text-sm text-muted'>{d.teamA || 'Free agent'}</span></span>
            <span className='text-center'><b className='block font-display text-xl tabular-nums'>{d.killsA}–{d.killsB}</b><span className='text-sm text-muted'>{d.matches} matches</span></span>
            <span className='min-w-0 text-end'><b className='block truncate'>{d.nameB}</b><span className='block truncate text-sm text-muted'>{d.teamB || 'Free agent'}</span></span>
          </Link></li>)}</ul>
        </Block>}
        <div className='grid gap-6 lg:grid-cols-2'>
          {data.revenges.length > 0 && <Block title='Revenge wins' note='The winner had lost the last meeting'><ul className='-mx-3 divide-y divide-line'>{data.revenges.map(r => <li key={r.matchId}><Link to={`/matches/${r.matchId}`} className='row-link grid-cols-[minmax(0,1fr)_auto]'><span className='min-w-0'><b className='block truncate'>{r.winner}</b><span className='block truncate text-sm text-muted'>beat {r.loser}</span></span><b className='font-display tabular-nums'>{r.score}</b></Link></li>)}</ul></Block>}
          {data.oneSided.length > 0 && <Block title='One-sided' note='One team has won every meeting'><ul className='-mx-3 divide-y divide-line'>{data.oneSided.map(r => { const [winner, loser] = r.winsA ? [r.nameA, r.nameB] : [r.nameB, r.nameA]; return <li key={r.key}><Link to={`/matches/${r.lastMatchId}`} className='row-link grid-cols-[minmax(0,1fr)_auto]'><span className='min-w-0'><b className='block truncate'>{winner}</b><span className='block truncate text-sm text-muted'>against {loser}</span></span><b className='font-display tabular-nums'>{r.meetings}–0</b></Link></li>; })}</ul></Block>}
        </div>
      </div>}
    </div>
  );
}
