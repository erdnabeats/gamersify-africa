import { createContext, useContext, useState, type ComponentProps, type ReactNode } from 'react';
import { bracketOrder } from '../lib/format';
import { Link } from '../lib/router';
import { splitColors, versusColors } from '../lib/team-colors';
import { Crest } from './Crest';
import type { Match, Person, Player, Team } from '../lib/types';

// Match records carry ids and names only; this finds the uploaded logo.
export const TeamsContext = createContext<Team[]>([]);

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
    <div className='mb-6 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1'>
      <h2 className='font-display text-2xl font-bold sm:text-4xl'>{title}</h2>
      {to && <Link to={to} className='text-link shrink-0'>{action}</Link>}
    </div>
  );
}

export function BackLink({ to, children }: { to: string; children: ReactNode }) {
  return <Link to={to} className='text-link mb-4'><span aria-hidden='true' className='me-2 rtl:-scale-x-100'>←</span>{children}</Link>;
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
  draft: 'Not open yet', upcoming: 'Coming up', registration: 'Registration open', 'check-in': 'Check-in open', ongoing: 'In progress',
  live: 'Live', ready: 'Ready', 'pending-result': 'Awaiting result',
};

export function statusName(status: string) {
  return statusNames[status] || status.charAt(0).toUpperCase() + status.slice(1);
}

export function Status({ status }: { status: string }) {
  const tone = status === 'live' ? 'bg-brand text-white' : ['registration', 'check-in', 'ongoing', 'ready'].includes(status) ? 'bg-raised text-ok' : 'bg-raised text-muted';
  return <span className={`inline-block shrink-0 whitespace-nowrap rounded-full px-3 py-1 text-sm font-semibold ${tone}`}>{statusName(status)}</span>;
}

// Both sides of a match as scoreboard lines. The winner stays bright.
export function MatchCard({ match, compact = false, children }: { match: Match; compact?: boolean; children?: ReactNode }) {
  const played = !['scheduled', 'walkover', 'bye'].includes(match.status);
  const side = (id?: string, name?: string, score?: number) => {
    const lost = ['completed', 'walkover'].includes(match.status) && Boolean(match.winnerId) && match.winnerId !== id;
    return (
      <div className={`flex items-center gap-3 ${lost ? 'text-muted' : 'text-fg'}`}>
        <TeamAvatar team={{ id: id || '', name: name || 'TBD' } as Team} size={compact ? 'h-7 w-7' : undefined} />
        <span className='min-w-0 flex-1 truncate font-semibold'>{name || 'TBD'}</span>
        <b className={`font-display tabular-nums ${compact ? 'text-lg' : 'text-2xl'}`}>{played ? score ?? 0 : '–'}</b>
      </div>
    );
  };
  return (
    <article style={versusColors(match.teamAName, match.teamBName)} className={`match-card ${compact ? 'p-3' : 'p-4 sm:p-5'}`}>
      <div className='mb-3 flex items-center justify-between gap-3 text-sm text-muted'>
        <span className='truncate'>{compact ? `Match ${match.matchNumber || `${match.round}-${match.slot + 1}`}` : [match.tournamentName, match.roundName].filter(Boolean).join(', ') || 'Match'}</span>
        <Status status={match.status} />
      </div>
      <div className={compact ? 'space-y-1.5' : 'space-y-3'}>
        {side(match.teamAId, match.teamAName, match.scoreA)}
        {side(match.teamBId, match.teamBName, match.scoreB)}
      </div>
      {children}
    </article>
  );
}

const control = 'w-full min-h-11 rounded-lg border border-field bg-ink px-3 py-2.5 text-fg';
type FieldProps = { label: string; hint?: string; value: string; onChange: (v: string) => void };

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return <label className='block text-sm'><span className='mb-1.5 block font-semibold text-fg'>{label}</span>{children}{hint && <span className='mt-1.5 block text-muted'>{hint}</span>}</label>;
}

