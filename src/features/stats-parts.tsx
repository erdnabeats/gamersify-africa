import { useEffect, useRef, useState, type ReactNode } from 'react';
import { locale } from '../i18n';
import { Link } from '../lib/router';
import type { PoolRow } from '../../backend/features/scene';
import type { RecordRow, SceneRecord } from '../../backend/features/scene-stats';
import { panel } from './ui';

const TABS = [['/stats', 'Overview'], ['/player-stats', 'Player stats'], ['/ratings', 'Ratings'], ['/records', 'Records'], ['/rivalries', 'Rivalries'], ['/head-to-head', 'Head to head'], ['/report', 'Monthly report'], ['/year-in-review', 'Year in review']];

// On a phone these rows scroll sideways, so bring the chosen item into the middle.
export function useChosenInView<T extends HTMLElement>(chosen: string) {
  const box = useRef<T>(null);
  useEffect(() => {
    const [outer, inner] = [box.current?.getBoundingClientRect(), box.current?.querySelector('[aria-current]')?.getBoundingClientRect()];
    if (outer && inner) box.current!.scrollLeft += inner.left + inner.width / 2 - outer.left - outer.width / 2;
  }, [chosen]);
  return box;
}

export function StatsTabs({ current }: { current: string }) {
  const box = useChosenInView<HTMLElement>(current);
  return (
    <nav ref={box} aria-label='Stats pages' className='choices mb-8'>
      {TABS.map(([path, label]) => <Link key={path} to={path} aria-current={path === current ? 'page' : undefined} className='choice inline-flex shrink-0 items-center'>{label}</Link>)}
    </nav>
  );
}

// What the performance number means, under every table that shows it.
export function PerformanceNote() {
  return <p className='mt-3 text-sm text-muted'>Performance compares a player with everyone else on the same map, and 1.00 is average. It counts kills, staying alive, damage, score and assists.</p>;
}

export function groupBy<T>(rows: T[], key: (row: T) => string) {
  const groups = new Map<string, T[]>();
  for (const row of rows) groups.set(key(row), [...(groups.get(key(row)) ?? []), row]);
  return groups;
}

// Places gained or lost since last week.
export function Movement({ change }: { change: number | null }) {
  if (change === null) return <span className='text-sm font-semibold text-muted'>New</span>;
  if (!change) return <span className='text-muted'><span aria-hidden='true'>–</span><span className='sr-only'>Same place as last week</span></span>;
  return <span className={`font-bold whitespace-nowrap ${change > 0 ? 'text-ok' : 'text-accent'}`}><span aria-hidden='true'>{change > 0 ? '▲' : '▼'} {Math.abs(change)}</span><span className='sr-only'>{change > 0 ? `Up ${change} since last week` : `Down ${-change} since last week`}</span></span>;
}

export const two = (n: number | null) => (n === null ? '–' : n.toFixed(2));

export function Block({ title, note, to, action, children }: { title: string; note?: string; to?: string; action?: string; children: ReactNode }) {
  return (
    <section className={`${panel} min-w-0 p-5`}>
      <div className='flex flex-wrap items-baseline justify-between gap-x-4'><h2 className='font-display text-lg font-bold text-fg'>{title}</h2>{to && <Link to={to} className='text-link text-sm'>{action}</Link>}</div>
      {note && <p className='text-sm text-muted'>{note}</p>}
      <div className='mt-3'>{children}</div>
    </section>
  );
}

export type BoardRow = { key: string; rank: number; name: string; note?: string; value: string | number; to: string; change?: number | null };

