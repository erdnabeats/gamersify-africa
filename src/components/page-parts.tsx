import { Input } from './controls';
import type { ReactNode } from 'react';
import { Link } from '../lib/router';

const kinds = [['/tournaments', 'Teams'], ['/solo', 'Solo 1v1'], ['/battle-royale', 'Battle royale']];

// Switches between the kinds of tournament, each on its own page.
export function TournamentKinds({ current }: { current: string }) {
  return (
    <nav aria-label='Kind of tournament' className='choices mb-8'>
      {kinds.map(([path, label]) => <Link key={path} to={path} aria-current={path === current ? 'page' : undefined} className='choice inline-flex shrink-0 items-center'>{label}</Link>)}
    </nav>
  );
}

// A row of figures about one team, player or tournament.
export function Facts({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className='grid grid-cols-2 gap-x-6 gap-y-6 rounded-xl bg-panel p-5 sm:grid-cols-3 sm:p-6 lg:flex lg:flex-wrap lg:justify-between'>
      {items.map(([label, value]) => (
        <div key={label} className='min-w-0'>
          <dt className='text-sm text-muted'>{label}</dt>
          <dd className='mt-1 font-display text-xl font-bold tabular-nums wrap-anywhere sm:text-2xl'>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function SearchField({ label, placeholder, value, onChange }: { label: string; placeholder: string; value: string; onChange: (value: string) => void }) {
  return (
    <Input type='search' label={label} hideLabel placeholder={placeholder} value={value} onChange={onChange} className='w-full max-w-md' />
  );
}