export function Input({ label, hint, value, onChange, ...rest }: FieldProps & Omit<ComponentProps<'input'>, 'value' | 'onChange'>) {
  return <Field label={label} hint={hint}><input {...rest} value={value} onChange={e => onChange(e.target.value)} className={control} /></Field>;
}

export function TextArea({ label, hint, value, onChange, ...rest }: FieldProps & Omit<ComponentProps<'textarea'>, 'value' | 'onChange'>) {
  return <Field label={label} hint={hint}><textarea rows={5} {...rest} value={value} onChange={e => onChange(e.target.value)} className={control} /></Field>;
}

export function Select({ label, hint, value, onChange, options, ...rest }: FieldProps & { options: [string, string][] } & Omit<ComponentProps<'select'>, 'value' | 'onChange'>) {
  return <Field label={label} hint={hint}><select {...rest} value={value} onChange={e => onChange(e.target.value)} className={control}>{options.map(([v, optionLabel]) => <option key={v} value={v}>{optionLabel}</option>)}</select></Field>;
}

// Falls back to the placeholder when an image is missing or cannot be decoded.
export function SafeImage({ src, alt, className, fallback }: { src?: string; alt: string; className: string; fallback: ReactNode }) {
  const [failedSrc, setFailedSrc] = useState('');
  return src && src !== failedSrc ? <img src={src} alt={alt} className={className} onError={() => setFailedSrc(src)} /> : <>{fallback}</>;
}

// The uploaded logo, or a crest in the team's own colours.
export function TeamAvatar({ team, large = false, size }: { team: Team; large?: boolean; size?: string }) {
  const teams = useContext(TeamsContext);
  const box = size || (large ? 'h-16 w-16' : 'h-11 w-11');
  const logo = team.logoUrl || (team.id && teams.find(t => t.id === team.id)?.logoUrl) || undefined;
  return <SafeImage src={logo} alt='' className={`shrink-0 rounded-xl object-cover ${box}`} fallback={<Crest name={team.name} className={box} />} />;
}

export function PlayerAvatar({ player, size = 'h-10 w-10' }: { player: Person | Player; size?: string }) {
  return <SafeImage src={player.photoUrl} alt={`${player.inGameName} profile`} className={`${size} shrink-0 rounded-full border border-line object-cover`} fallback={<div className={`${size} grid shrink-0 place-items-center rounded-full font-display text-sm font-bold text-white`} style={{ background: splitColors(player.inGameName) }}>{player.inGameName.slice(0,1).toUpperCase()}</div>} />;
}

// `note` adds a line under a match, such as its map scores.
export function Bracket({ matches, note }: { matches: Match[]; note?: (match: Match) => ReactNode }) {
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
        <div className='space-y-3'>{matches.filter(m => (m.bracket || 'winners') === active.bracket && m.round === active.round).map(m => <MatchCard key={m.id} match={m} compact>{note?.(m)}</MatchCard>)}</div>
      </div>
      <div className='hidden overflow-x-auto pb-2 sm:flex'>
        {groups.map((group, index) => {
          const inGroup = (g?: typeof group) => g ? matches.filter(m => (m.bracket || 'winners') === g.bracket && m.round === g.round) : [];
          const list = inGroup(group);
          const next = groups[index + 1];
          // Draw lines only where two matches really feed the next one.
          const feeds = next?.bracket === group.bracket && list.length === inGroup(next).length * 2;
          return (
            <div key={`${group.bracket}-${group.round}`} className='flex w-[300px] shrink-0 flex-col'>
              <p className='mb-3 truncate pe-8 font-display text-sm font-bold text-fg'>{group.name}{multiple && <span className='ms-2 font-sans font-normal capitalize text-muted'>{group.bracket}</span>}</p>
              <div className='flex flex-1 flex-col'>
                {list.map(m => <div key={m.id} className={`bracket-slot ${feeds ? 'bracket-feeds' : ''}`}><div className='w-full'><MatchCard match={m} compact>{note?.(m)}</MatchCard></div></div>)}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