export function Board({ rows }: { rows: BoardRow[] }) {
  if (!rows.length) return <p className='text-muted'>Not enough results yet.</p>;
  return (
    <ol className='-mx-3 divide-y divide-line'>{rows.map(r => (
      <li key={r.key}><Link to={r.to} className='row-link grid-cols-[1.5rem_minmax(0,1fr)_auto]'>
        <span className='font-display text-muted tabular-nums'>{r.rank}</span>
        <span className='min-w-0'><b className='block truncate text-fg'>{r.name}</b>{r.note && <span className='block text-sm text-muted wrap-anywhere'>{r.note}</span>}</span>
        <span className='flex items-center gap-4'>{r.change !== undefined && <Movement change={r.change} />}<strong className='font-display tabular-nums text-fg'>{r.value}</strong></span>
      </Link></li>
    ))}</ol>
  );
}

export function Figures({ items }: { items: { label: string; value: string | number; change?: ReactNode }[] }) {
  return (
    <dl className={`${panel} grid grid-cols-2 gap-x-6 gap-y-6 p-5 sm:grid-cols-3 lg:flex lg:flex-wrap lg:justify-between`}>
      {items.map(i => <div key={i.label} className='flex min-w-0 flex-col-reverse justify-end'><dt className='text-sm text-muted'>{i.label}{i.change && <span className='block'>{i.change}</span>}</dt><dd className={`font-display font-black text-fg tabular-nums ${/[a-z]{4}/i.test(String(i.value)) ? 'text-lg sm:text-2xl' : 'text-3xl wrap-anywhere sm:text-4xl'}`}>{i.value}</dd></div>)}
    </dl>
  );
}

const plural = (one: string, many: string) => (n: number) => `${n} ${n === 1 ? one : many}`;
const plain = (n: number) => n.toLocaleString(locale());
const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

export const RECORDS: Record<string, { title: string; note?: string; show: (n: number) => string }> = {
  mapKills: { title: 'Most kills on one map', show: plain },
  mapKd: { title: 'Best K/D on one map', note: 'With at least 10 kills', show: two },
  mapAssists: { title: 'Most assists on one map', show: plain },
  mapDamage: { title: 'Most damage on one map', show: plain },
  mapScore: { title: 'Highest score on one map', show: plain },
  mapPerformance: { title: 'Best performance on one map', note: 'Next to everyone else on the map, where 1.00 is average', show: n => n.toFixed(2) },
  mapObjective: { title: 'Most time on the objective', note: 'Minutes and seconds on one map', show: clock },
  careerKills: { title: 'Most kills in all matches', show: plain },
  careerMaps: { title: 'Most maps played', show: plain },
  careerMvps: { title: 'Most map MVPs', show: plain },
  playerTitles: { title: 'Most titles won by a player', show: plural('title', 'titles') },
  teamStreak: { title: 'Longest win streak', note: 'Matches won in a row', show: plural('win', 'wins') },
  teamTitles: { title: 'Most titles won by a team', show: plural('title', 'titles') },
  upsets: { title: 'Biggest upsets', note: 'Wins by the team that was less likely to win, with its chance before the match', show: n => `${n}%` },
};

export const formatShort = (iso: string) => new Date(iso).toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' });
export const formatMonth = (month: string, style: 'long' | 'short' = 'long') => new Date(`${month}-01T00:00:00Z`).toLocaleDateString(locale(), { month: style, ...(style === 'long' && { year: 'numeric' }), timeZone: 'UTC' });

export function recordRows({ key, rows }: Pick<SceneRecord, 'key' | 'rows'>): BoardRow[] {
  const note = (r: RecordRow) => (key === 'teamStreak' ? r.note.split(' – ').map(formatShort).join(' – ') : [r.note, r.at && formatShort(r.at)].filter(Boolean).join(', '));
  return rows.map(r => ({ key: r.id, rank: r.rank, name: r.name, note: note(r), value: RECORDS[key].show(r.value), to: r.to }));
}

export function Meter({ share }: { share: number }) {
  return <div aria-hidden='true' className='mt-2 h-2 bg-raised'><div className='h-full bg-brand' style={{ width: `${Math.min(100, share)}%` }} /></div>;
}

