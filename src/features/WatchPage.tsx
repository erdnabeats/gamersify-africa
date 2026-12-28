import { DISCORD_URL } from '../lib/navigation';
import { versusColors } from '../lib/team-colors';
import { formatDay, formatTime, Heading, isFinished, isLive, Logo, plainButton, useLoad, Waiting } from './ui';
import type { PageProps, PublicMatch } from './types';

function StreamCard({ match: m, onNavigate }: PageProps & { match: PublicMatch }) {
  const done = isFinished(m);
  return (
    <li style={versusColors(m.teamAName, m.teamBName)} className='versus on-brand flex flex-col gap-5 p-5 text-fg'>
      <p className='text-center text-sm'>{m.tournamentName}, {m.roundName}</p>
      <div className='flex items-start justify-between gap-2 text-center'>
        {([[m.teamAName, m.teamALogo], [m.teamBName, m.teamBLogo]] as const).map(([name, logo], i) => <span key={i} className={`flex min-w-0 flex-1 flex-col items-center gap-2 ${i ? 'order-3' : ''}`}><Logo name={name} url={logo} size='h-16 w-16' /><b className='line-clamp-2 wrap-anywhere'>{name}</b></span>)}
        <b className='order-2 shrink-0 pt-3 font-display text-2xl tabular-nums'>{done || m.status === 'live' ? `${m.scoreA} : ${m.scoreB}` : 'VS'}</b>
      </div>
      <p className='text-center text-sm'>{isLive(m) ? 'On now' : m.date && m.timeConfirmed ? `${formatDay(m.date)}${done ? '' : `, ${formatTime(m.date)}`}` : 'Time to be set'}</p>
      <div className='mt-auto flex flex-wrap justify-center gap-3'><a href={m.streamUrl} target='_blank' rel='noopener noreferrer' className='button button-light'>{done ? 'Watch the replay' : isLive(m) ? 'Watch live' : 'Open the stream'}</a><button type='button' onClick={() => onNavigate(`/matches/${m.id}`)} className={plainButton}>Match page</button></div>
    </li>
  );
}

export function WatchPage({ onNavigate }: PageProps) {
  const { data, failed, reload } = useLoad<{ matches: PublicMatch[] }>('/api/public/matches', 30000);
  const streams = data?.matches.filter(m => m.streamUrl) ?? [];
  const groups: [string, PublicMatch[]][] = [
    ['Live now', streams.filter(isLive)],
    ['Coming up', streams.filter(m => m.status === 'scheduled')],
    ['Replays', streams.filter(isFinished).reverse().slice(0, 30)],
  ];
  return (
    <div>
      <Heading title='Watch'>Live streams, and full replays of matches you missed.</Heading>
      {!data ? <Waiting failed={failed} onRetry={reload} /> : streams.length ? groups.map(([title, list]) => list.length > 0 && <section key={title} className='mb-10'><h2 className='mb-4 font-display text-xl font-extrabold text-fg sm:text-3xl'>{title}</h2><ul className='grid gap-4 md:grid-cols-2 xl:grid-cols-3'>{list.map(m => <StreamCard key={m.id} match={m} onNavigate={onNavigate} />)}</ul></section>)
        : <div className='rounded-2xl bg-panel px-5 py-10 text-center text-muted'><p>No streams are listed yet. They appear here once a match has a stream.</p><a href={DISCORD_URL} target='_blank' rel='noreferrer' className='button mt-5'>Join our Discord</a></div>}
    </div>
  );
}
