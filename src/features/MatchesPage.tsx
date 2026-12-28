import { useState } from 'react';
import { useFollowedTeams } from './follow';
import { field, formatDay, Heading, isFinished, isLive, MatchRow, Nothing, panel, plainButton, useLoad, Waiting } from './ui';
import type { PageProps, PublicMatch } from './types';

const VIEWS = { upcoming: 'Upcoming', live: 'Live', results: 'Results' } as const;
type View = keyof typeof VIEWS;
const PAGE = 40;

function belongsTo(view: View, m: PublicMatch) {
  if (view === 'live') return isLive(m);
  if (view === 'results') return isFinished(m) || m.status === 'disputed';
  return m.status === 'scheduled';
}

function groupByDay(matches: PublicMatch[]) {
  const groups = new Map<string, PublicMatch[]>();
  for (const m of matches) {
    const label = m.timeConfirmed && m.date ? formatDay(m.date) : 'Time to be set';
    groups.set(label, [...(groups.get(label) ?? []), m]);
  }
  return [...groups];
}

export function MatchesPage({ onNavigate }: PageProps) {
  const { data, failed, reload } = useLoad<{ matches: PublicMatch[] }>('/api/public/matches', 30000);
  const { ids, isFollowed } = useFollowedTeams();
  const [chosen, setChosen] = useState<View | null>(null);
  const [tournamentId, setTournamentId] = useState('');
  const [onlyFollowed, setOnlyFollowed] = useState(false);
  const [limit, setLimit] = useState(PAGE);

  if (!data) return <><Heading title='Matches' /><Waiting failed={failed} onRetry={reload} /></>;

  const all = data.matches;
  const count = (v: View) => all.filter(m => belongsTo(v, m)).length;
  // Open on whatever has something to show.
  const view = chosen ?? (count('live') ? 'live' : count('upcoming') ? 'upcoming' : 'results');
  const matches = all
    .filter(m => belongsTo(view, m))
    .filter(m => !tournamentId || m.tournamentId === tournamentId)
    .filter(m => !onlyFollowed || isFollowed(m.teamAId) || isFollowed(m.teamBId));
  if (view === 'results') matches.reverse();
  else matches.sort((a, b) => Number(b.timeConfirmed) - Number(a.timeConfirmed));
  const tournaments = [...new Map(all.map(m => [m.tournamentId, m.tournamentName]))];

  return (
    <div>
      <Heading title='Matches'>Fixtures, live games and results. Times are shown in your own time zone.</Heading>
      <div className='mb-5 flex flex-wrap items-center gap-3'>
        <div role='group' aria-label='Show' className='flex w-full rounded-lg border border-line bg-panel p-1 sm:w-auto'>
          {(Object.keys(VIEWS) as View[]).map(v => (
            <button key={v} type='button' aria-pressed={view === v} onClick={() => { setChosen(v); setLimit(PAGE); }} className={`min-h-11 flex-1 rounded-md px-4 text-sm font-semibold ${view === v ? 'bg-brand text-white' : 'text-muted hover:text-fg'}`}>{VIEWS[v]} {count(v)}</button>
          ))}
        </div>
        <label className='w-full sm:w-64'><span className='sr-only'>Tournament</span>
          <select value={tournamentId} onChange={e => setTournamentId(e.target.value)} className={field}><option value=''>All tournaments</option>{tournaments.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select>
        </label>
        <label className='flex min-h-11 items-center gap-2 text-sm text-fg'><input type='checkbox' checked={onlyFollowed} onChange={e => setOnlyFollowed(e.target.checked)} className='h-5 w-5 accent-brand' />Only teams I follow</label>
      </div>
      {onlyFollowed && !ids.length
        ? <Nothing>You don't follow any teams yet. Open a match and press Follow beside a team.</Nothing>
        : !matches.length
          ? <Nothing>{view === 'live' ? 'No matches are being played right now.' : view === 'upcoming' ? 'No upcoming matches.' : 'No results yet.'}</Nothing>
          : groupByDay(matches.slice(0, limit)).map(([day, list]) => (
            <section key={day} className='mb-6'><h2 className='mb-2 text-base font-semibold text-fg'>{day}</h2><div className={`${panel} overflow-hidden`}>{list.map(m => <MatchRow key={m.id} match={m} onNavigate={onNavigate} />)}</div></section>
          ))}
      {matches.length > limit && <button type='button' onClick={() => setLimit(n => n + PAGE)} className={plainButton}>Show more matches</button>}
    </div>
  );
}
