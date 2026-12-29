import { Input } from './controls';
import type { ReactNode } from 'react';
import { modeOf, modes, type Mode } from '../lib/navigation';
import { Link } from '../lib/router';

// Keeps the open tab in sight where the row is wider than a phone.
const inSight = (nav: HTMLElement | null) => nav?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });

// At the top of every page that belongs to one game mode: the three modes, then the pages of
// this one. Changing mode opens the same kind of page there, if that mode has it.
export function ModeNav({ mode, path }: { mode: Mode; path: string }) {
  const { label: name, items } = modeOf(mode);
  const history = items.find(item => item.label === 'Team rankings' && path.startsWith('/rankings'));
  const tabs = history ? [...items, { path: `${history.path}/history`, label: 'Points history' }] : items;
  const here = tabs.find(tab => tab.path === path)?.label;
  return (
    <div className='mb-8'>
      <nav aria-label='Game mode' className='choices'>
        {modes.map(({ id, label, items: pages }) => {
          const same = pages.find(page => page.label === here) ?? (here === 'Points history' ? pages.find(page => page.label === 'Team rankings') : undefined) ?? pages[0];
          return <Link key={id} to={same.path} aria-current={id === mode ? 'page' : undefined} className='choice inline-flex shrink-0 items-center max-sm:grow max-sm:justify-center max-sm:px-3'>{label}</Link>;
        })}
      </nav>
      {tabs.length > 1 && (
        <nav key={path} ref={inSight} aria-label={name} className='mode-pages'>
          {tabs.map(tab => <Link key={tab.path} to={tab.path} aria-current={tab.path === path ? 'page' : undefined} className='nav-link shrink-0'>{tab.label}</Link>)}
        </nav>
      )}
    </div>
  );
}

// A row of figures about one team, player or tournament.
export function Facts({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className='grid grid-cols-2 gap-x-6 gap-y-6 bg-panel p-5 sm:grid-cols-3 sm:p-6 lg:flex lg:flex-wrap lg:justify-between'>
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
