import { useId } from 'react';
import { colorPair, hashName, initials } from '../lib/team-colors';

// Three outlines and four colour patterns, picked from the team's name.
const outlines = [
  'M50 3 91 26V74L50 97 9 74V26Z',
  'M10 7H90V50C90 74 73 89 50 98 27 89 10 74 10 50Z',
  'M50 2 91 17V55C91 76 73 90 50 98 27 90 9 76 9 55V17Z',
];
const patterns = ['M72 0H100V100H38Z', 'M0 100V84L50 48 100 84V100Z', 'M50 0H100V100H50Z', 'M0 70H100V100H0Z'];

export function Crest({ name, className = '' }: { name: string; className?: string }) {
  const id = useId();
  const unknown = name === 'TBD';
  const hash = hashName(name);
  const outline = outlines[unknown ? 0 : (hash >>> 8) % outlines.length];
  const [from, to] = colorPair(name);
  return (
    <svg viewBox='0 0 100 100' aria-hidden='true' className={`shrink-0 ${className}`}>
      {unknown ? <path d={outline} className='fill-raised' /> : (
        <>
          <clipPath id={id}><path d={outline} transform='translate(50 50) scale(.86) translate(-50 -50)' /></clipPath>
          <path d={outline} style={{ fill: 'var(--crest-rim)', stroke: 'var(--crest-rim)' }} strokeWidth='3' strokeLinejoin='round' />
          <g clipPath={`url(#${id})`}><path fill={from} d='M0 0H100V100H0Z' /><path fill={to} d={patterns[(hash >>> 16) % patterns.length]} /></g>
        </>
      )}
      <text x='50' y='51' textAnchor='middle' dominantBaseline='central' fontSize='29' letterSpacing='-1.5' className={`font-display font-extrabold ${unknown ? 'fill-muted' : 'fill-white'}`}>{unknown ? '?' : initials(name)}</text>
    </svg>
  );
}
