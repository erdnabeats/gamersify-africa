import { ArrowRightIcon } from '../components/icons';
import { useState } from 'react';
import { Select } from '../components/controls';
import { Choices, Empty, Loading, PageHead } from '../components/ui';
import { EmailUpdatesLink } from '../features/EmailUpdatesPage';
import { locale } from '../i18n';
import { formatNewsDate } from '../lib/format';
import type { TransferNews } from '../lib/types';

// A player who joins has no old team in the story, and one who leaves has no new one.
const MOVES: Record<string, [string, (n: TransferNews) => boolean]> = {
  transfer: ['From one team to another', n => Boolean(n.fromTeam && n.toTeam)],
  joined: ['Joined a team', n => Boolean(!n.fromTeam && n.toTeam)],
  left: ['Left a team', n => Boolean(n.fromTeam && !n.toTeam)],
};
const monthOf = (n: TransferNews) => (n.publishedAt || '').slice(0, 7);
const monthName = (month: string) => new Date(`${month}-15T12:00:00Z`).toLocaleDateString(locale(), { month: 'long', year: 'numeric' });

export function News({ news, loading }: { news: TransferNews[]; loading: boolean }) {
  const [filter, setFilter] = useState('All');
  const categories = Array.from(new Set(news.map(n => n.category).filter(Boolean)));
  const [move, setMove] = useState('');
  const [team, setTeam] = useState('');
  const [month, setMonth] = useState('');
  const teams = [...new Set(news.flatMap(n => [n.fromTeam, n.toTeam]).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const months = [...new Set(news.map(monthOf).filter(Boolean))].sort().reverse();
  const visible = news.filter(n => (filter === 'All' || n.category === filter) && (!move || MOVES[move][1](n)) && (!team || [n.fromTeam, n.toTeam].includes(team)) && (!month || monthOf(n) === month));
  const clear = () => { setFilter('All'); setMove(''); setTeam(''); setMonth(''); };
  return (
    <div>
      <PageHead title='Transfer news' subtitle='Player moves, signings and roster changes.'>
        {categories.length > 1 && <Choices label='Category' value={filter} onChange={setFilter} options={[['All', 'All'], ...categories.map(c => [c, c.charAt(0).toUpperCase() + c.slice(1)] as [string, string])]} />}
        <EmailUpdatesLink />
      </PageHead>
      {news.length > 1 && teams.length > 0 && <div className='mb-6 grid gap-4 sm:grid-cols-3'>
        <Select plain label='Move' value={move} onChange={setMove} options={[['', 'All moves'], ...Object.entries(MOVES).map(([id, [name]]) => [id, name] as [string, string])]} />
        <Select plain label='Team' value={team} onChange={setTeam} options={[['', 'All teams'], ...teams.map(x => [x, x] as [string, string])]} />
        <Select plain label='Month' value={month} onChange={setMonth} options={[['', 'Any month'], ...months.map(x => [x, monthName(x)] as [string, string])]} />
      </div>}
      {visible.length ? (
        <div className='grid items-start gap-4 lg:grid-cols-2'>
          {visible.map(item => (
            <article key={item.id} className='bg-panel p-6 sm:p-8'>
              <p className='text-sm text-muted'>{formatNewsDate(item.publishedAt)}</p>
              <h2 className='mt-2 font-display text-2xl font-bold'>{item.title}</h2>
              {(item.fromTeam || item.toTeam) && (
                <p className='mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 font-semibold'>
                  {item.playerName && <span className='text-accent'>{item.playerName}</span>}
                  <span>{item.fromTeam || 'Free agent'}</span><ArrowRightIcon size={18} role='img' aria-label='to' /><span>{item.toTeam || 'Free agent'}</span>
                </p>
              )}
              {item.summary !== item.body && !item.body.startsWith(item.summary.replace(/\.\.\.$/, '')) && <p className='mt-4 font-semibold'>{item.summary}</p>}
              {item.body && <p className='mt-4 max-w-[65ch] whitespace-pre-line text-muted'>{item.body}</p>}
            </article>
          ))}
        </div>
      ) : loading ? <Loading text='Loading news' /> : news.length ? <div className='bg-panel px-5 py-10 text-center'><p className='text-muted'>No stories match these filters.</p><button type='button' onClick={clear} className='button-quiet mt-4'>Clear filters</button></div> : <Empty text='Transfer stories appear here when they are published.' />}
    </div>
  );
}
