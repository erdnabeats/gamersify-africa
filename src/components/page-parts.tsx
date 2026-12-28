import { SearchIcon } from './icons';
import type { ReactNode } from 'react';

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
    <div className='relative w-full max-w-md'>
      <SearchIcon size={18} aria-hidden='true' className='pointer-events-none absolute start-4 top-1/2 -translate-y-1/2 text-muted' />
      <input type='search' aria-label={label} placeholder={placeholder} value={value} onChange={e => onChange(e.target.value)} className='min-h-12 w-full rounded-lg border border-field bg-panel ps-11 pe-4 text-fg' />
    </div>
  );
}
