import { useState } from 'react';
import { Form } from './MatchPage';
import { field, Heading, MatchRow, Nothing, panel, useLoad, Waiting } from './ui';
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
  const picker = (label: string, value: string, set: (id: string) => void, taken: string) => <label className='min-w-0 flex-1 text-sm font-semibold text-fg'>{label}<select value={value} onChange={e => set(e.target.value)} className={`${field} mt-1`}><option value=''>Choose a team</option>{list.map(t => <option key={t.id} value={t.id} disabled={t.id === taken}>{t.name}</option>)}</select></label>;
  const data = result.data;
  return (
    <div>
      <Heading title='Compare teams'>Put two teams side by side and see every time they have met.</Heading>
      <div className='mb-6 flex flex-col gap-4 sm:flex-row'>{picker('First team', a, setA, b)}{picker('Second team', b, setB, a)}</div>
      {!a || !b ? <Nothing>Choose two teams to compare.</Nothing> : !data ? <Waiting failed={result.failed} onRetry={result.reload} /> : <>
        <table className='w-full table-fixed border-collapse text-center'>
          <caption className='sr-only'>{data.teamA.name} compared with {data.teamB.name}</caption>
          <thead><tr className='border-b border-line align-bottom'><th scope='col' className='px-1 py-3 text-lg break-words text-fg'>{data.teamA.name}</th><td /><th scope='col' className='px-1 py-3 text-lg break-words text-fg'>{data.teamB.name}</th></tr></thead>
          <tbody>
            {ROWS.map(([label, value, unit = '']) => { const [x, y] = [value(data.teamA), value(data.teamB)]; return <tr key={label} className='border-b border-line'><td className={`py-3 text-xl tabular-nums ${x > y ? 'font-bold text-fg' : 'text-muted'}`}>{x}{unit}</td><th scope='row' className='text-sm font-normal text-muted'>{label}</th><td className={`py-3 text-xl tabular-nums ${y > x ? 'font-bold text-fg' : 'text-muted'}`}>{y}{unit}</td></tr>; })}
            <tr><td className='py-3'><Form results={data.teamA.form} /></td><th scope='row' className='text-sm font-normal text-muted'>Last five results</th><td className='py-3'><Form results={data.teamB.form} /></td></tr>
          </tbody>
        </table>
        <h2 className='mt-8 mb-2 text-lg font-display font-bold text-fg'>Past meetings</h2>
        {data.headToHead.meetings.length ? <><p className='mb-3 text-muted'>{data.teamA.name} {data.headToHead.winsA}, {data.teamB.name} {data.headToHead.winsB}</p><div className={`${panel} overflow-hidden`}>{data.headToHead.meetings.map(m => <MatchRow key={m.id} match={m} onNavigate={onNavigate} />)}</div></> : <Nothing>These teams have not met yet.</Nothing>}
      </>}
    </div>
  );
}
