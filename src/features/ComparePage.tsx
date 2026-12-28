import { Select, type Option } from '../components/controls';
import { useState } from 'react';
import { versusColors } from '../lib/team-colors';
import { Form } from './MatchPage';
import { Heading, Logo, MatchRow, Nothing, panel, useLoad, Waiting } from './ui';
import type { PageProps, PublicMatch, TeamRecord } from './types';

type Compared = TeamRecord & { points: number; tier: string; region: string };
type Comparison = { teamA: Compared; teamB: Compared; headToHead: { meetings: PublicMatch[]; winsA: number; winsB: number } };

const ROWS: [string, (t: Compared) => number, string?][] = [
  ['Ranking points', t => t.points], ['Titles', t => t.titles], ['Matches played', t => t.played],
  ['Matches won', t => t.wins], ['Win rate', t => t.winRate, '%'], ['Longest win streak', t => t.bestStreak],
];

export function ComparePage({ onNavigate }: PageProps) {
  const teams = useLoad<{ teams: { id: string; name: string }[] }>('/api/public/teams');
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const result = useLoad<Comparison>(a && b ? `/api/public/compare?a=${a}&b=${b}` : null);
  if (!teams.data) return <><Heading title='Compare teams' /><Waiting failed={teams.failed} onRetry={teams.reload} /></>;
  const list = [...teams.data.teams].sort((x, y) => x.name.localeCompare(y.name));
  const picker = (label: string, value: string, set: (id: string) => void, taken: string) => <Select className='flex-1' label={label} value={value} onChange={set} options={[['', 'Choose a team'], ...list.map(t => [t.id, t.name, t.id === taken] as Option)]} />;
  const data = result.data;
  return (
    <div>
      <Heading title='Compare teams'>Put two teams side by side and see every time they have met.</Heading>
      <div className='mb-6 flex flex-col gap-4 sm:flex-row'>{picker('First team', a, setA, b)}{picker('Second team', b, setB, a)}</div>
      {!a || !b ? <Nothing>Choose two teams to compare.</Nothing> : !data ? <Waiting failed={result.failed} onRetry={result.reload} /> : <>
        <div aria-hidden='true' style={versusColors(data.teamA.name, data.teamB.name)} className='versus on-brand flex items-center gap-4 p-4 text-fg sm:p-8'>
          {[data.teamA, data.teamB].map((side, i) => <div key={i} className='flex min-w-0 flex-1 flex-col items-center gap-3 text-center'><Logo name={side.name} url={side.logoUrl} size='h-16 w-16 sm:h-24 sm:w-24' /><span className='line-clamp-3 w-full font-display text-sm font-bold wrap-anywhere sm:text-2xl'>{side.name}</span></div>)}
        </div>
        <table className='w-full table-fixed border-collapse bg-panel text-center'>
          <caption className='sr-only'>{data.teamA.name} compared with {data.teamB.name}</caption>
          <thead className='sr-only'><tr><th scope='col'>{data.teamA.name}</th><td /><th scope='col'>{data.teamB.name}</th></tr></thead>
          <tbody>
            {ROWS.map(([label, value, unit = '']) => { const [x, y] = [value(data.teamA), value(data.teamB)]; return <tr key={label} className='border-b border-line'><td className={`py-3 font-display text-xl tabular-nums ${x > y ? 'font-bold text-fg' : 'text-muted'}`}>{x}{unit}</td><th scope='row' className='text-sm font-normal text-muted'>{label}</th><td className={`py-3 font-display text-xl tabular-nums ${y > x ? 'font-bold text-fg' : 'text-muted'}`}>{y}{unit}</td></tr>; })}
            <tr><td className='py-3'><Form results={data.teamA.form} /></td><th scope='row' className='text-sm font-normal text-muted'>Last five results</th><td className='py-3'><Form results={data.teamB.form} /></td></tr>
          </tbody>
        </table>
        <h2 className='mt-8 mb-2 text-lg font-display font-bold text-fg'>Past meetings</h2>
        {data.headToHead.meetings.length ? <><p className='mb-3 text-muted'>{data.teamA.name} {data.headToHead.winsA}, {data.teamB.name} {data.headToHead.winsB}</p><div className={`${panel} overflow-hidden`}>{data.headToHead.meetings.map(m => <MatchRow key={m.id} match={m} onNavigate={onNavigate} />)}</div></> : <Nothing>These teams have not met yet.</Nothing>}
      </>}
    </div>
  );
}
