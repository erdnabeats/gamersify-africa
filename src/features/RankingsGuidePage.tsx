import { Heading, panel, plainButton, useLoad, Waiting } from './ui';
import type { PageProps } from './types';

type Settings = { settings: { points: Record<string, number>; multipliers: Record<string, number> } };

export function RankingsGuidePage({ onNavigate }: PageProps) {
  const { data, failed, reload } = useLoad<Settings>('/api/public/settings');
  if (!data) return <><Heading title='How rankings work' /><Waiting failed={failed} onRetry={reload} /></>;
  const { points, multipliers } = data.settings;
  const table = (caption: string, left: string, right: string, rows: [string, string | number][]) => <table className={`${panel} w-full border-separate border-spacing-0 text-left`}><caption className='sr-only'>{caption}</caption><thead><tr><th className='border-b border-line px-4 py-3 text-sm text-muted'>{left}</th><th className='border-b border-line px-4 py-3 text-right text-sm text-muted'>{right}</th></tr></thead><tbody>{rows.map(([k, v]) => <tr key={k}><td className='px-4 py-3 text-fg'>{k}</td><td className='px-4 py-3 text-right font-bold text-fg'>{v}</td></tr>)}</tbody></table>;
  const placements = Object.entries(points).sort((x, y) => y[1] - x[1]);
  const [bestType, bestMultiplier] = Object.entries(multipliers).sort((x, y) => y[1] - x[1])[0] ?? ['', 1];
  const [bestPlace, bestPoints] = placements[0] ?? ['', 0];
  return (
    <div className='max-w-3xl'>
      <Heading title='How rankings work'>Teams earn points for how far they go in each tournament. Bigger tournaments are worth more.</Heading>
      <h2 className='mb-2 text-xl font-display font-bold text-fg'>1. Your finish earns points</h2>
      {table('Points for each finish', 'Finish', 'Points', placements)}
      <h2 className='mt-8 mb-2 text-xl font-display font-bold text-fg'>2. The tournament multiplies them</h2>
      <p className='mb-3 text-muted'>These are the usual values. Gamersify can set a different one for a tournament.</p>
      {table('Multiplier for each tournament type', 'Tournament type', 'Points are multiplied by', Object.entries(multipliers))}
      {bestPlace && bestType && <p className='mt-3 text-fg'>Example: finishing as {bestPlace} in a {bestType} tournament earns {bestPoints} × {bestMultiplier} = {Math.round(bestPoints * bestMultiplier * 100) / 100} points.</p>}
      <h2 className='mt-8 mb-2 text-xl font-display font-bold text-fg'>3. Your points add up</h2>
      <p className='text-muted'>Points are added once a tournament is finished and its results are confirmed. Tournaments run by other organisers give no points unless Gamersify confirms that they do, and their pages say which. The all-time ranking counts every tournament that gives points, and a season ranking counts only that season's. Teams on the same points are listed alphabetically.</p>
      <button type='button' onClick={() => onNavigate('/rankings')} className={`${plainButton} mt-6`}>See the rankings</button>
    </div>
  );
}
