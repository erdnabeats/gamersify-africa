import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Star } from 'lucide-react';
import { api } from '../lib/api';
import { useFollowedTeams } from './follow';
import type { Navigate, PublicMatch } from './types';

export const panel = 'rounded-lg border border-line bg-panel';
export const primaryButton = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-brand px-4 text-sm font-semibold text-white disabled:opacity-50';
export const plainButton = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-line bg-panel px-4 text-sm font-semibold text-fg hover:bg-raised disabled:opacity-40';
export const field = 'min-h-11 w-full min-w-0 rounded-lg border border-line bg-panel px-3 text-base text-fg';

export function useLoad<T>(url: string | null, refreshMs = 0) {
  const [data, setData] = useState<T | null>(null);
  const [failed, setFailed] = useState('');
  const [attempt, setAttempt] = useState(0);
  const reload = useCallback(() => setAttempt(n => n + 1), []);
  useEffect(() => { setData(null); }, [url]);
  useEffect(() => {
    if (!url) return;
    let active = true;
    const load = () => api.get<T>(url)
      .then(r => { if (active) { setData(r.data); setFailed(''); } })
      .catch((e: Error) => { if (active) setFailed(e.message); });
    load();
    const timer = refreshMs ? setInterval(load, refreshMs) : undefined;
    return () => { active = false; clearInterval(timer); };
  }, [url, refreshMs, attempt]);
  return { data, failed, reload };
}

export function Heading({ title, children }: { title: string; children?: ReactNode }) {
  return <div className='mb-6'><h1 className='font-display text-3xl text-fg sm:text-4xl'>{title}</h1>{children && <p className='mt-2 max-w-2xl text-base text-muted'>{children}</p>}</div>;
}

export function Waiting({ failed, onRetry }: { failed: string; onRetry: () => void }) {
  if (!failed) return <p role='status' className='py-10 text-center text-muted'>Loading…</p>;
  return <div role='alert' className={`${panel} p-6 text-center`}><p className='text-fg'>{failed}</p><button type='button' onClick={onRetry} className={`${plainButton} mt-4`}>Try again</button></div>;
}

export function Nothing({ children }: { children: ReactNode }) {
  return <div className={`${panel} px-5 py-10 text-center text-muted`}>{children}</div>;
}

export function Logo({ name, url, size = 'h-8 w-8' }: { name: string; url?: string; size?: string }) {
  const [broken, setBroken] = useState(false);
  if (url && !broken) return <img src={url} alt='' onError={() => setBroken(true)} className={`${size} shrink-0 rounded-md object-cover`} />;
  return <span aria-hidden='true' className={`${size} grid shrink-0 place-items-center rounded-md bg-raised text-xs font-bold text-muted`}>{name.slice(0, 2).toUpperCase()}</span>;
}

export function FollowButton({ teamId, name }: { teamId: string; name: string }) {
  const { isFollowed, toggle } = useFollowedTeams();
  const on = isFollowed(teamId);
  return <button type='button' aria-pressed={on} aria-label={`Follow ${name}`} onClick={() => toggle(teamId)} className={plainButton}><Star size={16} aria-hidden='true' className={on ? 'fill-current text-accent' : ''} />{on ? 'Following' : 'Follow'}</button>;
}

const LIVE = ['live', 'ready', 'check-in', 'pending-result'];
const FINISHED = ['completed', 'forfeit', 'no-show', 'disqualified'];

export const isLive = (m: PublicMatch) => LIVE.includes(m.status);
export const isFinished = (m: PublicMatch) => FINISHED.includes(m.status);

const STATUS: Record<string, string> = {
  scheduled: 'Upcoming', 'check-in': 'Check-in', ready: 'Starting', live: 'Live', 'pending-result': 'Awaiting result', completed: 'Final',
  forfeit: 'Forfeit', 'no-show': 'No-show', disqualified: 'Disqualified', cancelled: 'Cancelled', disputed: 'Under review',
};
export const statusLabel = (status: string) => STATUS[status] ?? status;

export const formatTime = (value: string) => new Date(value).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
export const formatDay = (value: string | Date) => new Date(value).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
// The visitor's own calendar day, not the UTC one.
export const dayKey = (value: string | Date) => {
  const d = new Date(value);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export function MatchRow({ match: m, onNavigate }: { match: PublicMatch; onNavigate: Navigate }) {
  const played = isFinished(m) || m.status === 'live' || m.status === 'pending-result';
  const side = (name: string, logo: string, id: string | null, score: number) => (
    <span className='flex min-w-0 items-center gap-3'>
      <Logo name={name} url={logo} />
      <span className={`min-w-0 flex-1 truncate ${m.winnerId && m.winnerId !== id ? 'text-muted' : 'font-semibold text-fg'}`}>{name}</span>
      {played && <span className={`text-lg tabular-nums ${m.winnerId && m.winnerId !== id ? 'text-muted' : 'font-bold text-fg'}`}>{score}</span>}
    </span>
  );
  return (
    <button type='button' onClick={() => onNavigate(`/matches/${m.id}`)} className='flex w-full items-center gap-4 border-b border-line px-4 py-3 text-left last:border-0 hover:bg-raised'>
      <span className='w-20 shrink-0 text-sm sm:w-28'>
        <span className={`block font-semibold ${m.status === 'live' ? 'text-accent' : 'text-fg'}`}>{m.scheduledAt && !played ? formatTime(m.scheduledAt) : statusLabel(m.status)}</span>
        <span className='block truncate text-muted'>{m.roundName}</span>
      </span>
      <span className='min-w-0 flex-1 space-y-2'>
        {side(m.teamAName, m.teamALogo, m.teamAId, m.scoreA)}
        {side(m.teamBName, m.teamBLogo, m.teamBId, m.scoreB)}
      </span>
      <span className='hidden w-44 shrink-0 text-right text-sm text-muted md:block'>{m.tournamentName}<br />Best of {m.bestOf}</span>
    </button>
  );
}
