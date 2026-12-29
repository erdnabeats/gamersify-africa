import { colorPair, splitColors } from '../lib/team-colors';
import { Link } from '../lib/router';
import type { Person } from '../lib/types';
import { Empty, SafeImage } from './ui';

// Stands in until a player has a photo.
function Silhouette({ team }: { team: string }) {
  return (
    <svg viewBox='0 0 100 110' preserveAspectRatio='xMidYMax slice' aria-hidden='true' style={{ background: splitColors(team, 108, 58) }}>
      <path d='M50 22c11 0 18 8 18 20 0 9-4 17-9 21v7c3 5 26 8 32 20 3 6 4 13 4 20H5c0-7 1-14 4-20 6-12 29-15 32-20v-7c-5-4-9-12-9-21 0-12 7-20 18-20Z' fill='#0a0220' opacity='.55' />
    </svg>
  );
}

const ORDER = ['Captain', 'Player', 'Substitute', 'Coach'];
const place = (role: string) => { const at = ORDER.indexOf(role); return at < 0 ? 1 : at; };

export function Roster({ team, players }: { team: string; players: Person[] }) {
  if (!players.length) return <Empty text='This roster has not been published yet.' />;
  return (
    <ul className='grid gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-[repeat(auto-fit,minmax(10.5rem,1fr))]'>
      {[...players].sort((a, b) => place(a.role) - place(b.role)).map((p, i) => {
        const card = <>
          <span className='portrait'><SafeImage src={p.photoUrl} alt='' className='' fallback={<Silhouette team={team} />} /></span>
          <span className='name' style={{ borderTop: `4px solid ${colorPair(team)[0]}` }}>
            {p.realName && <span className='label block truncate text-base leading-tight text-muted'>{p.realName}</span>}
            <b className='block font-display text-xl leading-tight font-extrabold wrap-anywhere'>{p.inGameName}</b>
            <span className='mt-1 block text-sm text-muted'>{[p.role, p.country].filter(Boolean).join(', ')}</span>
            {!!p.weaponRoles?.length && <span className='label mt-1 block text-base leading-tight'>{p.weaponRoles.join(', ')}</span>}
          </span>
        </>;
        return <li key={`${p.inGameName}-${i}`} className='grid sm:max-w-72'>{p.playerId ? <Link to={`/players/${p.playerId}`} className='player-card'>{card}</Link> : <div className='player-card'>{card}</div>}</li>;
      })}
    </ul>
  );
}
