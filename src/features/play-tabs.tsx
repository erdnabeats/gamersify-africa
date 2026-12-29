import { Link } from '../lib/router';
import { useChosenInView } from './stats-parts';

const TABS = [['/predictions', 'Match scores'], ['/brackets', 'Whole brackets'], ['/guess-the-player', 'Guess the player'], ['/fantasy', 'Fantasy']];

// The free games for fans, side by side.
export function PlayTabs({ current }: { current: string }) {
  const box = useChosenInView<HTMLElement>(current);
  return (
    <nav ref={box} aria-label='Games for fans' className='choices mb-8'>
      {TABS.map(([path, label]) => <Link key={path} to={path} aria-current={path === current ? 'page' : undefined} className='choice inline-flex shrink-0 items-center'>{label}</Link>)}
    </nav>
  );
}
