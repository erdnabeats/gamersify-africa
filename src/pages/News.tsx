import { ArrowRightIcon } from '../components/icons';
import { useState } from 'react';
import { Choices, Empty, Loading, PageHead } from '../components/ui';
import { EmailUpdatesLink } from '../features/EmailUpdatesPage';
import { formatNewsDate } from '../lib/format';
import type { TransferNews } from '../lib/types';

export function News({ news, loading }: { news: TransferNews[]; loading: boolean }) {
  const [filter, setFilter] = useState('All');
  const categories = Array.from(new Set(news.map(n => n.category).filter(Boolean)));
  const visible = news.filter(n => filter === 'All' || n.category === filter);
  return (
    <div>
      <PageHead title='Transfer news' subtitle='Player moves, signings and roster changes.'>
        {categories.length > 1 && <Choices label='Category' value={filter} onChange={setFilter} options={[['All', 'All'], ...categories.map(c => [c, c.charAt(0).toUpperCase() + c.slice(1)] as [string, string])]} />}
        <EmailUpdatesLink />
      </PageHead>
      {visible.length ? (
        <div className='grid items-start gap-4 lg:grid-cols-2'>
          {visible.map(item => (
            <article key={item.id} className='rounded-xl bg-panel p-6 sm:p-8'>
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
      ) : loading ? <Loading text='Loading news' /> : <Empty text='Transfer stories appear here when they are published.' />}
    </div>
  );
}
