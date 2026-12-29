import { useEffect, useState } from 'react';
import { Check, Input, Select, type Option } from '../components/controls';
import { Choices, TeamAvatar } from '../components/ui';
import { MODES } from '../../backend/features/player-rules';
import { gradeOf, GRADES, type RatingRow } from '../../backend/features/ratings';
import { Link, useSearch } from '../lib/router';
import type { Team } from '../lib/types';
import { Movement, StatsTabs } from './stats-parts';
import { Heading, Nothing, useLoad, Waiting } from './ui';

type Row = RatingRow & { name: string; region: string; logoUrl: string; teamName: string };
type Named = { id: string; name: string };

export function RatingsPage() {
  const [show, setShow] = useSearch('show');
  const [mode, setMode] = useSearch('mode');
  const [region, setRegion] = useSearch('region');
  const [tournament, setTournament] = useSearch('tournament');
  const [search, setSearch] = useState('');
  const [settled, setSettled] = useState(false);
  const kind = show === 'players' ? 'players' : 'teams';
  const { data, failed, reload } = useLoad<{ rows: Row[]; tournaments: Named[] }>(`/api/public/ratings?${new URLSearchParams({ kind, mode, tournament })}`);
  const [tournaments, setTournaments] = useState<Named[]>([]);
  useEffect(() => { if (data) setTournaments(data.tournaments); }, [data]);
  const term = search.trim().toLowerCase();
  const unsure = (data?.rows ?? []).filter(r => r.provisional).length;
  const regions = [...new Set((data?.rows ?? []).map(r => r.region).filter(Boolean))].sort();
  const rows = (data?.rows ?? []).filter(r => (!region || r.region === region) && (!settled || !r.provisional));
  const seen = rows.filter(r => !term || `${r.name} ${r.teamName}`.toLowerCase().includes(term));
  const place = (r: Row) => rows.findIndex(x => x.score === r.score) + 1;
  return (
    <div>
      <Heading title='Ratings'>How strong each team and player is right now, worked out from every result. This is separate from ranking points.</Heading>
      <StatsTabs current='/ratings' />
      <div className='mb-6 flex flex-wrap items-end gap-4'>
        <Choices label='Show' value={kind} onChange={v => setShow(v === 'players' ? v : '')} options={[['teams', 'Teams'], ['players', 'Players']]} />
        <Select plain className='w-full sm:w-52' label='Mode' value={mode} onChange={setMode} options={[['', 'All modes'], ...MODES.map(m => [m, m] as Option)]} />
        {(regions.length > 1 || region) && <Select plain className='w-full sm:w-52' label='Region' value={region} onChange={setRegion} options={[['', 'All regions'], ...regions.map(r => [r, r] as Option)]} />}
        {(tournaments.length > 1 || tournament) && <Select plain className='w-full sm:w-64' label='Played in' value={tournament} onChange={setTournament} options={[['', 'All tournaments'], ...tournaments.map(t => [t.id, t.name] as Option)]} />}
        <Input className='w-full sm:w-64' label={kind === 'teams' ? 'Find a team' : 'Find a player'} type='search' value={search} onChange={setSearch} />
        {unsure > 0 && <Check label='Hide provisional names' checked={settled} onChange={setSettled} />}
      </div>
      {!data ? <Waiting failed={failed} onRetry={reload} /> : !seen.length ? <Nothing>{data.rows.length ? 'No one matches these filters.' : kind === 'teams' ? 'Ratings appear after the first match that gives ranking points.' : 'Ratings appear once player stats are recorded for both teams in a match.'}</Nothing> : (
        <div tabIndex={0} role='region' aria-label={kind === 'teams' ? 'Team ratings' : 'Player ratings'} className='relative overflow-x-auto'>
          <table className='standings'>
            <thead><tr><th scope='col' className='stay'>{kind === 'teams' ? 'Team' : 'Player'}</th><th scope='col'>Grade</th><th scope='col'>Score</th><th scope='col'>Rating</th><th scope='col'>This week</th><th scope='col'>Matches</th><th scope='col'>Maps</th></tr></thead>
            <tbody>{seen.map(r => (
              <tr key={r.id}>
                <th scope='row' className='stay font-normal'><Link to={`/${kind}/${r.id}`} className='flex min-h-11 items-center gap-2 sm:gap-3'>
                  <span className='w-5 shrink-0 text-center font-display text-base font-bold sm:w-8 sm:text-lg'>{place(r)}</span>{kind === 'teams' && <TeamAvatar team={{ id: r.id, name: r.name, logoUrl: r.logoUrl } as Team} size='h-9 w-9' />}
                  <span className='w-24 min-w-0 sm:w-auto'><b className='line-clamp-2 leading-tight wrap-anywhere'>{r.name}</b><span className='block truncate text-sm text-muted'>{kind === 'teams' ? r.region || 'Africa' : r.teamName || 'Free agent'}</span>{r.provisional && <span className='block text-sm text-warn'>Provisional</span>}</span>
                </Link></th>
                <td><b translate='no' className='grade' data-grade={gradeOf(r.score)}>{gradeOf(r.score)}</b></td><td className='font-display text-lg font-bold'>{r.score}</td><td className='whitespace-nowrap'>{r.rating} <span className='text-sm text-muted'>± {r.rd}</span></td><td><Movement change={r.change} /></td><td>{r.played}</td><td>{r.maps}</td>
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
        <details className='fold'><summary>Grades</summary><ul className='max-w-[65ch] space-y-2 px-5 pt-1 pb-6 text-muted'>{GRADES.map(([grade, from], i) => <li key={grade} className='flex items-center gap-3'><b translate='no' className='grade' data-grade={grade}>{grade}</b>{i < GRADES.length - 1 ? `Score of ${from} or more` : `Score under ${GRADES[i - 1][1]}`}</li>)}</ul></details>
        <details className='fold'><summary>Provisional and missing names</summary><p className='max-w-[65ch] px-5 pt-1 pb-6 text-muted'>A team is provisional while its doubt is 150 or more, and a player until they have played 8 maps. Anyone who has not played for 120 days leaves the list until their next match.</p></details>
      </div>
    </div>
  );
}
