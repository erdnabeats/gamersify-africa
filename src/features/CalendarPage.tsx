import { useState } from 'react';
import { ChevronRightIcon, CopyIcon } from '../components/icons';
import { useFollowedTeams } from './follow';
import { dayKey, formatDay, formatTime, Heading, Nothing, panel, plainButton, primaryButton, useLoad, Waiting } from './ui';
import { locale } from '../i18n';
import { apiUrl } from '../lib/site';
import type { PageProps, PublicMatch } from './types';

type Entry = { key: string; when: string; time: string; title: string; detail: string; path: string };

export function CalendarPage({ onNavigate }: PageProps) {
  const matches = useLoad<{ matches: PublicMatch[] }>('/api/public/matches');
  const events = useLoad<{ tournaments: { id: string; name: string; date: string | null; status: string; format: string }[] }>('/api/public/tournaments');
  const { ids } = useFollowedTeams();
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [onlyFollowed, setOnlyFollowed] = useState(false);
  const [copied, setCopied] = useState('');

  const feed = `${apiUrl('/api/public/calendar.ics').replace(/^https?:\/\//, '')}${onlyFollowed && ids.length ? `?teams=${ids.join(',')}` : ''}`;
  const copy = () => navigator.clipboard.writeText(`https://${feed}`).then(() => setCopied('Link copied.'), () => setCopied(`Copy this link: https://${feed}`));

  if (!matches.data || !events.data) return <><Heading title='Calendar' /><Waiting failed={matches.failed || events.failed} onRetry={() => { matches.reload(); events.reload(); }} /></>;

  const entries: Entry[] = [
    ...events.data.tournaments.filter(t => t.date && !['draft', 'cancelled'].includes(t.status)).map(t => ({ key: t.id, when: t.date!, time: 'Starts', title: t.name, detail: t.format, path: `/tournaments/${t.id}` })),
    ...matches.data.matches
      .filter(m => m.scheduledAt && m.status !== 'cancelled')
      .filter(m => !onlyFollowed || ids.includes(m.teamAId ?? '') || ids.includes(m.teamBId ?? ''))
      .map(m => ({ key: m.id, when: m.scheduledAt!, time: formatTime(m.scheduledAt!), title: `${m.teamAName} vs ${m.teamBName}`, detail: `${m.tournamentName}, ${m.roundName}`, path: `/matches/${m.id}` })),
  ].sort((a, b) => a.when.localeCompare(b.when));
  const byDay = new Map<string, Entry[]>();
  for (const e of entries) byDay.set(dayKey(e.when), [...(byDay.get(dayKey(e.when)) ?? []), e]);

  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const blanks = (month.getDay() + 6) % 7;
  const dates = Array.from({ length: days }, (_, i) => new Date(month.getFullYear(), month.getMonth(), i + 1));
  const move = (by: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + by, 1));
  const busy = dates.filter(d => byDay.has(dayKey(d)));
  const today = dayKey(new Date());

  return (
    <div>
      <Heading title='Calendar'>Every tournament start and scheduled match, in your own time zone.</Heading>
      <div className='mb-4 flex flex-wrap items-center gap-3'>
        <button type='button' aria-label='Previous month' onClick={() => move(-1)} className={plainButton}><ChevronRightIcon size={18} className='rotate-180' /></button>
        <h2 aria-live='polite' className='min-w-40 text-center text-lg font-display font-bold text-fg'>{month.toLocaleDateString(locale(), { month: 'long', year: 'numeric' })}</h2>
        <button type='button' aria-label='Next month' onClick={() => move(1)} className={plainButton}><ChevronRightIcon size={18} /></button>
        {ids.length > 0 && <label className='flex min-h-11 items-center gap-2 text-sm text-fg'><input type='checkbox' checked={onlyFollowed} onChange={e => { setOnlyFollowed(e.target.checked); setCopied(''); }} className='h-5 w-5 accent-brand' />Only matches of teams I follow</label>}
      </div>

      <div className={`${panel} hidden overflow-hidden md:block`}>
        <div className='grid grid-cols-7 border-b border-line'>{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => <div key={d} className='px-2 py-2 text-sm font-semibold text-muted'>{d}</div>)}</div>
        <div className='grid grid-cols-7'>
          {Array.from({ length: blanks }, (_, i) => <div key={i} className='border-e border-b border-line bg-ink' />)}
          {dates.map(d => {
            const list = byDay.get(dayKey(d)) ?? [];
            return <div key={d.getDate()} className='min-h-28 min-w-0 border-e border-b border-line p-1.5'>
              <span className={`inline-grid h-7 min-w-7 place-items-center rounded-md px-1 text-sm ${dayKey(d) === today ? 'bg-brand font-bold text-white' : 'text-muted'}`}>{d.getDate()}</span>
              {list.slice(0, 3).map(e => <button key={e.key} type='button' title={`${e.title}, ${e.detail}`} onClick={() => onNavigate(e.path)} className='mt-1 block w-full truncate rounded bg-raised px-1.5 py-1 text-start text-xs text-fg hover:underline'>{e.time} {e.title}</button>)}
              {list.length > 3 && <p className='mt-1 px-1.5 text-xs text-muted'>and {list.length - 3} more below</p>}
            </div>;
          })}
        </div>
      </div>

      <div className='mt-6 space-y-5'>
        {busy.map(d => <section key={d.getDate()}><h3 className='mb-2 font-display font-bold text-fg'>{formatDay(d)}</h3><div className={`${panel} overflow-hidden`}>{byDay.get(dayKey(d))!.map(e => <button key={e.key} type='button' onClick={() => onNavigate(e.path)} className='flex w-full gap-4 border-b border-line px-4 py-3 text-start last:border-0 hover:bg-raised'><span className='w-20 shrink-0 font-semibold text-fg'>{e.time}</span><span className='min-w-0'><span className='block font-semibold text-fg'>{e.title}</span><span className='block text-sm text-muted'>{e.detail}</span></span></button>)}</div></section>)}
        {!busy.length && <Nothing>Nothing is scheduled this month.</Nothing>}
      </div>

      <section className={`${panel} mt-8 p-5`}>
        <h2 className='text-lg font-display font-bold text-fg'>Add it to your phone</h2>
        <p className='mt-1 text-muted'>Your calendar app will pick up new matches and changed times by itself.</p>
        <div className='mt-4 flex flex-wrap gap-3'>
          <a href={`webcal://${feed}`} className={primaryButton}>Add to my calendar</a>
          <a href={`https://calendar.google.com/calendar/r?cid=${encodeURIComponent(`webcal://${feed}`)}`} target='_blank' rel='noreferrer' className={plainButton}>Google Calendar</a>
          <button type='button' onClick={copy} className={plainButton}><CopyIcon size={18} />Copy link</button>
        </div>
        {copied && <p role='status' className='mt-3 break-all text-sm text-muted'>{copied}</p>}
      </section>
    </div>
  );
}
