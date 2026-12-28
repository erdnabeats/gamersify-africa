import { Heading, Logo, MatchRow, Nothing, panel, plainButton, useLoad, Waiting } from './ui';
import type { PageProps, PublicMatch } from './types';

type Leader = { teamId: string; name: string; logoUrl: string; played: number; value: number };
type Stats = {
  totals: { matchesPlayed: number; teamsWithResults: number; players: number; tournamentsFinished: number };
  minMatchesForWinRate: number;
  leaders: Record<'wins' | 'winRate' | 'streak' | 'titles' | 'played', Leader[]>;
  biggestWins: PublicMatch[];
};

export function StatsPage({ onNavigate }: PageProps) {
  const { data, failed, reload } = useLoad<Stats>('/api/public/stats');
  if (!data) return <><Heading title='Stats and records' /><Waiting failed={failed} onRetry={reload} /></>;
  const { totals, leaders } = data;
  const board = (title: string, list: Leader[], unit: (n: number) => string, note?: string) => (
    <section className={`${panel} min-w-0 p-5`}>
      <h2 className='text-lg font-display font-bold text-fg'>{title}</h2>
      {note && <p className='text-sm text-muted'>{note}</p>}
      {list.length ? <ol className='mt-3 divide-y divide-line'>{list.map(l => (
        <li key={l.teamId}><button type='button' onClick={() => onNavigate(`/teams/${l.teamId}`)} className='flex min-h-12 w-full items-center gap-3 py-2 text-left hover:bg-raised'>
          <span className='w-6 text-muted'>{list.findIndex(x => x.value === l.value) + 1}</span><Logo name={l.name} url={l.logoUrl} /><span className='min-w-0 flex-1 truncate text-fg'>{l.name}</span><strong className='text-fg'>{unit(l.value)}</strong>
        </button></li>))}</ol> : <p className='mt-3 text-muted'>Not enough results yet.</p>}
    </section>
  );
  const plural = (one: string, many: string) => (n: number) => `${n} ${n === 1 ? one : many}`;
  return (
    <div>
      <Heading title='Stats and records'>Who is on top across every Gamersify tournament so far.</Heading>
      <dl className={`${panel} mb-6 flex flex-wrap gap-x-10 gap-y-4 p-5`}>
        {([['Matches played', totals.matchesPlayed], ['Tournaments finished', totals.tournamentsFinished], ['Teams with results', totals.teamsWithResults], ['Players', totals.players]] as const).map(([label, value]) => <div key={label} className='flex flex-col-reverse'><dt className='text-sm text-muted'>{label}</dt><dd className='font-display text-4xl font-black text-fg sm:text-5xl'>{value}</dd></div>)}
      </dl>
      {!totals.matchesPlayed && <div className='mb-6'><Nothing>Records will fill in as match results are saved.</Nothing></div>}
      <div className='gap-4 space-y-4 md:grid md:grid-cols-2 md:space-y-0'>
        {board('Most titles', leaders.titles, plural('title', 'titles'))}
        {board('Longest win streak', leaders.streak, plural('win', 'wins'), 'Matches won in a row')}
        {board('Most wins', leaders.wins, plural('win', 'wins'))}
        {board('Best win rate', leaders.winRate, n => `${n}%`, `Teams with at least ${data.minMatchesForWinRate} matches`)}
      </div>
      {data.biggestWins.length > 0 && <section className='mt-8'><h2 className='mb-2 text-lg font-display font-bold text-fg'>Biggest wins</h2><div className={`${panel} overflow-hidden`}>{data.biggestWins.map(m => <MatchRow key={m.id} match={m} onNavigate={onNavigate} />)}</div></section>}
      <button type='button' onClick={() => onNavigate('/compare')} className={`${plainButton} mt-6`}>Compare two teams</button>
    </div>
  );
}
