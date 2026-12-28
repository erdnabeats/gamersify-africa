import { useState, type ReactNode } from 'react';
import { bracketOrder } from '../lib/format';
import { Link } from '../lib/router';
import type { Match, Person, Player, Team } from '../lib/types';

export function PageHead({ title, subtitle, children }: { title: string; subtitle?: string; children?: ReactNode }) {
  return (
    <div className='mb-8 flex flex-wrap items-end justify-between gap-x-8 gap-y-5'>
      <div>
        <h1 className='font-display text-4xl font-bold sm:text-5xl'>{title}</h1>
        {subtitle && <p className='mt-3 max-w-[60ch] text-muted'>{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}

export function SectionHead({ title, to, action }: { title: string; to?: string; action?: string }) {
  return (
    <div className='mb-4 flex items-baseline justify-between gap-4'>
      <h2 className='font-display text-2xl font-bold sm:text-3xl'>{title}</h2>
      {to && <Link to={to} className='text-link shrink-0'>{action}</Link>}
    </div>
  );
}

export function BackLink({ to, children }: { to: string; children: ReactNode }) {
  return <Link to={to} className='text-link mb-4'><span aria-hidden='true' className='mr-2'>←</span>{children}</Link>;
}

export function Empty({ text, children }: { text: string; children?: ReactNode }) {
  return <div className='rounded-xl bg-panel px-6 py-10 text-center text-muted'><p>{text}</p>{children && <div className='mt-4 flex justify-center gap-3'>{children}</div>}</div>;
}

export function Loading({ text = 'Loading' }: { text?: string }) {
  return <div role='status' className='rounded-xl bg-panel px-6 py-10 text-center text-muted'>{text}…</div>;
}

export function Choices({ label, value, options, onChange }: { label: string; value: string; options: [string, string][]; onChange: (value: string) => void }) {
  return (
    <div role='group' aria-label={label} className='flex gap-2 overflow-x-auto p-0.5'>
      {options.map(([id, text]) => <button key={id} type='button' aria-pressed={value === id} onClick={() => onChange(id)} className='choice shrink-0'>{text}</button>)}
    </div>
  );
}

const statusNames: Record<string, string> = {
  draft: 'Not open yet', registration: 'Registration open', 'check-in': 'Check-in open', ongoing: 'In progress',
  live: 'Live', ready: 'Ready', 'pending-result': 'Awaiting result',
};

export function statusName(status: string) {
  return statusNames[status] || status.charAt(0).toUpperCase() + status.slice(1);
}

export function Status({ status }: { status: string }) {
  const tone = status === 'live' ? 'bg-brand text-white' : ['registration', 'check-in', 'ongoing', 'ready'].includes(status) ? 'bg-raised text-ok' : 'bg-raised text-muted';
  return <span className={`inline-block whitespace-nowrap rounded-md px-2 py-0.5 text-sm font-semibold ${tone}`}>{statusName(status)}</span>;
}

// Both sides of a match as scoreboard lines. The winner stays bright.
export function MatchCard({ match, compact = false, children }: { match: Match; compact?: boolean; children?: ReactNode }) {
  const played = match.status !== 'scheduled';
  const side = (id?: string, name?: string, score?: number) => {
    const lost = match.status === 'completed' && Boolean(match.winnerId) && match.winnerId !== id;
    return (
      <div className={`flex items-center gap-3 ${lost ? 'text-muted' : 'text-fg'}`}>
        {!compact && <TeamAvatar team={{ name: name || '?' } as Team} />}
        <span className='min-w-0 flex-1 truncate font-semibold'>{name || 'TBD'}</span>
        <b className={`font-display tabular-nums ${compact ? 'text-lg' : 'text-2xl'}`}>{played ? score ?? 0 : '–'}</b>
      </div>
    );
  };
  return (
    <article className={`rounded-xl bg-panel ${compact ? 'p-3' : 'p-4 sm:p-5'}`}>
      <div className='mb-3 flex items-center justify-between gap-3 text-sm text-muted'>
        <span className='truncate'>{compact ? `Match ${match.matchNumber || `${match.round}-${match.slot + 1}`}` : [match.tournamentName, match.roundName].filter(Boolean).join(', ') || 'Match'}</span>
        <Status status={match.status} />
      </div>
      <div className={compact ? 'space-y-1' : 'space-y-3'}>
        {side(match.teamAId, match.teamAName, match.scoreA)}
        {side(match.teamBId, match.teamBName, match.scoreB)}
      </div>
      {children}
    </article>
  );
}

export function Input({ label, value, onChange, type = 'text', step }: { label: string; value: string; onChange: (v: string) => void; type?: string; step?: string }) {
  return <label className='block text-sm'><span className='mb-1.5 block font-semibold text-fg'>{label}</span><input type={type} step={step} value={value} onChange={e => onChange(e.target.value)} className='w-full min-h-11 rounded-lg border border-field bg-ink px-3 py-2.5 text-fg' /></label>;
}

export function Select({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][] }) {
  return <label className='block text-sm'><span className='mb-1.5 block font-semibold text-fg'>{label}</span><select value={value} onChange={e => onChange(e.target.value)} className='w-full min-h-11 rounded-lg border border-field bg-ink px-3 py-2.5 text-fg'>{options.map(([v, optionLabel]) => <option key={v} value={v}>{optionLabel}</option>)}</select></label>;
}

// Falls back to the placeholder when an image is missing or cannot be decoded.
export function SafeImage({ src, alt, className, fallback }: { src?: string; alt: string; className: string; fallback: ReactNode }) {
  const [failedSrc, setFailedSrc] = useState('');
  return src && src !== failedSrc ? <img src={src} alt={alt} className={className} onError={() => setFailedSrc(src)} /> : <>{fallback}</>;
}

export function TeamAvatar({ team, large = false }: { team: Team; large?: boolean }) {
  return <SafeImage src={team.logoUrl} alt='' className={`shrink-0 rounded-lg object-cover ${large ? 'h-14 w-14' : 'h-10 w-10'}`} fallback={<div className={`grid shrink-0 place-items-center rounded-lg bg-violet font-display font-bold text-white ${large ? 'h-14 w-14 text-xl' : 'h-10 w-10'}`}>{team.name.slice(0, 1).toUpperCase()}</div>} />;
}

export function PlayerAvatar({ player, size = 'h-10 w-10' }: { player: Person | Player; size?: string }) {
  return <SafeImage src={player.photoUrl} alt={`${player.inGameName} profile`} className={`${size} shrink-0 rounded-full border border-line object-cover`} fallback={<div className={`${size} grid shrink-0 place-items-center rounded-full bg-raised text-fg text-sm font-bold`}>{player.inGameName.slice(0,1).toUpperCase()}</div>} />;
}

export function Bracket({ matches }: { matches: Match[] }) {
  const [selected, setSelected] = useState('');
  if (!matches.length) return <Empty text='The bracket appears here once it has been drawn.' />;
  const groupMap = new Map<string, { bracket: string; round: number; name: string }>();
  matches.forEach(m => {
    const bracket = m.bracket || 'winners';
    const key = `${bracket}-${m.round}`;
    if (!groupMap.has(key)) groupMap.set(key, { bracket, round: m.round, name: m.roundName });
  });
  const groups = Array.from(groupMap.values()).sort((a, b) => bracketOrder.indexOf(a.bracket) - bracketOrder.indexOf(b.bracket) || a.round - b.round);
  const activeKey = selected || `${groups[0].bracket}-${groups[0].round}`;
  const active = groups.find(g => `${g.bracket}-${g.round}` === activeKey) || groups[0];
  const multiple = new Set(groups.map(g => g.bracket)).size > 1;
  return (
    <div>
      <div className='mb-4 flex snap-x gap-2 overflow-x-auto pb-2 sm:hidden' role='group' aria-label='Bracket rounds'>
        {groups.map(g => { const key=`${g.bracket}-${g.round}`; return <button key={key} type='button' aria-pressed={activeKey===key} onClick={()=>setSelected(key)} className='choice shrink-0 snap-start'>{g.name}</button>; })}
      </div>
      <div className='sm:hidden'>
        <div className='mb-3 flex items-center justify-between gap-2'><p className='truncate text-sm font-bold text-fg'>{active.name}</p>{multiple && <span className='shrink-0 text-xs capitalize text-muted'>{active.bracket}</span>}</div>
        <div className='space-y-3'>{matches.filter(m => (m.bracket || 'winners') === active.bracket && m.round === active.round).map(m => <MatchCard key={m.id} match={m} compact />)}</div>
      </div>
      <div className='hidden gap-4 overflow-x-auto pb-2 sm:flex'>
        {groups.map(group => {
          const groupMatches = matches.filter(m => (m.bracket || 'winners') === group.bracket && m.round === group.round);
          return (
            <div key={`${group.bracket}-${group.round}`} className='flex w-[260px] shrink-0 flex-col'>
              <div className='mb-2 flex items-center justify-between gap-2'>
                <p className='truncate text-sm font-bold text-fg'>{group.name}</p>
                {multiple && <span className='shrink-0 text-xs capitalize text-muted'>{group.bracket}</span>}
              </div>
              <div className='flex flex-1 flex-col justify-around gap-3'>
                {groupMatches.map(m => <MatchCard key={m.id} match={m} compact />)}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