export function MapPool({ pool }: { pool: PoolRow[] }) {
  if (!pool.length) return <p className='text-muted'>Not enough results yet.</p>;
  return (
    <div className='grid gap-8 md:grid-cols-3'>{pool.map(m => (
      <div key={m.mode} className='min-w-0'>
        <h3 className='font-bold text-fg'>{m.mode}</h3><p className='text-sm text-muted'>{m.share}% of maps</p>
        {m.maps.length > 0 && <ul className='mt-4 space-y-4'>{m.maps.map(x => <li key={x.map}><div className='flex justify-between gap-3'><span className='truncate text-fg'>{x.map}</span><span className='shrink-0 text-muted tabular-nums'>{x.share}%</span></div><Meter share={x.share} /></li>)}</ul>}
      </div>
    ))}</div>
  );
}

// Matches in each month. Every bar opens that month's report.
export function MonthBars({ months, selected }: { months: { month: string; matches: number }[]; selected: string }) {
  const shown = months.slice(-12);
  const box = useChosenInView<HTMLDivElement>(selected);
  const most = Math.max(1, ...shown.map(m => m.matches));
  return (
    <div ref={box} className='relative overflow-x-auto'><ol className='flex min-w-max items-end gap-0.5 sm:min-w-0'>{shown.map(m => (
      <li key={m.month} className='w-14 sm:w-auto sm:max-w-24 sm:flex-1'><Link to={`/report?month=${m.month}`} title={`${formatMonth(m.month)}: ${m.matches}`} aria-current={m.month === selected ? 'true' : undefined} className='group flex flex-col items-center text-sm'>
        <span className='flex h-36 w-full flex-col justify-end text-center'><b className='text-fg tabular-nums'>{m.matches}</b><span className={`mx-auto block w-10 ${m.month === selected ? 'bg-brand' : 'bg-field group-hover:bg-brand'}`} style={{ height: `${(m.matches / most) * 75}%`, minHeight: 2 }} /></span>
        <span className={`mt-2 ${m.month === selected ? 'font-bold text-fg' : 'text-muted'}`}>{formatMonth(m.month, 'short')}</span>
      </Link></li>
    ))}</ol></div>
  );
}

// A rating after each match, oldest first.
export function RatingLine({ points }: { points: { at: string; rating: number; matchId: string }[] }) {
  const [chosen, setChosen] = useState<number | null>(null);
  if (points.length < 2) return null;
  const [low, high] = [Math.min(...points.map(p => p.rating)), Math.max(...points.map(p => p.rating))];
  const x = (i: number) => (i / (points.length - 1)) * 100;
  const y = (rating: number) => 90 - ((rating - low) / Math.max(high - low, 1)) * 80;
  const at = chosen ?? points.length - 1;
  return (
    <figure>
      <figcaption className='mb-2 flex flex-wrap justify-between gap-x-4 text-sm text-muted'><span>Lowest {low}, highest {high}</span><span aria-live='polite'>{formatShort(points[at].at)}: <b className='text-fg tabular-nums'>{points[at].rating}</b></span></figcaption>
      <div dir='ltr' className='relative h-40 border-b border-line' onPointerLeave={() => setChosen(null)} onPointerMove={e => { const box = e.currentTarget.getBoundingClientRect(); setChosen(Math.max(0, Math.min(points.length - 1, Math.round(((e.clientX - box.left) / box.width) * (points.length - 1))))); }}>
        <svg aria-hidden='true' viewBox='0 0 100 100' preserveAspectRatio='none' className='h-full w-full overflow-visible text-accent'><polyline points={points.map((p, i) => `${x(i)},${y(p.rating)}`).join(' ')} fill='none' stroke='currentColor' strokeWidth='2' strokeLinejoin='round' vectorEffect='non-scaling-stroke' /></svg>
        <span aria-hidden='true' className='pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent ring-2 ring-panel' style={{ left: `${x(at)}%`, top: `${y(points[at].rating)}%` }} />
      </div>
    </figure>
  );
}
