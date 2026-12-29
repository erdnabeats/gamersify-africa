import { FINISHES, royalePoints } from '../../backend/features/royale-ranking';
import { Heading, panel, plainButton, useLoad, Waiting } from './ui';
import type { PageProps } from './types';

type Settings = { settings: { points: Record<string, number>; royalePoints?: Record<string, number>; multipliers: Record<string, number> } };

export function RankingsGuidePage({ onNavigate }: PageProps) {
  const { data, failed, reload } = useLoad<Settings>('/api/public/settings');
  if (!data) return <><Heading title='How rankings work' /><Waiting failed={failed} onRetry={reload} /></>;
  const { points, multipliers } = data.settings;
  const royale = royalePoints(data.settings.royalePoints);
  const table = (caption: string, left: string, right: string, rows: [string, string | number][]) => <table className={`${panel} w-full border-separate border-spacing-0 text-start`}><caption className='sr-only'>{caption}</caption><thead><tr><th className='px-4 py-3 text-start'>{left}</th><th className='px-4 py-3 text-end'>{right}</th></tr></thead><tbody>{rows.map(([k, v]) => <tr key={k}><td className='px-4 py-3 text-fg'>{k}</td><td className='px-4 py-3 text-end font-bold text-fg'>{v}</td></tr>)}</tbody></table>;
  const placements = Object.entries(points).sort((x, y) => y[1] - x[1]);
  const [bestType, bestMultiplier] = Object.entries(multipliers).sort((x, y) => y[1] - x[1])[0] ?? ['', 1];
  const [bestPlace, bestPoints] = placements[0] ?? ['', 0];
  return (
    <div className='max-w-3xl'>
      <Heading title='How rankings work'>Multiplayer and Battle Royale each have their own team and player rankings. Solo tournaments have none.</Heading>
      <h2 className='mb-2 font-display text-2xl font-extrabold text-fg'>Multiplayer</h2>
      <p className='mb-6 text-muted'>Teams earn points for how far they go in each tournament. Bigger tournaments are worth more.</p>
      <h3 className='mb-2 text-xl font-display font-bold text-fg'>1. Your finish earns points</h3>
      {table('Points for each finish', 'Finish', 'Points', placements)}
      <h3 className='mt-8 mb-2 text-xl font-display font-bold text-fg'>2. The tournament multiplies them</h3>
      <p className='mb-3 text-muted'>These are the usual values. Gamersify can set a different one for a tournament.</p>
      {table('Multiplier for each tournament type', 'Tournament type', 'Points are multiplied by', Object.entries(multipliers))}
      {bestPlace && bestType && <p className='mt-3 text-fg'>Example: finishing as {bestPlace} in a {bestType} tournament earns {bestPoints} × {bestMultiplier} = {Math.round(bestPoints * bestMultiplier * 100) / 100} points.</p>}
      <h3 className='mt-8 mb-2 text-xl font-display font-bold text-fg'>3. Your points add up</h3>
      <p className='text-muted'>Points are added once a tournament is finished and its results are confirmed. Tournaments run by other organisers give no points unless Gamersify confirms that they do, and their pages say which. The all-time ranking counts every tournament that gives points, and a season ranking counts only that season's. Teams on the same points are listed alphabetically.</p>
      <h2 className='mt-14 mb-2 font-display text-2xl font-extrabold text-fg'>Battle Royale</h2>
      <p className='mb-3 text-muted'>A team earns points for its final place in each Battle Royale tournament. They are separate from Multiplayer points.</p>
      {table('Battle Royale points for each final place', 'Final place', 'Points', FINISHES.map(f => [f.name, royale[f.name]]))}
      <p className='mt-3 text-muted'>The final decides the top places. Teams that go out in the same round are placed by how they finished in their group. Teams on the same points are split by kills. Only teams with a page on Gamersify are ranked.</p>
      <h2 className='mt-14 mb-2 font-display text-2xl font-extrabold text-fg'>Players</h2>
      <p className='text-muted'>In both rankings, a player has the points of the team they play for now.</p>
      <button type='button' onClick={() => onNavigate('/rankings')} className={`${plainButton} mt-6`}>See the rankings</button>
    </div>
  );
}
